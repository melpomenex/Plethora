import { invokeCommand, isNativeMobile, isTauri } from "../../../lib/tauri";
import { TTSServiceError } from "../errors";
import {
  KOKORO_V1_0_MODEL_ID,
  KOKORO_V1_0_VOICES,
  getKokoroVoiceById,
  resolveKokoroSpeakerId,
} from "../kokoroCatalog";
import type { TTSModelInfo, TTSProviderAdapter, TTSVoiceInfo } from "../types";
import { decodeBase64DataUrl } from "./shared";

interface SherpaTtsResult {
  audioData: string;
  sampleRate: number;
  durationSec: number;
}

export const kokoroAdapter: TTSProviderAdapter = {
  id: "kokoro",
  label: "Kokoro-82M (Local)",
  kind: "local",
  auth: { mode: "none" },
  canEnumerateModels: true,
  capabilities: {
    supportsSpeed: true,
    supportsInstructions: false,
    supportsCloning: false,
    supportsCustomVoiceIds: false,
    supportsWordTimings: false,
    audioFormats: ["wav"],
    maxInputChars: 5000,
  },

  async listModels(): Promise<TTSModelInfo[]> {
    return [
      {
        id: KOKORO_V1_0_MODEL_ID,
        name: "Kokoro-82M v1.0 (54 voices)",
        vendor: "Kokoro",
        supportedVoices: KOKORO_V1_0_VOICES.map((v) => v.id),
        supportedParameters: ["speed"],
        contextLength: 5000,
        description:
          "Offline multilingual TTS via bundled Sherpa-ONNX (9 languages/accents, 24 kHz).",
      },
    ];
  },

  async listVoices(_ctx, modelId): Promise<TTSVoiceInfo[]> {
    const resolvedModel = modelId || KOKORO_V1_0_MODEL_ID;
    return KOKORO_V1_0_VOICES.map((v) => ({
      id: v.id,
      name: v.name,
      provider: "kokoro",
      modelId: resolvedModel,
      vendor: "Kokoro",
      language: v.language,
      gender: v.gender,
      style: v.accent,
      kind: "builtin",
      metadata: v,
    }));
  },

  async synthesize(_ctx, request) {
    if (!isTauri() || isNativeMobile()) {
      throw new TTSServiceError(
        "Local Kokoro-82M desktop synthesis requires the desktop app.",
        "provider",
        true
      );
    }
    const text = request.text?.trim();
    if (!text) {
      throw new TTSServiceError("Text is required.", "validation");
    }
    const voiceKey = request.voice || request.voiceProfile?.voice || "af_heart";
    const sid = resolveKokoroSpeakerId(voiceKey);
    if (sid === undefined) {
      throw new TTSServiceError(`Unknown Kokoro voice: ${voiceKey}`, "validation");
    }
    const modelId = request.model || KOKORO_V1_0_MODEL_ID;
    const speed =
      typeof request.speed === "number" && Number.isFinite(request.speed)
        ? Math.min(2, Math.max(0.5, request.speed))
        : 1;

    try {
      request.signal?.throwIfAborted();
      const result = await invokeCommand<SherpaTtsResult>("sherpa_tts_synthesize", {
        modelId,
        text,
        sid,
        speed,
      });
      request.signal?.throwIfAborted();
      const audioData = decodeBase64DataUrl(result.audioData);
      const voice = getKokoroVoiceById(voiceKey);
      return {
        audioUrl: result.audioData,
        audioData,
        mimeType: "audio/wav",
        durationSec: result.durationSec,
        rawOutput: {
          provider: "kokoro",
          model: modelId,
          voice: voice?.id ?? voiceKey,
          sid,
          sampleRate: result.sampleRate,
        },
      };
    } catch (error) {
      request.signal?.throwIfAborted();
      throw new TTSServiceError(
        error instanceof Error ? error.message : "Kokoro-82M synthesis failed.",
        "provider",
        true
      );
    }
  },
};
