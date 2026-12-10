"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import { prepararImagen } from "@/lib/imagen";
import { supabase, type Nino } from "@/lib/supabase";

export default function SubirPage() {
  return <AuthGate>{() => <Subir />}</AuthGate>;
}

function Subir() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [nino, setNino] = useState<Nino | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [f, setF] = useState({
    fecha_dibujo: new Date().toISOString().slice(0, 10), contexto: "casa", consigna: "libre", relato: "",
  });
  const [estado, setEstado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("ninos").select("*").eq("id", id).single().then(({ data }) => setNino(data as Nino));
  }, [id]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!archivo || !nino) return;
    setError(null);
    try {
      setEstado("Preparando imagen…");
      const blob = await prepararImagen(archivo);
      const path = `${nino.familia_id}/${nino.id}/${crypto.randomUUID()}.jpg`;

      setEstado("Subiendo…");
      const up = await supabase.storage.from("dibujos").upload(path, blob, { contentType: "image/jpeg" });
      if (up.error) throw up.error;

      const { data: dib, error: insErr } = await supabase.from("dibujos").insert({
        nino_id: nino.id, familia_id: nino.familia_id, storage_path: path,
        fecha_dibujo: f.fecha_dibujo, contexto: f.contexto, consigna: f.consigna, relato: f.relato || null,
      }).select("id").single();
      if (insErr) throw insErr;

      // Se dispara el análisis y volvemos al detalle; la tarjeta se actualiza sola.
      supabase.functions.invoke("analizar-dibujo", { body: { dibujo_id: dib.id } });
      router.push(`/ninos/${nino.id}`);
    } catch (err) {
      setEstado(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!nino) return <p className="muted">Cargando…</p>;

  return (
    <form className="card" onSubmit={guardar}>
      <h1>Nuevo dibujo de {nino.apodo || nino.nombre}</h1>

      <label>Foto del dibujo (de frente, con buena luz y la hoja entera)</label>
      <input type="file" accept="image/*" capture="environment" required onChange={(e) => {
        const file = e.target.files?.[0] ?? null;
        setArchivo(file);
        setPreview(file ? URL.createObjectURL(file) : null);
      }} />
      {preview && <img className="thumb" src={preview} alt="vista previa" style={{ marginTop: 10 }} />}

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

      <label>¿Qué te contó de su dibujo? (con sus palabras)</label>
      <textarea placeholder="Ej: “Es mamá y yo en la plaza, y el sol está contento”"
        value={f.relato} onChange={(e) => setF({ ...f, relato: e.target.value })} />

      <div style={{ marginTop: 12 }}><button disabled={!!estado}>{estado ?? "Guardar y analizar"}</button></div>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
