/**
 * Local, content-free usage counts for selection actions, used to keep the
 * user's most-chosen actions easiest to reach on the compact anchored bar
 * (hyperlink-selection-context-actions, design D8).
 *
 * Counts record invocation INTENT only — which action id was chosen, never
 * the selected text or any document content. They stay on this device
 * (localStorage; deliberately not part of cross-device sync) and never
 * leave the app.
 */

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { SelectionActionDescriptor, SelectionActionId } from "./selectionActionRegistry";

/**
 * Minimum total recorded invocations before the bar adapts its order —
 * below this the canonical order applies, so a new user's bar never
 * jump-reorders on the first few selections.
 */
export const BAR_ADAPTATION_MIN_INVOCATIONS = 8;

interface SelectionActionUsageState {
  counts: Partial<Record<SelectionActionId, number>>;
  /** Most recently invoked selection action id (content-free). */
  lastActionId: SelectionActionId | null;
  recordInvocation: (id: SelectionActionId) => void;
  /** Test/maintenance hook: clear all counts and last action. */
  resetUsage: () => void;
}

export const useSelectionActionUsageStore = create<SelectionActionUsageState>()(
  persist(
    (set) => ({
      counts: {},
      lastActionId: null,
      recordInvocation: (id) =>
        set((state) => ({
          counts: { ...state.counts, [id]: (state.counts[id] ?? 0) + 1 },
          lastActionId: id,
        })),
      resetUsage: () => set({ counts: {}, lastActionId: null }),
    }),
    {
      name: "plethora-selection-action-usage",
      version: 2,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState: unknown) => {
        const s = (persistedState ?? {}) as Partial<SelectionActionUsageState>;
        return {
          counts: s.counts ?? {},
          lastActionId: s.lastActionId ?? null,
        };
      },
    },
  ),
);

/** Record an invocation from anywhere (event handlers, non-React modules). */
export function recordSelectionActionInvocation(id: SelectionActionId): void {
  useSelectionActionUsageStore.getState().recordInvocation(id);
}

export type SelectionActionCounts = SelectionActionUsageState["counts"];

/** Total invocations recorded across all actions. */
export function totalInvocationCount(counts: SelectionActionCounts): number {
  return Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0);
}

export interface RankBarActionsOptions {
  /** Most recently invoked action id — placed first when immediate ranking is enabled. */
  lastActionId?: SelectionActionId | null;
  /** When true (mobile), adapt order immediately without waiting for the threshold. */
  immediate?: boolean;
}

/**
 * Order bar actions most-used-first (and, when `immediate` is true on mobile,
 * place the user's `lastActionId` first immediately). Until enough signal exists
 * (`BAR_ADAPTATION_MIN_INVOCATIONS` total invocations) the canonical registry
 * order is returned unchanged unless `immediate` is true; ties fall back to
 * canonical order (Array#sort is stable), so the order only changes when
 * relative usage actually changes — never jittering between equals.
 *
 * Ranking happens AFTER availability filtering: gating is never weakened by
 * popularity.
 */
export function rankBarActionsByUsage(
  actions: SelectionActionDescriptor[],
  counts: SelectionActionCounts,
  options?: RankBarActionsOptions,
): SelectionActionDescriptor[] {
  const immediate = Boolean(options?.immediate);
  const lastActionId = options?.lastActionId ?? null;
  if (!immediate && totalInvocationCount(counts) < BAR_ADAPTATION_MIN_INVOCATIONS) {
    return actions;
  }
  const hasCounts = totalInvocationCount(counts) > 0;
  if (!hasCounts && !lastActionId) {
    return actions;
  }
  return [...actions].sort((a, b) => {
    if (lastActionId) {
      if (a.id === lastActionId && b.id !== lastActionId) return -1;
      if (b.id === lastActionId && a.id !== lastActionId) return 1;
    }
    return (counts[b.id] ?? 0) - (counts[a.id] ?? 0);
  });
}
