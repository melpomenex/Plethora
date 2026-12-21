/**
 * Keyboard shortcut customization system
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useState, useCallback, useEffect, useRef } from "react";
import { useUIStore } from "../../stores/uiStore";

/**
 * Keyboard key combination
 */
export interface KeyCombo {
  key: string;
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  meta?: boolean; // Command on Mac, Windows key on Windows
}

/**
 * Keyboard shortcut action
 */
export interface ShortcutAction {
  id: string;
  name: string;
  description: string;
  category: ShortcutCategory;
  defaultCombo: KeyCombo;
  currentCombo?: KeyCombo;
  editable?: boolean;
}

/**
 * Shortcut categories
 */
export enum ShortcutCategory {
  Navigation = "Navigation",
  Editing = "Editing",
  View = "View",
  Review = "Review",
  Documents = "Documents",
  ReadingActions = "Reading actions",
  Flashcards = "Flashcards",
  General = "General",
  VimReading = "Vim Reading",
}

/**
 * Default shortcuts
 */
export const DEFAULT_SHORTCUTS: ShortcutAction[] = [
  // Navigation
  {
    id: "nav.forward",
    name: "Go Forward",
    description: "Navigate to next page",
    category: ShortcutCategory.Navigation,
    defaultCombo: { key: "ArrowRight", alt: true },
  },
  {
    id: "nav.back",
    name: "Go Back",
    description: "Navigate to previous page",
    category: ShortcutCategory.Navigation,
    defaultCombo: { key: "ArrowLeft", alt: true },
  },
  {
    id: "nav.up",
    name: "Navigate Up",
    description: "Navigate up in hierarchy",
    category: ShortcutCategory.Navigation,
    defaultCombo: { key: "ArrowUp", alt: true },
  },
  {
    id: "nav.command-palette",
    name: "Open Command Palette",
    description: "Quickly access commands",
    category: ShortcutCategory.Navigation,
    defaultCombo: { key: "k", ctrl: true, meta: true },
  },

  // Editing
  {
    id: "edit.new-document",
    name: "New Document",
    description: "Create a new document",
    category: ShortcutCategory.Editing,
    defaultCombo: { key: "n", ctrl: true, meta: true },
  },
  {
    id: "edit.new-extract",
    name: "New Extract",
    description: "Create a new extract",
    category: ShortcutCategory.Editing,
    defaultCombo: { key: "e", ctrl: true, meta: true },
  },
  {
    id: "edit.extract-text",
    name: "Extract Text",
    description: "Create extract from selected text",
    category: ShortcutCategory.Editing,
    defaultCombo: { key: "e", ctrl: true },
  },
  {
    id: "edit.new-flashcard",
    name: "New Flashcard",
    description: "Create a new flashcard",
    category: ShortcutCategory.Editing,
    defaultCombo: { key: "f", ctrl: true, alt: true, meta: true },
  },
  {
    id: "edit.save",
    name: "Save",
    description: "Save current changes",
    category: ShortcutCategory.Editing,
    defaultCombo: { key: "s", ctrl: true, meta: true },
  },
  {
    id: "edit.undo",
    name: "Undo",
    description: "Undo last action",
    category: ShortcutCategory.Editing,
    defaultCombo: { key: "z", ctrl: true, meta: true },
  },
  {
    id: "edit.redo",
    name: "Redo",
    description: "Redo last action",
    category: ShortcutCategory.Editing,
    defaultCombo: { key: "z", ctrl: true, shift: true, meta: true },
  },

  // View
  {
    id: "view.zoom-in",
    name: "Zoom Interface In",
    description: "Increase the whole interface scale",
    category: ShortcutCategory.View,
    defaultCombo: { key: "=", ctrl: true, meta: true },
  },
  {
    id: "view.zoom-out",
    name: "Zoom Interface Out",
    description: "Decrease the whole interface scale",
    category: ShortcutCategory.View,
    defaultCombo: { key: "-", ctrl: true, meta: true },
  },
  {
    id: "view.zoom-reset",
    name: "Reset Interface Zoom",
    description: "Reset interface zoom to 100%",
    category: ShortcutCategory.View,
    defaultCombo: { key: "0", ctrl: true, meta: true },
  },
  {
    id: "view.fullscreen",
    name: "Toggle Fullscreen",
    description: "Toggle fullscreen mode",
    category: ShortcutCategory.View,
    defaultCombo: { key: "f11", ctrl: false, meta: false },
  },
  {
    id: "view.sidebar",
    name: "Toggle Sidebar",
    description: "Toggle sidebar visibility",
    category: ShortcutCategory.View,
    defaultCombo: { key: "b", ctrl: true, meta: true },
  },

  // Review
  {
    id: "review.start",
    name: "Start Review",
    description: "Begin review session",
    category: ShortcutCategory.Review,
    defaultCombo: { key: "r", ctrl: true, meta: true },
  },
  {
    id: "review.again",
    name: "Rate Again",
    description: "Rate card as Again",
    category: ShortcutCategory.Review,
    defaultCombo: { key: "1" },
  },
  {
    id: "review.hard",
    name: "Rate Hard",
    description: "Rate card as Hard",
    category: ShortcutCategory.Review,
    defaultCombo: { key: "2" },
  },
  {
    id: "review.good",
    name: "Rate Good",
    description: "Rate card as Good",
    category: ShortcutCategory.Review,
    defaultCombo: { key: "3" },
  },
  {
    id: "review.easy",
    name: "Rate Easy",
    description: "Rate card as Easy",
    category: ShortcutCategory.Review,
    defaultCombo: { key: "4" },
  },
  {
    id: "review.skip",
    name: "Skip Card",
    description: "Skip current card",
    category: ShortcutCategory.Review,
    defaultCombo: { key: "s" },
  },
  {
    id: "review.viewSource",
    name: "View Source",
    description: "Open the document passage the current card came from",
    category: ShortcutCategory.Review,
    defaultCombo: { key: "v" },
  },

  // Documents
  {
    id: "doc.import",
    name: "Import Document",
    description: "Import a document",
    category: ShortcutCategory.Documents,
    defaultCombo: { key: "o", ctrl: true, meta: true },
  },
  {
    id: "doc.search",
    name: "Search Documents",
    description: "Search through documents",
    category: ShortcutCategory.Documents,
    defaultCombo: { key: "f", ctrl: true, meta: true },
  },
  {
    id: "doc.go-to-page",
    name: "Go to Page",
    description: "Jump to a specific page in a PDF",
    category: ShortcutCategory.Documents,
    defaultCombo: { key: "g", ctrl: true, meta: true },
  },
  {
    id: "doc.next",
    name: "Next Document",
    description: "Go to next document",
    category: ShortcutCategory.Documents,
    defaultCombo: { key: "]", ctrl: true },
  },
  {
    id: "doc.prev",
    name: "Previous Document",
    description: "Go to previous document",
    category: ShortcutCategory.Documents,
    defaultCombo: { key: "[", ctrl: true },
  },
  {
    id: "doc.priority",
    name: "Set Priority",
    description: "Open the priority slider for the selected document(s)",
    category: ShortcutCategory.Documents,
    defaultCombo: { key: "p", alt: true },
  },

  {
    id: "readingStop.continue",
    name: "Continue later",
    description: "Save your place and come back later",
    category: ShortcutCategory.ReadingActions,
    defaultCombo: { key: "1", alt: true },
  },
  {
    id: "readingStop.skip",
    name: "Skip for now",
    description: "Move on without marking this item done",
    category: ShortcutCategory.ReadingActions,
    defaultCombo: { key: "2", alt: true },
  },
  {
    id: "readingStop.done",
    name: "Done reading",
    description: "Mark this item done or restore it",
    category: ShortcutCategory.ReadingActions,
    defaultCombo: { key: "3", alt: true },
  },
  {
    id: "readingStop.availableNow",
    name: "Available now",
    description: "Make this item available today",
    category: ShortcutCategory.ReadingActions,
    defaultCombo: { key: "4", alt: true },
  },
  {
    id: "readingStop.changeDate",
    name: "Change date",
    description: "Open or close the reading date picker",
    category: ShortcutCategory.ReadingActions,
    defaultCombo: { key: "5", alt: true },
  },

  // General
  {
    id: "gen.screenshot",
    name: "Capture Screenshot",
    description: "Capture a screenshot with selection",
    category: ShortcutCategory.General,
    defaultCombo: { key: "s", ctrl: true, shift: true, meta: true },
  },
  {
    id: "gen.settings",
    name: "Open Settings",
    description: "Open settings page",
    category: ShortcutCategory.General,
    defaultCombo: { key: ",", ctrl: true, meta: true },
  },
  {
    id: "gen.help",
    name: "Show Help",
    description: "Show keyboard shortcuts",
    category: ShortcutCategory.General,
    defaultCombo: { key: "?" },
  },
  {
    id: "gen.quit",
    name: "Quit",
    description: "Quit application",
    category: ShortcutCategory.General,
    defaultCombo: { key: "q", ctrl: true, meta: true },
  },

  // Vim Reading Mode
  {
    id: "vim.toggle",
    name: "Toggle Vim Mode",
    description: "Activate/deactivate vim reading mode (Escape when no modal is open)",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "Escape" },
    editable: false,
  },
  {
    id: "vim.h",
    name: "Move Left",
    description: "Move cursor to previous word",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "h" },
  },
  {
    id: "vim.l",
    name: "Move Right",
    description: "Move cursor to next word",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "l" },
  },
  {
    id: "vim.j",
    name: "Move Down",
    description: "Move cursor down one line",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "j" },
  },
  {
    id: "vim.k",
    name: "Move Up",
    description: "Move cursor up one line",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "k" },
  },
  {
    id: "vim.w",
    name: "Word Forward",
    description: "Move to next word",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "w" },
  },
  {
    id: "vim.b",
    name: "Word Back",
    description: "Move to previous word",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "b" },
  },
  {
    id: "vim.e",
    name: "End of Word",
    description: "Move to end of current word",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "e" },
  },
  {
    id: "vim.0",
    name: "Line Start",
    description: "Move to start of current line",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "0" },
  },
  {
    id: "vim.dollar",
    name: "Line End",
    description: "Move to end of current line",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "$" },
  },
  {
    id: "vim.gg",
    name: "Document Start",
    description: "Jump to first word of document",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "gg" },
  },
  {
    id: "vim.G",
    name: "Document End",
    description: "Jump to last word of document",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "G", shift: true },
  },
  {
    id: "vim.open-brace",
    name: "Previous Paragraph",
    description: "Jump to start of previous paragraph",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "{" },
  },
  {
    id: "vim.close-brace",
    name: "Next Paragraph",
    description: "Jump to start of next paragraph",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "}" },
  },
  {
    id: "vim.v",
    name: "Visual Mode",
    description: "Enter visual selection mode",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "v" },
  },
  {
    id: "vim.V",
    name: "Visual Line Mode",
    description: "Enter visual line selection mode",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "V", shift: true },
  },
  {
    id: "vim.extract",
    name: "Extract Selection",
    description: "Create instant extract from selected text",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "Enter" },
  },
  {
    id: "vim.extract-dialog",
    name: "Extract with Dialog",
    description: "Open extract dialog for selected text",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "E", shift: true },
  },
  {
    id: "vim.yank",
    name: "Yank (Copy)",
    description: "Copy selected text to clipboard",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "y" },
  },
  {
    id: "vim.highlight",
    name: "Highlight Selection",
    description: "Highlight selected text with default color",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "H", shift: true },
  },
  {
    id: "vim.flashcard",
    name: "Create Flashcard",
    description: "Create flashcard from selected text",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "F", shift: true },
  },
  {
    id: "vim.W",
    name: "WORD Forward",
    description: "Move to start of next WORD (whitespace-delimited)",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "W", shift: true },
  },
  {
    id: "vim.B",
    name: "WORD Back",
    description: "Move to start of previous WORD",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "B", shift: true },
  },
  {
    id: "vim.E",
    name: "End of WORD",
    description: "Move to end of current/next WORD",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "E", shift: true },
  },
  {
    id: "vim.aw",
    name: "Select Around Word",
    description: "Select the word (and trailing space)",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "aw" },
  },
  {
    id: "vim.iw",
    name: "Select Inner Word",
    description: "Select the inner word",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "iw" },
  },
  {
    id: "vim.as",
    name: "Select Around Sentence",
    description: "Select the sentence (and trailing space)",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "as" },
  },
  {
    id: "vim.is",
    name: "Select Inner Sentence",
    description: "Select the inner sentence",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "is" },
  },
  {
    id: "vim.ap",
    name: "Select Around Paragraph",
    description: "Select the paragraph (and trailing blank line)",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "ap" },
  },
  {
    id: "vim.ip",
    name: "Select Inner Paragraph",
    description: "Select the inner paragraph",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "ip" },
  },
  {
    id: "vim.d",
    name: "Operator: Extract",
    description: "Extract over the next motion/text object (e.g. daw, dd)",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "d" },
  },
  {
    id: "vim.c",
    name: "Operator: Change (Extract Dialog)",
    description: "Open the extract dialog over the next motion/text object",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "c" },
  },
  {
    id: "vim.gf",
    name: "Chain to Flashcard",
    description: "Open Flashcard Studio seeded from the last extract",
    category: ShortcutCategory.VimReading,
    defaultCombo: { key: "gf" },
  },
];

