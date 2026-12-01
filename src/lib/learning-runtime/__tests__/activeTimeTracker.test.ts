import { describe, expect, it, vi } from "vitest";
import { ActiveTimeTracker } from "../activeTimeTracker";
import type { RecordActivityIntervalInput } from "../../../api/learning-sessions";

describe("ActiveTimeTracker", () => {
  it("counts 10 minutes of 2x video as ~5 minutes active and ~10 minutes content covered", async () => {
    let mono = 1000;
    let wall = 1_700_000_000_000;
    const persisted: RecordActivityIntervalInput[] = [];
    const tracker = new ActiveTimeTracker(
      () => ({ monotonicMs: mono, wallMs: wall }),
      () => true,
      async (input) => {
        persisted.push(input);
        return true;
      },
    );

    tracker.start({
      modality: "video",
      surface: "video_player",
      entityKind: "media_item",
      entityId: "vid-1",
    });
    tracker.setPlaybackRate(2.0);

    // Advance 5 minutes (300s) in 15s ticks
    for (let i = 0; i < 20; i += 1) {
      mono += 15_000;
      wall += 15_000;
      tracker.tick();
    }

    const snap = await tracker.stop();
    expect(snap?.activeSeconds).toBe(300);
    expect(snap?.contentCoveredSeconds).toBe(600);
    expect(persisted).toHaveLength(1);
    expect(persisted[0].activeSeconds).toBe(300);
    expect(persisted[0].contentCoveredSeconds).toBe(600);
    expect(persisted[0].playbackRate).toBe(2.0);
  });

  it("continues counting background audiobook listening when window is unfocused", async () => {
    let mono = 0;
    let wall = 1_700_000_000_000;
    let visible = false;
    const persisted: RecordActivityIntervalInput[] = [];

    const tracker = new ActiveTimeTracker(
      () => ({ monotonicMs: mono, wallMs: wall }),
      () => visible,
      async (input) => {
        persisted.push(input);
        return true;
      },
    );

    tracker.start({
      modality: "audiobook",
      surface: "audiobook_player",
      allowBackground: true,
    });

    for (let i = 0; i < 10; i += 1) {
      mono += 30_000;
      wall += 30_000;
      tracker.tick();
    }

    const snap = await tracker.stop();
    expect(snap?.activeSeconds).toBe(0);
    expect(snap?.backgroundSeconds).toBe(300);
    expect(persisted[0].isBackground).toBe(true);
  });

  it("rejects system sleep / >60s monotonic gaps from active time", async () => {
    let mono = 0;
    let wall = 1_700_000_000_000;
    const tracker = new ActiveTimeTracker(
      () => ({ monotonicMs: mono, wallMs: wall }),
      () => true,
      async () => true,
    );

    tracker.start({ modality: "reading", surface: "reader" });
    mono += 20_000;
    wall += 20_000;
    tracker.interact();

    // Simulate 10-minute laptop sleep
    mono += 600_000;
    wall += 600_000;
    const snap = tracker.tick();
    expect(snap?.activeSeconds).toBe(20);
  });
});
