"use client";
import { useEffect, useState } from "react";
import { supabase, edadMeses, type Nino } from "./supabase";

export type NinoX = Nino & {
  semanas_gestacion: number | null; lateralidad: string | null; idiomas: string | null; contexto_relevante: string | null;
};

// Prematurez: edad corregida hasta los 24 meses.
export function edadCorregida(n: Pick<NinoX, "fecha_nacimiento" | "semanas_gestacion">, al?: string) {
  const e = edadMeses(n.fecha_nacimiento, al);
  if (!n.semanas_gestacion || n.semanas_gestacion >= 37 || e >= 24) return e;
  return Math.max(0, e - Math.round((40 - n.semanas_gestacion) / 4.345));
}

export function useNino(id: string) {
  const [nino, setNino] = useState<NinoX | null>(null);
  const recargar = () => { if (id) supabase.from("ninos").select("*").eq("id", id).single().then(({ data }) => setNino(data as NinoX)); };
  useEffect(recargar, [id]);
  return { nino, recargar };
}
