"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import NinoTabs from "@/components/NinoTabs";
import Icon from "@/components/Icon";
import { edadTexto, supabase } from "@/lib/supabase";
import { edadCorregida, useNino } from "@/lib/nino";

type Senal = { regla: string; nivel: string; titulo: string; detalle: string; evidencia: unknown };
type Informe = {
  id: string; periodo_desde: string; periodo_hasta: string; edad_meses: number; nivel: string;
  senales: Senal[]; metricas: Record<string, any>; resumen: string | null;
  plan: { area: string; actividad: string; por_que: string }[]; para_conversar: string[];
  modelo: string | null; reglas_version: string; created_at: string;
};

const NIVEL: Record<string, { txt: string; desc: string; cls: string }> = {
  acorde: { txt: "Acorde", desc: "Va bien para su edad. A seguir disfrutando.", cls: "ok" },
  estimular: { txt: "Estimular", desc: "Alguna área pide más juego dirigido. El plan trae actividades concretas.", cls: "info" },
  acompanar: { txt: "Acompañar de cerca", desc: "Hay un patrón que se repite. Vale mirarlo con más atención el próximo período.", cls: "warn" },
  consultar: { txt: "Consultar", desc: "Conviene charlarlo con la pediatra o un profesional. No es un diagnóstico.", cls: "err" },
  datos_insuficientes: { txt: "Datos insuficientes", desc: "Todavía no hay base para opinar en este período.", cls: "" },
};
const AREA: Record<string, string> = { grafico: "Gráfico", motricidad_fina: "Motricidad fina", lenguaje: "Lenguaje",
  social_emocional: "Social y emocional", cognitivo: "Cognitivo", motor_grueso: "Motor grueso", bienestar: "Bienestar" };
const DOMINIO: Record<string, string> = { social_emocional: "Social y emocional", lenguaje: "Lenguaje", cognitivo: "Cognitivo", motor: "Motor" };

export default function Page() {
  return <Suspense fallback={<p className="muted">Cargando…</p>}><AuthGate>{() => <Informes />}</AuthGate></Suspense>;
}

function Informes() {
  const id = useSearchParams().get("id") ?? "";
  const { nino } = useNino(id);
  const [lista, setLista] = useState<Informe[]>([]);
  const [estado, setEstado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rango, setRango] = useState({ desde: "", hasta: "" });

  const cargar = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase.from("informes").select("*").eq("nino_id", id).order("created_at", { ascending: false });
    setLista((data ?? []) as Informe[]);
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);

  async function generar(personalizado: boolean) {
    setError(null); setEstado("Armando el informe… puede tardar hasta un minuto");
    const body: Record<string, string> = { nino_id: id };
    if (personalizado && rango.desde && rango.hasta) { body.desde = rango.desde; body.hasta = rango.hasta; }
    const { data, error } = await supabase.functions.invoke("generar-informe", { body });
    setEstado(null);
    if (error || data?.error) setError(data?.error ?? error?.message ?? "No se pudo generar"); else cargar();
  }

  if (!nino) return <p className="muted">Cargando…</p>;
  const ultimo = lista[0];
  const viejo = !ultimo || (Date.now() - Date.parse(ultimo.created_at)) / 86400000 > 180;

  return (
    <>
      <h1 style={{ marginBottom: 4 }}>{nino.apodo || nino.nombre}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{edadTexto(edadCorregida(nino))}</p>
      <NinoTabs id={id} activo="informes" />

      <div className="bento tres">
        <div className="card destacada span-2">
          <h2>Informe del período</h2>
          <p className="muted">Junta producciones, hitos, salud, bienestar y evaluaciones externas. Las señales salen de reglas fijas
            y documentadas; el modelo de IA solo las explica y arma el plan. Ideal: uno por semestre.</p>
          {viejo && <p className="chico"><b>{ultimo ? "Pasaron más de 6 meses del último informe." : "Todavía no generaste ninguno."}</b></p>}
          <div className="acciones">
            <button disabled={!!estado} onClick={() => generar(false)}><Icon n="recargar" /> Generar informe del semestre</button>
          </div>
          {estado && <p className="chico">{estado}</p>}
        </div>
        <div className="card">
          <h3>Otro período</h3>
          <div className="grid forms">
            <div><label>Desde</label><input type="date" value={rango.desde} onChange={(e) => setRango({ ...rango, desde: e.target.value })} /></div>
            <div><label>Hasta</label><input type="date" value={rango.hasta} onChange={(e) => setRango({ ...rango, hasta: e.target.value })} /></div>
          </div>
          <button className="sec" style={{ marginTop: 10 }} disabled={!!estado || !rango.desde || !rango.hasta} onClick={() => generar(true)}>Generar</button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}

      {lista.length === 0 && <p className="muted">Todavía no hay informes.</p>}
      {lista.map((inf, i) => <TarjetaInforme key={inf.id} inf={inf} abierto={i === 0} />)}
    </>
  );
}

