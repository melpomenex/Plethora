import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { importLocalCaptions, parseLocalCaptions, resolveTranscript } from "../sourceChain";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("../../tauri", () => ({ invokeCommand: invoke }));
const sample = "1\r\n00:00:02,200 --> 00:00:03,300\r\nHello\r\nworld";
const file = { name: "captions.srt", size: 50, text: async () => sample } as File;

describe("authorized local transcript provider", () => {
  beforeEach(() => {
    invoke.mockReset();
    vi.stubGlobal("fetch", vi.fn(() => { throw Error("unexpected network"); }));
  });
  afterEach(() => {
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("reads saved transcripts without overwriting legacy provenance or word timings", async () => {
    const cues = [{ start: 0, duration: 1, text: "hi", words: [{ word: "hi", start_ms: 0, end_ms: 500 }] }];
    invoke.mockResolvedValueOnce(cues);
    expect(await resolveTranscript("dQw4w9WgXcQ", "en")).toMatchObject({ segments: cues, authorization: "unknown" });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("get_youtube_transcript_by_id", expect.objectContaining({ language: "en" }));
  });
  it("falls back to on-device InnerTube when cache is empty", async () => {
    const cues = [{ start: 1, duration: 2, text: "hello" }];
    invoke
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce({ status: "ok", segments: cues, language: "en" });
    expect(await resolveTranscript("dQw4w9WgXcQ", "en", { documentId: "doc" })).toMatchObject({
      segments: cues,
      language: "en",
      source: "on-device",
      authorization: "public-captions",
    });
    expect(invoke).toHaveBeenNthCalledWith(2, "fetch_youtube_transcript_on_device", {
      videoId: "dQw4w9WgXcQ",
      language: "en",
      documentId: "doc",
      forceRefresh: undefined,
    });
  });
  it("skips cache lookup and calls InnerTube on forceRefresh", async () => {
    const cues = [{ start: 1, duration: 2, text: "fresh" }];
    invoke.mockResolvedValueOnce({ status: "ok", segments: cues, language: "en" });
    expect(await resolveTranscript("dQw4w9WgXcQ", "en", { forceRefresh: true })).toMatchObject({
      segments: cues,
      source: "on-device",
    });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("fetch_youtube_transcript_on_device", expect.objectContaining({
      videoId: "dQw4w9WgXcQ",
      forceRefresh: true,
    }));
  });
  it("surfaces InnerTube errors clearly", async () => {
    invoke
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce({ status: "err", kind: "NoCaptions", detail: "No caption tracks" });
    await expect(resolveTranscript("dQw4w9WgXcQ")).rejects.toThrow("NoCaptions: No caption tracks");
  });
  it("preserves SRT text, language, provenance and timing", async () => {
    const result = await importLocalCaptions("dQw4w9WgXcQ", "doc", file, "fr", true);
    expect(result.authorization).toBe("user-confirmed");
    expect(result.segments[0].duration).toBeCloseTo(1.1);
    expect(invoke).toHaveBeenCalledWith("save_youtube_transcript_segments", expect.objectContaining({
      authorized: true, language: "fr", segments: [expect.objectContaining({ start: 2.2, text: "Hello\nworld" })],
    }));
  });
  it("does not write when user consent is absent", async () => {
    await expect(importLocalCaptions("dQw4w9WgXcQ", "doc", file, "", false)).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
  it("parses VTT cues and plain text", () => {
    expect(parseLocalCaptions("cc.vtt", "WEBVTT\n\n00:01.000 --> 00:02.000 align:start\n<b>Hello</b>")).toEqual([{ start: 1, duration: 1, text: "Hello" }]);
    expect(parseLocalCaptions("cc.txt", "a\nb")[0].text).toBe("a\nb");
  });
  it("skips empty timed cues without changing the surrounding caption timing", () => {
    const vtt = [
      "WEBVTT",
      "00:01.000 --> 00:02.000\nFirst caption",
      "00:02.000 --> 00:03.000",
      "00:03.000 --> 00:04.000\n<i></i>",
      "00:04.000 --> 00:05.000\nLast caption",
    ].join("\n\n");
    expect(parseLocalCaptions("cc.vtt", vtt)).toEqual([
      { start: 1, duration: 1, text: "First caption" },
      { start: 4, duration: 1, text: "Last caption" },
    ]);
    expect(() => parseLocalCaptions("cc.vtt", "WEBVTT\n\n00:02.000 --> 00:03.000")).toThrow("No caption cues found");
  });
  it.each(["", "bad", "00:04.000 --> 00:02.000\nHello", "00:99.000 --> 01:02.000\nHello", sample + "\n\nbad"])("rejects invalid captions %s", async text => {
    await expect(importLocalCaptions("dQw4w9WgXcQ", "doc", { ...file, text: async () => text } as File, "", true)).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
});
