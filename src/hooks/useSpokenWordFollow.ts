import { useCallback, useEffect, useRef, useState } from "react";
import { observeReaderInput, READER_NAVIGATION_EVENT } from "../lib/readerNavigation";
import { SPOKEN_WORD_HIGHLIGHT_SELECTORS } from "../utils/spokenWordHighlightSelectors";

/**
 * Reader auto-follow controller for the spoken word — ports TranscriptSync's
 * follow semantics to the document scroll container:
 *
 * - The active word's rect is pinned at a comfort offset above the vertical
 *   center (0.28 desktop / 0.18 compact), debounced (150ms), skipped when the
 *   word is already inside the comfort band.
 * - User-scroll detection is arrival-based: programmatic scrolls record their
 *   clamped target; a scroll event that arrives within ±2px of it belongs to
 *   our animation. Real input (wheel/pointer/key/touch) always wins and pauses
 *   follow while playback and highlighting continue.
 * - Re-center returns the viewport to the spoken word and resumes following.
 * - Reduced motion / e-ink scroll instantly; follow is suspended while stopped
 *   or hidden.
 */

const FOLLOW_OFFSET_RATIO_DESKTOP = 0.28;
const FOLLOW_OFFSET_RATIO_COMPACT = 0.18;
const FOLLOW_DEBOUNCE_MS = 150;
const FOLLOW_SAME_WORD_MIN_MS = 400;
const USER_SCROLL_GRACE_MS = 120;
const PROGRAMMATIC_SCROLL_MAX_MS = 2000;
const SCROLL_ARRIVAL_EPSILON_PX = 2;

export interface UseSpokenWordFollowOptions {
  /** The persisted follow preference. */
  enabled: boolean;
  /** Whether TTS playback is active (playing or paused mid-utterance). */
  active: boolean;
  compact?: boolean;
  /** Instant positioning (reduced motion / e-ink). */
  reducedMotion?: boolean;
  /** Changes whenever the spoken word changes (e.g. `${chunk}:${word}`). */
  wordKey: string;
  /** Containers to search for the active highlight span (main + iframes). */
  containers: Array<HTMLElement | null | undefined>;
}

export interface SpokenWordFollowController {
  pausedByUser: boolean;
  /** Return the viewport to the spoken word and resume following. */
  reCenter: () => void;
}

function resolveEnclosingIframe(win: Window): HTMLIFrameElement | null {
  try {
    const frameEl = win.frameElement;
    if (frameEl instanceof HTMLIFrameElement) return frameEl;
  } catch {
    // Fall through to document scan.
  }
  try {
    for (const frame of Array.from(document.querySelectorAll("iframe"))) {
      // contentWindow is null for unmounted/removed frames; identity
      // comparison never touches cross-origin internals.
      if (frame.contentWindow === win) return frame;
    }
  } catch {
    return null;
  }
  return null;
}

function findScrollableContainer(el: HTMLElement): HTMLElement | null {
  let current: HTMLElement | null = el;
  for (let depth = 0; current && depth < 32; depth += 1) {
    try {
      if (
        current.hasAttribute("data-document-scroll-container") ||
        current.getAttribute("data-epub-viewer") === "true"
      ) {
        return current;
      }
      const doc = current.ownerDocument;
      const win = doc?.defaultView ?? null;
      const style = win?.getComputedStyle(current);
      const overflowY = style?.overflowY;
      if ((overflowY === "auto" || overflowY === "scroll") && current.scrollHeight > current.clientHeight) {
        return current;
      }
      if (current.parentElement) {
        current = current.parentElement;
        continue;
      }
      if (win && win !== window && !win.closed) {
        const scrollingEl = doc?.scrollingElement as HTMLElement | null;
        if (scrollingEl && scrollingEl.scrollHeight > scrollingEl.clientHeight) {
          return scrollingEl;
        }
        const iframe = resolveEnclosingIframe(win);
        if (!iframe) return null;
        current = iframe.parentElement;
        continue;
      }
    } catch {
      // Detached mid-traversal (unmounted frame/view): abort this cycle.
      return null;
    }
    current = null;
  }
  return null;
}

