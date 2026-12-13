// Edge Function: analizar-dibujo
// La invoca la web después de subir la foto: POST { dibujo_id }.
// 1) valida acceso con el JWT del usuario (RLS), 2) baja la imagen, 3) llama a un modelo de visión
// (Groq o Anthropic, ver llm.ts) con salida estructurada, 4) compara la etapa con lo esperable por edad, 5) guarda en analisis.
// Al modelo NO se le manda el nombre del chico: solo la edad, el contexto y el relato.
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildTool, type Etapa, etapasRelevantes, PROMPT_VERSION, systemPrompt, userText } from "./prompt.ts";
import { evaluarKoppitz, type KoppitzItem } from "./koppitz.ts";
import { analizar, transcribir } from "./llm.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function edadMeses(nac: string, al: string): number {
  const a = new Date(nac + "T00:00:00Z"), b = new Date(al + "T00:00:00Z");
  let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) m -= 1;
  return Math.max(0, m);
}

// Mes de la etiqueta -> fecha (día 15). Sin año: el más reciente que no sea posterior a la fecha cargada.
function fechaDesdeEtiqueta(fechaCargada: string, mes: number, anio: number | null): string | null {
  if (!(mes >= 1 && mes <= 12)) return null;
  const ref = new Date(fechaCargada + "T00:00:00Z");
  let y = anio ?? ref.getUTCFullYear();
  if (!anio && (mes - 1 > ref.getUTCMonth())) y -= 1;
  return `${y}-${String(mes).padStart(2, "0")}-15`;
}