function TarjetaInforme({ inf, abierto: inicial }: { inf: Informe; abierto: boolean }) {
  const [abierto, setAbierto] = useState(inicial);
  const n = NIVEL[inf.nivel] ?? NIVEL.datos_insuficientes;
  const principales = inf.senales.filter((s) => s.nivel !== "info");
  const info = inf.senales.filter((s) => s.nivel === "info");
  const hitos = inf.metricas?.hitos_por_dominio ?? {};
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="row entre">
        <div>
          <h2 style={{ margin: 0 }}>{inf.periodo_desde} → {inf.periodo_hasta}</h2>
          <p className="muted chico" style={{ margin: 0 }}>A los {edadTexto(inf.edad_meses)} · generado el {inf.created_at.slice(0, 10)}</p>
        </div>
        <span className={`tag ${n.cls} nivel-grande`}>{n.txt}</span>
      </div>
      <p className="muted">{n.desc}</p>
      {inf.resumen && <p>{inf.resumen}</p>}

      {principales.length > 0 && (
        <div className="grid" style={{ margin: "12px 0" }}>
          {principales.map((s) => (
            <div key={s.regla} className={`senal ${s.nivel}`}>
              <h3>{s.titulo}</h3><p className="chico">{s.detalle}</p>
              {Array.isArray(s.evidencia) && (s.evidencia as any[]).length > 0 && typeof (s.evidencia as any[])[0] === "object" && "hito" in (s.evidencia as any[])[0] && (
                <ul className="clean chico">{(s.evidencia as any[]).map((h, k) => <li key={k}>{h.hito} <span className="muted">({h.edad / 12} años)</span></li>)}</ul>
              )}
            </div>
          ))}
        </div>
      )}

      <button className="sec" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>{abierto ? "Ver menos" : "Ver plan y detalle"}</button>
      {abierto && (
        <div className="bento" style={{ marginTop: 16 }}>
          <div className="superficie" style={{ background: "var(--superficie-2)" }}>
            <h3>Plan para el próximo período</h3>
            {inf.plan.length ? inf.plan.map((p, k) => (
              <div key={k} className="hito"><span><span className="tag dur">{AREA[p.area] ?? p.area}</span> {p.actividad}<br /><span className="muted chico">{p.por_que}</span></span></div>
            )) : <p className="muted">Sin plan en este informe.</p>}
          </div>
          <div className="superficie" style={{ background: "var(--superficie-2)" }}>
            <h3>Para conversar con la pediatra o la seño</h3>
            {inf.para_conversar.length ? <ul className="clean">{inf.para_conversar.map((p, k) => <li key={k}>{p}</li>)}</ul> : <p className="muted">Nada en especial este período.</p>}
            <h3 style={{ marginTop: 14 }}>Hitos de su edad</h3>
            {Object.keys(hitos).length ? Object.entries(hitos).map(([d, v]: [string, any]) => (
              <div key={d} className="hito"><span>{DOMINIO[d] ?? d}</span><span className={`tag ${v.logrados === v.total ? "ok" : "warn"}`}>{v.logrados} de {v.total}</span></div>
            )) : <p className="muted chico">Sin hitos registrados.</p>}
          </div>
          {info.length > 0 && (
            <div className="superficie span-2" style={{ background: "var(--superficie-2)" }}>
              <h3>Recordatorios</h3>
              <ul className="clean">{info.map((s) => <li key={s.regla}><b>{s.titulo}.</b> <span className="muted">{s.detalle}</span></li>)}</ul>
            </div>
          )}
          <p className="muted chico span-2">Reglas {inf.reglas_version}{inf.modelo ? ` · redacción: ${inf.modelo}` : ""}. Este informe orienta; no reemplaza la mirada de la pediatra ni de los docentes.</p>
        </div>
      )}
    </div>
  );
}
