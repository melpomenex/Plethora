import catalog from "./pocketCatalog.json";

export type PocketLanguageId = "en" | "fr" | "de" | "es" | "it" | "pt" | "nl";
export type PocketQualityPreset = "automatic" | "high" | "balanced" | "fast" | "ultra-light" | "custom";
export type PocketQuantization = "auto" | "standard" | "int8";

interface Asset {
  url: string;
  sha256: string;
  bytes: number;
}

export interface PocketModel {
  id: string;
  configId: string;
  name: string;
  language: PocketLanguageId;
  quality: Exclude<PocketQualityPreset, "automatic" | "custom"> | "standard";
  experimental: boolean;
  supportsInt8: boolean;
  parameters?: number;
  rewardTuned?: boolean;
  revision: string;
  weight: Asset;
  tokenizer: Asset;
  embeddingRevision: string;
  voiceCloningWeights: { url: string; revision: string; pointerGitSha1: string; bytes: number };
}

export interface PocketVoice {
  id: string;
  name: string;
  language: PocketLanguageId;
  legacy: boolean;
  origin: string;
  license?: string;
  attributionUrl: string;
}

export interface PocketLanguage {
  id: PocketLanguageId;
  name: string;
  defaultModel: string;
  defaultVoice: string;
  sample: string;
}

export const POCKET_MODELS = catalog.models as readonly PocketModel[];
export const POCKET_VOICES = catalog.voices as readonly PocketVoice[];
export const POCKET_LANGUAGES = catalog.languages as readonly PocketLanguage[];
export const POCKET_DEFAULT_MODEL = "english";
export const POCKET_RUNTIME_RELEASE = catalog.release;
export const POCKET_MODEL_LICENSE = { name: catalog.modelLicense, url: catalog.modelAttributionUrl };

const modelsById = new Map(POCKET_MODELS.map((model) => [model.id, model]));
const voicesById = new Map(POCKET_VOICES.map((voice) => [voice.id, voice]));
const languagesById = new Map(POCKET_LANGUAGES.map((language) => [language.id, language]));

export function getPocketModel(id: string | undefined): PocketModel | undefined {
  if (!id) return undefined;
  const canonical = Object.hasOwn(catalog.aliases, id)
    ? catalog.aliases[id as keyof typeof catalog.aliases]
    : id;
  return modelsById.get(canonical);
}

export function getPocketVoice(id: string | undefined): PocketVoice | undefined {
  return id ? voicesById.get(id.replace(/^pocket-builtin-/, "").toLowerCase()) : undefined;
}

export function getPocketLanguage(languageTag: string | undefined): PocketLanguage | undefined {
  const tag = languageTag?.trim().toLowerCase().split(/[-_]/, 1)[0];
  return languagesById.get(tag as PocketLanguageId)
    ?? POCKET_LANGUAGES.find((language) => language.name.toLowerCase() === tag);
}

export function getPocketPreviewText(languageTag: string | undefined): string {
  return (getPocketLanguage(languageTag) ?? POCKET_LANGUAGES[0]).sample;
}

export function recommendPocketQuality(
  cores: number,
  memoryGiB: number | undefined,
  longForm = false,
): Exclude<PocketQualityPreset, "automatic" | "custom" | "ultra-light"> {
  if (cores <= 4 || (memoryGiB !== undefined && memoryGiB <= 4)) return "fast";
  if (longForm && cores >= 8 && memoryGiB !== undefined && memoryGiB >= 16) return "high";
  return "balanced";
}

export function getPocketModelForPreset(
  languageTag: string | undefined,
  preset: PocketQualityPreset,
): PocketModel {
  const language = getPocketLanguage(languageTag) ?? POCKET_LANGUAGES[0];
  if (preset === "automatic") {
    const device = typeof navigator === "undefined"
      ? undefined
      : navigator as Navigator & { deviceMemory?: number };
    preset = recommendPocketQuality(device?.hardwareConcurrency ?? 8, device?.deviceMemory);
  }
  return POCKET_MODELS.find((model) =>
    model.language === language.id && model.quality === preset && !model.rewardTuned
    && (language.id !== "en" || preset !== "high" || model.id === "english_2026-09_24l")
  ) ?? modelsById.get(language.defaultModel)!;
}