/**
 * Shortcut store
 */
interface ShortcutStore {
  shortcuts: ShortcutAction[];
  updateShortcut: (id: string, combo: KeyCombo) => void;
  resetShortcut: (id: string) => void;
  resetAll: () => void;
  exportShortcuts: () => string;
  importShortcuts: (json: string) => boolean;
}

export const useShortcutStore = create<ShortcutStore>()(
  persist(
    (set, get) => ({
      shortcuts: DEFAULT_SHORTCUTS,

      updateShortcut: (id, combo) => {
        set((state) => ({
          shortcuts: state.shortcuts.map((s) =>
            s.id === id && s.editable !== false ? { ...s, currentCombo: combo } : s
          ),
        }));
      },

      resetShortcut: (id) => {
        set((state) => ({
          shortcuts: state.shortcuts.map((s) =>
            s.id === id ? { ...s, currentCombo: undefined } : s
          ),
        }));
      },

      resetAll: () => {
        set({ shortcuts: DEFAULT_SHORTCUTS });
      },

      exportShortcuts: () => {
        const customShortcuts = get().shortcuts
          .filter((s) => s.currentCombo)
          .map((s) => ({ id: s.id, combo: s.currentCombo }));
        return JSON.stringify(customShortcuts, null, 2);
      },

      importShortcuts: (json) => {
        try {
          const imported = JSON.parse(json);
          if (!Array.isArray(imported)) return false;

          set((state) => ({
            shortcuts: state.shortcuts.map((s) => {
              const importedShortcut = imported.find((i: any) => i.id === s.id);
              return importedShortcut
                ? { ...s, currentCombo: importedShortcut.combo }
                : s;
            }),
          }));
          return true;
        } catch {
          return false;
        }
      },
    }),
    {
      name: "shortcut-storage",
      version: 1,
      merge: (persisted: unknown, current: ShortcutStore) => {
        const persistedState = persisted as Partial<ShortcutStore>;
        if (!persistedState?.shortcuts || !Array.isArray(persistedState.shortcuts)) {
          return current;
        }
        const mergedShortcuts = current.shortcuts.map((defaultShortcut) => {
          const persistedShortcut = persistedState.shortcuts!.find(
            (s: ShortcutAction) => s.id === defaultShortcut.id
          );
          if (persistedShortcut?.currentCombo) {
            return { ...defaultShortcut, currentCombo: persistedShortcut.currentCombo };
          }
          return defaultShortcut;
        });
        return { ...current, shortcuts: mergedShortcuts };
      },
    }
  )
);

