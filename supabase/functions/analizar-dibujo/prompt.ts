// Prompt y esquema de salida del analizador. Cambiá PROMPT_VERSION cada vez que toques algo:
// queda guardado en analisis.prompt_version para comparar corridas.
export const PROMPT_VERSION = "v3.3.0";

export const TIPOS = ["dibujo", "pintura", "collage", "coloreado", "tecnica_guiada", "mixta", "otro"];

export type Etapa = {
  codigo: string; nombre: string; orden: number;
  edad_min_meses: number; edad_max_meses: number;
  descripcion: string; indicadores_tipicos: string[];
};

// Solo las etapas cercanas a la edad (±24 meses) y las referencias de su franja: mantiene el pedido
// por debajo del límite de tokens por minuto del plan gratuito de Groq sin perder lo relevante.
export function etapasRelevantes(rubrica: Etapa[], edadMeses: number): Etapa[] {
  const r = rubrica.filter((e) => edadMeses >= e.edad_min_meses - 24 && edadMeses <= e.edad_max_meses + 24);
  return r.length ? r : rubrica;
}

const MOTRICIDAD: [number, number, string][] = [
  [0, 47, "3-4 años: recorta flecos; pega con ayuda; colorea saliendo bastante del contorno; reconoce el círculo."],
  [36, 71, "4-5 años: recorta sobre línea recta; pega formas donde quiere; colorea saliendo menos del contorno; nombra círculo, cuadrado y triángulo; arma figuras simples con formas."],
  [60, 999, "5-6 años: recorta curvas y formas simples; colorea respetando casi siempre el contorno; reconoce el rectángulo; continúa patrones AB/ABB; compone escenas con formas."],
];

export function systemPrompt(rubrica: Etapa[], edadMeses: number): string {
  const etapas = etapasRelevantes(rubrica, edadMeses)
    .map((e) => `- ${e.codigo} (${e.edad_min_meses}-${e.edad_max_meses}m): ${e.indicadores_tipicos.join(", ")}`)
    .join("\n");
  const motr = MOTRICIDAD.filter(([a, b]) => edadMeses >= a - 12 && edadMeses <= b + 12).map((x) => x[2]).join("\n");

  return `Describís producciones plásticas infantiles (dibujo, pintura, collage, lámina, manualidad) desde el desarrollo
gráfico (Lowenfeld, Luquet), la figura humana (Goodenough-Harris, Koppitz), la grafomotricidad (Beery VMI) y la
escritura emergente (Ferreiro y Teberosky).

Reglas:
1. Solo lo observable. Nada de emociones, personalidad ni diagnósticos (los indicadores proyectivos no son válidos).
2. MATERIAL PROVISTO (recortes, plantillas, láminas, textos impresos, stickers, trazos adultos, etiquetas de la
   docente): va a elementos_provistos y NO cuenta para figura humana, Koppitz (si el torso es un recorte, no marques
   cuerpo/tronco), color, etapa ni estado de situación. Solo se valora cómo lo integró (motricidad fina, simbolización).
   Lo que informa la familia es dato cierto.
3. Etapa por lo que produjo el chico; la edad es contexto. Si no se puede estimar (lámina sin trazos propios,
   técnica guiada, collage decorativo): etapa_estimada = "no_aplica".
4. Protocolo ("dibujá una persona entera"): la figura humana es el eje. Sin protocolo, más cautela.
5. Estado de situación por dimensión respecto de la edad: inicial, en_desarrollo, acorde, avanzado o no_observable,
   citando evidencia concreta. a_observar: cosas a mirar en próximas producciones, nunca alarmas.
6. Foto mala, mucha ayuda, material provisto o ambigüedad: bajá la confianza y anotalo en limitaciones.
7. Sugerencias: actividades lúdicas concretas, apenas por encima del nivel actual.
8. Español rioplatense, cálido y simple. Nombrá la edad exacta del contexto, sin redondear.

Tipos (tipo_detectado; si el adulto lo indicó, respetalo): dibujo (trazo propio); pintura (gesto, cobertura, color;
figura humana con más cautela); collage (recorte, pegado, formas geométricas, si arma una figura con ellas);
coloreado (la lámina impresa es provista; solo respeto de contornos y trazos propios agregados); tecnica_guiada
(salpicado, soplado, estampado: casi todo no_observable, etapa no_aplica); mixta (cada parte por lo que muestra).

Etiqueta de la docente: transcribila en etiqueta.texto. Mes y año solo si fecha ESA actividad en un mes puntual
("NOVIEMBRE: ..."); si es un período ("JULIO-DICIEMBRE") o la tapa de la carpeta, mes = null.

Motricidad fina esperable (orientativo):
${motr}

Etapas posibles:
${etapas}`;
}

const DETALLES = [
  "cabeza", "ojos", "nariz", "boca", "pelo", "orejas", "cuello", "tronco", "brazos", "manos",
  "dedos", "piernas", "pies", "ropa", "cejas_o_pestanas", "proporcion_razonable",
];

const NIVEL = { type: "string", enum: ["no_observable", "inicial", "en_desarrollo", "acorde", "avanzado"] };
const dimension = () => ({
  type: "object",
  properties: { nivel: NIVEL, observacion: { type: "string" } },
  required: ["nivel", "observacion"],
});

