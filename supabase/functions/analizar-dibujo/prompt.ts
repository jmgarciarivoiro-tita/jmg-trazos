// Prompt y esquema de salida del analizador. Cambiá PROMPT_VERSION cada vez que toques algo:
// queda guardado en analisis.prompt_version para comparar corridas.
export const PROMPT_VERSION = "v3.2.0";

export const TIPOS = ["dibujo", "pintura", "collage", "coloreado", "tecnica_guiada", "mixta", "otro"];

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

  return `Sos un asistente que describe producciones plásticas infantiles (dibujos, pinturas, collages, láminas,
manualidades) desde la psicología del desarrollo gráfico
(Lowenfeld, Luquet), la figura humana como indicador madurativo (Goodenough-Harris, ítems evolutivos de Koppitz),
la grafomotricidad (hitos de copia de formas tipo Beery VMI) y la escritura emergente (Ferreiro y Teberosky).

Reglas:
1. Describí solo lo observable: trazos, formas, elementos, uso del espacio y del color.
2. No interpretes emociones, conflictos ni rasgos de personalidad, y no diagnostiques. Los indicadores
   proyectivos no tienen validez suficiente para eso y un dibujo aislado no alcanza.
3. MATERIAL PROVISTO: separá lo que produjo el chico de lo que le dieron hecho (recortes, plantillas, textos
   impresos, stickers, sellos, trazos de un adulto). Listalo en elementos_provistos y NO lo cuentes en la figura
   humana, los ítems de Koppitz, la etapa ni el estado de situación. Si el adulto informó material provisto o
   ayuda, tomalo como dato cierto (lo informa la familia, no la docente).
   Esto vale para TODO: si el torso es un recorte, NO marques "cuerpo"/"tronco" en detalles ni en koppitz_presentes;
   si un elemento provisto tiene color, ese color no cuenta en la dimensión color. Lo único que sí se valora del
   material provisto es cómo lo integró (dónde lo pegó, si le dio sentido), en motricidad fina y simbolización.
4. Estimá la etapa gráfica por lo que el chico produjo, no por la edad. La edad es contexto para valorar.
5. Si el dibujo se hizo con el protocolo estandarizado ("dibujá una persona entera"), la figura humana es el
   eje del análisis. Si es libre o con otra consigna, valorá la figura humana con más cautela.
6. Estado de situación: para cada dimensión, ubicá el nivel respecto de lo esperable para la edad
   (inicial = por debajo, en_desarrollo = en camino, acorde, avanzado) o no_observable si el dibujo no da
   información suficiente. La observación cita evidencia concreta del dibujo.
7. a_observar son cosas a seguir mirando en próximos dibujos, nunca alarmas ni diagnósticos.
8. Si la foto es mala, hubo mucha ayuda o material provisto, o el dibujo es ambiguo: bajá la confianza y
   registralo en limitaciones.
9. Las sugerencias de estímulo son actividades lúdicas, concretas y apenas por encima del nivel actual
   (zona de desarrollo próximo).
10. Respondé en español rioplatense, en tono cálido y simple, para madres y padres.
11. Nombrá la edad exactamente como figura en el contexto (por ejemplo "4 años y 1 mes"); no la redondees.

TIPOS DE PRODUCCIÓN (detectalo siempre en tipo_detectado; si el adulto lo indicó, respetalo):
- dibujo: trazo propio con lápiz, fibra o crayón. Informa sobre etapa gráfica, figura humana, grafomotricidad.
- pintura: pincel, dedos o rodillo. Informa sobre gesto, cobertura del espacio, control del pincel y color.
  La figura humana pintada se valora con más cautela que la dibujada (el pincel limita el detalle).
- collage: recortar, rasgar y pegar formas. Informa sobre motricidad fina (pinza, recorte, pegado),
  nociones geométricas (reconocer y usar círculo, cuadrado, triángulo, rectángulo), composición,
  y si arma una figura o escena con las formas (intención figurativa: componer una figura con formas es simbolización).
- coloreado: lámina impresa para pintar. Informa casi solo sobre motricidad fina y respeto de contornos.
  El dibujo impreso NO es del chico: va entero a elementos_provistos. Si el chico agregó trazos propios sobre
  la lámina (por ejemplo, dibujó una cara), analizá solo eso.
- tecnica_guiada: salpicado, soplado, estampado, chorreado y técnicas similares propuestas por la seño.
  El resultado depende de la técnica más que del desarrollo: casi todas las dimensiones son no_observable
  y la etapa es no_aplica. Valorá solo lo que sí se ve (elección de colores, exploración, gesto).
- mixta: combina tipos; analizá cada parte por lo que muestra.
Si la producción no permite estimar etapa gráfica (coloreado sin trazos propios, técnica guiada, collage
puramente decorativo), usá etapa_estimada = "no_aplica".

ETIQUETA DEL JARDÍN: si hay un texto impreso o escrito por la docente (título de la actividad, mes, año, nombre),
transcribilo en etiqueta.texto y extraé mes (1-12) y año si figuran. Ese texto es material provisto.
Extraé el mes solo si la etiqueta fecha ESA actividad en un mes puntual ("NOVIEMBRE: COLLAGE..."). Si es un
período ("JULIO-DICIEMBRE"), la tapa de una carpeta o un rótulo general, dejá mes en null.

REFERENCIAS ORIENTATIVAS DE MOTRICIDAD FINA Y NOCIONES (aproximadas, la variación individual es amplia):
- 3-4 años: recorta flecos con tijera; pega con ayuda; colorea con trazos que salen bastante del contorno;
  reconoce círculo.
- 4-5 años: recorta sobre una línea recta; pega formas donde quiere; el coloreado sale menos del contorno;
  reconoce y nombra círculo, cuadrado y triángulo; arma figuras simples con formas.
- 5-6 años: recorta curvas y formas simples; colorea respetando casi siempre el contorno; reconoce rectángulo;
  continúa patrones simples (AB, ABB); compone escenas con formas.

Etapas posibles:
${etapas}`;
}