// Compara la edad con el rango de la etapa estimada, con 6 meses de tolerancia hacia arriba:
// estar unos meses antes del inicio típico de la etapa siguiente es variación normal, no "adelanto".
const TOLERANCIA_MESES = 6;
function comparar(estimada: string, edad: number, rubrica: Etapa[], confianza: number) {
  if (confianza < 0.4) return "indeterminado";
  const e = rubrica.find((x) => x.codigo === estimada);
  if (!e) return "indeterminado";
  if (edad < e.edad_min_meses - TOLERANCIA_MESES) return "adelantado";
  if (edad > e.edad_max_meses) return "por_debajo_del_rango";
  return "acorde";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let dibujoId: string | undefined;

  try {
    ({ dibujo_id: dibujoId } = await req.json());
    if (!dibujoId) return json({ error: "Falta dibujo_id" }, 400);

    // Acceso: si el usuario no es de la familia, RLS no devuelve la fila.
    const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: dibujo, error } = await userDb
      .from("dibujos")
      .select("id, fecha_dibujo, contexto, consigna, relato, relato_origen, audio_path, storage_path, protocolo_estandar, ayuda_adulto, material_provisto, tipo_produccion, fecha_desde_etiqueta, ninos(fecha_nacimiento, sexo)")
      .eq("id", dibujoId)
      .single();
    if (error || !dibujo) return json({ error: "Dibujo no encontrado o sin acceso" }, 404);

    await admin.from("dibujos").update({ estado: "procesando", error_msg: null }).eq("id", dibujoId);

    // deno-lint-ignore no-explicit-any
    const nac = (dibujo as any).ninos.fecha_nacimiento as string;
    // deno-lint-ignore no-explicit-any
    const sexo = ((dibujo as any).ninos.sexo ?? null) as "F" | "M" | null;
    let fechaDibujo: string = dibujo.fecha_dibujo;
    let edad = edadMeses(nac, fechaDibujo);

    const { data: rubrica } = await admin.from("rubrica_etapas").select("*").order("orden");
    const etapas = (rubrica ?? []) as Etapa[];
    const { data: kItems } = await admin.from("koppitz_items").select("*");
    const koppitzItems = (kItems ?? []) as KoppitzItem[];

    const { data: file, error: dlErr } = await admin.storage.from("dibujos").download(dibujo.storage_path);
    if (dlErr || !file) throw new Error("No se pudo descargar la imagen: " + dlErr?.message);
    const b64 = toBase64(new Uint8Array(await file.arrayBuffer()));
    const mediaType = file.type && file.type.startsWith("image/") ? file.type : "image/jpeg";

    // Si el relato vino por audio y todavía no está transcripto, se transcribe primero.
    let relato: string | null = dibujo.relato;
    if (dibujo.audio_path && !relato) {
      const { data: aud, error: aErr } = await admin.storage.from("dibujos").download(dibujo.audio_path);
      if (aErr || !aud) throw new Error("No se pudo descargar el audio: " + aErr?.message);
      relato = await transcribir(aud, dibujo.audio_path.split("/").pop() ?? "relato.webm");
      await admin.from("dibujos").update({ relato: relato || null, relato_origen: "audio" }).eq("id", dibujoId);
    }

    const tool = buildTool(etapasRelevantes(etapas, edad).map((e) => e.codigo), [...new Set(koppitzItems.map((k) => k.codigo))]);
    // Si la fecha puede venir de la etiqueta, le pasamos al modelo la edad para cada uno de los últimos 12 meses:
    // así valora con la edad correcta en una sola llamada (sin re-analizar y sin gastar el doble de tokens).
    const edadesPorMes = dibujo.fecha_desde_etiqueta
      ? Array.from({ length: 12 }, (_, i) => {
        const d = new Date(fechaDibujo + "T00:00:00Z");
        d.setUTCDate(15);
        d.setUTCMonth(d.getUTCMonth() - i);
        const f = d.toISOString().slice(0, 10);
        return { mes: d.getUTCMonth() + 1, anio: d.getUTCFullYear(), edad: edadMeses(nac, f) };
      }).filter((x) => x.edad > 0)
      : undefined;

    const correr = (edadMeses: number) => analizar({
      system: systemPrompt(etapas, edadMeses),
      text: userText({
        edadMeses, contexto: dibujo.contexto, consigna: dibujo.consigna, relato,
        protocolo: dibujo.protocolo_estandar, ayuda: dibujo.ayuda_adulto, material: dibujo.material_provisto,
        tipo: dibujo.tipo_produccion, edadesPorMes,
      }),
      imageB64: b64,
      mediaType,
      tool,
    });
    const { provider, modelo: modeloId, result: r } = await correr(edad);

    // Fecha desde la etiqueta del jardín ("NOVIEMBRE: ..."): corrige la fecha y la edad guardada.
    if (dibujo.fecha_desde_etiqueta && r.etiqueta?.mes) {
      const nueva = fechaDesdeEtiqueta(fechaDibujo, Number(r.etiqueta.mes), r.etiqueta.anio ? Number(r.etiqueta.anio) : null);
      if (nueva && nueva !== fechaDibujo) {
        fechaDibujo = nueva;
        edad = edadMeses(nac, fechaDibujo);
        await admin.from("dibujos").update({ fecha_dibujo: fechaDibujo }).eq("id", dibujoId);
      }
    }

    const modelo = `${provider}:${modeloId}`;
    if (r.etapa_estimada === "no_aplica") r.etapa_estimada = null;
    if (r.etapa_estimada && !etapas.some((e) => e.codigo === r.etapa_estimada)) {
      throw new Error("Etapa inválida devuelta por el modelo: " + r.etapa_estimada);
    }
    await admin.from("dibujos").update({
      tipo_detectado: r.tipo_detectado ?? null,
      etiqueta_texto: r.etiqueta?.texto || null,
    }).eq("id", dibujoId);
    const conf = Math.min(1, Math.max(0, Number(r.confianza) || 0));
    r.confianza = Math.round(conf * 100) / 100;

    const esperadas = etapas.filter((e) => edad >= e.edad_min_meses && edad <= e.edad_max_meses);
    const comparacion = dibujo.ayuda_adulto === "mucha" || !r.etapa_estimada
      ? "indeterminado"
      : comparar(r.etapa_estimada, edad, etapas, r.confianza);
    const koppitz = r.figura_humana?.presente && r.etapa_estimada
      ? evaluarKoppitz(koppitzItems, edad, sexo, r.figura_humana.koppitz_presentes ?? [], dibujo.protocolo_estandar)
      : null;
    const puntaje = r.figura_humana?.presente ? (r.figura_humana.detalles?.length ?? 0) : null;

    const { sugerencias_estimulo, descripcion, etapa_estimada, confianza, estado_situacion, ...indicadores } = r;
    const { data: analisis, error: insErr } = await admin.from("analisis").insert({
      dibujo_id: dibujoId,
      modelo,
      prompt_version: PROMPT_VERSION,
      edad_meses: edad,
      etapa_estimada,
      etapas_esperadas: esperadas.map((e) => e.codigo),
      comparacion,
      puntaje_figura: puntaje,
      confianza,
      descripcion,
      indicadores,
      sugerencias: sugerencias_estimulo ?? [],
      estado_situacion: estado_situacion ?? {},
      koppitz,
      tipo_produccion: dibujo.tipo_produccion === "auto" ? (r.tipo_detectado ?? null) : dibujo.tipo_produccion,
    }).select().single();
    if (insErr) throw insErr;

    await admin.from("dibujos").update({ estado: "analizado" }).eq("id", dibujoId);
    return json({ ok: true, analisis });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (dibujoId) await admin.from("dibujos").update({ estado: "error", error_msg: msg.slice(0, 500) }).eq("id", dibujoId);
    return json({ error: msg }, 500);
  }
});
