import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "../../../lib/tauri";
import { getProviderSettings } from "../../../utils/ttsSettings";
import {
  CHATTERBOX_MAX_CHARS_PER_REQUEST,
  CHATTERBOX_MODEL_ID,
  CHATTERBOX_NANO_MODEL_ID,
} from "../../../utils/chatterboxAudio";
import { CHATTERBOX_STARTER_VOICES } from "../chatterboxCatalog";
import { TTSServiceError } from "../errors";
import type { TTSAdapterContext, TTSModelInfo, TTSProviderAdapter, TTSVoiceInfo } from "../types";
import { binaryResult, fetchBinary, fetchJson } from "./shared";

export type ChatterboxVariantId = "chatterbox-nano" | "chatterbox-turbo";

export type ChatterboxLifecycleState =
  | "notInstalled"
  | "preflightFailed"
  | "installing"
  | "downloading"
  | "ready"
  | "starting"
  | "running"
  | "loadingModel"
  | "error";

export interface ChatterboxVariantStatus {
  id: ChatterboxVariantId;
  label: string;
  description: string;
  hfRepo: string;
  ready: boolean;
  diskUsageBytes: number;
  estimatedBytes: number;
  recommended: boolean;
}

export interface ChatterboxRuntimeStatus {
  state: ChatterboxLifecycleState;
  installReason: string | null;
  running: boolean;
  port: number | null;
  baseUrl: string | null;
  backend: string;
  selectedVariant: ChatterboxVariantId;
  recommendedVariant: ChatterboxVariantId;
  installedVariants: ChatterboxVariantStatus[];
  runtimeReady: boolean;
  modelsReady: boolean;
  modelLoaded: boolean;
  downloadInProgress: boolean;
  diskUsageBytes: number;
  lowMemoryAdvisory: string | null;
  error: string | null;
}

const DEFAULT_MODELS: TTSModelInfo[] = [
  {
    id: CHATTERBOX_NANO_MODEL_ID,
    name: "Chatterbox Nano (110M)",
    description: "Lightweight single-step model optimized for CPU and low-VRAM hosts.",
    vendor: "Local Daemon",
    supportedVoices: null,
    supportedParameters: [],
  },
  {
    id: CHATTERBOX_MODEL_ID,
    name: "Chatterbox Turbo",
    description: "Full expressive model designed for CUDA, Metal (MPS), or ROCm GPUs.",
    vendor: "Local Daemon",
    supportedVoices: null,
    supportedParameters: [],
  },
];

const DEFAULT_VOICES: TTSVoiceInfo[] = CHATTERBOX_STARTER_VOICES.map((v) => ({
  id: v.id,
  name: v.name,
  provider: "chatterbox",
  modelId: CHATTERBOX_NANO_MODEL_ID,
  vendor: "Local Daemon",
  kind: "builtin",
}));

/** Resolve the live local daemon base URL, auto-starting it when enabled. */
export async function resolveChatterboxBaseUrl(autoStart: boolean): Promise<string> {
  if (!isTauri()) {
    throw new TTSServiceError(
      "Local Chatterbox TTS requires Plethora Desktop. Use OpenAI-compatible on Web/PWA to connect to an external server.",
      "validation",
      false,
    );
  }

  let status = await invoke<ChatterboxRuntimeStatus>("chatterbox_status");
  if (!status.running || !status.baseUrl) {
    if (!status.runtimeReady || !status.modelsReady) {
      throw new TTSServiceError(
        "Chatterbox local runtime is not installed yet. Open Settings → Text To Speech and click Install & Enable.",
        "validation",
        false,
      );
    }
    if (!autoStart) {
      throw new TTSServiceError(
        "Chatterbox daemon is stopped. Start it in Settings → Text To Speech or enable Auto-start.",
        "provider",
        true,
      );
    }
    status = await invoke<ChatterboxRuntimeStatus>("chatterbox_start");
  }

  if (!status.baseUrl) {
    throw new TTSServiceError("Chatterbox daemon did not report a local endpoint.", "provider", true);
  }

  return `${status.baseUrl.replace(/\/+$/, "")}/v1`;
}

