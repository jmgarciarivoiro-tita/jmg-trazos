"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import NinoTabs from "@/components/NinoTabs";
import Icon from "@/components/Icon";
import { edadTexto, supabase } from "@/lib/supabase";
import { edadCorregida, useNino, type NinoX } from "@/lib/nino";

type Control = { id: string; fecha: string; tipo: string; resultado: string; peso_kg: number | null; talla_cm: number | null;
  percentil_peso: number | null; percentil_talla: number | null; usa_anteojos: boolean | null; profesional: string | null; notas: string | null };
type Bien = { id: string; fecha: string; sueno: string | null; juego: string | null; animo: string | null; novedades: string | null };
type Ext = { id: string; fecha: string; fuente: string; resumen: string; puntaje: string | null };

const TIPO: Record<string, string> = { pediatrico: "Control pediátrico", vision: "Visión", audicion: "Audición", odontologico: "Odontología",
  fonoaudiologia: "Fonoaudiología", psicopedagogia: "Psicopedagogía", neurologia: "Neurología", otro: "Otro" };
const RES: Record<string, [string, string]> = { normal: ["Normal", "ok"], seguimiento: ["Seguimiento", "warn"], tratamiento: ["Tratamiento", "info"], derivacion: ["Derivación", "err"] };
const hoy = () => new Date().toISOString().slice(0, 10);

export default function Page() {
  return <Suspense fallback={<p className="muted">Cargando…</p>}><AuthGate>{() => <Salud />}</AuthGate></Suspense>;
}

