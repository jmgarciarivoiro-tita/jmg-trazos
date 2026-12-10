"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import {
  COMPARACION_TXT, edadMeses, edadTexto, supabase, type Analisis, type Dibujo, type Nino,
} from "@/lib/supabase";

type Etapa = { codigo: string; nombre: string; orden: number };

export default function NinoPage() {
  return (
    <Suspense fallback={<p className="muted">Cargando…</p>}>
      <AuthGate>{() => <Detalle />}</AuthGate>
    </Suspense>
  );
}

const ultimo = (d: Dibujo): Analisis | undefined =>
  [...(d.analisis ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

function Detalle() {
  const id = useSearchParams().get("id") ?? "";
  const [nino, setNino] = useState<Nino | null>(null);
  const [dibujos, setDibujos] = useState<Dibujo[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [etapas, setEtapas] = useState<Record<string, Etapa>>({});
  const [editando, setEditando] = useState(false);

  const cargar = useCallback(async () => {
    if (!id) return;
    const [{ data: n }, { data: d }, { data: r }] = await Promise.all([
      supabase.from("ninos").select("*").eq("id", id).single(),
      supabase.from("dibujos").select("*, analisis(*)").eq("nino_id", id).order("fecha_dibujo", { ascending: false }),
      supabase.from("rubrica_etapas").select("codigo, nombre, orden"),
    ]);
    setNino(n as Nino);
    const lista = (d ?? []) as Dibujo[];
    setDibujos(lista);
    setEtapas(Object.fromEntries((r ?? []).map((e: Etapa) => [e.codigo, e])));
    const paths = lista.flatMap((x) => [x.storage_path, x.audio_path].filter(Boolean) as string[]);
    if (paths.length) {
      const { data: signed } = await supabase.storage.from("dibujos").createSignedUrls(paths, 3600);
      setUrls(Object.fromEntries((signed ?? []).map((s) => [s.path ?? "", s.signedUrl ?? ""])));
    }
  }, [id]);

  useEffect(() => { cargar(); }, [cargar]);

  // Refresca mientras haya dibujos procesándose
  useEffect(() => {
    if (!dibujos.some((d) => d.estado === "pendiente" || d.estado === "procesando")) return;
    const t = setTimeout(cargar, 4000);
    return () => clearTimeout(t);
  }, [dibujos, cargar]);

  if (!nino) return <p className="muted">Cargando…</p>;

  const analizados = dibujos.filter((d) => ultimo(d)).reverse();

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{nino.apodo || nino.nombre} <span className="muted">· {edadTexto(edadMeses(nino.fecha_nacimiento))}</span></h1>
        <Link className="btn" href={`/nino/subir/?id=${id}`}>+ Subir dibujo</Link>
      </div>

      {editando
        ? <EditarNino nino={nino} onClose={() => { setEditando(false); cargar(); }} />
        : (
          <div className="row">
            <button className="sec" onClick={() => setEditando(true)}>Editar datos</button>
            <button className="sec" onClick={async () => {
              const msg = nino.activo ? "¿Dar de baja? Los dibujos se conservan." : "¿Reactivar?";
              if (!confirm(msg)) return;
              await supabase.from("ninos").update({ activo: !nino.activo }).eq("id", id);
              cargar();
            }}>{nino.activo ? "Dar de baja" : "Reactivar"}</button>
          </div>
        )}

      {analizados.length > 0 && (
        <>
          <h2>Evolución</h2>
          <div className="card">
            {analizados.map((d) => {
              const a = ultimo(d)!;
              const et = a.etapa_estimada ? etapas[a.etapa_estimada] : undefined;
              return (
                <div key={d.id} className="row" style={{ padding: "4px 0" }}>
                  <span className="muted" style={{ width: 92 }}>{d.fecha_dibujo}</span>
                  <span style={{ width: 120 }}>{edadTexto(a.edad_meses)}</span>
                  <span style={{ flex: 1 }}>{"●".repeat(et?.orden ?? 0)} {et?.nombre ?? "—"}</span>
                  {a.puntaje_figura != null && <span className="tag">figura: {a.puntaje_figura} detalles</span>}
                </div>
              );
            })}
            <p className="muted">Mirá la tendencia de varios meses, no un dibujo aislado.</p>
          </div>
        </>
      )}

      <h2>Dibujos</h2>
      {dibujos.length === 0 && <p className="muted">Todavía no hay dibujos.</p>}
      <div className="grid">
        {dibujos.map((d) => (
          <TarjetaDibujo key={d.id} d={d} img={urls[d.storage_path]} aud={d.audio_path ? urls[d.audio_path] : undefined}
            etapas={etapas} onChange={cargar} />
        ))}
      </div>
    </>
  );
}

function TarjetaDibujo({ d, img, aud, etapas, onChange }: {
  d: Dibujo; img?: string; aud?: string; etapas: Record<string, Etapa>; onChange: () => void;
}) {
  const a = ultimo(d);
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="card">
      {img && <img className="thumb" src={img} alt="dibujo" />}
      <div className="muted" style={{ marginTop: 6 }}>{d.fecha_dibujo} · {d.contexto} · {d.consigna}</div>
      {aud && <audio src={aud} controls style={{ width: "100%", marginTop: 6 }} />}
      {d.relato && (
        <p style={{ fontStyle: "italic" }}>
          “{d.relato}”{d.relato_origen === "audio" && <span className="muted"> (transcripto)</span>}
        </p>
      )}

      {(d.estado === "pendiente" || d.estado === "procesando") && <p className="muted">Analizando…</p>}
      {d.estado === "error" && <p className="error">Error: {d.error_msg}</p>}

      {a && (
        <>
          <p><b>{a.etapa_estimada ? etapas[a.etapa_estimada]?.nombre : "—"}</b>{" "}
            <span className={`tag ${a.comparacion === "por_debajo_del_rango" ? "warn" : ""}`}>
              {COMPARACION_TXT[a.comparacion ?? "indeterminado"]}
            </span>
          </p>
          <p>{a.descripcion}</p>
          {abierto && (
            <>
              <b>Para estimular</b>
              <ul className="clean">{a.sugerencias.map((s, i) => <li key={i}>{s}</li>)}</ul>
              <details><summary className="muted">Indicadores</summary>
                <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{JSON.stringify(a.indicadores, null, 2)}</pre>
              </details>
              <p className="muted">Confianza {Math.round((a.confianza ?? 0) * 100)}%</p>
            </>
          )}
          <button className="sec" onClick={() => setAbierto(!abierto)}>{abierto ? "Menos" : "Ver más"}</button>
        </>
      )}
      {" "}
      <button className="sec" onClick={async () => {
        await supabase.functions.invoke("analizar-dibujo", { body: { dibujo_id: d.id } });
        onChange();
      }}>Re-analizar</button>
    </div>
  );
}

function EditarNino({ nino, onClose }: { nino: Nino; onClose: () => void }) {
  const [f, setF] = useState({
    nombre: nino.nombre, apodo: nino.apodo ?? "", fecha_nacimiento: nino.fecha_nacimiento,
    jardin: nino.jardin ?? "", sala: nino.sala ?? "", notas: nino.notas ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const { error } = await supabase.from("ninos").update({
        nombre: f.nombre, apodo: f.apodo || null, fecha_nacimiento: f.fecha_nacimiento,
        jardin: f.jardin || null, sala: f.sala || null, notas: f.notas || null,
      }).eq("id", nino.id);
      if (error) setError(error.message); else onClose();
    }}>
      <div className="grid">
        <div><label>Nombre</label><input required value={f.nombre} onChange={set("nombre")} /></div>
        <div><label>Apodo</label><input value={f.apodo} onChange={set("apodo")} /></div>
        <div><label>Fecha de nacimiento</label><input type="date" required value={f.fecha_nacimiento} onChange={set("fecha_nacimiento")} /></div>
        <div><label>Jardín / escuela</label><input value={f.jardin} onChange={set("jardin")} /></div>
        <div><label>Sala / grado</label><input value={f.sala} onChange={set("sala")} /></div>
      </div>
      <label>Notas</label><textarea value={f.notas} onChange={set("notas")} />
      <div className="row" style={{ marginTop: 12 }}>
        <button>Guardar</button>
        <button type="button" className="sec" onClick={onClose}>Cancelar</button>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
