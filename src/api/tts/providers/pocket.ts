import { checkPocketTTSAvailable, generatePocketSpeech, listPocketCustomVoices } from "../../pocketTts";
import { isTauri } from "../../../lib/tauri";
import { TTSServiceError } from "../errors";
import { getPocketModel, getPocketVoice, POCKET_MODELS, POCKET_VOICES, type PocketModel } from "../pocketCatalog";
import type { PocketSynthesisProvenance, TTSProviderAdapter, TTSSynthesizeRequest } from "../types";
import { decodeBase64DataUrl } from "./shared";

function selectedModel(id: string): PocketModel {
  const model = getPocketModel(id);
  if (!model) throw new TTSServiceError(`Pocket TTS does not recognize model ${id}.`, "validation");
  return model;
}

function selectedVoice(request: Pick<TTSSynthesizeRequest, "voice" | "voiceProfile">): string {
  const id = request.voice || request.voiceProfile?.voice;
  const builtIn = getPocketVoice(id);
  if (builtIn) return builtIn.id;
  if (id && /^custom:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return id;
  throw new TTSServiceError(id ? `Pocket TTS does not recognize voice ${id}.` : "Choose a Pocket TTS voice.", "validation");
}

export const pocketAdapter: TTSProviderAdapter = {
  id: "pocket",
  label: "Pocket TTS",
  kind: "local",
  auth: { mode: "none" },
  canEnumerateModels: true,
  capabilities: {
    supportsSpeed: false,
    supportsInstructions: false,
    supportsCloning: true,
    supportsCustomVoiceIds: false,
    supportsWordTimings: false,
    audioFormats: ["wav"],
    maxInputChars: 5000,
  },
  async listModels() {
    const voiceIds = POCKET_VOICES.map((voice) => voice.id);
    return POCKET_MODELS.map((model) => ({
      id: model.id,
      name: model.name,
      vendor: "Kyutai",
      supportedVoices: voiceIds,
      supportedParameters: [],
      description: model.experimental ? "Experimental" : undefined,
      contextLength: 5000,
    }));
  },
  async listVoices(ctx, modelId) {
    const model = selectedModel(modelId);
    const profiles = new Map(ctx.tts.voiceProfiles.filter((profile) => profile.provider === "pocket").map((profile) => [profile.voice, profile]));
    const builtin = [...POCKET_VOICES].sort((a, b) =>
      Number(b.language === model.language) - Number(a.language === model.language)
      || a.name.localeCompare(b.name)
    ).map((voice) => ({
      id: voice.id,
      name: profiles.get(voice.id)?.name || voice.name,
      provider: "pocket" as const,
      language: voice.language,
      modelId: model.id,
      vendor: "Kyutai",
      kind: "builtin" as const,
      metadata: voice,
    }));
    const local = isTauri() ? await listPocketCustomVoices().catch(() => []) : [];
    return [...builtin, ...local.filter((voice) => voice.model === model.id && voice.revision === model.revision).map((voice) => ({
      id: voice.id,
      name: voice.name,
      provider: "pocket" as const,
      language: voice.language,
      modelId: model.id,
      vendor: "Pocket TTS",
      kind: "cloned" as const,
      metadata: voice,
    }))];
  },
  async resolveProvenance(ctx, request) {
    const model = selectedModel(request.model);
    const voice = selectedVoice(request);
    const status = await checkPocketTTSAvailable();
    if (status.state !== "installed") {
      throw new TTSServiceError(status.error || "Install the Pocket TTS runtime first.", "provider", true);
    }
    const native = status.source === "native";
    const entry = getPocketVoice(voice);
    if (ctx.config.pocketQuantization === "int8" && !model.supportsInt8) {
      throw new TTSServiceError("The selected Pocket TTS model requires standard inference.", "validation");
    }
    if (!native && (model.id !== "english" || !entry?.legacy || ctx.config.pocketQuantization === "int8")) {
      throw new TTSServiceError("This Pocket TTS model, voice, or inference setting requires the native runtime.", "validation");
    }
    const local = !entry ? (await listPocketCustomVoices()).find((item) => item.id === voice) : undefined;
    if (!entry && (!local || local.model !== model.id || local.revision !== model.revision)) {
      throw new TTSServiceError("This custom Pocket TTS voice is unavailable for the selected model.", "validation");
    }
    return {
      provider: "pocket",
      runtimeRelease: status.release ?? null,
      runtimeSource: status.source ?? null,
      runtimeArtifact: status.artifact_sha256 ?? null,
      executableVersion: status.executable_version ?? null,
      modelId: model.id,
      modelRevision: native ? (local ? model.voiceCloningWeights.revision : model.revision) : null,
      voiceId: voice,
      voiceProfileRevision: local?.profile_revision ?? null,
      quantization: native ? (ctx.config.pocketQuantization === "int8" ? "int8" : "standard") : null,
    };
  },
  async synthesize(ctx, request) {
    const model = selectedModel(request.model);
    const voice = selectedVoice(request);
    try {
      const { audioUrl, durationSec, result } = await generatePocketSpeech({
        text: request.text,
        model: model.id,
        voice,
        quantization: ctx.config.pocketQuantization,
        threads: ctx.config.pocketThreads,
        signal: request.signal,
      });
      const audioData = decodeBase64DataUrl(result.audio_data ?? audioUrl);
      const pocketProvenance: PocketSynthesisProvenance = {
        provider: "pocket",
        runtimeRelease: result.runtime_release ?? null,
        runtimeSource: result.runtime_source ?? null,
        runtimeArtifact: result.artifact_sha256 ?? null,
        executableVersion: result.executable_version ?? null,
        modelId: model.id,
        modelRevision: result.model_revision ?? null,
        voiceId: voice,
        voiceProfileRevision: result.voice_profile_revision ?? null,
        quantization: result.runtime_source === "native" ? result.quantization ?? null : null,
      };
      return {
        audioUrl,
        audioData,
        durationSec,
        mimeType: "audio/wav",
        rawOutput: { provider: "pocket", model: model.id, voice, pocketProvenance },
      };
    } catch (error) {
      request.signal?.throwIfAborted();
      throw new TTSServiceError(error instanceof Error ? error.message : "Pocket TTS failed.", "provider", true);
    }
  },
};
