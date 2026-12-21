/** Device-local cloud permission. Provider classes are presentation labels only. */
export type CloudAiProviderClass = 'byo-key';
export type CloudAiFeatureClass = 'ai_actions' | 'embeddings' | 'transcription' | 'tts';
export interface EnsureCloudAiDisclosureOptions {
  featureClass: CloudAiFeatureClass;
  provider: string;
  baseUrl?: string;
  model?: string;
  processors?: readonly string[];
  categories?: readonly string[];
  purpose?: string;
  isLocal?: boolean;
  signal?: AbortSignal;
}
export interface CloudAiDisclosureInfo {
  featureClass: CloudAiFeatureClass;
  providerClass: CloudAiProviderClass;
  provider: string;
  origin: string;
  purpose: string;
  processors: string[];
  categories: string[];
}
export type CloudAiDisclosurePresenter = (info: CloudAiDisclosureInfo, signal?: AbortSignal) => Promise<boolean>;
interface ConsentContext { profile: string; strictLocalOnly: boolean }
interface Grant { scope: string; grantedAt: number; providerClass: CloudAiProviderClass }
const STORAGE_KEY = 'plethora.privacy.cloudAiDisclosure.v2';
const REVISION = 2;
// A new, explicit disclosure for AI actions covers text and image inputs.
// Do not silently treat an older text-only grant as image authorization.
const AI_ACTIONS_AGREEMENT_REVISION = 3;
const origins: Record<string, string> = {
  openai: 'https://api.openai.com', anthropic: 'https://api.anthropic.com',
  gemini: 'https://generativelanguage.googleapis.com', cohere: 'https://api.cohere.com',
  deepseek: 'https://api.deepseek.com', openrouter: 'https://openrouter.ai',
  groq: 'https://api.groq.com', deepgram: 'https://api.deepgram.com',
  elevenlabs: 'https://api.elevenlabs.io', fal: 'https://fal.run',
  'minimax-plan': 'https://api.minimax.io',
  ollama: 'http://localhost:11434',
};
const services: Record<string, string> = {
  'chatgpt-plan': 'OpenAI ChatGPT plan',
  'copilot-plan': 'GitHub Copilot CLI',
  antigravity: 'Google Antigravity CLI',
};
const data: Record<CloudAiFeatureClass, string[]> = {
  ai_actions: ['prompts', 'chat history', 'document excerpts'],
  embeddings: ['search text', 'document excerpts'],
  transcription: ['audio recording'], tts: ['text to read aloud'],
};
let presenter: CloudAiDisclosurePresenter | null = null;
let context: () => ConsentContext = () => ({ profile: 'local', strictLocalOnly: false });
let generation = 0;
let revokeNative: (() => void) | undefined;
export function setNativeRevocationHandler(handler: () => void) { revokeNative = handler; }
let storageRevoked = false;
type PendingDisclosure = { result: Promise<boolean>; controller: AbortController; waiters: number };
const pending = new Map<string, PendingDisclosure>();

function untilAbort(result: Promise<boolean>, signal?: AbortSignal): Promise<boolean> {
  if (!signal) return result;
  if (signal.aborted) return Promise.resolve(false);
  return new Promise(resolve => {
    const stop = () => resolve(false);
    signal.addEventListener("abort", stop, { once: true });
    void result.then(resolve, () => resolve(false))
      .finally(() => signal.removeEventListener("abort", stop));
  });
}
let lastDialog: Promise<unknown> | undefined;

export function setCloudAiDisclosurePresenter(p: CloudAiDisclosurePresenter | null,
  readContext?: () => ConsentContext): void {
  presenter = p;
  if (readContext) context = readContext;
}
export function resolveCloudAiProviderClass(_provider: string): CloudAiProviderClass {
  return 'byo-key';
}

