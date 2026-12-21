import { expect, it, vi } from "vitest";
import { getVideoChapters, getVideoTranscript, setVideoChapters, setVideoTranscript } from "../video-extracts";

vi.mock("../../lib/tauri", () => ({ isTauri: () => false }));
vi.mock("../../lib/database", () => {
  const records = new Map<string, unknown>();
  return {
    getSyncState: async (key: string) => records.get(key),
    setSyncState: async (key: string, value: unknown) => records.set(key, value),
  };
});

it("stores browser video metadata by document without a server", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  try {
    await setVideoChapters("a", [{ title: "Start", start_time: 0, end_time: 1, order: 0 }]);
    await setVideoTranscript("a", "Local transcript", []);
    expect(await getVideoTranscript("a")).toMatchObject({ transcript: "Local transcript" });
    expect(await getVideoChapters("a")).toMatchObject([{ title: "Start", document_id: "a" }]);
    expect(await getVideoChapters("b")).toEqual([]);
    expect(await getVideoTranscript("b")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
