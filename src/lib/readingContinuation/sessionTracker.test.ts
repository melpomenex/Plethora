import { describe, expect, it } from "vitest";
import { ReadingSessionTracker } from "./sessionTracker";

describe("ReadingSessionTracker", () => {
  it("deduplicates wrapper and queue tracking, clips idle time, excludes fast scroll, and emits zero grades", () => {
    const tracker = new ReadingSessionTracker();
    const cells = ReadingSessionTracker.pdfViewportCells(1, 0, 0, 0.5, 0.2);

    // Wrapper and queue share the same (owner, session, sequence) -> deduped cleanly.
    const base = {
      owner: "u1",
      session: "sess-1",
      document: "doc-1",
      generation: "g1",
      revision: "rev1",
      epoch: 1,
      segment: 1,
      active: true,
      idleTimeoutMs: 60_000,
    };

    tracker.recordVisualSample("wrapper", {
      ...base,
      sequence: 1,
      monotonic: 0,
      utc: 1000,
      lastInput: 0,
      settled: true,
      visible: cells,
    });
    tracker.recordVisualSample("wrapper", {
      ...base,
      sequence: 2,
      monotonic: 3000,
      utc: 4000,
      lastInput: 0,
      settled: true,
      visible: cells,
    });

    // Queue listener emits duplicate sequence 2 -> deduplicated.
    tracker.recordVisualSample("queue", {
      ...base,
      sequence: 1,
      monotonic: 0,
      utc: 1000,
      lastInput: 0,
      settled: true,
      visible: cells,
    });
    tracker.recordVisualSample("queue", {
      ...base,
      sequence: 2,
      monotonic: 3000,
      utc: 4000,
      lastInput: 0,
      settled: true,
      visible: cells,
    });

    // Fast scroll (unsettled) credits time <= 5s if within idle, but adds zero coverage.
    tracker.recordVisualSample("wrapper", {
      ...base,
      sequence: 3,
      monotonic: 6000,
      utc: 7000,
      lastInput: 5000,
      settled: false,
      visible: cells,
    });

    // Idle timeout expired (65s > 60s) -> clipped / discarded.
    const expired = tracker.recordVisualSample("wrapper", {
      ...base,
      sequence: 4,
      monotonic: 70_000,
      utc: 71_000,
      lastInput: 5000,
      settled: true,
      visible: cells,
    });
    expect(expired).toBeNull();

    // Optional manual "Still reading" restart resumes sampling cleanly.
    const restarted = tracker.restartStationaryProof("wrapper", 75_000, 75_000, 76_000);
    expect(restarted?.segment).toBe(2);

    const report = tracker.report(false);
    expect(report.activeMs).toBe(6000);
    expect(report.visualMs).toBe(6000);
    expect(report.coverageDelta).toBe(1000); // 50 * 20 cells
    expect(report.unknownDenominator).toBe(true);
    expect(report.syntheticGradesEmitted).toBe(0);
    expect(report.automaticDoneEmitted).toBe(0);
  });
});
