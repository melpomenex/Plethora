import { getPocketLanguage, getPocketModel, getPocketVoice } from "../api/tts/pocketCatalog";
import { getAdapter } from "../api/tts/registry";
import type { PocketSynthesisProvenance } from "../api/tts/types";
import type { Settings } from "../stores/settingsStore";
import type { AudioEdition, AudioEditionSettings } from "../types/audioEdition";
import { getProviderSettings, type TTSProviderSettings, type TTSVoiceProfile } from "./ttsSettings";

export function getPocketEditionDefaults(config: TTSProviderSettings, documentLanguage?: string) {
  const chosenModel = getPocketModel(config.modelId);
  const language = getPocketLanguage(config.language)
    ?? getPocketLanguage(documentLanguage)
    ?? getPocketLanguage(chosenModel?.language)
    ?? getPocketLanguage("en")!;
  const voice = getPocketVoice(config.voiceId);
  return {
    language: language.id,
    model: chosenModel?.language === language.id ? chosenModel.id : language.defaultModel,
    voice: voice?.id === "alba" && language.id !== "en"
      ? language.defaultVoice
      : voice?.id || config.voiceId || language.defaultVoice,
  };
}

export function findPocketEditionVoice(settings: Settings, voiceId: string): TTSVoiceProfile | undefined {
  return settings.tts.voiceProfiles.find((profile) =>
    profile.provider === "pocket" && (profile.id === voiceId || profile.voice === voiceId)
  );
}

export function pocketEditionProviderConfig(settings: Settings, editionSettings: AudioEditionSettings) {
  return {
    ...getProviderSettings(settings.tts, "pocket"),
    language: editionSettings.language ?? "",
    pocketQuantization: editionSettings.pocketQuantization,
    pocketThreads: editionSettings.pocketThreads,
    responseFormat: "wav" as const,
  };
}

export async function resolvePocketEditionProvenance(
  settings: Settings,
  edition: Pick<AudioEdition, "voice" | "model">,
  generationSettings: AudioEditionSettings,
): Promise<PocketSynthesisProvenance> {
  const adapter = getAdapter("pocket");
  if (!adapter.resolveProvenance) throw new Error("Pocket TTS runtime details are unavailable.");
  return adapter.resolveProvenance(
    {
      settings,
      tts: settings.tts,
      config: pocketEditionProviderConfig(settings, generationSettings),
    },
    {
      model: edition.model,
      voice: edition.voice,
      voiceProfile: findPocketEditionVoice(settings, edition.voice),
    },
  );
}

export async function preparePocketEditionSettings(
  settings: Settings,
  edition: Pick<AudioEdition, "voice" | "model">,
  language: string,
): Promise<AudioEditionSettings> {
  const config = getProviderSettings(settings.tts, "pocket");
  const generationSettings: AudioEditionSettings = {
    language,
    responseFormat: "wav",
    pocketQuantization: config.pocketQuantization ?? "auto",
    pocketThreads: config.pocketThreads,
    pronunciationDictionary: { ...settings.tts.pronunciationDictionary },
  };
  return {
    ...generationSettings,
    pocketProvenance: await resolvePocketEditionProvenance(settings, edition, generationSettings),
  };
}

export function pocketEditionProvenanceMatches(
  expected: PocketSynthesisProvenance,
  actual: unknown,
): boolean {
  if (!actual || typeof actual !== "object") return false;
  const fields = [
    "provider", "runtimeRelease", "runtimeSource", "runtimeArtifact", "executableVersion",
    "modelId", "modelRevision", "voiceId", "voiceProfileRevision", "quantization",
  ] as const satisfies (keyof PocketSynthesisProvenance)[];
  if (expected.provider !== "pocket" || !expected.modelId || !expected.voiceId) return false;
  return fields.every((field) =>
    (expected[field] ?? null) === ((actual as PocketSynthesisProvenance)[field] ?? null)
  );
}
