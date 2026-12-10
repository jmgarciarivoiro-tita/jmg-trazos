import { createClient } from "@supabase/supabase-js";

// Todo corre del lado del cliente; la seguridad la da RLS en Supabase.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

export type Nino = {
  id: string; familia_id: string; nombre: string; apodo: string | null;
  fecha_nacimiento: string; jardin: string | null; sala: string | null;
  notas: string | null; activo: boolean;
};

export type Analisis = {
  id: string; created_at: string; edad_meses: number; etapa_estimada: string | null;
  etapas_esperadas: string[]; comparacion: string | null; puntaje_figura: number | null;
  confianza: number | null; descripcion: string | null; sugerencias: string[];
  indicadores: Record<string, unknown>;
};

export type Dibujo = {
  id: string; nino_id: string; fecha_dibujo: string; contexto: string; consigna: string;
  relato: string | null; relato_origen: string | null; storage_path: string; audio_path: string | null; estado: string; error_msg: string | null;
  analisis: Analisis[];
};

export function edadMeses(nac: string, al = new Date().toISOString().slice(0, 10)): number {
  const [ay, am, ad] = nac.split("-").map(Number);
  const [by, bm, bd] = al.split("-").map(Number);
  let m = (by - ay) * 12 + (bm - am);
  if (bd < ad) m -= 1;
  return Math.max(0, m);
}

export function edadTexto(meses: number): string {
  const a = Math.floor(meses / 12), m = meses % 12;
  return `${a} ${a === 1 ? "año" : "años"}${m ? ` y ${m} ${m === 1 ? "mes" : "meses"}` : ""}`;
}

export const COMPARACION_TXT: Record<string, string> = {
  acorde: "Acorde a su edad",
  adelantado: "Por encima de lo esperable",
  por_debajo_del_rango: "Por debajo del rango (un dibujo solo no alcanza para concluir)",
  indeterminado: "Sin datos suficientes",
};
