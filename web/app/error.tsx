"use client";
import { useEffect } from "react";

// Pantalla amable ante cualquier error de la app (en lugar del "Application error" de Next).
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="login-wrap">
      <div className="card" style={{ maxWidth: 480, width: "100%" }}>
        <h1>Algo no cargó bien</h1>
        <p className="muted">Puede pasar justo después de una actualización de la app. Recargá la página para traer la versión nueva.</p>
        <div className="acciones">
          <button onClick={() => location.reload()}>Recargar</button>
          <button className="sec" onClick={() => reset()}>Reintentar</button>
        </div>
        <details style={{ marginTop: 12 }}><summary className="muted chico">Detalle técnico</summary>
          <pre className="chico" style={{ whiteSpace: "pre-wrap" }}>{error.message}</pre>
        </details>
      </div>
    </div>
  );
}
