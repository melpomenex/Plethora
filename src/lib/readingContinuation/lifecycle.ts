import type { Calendar } from "./calendar";
import { decide, type Flag, type Key, type State } from "./model";

export type LifecycleSurface = "schedule" | "library" | "mobile" | "audio" | "video";

export type LifecycleAction =
  | "done"
  | "restore_done"
  | "archive"
  | "unarchive"
  | "dismiss"
  | "undismiss"
  | "suspend"
  | "unsuspend"
  | "remove_from_queue"
  | "add_to_queue";

export interface LifecycleOutcome {
  surface: LifecycleSurface;
  state: State;
  deleted: false;
  blockingReasons: Flag[];
}

const FLAG_MAP: Record<LifecycleAction, [Flag, boolean]> = {
  done: ["done", true],
  restore_done: ["done", false],
  archive: ["archived", true],
  unarchive: ["archived", false],
  dismiss: ["dismissed", true],
  undismiss: ["dismissed", false],
  suspend: ["suspended", true],
  unsuspend: ["suspended", false],
  remove_from_queue: ["removed", true],
  add_to_queue: ["removed", false],
};

export function blockingReasons(state: State): Flag[] {
  const reasons: Flag[] = [];
  if (state.done) reasons.push("done");
  if (state.archived) reasons.push("archived");
  if (state.dismissed) reasons.push("dismissed");
  if (state.suspended) reasons.push("suspended");
  if (state.removed) reasons.push("removed");
  return reasons;
}

export function applyDocumentLifecycle(
  surface: LifecycleSurface,
  state: State,
  action: LifecycleAction,
  calendar: Calendar,
  key: Key,
  options?: { legacySuspendedAsDismissed?: boolean }
): LifecycleOutcome {
  // Legacy suspended-as-dismissed maps Unsuspend -> undismiss when requested.
  const effectiveAction: LifecycleAction =
    action === "unsuspend" && options?.legacySuspendedAsDismissed && state.dismissed && !state.suspended
      ? "undismiss"
      : action;

  const [flag, value] = FLAG_MAP[effectiveAction];
  const next = decide(state, { Flag: [flag, value] }, calendar, key);
  return {
    surface,
    state: next,
    deleted: false,
    blockingReasons: blockingReasons(next),
  };
}
