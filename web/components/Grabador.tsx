"use client";
import Icon from "@/components/Icon";
import { useEffect, useRef, useState } from "react";

export type Audio = { blob: Blob; mime: string; ext: string; segundos: number };

const MAX_SEG = 120;

function formatoSoportado(): { mime: string; ext: string } {
  const opciones = [
    { mime: "audio/webm;codecs=opus", ext: "webm" }, // Chrome / Android
    { mime: "audio/webm", ext: "webm" },
    { mime: "audio/mp4", ext: "m4a" },                // Safari / iPhone
    { mime: "audio/ogg;codecs=opus", ext: "ogg" },
  ];
  return opciones.find((o) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(o.mime))
    ?? { mime: "", ext: "webm" };
}

// Graba el relato del chico. Hasta 2 minutos; se puede escuchar y descartar antes de guardar.
export default function Grabador({ onAudio }: { onAudio: (a: Audio | null) => void }) {
  const rec = useRef<MediaRecorder | null>(null);
  const partes = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const segRef = useRef(0);
  const [grabando, setGrabando] = useState(false);
  const [seg, setSeg] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  async function empezar() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const fmt = formatoSoportado();
      const r = new MediaRecorder(stream, fmt.mime ? { mimeType: fmt.mime } : undefined);
      partes.current = [];
      r.ondataavailable = (e) => e.data.size && partes.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = (r.mimeType || fmt.mime || "audio/webm").split(";")[0];
        const blob = new Blob(partes.current, { type: mime });
        setUrl(URL.createObjectURL(blob));
        onAudio({ blob, mime, ext: mime.includes("mp4") ? "m4a" : fmt.ext, segundos: segRef.current });
      };
      rec.current = r;
      r.start();
      setGrabando(true);
      segRef.current = 0; setSeg(0);
      timer.current = setInterval(() => {
        segRef.current += 1; setSeg(segRef.current);
        if (segRef.current >= MAX_SEG) parar();
      }, 1000);
    } catch {
      setError("No se pudo usar el micrófono. Revisá el permiso del navegador.");
    }
  }
  function parar() {
    if (timer.current) clearInterval(timer.current);
    rec.current?.state === "recording" && rec.current.stop();
    setGrabando(false);
  }

  function descartar() {
    setUrl(null); setSeg(0);
    onAudio(null);
  }

  const mmss = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`;

  return (
    <div>
      {!grabando && !url && <button type="button" className="sec" onClick={empezar}><Icon n="mic" /> Grabar audio</button>}
      {grabando && (
        <div className="row">
          <span className="rec" /> <b>{mmss}</b>
          <button type="button" onClick={parar}><Icon n="stop" /> Terminar</button>
        </div>
      )}
      {url && !grabando && (
        <div className="row">
          <audio src={url} controls style={{ flex: 1, minWidth: 200 }} />
          <button type="button" className="sec" onClick={descartar}>Descartar</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
