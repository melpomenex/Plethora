import { describe, expect, it } from "vitest";
import { PlaybackEvidenceReconciler } from "./playbackReconciler";

describe("PlaybackEvidenceReconciler", () => {
  it("credits rate-adjusted coverage, discards seek/stall gaps, and avoids double-counting replays", () => {
    const rec = new PlaybackEvidenceReconciler({
      owner: "u1",
      session: "s1",
      document: "doc-audio",
      generation: "g1",
      revision: "rev1",
    });

    // 2 seconds at 2x speed -> 4000 source ms, 2000 wall ms.
    rec.record({
      medium: "audio_edition",
      playing: true,
      edition: "ed1",
      part: "ch1",
      rate: 2,
      positionMs: 0,
      monotonic: 0,
      utc: 10_000,
    });
    rec.record({
      medium: "audio_edition",
      playing: true,
      edition: "ed1",
      part: "ch1",
      rate: 2,
      positionMs: 4000,
      monotonic: 2000,
      utc: 12_000,
    });

    // Seek forward to 60_000 must not credit the seek gap.
    rec.record({
      medium: "audio_edition",
      playing: true,
      edition: "ed1",
      part: "ch1",
      rate: 1,
      positionMs: 60_000,
      monotonic: 3000,
      utc: 13_000,
      seeked: true,
    });

    // Stall must close segment and not credit gap.
    rec.record({
      medium: "audio_edition",
      playing: true,
      edition: "ed1",
      part: "ch1",
      rate: 1,
      positionMs: 62_000,
      monotonic: 5000,
      utc: 15_000,
      stalled: true,
    });

    // Replay [0, 4000] at 1x for 4000 ms adds observed wall time without duplicating range coverage.
    rec.record({
      medium: "background_control",
      playing: true,
      edition: "ed1",
      part: "ch1",
      rate: 1,
      positionMs: 0,
      monotonic: 6000,
      utc: 16_000,
      seeked: true,
    });
    rec.record({
      medium: "background_control",
      playing: true,
      edition: "ed1",
      part: "ch1",
      rate: 1,
      positionMs: 4000,
      monotonic: 10_000,
      utc: 20_000,
    });

    // Ownership transfer and multipart switch.
    rec.transferOwnership();
    rec.record({
      medium: "multipart_book",
      playing: true,
      edition: "ed1",
      part: "ch2",
      rate: 1.5,
      positionMs: 0,
      monotonic: 11_000,
      utc: 21_000,
    });
    rec.record({
      medium: "multipart_book",
      playing: true,
      edition: "ed1",
      part: "ch2",
      rate: 1.5,
      positionMs: 3000,
      monotonic: 13_000,
      utc: 23_000,
    });

    const summary = rec.summary();
    expect(summary.scheduleMutated).toBe(false);
    expect(summary.mediaMs).toBe(8000);
    const ch1Key = JSON.stringify([JSON.stringify(["u1", "doc-audio", "g1"]), "rev1", "media", "ed1", "ch1"]);
    const ch2Key = JSON.stringify([JSON.stringify(["u1", "doc-audio", "g1"]), "rev1", "media", "ed1", "ch2"]);
    expect(summary.coverage.get(ch1Key)).toEqual([[0, 4000]]);
    expect(summary.coverage.get(ch2Key)).toEqual([[0, 3000]]);
  });
});