/**
 * Shortcut ids owned by the desktop interface-zoom dispatcher. Settings and
 * the help overlay hide these on runtimes where native page zoom is
 * unavailable so they never advertise dead bindings.
 */
export const INTERFACE_ZOOM_SHORTCUT_IDS: ReadonlySet<string> = new Set([
  "view.zoom-in",
  "view.zoom-out",
  "view.zoom-reset",
]);

/**
 * Get current combo for a shortcut
 */
export function getShortcutCombo(id: string): KeyCombo | null {
  const shortcuts = useShortcutStore.getState().shortcuts;
  const shortcut = shortcuts.find((s) => s.id === id);
  return shortcut?.currentCombo || shortcut?.defaultCombo || null;
}

/**
 * Format key combo for display
 */
export function formatKeyCombo(combo: KeyCombo): string {
  const parts: string[] = [];

  const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
  const usesPrimaryModifier = !!combo.ctrl && !!combo.meta;

  if (usesPrimaryModifier) parts.push(isMac ? "⌘" : "Ctrl");
  else if (combo.ctrl) parts.push(isMac ? "⌃" : "Ctrl");
  if (combo.alt) parts.push(isMac ? "⌥" : "Alt");
  if (combo.shift) parts.push(isMac ? "⇧" : "Shift");
  if (!usesPrimaryModifier && combo.meta) parts.push(isMac ? "⌘" : "⊞");

  // Format key
  let key = combo.key;
  if (key === " ") key = "Space";
  // A US-layout browser zoom chord is physically `=`; display the familiar `+`.
  if (key === "=") key = "+";
  if (key.toLowerCase().startsWith("arrow")) key = key.charAt(5).toUpperCase() + key.slice(6);
  else key = key.charAt(0).toUpperCase() + key.slice(1);

  parts.push(key);

  return isMac ? parts.join("") : parts.join("+");
}

