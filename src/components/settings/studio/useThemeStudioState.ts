import { useCallback, useMemo, useReducer } from "react";
import type { DynamicModifierKind, Theme } from "../../../types/theme";
import { correctThemeContrast, normalizeThemeSchema, verifyThemeContrast } from "../../../themes/themeSchema";

export type StudioSection =
  | "colors"
  | "materials"
  | "typography"
  | "geometry"
  | "background"
  | "reader"
  | "dynamic";

export type StudioPreviewSurface =
  | "dashboard"
  | "library"
  | "epub"
  | "pdf"
  | "flashcard"
  | "scroll"
  | "study"
  | "study-plans"
  | "knowledge-graph"
  | "smart-feeds"
  | "media-player";

export interface ThemeStudioState {
  initialTheme: Theme;
  draft: Theme;
  past: Theme[];
  future: Theme[];
}

type Action =
  | { type: "UPDATE"; next: Theme }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "RESET_ALL" }
  | { type: "FIX_CONTRAST" };

const MAX_HISTORY = 50;

export function themeStudioReducer(state: ThemeStudioState, action: Action): ThemeStudioState {
  switch (action.type) {
    case "UPDATE": {
      const past = [...state.past.slice(-(MAX_HISTORY - 1)), state.draft];
      return { ...state, draft: action.next, past, future: [] };
    }
    case "UNDO": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        ...state,
        draft: previous,
        past: state.past.slice(0, -1),
        future: [state.draft, ...state.future].slice(0, MAX_HISTORY),
      };
    }
    case "REDO": {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return {
        ...state,
        draft: next,
        past: [...state.past, state.draft].slice(-MAX_HISTORY),
        future: rest,
      };
    }
    case "RESET_ALL": {
      return {
        ...state,
        draft: state.initialTheme,
        past: [...state.past, state.draft].slice(-MAX_HISTORY),
        future: [],
      };
    }
    case "FIX_CONTRAST": {
      const fixed = correctThemeContrast(state.draft);
      if (fixed === state.draft) return state;
      return {
        ...state,
        draft: fixed,
        past: [...state.past, state.draft].slice(-MAX_HISTORY),
        future: [],
      };
    }
  }
}

export function useThemeStudioState(baseTheme: Theme) {
  const normalizedBase = useMemo(() => normalizeThemeSchema(baseTheme), [baseTheme]);
  const [state, dispatch] = useReducer(themeStudioReducer, normalizedBase, (initial) => ({
    initialTheme: initial,
    draft: {
      ...initial,
      id: `custom-${Date.now()}`,
      name: `${initial.name} Custom`,
      category: "custom" as const,
    },
    past: [],
    future: [],
  }));

  const updateDraft = useCallback(
    (updater: (prev: Theme) => Theme) => {
      dispatch({ type: "UPDATE", next: updater(state.draft) });
    },
    [state.draft]
  );

  const toggleDynamicModifier = useCallback(
    (kind: DynamicModifierKind, enabled: boolean) => {
      updateDraft((prev) => {
        const list = prev.dynamicModifiers ?? [];
        const exists = list.some((m) => m.kind === kind);
        const nextList = exists
          ? list.map((m) => (m.kind === kind ? { ...m, enabled } : m))
          : [...list, { kind, enabled }];
        return { ...prev, dynamicModifiers: nextList };
      });
    },
    [updateDraft]
  );

  const contrastAudit = useMemo(() => verifyThemeContrast(state.draft), [state.draft]);

  return {
    draft: state.draft,
    initialTheme: state.initialTheme,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    contrastAudit,
    updateDraft,
    toggleDynamicModifier,
    undo: () => dispatch({ type: "UNDO" }),
    redo: () => dispatch({ type: "REDO" }),
    resetAll: () => dispatch({ type: "RESET_ALL" }),
    fixContrast: () => dispatch({ type: "FIX_CONTRAST" }),
  };
}