function Salud() {
  const id = useSearchParams().get("id") ?? "";
  const { nino, recargar } = useNino(id);
  const [controles, setControles] = useState<Control[]>([]);
  const [bien, setBien] = useState<Bien[]>([]);
  const [ext, setExt] = useState<Ext[]>([]);

  const cargar = useCallback(async () => {
    if (!id) return;
    const [{ data: c }, { data: b }, { data: e }] = await Promise.all([
      supabase.from("controles_salud").select("*").eq("nino_id", id).order("fecha", { ascending: false }),
      supabase.from("bienestar").select("*").eq("nino_id", id).order("fecha", { ascending: false }).limit(20),
      supabase.from("evaluaciones_externas").select("*").eq("nino_id", id).order("fecha", { ascending: false }),
    ]);
    setControles((c ?? []) as Control[]); setBien((b ?? []) as Bien[]); setExt((e ?? []) as Ext[]);
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);

  if (!nino) return <p className="muted">Cargando…</p>;
  const crecimiento = controles.filter((c) => c.talla_cm || c.peso_kg);

  return (
    <>
      <h1 style={{ marginBottom: 4 }}>{nino.apodo || nino.nombre}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{edadTexto(edadCorregida(nino))}</p>
      <NinoTabs id={id} activo="salud" />

      <p className="muted chico" style={{ marginTop: -4 }}>Estos datos dan contexto al análisis (por ejemplo, un problema de visión cambia el trazo y el color).
        No reemplazan los controles ni las indicaciones de la pediatra. Quedan solo en tu cuenta.</p>

      <div className="bento">
        <div className="card"><Contexto nino={nino} onOk={recargar} /></div>
        <div className="card"><NuevoBienestar id={id} onOk={cargar} />
          {bien.length > 0 && <div style={{ marginTop: 12 }}>
            {bien.slice(0, 6).map((b) => (
              <div key={b.id} className="hito">
                <span className="chico"><b>{b.fecha}</b>{b.novedades ? ` · ${b.novedades}` : ""}</span>
                <span className="row" style={{ gap: 4 }}>
                  {b.sueno && <span className={`tag ${b.sueno === "mal" ? "warn" : ""}`}>Sueño: {b.sueno}</span>}
                  {b.animo && <span className={`tag ${b.animo === "triste_o_irritable" ? "warn" : ""}`}>{b.animo.replaceAll("_", " ")}</span>}
                </span>
              </div>
            ))}
          </div>}
        </div>

        <div className="card span-2">
          <h2><Icon n="mas" /> Controles y profesionales</h2>
          <NuevoControl id={id} onOk={cargar} />
          {controles.length > 0 && (
            <div className="scroll-x" style={{ marginTop: 12 }}>
              <table className="tabla">
                <thead><tr><th>Fecha</th><th>Tipo</th><th>Resultado</th><th>Detalle</th><th></th></tr></thead>
                <tbody>{controles.map((c) => (
                  <tr key={c.id}>
                    <td>{c.fecha}</td><td>{TIPO[c.tipo]}</td>
                    <td><span className={`tag ${RES[c.resultado][1]}`}>{RES[c.resultado][0]}</span></td>
                    <td className="chico">
                      {[c.peso_kg && `${c.peso_kg} kg`, c.percentil_peso != null && `P${c.percentil_peso} peso`, c.talla_cm && `${c.talla_cm} cm`,
                        c.percentil_talla != null && `P${c.percentil_talla} talla`, c.usa_anteojos && "usa anteojos", c.profesional, c.notas].filter(Boolean).join(" · ")}
                    </td>
                    <td><button className="sec icono" aria-label="Borrar control" onClick={async () => { if (confirm("¿Borrar este control?")) { await supabase.from("controles_salud").delete().eq("id", c.id); cargar(); } }}><Icon n="baja" /></button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {crecimiento.length >= 2 && <p className="muted chico">Crecimiento: {crecimiento.length} mediciones cargadas. Los percentiles los informa la pediatra según las tablas que usa (OMS); la app no los calcula.</p>}
        </div>

        <div className="card span-2">
          <h2><Icon n="texto" /> Informes y evaluaciones externas</h2>
          <p className="muted">Informes del jardín, de psicopedagogía, fonoaudiología o cuestionarios oficiales (por ejemplo, el SDQ completado en su versión oficial). Cargá un resumen con tus palabras.</p>
          <NuevaExterna id={id} onOk={cargar} />
          {ext.map((e) => (
            <div key={e.id} className="hito">
              <span><b>{e.fecha} · {e.fuente}</b>{e.puntaje ? ` · ${e.puntaje}` : ""}<br /><span className="muted chico">{e.resumen}</span></span>
              <button className="sec icono" aria-label="Borrar" onClick={async () => { if (confirm("¿Borrar?")) { await supabase.from("evaluaciones_externas").delete().eq("id", e.id); cargar(); } }}><Icon n="baja" /></button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Contexto({ nino, onOk }: { nino: NinoX; onOk: () => void }) {
  const [f, setF] = useState({
    semanas_gestacion: nino.semanas_gestacion?.toString() ?? "", lateralidad: nino.lateralidad ?? "",
    idiomas: nino.idiomas ?? "", contexto_relevante: nino.contexto_relevante ?? "",
  });
  const [ok, setOk] = useState(false);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      await supabase.from("ninos").update({
        semanas_gestacion: f.semanas_gestacion ? Number(f.semanas_gestacion) : null, lateralidad: f.lateralidad || null,
        idiomas: f.idiomas || null, contexto_relevante: f.contexto_relevante || null,
      }).eq("id", nino.id);
      setOk(true); onOk();
    }}>
      <h2><Icon n="usuario" /> Contexto</h2>
      <div className="grid forms">
        <div><label>Semanas de gestación</label>
          <input type="number" min={22} max={44} value={f.semanas_gestacion} placeholder="ej. 39" onChange={(e) => setF({ ...f, semanas_gestacion: e.target.value })} /></div>
        <div><label>Mano dominante</label>
          <select value={f.lateralidad} onChange={(e) => setF({ ...f, lateralidad: e.target.value })}>
            <option value="">Sin cargar</option><option value="diestra">Diestra</option><option value="zurda">Zurda</option>
            <option value="ambidiestra">Usa las dos</option><option value="no_definida">Todavía no definida</option>
          </select></div>
      </div>
      <label>Idiomas</label>
      <input value={f.idiomas} placeholder="ej. español en casa, italiano en la escuela" onChange={(e) => setF({ ...f, idiomas: e.target.value })} />
      <label>Algo relevante del contexto</label>
      <textarea value={f.contexto_relevante} placeholder="Mudanzas, hermanos, cambios de escuela… lo que te parezca útil" onChange={(e) => setF({ ...f, contexto_relevante: e.target.value })} />
      <p className="muted chico">Si nació antes de las 37 semanas, hasta los 2 años se usa la edad corregida. En chicos bilingües es normal que el lenguaje se reparta entre los dos idiomas.</p>
      <div className="row"><button>Guardar</button>{ok && <span className="tag ok">Guardado</span>}</div>
    </form>
  );
}

function NuevoBienestar({ id, onOk }: { id: string; onOk: () => void }) {
  const vacio = { fecha: hoy(), sueno: "", juego: "", animo: "", novedades: "" };
  const [f, setF] = useState(vacio);
  const Seg = ({ k, ops }: { k: "sueno" | "juego" | "animo"; ops: [string, string][] }) => (
    <div className="seg">{ops.map(([v, t]) => (
      <button key={v} type="button" className={f[k] === v ? "on" : ""} aria-pressed={f[k] === v} onClick={() => setF({ ...f, [k]: f[k] === v ? "" : v })}>{t}</button>
    ))}</div>
  );
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      await supabase.from("bienestar").insert({ nino_id: id, fecha: f.fecha, sueno: f.sueno || null, juego: f.juego || null, animo: f.animo || null, novedades: f.novedades || null });
      setF(vacio); onOk();
    }}>
      <h2><Icon n="sol" /> Bienestar</h2>
      <p className="muted chico" style={{ marginTop: 0 }}>Un registro breve cada tanto (por ejemplo, una vez por semana). Sirve como contexto, no como evaluación.</p>
      <label>Sueño</label><Seg k="sueno" ops={[["bien", "Bien"], ["regular", "Regular"], ["mal", "Mal"]]} />
      <label>Juego</label><Seg k="juego" ops={[["con_otros", "Con otros"], ["sola", "Sola"], ["poco", "Poco"]]} />
      <label>Ánimo</label><Seg k="animo" ops={[["contenta", "Contenta"], ["cambiante", "Cambiante"], ["triste_o_irritable", "Triste o irritable"]]} />
      <label>Novedades o algo que contó</label>
      <input value={f.novedades} onChange={(e) => setF({ ...f, novedades: e.target.value })} placeholder="ej. empezó natación, contó que jugó con Sofi" />
      <div className="row" style={{ marginTop: 10 }}>
        <input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} style={{ maxWidth: 180 }} />
        <button disabled={!f.sueno && !f.juego && !f.animo && !f.novedades}>Registrar</button>
      </div>
    </form>
  );
}

function NuevoControl({ id, onOk }: { id: string; onOk: () => void }) {
  const vacio = { fecha: hoy(), tipo: "pediatrico", resultado: "normal", peso_kg: "", talla_cm: "", percentil_peso: "", percentil_talla: "", usa_anteojos: false, profesional: "", notas: "" };
  const [f, setF] = useState(vacio);
  const n = (v: string) => (v === "" ? null : Number(v));
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      await supabase.from("controles_salud").insert({
        nino_id: id, fecha: f.fecha, tipo: f.tipo, resultado: f.resultado, peso_kg: n(f.peso_kg), talla_cm: n(f.talla_cm),
        percentil_peso: n(f.percentil_peso), percentil_talla: n(f.percentil_talla),
        usa_anteojos: f.tipo === "vision" ? f.usa_anteojos : null, profesional: f.profesional || null, notas: f.notas || null,
      });
      setF(vacio); onOk();
    }}>
      <div className="grid forms">
        <div><label>Fecha</label><input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></div>
        <div><label>Tipo</label><select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
          {Object.entries(TIPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label>Resultado</label><select value={f.resultado} onChange={(e) => setF({ ...f, resultado: e.target.value })}>
          {Object.entries(RES).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></div>
        {f.tipo === "pediatrico" && <>
          <div><label>Peso (kg)</label><input type="number" step="0.1" value={f.peso_kg} onChange={(e) => setF({ ...f, peso_kg: e.target.value })} /></div>
          <div><label>Percentil peso</label><input type="number" min={0} max={100} value={f.percentil_peso} onChange={(e) => setF({ ...f, percentil_peso: e.target.value })} /></div>
          <div><label>Talla (cm)</label><input type="number" step="0.1" value={f.talla_cm} onChange={(e) => setF({ ...f, talla_cm: e.target.value })} /></div>
          <div><label>Percentil talla</label><input type="number" min={0} max={100} value={f.percentil_talla} onChange={(e) => setF({ ...f, percentil_talla: e.target.value })} /></div>
        </>}
        <div><label>Profesional</label><input value={f.profesional} onChange={(e) => setF({ ...f, profesional: e.target.value })} /></div>
      </div>
      {f.tipo === "vision" && <label className="check"><input type="checkbox" checked={f.usa_anteojos} onChange={(e) => setF({ ...f, usa_anteojos: e.target.checked })} /> Usa anteojos</label>}
      <label>Notas</label><input value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="Lo que indicó el profesional" />
      <div style={{ marginTop: 10 }}><button>Agregar control</button></div>
    </form>
  );
}

function NuevaExterna({ id, onOk }: { id: string; onOk: () => void }) {
  const vacio = { fecha: hoy(), fuente: "", resumen: "", puntaje: "" };
  const [f, setF] = useState(vacio);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      await supabase.from("evaluaciones_externas").insert({ nino_id: id, fecha: f.fecha, fuente: f.fuente, resumen: f.resumen, puntaje: f.puntaje || null });
      setF(vacio); onOk();
    }}>
      <div className="grid forms">
        <div><label>Fecha</label><input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></div>
        <div><label>Fuente</label><input required value={f.fuente} onChange={(e) => setF({ ...f, fuente: e.target.value })} placeholder="ej. Informe del jardín, 2º trimestre" /></div>
        <div><label>Puntaje (si tiene)</label><input value={f.puntaje} onChange={(e) => setF({ ...f, puntaje: e.target.value })} /></div>
      </div>
      <label>Resumen</label>
      <textarea required value={f.resumen} onChange={(e) => setF({ ...f, resumen: e.target.value })} />
      <div style={{ marginTop: 10 }}><button>Agregar</button></div>
    </form>
  );
}
