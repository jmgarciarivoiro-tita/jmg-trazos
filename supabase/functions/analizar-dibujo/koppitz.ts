// Referencia orientativa de ítems evolutivos de Koppitz (1968) para 5 y 6 años.
// Esperado = presente en 86-100% de los chicos de esa edad; excepcional = 0-15%.
// No reemplaza la administración del test: es una guía para leer la figura humana.

export type KoppitzItem = {
  codigo: string; nombre: string; tipo: "esperado" | "excepcional";
  edad_min_meses: number; edad_max_meses: number; sexo: "F" | "M" | null;
};

export type KoppitzResultado = {
  aplicable: boolean;
  referencia_edad_meses: number;
  nota: string;
  protocolo_estandar: boolean;
  esperados: { codigo: string; nombre: string; presente: boolean }[];
  esperados_faltantes: number;
  excepcionales_presentes: { codigo: string; nombre: string }[];
};

export function evaluarKoppitz(
  items: KoppitzItem[], edad: number, sexo: "F" | "M" | null, presentes: string[], protocolo: boolean,
): KoppitzResultado | null {
  if (!items.length) return null;
  const min = Math.min(...items.map((i) => i.edad_min_meses));
  const max = Math.max(...items.map((i) => i.edad_max_meses));
  if (edad > max) return null;

  // Antes de los 5 años no hay normas: mostramos los esperados de los 5 como horizonte.
  const aplicable = edad >= min;
  const ref = aplicable ? edad : min;

  const deLaEdad = items.filter((i) => ref >= i.edad_min_meses && ref <= i.edad_max_meses);
  const aplicaSexo = (i: KoppitzItem) => i.sexo === null || (sexo !== null && i.sexo === sexo);
  const set = new Set(presentes);

  const esperados = dedupe(deLaEdad.filter((i) => i.tipo === "esperado" && aplicaSexo(i)))
    .map((i) => ({ codigo: i.codigo, nombre: i.nombre, presente: set.has(i.codigo) }));
  const excepcionales = dedupe(deLaEdad.filter((i) => i.tipo === "excepcional"))
    .filter((i) => set.has(i.codigo)).map((i) => ({ codigo: i.codigo, nombre: i.nombre }));

  let nota = aplicable
    ? "Referencia orientativa de Koppitz para su edad."
    : "Todavía no cumplió 5 años: las normas de Koppitz empiezan ahí. Se muestran como horizonte, no como exigencia.";
  if (sexo === null) nota += " Sin sexo cargado se usan solo los ítems comunes a nenas y varones.";
  if (!protocolo) nota += " El dibujo no siguió el protocolo estandarizado, así que la comparación es aproximada.";

  return {
    aplicable, referencia_edad_meses: ref, nota, protocolo_estandar: protocolo,
    esperados, esperados_faltantes: esperados.filter((e) => !e.presente).length,
    excepcionales_presentes: excepcionales,
  };
}

function dedupe(xs: KoppitzItem[]): KoppitzItem[] {
  const vistos = new Set<string>();
  return xs.filter((x) => (vistos.has(x.codigo) ? false : (vistos.add(x.codigo), true)));
}
