/**
 * Curated MIT-licensed reference voice catalog for local Chatterbox TTS.
 * Source: https://github.com/devnen/Chatterbox-TTS-Server (MIT License)
 * Each voice is a clean ~650–800 KB WAV reference clip used for zero-shot
 * speaker conditioning in Chatterbox Nano and Chatterbox Turbo.
 */

export const CHATTERBOX_VOICE_SOURCE_BASE_URL =
  "https://raw.githubusercontent.com/devnen/Chatterbox-TTS-Server/main/voices";

export const CHATTERBOX_DEFAULT_VOICE_ID = "chatterbox-default";
export const CHATTERBOX_PREVIEW_PHRASE =
  "Hello! This is a preview of my voice running locally in Plethora.";

export interface ChatterboxCatalogVoice {
  id: string;
  name: string;
  fileName?: string;
  url?: string;
  description: string;
  kind: "builtin";
}

const STARTER_VOICE_NAMES = [
  "Abigail",
  "Adrian",
  "Alexander",
  "Alice",
  "Austin",
  "Axel",
  "Connor",
  "Cora",
  "Elena",
  "Eli",
  "Emily",
  "Everett",
  "Gabriel",
  "Gianna",
  "Henry",
  "Ian",
  "Jade",
  "Jeremiah",
  "Jordan",
  "Julian",
  "Layla",
  "Leonardo",
  "Michael",
  "Miles",
  "Olivia",
  "Ryan",
  "Taylor",
  "Thomas",
] as const;

export const CHATTERBOX_STARTER_VOICES: readonly ChatterboxCatalogVoice[] = [
  {
    id: "chatterbox-default",
    name: "Chatterbox Default",
    description: "Built-in default checkpoint voice (no reference clip needed)",
    kind: "builtin",
  },
  {
    id: "chatterbox-expressive",
    name: "Chatterbox Expressive",
    description: "Dynamic expressive reading style using the default checkpoint voice",
    kind: "builtin",
  },
  ...STARTER_VOICE_NAMES.map((name) => ({
    id: `chatterbox-voice-${name.toLowerCase()}`,
    name,
    fileName: `${name}.wav`,
    url: `${CHATTERBOX_VOICE_SOURCE_BASE_URL}/${name}.wav`,
    description: `Curated reference voice (${name}) · MIT licensed`,
    kind: "builtin" as const,
  })),
];
