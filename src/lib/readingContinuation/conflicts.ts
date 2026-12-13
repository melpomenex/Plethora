import {
  compensate,
  compareKey,
  type Action,
  type Key,
  type Receipt,
  type State,
} from "./model";
import { type Field, type Write } from "./merge";

export type CompensationRejectionCode =
  | "wrong_generation"
  | "stale_head"
  | "concurrent_conflict"
  | "already_undone";

export class CompensationRejectedError extends Error {
  readonly code: CompensationRejectionCode;
  constructor(code: CompensationRejectionCode, message: string) {
    super(message);
    this.name = "CompensationRejectedError";
    this.code = code;
  }
}

export interface CompensationPlan {
  field: Field;
  observed: readonly Key[];
  after: State;
  compensation: true;
  preservedToken: Key | null;
}

export interface PresentationSnapshot {
  consumed: boolean;
  phase: "R" | "F" | "P";
  anchor: string | null;
  activeMs: number;
}

function touchedField(action: Action): Field {
  if (typeof action === "object") {
    if ("Flag" in action) return action.Flag[0];
    if ("Priority" in action) return "priority";
  }
  return "intent";
}

export function planCompensation(
  current: State,
  receipt: Receipt,
  generation: string,
  fieldHeads: readonly Write[],
  alreadyUndone = false
): CompensationPlan {
  if (alreadyUndone) {
    throw new CompensationRejectedError("already_undone", "Action has already been undone");
  }
  if (receipt.generation !== generation) {
    throw new CompensationRejectedError("wrong_generation", "Wrong generation");
  }
  if (fieldHeads.length > 1) {
    throw new CompensationRejectedError(
      "concurrent_conflict",
      "Cannot undo while concurrent edits exist"
    );
  }
  if (
    fieldHeads.length !== 1 ||
    compareKey(fieldHeads[0].key, receipt.key) !== 0
  ) {
    throw new CompensationRejectedError("stale_head", "Stale undo target");
  }
  const field = touchedField(receipt.action);
  const after = compensate(current, receipt, generation, [fieldHeads[0].key]);
  return {
    field,
    observed: [fieldHeads[0].key],
    after,
    compensation: true,
    preservedToken: after.intent.resume,
  };
}

export function applyGuardedCompensation(
  current: State,
  receipt: Receipt,
  generation: string,
  fieldHeads: readonly Write[],
  presentation: PresentationSnapshot,
  alreadyUndone = false
): { state: State; plan: CompensationPlan; presentation: PresentationSnapshot } {
  const plan = planCompensation(current, receipt, generation, fieldHeads, alreadyUndone);
  // Compensation never rewinds real display consumption, local phase, anchor or activity.
  return {
    state: plan.after,
    plan,
    presentation: { ...presentation },
  };
}

export interface ConflictOption {
  key: Key;
  actor: string;
  label: string;
  summary: string;
  state: State;
  compensation: boolean;
}

export interface ReadingConflictDescriptor {
  field: Field;
  observedHeads: Key[];
  options: ConflictOption[];
}

function summarizeOption(field: Field, state: State): { label: string; summary: string } {
  if (field === "intent") {
    const i = state.intent;
    if (i.skip !== null) {
      return {
        label: `Skip (${i.gate?.day ?? "keep date"})`,
        summary: `Skipped with gate ${i.gate?.day ?? "none"}`,
      };
    }
    if (i.gate) {
      const prefix = i.source === "Manual" ? "Pick" : "Continue";
      return {
        label: `${prefix}: ${i.gate.day}`,
        summary: `${prefix} ${i.gate.day} (${i.gate.zone})`,
      };
    }
    return { label: "Clear date", summary: "No scheduled date" };
  }
  if (field === "priority") {
    return { label: `Priority ${state.priority}`, summary: `Priority ${state.priority}` };
  }
  const active = state[field];
  return {
    label: `${field}: ${active ? "On" : "Off"}`,
    summary: `${field} set to ${active ? "true" : "false"}`,
  };
}

export function describeReadingConflicts(
  heads: ReadonlyMap<Field, readonly Write[]>,
  conflicts: ReadonlySet<Field>
): ReadingConflictDescriptor[] {
  const descriptors: ReadingConflictDescriptor[] = [];
  for (const field of conflicts) {
    const group = heads.get(field) ?? [];
    if (group.length < 2) continue;
    const observedHeads = group.map((w) => w.key);
    const options: ConflictOption[] = group.map((w) => {
      const { label, summary } = summarizeOption(field, w.after);
      return {
        key: w.key,
        actor: w.key[1],
        label,
        summary,
        state: w.after,
        compensation: w.compensation,
      };
    });
    descriptors.push({ field, observedHeads, options });
  }
  return descriptors;
}
