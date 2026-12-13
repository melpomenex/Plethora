/** Device-local cloud permission. Provider classes are presentation labels only. */
export type CloudAiProviderClass = 'plethora-hosted' | 'byo-key';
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
export type CloudAiDisclosurePresenter = (info: CloudAiDisclosureInfo) => Promise<boolean>;
interface ConsentContext { profile: string; strictLocalOnly: boolean }
interface Grant { scope: string; grantedAt: number; providerClass: CloudAiProviderClass }
const STORAGE_KEY = 'plethora.privacy.cloudAiDisclosure.v2';
const REVISION = 2;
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
  plethora: 'Plethora hosted gateway',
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
const pending = new Map<string, Promise<boolean>>();
let lastDialog: Promise<unknown> | undefined;

export function setCloudAiDisclosurePresenter(p: CloudAiDisclosurePresenter | null,
  readContext?: () => ConsentContext): void {
  presenter = p;
  if (readContext) context = readContext;
}
export function resolveCloudAiProviderClass(provider: string): CloudAiProviderClass {
  return provider === 'plethora' ? 'plethora-hosted' : 'byo-key';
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
  return JSON.stringify([REVISION, context().profile, info]);
}
function grants(): Grant[] {
  if (storageRevoked) return [];
  try {
    const rows: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(rows) ? rows.filter(row => typeof row?.scope === 'string'
      && Number.isSafeInteger(row.grantedAt) && row.grantedAt > 0
      && ['byo-key', 'plethora-hosted'].includes(row.providerClass)) : [];
  } catch { return []; }
}
export function getAcknowledgedProviderClass(): CloudAiProviderClass | null {
  const prefix = JSON.stringify([REVISION, context().profile]).slice(0, -1) + ',';
  return grants().filter(g => g.scope.startsWith(prefix)).at(-1)?.providerClass ?? null;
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
  pending.clear();
  storageRevoked = true;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem('plethora.privacy.cloudAiDisclosure.v1');
    storageRevoked = false;
  } catch { /* fail closed for this session */ }
}

export async function ensureCloudAiDisclosure(opts: EnsureCloudAiDisclosureOptions,
  show = presenter): Promise<boolean> {
  if (opts.signal?.aborted) return false;
  const info = resolve(opts);
  if (info === 'local') return true;
  if (!info || context().strictLocalOnly || !show) return false;
  const scope = key(info);
  const epoch = generation;
  const valid = () => !opts.signal?.aborted && epoch === generation &&
    !context().strictLocalOnly && scope === key(info);
  if (grants().some(g => g.scope === scope)) return valid();
  let dialog = pending.get(scope);
  if (!dialog) {
    // The app has a single modal host. Serialize distinct scopes and share identical prompts.
    const ask = async () => {
      if (!valid() || !await show(info) || !valid()) return false;
      try {
        const rows = grants().filter(g => g.scope !== scope);
        rows.push({ scope, grantedAt: Date.now(), providerClass: info.providerClass });
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(-128)));
        storageRevoked = false;
      } catch { /* Explicit permission is valid only for this dispatch. */ }
      return true;
    };
    dialog = Promise.resolve(lastDialog).then(ask).catch(() => false);
    lastDialog = dialog;
    pending.set(scope, dialog);
  }
  try { return await dialog && valid(); }
  finally { if (pending.get(scope) === dialog) pending.delete(scope); }
}
