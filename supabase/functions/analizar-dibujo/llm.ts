// Proveedores de visión intercambiables. Se elige con LLM_PROVIDER = "groq" | "anthropic".
// Si no está definido: usa Groq cuando existe GROQ_API_KEY, si no Anthropic.
// deno-lint-ignore-file no-explicit-any

type Tool = { name: string; description: string; input_schema: Record<string, unknown> };
export type LlmInput = { system: string; text: string; imageB64: string; mediaType: string; tool: Tool };
export type LlmOutput = { provider: string; modelo: string; result: any };

export function proveedor(): "groq" | "anthropic" {
  const p = Deno.env.get("LLM_PROVIDER");
  if (p === "groq" || p === "anthropic") return p;
  return Deno.env.get("GROQ_API_KEY") ? "groq" : "anthropic";
}

export async function analizar(input: LlmInput): Promise<LlmOutput> {
  return proveedor() === "groq" ? await groq(input) : await anthropic(input);
}

async function anthropic(i: LlmInput): Promise<LlmOutput> {
  const modelo = Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5";
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "",
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: modelo,
      max_tokens: 4000,
      system: i.system,
      tools: [i.tool],
      tool_choice: { type: "tool", name: i.tool.name },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: i.mediaType, data: i.imageB64 } },
          { type: "text", text: i.text },
        ],
      }],
    }),
  });
  if (!resp.ok) throw new Error(`Anthropic ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  const result = data.content?.find((c: any) => c.type === "tool_use")?.input;
  if (!result) throw new Error("Anthropic no devolvió el análisis estructurado");
  return { provider: "anthropic", modelo, result };
}

// Groq expone una API compatible con OpenAI: imagen como data URI y tools tipo "function".
async function groq(i: LlmInput): Promise<LlmOutput> {
  const modelo = Deno.env.get("GROQ_MODEL") ?? "qwen/qwen3.8-27b";
  const body: Record<string, unknown> = {
    model: modelo,
    max_completion_tokens: 4000,
    temperature: 0.2,
    messages: [
      { role: "system", content: i.system },
      {
        role: "user",
        content: [
          { type: "text", text: i.text },
          { type: "image_url", image_url: { url: `data:${i.mediaType};base64,${i.imageB64}` } },
        ],
      },
    ],
    tools: [{ type: "function", function: { name: i.tool.name, description: i.tool.description, parameters: i.tool.input_schema } }],
    tool_choice: { type: "function", function: { name: i.tool.name } },
  };
  const effort = Deno.env.get("GROQ_REASONING_EFFORT"); // ej. "none" para Qwen 3.x, si el modelo lo admite
  if (effort) body.reasoning_effort = effort;

  const pedir = () => fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("GROQ_API_KEY") ?? ""}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  let resp = await pedir();
  // Plan gratuito: límite de tokens por minuto. Esperamos lo que indica Groq (máx. 65 s) y reintentamos una vez.
  if (resp.status === 429) {
    const txt = await resp.text();
    const seg = Number(resp.headers.get("retry-after")) || Number(txt.match(/try again in ([\d.]+)s/)?.[1]) || 60;
    await new Promise((ok) => setTimeout(ok, Math.min(65, Math.ceil(seg) + 1) * 1000));
    resp = await pedir();
  }
  if (!resp.ok) throw new Error(`Groq ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  const args = data.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) throw new Error("Groq no devolvió el análisis estructurado");
  let result: any;
  try { result = JSON.parse(args); } catch { throw new Error("Groq devolvió JSON inválido: " + String(args).slice(0, 200)); }
  return { provider: "groq", modelo, result };
}

// Transcripción del relato (Groq Whisper, API compatible con OpenAI). Requiere GROQ_API_KEY.
export async function transcribir(audio: Blob, nombreArchivo: string): Promise<string> {
  const key = Deno.env.get("GROQ_API_KEY");
  if (!key) throw new Error("Falta GROQ_API_KEY para transcribir el audio");
  const form = new FormData();
  form.append("file", audio, nombreArchivo);
  form.append("model", Deno.env.get("GROQ_STT_MODEL") ?? "whisper-large-v3-turbo");
  form.append("language", "es");
  form.append("response_format", "json");
  form.append("temperature", "0");
  form.append("prompt", "Relato de un niño o niña de jardín describiendo su dibujo. Español rioplatense.");
  const resp = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  if (!resp.ok) throw new Error(`Groq STT ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  return String(data.text ?? "").trim();
}
