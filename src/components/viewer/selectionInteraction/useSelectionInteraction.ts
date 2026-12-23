/**
 * useSelectionInteraction — React binding for the shared selection-interaction
 * controller (change: overhaul-reader-selection-ux, design decisions 1/2/5).
 *
 * Owns the timers (re-armed settle debounce, bounded defer loop), the event
 * adapters, and the rAF-throttled geometry revalidation. The machine state
 * lives in a ref; React state mirrors ONLY the observable slices
 * (phase/readySelection/capturedAction), so the continuous `selectionchange`
 * stream during a handle drag costs one O(1) fingerprint compare and no
 * re-render.
 *
 *   phase           — machine phase (UI visibility derives from it)
 *   readySelection  — settle-time capture (text/passage/context/geometry)
 *   capturedAction  — immutable snapshot once an action is invoked
 *   placement       — anchored-bar placement (null = no anchored UI)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { generateId } from "../../../utils/id";
import { passageAroundSelection } from "../SelectionActionsSheet";
import { createScrollDismissGate } from "../touchSelectionDismissal";
import {
  anchorRectFromGeometry,
  captureSelectionGeometry,
  fingerprintRange,
  placeAnchoredBar,
  readLayoutViewport,
  readSafeInsets,
  type BarPlacement,
} from "./geometry";
import {
  defaultSelectionMachineConfig,
  initialSelectionMachineState,
  reduceSelectionMachine,
  type ActionOutcome,
  type CapturedSelection,
  type CommittableReadySelection,
  type ContextInvalidationReason,
  type GestureOrigin,
  type ReadySelection,
  type SelectionInput,
  type SelectionMachineConfig,
  type SelectionMachineState,
  type SelectionPhase,
  type SelectionSurface,
} from "./machine";
import { resolveSelectionIntent } from "./intent";
import {
  attachContentDocumentBridge,
  attachTopDocumentAdapter,
  isSelectionInContent,
  selectParagraphElement,
  type ContentDocumentEntry,
  type SelectionAdapterHandlers,
} from "./adapters";

/** Live reading of a selection in one of the adapted documents. */
interface LiveSelection {
  selection: Selection;
  range: Range;
  fingerprint: string;
  text: string;
  entry: ContentDocumentEntry | null; // null = top document
  offset: { x: number; y: number } | null;
}

export interface UseSelectionInteractionOptions {
  surface: SelectionSurface;
  documentId: string | null;
  /** Attach adapters + accept input; false parks the controller at idle. */
  enabled: boolean;
  config?: SelectionMachineConfig;
  /** Passage builder for the settle capture (defaults to passageAroundSelection). */
  buildPassage?: (selection: Selection, text: string) => string;
  /** Reading context captured with every snapshot (chapter/page/mode). */
  getReaderContext?: () => unknown;
  /** Fires when a selection settles (host updates its own selection state). */
  onReady?: (selection: ReadySelection) => void;
  /** Fires when the context is invalidated — host aborts in-flight work. */
  onInvalidate?: (reason: ContextInvalidationReason) => void;
  /** Size used for placement math; the bar reports its own via registerBarSize. */
  barSize?: { width: number; height: number };
  /** Host-supplied own-UI check in addition to the shared data attribute. */
  isOwnUi?: (target: EventTarget | null) => boolean;
}

