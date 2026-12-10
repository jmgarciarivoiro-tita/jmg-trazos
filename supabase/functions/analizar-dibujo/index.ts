// Edge Function: analizar-dibujo
// La invoca la web después de subir la foto: POST { dibujo_id }.
// 1) valida acceso con el JWT del usuario (RLS), 2) baja la imagen, 3) llama a un modelo de visión
// (Groq o Anthropic, ver llm.ts) con salida estructurada, 4) compara la etapa con lo esperable por edad, 5) guarda en analisis.
// Al modelo NO se le manda el nombre del chico: solo la edad, el contexto y el relato.
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildTool, type Etapa, PROMPT_VERSION, systemPrompt, userText } from "./prompt.ts";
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

function comparar(estimada: string, esperadas: Etapa[], rubrica: Etapa[], confianza: number) {
  if (confianza < 0.4 || esperadas.length === 0) return "indeterminado";
  const ord = rubrica.find((e) => e.codigo === estimada)?.orden;
  if (ord === undefined) return "indeterminado";
  const min = Math.min(...esperadas.map((e) => e.orden));
  const max = Math.max(...esperadas.map((e) => e.orden));
  if (ord > max) return "adelantado";
  if (ord < min) return "por_debajo_del_rango";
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
      .select("id, fecha_dibujo, contexto, consigna, relato, relato_origen, audio_path, storage_path, ninos(fecha_nacimiento)")
      .eq("id", dibujoId)
      .single();
    if (error || !dibujo) return json({ error: "Dibujo no encontrado o sin acceso" }, 404);

    await admin.from("dibujos").update({ estado: "procesando", error_msg: null }).eq("id", dibujoId);

    // deno-lint-ignore no-explicit-any
    const nac = (dibujo as any).ninos.fecha_nacimiento as string;
    const edad = edadMeses(nac, dibujo.fecha_dibujo);

    const { data: rubrica } = await admin.from("rubrica_etapas").select("*").order("orden");
    const etapas = (rubrica ?? []) as Etapa[];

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

    const tool = buildTool(etapas.map((e) => e.codigo));
    const { provider, modelo: modeloId, result: r } = await analizar({
      system: systemPrompt(etapas),
      text: userText({ edadMeses: edad, contexto: dibujo.contexto, consigna: dibujo.consigna, relato }),
      imageB64: b64,
      mediaType,
      tool,
    });
    const modelo = `${provider}:${modeloId}`;
    if (!r.etapa_estimada || !etapas.some((e) => e.codigo === r.etapa_estimada)) {
      throw new Error("Etapa inválida devuelta por el modelo: " + r.etapa_estimada);
    }
    const conf = Math.min(1, Math.max(0, Number(r.confianza) || 0));
    r.confianza = Math.round(conf * 100) / 100;

    const esperadas = etapas.filter((e) => edad >= e.edad_min_meses && edad <= e.edad_max_meses);
    const comparacion = comparar(r.etapa_estimada, esperadas, etapas, r.confianza);
    const puntaje = r.figura_humana?.presente ? (r.figura_humana.detalles?.length ?? 0) : null;

    const { sugerencias_estimulo, descripcion, etapa_estimada, confianza, ...indicadores } = r;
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