/**
 * Translate `el`'s viewport rect into `container.ownerDocument`'s viewport
 * coordinates by adding enclosing iframe offsets (e.g. EPUB continuous scroll).
 */
function getElementRectInContainerViewport(el: HTMLElement, container: HTMLElement): DOMRect {
  let rect = el.getBoundingClientRect();
  const targetDoc = container.ownerDocument;
  let doc = el.ownerDocument;
  for (let depth = 0; doc && doc !== targetDoc && depth < 6; depth += 1) {
    const win = doc.defaultView;
    if (!win || win === window || win.closed) break;
    const iframe = resolveEnclosingIframe(win);
    if (!iframe) break;
    const frameRect = iframe.getBoundingClientRect();
    rect = new DOMRect(
      rect.left + frameRect.left,
      rect.top + frameRect.top,
      rect.width,
      rect.height,
    );
    doc = iframe.ownerDocument;
  }
  return rect;
}

export function useSpokenWordFollow(options: UseSpokenWordFollowOptions): SpokenWordFollowController {
  const { enabled, active, compact = false, reducedMotion = false, wordKey, containers } = options;
  const [pausedByUser, setPausedByUser] = useState(false);

  const userScrollingRef = useRef(false);
  const userTouchActiveRef = useRef(false);
  const programmaticScrollRef = useRef(false);
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticScrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProgrammaticScrollAtRef = useRef(0);
  const lastCenteredWordRef = useRef<string | null>(null);
  const lastCenteredAtRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const endProgrammaticScroll = useCallback(() => {
    programmaticScrollRef.current = false;
    programmaticTargetRef.current = null;
    if (programmaticScrollTimeoutRef.current) {
      clearTimeout(programmaticScrollTimeoutRef.current);
      programmaticScrollTimeoutRef.current = null;
    }
  }, []);

  /** Locate the active highlight span and its scroll container. */
  const findActiveTarget = useCallback((): { span: HTMLElement; container: HTMLElement } | null => {
    for (const container of containers) {
      if (!container || !container.isConnected) continue;
      const span = container.querySelector(SPOKEN_WORD_HIGHLIGHT_SELECTORS) as HTMLElement | null;
      if (span && span.isConnected) {
        const scroll = findScrollableContainer(span);
        if (scroll && scroll.isConnected) return { span, container: scroll };
      }
    }
    return null;
  }, [containers]);

  const scrollToWord = useCallback(
    (force: boolean) => {
      const target = findActiveTarget();
      if (!target) return;
      const { span, container } = target;
      // Detached or hidden targets: never measure or scroll a dead subtree
      // (document/iframe unmounted, virtualized page, backgrounded view).
      if (!span.isConnected || !container.isConnected) return;
      if (container.clientHeight <= 0) return;

      const containerRect = container.getBoundingClientRect();
      const spanRect = getElementRectInContainerViewport(span, container);
      // Zero-dimension or non-finite geometry would produce NaN offsets.
      if (
        containerRect.height <= 0 ||
        containerRect.width <= 0 ||
        !Number.isFinite(containerRect.top) ||
        !Number.isFinite(spanRect.top)
      ) {
        return;
      }

      const ratio = compact ? FOLLOW_OFFSET_RATIO_COMPACT : FOLLOW_OFFSET_RATIO_DESKTOP;
      const relativeTop = spanRect.top - containerRect.top + container.scrollTop;
      const targetScrollTop = relativeTop - container.clientHeight * ratio + spanRect.height / 2;

      const comfortTop = containerRect.top + container.clientHeight * ratio;
      const comfortBottom = containerRect.bottom - container.clientHeight * 0.15;
      if (!force && spanRect.top >= comfortTop && spanRect.bottom <= comfortBottom) {
        return;
      }

      const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
      programmaticTargetRef.current = Math.max(0, Math.min(targetScrollTop, maxScrollTop));
      programmaticScrollRef.current = true;
      lastProgrammaticScrollAtRef.current = Date.now();
      container.scrollTo({ top: targetScrollTop, behavior: reducedMotion ? "auto" : "smooth" });
      if (programmaticScrollTimeoutRef.current) clearTimeout(programmaticScrollTimeoutRef.current);
      programmaticScrollTimeoutRef.current = setTimeout(endProgrammaticScroll, PROGRAMMATIC_SCROLL_MAX_MS);
    },
    [compact, endProgrammaticScroll, findActiveTarget, reducedMotion],
  );

  // Follow the active word on change: debounced, comfort-band skip, suspended
  // while stopped/hidden or paused by user scroll.
  useEffect(() => {
    if (!enabled || !active || !wordKey || pausedByUser) return;
    if (document.hidden) return;

    const now = Date.now();
    if (wordKey === lastCenteredWordRef.current && now - lastCenteredAtRef.current < FOLLOW_SAME_WORD_MIN_MS) {
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      lastCenteredWordRef.current = wordKey;
      lastCenteredAtRef.current = Date.now();
      scrollToWord(false);
    }, FOLLOW_DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [wordKey, enabled, active, pausedByUser, scrollToWord]);

  // Scroll container listeners: arrival-based user detection with real-input
  // override, consistent with TranscriptSync.
  useEffect(() => {
    if (!enabled || !active) return;
    const target = findActiveTarget();
    const container = target?.container ?? (containers.find(Boolean) as HTMLElement | undefined);
    if (!container) return;

    const handleScroll = () => {
      if (userTouchActiveRef.current) {
        endProgrammaticScroll();
      } else if (programmaticScrollRef.current) {
        const targetTop = programmaticTargetRef.current;
        if (
          targetTop !== null &&
          Math.abs(container.scrollTop - targetTop) <= SCROLL_ARRIVAL_EPSILON_PX
        ) {
          endProgrammaticScroll();
          lastProgrammaticScrollAtRef.current = Date.now();
        }
        return;
      }
      if (Date.now() - lastProgrammaticScrollAtRef.current < USER_SCROLL_GRACE_MS) return;
      userScrollingRef.current = true;
      setPausedByUser(true);
    };
    const handleUserGesture = () => {
      endProgrammaticScroll();
      if (debounceRef.current) { clearTimeout(debounceRef.current); debounceRef.current = null; }
      userScrollingRef.current = true;
      setPausedByUser(true);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    container.addEventListener(READER_NAVIGATION_EVENT, handleUserGesture);
    const targets = new Set<EventTarget>([container]);
    for (const content of containers) {
      // Same-origin EPUB iframe input does not bubble to the outer reader.
      if (content?.ownerDocument && content.ownerDocument !== document) targets.add(content.ownerDocument);
    }
    const stopInput = [...targets].map((target) => observeReaderInput(target, handleUserGesture));
    return () => {
      container.removeEventListener("scroll", handleScroll);
      container.removeEventListener(READER_NAVIGATION_EVENT, handleUserGesture);
      stopInput.forEach((stop) => stop());
    };
  }, [enabled, active, wordKey, containers, findActiveTarget, endProgrammaticScroll]);

  // Reset the pause when playback stops/restarts (new session). Any pending
  // follow work is dropped with it.
  useEffect(() => {
    if (!active) {
      setPausedByUser(false);
      userScrollingRef.current = false;
      endProgrammaticScroll();
    }
  }, [active, endProgrammaticScroll]);

  // Final teardown on unmount: no debounce callback or programmatic-scroll
  // timeout may fire against a dead component.
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      endProgrammaticScroll();
    };
  }, [endProgrammaticScroll]);

  const reCenter = useCallback(() => {
    userScrollingRef.current = false;
    endProgrammaticScroll();
    setPausedByUser(false);
    scrollToWord(true);
  }, [endProgrammaticScroll, scrollToWord]);

  return { pausedByUser, reCenter };
}
