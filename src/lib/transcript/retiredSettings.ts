// Migration only. Never read the standalone cookie values, even during export.
const retiredKeys = new Set([
  "plethora_youtube_cookies", "incrementum_youtube_cookies",
  "plethora_youtube_cookie_file", "incrementum_youtube_cookie_file",
  "last_youtube_transcript_diagnostic",
]);
const settingsKeys = ["plethora-settings", "incrementum-settings"];

export function isRetiredStorageKey(key: string) {
  return retiredKeys.has(key);
}

export function cleanYouTubeSettings<T>(settings: T): T {
  if (typeof settings !== "object" || !settings) return settings;
  return Object.fromEntries(Object.entries(settings).filter(([key]) => key === "enabled" || key === "apiKey")) as T;
}

export function cleanTranscriptStorage(key: string, value: string): string | null {
  if (isRetiredStorageKey(key)) return null;
  if (!settingsKeys.includes(key)) return value;
  try {
    const parsed = JSON.parse(value, (field, item) => field === "youtube" ? cleanYouTubeSettings(item) : item);
    return JSON.stringify(parsed);
  } catch {
    // Never export unparseable settings. Leave the original in place for repair.
    return null;
  }
}

export function purgeRetiredTranscriptSettings(storage: Storage) {
  for (const key of retiredKeys) {
    try { storage.removeItem(key); } catch { /* Retry at next startup. */ }
  }
  for (const key of settingsKeys) {
    try {
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const clean = cleanTranscriptStorage(key, raw);
      if (clean !== null && clean !== raw) storage.setItem(key, clean);
    } catch { /* Hydration and backups independently filter old settings. */ }
  }
}
