// Motor de señales de jmg-trazos. Reglas FIJAS y auditables: el modelo de lenguaje solo redacta,
// nunca decide si hay una señal. Cada regla deja la evidencia que la disparó.
//
// Niveles (de menor a mayor): acorde < estimular < acompanar < consultar.
// "datos_insuficientes" cuando no hay base para opinar.
//
// Fuentes:
// - Hitos CDC "Learn the Signs. Act Early." (2022): el 75 % o más de los chicos los logra a esa edad.
//   Si alguno no aparece, el CDC indica hablar con el pediatra. Pérdida de habilidades: consultar siempre.
// - Etapas gráficas (Lowenfeld/Luquet) desde los análisis de producciones.
// - Salud, bienestar y evaluaciones externas como contexto.

export const REGLAS_VERSION = "r1.0";

export type Nivel = "acorde" | "estimular" | "acompanar" | "consultar";
export const ORDEN_NIVEL: Record<string, number> = { acorde: 0, estimular: 1, acompanar: 2, consultar: 3 };

export type Senal = { regla: string; nivel: Nivel | "info"; titulo: string; detalle: string; evidencia: unknown };

export type AnalisisP = {
  fecha: string; edad_meses: number; etapa_orden: number | null; comparacion: string | null;
  tipo: string | null; protocolo: boolean; ayuda: string; figura_presente: boolean | null;
  dims: Record<string, string>;            // dimensión -> nivel
};
export type HitoCat = { codigo: string; edad_meses: number; dominio: string; descripcion: string };
export type HitoReg = { hito: string; estado: string; fecha: string };
export type Control = { fecha: string; tipo: string; resultado: string; notas: string | null };
export type Bienestar = { fecha: string; sueno: string | null; juego: string | null; animo: string | null };

export type Entrada = {
  edadHoy: number;                     // ya corregida por prematurez si corresponde
  hoy: string;
  periodo: { desde: string; hasta: string };
  actual: AnalisisP[];                 // análisis (último por producción) del período
  anterior: AnalisisP[];               // del período anterior
  ultimoProtocolo: string | null;
  hitosCat: HitoCat[];
  hitosReg: HitoReg[];
  perdidas: { fecha: string; descripcion: string; consultado: boolean }[];
  controles: Control[];
  bienestar: Bienestar[];
};

const DIM_NOMBRE: Record<string, string> = {
  figura_humana: "figura humana", grafomotricidad: "grafomotricidad", organizacion_espacial: "organización espacial",
  color: "color", simbolizacion: "simbolización y relato", escritura: "escritura",
  motricidad_fina: "motricidad fina", formas_y_composicion: "formas y composición",
};
const NIVEL_NUM: Record<string, number> = { inicial: 1, en_desarrollo: 2, acorde: 3, avanzado: 4 };
const GRAFICOS = new Set(["dibujo", "pintura", "mixta", null as unknown as string]);

const mes = (f: string) => f.slice(0, 7);
const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const diasEntre = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;

