import { describe, it, expect } from "vitest";
import {
  QUICK_REVIEW_PRESETS,
  QuickReviewSessionController,
  splitActiveMinutesByLocalDay,
} from "../quickReviewSession";

describe("09 deliver-pwa-quick-review: presets, pause/resume, atomic grades, and reading separation", () => {
  it("1.2/2.5 F19: binds all 6 presets and pauses active time on hide", () => {
    expect(Object.keys(QUICK_REVIEW_PRESETS)).toEqual(["2m", "5m", "10m", "15m", "30m", "unlimited"]);

    const ctrl = new QuickReviewSessionController({
      profile: "guest-1",
      sessionId: "sess-1",
      preset: "2m",
      scope: "due_cards",
      run: 1,
      elapsedMs: 0,
      orderedIds: ["card-1", "card-2"],
      currentIndex: 0,
      phase: "question",
      operationId: "init",
      revision: 0,
    });

    ctrl.startOrResume(10_000);
    const elapsedOnPause = ctrl.pause(40_000);
    expect(elapsedOnPause).toBe(30_000);
    expect(ctrl.isTimeboxReached(500_000)).toBe(false); // paused!

    ctrl.startOrResume(500_000);
    expect(ctrl.isTimeboxReached(590_000)).toBe(true); // 30s + 90s = 120s
    expect(ctrl.currentItemId()).toBe("card-1");
  });

  it("2.2/2.4/2.10 F16 & F18: separates reading decisions from recall grades and rejects stale revision", () => {
    const ctrl = new QuickReviewSessionController({
      profile: "guest-1",
      sessionId: "sess-2",
      preset: "10m",
      scope: "mixed_cards_extracts",
      run: 1,
      elapsedMs: 0,
      orderedIds: ["card-1", "card-2"],
      currentIndex: 0,
      phase: "question",
      operationId: "init",
      revision: 0,
    });

    ctrl.recordReadingDecision("doc-1", "continue_later", "op-read-1");
    expect(ctrl.getGradeHistory().length).toBe(0);
    expect(ctrl.getReadingReceipts().length).toBe(1);

    const receipt1 = ctrl.recordCardGrade("card-1", 0, 3, "op-grade-1", 1_800_000_000_000);
    expect(receipt1.itemRevision).toBe(1);
    // Idempotent replay
    expect(ctrl.recordCardGrade("card-1", 0, 3, "op-grade-1", 1_800_000_000_000)).toEqual(receipt1);
    // Stale revision from second tab rejected
    expect(() =>
      ctrl.recordCardGrade("card-1", 0, 4, "op-grade-2-stale", 1_800_000_000_000)
    ).toThrow("pwa.review.stale_item_revision");
    expect(ctrl.getGradeHistory().length).toBe(1);
    expect(ctrl.currentItemId()).toBe("card-2");
  });

  it("2.7 F21: credits focus timer minutes across local midnight accurately", () => {
    const start = new Date(2026, 11, 17, 23, 50, 0).getTime();
    const end = new Date(2026, 11, 18, 0, 15, 0).getTime();
    const buckets = splitActiveMinutesByLocalDay(start, end);
    expect(buckets).toEqual([
      { localDate: "2026-12-17", minutes: 10 },
      { localDate: "2026-12-18", minutes: 15 },
    ]);
  });
});
