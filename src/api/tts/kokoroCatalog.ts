/**
 * Canonical Kokoro-82M v1.0 Sherpa-ONNX voice catalogue.
 *
 * All 54 speaker IDs (`sid` 0..53) are verified directly against:
 *   - `kokoro-int8-multi-lang-v1_0.tar.bz2`
 *   - SHA-256: `72c347230107ef8a31098ec4d468a605244beef5f1ed00db97efa13518800653`
 *   - `model.int8.onnx` metadata (`n_speakers=54`, `sample_rate=24000`, `id2speaker`)
 *   - `voices.bin` (`28,200,960` bytes = `54 * 510 * 256 * 4`)
 */

export const KOKORO_V1_0_MODEL_ID = "kokoro-int8-multi-lang-v1_0";
export const KOKORO_V1_0_SHA256 =
  "72c347230107ef8a31098ec4d468a605244beef5f1ed00db97efa13518800653";
export const KOKORO_V1_0_ARCHIVE_BYTES = 132_353_410;
export const KOKORO_V1_0_SAMPLE_RATE = 24_000;

export type KokoroGender = "female" | "male";

export interface KokoroVoiceEntry {
  /** Verified integer speaker ID in `kokoro-int8-multi-lang-v1_0` `voices.bin`. */
  sid: number;
  /** Canonical upstream voice identifier (e.g. `af_heart`, `am_michael`). */
  id: string;
  /** Human-friendly display name. */
  name: string;
  /** BCP-47 language tag. */
  language: string;
  /** Accent / regional label for UI filtering. */
  accent: string;
  gender: KokoroGender;
}

export interface KokoroVoiceBlend {
  primaryVoiceId: string;
  secondaryVoiceId: string;
  /** Weight of `primaryVoiceId` in [0, 1]. Secondary weight is `1 - primaryWeight`. */
  primaryWeight: number;
}

const PREFIX_META: Record<
  string,
  { language: string; accent: string; gender: KokoroGender }
> = {
  af: { language: "en-US", accent: "American", gender: "female" },
  am: { language: "en-US", accent: "American", gender: "male" },
  bf: { language: "en-GB", accent: "British", gender: "female" },
  bm: { language: "en-GB", accent: "British", gender: "male" },
  ef: { language: "es", accent: "Spanish", gender: "female" },
  em: { language: "es", accent: "Spanish", gender: "male" },
  ff: { language: "fr", accent: "French", gender: "female" },
  hf: { language: "hi", accent: "Hindi", gender: "female" },
  hm: { language: "hi", accent: "Hindi", gender: "male" },
  if: { language: "it", accent: "Italian", gender: "female" },
  im: { language: "it", accent: "Italian", gender: "male" },
  jf: { language: "ja", accent: "Japanese", gender: "female" },
  jm: { language: "ja", accent: "Japanese", gender: "male" },
  pf: { language: "pt-BR", accent: "Brazilian Portuguese", gender: "female" },
  pm: { language: "pt-BR", accent: "Brazilian Portuguese", gender: "male" },
  zf: { language: "zh", accent: "Mandarin", gender: "female" },
  zm: { language: "zh", accent: "Mandarin", gender: "male" },
};

const RAW_SPEAKERS: ReadonlyArray<readonly [number, string]> = [
  [0, "af_alloy"],
  [1, "af_aoede"],
  [2, "af_bella"],
  [3, "af_heart"],
  [4, "af_jessica"],
  [5, "af_kore"],
  [6, "af_nicole"],
  [7, "af_nova"],
  [8, "af_river"],
  [9, "af_sarah"],
  [10, "af_sky"],
  [11, "am_adam"],
  [12, "am_echo"],
  [13, "am_eric"],
  [14, "am_fenrir"],
  [15, "am_liam"],
  [16, "am_michael"],
  [17, "am_onyx"],
  [18, "am_puck"],
  [19, "am_santa"],
  [20, "bf_alice"],
  [21, "bf_emma"],
  [22, "bf_isabella"],
  [23, "bf_lily"],
  [24, "bm_daniel"],
  [25, "bm_fable"],
  [26, "bm_george"],
  [27, "bm_lewis"],
  [28, "ef_dora"],
  [29, "em_alex"],
  [30, "ff_siwis"],
  [31, "hf_alpha"],
  [32, "hf_beta"],
  [33, "hm_omega"],
  [34, "hm_psi"],
  [35, "if_sara"],
  [36, "im_nicola"],
  [37, "jf_alpha"],
  [38, "jf_gongitsune"],
  [39, "jf_nezumi"],
  [40, "jf_tebukuro"],
  [41, "jm_kumo"],
  [42, "pf_dora"],
  [43, "pm_alex"],
  [44, "pm_santa"],
  [45, "zf_xiaobei"],
  [46, "zf_xiaoni"],
  [47, "zf_xiaoxiao"],
  [48, "zf_xiaoyi"],
  [49, "zm_yunjian"],
  [50, "zm_yunxi"],
  [51, "zm_yunxia"],
  [52, "zm_yunyang"],
  [53, "em_santa"],
];

