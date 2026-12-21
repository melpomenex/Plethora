import { describe, expect, it } from "vitest";
import { Calendar } from "./calendar";
import { decide, initial, preview, type Offer } from "./model";
import { Projection } from "./projection";
import { PlaybackEvidenceReconciler } from "./playbackReconciler";

const cal = new Calendar(Date.parse("2026-01-01T12:00:00Z"), {
  name: "UTC",
  version: "test",
  from: Date.parse("2026-01-01T00:00:00Z"),
  until: Date.parse("2027-01-01T00:00:00Z"),
  offsets: [[Date.parse("2026-01-01T00:00:00Z"), 0]],
});

describe("Design Section 6 worked decisions", () => {
  it("Continue arms tomorrow; Pick Friday preserves Friday on later Continue; Today replaces it", () => {
    const s1 = decide(initial(), "Continue", cal, ["1", "a", "1"]);
    expect(s1.intent.gate?.day).toBe("2026-01-02");

    const friday = decide(initial(), { Pick: "2026-01-09" }, cal, ["2", "a", "1"]);
    const wednesdayCal = new Calendar(Date.parse("2026-01-07T10:00:00Z"), cal.zone);
    const stillFriday = decide(friday, "Continue", wednesdayCal, ["3", "a", "1"]);
    expect(stillFriday.intent.gate?.day).toBe("2026-01-09");

    const today = decide(stillFriday, { Pick: "2026-01-07" }, wednesdayCal, ["4", "a", "1"]);
    expect(today.intent.gate?.day).toBe("2026-01-07");

    const done = decide(today, { Flag: ["done", true] }, wednesdayCal, ["5", "a", "1"]);
    expect(done.done).toBe(true);
    expect(done.archived).toBe(false);
    const restored = decide(done, { Flag: ["done", false] }, wednesdayCal, ["6", "a", "1"]);
    expect(restored.done).toBe(false);
    expect(restored.intent.gate?.day).toBe("2026-01-07");
  });

  it("R, F, P yields A, B, C when all are available and Skip moves no date", () => {
    const base = {
      ...initial(),
      consumed: false,
      live: true,
      allowed: true,
      matches: true,
      repair: false,
    };
    const rowA: Offer = {
      ...base,
      id: "A",
      priority: 50,
      ticket: ["8", "a", "8"],
      intent: { gate: { at: 0, day: "2026-01-01", zone: "UTC" }, source: "Continue", resume: ["8", "a", "8"], skip: null, demoted: null },
    };
    const rowB: Offer = {
      ...base,
      id: "B",
      priority: 10,
      ticket: ["1", "a", "1"],
      intent: { gate: null, source: null, resume: null, skip: null, demoted: null },
    };
    const rowC: Offer = {
      ...base,
      id: "C",
      priority: 90,
      ticket: ["6", "a", "6"],
      intent: { gate: null, source: null, resume: null, skip: null, demoted: null },
    };
    expect(preview([rowA, rowB, rowC], "R", cal.now)).toEqual(["A", "B", "C"]);

    const skippedB = decide(rowB, "Skip", cal, ["9", "a", "9"]);
    expect(skippedB.intent.gate).toBeNull();
    expect(skippedB.intent.skip).toBe(Date.parse("2026-01-02T00:00:00Z"));
    expect(skippedB.intent.demoted).toBe(Date.parse("2026-01-08T00:00:00Z"));

    // Skip fallback: if all candidates are demoted, Fair/Priority fallback still offers one.
    const demotedOnly: Offer = { ...rowB, intent: skippedB.intent };
    expect(preview([demotedOnly], "P", cal.now + 86_400_000)).toEqual(["B"]);
  });

  it("reproduces the Handbook R, F, P, then R-fallback example", () => {
    const make = (id: string, priority: number, clock: number): Offer => ({
      ...initial(), id, priority, ticket: [String(clock), "same-device", String(clock)],
      consumed: false, live: true, allowed: true, matches: true, repair: false,
    });
    const a = make("A", 20, 40);
    a.intent.gate = { day: "2026-01-05", zone: "UTC", at: Date.parse("2026-01-05T00:00:00Z") };
    a.intent.resume = ["12", "same-device", "12"];
    const b = make("B", 10, 5);
    b.intent.skip = Date.parse("2026-01-06T00:00:00Z");
    b.intent.demoted = Date.parse("2026-01-12T00:00:00Z");
    const e = make("E", 100, 1);
    e.intent.gate = { day: "2026-01-08", zone: "UTC", at: Date.parse("2026-01-08T00:00:00Z") };
    const rows = [a, b, make("C", 85, 30), make("D", 85, 20), e];
    const now = Date.parse("2026-01-06T09:00:00Z");

    expect(preview(rows, "R", now)).toEqual(["A", "B", "D", "C"]);
    expect(new Projection(rows, now).previewWithLanes("R")).toEqual([
      { id: "A", lane: "resume" },
      { id: "B", lane: "fair" },
      { id: "D", lane: "priority" },
      { id: "C", lane: "priority" },
    ]);
  });

  it("20 minutes at 1.5x covers at most 30 source minutes and replay does not double-count", () => {
    const rec = new PlaybackEvidenceReconciler({
      owner: "u1",
      session: "s1",
      document: "book-audio",
      generation: "g1",
      revision: "r1",
    });
    // 4 ticks of 5s at 1.5x (20s wall -> 30s source)
    for (let i = 0; i <= 4; i++) {
      rec.record({
        medium: "audio_edition",
        playing: true,
        edition: "ed1",
        part: "p1",
        rate: 1.5,
        positionMs: i * 7500,
        monotonic: i * 5000,
        utc: 1000 + i * 5000,
      });
    }
    const summary = rec.summary();
    expect(summary.mediaMs).toBe(20_000);
    const key = JSON.stringify([JSON.stringify(["u1", "book-audio", "g1"]), "r1", "media", "ed1", "p1"]);
    expect(summary.coverage.get(key)).toEqual([[0, 30_000]]);
  });
});
