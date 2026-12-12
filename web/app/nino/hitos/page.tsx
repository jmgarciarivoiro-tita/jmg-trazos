"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import NinoTabs from "@/components/NinoTabs";
import { edadTexto, supabase } from "@/lib/supabase";
import { edadCorregida, useNino } from "@/lib/nino";

type Hito = { codigo: string; edad_meses: number; dominio: string; descripcion: string; orden: number };
type Reg = { hito: string; estado: string; fecha: string; nota: string | null };
type Perdida = { id: string; fecha: string; descripcion: string; consultado: boolean };

const DOMINIO: Record<string, string> = {
  social_emocional: "Social y emocional", lenguaje: "Lenguaje y comunicación", cognitivo: "Cognitivo", motor: "Movimiento y físico",
};
const ESTADOS: [string, string, string][] = [["logrado", "Lo hace", "ok"], ["en_proceso", "A veces", "warn"], ["no_aun", "Todavía no", "err"], ["no_se", "No sé", ""]];

export default function Page() {
  return <Suspense fallback={<p className="muted">Cargando…</p>}><AuthGate>{() => <Hitos />}</AuthGate></Suspense>;
}

function Hitos() {
  const id = useSearchParams().get("id") ?? "";
  const { nino } = useNino(id);
  const [cat, setCat] = useState<Hito[]>([]);
  const [reg, setReg] = useState<Record<string, Reg>>({});
  const [perdidas, setPerdidas] = useState<Perdida[]>([]);

  const cargar = useCallback(async () => {
    if (!id) return;
    const [{ data: c }, { data: r }, { data: p }] = await Promise.all([
      supabase.from("hitos_catalogo").select("*").order("edad_meses").order("orden"),
      supabase.from("hitos_registro").select("*").eq("nino_id", id),
      supabase.from("perdidas_habilidad").select("*").eq("nino_id", id).order("fecha", { ascending: false }),
    ]);
    setCat((c ?? []) as Hito[]);
    setReg(Object.fromEntries(((r ?? []) as Reg[]).map((x) => [x.hito, x])));
    setPerdidas((p ?? []) as Perdida[]);
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);

  async function marcar(hito: string, estado: string) {
    setReg((prev) => ({ ...prev, [hito]: { hito, estado, fecha: new Date().toISOString().slice(0, 10), nota: prev[hito]?.nota ?? null } }));
    await supabase.from("hitos_registro").upsert({ nino_id: id, hito, estado, fecha: new Date().toISOString().slice(0, 10), updated_at: new Date().toISOString() });
  }

  if (!nino) return <p className="muted">Cargando…</p>;
  const edad = edadCorregida(nino);
  const cortes = [...new Set(cat.map((h) => h.edad_meses))];

  return (
    <>
      <h1 style={{ marginBottom: 4 }}>{nino.apodo || nino.nombre}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{edadTexto(edad)}</p>
      <NinoTabs id={id} activo="hitos" />

      <div className="card protocolo" style={{ marginBottom: 16 }}>
        <p style={{ margin: 0 }}><b>Hitos del desarrollo del CDC</b> (Centros para el Control y la Prevención de Enfermedades de EE.UU., revisión 2022).
          Son conductas que <b>el 75 % o más de los chicos logra a esa edad</b>. Si alguno de su edad todavía no aparece, la recomendación es
          comentarlo con la pediatra y preguntar por una evaluación del desarrollo. No es un diagnóstico: es una guía para actuar a tiempo.</p>
        <p className="muted chico" style={{ marginBottom: 0 }}>Marcá lo que ves en la vida diaria, no lo que hace una vez “a pedido”. El catálogo llega hasta los 5 años; después el seguimiento se apoya en la escuela y en los controles.</p>
      </div>

      {cortes.map((c) => {
        const items = cat.filter((h) => h.edad_meses === c);
        const vencido = edad >= c;
        const hechos = items.filter((h) => reg[h.codigo]?.estado === "logrado").length;
        return (
          <div key={c} className="card" style={{ marginBottom: 16, opacity: edad < c - 12 ? 0.6 : 1 }}>
            <div className="row entre">
              <h2 style={{ margin: 0 }}>{c / 12} años</h2>
              <span className={`tag ${hechos === items.length ? "ok" : vencido ? "warn" : ""}`}>
                {hechos} de {items.length} {vencido ? "· ya corresponde" : edad >= c - 12 ? "· se viene" : "· más adelante"}
              </span>
            </div>
            {Object.keys(DOMINIO).map((dom) => {
              const hs = items.filter((h) => h.dominio === dom);
              if (!hs.length) return null;
              return (
                <div key={dom} style={{ marginTop: 12 }}>
                  <h3 className="muted chico" style={{ textTransform: "uppercase", letterSpacing: ".04em" }}>{DOMINIO[dom]}</h3>
                  {hs.map((h) => (
                    <div key={h.codigo} className="hito">
                      <span>{h.descripcion}</span>
                      <div className="seg" role="group" aria-label={h.descripcion}>
                        {ESTADOS.map(([k, txt, cls]) => (
                          <button key={k} type="button" className={reg[h.codigo]?.estado === k ? `on ${cls}` : ""}
                            aria-pressed={reg[h.codigo]?.estado === k} onClick={() => marcar(h.codigo, k)}>{txt}</button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        );
      })}

      <div className="card">
        <h2>Pérdida de habilidades</h2>
        <p className="muted">Si dejó de hacer algo que ya hacía (hablar con frases, controlar esfínteres, jugar con otros), registralo. Según el CDC, <b>siempre</b> es motivo de consulta.</p>
        <NuevaPerdida id={id} onOk={cargar} />
        {perdidas.map((p) => (
          <div key={p.id} className="hito">
            <span>{p.fecha} · {p.descripcion}</span>
            <button className="sec" onClick={async () => { await supabase.from("perdidas_habilidad").update({ consultado: !p.consultado }).eq("id", p.id); cargar(); }}>
              {p.consultado ? "Ya se consultó" : "Marcar como consultado"}
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

function NuevaPerdida({ id, onOk }: { id: string; onOk: () => void }) {
  const [txt, setTxt] = useState("");
  return (
    <div className="row" style={{ marginBottom: 8 }}>
      <input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Qué dejó de hacer y desde cuándo" style={{ flex: 1, minWidth: 220 }} />
      <button className="sec" disabled={!txt.trim()} onClick={async () => {
        await supabase.from("perdidas_habilidad").insert({ nino_id: id, descripcion: txt.trim() }); setTxt(""); onOk();
      }}>Registrar</button>
    </div>
  );
}
