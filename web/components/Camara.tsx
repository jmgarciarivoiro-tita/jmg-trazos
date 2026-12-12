"use client";
import Icon from "@/components/Icon";
import { useEffect, useRef, useState } from "react";

// Cámara dentro de la app (getUserMedia). Requiere HTTPS o localhost.
// Si no hay permiso o el navegador no la soporta, ofrece la cámara nativa o la galería.
export default function Camara({ onFoto }: { onFoto: (b: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [activa, setActiva] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apagar = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setActiva(false);
  };
  useEffect(() => apagar, []);

  async function encender() {
    setError(null);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      });
      setActiva(true);
      requestAnimationFrame(() => {
        if (video.current && stream.current) {
          video.current.srcObject = stream.current;
          video.current.play();
        }
      });
    } catch {
      setError("No se pudo abrir la cámara. Revisá el permiso del navegador o usá la opción de abajo.");
    }
  }

  function capturar() {
    const v = video.current;
    if (!v) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) { onFoto(b); apagar(); } }, "image/jpeg", 0.92);
  }

  return (
    <div>
      {activa ? (
        <div className="camara">
          <video ref={video} playsInline muted />
          <div className="marco" aria-hidden="true" />
          <div className="row" style={{ justifyContent: "center", marginTop: 8 }}>
            <button type="button" className="disparo" onClick={capturar} aria-label="Sacar foto" />
            <button type="button" className="sec" onClick={apagar}>Cancelar</button>
          </div>
          <p className="muted" style={{ textAlign: "center" }}>Encuadrá la hoja entera dentro del marco</p>
        </div>
      ) : (
        <div className="row">
          <button type="button" onClick={encender}><Icon n="camara" /> Abrir cámara</button>
          <label className="btn sec" style={{ margin: 0 }}>
            <Icon n="galeria" /> Elegir una de la galería
            <input type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFoto(f);
            }} />
          </label>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
