import type { Calendar } from "./calendar";
import { compareId, compareKey, decide, type Key, type State } from "./model";

export interface DocumentScheduleTarget {
  type: "document";
  id: string;
  generation: string;
  state: State;
  intentHead: Key | null;
}

export interface NonDocumentTarget {
  type: "card" | "extract" | "video_extract";
  id: string;
  parentDocumentId?: string;
}

export type BulkTarget = DocumentScheduleTarget | NonDocumentTarget;

export interface SpreadPlanRow {
  id: string;
  generation: string;
  expectedHead: Key | null;
  targetDay: string;
  targetAt: number;
}

export function planSingleDateShift(
  state: State,
  calendar: Calendar,
  deltaDays: number
): string {
  return calendar.shift(deltaDays, state.intent.gate).day;
}

export function planSpreadDocuments(
  targets: readonly DocumentScheduleTarget[],
  days: number,
  calendar: Calendar
): SpreadPlanRow[] {
  if (!Number.isInteger(days) || days < 1) {
    throw new Error("Spread days must be a positive integer");
  }
  const ordered = [...targets].sort((a, b) => compareId(a.id, b.id));
  const seen = new Set<string>();
  const rows: SpreadPlanRow[] = [];
  for (const target of ordered) {
    if (seen.has(target.id)) continue;
    seen.add(target.id);
    const offset = 1 + (rows.length % days);
    const gate = calendar.shift(offset);
    rows.push({
      id: target.id,
      generation: target.generation,
      expectedHead: target.intentHead,
      targetDay: gate.day,
      targetAt: gate.at,
    });
  }
  return rows;
}

export function applySpreadPlan(
  plan: readonly SpreadPlanRow[],
  currentById: ReadonlyMap<string, DocumentScheduleTarget>,
  calendar: Calendar,
  nextKey: (id: string) => Key
): Array<{ id: string; ok: boolean; state?: State; error?: string }> {
  return plan.map((row) => {
    const current = currentById.get(row.id);
    if (!current || current.generation !== row.generation) {
      return { id: row.id, ok: false, error: "Stale plan: generation changed" };
    }
    const headsMatch =
      (current.intentHead === null && row.expectedHead === null) ||
      (current.intentHead !== null &&
        row.expectedHead !== null &&
        compareKey(current.intentHead, row.expectedHead) === 0);
    if (!headsMatch) {
      return { id: row.id, ok: false, error: "Stale plan: concurrent decision" };
    }
    try {
      const state = decide(current.state, { Pick: row.targetDay }, calendar, nextKey(row.id));
      return { id: row.id, ok: true, state };
    } catch (err) {
      return {
        id: row.id,
        ok: false,
        error: err instanceof Error ? err.message : "Failed to apply spread",
      };
    }
  });
}

export function planBulkDocumentPostpone(
  targets: readonly BulkTarget[],
  shiftDays: number,
  calendar: Calendar,
  options: { postponeAllDocumentShiftConfirmed: boolean }
): {
  documentPlans: Array<{ id: string; day: string; generation: string }>;
  excludedDocumentCount: number;
  nonDocumentIds: string[];
} {
  const seenDocs = new Set<string>();
  const seenNonDocs = new Set<string>();
  const documentPlans: Array<{ id: string; day: string; generation: string }> = [];
  const nonDocumentIds: string[] = [];
  let excludedDocumentCount = 0;

  for (const target of targets) {
    if (target.type !== "document") {
      // Never implicitly shift parent document when an extract/card is targeted.
      if (!seenNonDocs.has(`${target.type}:${target.id}`)) {
        seenNonDocs.add(`${target.type}:${target.id}`);
        nonDocumentIds.push(target.id);
      }
      continue;
    }
    if (seenDocs.has(target.id)) continue;
    seenDocs.add(target.id);
    if (!options.postponeAllDocumentShiftConfirmed) {
      excludedDocumentCount += 1;
      continue;
    }
    documentPlans.push({
      id: target.id,
      generation: target.generation,
      day: planSingleDateShift(target.state, calendar, shiftDays),
    });
  }

  return { documentPlans, excludedDocumentCount, nonDocumentIds };
}

export function filterAutoPostponeDocumentTargets<T extends { type: string; id: string }>(
  candidates: readonly T[]
): { eligibleNonDocuments: T[]; skippedDocuments: T[] } {
  const eligibleNonDocuments: T[] = [];
  const skippedDocuments: T[] = [];
  for (const candidate of candidates) {
    if (candidate.type === "document") skippedDocuments.push(candidate);
    else eligibleNonDocuments.push(candidate);
  }
  return { eligibleNonDocuments, skippedDocuments };
}