export function evaluar(e: Entrada) {
  const senales: Senal[] = [];
  const validos = (xs: AnalisisP[]) => xs.filter((x) => x.etapa_orden !== null && x.ayuda !== "mucha" && GRAFICOS.has(x.tipo ?? (null as unknown as string)));
  const act = validos(e.actual), ant = validos(e.anterior);

  // R1 · Pérdida de habilidades (CDC: siempre consultar)
  const perdidas = e.perdidas.filter((p) => diasEntre(p.fecha, e.hoy) <= 365);
  if (perdidas.length) senales.push({
    regla: "R1_perdida_habilidad", nivel: "consultar",
    titulo: "Se registró una pérdida de habilidades",
    detalle: "Perder algo que ya hacía es motivo de consulta con la pediatra, aunque sea una sola cosa.",
    evidencia: perdidas,
  });

  // R2 · Hitos CDC
  const reg = new Map(e.hitosReg.map((h) => [h.hito, h]));
  const vencidos = e.hitosCat.filter((h) => h.edad_meses <= e.edadHoy);
  const noAun = vencidos.filter((h) => reg.get(h.codigo)?.estado === "no_aun");
  const enProcesoLargo = vencidos.filter((h) => reg.get(h.codigo)?.estado === "en_proceso" && e.edadHoy >= h.edad_meses + 6);
  const sinRegistrar = vencidos.filter((h) => !reg.has(h.codigo) || reg.get(h.codigo)?.estado === "no_se");
  if (noAun.length) senales.push({
    regla: "R2_hito_no_logrado", nivel: "consultar",
    titulo: `${noAun.length === 1 ? "Un hito" : `${noAun.length} hitos`} de su edad todavía no ${noAun.length === 1 ? "aparece" : "aparecen"}`,
    detalle: "Son conductas que el 75 % o más de los chicos logra a esa edad. El CDC recomienda comentarlo con la pediatra y preguntar por una evaluación del desarrollo. No es un diagnóstico.",
    evidencia: noAun.map((h) => ({ edad: h.edad_meses, dominio: h.dominio, hito: h.descripcion })),
  });
  if (enProcesoLargo.length) senales.push({
    regla: "R2b_hito_en_proceso", nivel: "acompanar",
    titulo: "Hitos que siguen en proceso",
    detalle: "Ya pasaron más de 6 meses de la edad típica. Vale estimularlos y mirarlos de cerca el próximo período.",
    evidencia: enProcesoLargo.map((h) => ({ edad: h.edad_meses, dominio: h.dominio, hito: h.descripcion })),
  });
  if (sinRegistrar.length) senales.push({
    regla: "R2c_hitos_sin_registrar", nivel: "info",
    titulo: `${sinRegistrar.length} hitos de su edad sin completar`,
    detalle: "Completarlos en la pestaña Hitos hace que el informe sea mucho más útil.",
    evidencia: sinRegistrar.length,
  });

  // R3 · Etapa gráfica por debajo del rango, sostenida
  const bajosAct = act.filter((x) => x.comparacion === "por_debajo_del_rango");
  const bajosAnt = ant.filter((x) => x.comparacion === "por_debajo_del_rango");
  if (bajosAct.length >= 3 && new Set(bajosAct.map((x) => mes(x.fecha))).size >= 2) {
    const sostenido = bajosAnt.length >= 2;
    senales.push({
      regla: "R3_etapa_baja_sostenida", nivel: sostenido ? "consultar" : "acompanar",
      titulo: "Dibujos por debajo de lo esperable para su edad, de forma repetida",
      detalle: sostenido
        ? "Se repite también en el período anterior. Conviene mostrarle los dibujos a la seño o a una psicopedagoga."
        : "Se vio en varias producciones de meses distintos. Miralo de cerca el próximo período y estimulá el dibujo libre.",
      evidencia: bajosAct.map((x) => ({ fecha: x.fecha, edad: x.edad_meses })),
    });
  }

  // R4 · Regresión de etapa entre períodos
  const medAct = mediana(act.map((x) => x.etapa_orden as number));
  const medAnt = mediana(ant.map((x) => x.etapa_orden as number));
  if (act.length >= 3 && ant.length >= 3 && medAct !== null && medAnt !== null && medAct <= medAnt - 2) {
    senales.push({
      regla: "R4_regresion", nivel: "consultar",
      titulo: "Retroceso marcado en la etapa gráfica",
      detalle: "La etapa típica de este período quedó dos escalones por debajo del anterior. Puede haber explicaciones simples (otro tipo de consignas, cansancio), pero conviene comentarlo.",
      evidencia: { mediana_actual: medAct, mediana_anterior: medAnt },
    });
  }

  // R5 · Dimensiones en "inicial" repetidas → estimular
  for (const dim of Object.keys(DIM_NOMBRE)) {
    const ini = e.actual.filter((x) => x.dims[dim] === "inicial");
    if (ini.length >= 3 && new Set(ini.map((x) => mes(x.fecha))).size >= 2) senales.push({
      regla: `R5_dimension_inicial_${dim}`, nivel: "estimular",
      titulo: `Para estimular: ${DIM_NOMBRE[dim]}`,
      detalle: "Apareció como inicial en varias producciones de meses distintos. El plan del período incluye actividades para esto.",
      evidencia: ini.map((x) => x.fecha),
    });
  }

  // R6 · Figura humana ausente en protocolo a partir de los 5 años
  const protos = e.actual.filter((x) => x.protocolo);
  if (e.edadHoy >= 60 && protos.length && protos.every((x) => x.figura_presente === false)) senales.push({
    regla: "R6_sin_figura_protocolo", nivel: "acompanar",
    titulo: "No apareció figura humana en el dibujo con protocolo",
    detalle: "A partir de los 5 años se espera una figura reconocible cuando se le pide. Repetí el protocolo en un momento tranquilo.",
    evidencia: protos.map((x) => x.fecha),
  });

  // R7 · Salud: derivaciones o tratamientos recientes; controles sensoriales
  const recientes = e.controles.filter((c) => diasEntre(c.fecha, e.hoy) <= 365);
  const alerta = recientes.filter((c) => c.resultado === "derivacion" || c.resultado === "tratamiento");
  if (alerta.length) senales.push({
    regla: "R7_salud_seguimiento", nivel: "info",
    titulo: "Hay controles de salud con seguimiento o tratamiento",
    detalle: "Se tienen en cuenta al leer las producciones (por ejemplo, un problema de visión cambia el trazo y el color).",
    evidencia: alerta.map((c) => ({ fecha: c.fecha, tipo: c.tipo, resultado: c.resultado })),
  });
  for (const [tipo, nombre] of [["vision", "visión"], ["audicion", "audición"]] as const) {
    if (e.edadHoy >= 36 && e.edadHoy <= 84 && !e.controles.some((c) => c.tipo === tipo)) senales.push({
      regla: `R7_sin_control_${tipo}`, nivel: "info",
      titulo: `Sin control de ${nombre} registrado`,
      detalle: `Si ya lo hizo, cargalo en Salud. Si no, preguntale a la pediatra si corresponde a su edad.`,
      evidencia: null,
    });
  }

  // R8 · Bienestar sostenido
  const bien = e.bienestar.filter((b) => b.fecha >= e.periodo.desde && b.fecha <= e.periodo.hasta);
  if (bien.length >= 4) {
    const mal = bien.filter((b) => b.animo === "triste_o_irritable" || b.sueno === "mal");
    if (mal.length / bien.length >= 0.5) senales.push({
      regla: "R8_bienestar", nivel: "acompanar",
      titulo: "Ánimo o sueño difíciles en buena parte del período",
      detalle: "Más de la mitad de los registros marcan ánimo triste o irritable, o mal sueño. Si se sostiene o te preocupa, conversalo con la pediatra.",
      evidencia: { registros: bien.length, dificiles: mal.length },
    });
  }

  // R9 · Recordatorio del protocolo
  if (!e.ultimoProtocolo || diasEntre(e.ultimoProtocolo, e.hoy) > 90) senales.push({
    regla: "R9_protocolo", nivel: "info",
    titulo: "Toca el dibujo con protocolo",
    detalle: "\"Dibujá una persona entera, lo mejor que puedas\", con hoja blanca y lápiz, cada 3 meses. Es la medición más comparable en el tiempo.",
    evidencia: e.ultimoProtocolo,
  });

  // ── Nivel global y métricas ──
  const conDatos = act.length > 0 || e.hitosReg.length > 0 || perdidas.length > 0;
  const max = senales.filter((s) => s.nivel !== "info")
    .reduce((m, s) => Math.max(m, ORDEN_NIVEL[s.nivel]), 0);
  const nivel = !conDatos ? "datos_insuficientes"
    : (["acorde", "estimular", "acompanar", "consultar"] as const)[max];

  const tendencia: Record<string, { actual: number | null; anterior: number | null; direccion: string }> = {};
  for (const dim of Object.keys(DIM_NOMBRE)) {
    const prom = (xs: AnalisisP[]) => {
      const v = xs.map((x) => NIVEL_NUM[x.dims[dim]]).filter(Boolean);
      return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
    };
    const a = prom(e.actual), b = prom(e.anterior);
    tendencia[dim] = { actual: a, anterior: b, direccion: a === null || b === null ? "sin_datos" : a > b + 0.3 ? "sube" : a < b - 0.3 ? "baja" : "estable" };
  }
  const hitosResumen: Record<string, { logrados: number; total: number }> = {};
  for (const h of vencidos) {
    hitosResumen[h.dominio] ??= { logrados: 0, total: 0 };
    hitosResumen[h.dominio].total++;
    if (reg.get(h.codigo)?.estado === "logrado") hitosResumen[h.dominio].logrados++;
  }
  const metricas = {
    producciones_periodo: e.actual.length, con_etapa: act.length,
    etapa_mediana: { actual: medAct, anterior: medAnt },
    tendencia_dimensiones: tendencia, hitos_por_dominio: hitosResumen,
    protocolos_periodo: protos.length, registros_bienestar: bien.length,
  };
  return { nivel, senales, metricas };
}
