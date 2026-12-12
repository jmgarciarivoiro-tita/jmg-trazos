// Edge Function: generar-informe
// POST { nino_id, desde?, hasta? }  → por defecto, el semestre en curso (ene-jun / jul-dic).
// 1) junta producciones analizadas, hitos, salud, bienestar y evaluaciones externas del período,
// 2) aplica reglas.ts (señales y nivel, deterministas), 3) un modelo de texto redacta resumen y plan,
// 4) guarda en informes. Al modelo no se le manda el nombre del chico.
import { createClient } from "npm:@supabase/supabase-js@2";
import { evaluar, REGLAS_VERSION, type AnalisisP } from "./reglas.ts";
import { redactar } from "./redactar.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

function edadMeses(nac: string, al: string) {
  const a = new Date(nac + "T00:00:00Z"), b = new Date(al + "T00:00:00Z");
  let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) m -= 1;
  return Math.max(0, m);
}
// Prematurez: edad corregida hasta los 24 meses (práctica pediátrica habitual).
function edadCorregida(edad: number, semanas: number | null) {
  if (!semanas || semanas >= 37 || edad >= 24) return edad;
  return Math.max(0, edad - Math.round((40 - semanas) / 4.345));
}
function semestre(f: string) {
  const [y, m] = f.split("-").map(Number);
  return m <= 6 ? { desde: `${y}-01-01`, hasta: `${y}-06-30` } : { desde: `${y}-07-01`, hasta: `${y}-12-31` };
}
function semestreAnterior(p: { desde: string }) {
  const d = new Date(p.desde + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1);
  return semestre(d.toISOString().slice(0, 10));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { nino_id, desde, hasta } = await req.json();
    if (!nino_id) return json({ error: "Falta nino_id" }, 400);
    const url = Deno.env.get("SUPABASE_URL")!;
    const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: nino } = await userDb.from("ninos").select("*").eq("id", nino_id).single();
    if (!nino) return json({ error: "Niño no encontrado o sin acceso" }, 404);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const hoy = new Date().toISOString().slice(0, 10);
    const periodo = desde && hasta ? { desde, hasta } : semestre(hoy);
    const previo = semestreAnterior(periodo);
    const refEdad = periodo.hasta < hoy ? periodo.hasta : hoy;
    const edadHoy = edadCorregida(edadMeses(nino.fecha_nacimiento, refEdad), nino.semanas_gestacion);

    const [{ data: dibujos }, { data: rub }, { data: hCat }, { data: hReg }, { data: perd }, { data: ctrl }, { data: bien }, { data: ext }] = await Promise.all([
      admin.from("dibujos").select("id, fecha_dibujo, protocolo_estandar, ayuda_adulto, relato, analisis(*)").eq("nino_id", nino_id),
      admin.from("rubrica_etapas").select("codigo, nombre, orden"),
      admin.from("hitos_catalogo").select("*").order("edad_meses"),
      admin.from("hitos_registro").select("*").eq("nino_id", nino_id),
      admin.from("perdidas_habilidad").select("*").eq("nino_id", nino_id),
      admin.from("controles_salud").select("*").eq("nino_id", nino_id).order("fecha"),
      admin.from("bienestar").select("*").eq("nino_id", nino_id).order("fecha"),
      admin.from("evaluaciones_externas").select("*").eq("nino_id", nino_id).order("fecha"),
    ]);
    const orden = new Map((rub ?? []).map((r) => [r.codigo, r.orden]));
    const nombreEtapa = new Map((rub ?? []).map((r) => [r.codigo, r.nombre]));

    // Último análisis de cada producción
    // deno-lint-ignore no-explicit-any
    const items: (AnalisisP & { resumen?: string; etapa?: string | null; relato?: string | null })[] = (dibujos ?? []).flatMap((d: any) => {
      const a = [...(d.analisis ?? [])].sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
      if (!a) return [];
      const es = a.estado_situacion ?? {};
      const dims: Record<string, string> = {};
      for (const k of Object.keys(es)) if (es[k]?.nivel) dims[k] = es[k].nivel;
      return [{
        fecha: d.fecha_dibujo, edad_meses: a.edad_meses, etapa_orden: a.etapa_estimada ? orden.get(a.etapa_estimada) ?? null : null,
        comparacion: a.comparacion, tipo: a.tipo_produccion, protocolo: d.protocolo_estandar, ayuda: d.ayuda_adulto,
        figura_presente: a.indicadores?.figura_humana?.presente ?? null, dims,
        resumen: es.resumen ?? a.descripcion, etapa: a.etapa_estimada ? nombreEtapa.get(a.etapa_estimada) : null, relato: d.relato,
      }];
    });
    const enRango = (f: string, p: { desde: string; hasta: string }) => f >= p.desde && f <= p.hasta;
    const actual = items.filter((x) => enRango(x.fecha, periodo));
    const anterior = items.filter((x) => enRango(x.fecha, previo));
    const ultimoProtocolo = items.filter((x) => x.protocolo).map((x) => x.fecha).sort().pop() ?? null;

    const { nivel, senales, metricas } = evaluar({
      edadHoy, hoy, periodo, actual, anterior, ultimoProtocolo,
      hitosCat: hCat ?? [], hitosReg: hReg ?? [], perdidas: perd ?? [], controles: ctrl ?? [], bienestar: bien ?? [],
    });

    const regMap = new Map((hReg ?? []).map((h) => [h.hito, h.estado]));
    const datosModelo = {
      edad: `${Math.floor(edadHoy / 12)} años y ${edadHoy % 12} meses`,
      prematurez_corregida: !!(nino.semanas_gestacion && nino.semanas_gestacion < 37 && edadHoy < 24),
      lateralidad: nino.lateralidad, idiomas: nino.idiomas, contexto: nino.contexto_relevante,
      periodo, nivel_decidido: nivel, senales_decididas: senales.map((s) => ({ nivel: s.nivel, titulo: s.titulo, detalle: s.detalle })),
      metricas,
      producciones: actual.slice(-12).map((x) => ({ fecha: x.fecha, edad_meses: x.edad_meses, tipo: x.tipo, etapa: x.etapa, relato: x.relato, lectura: x.resumen })),
      hitos_de_su_edad: (hCat ?? []).filter((h) => h.edad_meses <= edadHoy + 12)
        .map((h) => ({ edad: h.edad_meses, dominio: h.dominio, hito: h.descripcion, estado: regMap.get(h.codigo) ?? "sin_registrar" })),
      salud: (ctrl ?? []).slice(-6).map((c) => ({ fecha: c.fecha, tipo: c.tipo, resultado: c.resultado, percentil_talla: c.percentil_talla, percentil_peso: c.percentil_peso, notas: c.notas })),
      bienestar_periodo: (bien ?? []).filter((b) => enRango(b.fecha, periodo)).map((b) => ({ fecha: b.fecha, sueno: b.sueno, juego: b.juego, animo: b.animo, novedades: b.novedades })),
      evaluaciones_externas: (ext ?? []).slice(-4).map((e) => ({ fecha: e.fecha, fuente: e.fuente, resumen: e.resumen, puntaje: e.puntaje })),
    };

    let resumen: string | null = null, plan: unknown = [], para_conversar: unknown = [], modelo: string | null = null;
    if (nivel !== "datos_insuficientes") {
      const out = await redactar(datosModelo);
      ({ resumen, plan, para_conversar } = out.r); modelo = out.modelo;
    } else {
      resumen = "Todavía no hay datos suficientes para este período. Subí producciones y completá los hitos de su edad para tener un informe.";
    }

    const { data: informe, error } = await admin.from("informes").insert({
      nino_id, periodo_desde: periodo.desde, periodo_hasta: periodo.hasta, edad_meses: edadHoy,
      nivel, senales, metricas, resumen, plan, para_conversar, modelo, reglas_version: REGLAS_VERSION,
    }).select().single();
    if (error) throw error;
    return json({ ok: true, informe });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
