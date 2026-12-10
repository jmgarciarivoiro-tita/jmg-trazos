// Prompt y esquema de salida del analizador. Cambiá PROMPT_VERSION cada vez que toques algo:
// queda guardado en analisis.prompt_version para comparar corridas.
export const PROMPT_VERSION = "v1.0.0";

export type Etapa = {
  codigo: string; nombre: string; orden: number;
  edad_min_meses: number; edad_max_meses: number;
  descripcion: string; indicadores_tipicos: string[];
};

export function systemPrompt(rubrica: Etapa[]): string {
  const etapas = rubrica
    .map((e) => `- ${e.codigo} (${e.edad_min_meses}-${e.edad_max_meses} meses): ${e.descripcion} ` +
      `Indicadores: ${e.indicadores_tipicos.join("; ")}.`)
    .join("\n");

  return `Sos un asistente que describe dibujos infantiles desde la psicología del desarrollo gráfico
(Lowenfeld, Luquet, detalles de figura humana al estilo Goodenough-Harris).

Reglas:
1. Describí solo lo observable: trazos, formas, elementos, uso del espacio y del color.
2. No interpretes emociones, conflictos ni rasgos de personalidad, y no diagnostiques. Los indicadores
   proyectivos no tienen validez suficiente para eso y un dibujo aislado no alcanza.
3. Estimá la etapa gráfica por lo que el dibujo muestra, no por la edad. La edad es contexto.
4. Si el dibujo se hizo con una consigna (por ejemplo, copiar formas), tenelo en cuenta.
5. Si la foto es mala o el dibujo es ambiguo, bajá la confianza en lugar de inventar.
6. Las sugerencias de estímulo son actividades lúdicas, concretas y apenas por encima del nivel actual.
7. Respondé en español rioplatense, en tono cálido y simple, para madres y padres.

Etapas posibles:
${etapas}`;
}

const DETALLES = [
  "cabeza", "ojos", "nariz", "boca", "pelo", "orejas", "cuello", "tronco", "brazos", "manos",
  "dedos", "piernas", "pies", "ropa", "cejas_o_pestanas", "proporcion_razonable",
];

export function buildTool(codigos: string[]) {
  return {
    name: "registrar_analisis",
    description: "Registra el análisis estructurado del dibujo.",
    input_schema: {
      type: "object",
      properties: {
        descripcion: { type: "string", description: "2 a 4 oraciones objetivas sobre lo que se ve." },
        etapa_estimada: { type: "string", enum: codigos },
        confianza: { type: "number", minimum: 0, maximum: 1 },
        figura_humana: {
          type: "object",
          properties: {
            presente: { type: "boolean" },
            tipo: { type: "string", enum: ["ninguna", "renacuajo", "con_tronco", "completa", "perfil_o_movimiento"] },
            detalles: { type: "array", items: { type: "string", enum: DETALLES } },
          },
          required: ["presente", "tipo", "detalles"],
        },
        trazo: {
          type: "object",
          properties: {
            control: { type: "string", enum: ["bajo", "medio", "alto"] },
            formas_cerradas: { type: "boolean" },
            formas_identificables: {
              type: "array",
              items: { type: "string", enum: ["circulo", "cruz", "cuadrado", "triangulo", "rombo", "espiral"] },
            },
          },
          required: ["control", "formas_cerradas", "formas_identificables"],
        },
        composicion: {
          type: "object",
          properties: {
            elementos: { type: "array", items: { type: "string" } },
            linea_suelo: { type: "boolean" },
            linea_cielo: { type: "boolean" },
            uso_espacio: { type: "string", enum: ["un_sector", "disperso_flotante", "toda_la_hoja", "organizado"] },
            escena_narrativa: { type: "boolean" },
          },
          required: ["elementos", "linea_suelo", "linea_cielo", "uso_espacio", "escena_narrativa"],
        },
        color: {
          type: "object",
          properties: {
            cantidad: { type: "integer", minimum: 0 },
            uso: { type: "string", enum: ["exploratorio", "por_preferencia", "realista_parcial", "realista"] },
          },
          required: ["cantidad", "uso"],
        },
        escritura: {
          type: "object",
          properties: {
            letras: { type: "boolean" }, nombre_propio: { type: "boolean" }, numeros: { type: "boolean" },
          },
          required: ["letras", "nombre_propio", "numeros"],
        },
        calidad_foto: { type: "string", enum: ["buena", "regular", "mala"] },
        sugerencias_estimulo: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 3 },
      },
      required: [
        "descripcion", "etapa_estimada", "confianza", "figura_humana", "trazo",
        "composicion", "color", "escritura", "calidad_foto", "sugerencias_estimulo",
      ],
    },
  };
}

export function userText(p: { edadMeses: number; contexto: string; consigna: string; relato?: string | null }) {
  const anios = Math.floor(p.edadMeses / 12), meses = p.edadMeses % 12;
  return [
    `Edad al dibujar: ${anios} años y ${meses} meses (${p.edadMeses} meses).`,
    `Dónde lo hizo: ${p.contexto}. Consigna: ${p.consigna}.`,
    p.relato ? `Lo que contó sobre su dibujo: "${p.relato}"` : "No hay relato del chico.",
    "Analizá el dibujo y registrá el resultado con la herramienta.",
  ].join("\n");
}
