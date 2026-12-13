import { describe, expect, it } from "vitest";
import { Calendar } from "./calendar";
import { decide, initial } from "./model";
import { applyDocumentLifecycle } from "./lifecycle";

const cal = new Calendar(1767225600000, {
  name: "UTC",
  version: "test",
  from: -86400000,
  until: 2000000000000,
  offsets: [[-86400000, 0]],
});

describe("document lifecycle routing", () => {
  it("never deletes or archives on Done/Dismiss, and clears only the named gate on restore", () => {
    const armed = decide(initial(), { Pick: "2026-01-10" }, cal, ["1", "d", "1"]);

    const done = applyDocumentLifecycle("schedule", armed, "done", cal, ["2", "d", "1"]);
    expect(done.deleted).toBe(false);
    expect(done.state.done).toBe(true);
    expect(done.state.archived).toBe(false);
    expect(done.state.intent.gate?.day).toBe("2026-01-10");

    const dismissed = applyDocumentLifecycle("mobile", done.state, "dismiss", cal, ["3", "d", "1"]);
    expect(dismissed.deleted).toBe(false);
    expect(dismissed.blockingReasons).toEqual(["done", "dismissed"]);

    // Restoring Done leaves Dismissed intact.
    const restoreDone = applyDocumentLifecycle("library", dismissed.state, "restore_done", cal, ["4", "d", "1"]);
    expect(restoreDone.blockingReasons).toEqual(["dismissed"]);

    // Legacy suspended-as-dismissed maps Unsuspend -> undismiss.
    const undismiss = applyDocumentLifecycle("audio", restoreDone.state, "unsuspend", cal, ["5", "d", "1"], {
      legacySuspendedAsDismissed: true,
    });
    expect(undismiss.blockingReasons).toEqual([]);
    expect(undismiss.state.intent.gate?.day).toBe("2026-01-10");
  });
});
