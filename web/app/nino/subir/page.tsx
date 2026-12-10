"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import Camara from "@/components/Camara";
import Grabador, { type Audio } from "@/components/Grabador";
import { prepararImagen } from "@/lib/imagen";
import { supabase, type Nino } from "@/lib/supabase";

export default function SubirPage() {
  return (
    <Suspense fallback={<p className="muted">Cargando…</p>}>
      <AuthGate>{() => <Subir />}</AuthGate>
    </Suspense>
  );
}

function Subir() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [nino, setNino] = useState<Nino | null>(null);
  const [foto, setFoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [modo, setModo] = useState<"audio" | "texto">("audio");
  const [audio, setAudio] = useState<Audio | null>(null);
  const [f, setF] = useState({
    fecha_dibujo: new Date().toISOString().slice(0, 10), contexto: "casa", consigna: "libre", relato: "",
  });
  const [estado, setEstado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id) supabase.from("ninos").select("*").eq("id", id).single().then(({ data }) => setNino(data as Nino));
  }, [id]);

  function elegirFoto(b: Blob) {
    setFoto(b);
    setPreview(URL.createObjectURL(b));
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!foto || !nino) return;
    setError(null);
    try {
      const carpeta = `${nino.familia_id}/${nino.id}`;
      const uid = crypto.randomUUID();

      setEstado("Preparando foto…");
      const jpg = await prepararImagen(foto);
      const path = `${carpeta}/${uid}.jpg`;
      setEstado("Subiendo foto…");
      const up = await supabase.storage.from("dibujos").upload(path, jpg, { contentType: "image/jpeg" });
      if (up.error) throw up.error;

      let audio_path: string | null = null;
      if (modo === "audio" && audio) {
        setEstado("Subiendo audio…");
        audio_path = `${carpeta}/${uid}.${audio.ext}`;
        const ua = await supabase.storage.from("dibujos").upload(audio_path, audio.blob, { contentType: audio.mime });
        if (ua.error) throw ua.error;
      }

      const { data: dib, error: insErr } = await supabase.from("dibujos").insert({
        nino_id: nino.id, familia_id: nino.familia_id, storage_path: path, audio_path,
        relato: modo === "texto" ? (f.relato || null) : null,
        relato_origen: modo === "texto" ? (f.relato ? "texto" : null) : (audio ? "audio" : null),
        fecha_dibujo: f.fecha_dibujo, contexto: f.contexto, consigna: f.consigna,
      }).select("id").single();
      if (insErr) throw insErr;

      // El análisis (y la transcripción del audio) corre en segundo plano.
      supabase.functions.invoke("analizar-dibujo", { body: { dibujo_id: dib.id } });
      router.push(`/nino/?id=${nino.id}`);
    } catch (err) {
      setEstado(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!nino) return <p className="muted">Cargando…</p>;

  return (
    <form className="card" onSubmit={guardar}>
      <h1>Nuevo dibujo de {nino.apodo || nino.nombre}</h1>

      <h2>1. Foto</h2>
      {preview ? (
        <>
          <img className="thumb" src={preview} alt="vista previa" style={{ objectFit: "contain" }} />
          <button type="button" className="sec" style={{ marginTop: 8 }} onClick={() => { setFoto(null); setPreview(null); }}>
            Sacar otra
          </button>
        </>
      ) : <Camara onFoto={elegirFoto} />}

      <h2>2. ¿Qué te contó de su dibujo?</h2>
      <div className="tabs">
        <button type="button" className={modo === "audio" ? "" : "sec"} onClick={() => setModo("audio")}>🎙️ Audio</button>
        <button type="button" className={modo === "texto" ? "" : "sec"} onClick={() => setModo("texto")}>✍️ Escribir</button>
      </div>
      {modo === "audio" ? (
        <>
          <p className="muted">Grabalo a ella contando su dibujo, o contalo vos. Se transcribe solo.</p>
          <Grabador onAudio={setAudio} />
        </>
      ) : (
        <textarea placeholder="Ej: “Es mamá y yo en la plaza, y el sol está contento”"
          value={f.relato} onChange={(e) => setF({ ...f, relato: e.target.value })} />
      )}

      <h2>3. Datos</h2>
      <div className="grid">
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
            <option value="otro">Otra</option>
          </select></div>
      </div>

      <div style={{ marginTop: 16 }}>
        <button disabled={!foto || !!estado}>{estado ?? "Guardar y analizar"}</button>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
