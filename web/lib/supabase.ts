import { createClient } from "@supabase/supabase-js";

// Todo corre del lado del cliente; la seguridad la da RLS en Supabase.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

export type Nino = {
  id: string; familia_id: string; nombre: string; apodo: string | null;
  fecha_nacimiento: string; jardin: string | null; sala: string | null;
  notas: string | null; activo: boolean; sexo: "F" | "M" | null;
};

export type Analisis = {
  id: string; created_at: string; modelo: string; edad_meses: number; etapa_estimada: string | null;
  etapas_esperadas: string[]; comparacion: string | null; puntaje_figura: number | null;
  confianza: number | null; descripcion: string | null; sugerencias: string[];
  indicadores: Record<string, unknown>;
  estado_situacion: EstadoSituacion | Record<string, never>;
  koppitz: Koppitz | null;
  tipo_produccion: string | null;
};

export type Dimension = { nivel: string; observacion: string };
export type EstadoSituacion = {
  resumen: string;
  figura_humana: Dimension; grafomotricidad: Dimension; organizacion_espacial: Dimension;
  color: Dimension; simbolizacion: Dimension; escritura: Dimension;
  motricidad_fina?: Dimension; formas_y_composicion?: Dimension;
  fortalezas: string[]; a_observar: string[]; limitaciones: string[];
};
export type Koppitz = {
  aplicable: boolean; referencia_edad_meses: number; nota: string; protocolo_estandar: boolean;
  esperados: { codigo: string; nombre: string; presente: boolean }[];
  esperados_faltantes: number;
  excepcionales_presentes: { codigo: string; nombre: string }[];
};

export type Dibujo = {
  id: string; nino_id: string; fecha_dibujo: string; contexto: string; consigna: string;
  relato: string | null; relato_origen: string | null; storage_path: string; audio_path: string | null;
  protocolo_estandar: boolean; ayuda_adulto: string; material_provisto: string | null;
  tipo_produccion: string; tipo_detectado: string | null; fecha_desde_etiqueta: boolean; etiqueta_texto: string | null; estado: string; error_msg: string | null;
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

export const TIPOS_TXT: Record<string, string> = {
  auto: "Detectar solo", dibujo: "Dibujo", pintura: "Pintura", collage: "Collage / pegado",
  coloreado: "Lámina para colorear", tecnica_guiada: "Técnica guiada (salpicado, soplado…)",
  mixta: "Mixta", otro: "Otro",
};
