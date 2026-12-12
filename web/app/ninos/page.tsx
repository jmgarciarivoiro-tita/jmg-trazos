"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import { edadMeses, edadTexto, supabase, type Nino } from "@/lib/supabase";

type Familia = { id: string; nombre: string };

export default function NinosPage() {
  return <AuthGate>{() => <Ninos />}</AuthGate>;
}

function Ninos() {
  const [familia, setFamilia] = useState<Familia | null | undefined>(undefined);
  const [ninos, setNinos] = useState<Nino[]>([]);
  const [verBajas, setVerBajas] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const { data: fams } = await supabase.from("familias").select("id, nombre").limit(1);
    const fam = fams?.[0] ?? null;
    setFamilia(fam);
    if (!fam) return;
    const { data } = await supabase.from("ninos").select("*").eq("familia_id", fam.id).order("fecha_nacimiento");
    setNinos((data ?? []) as Nino[]);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  if (familia === undefined) return <p className="muted">Cargando…</p>;
  if (familia === null) return <CrearFamilia onOk={cargar} />;

  const lista = ninos.filter((n) => verBajas || n.activo);

  return (
    <>
      <h1>{familia.nombre}</h1>
      <div className="grid">
        {lista.map((n) => (
          <Link key={n.id} href={`/nino/?id=${n.id}`} className="card" style={{ color: "inherit", textDecoration: "none" }}>
            <b>{n.apodo || n.nombre}</b> {!n.activo && <span className="tag warn">baja</span>}
            <div className="muted">{edadTexto(edadMeses(n.fecha_nacimiento))}</div>
            {(n.jardin || n.sala) && <div className="muted">{[n.jardin, n.sala].filter(Boolean).join(" · ")}</div>}
          </Link>
        ))}
      </div>
      <label className="row" style={{ color: "inherit" }}>
        <input type="checkbox" style={{ width: "auto" }} checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} />
        Mostrar dados de baja
      </label>

      <h2>Alta de niño/a</h2>
      <AltaNino familiaId={familia.id} onOk={cargar} onError={setError} />

      <h2>Sumar a otro adulto</h2>
      <Invitar familiaId={familia.id} />
      {error && <p className="error">{error}</p>}
    </>
  );
}

function CrearFamilia({ onOk }: { onOk: () => void }) {
  const [nombre, setNombre] = useState("Familia García");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="card">
      <h1>Primer paso: crear tu familia</h1>
      <label>Nombre</label>
      <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <div style={{ marginTop: 12 }}>
        <button onClick={async () => {
          const { error } = await supabase.rpc("crear_familia", { p_nombre: nombre });
          if (error) setError(error.message); else onOk();
        }}>Crear</button>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

function AltaNino({ familiaId, onOk, onError }: { familiaId: string; onOk: () => void; onError: (e: string | null) => void }) {
  const vacio = { nombre: "", apodo: "", fecha_nacimiento: "", jardin: "", sala: "", sexo: "" };
  const [f, setF] = useState(vacio);
  const set = (k: keyof typeof vacio) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    const { error } = await supabase.from("ninos").insert({
      familia_id: familiaId, nombre: f.nombre, apodo: f.apodo || null,
      fecha_nacimiento: f.fecha_nacimiento, jardin: f.jardin || null, sala: f.sala || null, sexo: f.sexo || null,
    });
    if (error) onError(error.message); else { setF(vacio); onOk(); }
  }

  return (
    <form className="card" onSubmit={guardar}>
      <div className="grid">
        <div><label>Nombre *</label><input required value={f.nombre} onChange={set("nombre")} /></div>
        <div><label>Apodo</label><input value={f.apodo} onChange={set("apodo")} /></div>
        <div><label>Fecha de nacimiento *</label><input type="date" required value={f.fecha_nacimiento} onChange={set("fecha_nacimiento")} /></div>
        <div><label>Jardín / escuela</label><input value={f.jardin} onChange={set("jardin")} /></div>
        <div><label>Sala / grado</label><input value={f.sala} onChange={set("sala")} /></div>
        <div><label>Sexo (para normas de Koppitz)</label>
          <select value={f.sexo} onChange={set("sexo")}>
            <option value="">Prefiero no cargar</option><option value="F">Nena</option><option value="M">Varón</option>
          </select></div>
      </div>
      <div style={{ marginTop: 12 }}><button>Dar de alta</button></div>
    </form>
  );
}

function Invitar({ familiaId }: { familiaId: string }) {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="card">
      <p className="muted">La otra persona tiene que haber ingresado una vez a la app con su email.</p>
      <div className="row">
        <input type="email" placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: 1 }} />
        <button className="sec" onClick={async () => {
          const { error } = await supabase.rpc("invitar_miembro", { p_familia: familiaId, p_email: email });
          setMsg(error ? error.message : "Listo, ya comparten la familia.");
        }}>Sumar</button>
      </div>
      {msg && <p className="muted">{msg}</p>}
    </div>
  );
}