/**
 * Poll `/health` until the daemon's Chatterbox model finishes cold-loading
 * (or fails). Prevents immediate HTTP 503 failures when clicking Preview or
 * starting playback right after launching the daemon.
 */
async function waitForChatterboxModelReady(
  baseUrl: string,
  signal?: AbortSignal,
  timeoutMs = 120_000,
): Promise<void> {
  const healthUrl = `${baseUrl.replace(/\/v1\/?$/, "")}/health`;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    try {
      const res = await fetch(healthUrl, { signal });
      if (res.ok) {
        const data = (await res.json()) as {
          model_loaded?: boolean;
          loading?: boolean;
          load_error?: string | null;
        };
        if (data.model_loaded) return;
        if (data.load_error && !data.loading) {
          throw new TTSServiceError(
            `Chatterbox failed to load model: ${data.load_error}`,
            "provider",
            false,
          );
        }
      }
    } catch (err) {
      if (err instanceof TTSServiceError) throw err;
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 1000);
      signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
  }

  throw new TTSServiceError(
    "Timed out waiting for Chatterbox model to finish loading.",
    "provider",
    true,
  );
}

export const chatterboxAdapter: TTSProviderAdapter = {
  id: "chatterbox",
  label: "Chatterbox (Local)",
  kind: "local",
  auth: { mode: "none" },
  capabilities: {
    supportsSpeed: false,
    supportsInstructions: false,
    supportsCloning: true,
    supportsCustomVoiceIds: true,
    supportsWordTimings: false,
    audioFormats: ["wav", "pcm"],
    maxInputChars: CHATTERBOX_MAX_CHARS_PER_REQUEST,
  },
  canEnumerateModels: true,

  async listModels(): Promise<TTSModelInfo[]> {
    return DEFAULT_MODELS;
  },

  async listVoices(ctx, modelId): Promise<TTSVoiceInfo[]> {
    if (!isTauri()) {
      return DEFAULT_VOICES.map((v) => ({ ...v, modelId }));
    }
    try {
      const status = await invoke<ChatterboxRuntimeStatus>("chatterbox_status");
      if (!status.running || !status.baseUrl) {
        return DEFAULT_VOICES.map((v) => ({ ...v, modelId }));
      }
      const payload = (await fetchJson(
        "chatterbox",
        `${status.baseUrl.replace(/\/+$/, "")}/v1/audio/voices`,
        {},
      )) as { voices?: Array<{ id: string; name: string; is_builtin?: boolean }> };
      if (payload && Array.isArray(payload.voices) && payload.voices.length > 0) {
        const merged = new Map<string, TTSVoiceInfo>();
        for (const v of DEFAULT_VOICES) {
          merged.set(v.id, { ...v, modelId });
        }
        for (const v of payload.voices) {
          merged.set(v.id, {
            id: v.id,
            name: v.name,
            provider: "chatterbox",
            modelId,
            vendor: "Local Daemon",
            kind: v.is_builtin === false ? "cloned" : "builtin",
          });
        }
        return Array.from(merged.values());
      }
    } catch {
      // Return defaults if daemon is cold or unreachable
    }
    return DEFAULT_VOICES.map((v) => ({ ...v, modelId }));
  },

  async synthesize(ctx: TTSAdapterContext, request) {
    const config = getProviderSettings(ctx.tts, "chatterbox");
    const baseUrl = await resolveChatterboxBaseUrl(config.autoStart !== false);
    await waitForChatterboxModelReady(baseUrl, request.signal);
    const model = request.model || config.modelId || CHATTERBOX_NANO_MODEL_ID;
    const voice = request.voice || request.voiceProfile?.voice || config.voiceId || "chatterbox-default";
    const format = request.responseFormat === "pcm" ? "pcm" : "wav";

    const result = await fetchBinary(
      "chatterbox",
      `${baseUrl}/audio/speech`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          input: request.text,
          voice,
          response_format: format,
        }),
        signal: request.signal,
      },
      format,
    );

    return binaryResult("chatterbox", model, format, result.data, result.mimeType);
  },
};
