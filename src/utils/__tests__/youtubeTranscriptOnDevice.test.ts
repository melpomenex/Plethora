import { expect, it, vi } from "vitest";
import { cleanTranscriptStorage, purgeRetiredTranscriptSettings } from "../../lib/transcript/retiredSettings";

it.each(["incrementum", "plethora"])("purges %s credentials before migration without reading cookie contents", prefix => {
  const settings = JSON.stringify({ state: { settings: { youtube: { enabled: true, transcriptServerApiKey: "secret", transcriptServerUrl: "https://example.org", transcriptOnDeviceEnabled: true }, other: 4 } } });
  const key = prefix + "-settings";
  const storage = { getItem: vi.fn((name) => name === key ? settings : null), removeItem: vi.fn(), setItem: vi.fn() };
  purgeRetiredTranscriptSettings(storage as unknown as Storage);
  for (const name of [prefix + "_youtube_cookies", prefix + "_youtube_cookie_file", "last_youtube_transcript_diagnostic"]) {
    expect(storage.getItem).not.toHaveBeenCalledWith(name);
    expect(storage.removeItem).toHaveBeenCalledWith(name);
    expect(cleanTranscriptStorage(name, "secret")).toBeNull();
  }
  const expected = JSON.stringify({ state: { settings: { youtube: { enabled: true }, other: 4 } } });
  expect(storage.setItem).toHaveBeenCalledWith(key, expected);
  expect(cleanTranscriptStorage(key, settings)).toEqual(expected);
  expect(cleanTranscriptStorage(key, expected)).toEqual(expected);
  expect(cleanTranscriptStorage("plethora:youtube-transcript:abcd", "notes")).toBe("notes");
});
