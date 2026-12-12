"use client";
import Icon from "@/components/Icon";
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
      <div className="bento tres">
        <div className="card destacada span-2">
          <p className="muted chico" style={{ margin: 0 }}>Familia</p>
          <h1>{familia.nombre}</h1>
          <p className="muted">Seguí el desarrollo gráfico con sus dibujos, pinturas y trabajos del jardín.
            Lo que importa es la tendencia de varios meses, no una producción aislada.</p>
        </div>
        <div className="card">
          <div className="cifra">{ninos.filter((n) => n.activo).length}</div>
          <div className="cifra-et">{ninos.filter((n) => n.activo).length === 1 ? "niño/a activo" : "niños/as activos"}</div>
        </div>
      </div>

      <div className="grid" style={{ marginBottom: 12 }}>
        {lista.map((n) => (
          <Link key={n.id} href={`/nino/?id=${n.id}`} className="card">
            <div className="row entre">
              <div className="row">
                <span className="paso" style={{ width: 40, height: 40, fontSize: "1rem" }}>{(n.apodo || n.nombre).slice(0, 1).toUpperCase()}</span>
                <div>
                  <h3>{n.apodo || n.nombre}</h3>
                  <div className="muted">{edadTexto(edadMeses(n.fecha_nacimiento))}</div>
                </div>
              </div>
              {!n.activo && <span className="tag warn">Dado de baja</span>}
            </div>
            {(n.jardin || n.sala) && <p className="muted chico" style={{ marginTop: 10 }}>{[n.jardin, n.sala].filter(Boolean).join(" · ")}</p>}
          </Link>
        ))}
      </div>
      <label className="check" style={{ marginBottom: 16 }}>
        <input type="checkbox" checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} />
        Mostrar dados de baja
      </label>

      <div className="bento">
        <div className="card span-2">
          <h2><Icon n="mas" /> Alta de niño/a</h2>
          <AltaNino familiaId={familia.id} onOk={cargar} onError={setError} />
        </div>
        <div className="card span-2">
          <h2><Icon n="usuario" /> Sumar a otro adulto</h2>
          <Invitar familiaId={familia.id} />
        </div>
      </div>
      {error && <p className="error">{error}</p>}
    </>
  );
}

function CrearFamilia({ onOk }: { onOk: () => void }) {
  const [nombre, setNombre] = useState("Familia García");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="card" style={{ maxWidth: 520, margin: "40px auto" }}>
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
    <form onSubmit={guardar}>
      <div className="grid forms">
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
    <div>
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