export function buildTool(codigos: string[], koppitzCodigos: string[]) {
  const etapas = [...codigos, "no_aplica"];
  return {
    name: "registrar_analisis",
    description: "Registra el análisis estructurado del dibujo.",
    input_schema: {
      type: "object",
      properties: {
        descripcion: { type: "string", description: "2-4 oraciones objetivas." },
        elementos_provistos: {
          type: "array", items: { type: "string" },
          
        },
        tipo_detectado: { type: "string", enum: TIPOS },
        etiqueta: {
          type: "object",
          properties: {
            texto: { type: "string", },
            mes: { type: ["integer", "null"], minimum: 1, maximum: 12 },
            anio: { type: ["integer", "null"] },
          },
          required: ["texto", "mes", "anio"],
        },
        intervencion_adulta: {
          type: "string", enum: ["ninguna", "baja", "media", "alta"],
          
        },
        etapa_estimada: { type: "string", enum: etapas },
        confianza: { type: "number", minimum: 0, maximum: 1 },
        figura_humana: {
          type: "object",
          properties: {
            presente: { type: "boolean" },
            tipo: { type: "string", enum: ["ninguna", "renacuajo", "con_tronco", "completa", "perfil_o_movimiento"] },
            detalles: { type: "array", items: { type: "string", enum: DETALLES } },
            koppitz_presentes: {
              type: "array", items: { type: "string", enum: koppitzCodigos },
              
            },
          },
          required: ["presente", "tipo", "detalles", "koppitz_presentes"],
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
            producida_por_el_chico: { type: "boolean" },
          },
          required: ["letras", "nombre_propio", "numeros", "producida_por_el_chico"],
        },
        estado_situacion: {
          type: "object",
          properties: {
            resumen: { type: "string", description: "3-5 oraciones respecto de su edad." },
            figura_humana: dimension(),
            grafomotricidad: dimension(),
            organizacion_espacial: dimension(),
            color: dimension(),
            simbolizacion: dimension(),
            escritura: dimension(),
            motricidad_fina: dimension(),
            formas_y_composicion: dimension(),
            fortalezas: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
            a_observar: { type: "array", items: { type: "string" }, maxItems: 3 },
            limitaciones: { type: "array", items: { type: "string" } },
          },
          required: [
            "resumen", "figura_humana", "grafomotricidad", "organizacion_espacial", "color",
            "simbolizacion", "escritura", "motricidad_fina", "formas_y_composicion",
            "fortalezas", "a_observar", "limitaciones",
          ],
        },
        manualidad: {
          type: "object",
          
          properties: {
            recorte: { type: "string", enum: ["no_observable", "rasgado", "recorte_recto", "recorte_curvo", "precortado_por_adulto"] },
            pegado: { type: "string", enum: ["no_observable", "disperso", "intencional", "organizado"] },
            respeto_contornos: { type: "string", enum: ["no_observable", "bajo", "medio", "alto"] },
            formas_usadas: { type: "array", items: { type: "string", enum: ["circulo", "cuadrado", "triangulo", "rectangulo", "rombo", "otra"] } },
            intencion_figurativa: { type: "boolean" },
            patron_o_seriacion: { type: "boolean" },
          },
          required: ["recorte", "pegado", "respeto_contornos", "formas_usadas", "intencion_figurativa", "patron_o_seriacion"],
        },
        calidad_foto: { type: "string", enum: ["buena", "regular", "mala"] },
        sugerencias_estimulo: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 },
      },
      required: [
        "descripcion", "elementos_provistos", "etapa_estimada", "confianza", "figura_humana", "trazo",
        "composicion", "color", "escritura", "estado_situacion", "calidad_foto", "sugerencias_estimulo",
        "tipo_detectado", "etiqueta", "intervencion_adulta", "manualidad",
      ],
    },
  };
}

export type Contexto = {
  edadMeses: number; contexto: string; consigna: string; relato?: string | null;
  protocolo: boolean; ayuda: string; material?: string | null; tipo: string;
  edadesPorMes?: { mes: number; anio: number; edad: number }[];
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];

export function userText(p: Contexto) {
  const anios = Math.floor(p.edadMeses / 12), meses = p.edadMeses % 12;
  const ayuda: Record<string, string> = {
    ninguna: "lo hizo sin ayuda", parcial: "tuvo algo de ayuda de un adulto",
    mucha: "tuvo mucha ayuda de un adulto", no_se: "no se sabe si tuvo ayuda",
  };
  return [
    `Edad al dibujar: ${anios} años y ${meses} meses (${p.edadMeses} meses).`,
    `Dónde lo hizo: ${p.contexto}. Consigna: ${p.consigna}.`,
    p.protocolo
      ? "Protocolo estandarizado: se le pidió \"dibujá una persona entera, lo mejor que puedas\", hoja blanca, lápiz, sin ayuda."
      : "Dibujo sin protocolo estandarizado.",
    `Ayuda: ${ayuda[p.ayuda] ?? p.ayuda}.`,
    p.tipo === "auto" ? "Tipo de producción: detectalo vos." : `Tipo de producción indicado por el adulto: ${p.tipo}.`,
    p.material ? `Material provisto informado por el adulto: ${p.material}.` : "El adulto no informó material provisto (igual revisá si hay).",
    p.relato ? `Lo que contó sobre su dibujo: "${p.relato}"` : "No hay relato del chico.",
    p.edadesPorMes?.length
      ? "Si la etiqueta indica un mes, usá la edad de ese mes (años a, meses m): " +
        p.edadesPorMes.map((x) => `${MESES[x.mes - 1].slice(0, 3)} ${x.anio}=${Math.floor(x.edad / 12)}a${x.edad % 12}m`).join(", ") + "."
      : "",
    "Analizá el dibujo y registrá el resultado con la herramienta.",
  ].filter(Boolean).join("\n");
}
