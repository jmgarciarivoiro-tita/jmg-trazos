// Redacción del informe con un modelo de texto (Groq o Anthropic, igual que analizar-dibujo).
// El modelo recibe las señales YA DECIDIDAS por reglas.ts y solo las explica y arma el plan.
// deno-lint-ignore-file no-explicit-any

const SISTEMA = `Sos un asistente que redacta informes de seguimiento del desarrollo infantil para madres y padres,
desde la psicología del desarrollo, la psicopedagogía y la pediatría del desarrollo.

Reglas estrictas:
1. Las señales y el nivel general YA están decididos por reglas fijas. No agregues alertas nuevas, no subas ni bajes
   el nivel, no inventes problemas. Explicá las señales con palabras simples y sin alarmar.
2. No diagnostiques ni uses nombres de trastornos. No interpretes emociones a partir de dibujos.
3. Basate solo en los datos recibidos. Si faltan datos, decilo.
4. El plan son actividades lúdicas y concretas para el próximo período, ligadas a lo observado (zona de desarrollo
   próximo). Indicá el área de cada una.
5. "para_conversar" son preguntas útiles para llevarle a la pediatra o a la seño, solo si hay algo que lo amerite.
6. Español rioplatense, cálido, claro, sin tecnicismos innecesarios. Nombrá la edad exacta que figura en los datos.`;

const TOOL = {
  name: "registrar_informe",
  description: "Registra el informe del período.",
  input_schema: {
    type: "object",
    properties: {
      resumen: { type: "string", description: "4 a 7 oraciones: dónde está hoy, qué avanzó, qué conviene acompañar." },
      plan: {
        type: "array", minItems: 3, maxItems: 6,
        items: {
          type: "object",
          properties: {
            area: { type: "string", enum: ["grafico", "motricidad_fina", "lenguaje", "social_emocional", "cognitivo", "motor_grueso", "bienestar"] },
            actividad: { type: "string" },
            por_que: { type: "string" },
          },
          required: ["area", "actividad", "por_que"],
        },
      },
      para_conversar: { type: "array", maxItems: 4, items: { type: "string" } },
    },
    required: ["resumen", "plan", "para_conversar"],
  },
};

export async function redactar(datos: unknown): Promise<{ modelo: string; r: any }> {
  const texto = "Datos del período (JSON):\n" + JSON.stringify(datos);
  const usarGroq = (Deno.env.get("LLM_PROVIDER") ?? (Deno.env.get("GROQ_API_KEY") ? "groq" : "anthropic")) === "groq";
  if (usarGroq) {
    const modelo = Deno.env.get("GROQ_TEXT_MODEL") ?? Deno.env.get("GROQ_MODEL") ?? "qwen/qwen3.8-27b";
    const body = {
      model: modelo, temperature: 0.3, max_completion_tokens: 3000,
      messages: [{ role: "system", content: SISTEMA }, { role: "user", content: texto }],
      tools: [{ type: "function", function: { name: TOOL.name, description: TOOL.description, parameters: TOOL.input_schema } }],
      tool_choice: { type: "function", function: { name: TOOL.name } },
    };
    const pedir = () => fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("GROQ_API_KEY") ?? ""}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    let resp = await pedir();
    if (resp.status === 429) {
      const t = await resp.text();
      const seg = Number(resp.headers.get("retry-after")) || Number(t.match(/try again in ([\d.]+)s/)?.[1]) || 60;
      await new Promise((ok) => setTimeout(ok, Math.min(65, Math.ceil(seg) + 1) * 1000));
      resp = await pedir();
    }
    if (!resp.ok) throw new Error(`Groq ${resp.status}: ${await resp.text()}`);
    const data = await resp.json();
    const args = data.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!args) throw new Error("El modelo no devolvió el informe");
    return { modelo: `groq:${modelo}`, r: JSON.parse(args) };
  }
  const modelo = Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5";
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "", "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: modelo, max_tokens: 3000, system: SISTEMA, tools: [TOOL],
      tool_choice: { type: "tool", name: TOOL.name }, messages: [{ role: "user", content: texto }],
    }),
  });
  if (!resp.ok) throw new Error(`Anthropic ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  const r = data.content?.find((c: any) => c.type === "tool_use")?.input;
  if (!r) throw new Error("El modelo no devolvió el informe");
  return { modelo: `anthropic:${modelo}`, r };
}
