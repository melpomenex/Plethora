import type { Request3D } from "./types.ts";
import { normalizeLLMResponse } from "../../../api/llm/response.ts";

const ollama = "http://127.0.0.1:11434";
const local = "http://127.0.0.1:1234/v1";
const pinned = { redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" } as const;

function bounded(signal: AbortSignal | undefined, ms: number) {
  const limit = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, limit]) : limit;
}

async function read(response: Response) {
  if (!response.ok || !response.body)
    throw new Error(`Local model request failed (HTTP ${response.status}).`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 512 * 1024) throw new Error("Provider response too large");
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    await reader.cancel();
  }
}

export async function listLocalModels(provider: string, signal?: AbortSignal): Promise<string[]> {
  if (provider !== "ollama" && provider !== "openai-local")
    throw new Error("Only local inference is enabled.");
  const data = await read(
    await fetch(provider === "ollama" ? ollama + "/api/tags" : local + "/models", {
      ...pinned,
      signal: bounded(signal, 8000),
    })
  );
  const entries = provider === "ollama" ? data.models : data.data;
  if (!Array.isArray(entries)) throw new Error("No local model catalog");
  return entries
    .filter(
      (m) =>
        provider !== "ollama" ||
        (m.details?.format === "gguf" &&
          m.size > 0 &&
          !m.remote_host &&
          !m.remote_model &&
          (!m.capabilities || m.capabilities.includes("completion")))
    )
    .map((m) => (provider === "ollama" ? m.name : m.id))
    .filter(
      (id) =>
        typeof id === "string" && /^[a-zA-Z0-9_./:-]{1,150}$/.test(id) && !/cloud|embed/i.test(id)
    );
}

export interface LocalRequest extends Request3D {
  retrieval?: boolean;
  seed?: number;
  outputMode?: "json" | "text" | "tool";
  /** PNG data URI of this experimental artifact only, for optional local inspection. */
  image?: string;
}
export interface Completion {
  raw: string;
  usage: Record<string, number>;
  finish?: string;
}

function finalText(raw: string) {
  // Some compatibility servers place hidden reasoning in the visible channel.
  return raw
    .slice(raw.lastIndexOf("</think>") === -1 ? 0 : raw.lastIndexOf("</think>") + 8)
    .replace(/<think>[\s\S]*$/i, "")
    .trim();
}

/** No ambient provider credentials or production settings. Both paths use Plethora's egress policy. */
export async function complete(
  req: LocalRequest,
  system: string,
  user: string,
  schema?: object
): Promise<Completion> {
  const { model, provider, outputMode = "json", tokens = 768, reasoning = "off", seed = 42 } = req;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new Error("Invalid model seed");
  const signal = bounded(req.signal, 60000);
  signal.throwIfAborted();
  if (!model || !provider || !(await listLocalModels(provider, signal)).includes(model))
    throw new Error("Select an installed local completion model by its exact catalog ID.");
  if (!Number.isInteger(tokens) || tokens < 32 || tokens > 4096)
    throw new Error("Use 32–4096 output tokens.");
  if (!["off", "on"].includes(reasoning)) throw new Error("Reasoning must be off or on.");
  if (
    req.image &&
    (req.image.length > 350000 || !/^data:image\/png;base64,[a-zA-Z0-9+/]+={0,2}$/.test(req.image))
  )
    throw new Error("Only small embedded PNG snapshots are accepted.");
  const messages = [
    { role: "system" as const, content: system },
    { role: "user" as const, content: user },
  ];
  const usage: Record<string, number> = { cost: 0 };
  if (provider === "openai-local") {
    if (reasoning === "on" || outputMode === "tool" || req.image)
      throw new Error("This compatibility route supports text prompting only.");
    const { streamBrowserLLM } = await import("../../browserLlmTransport.ts");
    let raw = "",
      finish: string | undefined;
    await streamBrowserLLM(
      {
        provider: "openai",
        baseUrl: local,
        messages,
        model,
        pinEndpoint: true,
        temperature: 0,
        maxTokens: tokens,
      },
      {
        signal,
        onChunk(s) {
          raw += s;
          if (raw.length > 65536) throw new Error("Model output too large");
        },
        onDone(info) {
          finish = info?.finishReason;
          if (info?.usage?.promptTokens !== undefined) usage.input = info.usage.promptTokens;
          if (info?.usage?.completionTokens !== undefined)
            usage.output = info.usage.completionTokens;
        },
      }
    );
    return { raw: finalText(raw), usage, finish };
  }
  // Existing browserChatCompletion cannot carry native Ollama format/think controls,
  // AbortSignal or usage metadata. Keep the pinned wire options local to this experiment.
  const { authorizeChat } = await import("../../privacy/aiEgress.ts");
  const baseUrl = ollama + "/api/chat";
  await authorizeChat(
    {
      provider: "ollama",
      model,
      baseUrl,
      messages: req.image
        ? [
            messages[0],
            {
              role: "user",
              content: [
                { type: "text", text: user },
                { type: "image_url", imageUrl: req.image },
              ],
            },
          ]
        : messages,
    },
    signal
  );
  const body = JSON.stringify({
    model,
    stream: false,
    messages: req.image
      ? [messages[0], { ...messages[1], images: [req.image.split(",")[1]] }]
      : messages,
    ...(outputMode === "json" ? { format: schema ?? "json" } : {}),
    ...(outputMode === "tool"
      ? {
          tools: [
            {
              type: "function",
              function: {
                name: "submit",
                description: "Return the requested artifact as JSON",
                parameters: schema ?? { type: "object" },
              },
            },
          ],
        }
      : {}),
    think: reasoning === "on",
    options: { temperature: 0, num_predict: tokens, seed },
  });
  const data = await read(
    await fetch(baseUrl, {
      ...pinned,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal,
    })
  );
  const calls = data.message?.tool_calls;
  if (
    calls &&
    (outputMode !== "tool" || calls.length !== 1 || calls[0].function?.name !== "submit")
  )
    throw new Error("Unexpected tool call");
  const normalized = normalizeLLMResponse({
    content: calls ? JSON.stringify(calls[0].function.arguments) : data.message?.content,
    finishReason: data.done_reason,
    usage: { promptTokens: data.prompt_eval_count, completionTokens: data.eval_count },
  });
  if (normalized.usage?.promptTokens !== undefined) usage.input = normalized.usage.promptTokens;
  if (normalized.usage?.completionTokens !== undefined)
    usage.output = normalized.usage.completionTokens;
  return { raw: finalText(normalized.content), usage, finish: normalized.finishReason };
}