/**
 * Check if keyboard event matches key combo
 */
export function eventMatchesCombo(event: KeyboardEvent, combo: KeyCombo): boolean {
  const comboKey = combo.key.toLowerCase();
  // macOS remaps Option+<letter or digit> to a diacritic/symbol (e.g. Option+P -> "π"),
  // so event.key won't match a plain letter combo when alt is held. Fall back
  // to the physical, layout-independent event.code ("KeyP") in that case.
  const key =
    combo.alt && (
      (/^[a-z]$/.test(comboKey) && event.code === `Key${comboKey.toUpperCase()}`) ||
      (/^[0-9]$/.test(comboKey) && event.code === `Digit${comboKey}`)
    )
      ? comboKey
      : event.key.toLowerCase();
  const isMac = typeof navigator !== "undefined" && navigator.platform.toUpperCase().indexOf("MAC") >= 0;
  const usesPrimaryModifier = !!combo.ctrl && !!combo.meta;

  const ctrlMatches = usesPrimaryModifier
    ? true
    : !!event.ctrlKey === !!combo.ctrl;
  const metaMatches = usesPrimaryModifier
    ? true
    : !!event.metaKey === !!combo.meta;
  const primaryModifierMatches = usesPrimaryModifier
    ? (isMac ? event.metaKey : event.ctrlKey)
    : true;
  // Punctuation/symbol keys (e.g. "?", "$", "{", "}", "+") already encode Shift
  // in event.key, so when combo.shift is omitted, don't reject event.shiftKey.
  const isUnmodifiedSymbol = combo.shift === undefined && /^[^a-zA-Z0-9]$/.test(combo.key);
  const shiftMatches = isUnmodifiedSymbol ? true : !!event.shiftKey === !!combo.shift;

  return (
    key === comboKey &&
    ctrlMatches &&
    !!event.altKey === !!combo.alt &&
    shiftMatches &&
    metaMatches &&
    primaryModifierMatches
  );
}