function formatVoiceName(id: string): string {
  const [, rawName = id] = id.split("_");
  return rawName.charAt(0).toUpperCase() + rawName.slice(1);
}

export const KOKORO_V1_0_VOICES: readonly KokoroVoiceEntry[] = RAW_SPEAKERS.map(
  ([sid, id]) => {
    const prefix = id.slice(0, 2);
    const meta = PREFIX_META[prefix];
    return {
      sid,
      id,
      name: `${formatVoiceName(id)} (${meta.accent})`,
      language: meta.language,
      accent: meta.accent,
      gender: meta.gender,
    };
  },
);

const BY_ID = new Map(KOKORO_V1_0_VOICES.map((v) => [v.id, v]));
const BY_SID = new Map(KOKORO_V1_0_VOICES.map((v) => [v.sid, v]));

export function getKokoroVoiceById(id: string): KokoroVoiceEntry | undefined {
  return BY_ID.get(id);
}

export function getKokoroVoiceBySid(sid: number): KokoroVoiceEntry | undefined {
  return BY_SID.get(sid);
}

export function resolveKokoroSpeakerId(voiceIdOrSid: string | number): number | undefined {
  if (typeof voiceIdOrSid === "number") {
    return BY_SID.has(voiceIdOrSid) ? voiceIdOrSid : undefined;
  }
  const normalized = voiceIdOrSid.trim().replace(/^kokoro-builtin-/, "");
  const byId = BY_ID.get(normalized);
  if (byId) return byId.sid;
  const parsed = Number.parseInt(normalized, 10);
  if (Number.isInteger(parsed) && String(parsed) === normalized && BY_SID.has(parsed)) {
    return parsed;
  }
  return undefined;
}

export function parseKokoroVoicePrefix(
  voiceId: string,
): { language: string; accent: string; gender: KokoroGender } | undefined {
  const match = voiceId.match(/^([a-z]{2})_[^_]+$/i);
  if (!match) return undefined;
  return PREFIX_META[match[1].toLowerCase()];
}

export function filterKokoroVoices(filters: {
  language?: string;
  accent?: string;
  gender?: KokoroGender;
  query?: string;
}): KokoroVoiceEntry[] {
  const q = filters.query?.trim().toLowerCase() ?? "";
  return KOKORO_V1_0_VOICES.filter((v) => {
    if (filters.language && v.language !== filters.language) return false;
    if (filters.accent && v.accent.toLowerCase() !== filters.accent.toLowerCase()) return false;
    if (filters.gender && v.gender !== filters.gender) return false;
    if (
      q &&
      !v.id.toLowerCase().includes(q) &&
      !v.name.toLowerCase().includes(q) &&
      !v.accent.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
}

export function getKokoroPreviewPhrase(language?: string): string {
  switch (language) {
    case "es":
      return "Hola, esta es una vista previa de voz en Plethora.";
    case "fr":
      return "Bonjour, ceci est un aperçu vocal dans Plethora.";
    case "hi":
      return "नमस्ते, यह प्लेथोरा में एक आवाज़ पूर्वावलोकन है।";
    case "it":
      return "Ciao, questa è un'anteprima vocale in Plethora.";
    case "ja":
      return "こんにちは。これはPlethoraの音声プレビューです。";
    case "pt-BR":
      return "Olá, esta é uma prévia de voz no Plethora.";
    case "zh":
      return "你好，这是 Plethora 的语音预览。";
    default:
      return "Welcome to Plethora. This is a Kokoro voice preview.";
  }
}

export function validateKokoroVoiceBlend(
  blend: KokoroVoiceBlend,
): { valid: true } | { valid: false; error: string } {
  const primary = BY_ID.get(blend.primaryVoiceId);
  const secondary = BY_ID.get(blend.secondaryVoiceId);
  if (!primary) return { valid: false, error: `Unknown primary voice: ${blend.primaryVoiceId}` };
  if (!secondary) return { valid: false, error: `Unknown secondary voice: ${blend.secondaryVoiceId}` };
  if (primary.id === secondary.id) {
    return { valid: false, error: "Choose two different voices to blend." };
  }
  if (!Number.isFinite(blend.primaryWeight) || blend.primaryWeight <= 0 || blend.primaryWeight >= 1) {
    return { valid: false, error: "Blend weight must be strictly between 0 and 1." };
  }
  if (primary.language !== secondary.language) {
    return {
      valid: false,
      error: "Blended voices must share the same language for natural pronunciation.",
    };
  }
  return { valid: true };
}
