import type { Calendar } from "./calendar";
import type { LegacySchedulePreview } from "./legacySource";
import type { Seed } from "./migration";
import { compareId } from "./model";

export interface DateRepair {
  documentId: string;
  day: string;
}
export interface StagedDateRepairPlan {
  sourceManifest: string;
  entries: Array<{
    documentId: string;
    oldRawDate: string | null;
    proposedAt: number;
    zone: string;
    day: string;
    eligible: boolean;
  }>;
}

function applyDate(seed: Seed, day: string, calendar: Calendar): Seed {
  if (!seed.repair) throw new Error("This document does not need date repair");
  if (seed.repair === "unknownLifecycle")
    throw new Error("Verify the document's lifecycle before changing its date");
  const gate = calendar.pick(day);
  const { state } = seed;
  const eligible =
    seed.allowed &&
    !state.archived &&
    !state.dismissed &&
    !state.suspended &&
    !state.removed &&
    !state.done &&
    gate.at <= calendar.now;
  return {
    ...seed,
    repair: null,
    eligible,
    state: { ...state, intent: { ...state.intent, gate, source: "Manual" } },
  };
}

/** A repair plan changes only staged due-date decisions. It cannot activate a
 * schedule, create a resume token, or alter any original SQLite/IDB row. */
export function planStagedDateRepairs(
  source: LegacySchedulePreview,
  requests: readonly DateRepair[],
  calendar: Calendar
): StagedDateRepairPlan {
  const rows = new Map(source.rows.map(({ seed }) => [seed.id, seed]));
  const unique = new Set<string>();
  const entries = [...requests]
    .sort((a, b) => compareId(a.documentId, b.documentId))
    .map(({ documentId, day }) => {
      if (unique.has(documentId)) throw new Error("Duplicate repair request");
      unique.add(documentId);
      const seed = rows.get(documentId);
      if (!seed) throw new Error("Document is no longer present in the migration preview");
      const changed = applyDate(seed, day, calendar);
      const gate = changed.state.intent.gate!;
      return {
        documentId,
        oldRawDate: seed.rawDate,
        proposedAt: gate.at,
        zone: gate.zone,
        day: gate.day,
        eligible: changed.eligible,
      };
    });
  return { sourceManifest: source.manifest, entries };
}

/** Reject stale confirmations, including a change in clock/zone resolution.
 * Keep explicit releases separate from unexplained migration differences. */
export function applyStagedDateRepairPlan(
  source: LegacySchedulePreview,
  plan: StagedDateRepairPlan,
  calendar: Calendar
): {
  rows: LegacySchedulePreview["rows"];
  explicitReleaseIds: string[];
  unexplainedReleaseIds: string[];
} {
  if (plan.sourceManifest !== source.manifest)
    throw new Error("Migration source changed; preview again");
  const current = planStagedDateRepairs(source, plan.entries, calendar);
  if (JSON.stringify(current) !== JSON.stringify(plan))
    throw new Error("Migration repair preview changed; confirm again");
  const dates = new Map(plan.entries.map((entry) => [entry.documentId, entry.day]));
  return {
    rows: source.rows.map((row) => {
      const day = dates.get(row.seed.id);
      return day === undefined ? row : { ...row, seed: applyDate(row.seed, day, calendar) };
    }),
    explicitReleaseIds: plan.entries
      .filter((entry) => entry.eligible)
      .map((entry) => entry.documentId),
    unexplainedReleaseIds: [...source.unexplainedReleaseIds],
  };
}
