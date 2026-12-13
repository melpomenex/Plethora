import { sendAudio } from "../../../lib/privacy/aiEgress";
import { mapHttpError, readProviderMessage, TTSServiceError } from "../errors";
import { createOwnedObjectUrl } from "../../../diagnostics/ownedObjectUrl";

export const MAX_RETRIES = 2;

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runWithRetry<T>(provider: string, operation: () => Promise<T>): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= MAX_RETRIES) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      attempt += 1;
      const retryable = error instanceof TTSServiceError && error.recoverable && attempt <= MAX_RETRIES;
      if (!retryable) break;
      await wait(200 * attempt);
    }
  }
  if (lastError instanceof TTSServiceError) throw lastError;
  throw new TTSServiceError(`Network error while contacting ${provider}.`, "network", true);
}

export async function fetchJson(
  provider: string,
  url: string,
  init: RequestInit,
): Promise<unknown> {
  return runWithRetry(provider, async () => {
    let response: Response;
    try {
      response = init.body
        ? await sendAudio("tts", provider, url, init)
        : await fetch(url, { ...init, redirect: "error", credentials: "omit" });
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message : "Network error";
      const isOpaque = /load failed|failed to fetch|networkerror/i.test(rawMsg);
      const cleanMsg = isOpaque
        ? `Could not connect to ${provider} service at the configured endpoint. Ensure the service is running and accessible.`
        : rawMsg;
      throw new TTSServiceError(cleanMsg, "network", true);
    }
    if (!response.ok) throw mapHttpError(provider, response.status, await readProviderMessage(response));
    try {
      return await response.json();
    } catch {
      throw new TTSServiceError(`${provider} returned an invalid JSON response.`, "provider", true);
    }
  });
}

export function audioMime(format: string): string {
  switch (format) {
    case "wav": return "audio/wav";
    case "pcm": return "audio/pcm";
    case "opus": return "audio/ogg; codecs=opus";
    case "aac": return "audio/aac";
    default: return "audio/mpeg";
  }
}

export async function fetchBinary(
  provider: string,
  url: string,
  init: RequestInit,
  format: string,
): Promise<{ data: ArrayBuffer; mimeType: string }> {
  return runWithRetry(provider, async () => {
    let response: Response;
    try {
      response = init.body
        ? await sendAudio("tts", provider, url, init)
        : await fetch(url, { ...init, redirect: "error", credentials: "omit" });
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message : "Network error";
      const isOpaque = /load failed|failed to fetch|networkerror/i.test(rawMsg);
      const cleanMsg = isOpaque
        ? `Could not connect to ${provider} service at the configured endpoint. Ensure the service is running and accessible.`
        : rawMsg;
      throw new TTSServiceError(cleanMsg, "network", true);
    }
    if (!response.ok) throw mapHttpError(provider, response.status, await readProviderMessage(response));
    const data = await response.arrayBuffer();
    if (!data.byteLength) throw new TTSServiceError(`${provider} returned empty audio response.`, "provider", true);
    return { data, mimeType: response.headers?.get("content-type") || audioMime(format) };
  });
}

export function binaryResult(
  provider: string,
  model: string,
  format: string,
  data: ArrayBuffer,
  mimeType = audioMime(format),
) {
  // Owned URL (eliminate-long-running-memory-growth 5.1): every synthesized
  // blob URL is registry-tracked under tts-synthesis so leaks are observable
  // and revoke-all is possible.
  const audioUrl = createOwnedObjectUrl(new Blob([data], { type: mimeType }), {
    owner: "tts-synthesis",
    ownerId: model,
  });
  return {
    audioUrl,
    audioData: data,
    mimeType,
    rawOutput: { provider, model, format },
  };
}

/**
 * Decode a base64 `data:` URL into an `ArrayBuffer` without `fetch()`,
 * which is blocked for `data:` URIs under Tauri's `connect-src` CSP.
 */
export function decodeBase64DataUrl(url: string): ArrayBuffer | undefined {
  const match = /^data:[^,]*;base64,(.+)$/i.exec(url);
  if (!match) return undefined;
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}
