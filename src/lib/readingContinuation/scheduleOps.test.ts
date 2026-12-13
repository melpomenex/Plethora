import { describe, expect, it } from "vitest";
import { Calendar } from "./calendar";
import { initial, type Key } from "./model";
import {
  applySpreadPlan,
  filterAutoPostponeDocumentTargets,
  planBulkDocumentPostpone,
  planSingleDateShift,
  planSpreadDocuments,
  type DocumentScheduleTarget,
} from "./scheduleOps";

const cal = new Calendar(1767225600000, {
  name: "UTC",
  version: "test",
  from: -86400000,
  until: 2000000000000,
  offsets: [[-86400000, 0]],
});

describe("scheduleOps", () => {
  it("computes single shifts, advance clamping, spread preview/apply equality and stale-plan rejection", () => {
    const base = initial();
    expect(planSingleDateShift(base, cal, 3)).toBe("2026-01-04");
    expect(planSingleDateShift(base, cal, -5)).toBe("2026-01-01");

    const targets: DocumentScheduleTarget[] = [
      { type: "document", id: "b", generation: "g1", state: base, intentHead: null },
      { type: "document", id: "a", generation: "g1", state: base, intentHead: ["1", "d", "1"] },
    ];
    const plan = planSpreadDocuments(targets, 2, cal);
    expect(plan.map((r) => [r.id, r.targetDay])).toEqual([
      ["a", "2026-01-02"],
      ["b", "2026-01-03"],
    ]);

    const current = new Map(targets.map((t) => [t.id, t]));
    current.set("b", { ...targets[1], id: "b", intentHead: ["2", "d", "2"] }); // stale head
    const results = applySpreadPlan(plan, current, cal, (id) => ["9", "d", id === "a" ? "1" : "2"]);
    expect(results[0].ok).toBe(true);
    expect(results[0].state?.intent.gate?.day).toBe("2026-01-02");
    expect(results[1].ok).toBe(false);
    expect(results[1].error).toMatch(/Stale plan/);
  });

  it("deduplicates bulk targets, never shifts parents from extracts, and skips documents in smart/startup recovery", () => {
    const docTarget: DocumentScheduleTarget = {
      type: "document",
      id: "doc-1",
      generation: "g1",
      state: initial(),
      intentHead: null,
    };
    const unconfirmed = planBulkDocumentPostpone(
      [
        docTarget,
        docTarget,
        { type: "extract", id: "ext-1", parentDocumentId: "doc-1" },
      ],
      2,
      cal,
      { postponeAllDocumentShiftConfirmed: false }
    );
    expect(unconfirmed.documentPlans).toEqual([]);
    expect(unconfirmed.excludedDocumentCount).toBe(1);
    expect(unconfirmed.nonDocumentIds).toEqual(["ext-1"]);

    const confirmed = planBulkDocumentPostpone(
      [docTarget, { type: "extract", id: "ext-1", parentDocumentId: "doc-1" }],
      2,
      cal,
      { postponeAllDocumentShiftConfirmed: true }
    );
    expect(confirmed.documentPlans).toHaveLength(1);
    expect(confirmed.documentPlans[0].day).toBe("2026-01-03");

    const recovery = filterAutoPostponeDocumentTargets([
      { type: "document", id: "doc-1" },
      { type: "card", id: "card-1" },
      { type: "extract", id: "ext-1" },
    ]);
    expect(recovery.skippedDocuments.map((d) => d.id)).toEqual(["doc-1"]);
    expect(recovery.eligibleNonDocuments.map((d) => d.id)).toEqual(["card-1", "ext-1"]);
  });
});
