"use client";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import { supabase } from "@/lib/supabase";

const leer = () => { try { return localStorage.getItem("tema"); } catch { return null; } };
const guardar = (t: string) => { try { localStorage.setItem("tema", t); } catch { /* sin storage */ } };

// Aplica el tema antes de pintar (se inyecta en <head>) para evitar el parpadeo.
export const SCRIPT_TEMA = `try{var t=localStorage.getItem("tema")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}`;

export default function BarraUsuario() {
  const [tema, setTema] = useState<"light" | "dark">("light");
  const [logueado, setLogueado] = useState(false);

  useEffect(() => {
    const t = (leer() ?? document.documentElement.dataset.theme ?? "light") as "light" | "dark";
    setTema(t);
    supabase.auth.getSession().then(({ data }) => setLogueado(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setLogueado(!!s));
    return () => sub.subscription.unsubscribe();
  }, []);

  function cambiar() {
    const t = tema === "dark" ? "light" : "dark";
    setTema(t);
    document.documentElement.dataset.theme = t;
    guardar(t);
  }

  return (
    <div className="row" style={{ gap: 6 }}>
      <button className="sec icono" onClick={cambiar}
        aria-label={tema === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}>
        <Icon n={tema === "dark" ? "sol" : "luna"} />
      </button>
      {logueado && (
        <button className="sec icono" aria-label="Cerrar sesión"
          onClick={async () => { await supabase.auth.signOut(); location.reload(); }}>
          <Icon n="salir" />
        </button>
      )}
    </div>
  );
}