export interface SelectionInteractionController {
  phase: SelectionPhase;
  readySelection: ReadySelection | null;
  capturedAction: CapturedSelection | null;
  placement: BarPlacement | null;
  /** Build + commit the immutable snapshot for an invoked action. */
  captureForAction: (overrides?: Partial<Omit<CapturedSelection, "operationId">>) => CapturedSelection | null;
  /** Force the stability check now (desktop release semantics). */
  settleNow: () => void;
  invalidate: (reason: ContextInvalidationReason) => void;
  dismiss: (options?: { suppressCurrentText?: boolean }) => void;
  /** External commit port (PDF fixed mode's validated selections). */
  commitReadySelection: (selection: CommittableReadySelection) => void;
  /**
   * Commit the current live selection as READY, overriding its context (the
   * PDF validated-commit port: canonical context arrives with the commit).
   */
  commitLiveSelectionAsReady: (context?: unknown) => void;
  /** True when a touch started recently (touch-derived mouseup detection). */
  isRecentTouch: () => boolean;
  /** Surface-side context (EPUB CFI / PDF canonical) feeding readySelection. */
  setLiveSelectionContext: (context: unknown) => void;
  /** Register an iframe content document (EPUB/HTML bridge). Returns detach. */
  registerContentDocument: (entry: ContentDocumentEntry) => () => void;
  /** Register a top-document content root (scoping, e.g. transcripts). */
  registerContentRoot: (element: Element | null) => () => void;
  /** Sheet reports AI-run completion; stale operationIds are dropped by the machine. */
  notifyActionSettled: (operationId: string, outcome: ActionOutcome) => void;
  /** True while any adapted document holds a non-collapsed selection. */
  hasLiveSelection: () => boolean;
  /** The bar reports its measured size for placement math. */
  registerBarSize: (size: { width: number; height: number }) => void;
}

const DEFAULT_BAR_SIZE = { width: 280, height: 48 };

/** Grace window where native word-selection fallout is ignored after double-tap. */
const DOUBLE_TAP_NATIVE_FALLOUT_MS = 500;

/**
 * Height class of Android's floating selection toolbar (Copy / Select All /
 * Share). Reserved above the selection so the app's bar never lands under
 * (or on top of) the system toolbar when it must place above.
 */
export const SYSTEM_SELECTION_TOOLBAR_PX = 52;

/**
 * Interval for the iOS WKWebView live-selection fallback poll. On iOS (verified
 * on iOS 26.5 simulator), WKContentView handles native text selection inside
 * EPUB iframes without dispatching `selectionchange`, `touchstart`, or
 * `touchend` into the iframe document. Polling `getSelection()` costs one O(1)
 * fingerprint compare per registered document and triggers no re-renders when
 * unchanged.
 */
export const IOS_SELECTION_POLL_MS = 250;

/** True on native iOS Tauri WebViews or iOS/iPadOS Safari WebKit. */
export function shouldPollLiveSelection(): boolean {
  if (typeof window === "undefined") return false;
  const internals = (
    window as {
      __TAURI_OS_PLUGIN_INTERNALS__?: { platform?: string; os_type?: string };
    }
  ).__TAURI_OS_PLUGIN_INTERNALS__;
  const native = (internals?.platform ?? internals?.os_type ?? "").toLowerCase();
  if (native === "ios") return true;
  if (native === "android") return false;
  const nav = typeof navigator !== "undefined" ? navigator : null;
  if (!nav) return false;
  return (
    /iP(hone|ad|od)/.test(nav.userAgent) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1)
  );
}

