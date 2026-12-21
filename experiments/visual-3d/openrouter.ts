import type { Completion, LocalRequest } from "../../src/lib/visuals/three/provider.ts";

const root = "https://openrouter.ai/api/v1";
const modelId = /^[\w.:-]+\/[\w./:-]+$/;
const pin: RequestInit = { redirect: "error", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" };
const count = (x: unknown): number | undefined => typeof x === "number" && Number.isSafeInteger(x) && x >= 0 ? x : undefined;
const price = (x: unknown): number | undefined => typeof x === "string" && x.trim() && Number.isFinite(+x) && +x >= 0 ? +x : undefined;
export type RouterModel = { id: string; name: string; image: boolean; params: string[]; input?: number; output?: number; maxOutput?: number };
export type Fetcher = typeof fetch;

async function readJson(res: Response, cap: number) {
  if (res.ok) return readBody(res, cap);
  const status = `OpenRouter HTTP ${res.status}.`;
  if (res.status !== 400) throw Error(status);
  let body;
  try { body = await readBody(res, 16 * 1024); } catch { throw Error(status); }
  // Report a known category, not upstream strings that can echo prompts or secrets.
  const detail = JSON.stringify(body?.error ?? "").slice(0, 16000);
  const reason = /thinking|reasoning/i.test(detail) ? "The provider rejected the reasoning settings."
    : /response[_ ]format|json[_ ]schema|structured[_ ]outputs/i.test(detail) ? "The provider rejected the requested JSON response format."
    : /max[_ ]tokens|output[_ ]tokens|output token/i.test(detail) ? "The provider rejected the output token limit."
    : /data policy|data_collection|privacy settings/i.test(detail) ? "No eligible route matched the request’s data policy."
    : "";
  throw Error(reason ? status + " " + reason : status);
}

async function readBody(res: Response, cap: number) {
  if (!res.body) throw Error("OpenRouter returned an empty response.");
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let text = "", bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > cap) throw Error("OpenRouter response too large.");
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function routerModels(fetcher: Fetcher = fetch, signal?: AbortSignal): Promise<RouterModel[]> {
  const timeout = AbortSignal.timeout(12000);
  // The catalog is public. Never send the API key to list models.
  const data = await readJson(await fetcher(root + "/models", { ...pin, signal: signal ? AbortSignal.any([timeout, signal]) : timeout }), 8 * 1024 * 1024);
  if (!Array.isArray(data.data)) throw Error("OpenRouter returned no model list.");
  return data.data.flatMap((m: any) => {
    if (typeof m?.id !== "string" || m.id.length > 150 || !modelId.test(m.id) || /(?:^|\/)auto$/.test(m.id)) return [];
    if (!m.architecture?.output_modalities?.includes("text")) return [];
    const params = Array.isArray(m.supported_parameters) ? m.supported_parameters.filter((v: unknown) => typeof v === "string") : [];
    if (!params.includes("max_tokens")) return [];
    return [{ id: m.id, name: typeof m.name === "string" ? m.name.slice(0, 180) : m.id,
      image: m.architecture?.input_modalities?.includes("image") === true, params,
      input: price(m.pricing?.prompt), output: price(m.pricing?.completion), maxOutput: count(m.top_provider?.max_completion_tokens) || undefined }];
  }).sort((a: RouterModel, b: RouterModel) => a.name.localeCompare(b.name));
}

export class OutputBudget {
  reserved = 0;
  calls = 0;
  reported = 0;
  billed = 0;
  missingUsage = false;
  missingCost = false;
  readonly total: number;
  readonly perCall: number;
  readonly signal: AbortSignal;
  readonly reuseReportedOutput: boolean;
  constructor(total: number, perCall: number, signal: AbortSignal, reuseReportedOutput = false) {
    this.total = total; this.perCall = perCall; this.signal = signal; this.reuseReportedOutput = reuseReportedOutput;
    if (!Number.isSafeInteger(total) || !Number.isSafeInteger(perCall) || total < 64 || total > 50000 ||
      perCall < 64 || perCall > 50000 || perCall > total) throw Error("Enter valid output token limits.");
  }
  reserve(modelCap?: number) {
    this.signal.throwIfAborted();
    const n = Math.min(this.perCall, this.total - this.reserved, modelCap ?? this.total);
    if (n < 64) throw Error("Run output budget exhausted.");
    this.reserved += n;
    this.calls++;
    return n;
  }
  record(usage: any, cap: number) {
    const output = count(usage?.completion_tokens), input = count(usage?.prompt_tokens);
    const cost = typeof usage?.cost === "number" && Number.isFinite(usage.cost) && usage.cost >= 0 ? usage.cost : undefined;
    if (output === undefined) this.missingUsage = true;
    else this.reported += output;
    if (cost === undefined) this.missingCost = true;
    else this.billed += cost;
    if (output !== undefined && output > cap) {
      this.reserved = this.total; // Provider misreported or ignored the limit: fail closed.
      throw Error("OpenRouter exceeded the requested output cap; stopped.");
    }
    if (this.reuseReportedOutput && output !== undefined) this.reserved -= cap - output;
    return {
      ...(output === undefined ? {} : { output }),
      ...(cost === undefined ? {} : { cost }),
      ...(input === undefined ? {} : { input }),
    };
  }
}

export function routerTransport(key: string, model: RouterModel, budget: OutputBudget, fetcher: Fetcher = fetch, syntheticSources: ReadonlySet<string> = new Set(), callLimit?: number) {
  if (!/^[!-~]{12,300}$/.test(key) || !modelId.test(model.id)) throw Error("Enter an OpenRouter key and choose a model.");
  return async (req: LocalRequest, system: string, text: string, schema?: object): Promise<Completion> => {
    if (req.provider !== "openrouter" || req.model !== model.id || (req.source !== undefined && !syntheticSources.has(req.source)) || req.objective || text.length > 50000 || system.length > 16000)
      throw Error("Hosted runs only accept the typed prompt and approved synthetic source data.");
    if (req.image && (!model.image || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(req.image) || req.image.length > 650000))
      throw Error("Invalid or unavailable vision input.");
    if (text.includes(key) || system.includes(key) || /sk-or-v1-[a-zA-Z0-9_-]{12,}/.test(text)) throw Error("Remove credentials from the prompt.");
    req.signal?.throwIfAborted();
    const cap = budget.reserve(Math.min(model.maxOutput ?? budget.total, callLimit ?? budget.total));
    const timeout = AbortSignal.timeout(cap > 8192 ? 180000 : 60000);
    const body: Record<string, unknown> = {
      model: model.id, max_tokens: cap, stream: false, usage: { include: true },
      provider: { allow_fallbacks: false, require_parameters: true, data_collection: "deny" },
      messages: [{ role: "system", content: system }, {
        role: "user",
        content: req.image ? [{ type: "text", text }, { type: "image_url", image_url: { url: req.image } }] : text,
      }],
    };
    if (model.params.includes("temperature")) body.temperature = 0;
    if (model.params.includes("reasoning")) {
      // These reasoning routes reject the explicit off switch. Keep effort low
      // so reasoning does not crowd out the scene within the shared output cap.
      body.reasoning = /^(?:google\/gemini-4-hydrogen|minimax\/minimax-m4|meta\/muse-ember-1\.1)(?:-\d{8})?(?::[\w-]+)?$/.test(model.id)
        ? { effort: "low", exclude: true }
        : { enabled: false, exclude: true };
    }
    if (schema && model.params.includes("structured_outputs"))
      body.response_format = { type: "json_schema", json_schema: { name: "scene", strict: true, schema } };
    else if (model.params.includes("response_format")) body.response_format = { type: "json_object" };
    let data;
    try {
      data = await readJson(await fetcher(root + "/chat/completions", {
        ...pin, method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        signal: AbortSignal.any([timeout, budget.signal, ...(req.signal ? [req.signal] : [])]),
        body: JSON.stringify(body),
      }), 512 * 1024);
    } catch (error) {
      budget.missingUsage = true;
      budget.missingCost = true;
      throw error;
    }
    const usage = budget.record(data.usage, cap);
    const choice = data.choices?.[0];
    if (typeof choice?.message?.content !== "string") throw Error("OpenRouter returned no usable scene text.");
    if (choice.message.content.includes(key) || /sk-or-v1-[a-zA-Z0-9_-]{12,}/.test(choice.message.content))
      throw Error("Provider returned potentially sensitive data.");
    return { raw: choice.message.content, finish: choice.finish_reason, usage };
  };
}
