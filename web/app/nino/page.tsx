"use client";
import Icon from "@/components/Icon";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import { EstadoSituacion, KoppitzRef, ManualidadRef } from "@/components/EstadoSituacion";
import {
  COMPARACION_TXT, TIPOS_TXT, edadMeses, edadTexto, supabase, type Analisis, type Dibujo, type EstadoSituacion as ES, type Nino,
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

  const analizados = dibujos.filter((d) => ultimo(d)?.etapa_estimada).reverse();

  const ultimoAn = analizados.length ? ultimo(analizados[analizados.length - 1]) : undefined;
  const ultimaEtapa = ultimoAn?.etapa_estimada ? etapas[ultimoAn.etapa_estimada]?.nombre : undefined;

  return (
    <>
      <Link href="/ninos/" className="muted row" style={{ gap: 4, textDecoration: "none", marginBottom: 12 }}>
        <Icon n="flecha" /> Volver
      </Link>

      <div className="bento tres">
        <div className="card destacada span-2">
          <div className="row entre" style={{ alignItems: "flex-start" }}>
            <div>
              <p className="muted chico" style={{ margin: 0 }}>{[nino.jardin, nino.sala].filter(Boolean).join(" · ") || "Ficha"}</p>
              <h1>{nino.apodo || nino.nombre}</h1>
              <p className="muted">{edadTexto(edadMeses(nino.fecha_nacimiento))}{!nino.activo && " · dado de baja"}</p>
            </div>
            <Link className="btn" href={`/nino/subir/?id=${id}`}><Icon n="mas" /> Subir producción</Link>
          </div>
        </div>
        <div className="card">
          <div className="cifra">{dibujos.length}</div>
          <div className="cifra-et">{dibujos.length === 1 ? "producción cargada" : "producciones cargadas"}</div>
          {ultimaEtapa && <p className="chico" style={{ marginTop: 10 }}><span className="muted">Última etapa:</span> <b>{ultimaEtapa}</b></p>}
        </div>
      </div>

      {editando
        ? <div className="card" style={{ marginBottom: 16 }}><EditarNino nino={nino} onClose={() => { setEditando(false); cargar(); }} /></div>
        : (
          <div className="row" style={{ marginBottom: 16 }}>
            <button className="sec" onClick={() => setEditando(true)}><Icon n="editar" /> Editar datos</button>
            <button className="sec" onClick={async () => {
              const msg = nino.activo ? "¿Dar de baja? Los dibujos se conservan." : "¿Reactivar?";
              if (!confirm(msg)) return;
              await supabase.from("ninos").update({ activo: !nino.activo }).eq("id", id);
              cargar();
            }}><Icon n={nino.activo ? "baja" : "recargar"} /> {nino.activo ? "Dar de baja" : "Reactivar"}</button>
          </div>
        )}

      {analizados.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2><Icon n="grafico" /> Evolución</h2>
          <div className="evo">
            {analizados.map((d) => {
              const a = ultimo(d)!;
              const et = a.etapa_estimada ? etapas[a.etapa_estimada] : undefined;
              return (
                <div key={d.id} className="evo-fila">
                  <span className="muted chico">{d.fecha_dibujo}</span>
                  <span className="chico">{edadTexto(a.edad_meses)}</span>
                  <span className="row" style={{ gap: 8 }}>
                    <span className="escalon" aria-hidden="true">
                      {[1, 2, 3, 4, 5, 6, 7].map((i) => <span key={i} className={i <= (et?.orden ?? 0) ? "on" : ""} />)}
                    </span>
                    {et?.nombre ?? "—"}
                  </span>
                  {a.puntaje_figura != null ? <span className="tag">Figura: {a.puntaje_figura} detalles</span> : <span />}
                </div>
              );
            })}
          </div>
          <p className="muted chico">Mirá la tendencia de varios meses, no una producción aislada.</p>
        </div>
      )}

      <h2 style={{ marginTop: 8 }}>Producciones</h2>
      {dibujos.length === 0 && <p className="muted">Todavía no hay producciones.</p>}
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
  const [corrigiendo, setCorrigiendo] = useState(false);
  return (
    <div className={`card prod${abierto ? " abierto" : ""}`}>
      {img && <img className="thumb" src={img} alt={`Producción del ${d.fecha_dibujo}`} />}
      <div className="cuerpo">
      <div className="row" style={{ gap: 6, marginTop: 4 }}>
        <span className="muted chico">{d.fecha_dibujo} · {d.contexto === "jardin" ? "jardín" : d.contexto}</span>
        {(d.tipo_detectado || d.tipo_produccion !== "auto") &&
          <span className="tag dur">{TIPOS_TXT[d.tipo_produccion !== "auto" ? d.tipo_produccion : d.tipo_detectado ?? "otro"]}</span>}
        {d.protocolo_estandar && <span className="tag info">Protocolo</span>}
        {d.material_provisto && <span className="tag">Material provisto</span>}
      </div>
      {d.etiqueta_texto && <div className="muted chico row" style={{ gap: 6, marginTop: 6 }}><Icon n="etiqueta" /> {d.etiqueta_texto}</div>}
      {aud && <audio src={aud} controls style={{ marginTop: 8 }} />}
      {d.relato && (
        <p className="relato">
          “{d.relato}”{d.relato_origen === "audio" && <span className="muted"> (transcripto)</span>}
        </p>
      )}

      {(d.estado === "pendiente" || d.estado === "procesando") && <p className="muted">Analizando…</p>}
      {d.estado === "error" && <p className="error">Error: {d.error_msg}</p>}

      {a && (
        <>
          <h3 style={{ marginTop: 10 }}>{a.etapa_estimada ? etapas[a.etapa_estimada]?.nombre : "Sin etapa gráfica (no aplica a este tipo)"}</h3>
          <span className={`tag ${({ acorde: "ok", adelantado: "info", por_debajo_del_rango: "warn" } as Record<string, string>)[a.comparacion ?? ""] ?? ""}`}>
            {COMPARACION_TXT[a.comparacion ?? "indeterminado"]}
          </span>
          <p>{a.descripcion}</p>
          {abierto && (
            <>
              {a.estado_situacion && "resumen" in a.estado_situacion && <EstadoSituacion e={a.estado_situacion as ES} />}
              {a.koppitz && <KoppitzRef k={a.koppitz} />}
              <ManualidadRef m={(a.indicadores as { manualidad?: Parameters<typeof ManualidadRef>[0]["m"] }).manualidad} />
              {Array.isArray((a.indicadores as { elementos_provistos?: string[] }).elementos_provistos) &&
                ((a.indicadores as { elementos_provistos: string[] }).elementos_provistos.length > 0) && (
                <p className="muted"><b>No contado (material provisto):</b>{" "}
                  {(a.indicadores as { elementos_provistos: string[] }).elementos_provistos.join(", ")}</p>
              )}
              <b>Para estimular</b>
              <ul className="clean">{a.sugerencias.map((s, i) => <li key={i}>{s}</li>)}</ul>
              <details><summary className="muted">Indicadores</summary>
                <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{JSON.stringify(a.indicadores, null, 2)}</pre>
              </details>
              <p className="muted">Confianza {Math.round((a.confianza ?? 0) * 100)}% · {a.modelo}</p>
            </>
          )}
        </>
      )}
      <div className="acciones">
      {a && <button className="sec" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>{abierto ? "Ver menos" : "Ver análisis completo"}</button>}
      <button className="sec" onClick={async () => {
        await supabase.functions.invoke("analizar-dibujo", { body: { dibujo_id: d.id } });
        onChange();
      }}><Icon n="recargar" /> Re-analizar</button>
      <button className="sec" onClick={() => setCorrigiendo(!corrigiendo)} aria-expanded={corrigiendo}><Icon n="editar" /> Corregir datos</button>
      </div>
      {corrigiendo && <CorregirDibujo d={d} onOk={() => { setCorrigiendo(false); onChange(); }} />}
      </div>
    </div>
  );
}