export function useSelectionInteraction(
  options: UseSelectionInteractionOptions,
): SelectionInteractionController {
  const { documentId, enabled } = options;

  // ── Refs: per-event bookkeeping that must never trigger renders ──────────
  const machineRef = useRef<SelectionMachineState>(initialSelectionMachineState);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const configRef = useRef<SelectionMachineConfig & typeof defaultSelectionMachineConfig>({
    ...defaultSelectionMachineConfig,
    ...options.config,
  });
  configRef.current = { ...defaultSelectionMachineConfig, ...options.config };

  const stableTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchActiveRef = useRef(false);
  const lastTouchAtRef = useRef(0);
  const deferStartedAtRef = useRef(0);
  const contentDocsRef = useRef(new Set<ContentDocumentEntry>());
  const contentRootsRef = useRef(new Set<Element>());
  const liveContextRef = useRef<unknown>(null);
  const barSizeRef = useRef(options.barSize ?? DEFAULT_BAR_SIZE);
  const rafRef = useRef<number | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const armSettleTimerRef = useRef<(immediate?: boolean) => void>(() => {});
  const settleTimerFiredRef = useRef<() => void>(() => {});
  const currentHandlersRef = useRef<SelectionAdapterHandlers | null>(null);
  const bridgeDetachersRef = useRef(new Set<() => void>());
  /**
   * Most recent gesture that could have produced a selection (touch,
   * double-click, mouse/pen release). The NEXT settle reads it as its
   * `gestureOrigin`; with no gesture on record the selection was keyboard-made.
   */
  const lastGestureRef = useRef<{ origin: GestureOrigin; at: number }>({
    origin: "keyboard",
    at: 0,
  });
  /** Paragraph element from the most recent double-tap/double-click commit. */
  const paragraphGestureRef = useRef<HTMLElement | null>(null);

  // ── React-visible mirror: updated ONLY on observable changes ─────────────
  const [mirror, setMirror] = useState(() => ({
    phase: machineRef.current.phase,
    readySelection: machineRef.current.readySelection,
    capturedAction: machineRef.current.capturedAction,
    actionOutcome: machineRef.current.actionOutcome,
  }));
  const [placement, setPlacement] = useState<BarPlacement | null>(null);

  const clearStableTimer = useCallback(() => {
    if (stableTimerRef.current) {
      clearTimeout(stableTimerRef.current);
      stableTimerRef.current = null;
    }
  }, []);

  /** Run one input through the machine; mirror observable changes only. */
  const apply = useCallback(
    (input: SelectionInput) => {
      const prev = machineRef.current;
      const next = reduceSelectionMachine(prev, input);
      if (next === prev) return;
      machineRef.current = next;
      if (
        next.phase !== prev.phase ||
        next.readySelection !== prev.readySelection ||
        next.capturedAction !== prev.capturedAction ||
        next.actionOutcome !== prev.actionOutcome
      ) {
        setMirror({
          phase: next.phase,
          readySelection: next.readySelection,
          capturedAction: next.capturedAction,
          actionOutcome: next.actionOutcome,
        });
      }
      if (next.phase === "idle") clearStableTimer();
    },
    [clearStableTimer],
  );

  /**
   * Non-collapsed text selection in any adapted document, or null. Top-document
   * selections must anchor in reader content (registered roots or the standard
   * content markers) — the legacy readDocumentSelection scoping rule; iframe
   * documents are content by definition.
   */
  const readLiveSelection = useCallback((): LiveSelection | null => {
    const probe = (entry: ContentDocumentEntry | null): LiveSelection | null => {
      try {
        const view = entry ? (entry.win ?? entry.doc.defaultView) : window;
        const selection = view?.getSelection?.() ?? null;
        if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
        const text = selection.toString().trim();
        if (!text) return null;
        if (!entry && !isSelectionInContent(selection, contentRootsRef.current)) return null;
        const range = selection.getRangeAt(0);
        const fingerprint = fingerprintRange(range);
        if (!fingerprint) return null;
        return {
          selection,
          range,
          fingerprint,
          text,
          entry,
          offset: entry?.offset?.() ?? null,
        };
      } catch {
        return null; // cross-origin or detached document
      }
    };
    // Registered iframe documents first (EPUB/HTML host their content there),
    // then the top document (reflow PDF, markdown, OCR-HTML).
    for (const entry of contentDocsRef.current) {
      const found = probe(entry);
      if (found) return found;
    }
    return probe(null);
  }, []);

  const computePlacement = useCallback(
    (geometry: ReadySelection["geometry"]): BarPlacement | null => {
      if (!geometry) return null;
      const viewport = readLayoutViewport();
      const anchor = anchorRectFromGeometry(geometry, viewport);
      // Touch-only bar: Android's native selection toolbar (Copy / Select
      // All) floats directly above the selection, so the app bar takes the
      // below slot first and clears the system toolbar's zone when it must
      // go above.
      return placeAnchoredBar(anchor, barSizeRef.current, viewport, readSafeInsets(), {
        preferBelow: true,
        systemToolbarClearance: SYSTEM_SELECTION_TOOLBAR_PX,
      });
    },
    [],
  );

  /** Build the settle-time capture (layout reads allowed — at settle only). */
  const buildReadySelection = useCallback((live: LiveSelection): ReadySelection => {
    const { buildPassage, getReaderContext } = optionsRef.current;
    return {
      text: live.text,
      passage: (buildPassage ?? passageAroundSelection)(live.selection, live.text),
      fingerprint: live.fingerprint,
      selectionContext:
        live.entry?.buildSelectionContext?.(live.range, live.selection) ??
        liveContextRef.current ??
        null,
      geometry: captureSelectionGeometry(live.range, live.offset),
      readerContext: getReaderContext?.() ?? null,
      intent: resolveSelectionIntent(live.text),
      gestureOrigin: lastGestureRef.current.origin,
    };
  }, []);

  /** Commit-ready capture from a paragraph element (double-tap / double-click). */
  const buildReadySelectionFromParagraph = useCallback(
    (
      paragraph: HTMLElement,
      origin: GestureOrigin,
      entry: ContentDocumentEntry | null,
    ): ReadySelection | null => {
      const doc = paragraph.ownerDocument;
      try {
        const range = doc.createRange();
        range.selectNodeContents(paragraph);
        const text = paragraph.textContent?.trim() ?? "";
        if (!text) return null;
        const offset = entry?.offset?.() ?? null;
        const win = doc.defaultView;
        const selection = win?.getSelection?.() ?? null;
        const { buildPassage, getReaderContext } = optionsRef.current;
        return {
          text,
          passage: selection
            ? (buildPassage ?? passageAroundSelection)(selection, text)
            : text,
          fingerprint: fingerprintRange(range),
          selectionContext:
            (selection && entry?.buildSelectionContext?.(range, selection)) ??
            liveContextRef.current ??
            null,
          geometry: captureSelectionGeometry(range, offset),
          readerContext: getReaderContext?.() ?? null,
          intent: resolveSelectionIntent(text),
          gestureOrigin: origin,
        };
      } catch {
        return null;
      }
    },
    [],
  );

  const isDoubleTapNativeFallout = useCallback(
    (committed: string, liveText: string, gestureAt: number): boolean => {
      const committedTrim = committed.trim();
      const liveTrim = liveText.trim();
      if (!committedTrim || !liveTrim) return false;
      if (liveTrim.length >= committedTrim.length) return false;
      if (Date.now() - gestureAt > DOUBLE_TAP_NATIVE_FALLOUT_MS) return false;
      return committedTrim.includes(liveTrim);
    },
    [],
  );

  const restoreParagraphGestureSelection = useCallback((): void => {
    const paragraph = paragraphGestureRef.current;
    if (!paragraph?.isConnected) return;
    selectParagraphElement(paragraph, paragraph.ownerDocument);
  }, []);

  const clearParagraphGesture = useCallback(() => {
    paragraphGestureRef.current = null;
  }, []);

  const commitParagraphGestureRef = useRef<
    (paragraph: HTMLElement, origin: GestureOrigin) => void
  >(() => {});
  commitParagraphGestureRef.current = (paragraph, origin) => {
    lastGestureRef.current = { origin, at: Date.now() };
    touchActiveRef.current = false;
    deferStartedAtRef.current = 0;
    clearStableTimer();

    let entry: ContentDocumentEntry | null = null;
    const doc = paragraph.ownerDocument;
    for (const e of contentDocsRef.current) {
      if (e.doc === doc) {
        entry = e;
        break;
      }
    }
    const ready = buildReadySelectionFromParagraph(paragraph, origin, entry);
    if (!ready) {
      clearParagraphGesture();
      armSettleTimerRef.current(true);
      return;
    }
    paragraphGestureRef.current = paragraph;
    apply({ type: "commitReady", selection: ready });
    setPlacement(computePlacement(ready.geometry));
    // Re-apply after commit: Android/WebKit often collapses the native
    // selection to a single character right after double-tap.
    selectParagraphElement(paragraph, doc);
  };

  /** Timer body: confirm stability, or defer while a finger is still down. */
  const settleTimerFired = useCallback(() => {
    stableTimerRef.current = null;
    const state = machineRef.current;
    if (state.phase !== "selecting" && state.phase !== "settling") return;

    const live = readLiveSelection();
    if (!live) {
      // Selection vanished while waiting: the machine cleans up (and protects
      // any running action — this path only demotes hidden phases).
      if (state.liveText) apply({ type: "selectionChanged", fingerprint: null, hasText: false });
      return;
    }
    if (state.fingerprint !== null && live.fingerprint !== state.fingerprint) {
      // Range moved since the last change event landed: restart the window.
      apply({
        type: "selectionChanged",
        fingerprint: live.fingerprint,
        hasText: true,
        text: live.text,
      });
      armSettleTimerRef.current();
      return;
    }
    if (touchActiveRef.current) {
      // Long-press hold / active handle drag: re-check shortly — bounded, so
      // Android's system-consumed gestures (no touchend) cannot wedge it. At
      // the cap, COMPLETE the settle: the range has been stable for the full
      // stability window with no new events, so the finger is long gone —
      // the swallowed touchend must not cost the user their action bar
      // (observed on Boox, where handle releases rarely deliver touchend).
      if (!deferStartedAtRef.current) deferStartedAtRef.current = Date.now();
      const deferred = Date.now() - deferStartedAtRef.current > configRef.current.maxDeferMs;
      if (!deferred) {
        clearStableTimer();
        stableTimerRef.current = setTimeout(settleTimerFiredRef.current, configRef.current.deferStepMs);
        return;
      }
      touchActiveRef.current = false;
      deferStartedAtRef.current = 0;
    }
    deferStartedAtRef.current = 0;
    apply({
      type: "settleConfirmed",
      fingerprint: live.fingerprint,
      selection: buildReadySelection(live),
    });
  }, [apply, buildReadySelection, clearStableTimer, readLiveSelection]);
  settleTimerFiredRef.current = settleTimerFired;

  const armSettleTimer = useCallback(
    (immediate = false) => {
      clearStableTimer();
      stableTimerRef.current = setTimeout(
        settleTimerFiredRef.current,
        immediate ? 0 : configRef.current.selectionStableMs,
      );
    },
    [clearStableTimer],
  );
  armSettleTimerRef.current = armSettleTimer;

  // ── Geometry revalidation (rAF-throttled; READY only) ────────────────────

  const revalidatePlacement = useCallback(() => {
    const state = machineRef.current;
    // Never re-anchor a running/result panel; only the READY bar follows.
    if (state.phase !== "ready" || !state.readySelection) return;
    const live = readLiveSelection();
    if (
      !live ||
      live.fingerprint !== state.readySelection.fingerprint
    ) {
      if (
        live &&
        (state.readySelection.gestureOrigin === "double-tap" ||
          state.readySelection.gestureOrigin === "double-click") &&
        isDoubleTapNativeFallout(
          state.readySelection.text,
          live.text,
          lastGestureRef.current.at,
        )
      ) {
        restoreParagraphGestureSelection();
        return;
      }
      // Anchored to a dead geometry: dismiss rather than misposition.
      apply({ type: "dismiss" });
      return;
    }
    setPlacement(computePlacement(captureSelectionGeometry(live.range, live.offset)));
  }, [apply, computePlacement, isDoubleTapNativeFallout, readLiveSelection, restoreParagraphGestureSelection]);

  const scheduleRevalidate = useCallback(() => {
    if (rafRef.current !== null) return;
    const run = () => {
      rafRef.current = null;
      revalidatePlacement();
    };
    rafRef.current =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(run)
        : (window.setTimeout(run, 16) as unknown as number);
  }, [revalidatePlacement]);

  // ── Adapter wiring ────────────────────────────────────────────────────────

  useEffect(() => {
    if (!enabled) {
      // Park at idle and drop all adapter input (rollback = flag off).
      machineRef.current = initialSelectionMachineState;
      setMirror({ phase: "idle", readySelection: null, capturedAction: null, actionOutcome: null });
      setPlacement(null);
      clearStableTimer();
      currentHandlersRef.current = null;
      return;
    }

    const gate = createScrollDismissGate();
    const handlers: SelectionAdapterHandlers = {
      onSelectionChanged: () => {
        const state = machineRef.current;
        const live = readLiveSelection();
        if (state.phase === "ready" && state.readySelection && live) {
          if (live.fingerprint === state.readySelection.fingerprint) {
            // Programmatic paragraph restore (or an unchanged native range):
            // keep READY — a matching selectionchange must not demote.
            return;
          }
          if (
            (state.readySelection.gestureOrigin === "double-tap" ||
              state.readySelection.gestureOrigin === "double-click") &&
            isDoubleTapNativeFallout(
              state.readySelection.text,
              live.text,
              lastGestureRef.current.at,
            )
          ) {
            restoreParagraphGestureSelection();
            return;
          }
        }
        if (!live) {
          apply({ type: "selectionChanged", fingerprint: null, hasText: false });
          return;
        }
        apply({
          type: "selectionChanged",
          fingerprint: live.fingerprint,
          hasText: true,
          text: live.text,
        });
        // Re-arm the settle window on every change (a drag never settles) —
        // but only while a settle is actually pending: once an action runs,
        // the surviving native selection keeps firing events that must cost
        // nothing (the machine already ignores them).
        const phase = machineRef.current.phase;
        if (phase === "selecting" || phase === "settling") armSettleTimer();
      },
      onContentTouchStart: (inContent) => {
        touchActiveRef.current = true;
        lastTouchAtRef.current = Date.now();
        lastGestureRef.current = { origin: "touch", at: Date.now() };
        apply({ type: "touchStart", inContent });
      },
      onContentTouchEnd: () => {
        // Release only — NEVER re-arms the timer from here: touchend fires on
        // every scroll flick, and the surviving native selection (Android)
        // would re-surface the UI over unrelated views.
        touchActiveRef.current = false;
        deferStartedAtRef.current = 0;
        apply({ type: "touchEnd" });
      },
      onPointerRelease: () => {
        lastGestureRef.current = { origin: "mouse", at: Date.now() };
        apply({ type: "pointerUp" });
        // Desktop: no artificial delay — confirm as soon as the range is set.
        const phase = machineRef.current.phase;
        if (phase === "settling" || phase === "selecting") armSettleTimer(true);
      },
      onDoubleClick: () => {
        lastGestureRef.current = { origin: "double-click", at: Date.now() };
        const phase = machineRef.current.phase;
        if (phase === "settling" || phase === "selecting") armSettleTimer(true);
      },
      onDoubleTap: (paragraph, origin = "double-tap") => {
        commitParagraphGestureRef.current(paragraph, origin);
      },
      onContentScroll: (target, top, left) => {
        scheduleRevalidate(); // reposition at most once per frame…
        if (gate.track(target ?? window, top, left)) {
          apply({ type: "contentScroll", deliberate: true }); // …or dismiss when deliberate
        }
      },
      isOwnUi: (target) => optionsRef.current.isOwnUi?.(target) ?? false,
    };
    currentHandlersRef.current = handlers;

    const detachTop = attachTopDocumentAdapter(handlers, {
      contentRoots: () => contentRootsRef.current,
    });

    // Attach bridges for already-registered iframe documents.
    const detachers = new Set<() => void>();
    for (const entry of contentDocsRef.current) {
      detachers.add(attachContentDocumentBridge(entry, handlers));
    }
    bridgeDetachersRef.current = detachers;

    // Viewport changes revalidate the anchored placement (keyboard, zoom).
    const onViewportChange = () => scheduleRevalidate();
    window.addEventListener("resize", onViewportChange);
    window.visualViewport?.addEventListener("resize", onViewportChange);
    window.visualViewport?.addEventListener("scroll", onViewportChange);

    // iOS WKWebView fallback: WKContentView mutates iframe selections without
    // firing `selectionchange`, `touchstart`, or `touchend` in the iframe doc.
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    if (shouldPollLiveSelection()) {
      let lastPolledKey = "";
      pollTimer = setInterval(() => {
        const live = readLiveSelection();
        const key = live ? `${live.fingerprint}|${live.text}` : "";
        if (key === lastPolledKey) return;
        lastPolledKey = key;
        if (live) {
          lastTouchAtRef.current = Date.now();
          lastGestureRef.current = { origin: "touch", at: Date.now() };
        }
        handlers.onSelectionChanged();
      }, IOS_SELECTION_POLL_MS);
    }

    return () => {
      if (pollTimer !== null) clearInterval(pollTimer);
      detachTop();
      for (const detach of detachers) detach();
      bridgeDetachersRef.current = new Set();
      currentHandlersRef.current = null;
      window.removeEventListener("resize", onViewportChange);
      window.visualViewport?.removeEventListener("resize", onViewportChange);
      window.visualViewport?.removeEventListener("scroll", onViewportChange);
      clearStableTimer();
      if (rafRef.current !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafRef.current);
        else window.clearTimeout(rafRef.current);
        rafRef.current = null;
      }
      touchActiveRef.current = false;
      deferStartedAtRef.current = 0;
    };
  }, [enabled, apply, armSettleTimer, clearStableTimer, isDoubleTapNativeFallout, readLiveSelection, scheduleRevalidate]);

  const registerContentDocument = useCallback((entry: ContentDocumentEntry) => {
    contentDocsRef.current.add(entry);
    let detach: (() => void) | null = null;
    const handlers = currentHandlersRef.current;
    if (enabledRef.current && handlers) {
      detach = attachContentDocumentBridge(entry, handlers);
      bridgeDetachersRef.current.add(detach);
    }
    return () => {
      contentDocsRef.current.delete(entry);
      if (detach) {
        detach();
        bridgeDetachersRef.current.delete(detach);
      }
    };
  }, []);

  // ── Imperative surface ────────────────────────────────────────────────────

  const settleNow = useCallback(() => {
    armSettleTimer(true);
  }, [armSettleTimer]);

  const invalidate = useCallback(
    (reason: ContextInvalidationReason) => {
      clearStableTimer();
      liveContextRef.current = null;
      clearParagraphGesture();
      setPlacement(null);
      apply({ type: "contextInvalidated", reason });
      optionsRef.current.onInvalidate?.(reason);
    },
    [apply, clearParagraphGesture, clearStableTimer],
  );

  const dismiss = useCallback(
    (dismissOptions?: { suppressCurrentText?: boolean }) => {
      clearParagraphGesture();
      setPlacement(null);
      apply({ type: "dismiss", suppressCurrentText: dismissOptions?.suppressCurrentText });
    },
    [apply, clearParagraphGesture],
  );

  const commitReadySelection = useCallback(
    (committable: CommittableReadySelection) => {
      // External commits derive their intent; unmarked origin means the port
      // itself produced the READY state ("commit").
      const selection: ReadySelection = {
        ...committable,
        intent: committable.intent ?? resolveSelectionIntent(committable.text),
        gestureOrigin: committable.gestureOrigin ?? "commit",
      };
      apply({ type: "commitReady", selection });
      setPlacement(computePlacement(selection.geometry));
    },
    [apply, computePlacement],
  );

  const commitLiveSelectionAsReady = useCallback(
    (context?: unknown) => {
      const live = readLiveSelection();
      if (!live) return;
      const ready = buildReadySelection(live);
      if (context !== undefined) ready.selectionContext = context;
      apply({ type: "commitReady", selection: ready });
      setPlacement(computePlacement(ready.geometry));
    },
    [apply, buildReadySelection, computePlacement, readLiveSelection],
  );

  const isRecentTouch = useCallback(() => Date.now() - lastTouchAtRef.current < 1500, []);

  const setLiveSelectionContext = useCallback((context: unknown) => {
    liveContextRef.current = context;
  }, []);

  const captureForAction = useCallback(
    (overrides?: Partial<Omit<CapturedSelection, "operationId">>): CapturedSelection | null => {
      const state = machineRef.current;
      let base = state.readySelection;
      if (!base) {
        // Not settled yet (desktop right-click mid-drag): capture live.
        const live = readLiveSelection();
        base = live ? buildReadySelection(live) : null;
      }
      const text = base?.text?.trim();
      if (!base || !text) return null;
      if (
        base.gestureOrigin === "double-tap" ||
        base.gestureOrigin === "double-click"
      ) {
        restoreParagraphGestureSelection();
      }
      const snapshot: CapturedSelection = {
        operationId: generateId(),
        text,
        passage: base.passage,
        selectionContext: base.selectionContext,
        geometry: base.geometry,
        documentId: optionsRef.current.documentId ?? null,
        surface: optionsRef.current.surface,
        readerContext: base.readerContext,
        capturedAt: Date.now(),
        ...overrides,
      };
      apply({ type: "actionInvoked", snapshot });
      return snapshot;
    },
    [apply, buildReadySelection, readLiveSelection, restoreParagraphGestureSelection],
  );

  const notifyActionSettled = useCallback(
    (operationId: string, outcome: ActionOutcome) => {
      apply({ type: "actionSettled", operationId, outcome });
    },
    [apply],
  );

  const hasLiveSelection = useCallback(() => readLiveSelection() !== null, [readLiveSelection]);

  // Publish the live-selection probe for module-level consumers
  // (ReaderTapZones' tap guard — EPUB iframe selections are invisible to
  // window.getSelection()).
  useEffect(() => {
    if (!enabled) return;
    return registerActiveSelectionProbe(hasLiveSelection);
  }, [enabled, hasLiveSelection]);

  const registerContentRoot = useCallback((element: Element | null) => {
    if (!element) return () => {};
    contentRootsRef.current.add(element);
    return () => {
      contentRootsRef.current.delete(element);
    };
  }, []);

  const registerBarSize = useCallback((size: { width: number; height: number }) => {
    barSizeRef.current = size;
  }, []);

  // Document switch invalidates everything (late results cannot cross docs).
  const lastDocumentIdRef = useRef(documentId);
  useEffect(() => {
    if (lastDocumentIdRef.current !== documentId) {
      lastDocumentIdRef.current = documentId;
      if (enabledRef.current) invalidate("document-switch");
    }
  }, [documentId, invalidate]);

  // onReady fires when a selection settles (host updates its own state).
  const onReadyRef = useRef(options.onReady);
  onReadyRef.current = options.onReady;
  const lastReadyFingerprintRef = useRef<string | null>(null);
  useEffect(() => {
    if (mirror.phase === "ready" && mirror.readySelection) {
      if (lastReadyFingerprintRef.current !== mirror.readySelection.fingerprint) {
        lastReadyFingerprintRef.current = mirror.readySelection.fingerprint;
        onReadyRef.current?.(mirror.readySelection);
      }
    } else if (mirror.phase !== "ready") {
      lastReadyFingerprintRef.current = null;
    }
  }, [mirror.phase, mirror.readySelection]);

  // Placement follows readySelection (settle capture / commit port); hidden
  // phases never keep an anchored placement.
  useEffect(() => {
    if (mirror.phase === "ready" && mirror.readySelection) {
      setPlacement(computePlacement(mirror.readySelection.geometry));
    } else if (mirror.phase !== "ready") {
      setPlacement(null);
    }
  }, [mirror.phase, mirror.readySelection, computePlacement]);

  // Clean timers on unmount.
  useEffect(
    () => () => {
      clearStableTimer();
      if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafRef.current);
      }
    },
    [clearStableTimer],
  );

  return useMemo(
    () => ({
      phase: mirror.phase,
      readySelection: mirror.readySelection,
      capturedAction: mirror.capturedAction,
      placement,
      captureForAction,
      settleNow,
      invalidate,
      dismiss,
      commitReadySelection,
      commitLiveSelectionAsReady,
      isRecentTouch,
      setLiveSelectionContext,
      registerContentDocument,
      registerContentRoot,
      notifyActionSettled,
      hasLiveSelection,
      registerBarSize,
    }),
    [
      mirror.phase,
      mirror.readySelection,
      mirror.capturedAction,
      placement,
      captureForAction,
      settleNow,
      invalidate,
      dismiss,
      commitReadySelection,
      commitLiveSelectionAsReady,
      isRecentTouch,
      setLiveSelectionContext,
      registerContentDocument,
      registerContentRoot,
      notifyActionSettled,
      hasLiveSelection,
      registerBarSize,
    ],
  );
}

// Module-level probe registry: consumers that ask "is a reader selection
// active?" without reaching the host component (ReaderTapZones' guard — the
// top-level window.getSelection() is always empty for EPUB iframe selections).
const activeProbes = new Set<() => boolean>();

export function registerActiveSelectionProbe(probe: () => boolean): () => void {
  activeProbes.add(probe);
  return () => {
    activeProbes.delete(probe);
  };
}

/** True when any mounted selection controller sees a live reader selection. */
export function hasActiveReaderSelection(): boolean {
  for (const probe of activeProbes) {
    try {
      if (probe()) return true;
    } catch {
      /* controller unmounted concurrently */
    }
  }
  return false;
}
