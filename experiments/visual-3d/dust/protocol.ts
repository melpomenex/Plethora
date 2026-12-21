export const presets: Record<string, string> = {
  Magnitude: "http://127.0.0.1:10100/inference/v1",
  "llama.cpp": "http://127.0.0.1:8080/v1",
  "LM Studio": "http://127.0.0.1:1234/v1",
  Ollama: "http://127.0.0.1:11434/v1",
};
export function normalize(base: string) {
  const u = new URL(base.trim());
  if (u.hostname === "localhost") u.hostname = "127.0.0.1";
  if (
    !/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) ||
    !/^https?:$/.test(u.protocol) ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !/^\/[\w./-]*$/.test(u.pathname) ||
    /^(169\.254\.|0\.|(?:22[4-9]|23[0-9]|24[0-9]|25[0-5])\.|100\.100\.100\.200|168\.63\.129\.16|\[|metadata\.)/.test(
      u.hostname
    )
  )
    throw Error("Invalid inference address");
  return u.origin + u.pathname.replace(/\/+$/, "");
}
export function profile(model: string) {
  return {
    model,
    family: /dust/i.test(model) ? "Dust candidate" : "manual / unknown",
    size: model.match(/(?:^|[^0-9])(2b|4b|9b)\b/i)?.[1],
    quantization: model.match(/(?:IQ|Q)\d[\w]*|[BF]*F(?:16|32)/i)?.[0],
  };
}
export const messages = (prompt: string) => [
  { role: "system", content: "You are a Sandflow 3D model." },
  {
    role: "user",
    content:
      '{"task":"generate","lang":"sand3d","version":"1.x.x","form":"parts","joints":false}\n\n' +
      prompt,
  },
];
export function extract(raw: string, finish: string) {
  if (finish !== "stop")
    throw Error(finish === "length" ? "Token limit reached" : "Incomplete generation");
  if (!raw.trim() || /<\/?think>|<\|(?:im_|end)/i.test(raw))
    throw Error("Empty response or incompatible chat template");
  const match = raw.trim().match(/^`{3}(?:python|py)?\s*\n([\s\S]*?)\n`{3}$/i);
  if (raw.includes("```") && !match) throw Error("Ambiguous code fences");
  return match ? match[1] : raw;
}
export type Settings = {
  name: string;
  base: string;
  model: string;
  temperature?: number;
  tokens: number;
  stream: boolean;
  timeout: number;
  seed?: number;
  context?: number;
  revision?: string;
  sizeOverride?: string;
};
export const defaults: Settings = {
  name: "Magnitude",
  base: presets.Magnitude,
  model: "",
  tokens: 15000,
  temperature: 0,
  stream: true,
  timeout: 900,
};
export async function inference(
  cfg: Settings,
  key: string,
  prompt: string,
  signal: AbortSignal,
  emit: (d: object) => void,
  vision?: string[]
) {
  const start = Date.now(),
    controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const watchdog = (seconds: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), seconds * 1000);
  };
  watchdog(prompt ? (cfg.stream ? Math.min(cfg.timeout, 180) : cfg.timeout) : 30);
  try {
    const body = {
      model: cfg.model,
      messages: vision
        ? [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                ...vision.map((url) => ({ type: "image_url", image_url: { url } })),
              ],
            },
          ]
        : messages(prompt),
      temperature: cfg.temperature,
      seed: cfg.seed,
      max_tokens: cfg.tokens,
      stream: cfg.stream,
    };
    const res = await fetch(normalize(cfg.base) + (prompt ? "/chat/completions" : "/models"), {
      method: prompt ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.any([signal, controller.signal, AbortSignal.timeout(cfg.timeout * 1000)]),
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
      body: prompt ? JSON.stringify(body) : undefined,
    });
    if (!res.ok || !res.body)
      throw Error(
        "HTTP " +
          res.status +
          ([401, 403].includes(res.status)
            ? " • check API key"
            : res.status === 400
              ? " • disable streaming or clear optional sampling controls"
              : !prompt
                ? " • enter model manually"
                : "")
      );
    watchdog(cfg.stream ? 180 : cfg.timeout);
    let raw = "",
      pending = "",
      finish = "",
      bytes = 0,
      first: number | undefined,
      tokens: number | undefined;
    const streaming = res.headers.get("content-type")?.includes("event-stream");
    function parse(line: string) {
      if (!line.trim() || (streaming && !line.startsWith("data:"))) return;
      const text = streaming ? line.slice(5).trim() : line;
      if (text === "[DONE]") return;
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw Error("Malformed inference response");
      }
      if (json.error) throw Error("Inference server error");
      if (!prompt) {
        if (key && text.includes(key)) throw Error("Credential echo blocked");
        if (!Array.isArray(json.data)) throw Error("Discovery unsupported. Enter model manually.");
        emit({
          models: json.data
            .filter((x: any) => typeof x?.id === "string")
            .slice(0, 1000)
            .map((x: any) => ({ id: x.id, context: Number(x.context_length) || undefined })),
        });
        return;
      }
      const c = json.choices?.[0],
        m = c?.message ?? c?.delta;
      if (m?.reasoning || m?.reasoning_content)
        throw Error("Reasoning detected. Check Dust template.");
      if (m?.content) {
        if (typeof m.content !== "string") throw Error("Expected text");
        if (streaming) first ??= Date.now() - start;
        raw += m.content;
        if (key && raw.includes(key)) throw Error("Credential echo blocked");
        if (raw.length > 262144) throw Error("Program too large");
        emit({ delta: m.content });
      }
      finish = c?.finish_reason ?? finish;
      tokens = json.usage?.completion_tokens ?? tokens;
      first = json.timings?.time_to_first_token_ms ?? first;
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((bytes += value.length) > 2000000) throw Error("Response too large");
        watchdog(streaming ? 90 : cfg.timeout);
        pending += value;
        if (streaming) {
          const lines = pending.split("\n");
          pending = lines.pop()!;
          lines.forEach(parse);
        }
      }
      parse(pending);
    } finally {
      await reader.cancel().catch(() => {});
    }
    if (prompt) {
      const ms = Date.now() - start;
      emit({
        inference: {
          ms,
          firstMs: Number.isFinite(first) ? first : undefined,
          tokens: Number.isFinite(tokens) ? tokens : undefined,
        },
      });
      if (vision && finish !== "stop") throw Error("Incomplete review");
      return vision ? raw : extract(raw, finish);
    }
  } finally {
    clearTimeout(timer);
  }
}