function EditarNino({ nino, onClose }: { nino: Nino; onClose: () => void }) {
  const [f, setF] = useState({
    nombre: nino.nombre, apodo: nino.apodo ?? "", fecha_nacimiento: nino.fecha_nacimiento,
    jardin: nino.jardin ?? "", sala: nino.sala ?? "", notas: nino.notas ?? "", sexo: nino.sexo ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.value });

  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const { error } = await supabase.from("ninos").update({
        nombre: f.nombre, apodo: f.apodo || null, fecha_nacimiento: f.fecha_nacimiento,
        jardin: f.jardin || null, sala: f.sala || null, notas: f.notas || null,
        sexo: (f.sexo || null) as Nino["sexo"],
      }).eq("id", nino.id);
      if (error) setError(error.message); else onClose();
    }}>
      <h2>Editar datos</h2>
      <div className="grid forms">
        <div><label>Nombre</label><input required value={f.nombre} onChange={set("nombre")} /></div>
        <div><label>Apodo</label><input value={f.apodo} onChange={set("apodo")} /></div>
        <div><label>Fecha de nacimiento</label><input type="date" required value={f.fecha_nacimiento} onChange={set("fecha_nacimiento")} /></div>
        <div><label>Jardín / escuela</label><input value={f.jardin} onChange={set("jardin")} /></div>
        <div><label>Sala / grado</label><input value={f.sala} onChange={set("sala")} /></div>
        <div><label>Sexo (para normas de Koppitz)</label>
          <select value={f.sexo} onChange={set("sexo")}>
            <option value="">Prefiero no cargar</option><option value="F">Nena</option><option value="M">Varón</option>
          </select></div>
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