export function matchingReadingShortcut(event: KeyboardEvent) {
  return useShortcutStore.getState().shortcuts.find((shortcut) =>
    shortcut.category === ShortcutCategory.ReadingActions &&
    eventMatchesCombo(event, shortcut.currentCombo ?? shortcut.defaultCombo)
  );
}

/**
 * Hook to use keyboard shortcuts
 */
export function useKeyboardShortcuts() {
  const shortcuts = useShortcutStore((state) => state.shortcuts);
  const handlersRef = useRef<Map<string, (e: KeyboardEvent) => void>>(new Map());

  // Register shortcut handler
  const registerShortcut = useCallback((id: string, handler: (e: KeyboardEvent) => void) => {
    handlersRef.current.set(id, handler);
  }, []);

  // Unregister shortcut handler
  const unregisterShortcut = useCallback((id: string) => {
    handlersRef.current.delete(id);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if command palette is open
      if (useUIStore.getState().commandPaletteOpen) {
        return;
      }

      // Ignore if typing in input
      const target = e.target as HTMLElement | null;
      const isInput =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isInput) return;

      for (const shortcut of shortcuts) {
        const combo = shortcut.currentCombo || shortcut.defaultCombo;
        if (eventMatchesCombo(e, combo)) {
          const handler = handlersRef.current.get(shortcut.id);
          if (handler) {
            e.preventDefault();
            handler(e);
            return;
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shortcuts]);

  return {
    shortcuts,
    registerShortcut,
    unregisterShortcut,
  };
}

/**
 * Hook for a specific shortcut
 */
export function useShortcut(id: string, handler: (e: KeyboardEvent) => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (useUIStore.getState().commandPaletteOpen) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const combo = getShortcutCombo(id);
      if (combo && eventMatchesCombo(e, combo)) {
        e.preventDefault();
        handler(e);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [id, handler, enabled]);
}

/**
 * Shortcut recording hook
 */
export function useShortcutRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [recordedCombo, setRecordedCombo] = useState<KeyCombo | null>(null);

  const startRecording = useCallback(() => {
    setIsRecording(true);
    setRecordedCombo(null);
  }, []);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
  }, []);

  useEffect(() => {
    if (!isRecording) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setIsRecording(false);
        return;
      }

      const modifierKeys = ["Control", "Alt", "Shift", "Meta", "OS"];
      if (modifierKeys.includes(e.key)) {
        return;
      }

      const combo: KeyCombo = {
        key: e.key,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        shift: e.shiftKey,
        meta: e.metaKey,
      };

      setRecordedCombo(combo);
      setIsRecording(false);
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [isRecording]);

  return {
    isRecording,
    recordedCombo,
    startRecording,
    stopRecording,
  };
}

