"use client";
import Icon from "@/components/Icon";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import Camara from "@/components/Camara";
import Grabador, { type Audio } from "@/components/Grabador";
import { prepararImagen } from "@/lib/imagen";
import { supabase, TIPOS_TXT, type Nino } from "@/lib/supabase";

export default function SubirPage() {
  return (
    <Suspense fallback={<p className="muted">Cargando…</p>}>
      <AuthGate>{() => <Subir />}</AuthGate>
    </Suspense>
  );
}

type Foto = { blob: Blob; url: string };

function Subir() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [nino, setNino] = useState<Nino | null>(null);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [modo, setModo] = useState<"audio" | "texto">("audio");
  const [audio, setAudio] = useState<Audio | null>(null);
  const [f, setF] = useState({
    fecha_dibujo: new Date().toISOString().slice(0, 10), contexto: "jardin", consigna: "libre", relato: "",
    ayuda_adulto: "no_se", material_provisto: "", protocolo_estandar: false,
    tipo_produccion: "auto", fecha_desde_etiqueta: true,
  });
  const [estado, setEstado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const varias = fotos.length > 1;

  useEffect(() => {
    if (id) supabase.from("ninos").select("*").eq("id", id).single().then(({ data }) => setNino(data as Nino));
  }, [id]);

  const agregar = (bs: Blob[]) => setFotos((prev) => [...prev, ...bs.map((blob) => ({ blob, url: URL.createObjectURL(blob) }))]);
  const quitar = (i: number) => setFotos((prev) => prev.filter((_, j) => j !== i));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!fotos.length || !nino) return;
    setError(null);
    const carpeta = `${nino.familia_id}/${nino.id}`;
    const ids: string[] = [];
    try {
      // Primero se preparan todas: si alguna no se puede leer, se avisa antes de subir nada.
      const jpgs: Blob[] = [];
      for (let i = 0; i < fotos.length; i++) {
        setEstado(`Preparando ${i + 1} de ${fotos.length}…`);
        try { jpgs.push(await prepararImagen(fotos[i].blob)); }
        catch (err) {
          throw new Error(`${fotos.length > 1 ? `Foto ${i + 1}: ` : ""}${err instanceof Error ? err.message : String(err)}`);
        }
      }
      for (let i = 0; i < fotos.length; i++) {
        const uid = crypto.randomUUID();
        setEstado(`Subiendo ${i + 1} de ${fotos.length}…`);
        const jpg = jpgs[i];
        const path = `${carpeta}/${uid}.jpg`;
        const up = await supabase.storage.from("dibujos").upload(path, jpg, { contentType: "image/jpeg" });
        if (up.error) throw up.error;

        // El relato (audio o texto) solo aplica cuando se sube una producción.
        let audio_path: string | null = null;
        if (!varias && modo === "audio" && audio) {
          audio_path = `${carpeta}/${uid}.${audio.ext}`;
          const ua = await supabase.storage.from("dibujos").upload(audio_path, audio.blob, { contentType: audio.mime });
          if (ua.error) throw ua.error;
        }
        const relatoTexto = !varias && modo === "texto" ? (f.relato || null) : null;

        const { data: dib, error: insErr } = await supabase.from("dibujos").insert({
          nino_id: nino.id, familia_id: nino.familia_id, storage_path: path, audio_path,
          relato: relatoTexto,
          relato_origen: relatoTexto ? "texto" : (audio_path ? "audio" : null),
          fecha_dibujo: f.fecha_dibujo, contexto: f.contexto, consigna: f.consigna,
          ayuda_adulto: f.ayuda_adulto, material_provisto: f.material_provisto || null,
          protocolo_estandar: f.protocolo_estandar, tipo_produccion: f.tipo_produccion,
          fecha_desde_etiqueta: f.fecha_desde_etiqueta,
        }).select("id").single();
        if (insErr) throw insErr;
        ids.push(dib.id);
      }

      // Análisis de a uno, en segundo plano. El plan gratuito de Groq admite ~1 análisis por minuto,
      // así que dejamos 60 s entre cada uno (la función además reintenta si igual choca con el límite).
      (async () => {
        for (let i = 0; i < ids.length; i++) {
          if (i > 0) await new Promise((ok) => setTimeout(ok, 60_000));
          await supabase.functions.invoke("analizar-dibujo", { body: { dibujo_id: ids[i] } });
        }
      })();
      router.push(`/nino/?id=${nino.id}`);
    } catch (err) {
      setEstado(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!nino) return <p className="muted">Cargando…</p>;

  return (
    <form onSubmit={guardar}>
      <Link href={`/nino/?id=${nino.id}`} className="muted row" style={{ gap: 4, textDecoration: "none", marginBottom: 12 }}>
        <Icon n="flecha" /> Volver a {nino.apodo || nino.nombre}
      </Link>
      <h1 style={{ marginBottom: 16 }}>Nueva producción</h1>

      <div className="card protocolo" style={{ marginBottom: 16 }}>
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" checked={f.protocolo_estandar}
            onChange={(e) => setF({ ...f, protocolo_estandar: e.target.checked,
              consigna: e.target.checked ? "figura_humana" : f.consigna,
              tipo_produccion: e.target.checked ? "dibujo" : f.tipo_produccion,
              contexto: e.target.checked ? "casa" : f.contexto,
              ayuda_adulto: e.target.checked ? "ninguna" : f.ayuda_adulto })} />
          <b>Dibujo con protocolo estandarizado</b>
        </label>
        {f.protocolo_estandar && (
          <ul className="clean muted">
            <li>Hoja blanca A4 vertical y lápiz negro (goma permitida). Nada de colores ni modelos a la vista.</li>
            <li>Consigna, una sola vez: <i>“Dibujá una persona entera, lo mejor que puedas”</i>.</li>
            <li>Sin ayuda ni sugerencias. Si pregunta, respondé “como vos quieras”.</li>
            <li>Ideal: cada 2 o 3 meses, en un momento tranquilo.</li>
          </ul>
        )}
      </div>

      <div className="bento">
      <div className="card span-2">
      <h2><span className="paso">1</span>Foto{varias ? "s" : ""}</h2>
      {fotos.length > 0 && (
        <div className="miniaturas">
          {fotos.map((x, i) => (
            <div key={x.url} className="mini">
              <img src={x.url} alt={`producción ${i + 1}`}
                onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = "hidden"; }} />
              <span className="mini-txt">Foto {i + 1}</span>
              <button type="button" className="sec" onClick={() => quitar(i)} aria-label={`Quitar foto ${i + 1}`}><Icon n="cerrar" /></button>
            </div>
          ))}
        </div>
      )}
      {fotos.length === 0 && <Camara onFoto={(b) => agregar([b])} />}
      <label className="btn sec" style={{ marginTop: 10 }}>
        <Icon n="carpeta" /> {fotos.length ? "Agregar más de la galería" : "Subir varias (carpeta del jardín)"}
        <input type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => {
          agregar(Array.from(e.target.files ?? []));
          e.target.value = "";
        }} />
      </label>

      </div>

      {!varias && (
        <div className="card span-2">
          <h2><span className="paso">2</span>¿Qué te contó de su producción?</h2>
          <div className="tabs" role="tablist">
            <button type="button" role="tab" aria-selected={modo === "audio"} className={modo === "audio" ? "activo" : ""} onClick={() => setModo("audio")}><Icon n="mic" /> Audio</button>
            <button type="button" role="tab" aria-selected={modo === "texto"} className={modo === "texto" ? "activo" : ""} onClick={() => setModo("texto")}><Icon n="texto" /> Escribir</button>
          </div>
          {modo === "audio" ? (
            <>
              <p className="muted">Grabala a ella contando lo que hizo, o contalo vos. Se transcribe solo.</p>
              <Grabador onAudio={setAudio} />
            </>
          ) : (
            <textarea placeholder="Ej: “Es mamá y yo en la plaza, y el sol está contento”"
              value={f.relato} onChange={(e) => setF({ ...f, relato: e.target.value })} />
          )}
        </div>
      )}
      {varias && <p className="muted span-2">Con varias fotos no se carga relato. Lo podés agregar después en cada una con “Corregir datos”.
        Se analizan de a una por minuto: dejá la app abierta hasta que terminen.</p>}

      <div className="card">
      <h2><span className="paso">{varias ? "2" : "3"}</span>Datos {varias && <span className="muted chico">(se aplican a todas)</span>}</h2>
      <div className="grid forms">
        <div><label>Tipo de producción</label>
          <select value={f.tipo_produccion} onChange={(e) => setF({ ...f, tipo_produccion: e.target.value })}>
            {Object.entries(TIPOS_TXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div><label>Fecha</label>
          <input type="date" value={f.fecha_dibujo} onChange={(e) => setF({ ...f, fecha_dibujo: e.target.value })} /></div>
        <div><label>Dónde lo hizo</label>
          <select value={f.contexto} onChange={(e) => setF({ ...f, contexto: e.target.value })}>
            <option value="casa">Casa</option><option value="jardin">Jardín</option><option value="otro">Otro</option>
          </select></div>
        <div><label>Consigna</label>
          <select value={f.consigna} onChange={(e) => setF({ ...f, consigna: e.target.value })}>
            <option value="libre">Libre</option>
            <option value="figura_humana">Dibujar una persona</option>
            <option value="familia">Dibujar a la familia</option>
            <option value="copia_formas">Copiar formas</option>
            <option value="otro">Otra (actividad del jardín)</option>
          </select></div>
      </div>
      <label className="check">
        <input type="checkbox" checked={f.fecha_desde_etiqueta}
          onChange={(e) => setF({ ...f, fecha_desde_etiqueta: e.target.checked })} />
        Si tiene etiqueta del jardín con el mes (ej. “NOVIEMBRE: …”), usar esa fecha
      </label>

      </div>

      <div className="card">
      <h2><span className="paso">{varias ? "3" : "4"}</span>¿Cómo lo hizo?</h2>
      <div className="grid forms">
        <div><label>Ayuda de un adulto</label>
          <select value={f.ayuda_adulto} onChange={(e) => setF({ ...f, ayuda_adulto: e.target.value })}>
            <option value="ninguna">Ninguna</option><option value="parcial">Algo</option>
            <option value="mucha">Mucha</option><option value="no_se">No sé (lo hizo en el jardín)</option>
          </select></div>
        <div><label>Material provisto</label>
          <input value={f.material_provisto} placeholder="Ej: formas precortadas por la seño"
            onChange={(e) => setF({ ...f, material_provisto: e.target.value })} /></div>
      </div>
      <p className="muted">Lo que no hizo ella/él (láminas, recortes, plantillas, letras impresas) no se cuenta en el análisis.</p>
      </div>
      </div>

      <div className="card destacada row entre">
        <span>{fotos.length ? `${fotos.length} ${fotos.length === 1 ? "producción lista" : "producciones listas"} para analizar` : "Agregá al menos una foto"}</span>
        <button disabled={!fotos.length || !!estado}>
          {estado ?? (varias ? `Guardar y analizar ${fotos.length} producciones` : "Guardar y analizar")}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
