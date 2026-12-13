import { describe, expect, it } from "vitest";
import vectors from "../../../openspec/changes/replace-document-ratings-with-reading-continuation/migration-vectors.json";
import { Calendar, type Zone } from "./calendar";
import { stageLegacyDocuments } from "./migration";
import type { LegacySchedulePreview } from "./legacySource";
import { applyStagedDateRepairPlan, planStagedDateRepairs } from "./repairPlan";

const calendar = new Calendar(vectors.now, vectors.zone as unknown as Zone);
const source: LegacySchedulePreview = {
  manifest: "fixture",
  rows: stageLegacyDocuments(vectors.rows, calendar, "seed").map((seed) => ({
    seed,
    rawSnapshot: JSON.stringify(vectors.rows.find((row) => row.id === seed.id)),
  })),
  beforeEligibleIds: ["a-fresh", "b-unclear"],
  unexplainedReleaseIds: ["d-sqlite"],
};

describe("staged repair preview", () => {
  it("keeps source evidence, distinguishes explicit releases, and does not create invitations", () => {
    const prior = structuredClone(source);
    const plan = planStagedDateRepairs(
      source,
      [
        { documentId: "z-malformed", day: "2026-12-13" },
        { documentId: "b-unclear", day: calendar.today },
      ],
      calendar
    );
    const applied = applyStagedDateRepairPlan(source, plan, calendar);
    expect(applied.explicitReleaseIds).toEqual(["b-unclear"]);
    expect(applied.unexplainedReleaseIds).toEqual(["d-sqlite"]);
    const staged = applied.rows.find((row) => row.seed.id === "z-malformed")!;
    expect(staged.seed.state.intent).toMatchObject({
      resume: null,
      source: "Manual",
      gate: { day: "2026-12-13" },
    });
    expect(staged.seed.rawDate).toBe("2026-02-29");
    expect(staged.rawSnapshot).toContain("2026-02-29");
    expect(source).toEqual(prior);
  });

  it("rejects ambiguity, stale confirmation, and invalid day as a whole", () => {
    expect(() =>
      planStagedDateRepairs(source, [{ documentId: "g-unknown", day: calendar.today }], calendar)
    ).toThrow(/lifecycle/);
    expect(() =>
      planStagedDateRepairs(
        source,
        [
          { documentId: "b-unclear", day: calendar.today },
          { documentId: "z-malformed", day: "2027-02-29" },
        ],
        calendar
      )
    ).toThrow();
    const plan = planStagedDateRepairs(
      source,
      [{ documentId: "b-unclear", day: calendar.today }],
      calendar
    );
    expect(() =>
      applyStagedDateRepairPlan({ ...source, manifest: "changed" }, plan, calendar)
    ).toThrow(/source changed/);
    expect(() =>
      applyStagedDateRepairPlan(
        source,
        { ...plan, entries: [{ ...plan.entries[0], proposedAt: 0 }] },
        calendar
      )
    ).toThrow(/preview changed/);
  });
});
