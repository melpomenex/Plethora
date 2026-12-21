/**
 * Client-side model catalog for the native Android TTS provider. Mirrors the
 * Kotlin `TtsModelRegistry` for default selection and display before the
 * plugin's `listModels` resolves. The plugin is always the source of truth at
 * runtime (it reports real install state); this is a static fallback.
 */

export interface AndroidTtsModelDescriptor {
  id: string;
  name: string;
  kind: "kitten" | "kokoro";
  description: string;
  isDefault: boolean;
  approxBytes: number;
}

/**
 * KittenTTS Micro — the compact default. Maps to sherpa-onnx `kitten-nano`.
 * Small enough to be the recommended first download.
 */
export const KITTEN_NANO: AndroidTtsModelDescriptor = {
  id: "kitten-nano",
  name: "KittenTTS Micro",
  kind: "kitten",
  description: "Compact default English voice. Smallest download, good for first run.",
  isDefault: true,
  approxBytes: 27 * 1024 * 1024,
};

/**
 * Kokoro-82M v1.0 (INT8 multilingual) — the optional higher-quality model.
 * 54 verified voices across 9 language/accent groups, ~132 MB compressed.
 */
export const KOKORO_MULTI_LANG_V1_0: AndroidTtsModelDescriptor = {
  id: "kokoro-int8-multi-lang-v1_0",
  name: "Kokoro-82M (54 voices)",
  kind: "kokoro",
  description: "High-quality multilingual TTS with 54 verified voices across 9 languages.",
  isDefault: false,
  approxBytes: 132_353_410,
};

/** @deprecated Legacy English-only model id kept for backward compatibility. */
export const KOKORO_EN_V0_19: AndroidTtsModelDescriptor = {
  id: "kokoro-en-v0_19",
  name: "Kokoro-82M (Legacy English)",
  kind: "kokoro",
  description: "Legacy English-only model with 11 speakers.",
  isDefault: false,
  approxBytes: 319_625_534,
};

export const ANDROID_TTS_MODELS: readonly AndroidTtsModelDescriptor[] = [
  KITTEN_NANO,
  KOKORO_MULTI_LANG_V1_0,
];

export const ANDROID_TTS_DEFAULT_MODEL_ID = KITTEN_NANO.id;

export function describeAndroidModel(id: string): AndroidTtsModelDescriptor | undefined {
  if (id === KOKORO_EN_V0_19.id) return KOKORO_EN_V0_19;
  return ANDROID_TTS_MODELS.find((m) => m.id === id);
}