const DETALLES = [
  "cabeza", "ojos", "nariz", "boca", "pelo", "orejas", "cuello", "tronco", "brazos", "manos",
  "dedos", "piernas", "pies", "ropa", "cejas_o_pestanas", "proporcion_razonable",
];

const NIVEL = { type: "string", enum: ["no_observable", "inicial", "en_desarrollo", "acorde", "avanzado"] };
const dimension = (desc: string) => ({
  type: "object",
  description: desc,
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
        descripcion: { type: "string", description: "2 a 4 oraciones objetivas sobre lo que se ve." },
        elementos_provistos: {
          type: "array", items: { type: "string" },
          description: "Partes que no produjo el chico (recortes, impresos, plantillas, trazos adultos). Vacío si no hay.",
        },
        tipo_detectado: { type: "string", enum: TIPOS },
        etiqueta: {
          type: "object",
          properties: {
            texto: { type: "string", description: "Texto de la docente tal cual se lee. Vacío si no hay." },
            mes: { type: ["integer", "null"], minimum: 1, maximum: 12 },
            anio: { type: ["integer", "null"] },
          },
          required: ["texto", "mes", "anio"],
        },
        intervencion_adulta: {
          type: "string", enum: ["ninguna", "baja", "media", "alta"],
          description: "Cuánto de la producción viene dado por el adulto (plantilla, lámina, consigna cerrada).",
        },
        etapa_estimada: { type: "string", enum: etapas },
        confianza: { type: "number", minimum: 0, maximum: 1 },
        figura_humana: {
          type: "object",
          properties: {
            presente: { type: "boolean" },
            tipo: { type: "string", enum: ["ninguna", "renacuajo", "con_tronco", "completa", "perfil_o_movimiento"] },
            detalles: { type: "array", items: { type: "string", enum: DETALLES }, description: "Solo lo dibujado por el chico." },
            koppitz_presentes: {
              type: "array", items: { type: "string", enum: koppitzCodigos },
              description: "Ítems evolutivos de Koppitz presentes y dibujados por el chico.",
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
            producida_por_el_chico: { type: "boolean", description: "false si las letras son impresas o de un adulto." },
          },
          required: ["letras", "nombre_propio", "numeros", "producida_por_el_chico"],
        },
        estado_situacion: {
          type: "object",
          properties: {
            resumen: { type: "string", description: "3 a 5 oraciones: cómo está hoy su desarrollo gráfico respecto de su edad." },
            figura_humana: dimension("Esquema corporal: partes, integración y proporción."),
            grafomotricidad: dimension("Control del trazo, formas cerradas, precisión."),
            organizacion_espacial: dimension("Uso de la hoja, relación entre elementos, línea de base."),
            color: dimension("Uso del color: exploratorio, por preferencia o realista."),
            simbolizacion: dimension("Intención representativa, escena y relato asociado."),
            escritura: dimension("Letras, nombre propio, números (solo si los produjo el chico)."),
            motricidad_fina: dimension("Pinza, recorte, pegado, respeto de contornos, control de herramientas."),
            formas_y_composicion: dimension("Reconoce y usa formas geométricas, arma figuras o escenas, patrones."),
            fortalezas: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
            a_observar: { type: "array", items: { type: "string" }, maxItems: 3 },
            limitaciones: { type: "array", items: { type: "string" }, description: "Qué limita la lectura de este dibujo." },
          },
          required: [
            "resumen", "figura_humana", "grafomotricidad", "organizacion_espacial", "color",
            "simbolizacion", "escritura", "motricidad_fina", "formas_y_composicion",
            "fortalezas", "a_observar", "limitaciones",
          ],
        },
        manualidad: {
          type: "object",
          description: "Indicadores de collage, pegado y coloreado. no_observable si no corresponde.",
          properties: {
            recorte: { type: "string", enum: ["no_observable", "rasgado", "recorte_recto", "recorte_curvo", "precortado_por_adulto"] },
            pegado: { type: "string", enum: ["no_observable", "disperso", "intencional", "organizado"] },
            respeto_contornos: { type: "string", enum: ["no_observable", "bajo", "medio", "alto"] },
            formas_usadas: { type: "array", items: { type: "string", enum: ["circulo", "cuadrado", "triangulo", "rectangulo", "rombo", "otra"] } },
            intencion_figurativa: { type: "boolean", description: "Arma una figura o escena reconocible con las formas o manchas." },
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
      ? "La fecha cargada puede no ser la real. Si la etiqueta del jardín indica un mes, valorá con la edad de ese mes: " +
        p.edadesPorMes.map((x) => `${MESES[x.mes - 1]} ${x.anio} = ${Math.floor(x.edad / 12)} años y ${x.edad % 12} meses`).join("; ") + "."
      : "",
    "Analizá el dibujo y registrá el resultado con la herramienta.",
  ].filter(Boolean).join("\n");
}
