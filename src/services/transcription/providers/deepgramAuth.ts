import type { Settings } from "../../../stores/settingsStore";

function nonEmpty(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Resolve Deepgram API key from user settings (BYOK). */
export function resolveDeepgramApiKey(settings: Settings): string {
  return nonEmpty(settings.audioTranscription.deepgram?.apiKey);
}