// Permite corregir el contexto (ayuda, material provisto) y el relato transcripto, y volver a analizar.
function CorregirDibujo({ d, onOk }: { d: Dibujo; onOk: () => void }) {
  const [f, setF] = useState({
    ayuda_adulto: d.ayuda_adulto, material_provisto: d.material_provisto ?? "",
    relato: d.relato ?? "", protocolo_estandar: d.protocolo_estandar, tipo_produccion: d.tipo_produccion,
    fecha_dibujo: d.fecha_dibujo,
  });
  const [estado, setEstado] = useState<string | null>(null);
  return (
    <div className="superficie" style={{ marginTop: 10, padding: 16, background: "var(--superficie-2)" }}>
      <label style={{ marginTop: 0 }}>Tipo de producción</label>
      <select value={f.tipo_produccion} onChange={(e) => setF({ ...f, tipo_produccion: e.target.value })}>
        {Object.entries(TIPOS_TXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <label>Fecha</label>
      <input type="date" value={f.fecha_dibujo} onChange={(e) => setF({ ...f, fecha_dibujo: e.target.value })} />
      <label>Ayuda de un adulto</label>
      <select value={f.ayuda_adulto} onChange={(e) => setF({ ...f, ayuda_adulto: e.target.value })}>
        <option value="ninguna">Ninguna</option><option value="parcial">Algo</option>
        <option value="mucha">Mucha</option><option value="no_se">No sé</option>
      </select>
      <label>Material provisto (lo que no hizo ella/él)</label>
      <input value={f.material_provisto} placeholder="Ej: la remera era un recorte de la seño"
        onChange={(e) => setF({ ...f, material_provisto: e.target.value })} />
      <label>Relato</label>
      <textarea value={f.relato} onChange={(e) => setF({ ...f, relato: e.target.value })} />
      <label className="check">
        <input type="checkbox" checked={f.protocolo_estandar}
          onChange={(e) => setF({ ...f, protocolo_estandar: e.target.checked })} />
        Se hizo con el protocolo estandarizado
      </label>
      <button disabled={!!estado} onClick={async () => {
        setEstado("Guardando…");
        await supabase.from("dibujos").update({
          ayuda_adulto: f.ayuda_adulto, material_provisto: f.material_provisto || null,
          relato: f.relato || null, protocolo_estandar: f.protocolo_estandar,
          tipo_produccion: f.tipo_produccion, fecha_dibujo: f.fecha_dibujo, fecha_desde_etiqueta: false,
          relato_origen: f.relato ? (d.relato_origen ?? "texto") : null,
        }).eq("id", d.id);
        setEstado("Analizando…");
        await supabase.functions.invoke("analizar-dibujo", { body: { dibujo_id: d.id } });
        onOk();
      }}>{estado ?? "Guardar y re-analizar"}</button>
    </div>
  );
}