/**
 * Check if two key combos are equivalent
 */
export function combosEqual(a: KeyCombo, b: KeyCombo): boolean {
  return (
    a.key.toLowerCase() === b.key.toLowerCase() &&
    !!a.ctrl === !!b.ctrl &&
    !!a.alt === !!b.alt &&
    !!a.shift === !!b.shift &&
    !!a.meta === !!b.meta
  );
}

/**
 * Find shortcuts that conflict with the given combo (excluding a specific shortcut ID)
 */
export function findConflicts(
  combo: KeyCombo,
  excludeId: string,
  shortcuts: ShortcutAction[]
): ShortcutAction[] {
  return shortcuts.filter((s) => {
    if (s.id === excludeId) return false;
    const otherCombo = s.currentCombo || s.defaultCombo;
    return combosEqual(combo, otherCombo);
  });
}

/**
 * Keyboard shortcuts help component
 */
export function KeyboardShortcutsHelp({ onClose }: { onClose: () => void }) {
  const shortcuts = useShortcutStore((state) => state.shortcuts);

  const grouped = shortcuts.reduce((acc, shortcut) => {
    if (!acc[shortcut.category]) {
      acc[shortcut.category] = [];
    }
    acc[shortcut.category].push(shortcut);
    return acc;
  }, {} as Record<string, ShortcutAction[]>);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-card rounded-lg shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-lg font-semibold">Keyboard Shortcuts</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-4 overflow-y-auto max-h-[60vh]">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category} className="mb-6">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                {category}
              </h3>
              <div className="space-y-1">
                {items.map((shortcut) => (
                  <div
                    key={shortcut.id}
                    className="flex items-center justify-between py-1"
                  >
                    <span className="text-sm">{shortcut.name}</span>
                    <kbd className="px-2 py-1 bg-muted text-muted-foreground text-xs rounded font-mono">
                      {formatKeyCombo(shortcut.currentCombo || shortcut.defaultCombo)}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 border-t border-border bg-muted/30">
          <p className="text-sm text-muted-foreground">
            Press{" "}
            <kbd className="px-1 py-0.5 bg-background border border-border rounded font-mono">?</kbd>{" "}
            to toggle this help
          </p>
        </div>
      </div>
    </div>
  );
}