function resolve(opts: EnsureCloudAiDisclosureOptions): CloudAiDisclosureInfo | 'local' | null {
  const provider = opts.provider.trim().toLowerCase();
  const endpoint = opts.baseUrl?.trim() || (Object.hasOwn(origins, provider) ? origins[provider] : '');
  let origin = Object.hasOwn(services, provider) ? services[provider] : '';
  if (endpoint) {
    try {
      const url = new URL(endpoint);
      if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) return null;
      if (['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)) return opts.isLocal === false && !opts.baseUrl ? null : 'local';
      if (url.protocol !== 'https:') return null;
      origin = url.origin;
    } catch { return null; }
  } else if (opts.isLocal && ['system', 'ondevice', 'android', 'pocket', 'apple'].includes(provider)) {
    return 'local';
  }
  if (!origin || !provider || !data[opts.featureClass]) return null;
  if (opts.featureClass === "ai_actions") {
    // All AI actions for this destination share the same clearly disclosed
    // data scope. Changing a model or moving from generation to review is
    // not a new agreement. A different provider/origin is.
    return {
      featureClass: "ai_actions", provider, providerClass: resolveCloudAiProviderClass(provider),
      origin, purpose: "AI actions and diagram review",
      categories: [
        "prompts and chat history", "selected document excerpts",
        "images you include", "generated diagram images and measurements",
      ],
      processors: ["the destination’s model providers, including those it selects for routed models"],
    };
  }
  const processors = new Set(opts.processors);
  if (['openrouter', 'copilot-plan', 'plethora', 'antigravity'].includes(provider)) {
    processors.add(opts.model?.split('/')[0] || 'provider-selected model services');
  }
  const categories = new Set([...data[opts.featureClass], ...(opts.categories ?? [])]);
  return {
    featureClass: opts.featureClass, provider, providerClass: resolveCloudAiProviderClass(provider),
    origin, purpose: opts.purpose ?? opts.featureClass, processors: [...processors].sort(),
    categories: [...categories].sort(),
  };
}

function key(info: CloudAiDisclosureInfo): string {
  return JSON.stringify([info.featureClass === 'ai_actions' ? AI_ACTIONS_AGREEMENT_REVISION : REVISION, context().profile, info]);
}
function grants(): Grant[] {
  if (storageRevoked) return [];
  try {
    const rows: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(rows) ? rows.filter(row => typeof row?.scope === 'string'
      && Number.isSafeInteger(row.grantedAt) && row.grantedAt > 0
      && row.providerClass === 'byo-key') : [];
  } catch { return []; }
}
export function getAcknowledgedProviderClass(): CloudAiProviderClass | null {
  const prefixes = [REVISION, AI_ACTIONS_AGREEMENT_REVISION].map(rev =>
    JSON.stringify([rev, context().profile]).slice(0, -1) + ',');
  return grants().filter(g => prefixes.some(prefix => g.scope.startsWith(prefix))).at(-1)?.providerClass ?? null;
}
export function isCloudAiDisclosed(opts: EnsureCloudAiDisclosureOptions): boolean {
  const info = resolve(opts);
  if (info === 'local') return true;
  return !!info && !context().strictLocalOnly && grants().some(g => g.scope === key(info));
}
/** Deletion represents revocation. Also invalidate pending dialogs, including queued work. */
export function resetCloudAiDisclosure(): void {
  generation++;
  revokeNative?.();
  for (const dialog of pending.values()) dialog.controller.abort();
  pending.clear();
  storageRevoked = true;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem('plethora.privacy.cloudAiDisclosure.v1');
    storageRevoked = false;
  } catch { /* fail closed for this session */ }
}

export function getCloudAiDisclosureBlockReason(
  opts: EnsureCloudAiDisclosureOptions,
  show = presenter,
): string | null {
  if (opts.signal?.aborted) return 'Request was cancelled before cloud AI disclosure completed.';
  const info = resolve(opts);
  if (info === 'local') return null;
  if (!info) return 'Cloud AI disclosure cannot verify this provider endpoint. Use a supported provider or an HTTPS base URL without embedded credentials.';
  if (context().strictLocalOnly) return 'Cloud AI disclosure is blocked because Strict Local-Only mode is active or privacy settings have not finished loading.';
  if (!show) return 'Cloud AI disclosure dialog is not ready yet. Please try again.';
  return null;
}

export async function ensureCloudAiDisclosure(opts: EnsureCloudAiDisclosureOptions,
  show = presenter): Promise<boolean> {
  if (opts.signal?.aborted) return false;
  const info = resolve(opts);
  if (info === 'local') return true;
  if (!info || context().strictLocalOnly || !show) return false;
  const scope = key(info);
  const epoch = generation;
  const valid = () => epoch === generation && !context().strictLocalOnly && scope === key(info);
  if (grants().some(g => g.scope === scope)) return valid() && !opts.signal?.aborted;
  let dialog = pending.get(scope);
  if (!dialog) {
    // Share overlapping requests for the same scope. Cancel a prompt only
    // when its last waiter leaves, or when all grants are revoked.
    const controller = new AbortController();
    const ask = async () => {
      const live = () => !controller.signal.aborted && valid();
      if (!live() || !await untilAbort(show(info, controller.signal), controller.signal) || !live()) return false;
      try {
        const rows = grants().filter(g => g.scope !== scope);
        rows.push({ scope, grantedAt: Date.now(), providerClass: info.providerClass });
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
        storageRevoked = false;
      } catch { /* Explicit permission is valid only for this dispatch. */ }
      return true;
    };
    const result = Promise.resolve(lastDialog).then(ask).catch(() => false);
    dialog = { result, controller, waiters: 0 };
    lastDialog = result;
    pending.set(scope, dialog);
  }
  dialog.waiters++;
  try { return await untilAbort(dialog.result, opts.signal) && valid() && !opts.signal?.aborted; }
  finally {
    if (--dialog.waiters === 0) {
      dialog.controller.abort();
      if (pending.get(scope) === dialog) pending.delete(scope);
    }
  }
}
