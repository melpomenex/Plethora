import type { LLMRequest } from "../../api/llm";
import { ensureCloudAiDisclosure, isCloudAiDisclosed, type EnsureCloudAiDisclosureOptions } from "./cloudAiDisclosure";

type Chat = Pick<LLMRequest, "provider" | "model" | "messages" | "baseUrl"> & {
  context?: { documentId?: string };
};

export async function authorizeChat(request: Chat, signal?: AbortSignal) {
  const scope: EnsureCloudAiDisclosureOptions = {
    featureClass: "ai_actions", provider: request.provider, model: request.model,
    baseUrl: request.baseUrl, signal,
    categories: request.messages.some(m => Array.isArray(m.content) && m.content.some(p => p.type === "image_url"))
      ? ["images"] : undefined,
  };
  const id = request.context?.documentId;
  async function checkDocument() {
    if (!id) return;
    const { getDocument } = await import("../../api/documents");
    const doc = await getDocument(id);
    if (!doc || doc.isAiExcluded || (doc.isLocalOnly && !isLocalChat(scope))) {
      throw new Error("Document privacy prevents AI processing.");
    }
  }
  await checkDocument();
  if (!await ensureCloudAiDisclosure(scope)) throw new Error("Cloud AI permission required.");
  if (id) {
    await checkDocument();
    if (!isCloudAiDisclosed(scope)) throw new Error("Cloud AI permission expired.");
  }
  if (signal?.aborted) throw new DOMException("Stopped.", "AbortError");
  return scope;
}

export function isLocalChat(scope: EnsureCloudAiDisclosureOptions): boolean {
  if (!scope.baseUrl?.trim()) return scope.provider === "ollama";
  try {
    const url = new URL(scope.baseUrl);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch { return false; }
}

export async function authorizeAudioEgress(
  featureClass: "tts" | "transcription",
  provider: string,
  url: string,
  options?: { documentId?: string; signal?: AbortSignal },
): Promise<void> {
  if (options?.documentId) {
    const { getDocument } = await import("../../api/documents");
    const doc = await getDocument(options.documentId);
    if (!doc || doc.isAiExcluded || doc.isLocalOnly) {
      throw new Error("Document privacy prevents cloud audio processing.");
    }
  }
  if (!await ensureCloudAiDisclosure({
    featureClass, provider, baseUrl: url, signal: options?.signal,
    categories: provider === "fal" ? ["voice samples"] : undefined,
  })) throw new Error("Cloud audio permission required.");
  if (options?.signal?.aborted) throw new DOMException("Stopped.", "AbortError");
}

/** Re-check the actual endpoint on every request and retry. Never follow redirects with a body. */
export async function sendAudio(
  featureClass: "tts" | "transcription",
  provider: string,
  url: string,
  init: RequestInit,
  options?: { documentId?: string },
) {
  await authorizeAudioEgress(featureClass, provider, url, {
    documentId: options?.documentId,
    signal: init.signal ?? undefined,
  });
  return fetch(url, { ...init, redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
}
