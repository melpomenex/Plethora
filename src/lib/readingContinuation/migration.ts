// Pure write-disabled preview, paired with the native migration reducer.
import { Calendar, legacyInstant, type Gate } from "./calendar";
import { compareId, initial, legacyPriority, type Key, type State } from "./model";

export interface LegacyDocument {
  id: string;
  date: string | null;
  previouslyScheduled: boolean;
  explicitPriority: boolean;
  prioritySlider: number | null;
  priorityRating: number | null;
  done: boolean;
  archived: boolean;
  dismissed: boolean;
  suspended: boolean;
  removed: boolean;
  allowed: boolean;
  lifecycleKnown: boolean;
}

export type Repair =
  | "unknownLifecycle"
  | "missingDateAfterScheduling"
  | "malformedDate"
  | "zoneDataRequired";

export interface Seed {
  id: string;
  rawDate: string | null;
  state: State;
  ticket: Key;
  allowed: boolean;
  repair: Repair | null;
  eligible: boolean;
}

function migrationGate(value: string, calendar: Calendar): { gate: Gate } | { repair: Repair } {
  if (value.length === 10) {
    try {
      return { gate: calendar.civilGate(value) };
    } catch (error) {
      return {
        repair:
          error instanceof Error && error.message === "Incomplete zone table"
            ? "zoneDataRequired"
            : "malformedDate",
      };
    }
  }
  let at: number;
  try {
    at = legacyInstant(value);
  } catch {
    return { repair: "malformedDate" };
  }
  try {
    return { gate: { day: calendar.local(at), zone: calendar.zone.name, at } };
  } catch {
    return { repair: "zoneDataRequired" };
  }
}

export function stageLegacyDocuments(
  rows: readonly LegacyDocument[],
  calendar: Calendar,
  seedActor: string
): Seed[] {
  if (!seedActor) throw new Error("Missing migration identity");
  const ordered = [...rows].sort((a, b) => compareId(a.id, b.id));
  return ordered.map((row, i) => {
    if (!row.id || row.id === ordered[i - 1]?.id)
      throw new Error("Invalid or duplicate document identity");
    const state: State = {
      ...initial(),
      priority: legacyPriority(
        row.explicitPriority,
        row.prioritySlider ?? undefined,
        row.priorityRating ?? undefined
      ),
      done: row.done,
      archived: row.archived,
      dismissed: row.dismissed,
      suspended: row.suspended,
      removed: row.removed,
    };
    let repair: Repair | null = null;
    if (row.date !== null) {
      const result = migrationGate(row.date, calendar);
      if ("repair" in result) repair = result.repair;
      else state.intent = { ...state.intent, gate: result.gate, source: "Legacy" };
    } else if (row.previouslyScheduled) {
      repair = "missingDateAfterScheduling";
    }
    if (!row.lifecycleKnown) repair = "unknownLifecycle";
    const eligible =
      !repair &&
      row.allowed &&
      !(state.done || state.archived || state.dismissed || state.suspended || state.removed) &&
      (state.intent.gate?.at ?? -Infinity) <= calendar.now;
    return {
      id: row.id,
      rawDate: row.date,
      state,
      ticket: ["0", seedActor, String(i + 1)],
      allowed: row.allowed,
      repair,
      eligible,
    };
  });
}
