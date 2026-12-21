import { useEffect, useRef, useCallback } from "react";
import { useVimModeStore, readLastExtractId } from "../stores/vimModeStore";
import { VimCursorEngine, type VimAction } from "../utils/vim/VimCursorEngine";
import { MarkdownAdapter } from "../utils/vim/adapters/markdownAdapter";
import { HtmlAdapter } from "../utils/vim/adapters/htmlAdapter";
import type { VimActionContext } from "../utils/vim/actions";
import { doExtract, doExtractWithDialog, doYank, doHighlight, doFlashcard, doChainFlashcard } from "../utils/vim/actions";
import { clearSelection } from "../utils/vim/selectionManager";
import { useTabsStore } from "../stores/tabsStore";
import type { EpubVimRuntime, PdfVimRuntime } from "../utils/vim/readerRuntimes";
import { EpubV2Adapter } from "../utils/vim/epubV2Adapter";
import { PdfV2Adapter } from "../utils/vim/pdfV2Adapter";
import { DocumentVimEngine } from "../utils/vim/DocumentVimEngine";
import { canActivateDocumentVim } from "../utils/vim/focusEligibility";

interface UseVimReadingOptions {
  docType: "epub" | "pdf" | "markdown" | "html";
  documentId: string;
  iframeWindow?: Window | null;
  iframeRef?: React.RefObject<HTMLIFrameElement | null>;
  contentRef?: React.RefObject<HTMLElement | null>;
  scrollContainerRef?: React.RefObject<HTMLElement | null> | null;
  pdfTextLayerRoots?: (HTMLDivElement | null)[];
  pdfScrollContainer?: HTMLElement | null;
  actionContext?: VimActionContext;
  isModalOpen?: boolean;
  epubRuntime?: EpubVimRuntime | null;
  pdfRuntime?: PdfVimRuntime | null;
  /**
   * Optional callback invoked on Escape before Vim handles it. When it returns
   * `true` while Vim is inactive, the overlay dismissal consumes that Escape
   * without activating Vim mode; when Vim is active, Vim still handles Escape
   * normally so modal reading behavior is never interrupted.
   */
  onEscapeWithOverlay?: () => boolean;
}

export function useVimReading({
  docType,
  documentId,
  iframeWindow,
  iframeRef,
  contentRef,
  scrollContainerRef,
  pdfTextLayerRoots,
  pdfScrollContainer,
  actionContext,
  isModalOpen,
  epubRuntime,
  pdfRuntime,
  onEscapeWithOverlay,
}: UseVimReadingOptions) {
  const engineRef = useRef<VimCursorEngine | DocumentVimEngine | null>(null);
  const actionContextRef = useRef(actionContext);
  actionContextRef.current = actionContext;
  const onEscapeWithOverlayRef = useRef(onEscapeWithOverlay);
  onEscapeWithOverlayRef.current = onEscapeWithOverlay;

  const getScrollContainer = useCallback((): HTMLElement | null => {
    if (scrollContainerRef && "current" in scrollContainerRef) {
      return scrollContainerRef.current;
    }
    return null;
  }, [scrollContainerRef]);

  // Create/recreate engine when viewer refs change
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.dispose();
      engineRef.current = null;
    }

    const scrollContainer = getScrollContainer();

    if (docType === "epub" && epubRuntime) {
      engineRef.current = new DocumentVimEngine(new EpubV2Adapter(epubRuntime), () => actionContextRef.current);
      return () => { engineRef.current?.dispose(); engineRef.current = null; };
    }
    if (docType === "pdf" && pdfRuntime) {
      engineRef.current = new DocumentVimEngine(new PdfV2Adapter(pdfRuntime), () => actionContextRef.current);
      return () => { engineRef.current?.dispose(); engineRef.current = null; };
    }

    switch (docType) {
      case "markdown": {
        if (!contentRef?.current) return;
        const adapter = new MarkdownAdapter(contentRef, scrollContainer);
        engineRef.current = new VimCursorEngine(adapter, handleAction);
        break;
      }
      case "html": {
        if (!iframeRef?.current) return;
        const adapter = new HtmlAdapter(iframeRef, scrollContainer);
        engineRef.current = new VimCursorEngine(adapter, handleAction);
        break;
      }
      case "epub": {
        return;
      }
      case "pdf": {
        return;
      }
    }

    // Keep the engine's operator context in sync with the latest actionContext.
    if (engineRef.current instanceof VimCursorEngine) engineRef.current.setOperatorContext(actionContextRef.current ?? null);

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [docType, contentRef, iframeRef, getScrollContainer, epubRuntime, pdfRuntime]);

  // Create a stable keydown handler function
  const makeKeyHandler = useCallback(() => {
    return (e: KeyboardEvent) => {
      const target = e.target as Element | null;
      // Scheduling controls and native dialogs own their keyboard interaction.
      // Their Escape must not activate or exit reader Vim mode.
      if (target?.closest?.('[data-reading-controls-dock],[role="menu"],dialog[open]') ||
          (e.key === "Escape" && document.querySelector("dialog[open]"))) return;
      const engine = engineRef.current;
      if (!engine) return;

      const mode = useVimModeStore.getState().mode;

      // Dismiss transient reader overlays (like the floating Create Extract
      // button) on Escape without interfering with Vim mode transitions.
      if (e.key === "Escape") {
        const dismissedOverlay = onEscapeWithOverlayRef.current?.() ?? false;
        if (dismissedOverlay && mode === "inactive") {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }

      // Activation: Escape when inactive and no modal open
      if (e.key === "Escape" && mode === "inactive" && canActivateDocumentVim(e, isModalOpen)) {
        if (engine instanceof DocumentVimEngine) void engine.activate(); else engine.activate(documentId);
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }

      // Only process other keys when vim mode is active
      if (mode === "inactive") return;

      const handled = engine.handleKeyDown(e);
      if (handled) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
  }, [documentId, isModalOpen]);

  // Listen on parent window (covers PDF, Markdown, and when parent has focus)
  useEffect(() => {
    const handler = makeKeyHandler();
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [makeKeyHandler]);

  // Listen inside iframe for EPUB and HTML viewers
  useEffect(() => {
    const win = iframeWindow;
    if (!win || (docType !== "epub" && docType !== "html")) return;

    const handler = makeKeyHandler();
    win.addEventListener("keydown", handler, true);
    return () => {
      try {
        win.removeEventListener("keydown", handler, true);
      } catch {
        // iframe may have been destroyed
      }
    };
  }, [iframeWindow, docType, makeKeyHandler]);

  useEffect(() => {
    const handler = (event: PointerEvent) => {
      const engine = engineRef.current;
      if (engine instanceof DocumentVimEngine) void engine.handlePointerUp(event);
    };
    window.addEventListener("pointerup", handler, true);
    const iframe = iframeWindow;
    iframe?.addEventListener("pointerup", handler as EventListener, true);
    return () => {
      window.removeEventListener("pointerup", handler, true);
      try { iframe?.removeEventListener("pointerup", handler as EventListener, true); } catch { /* destroyed iframe */ }
    };
  }, [iframeWindow, epubRuntime, pdfRuntime]);

  useEffect(() => {
    const handler = (event: Event) => {
      const engine = engineRef.current;
      if (!(engine instanceof DocumentVimEngine)) return;
      const detail = (event as CustomEvent<{ action: "extract" | "extract-dialog" | "yank" | "highlight" | "flashcard" | "extract2card"; color?: string }>).detail;
      if (detail?.action) engine.performExternalAction(detail.action, detail.color);
    };
    window.addEventListener("vim-reading-action", handler);
    return () => window.removeEventListener("vim-reading-action", handler);
  }, [epubRuntime, pdfRuntime]);

  // Keep action context ref in sync
  useEffect(() => {
    vimActionContextRef = actionContext ?? null;
    vimIframeWindowRef = iframeWindow ?? null;
    if (engineRef.current instanceof VimCursorEngine) engineRef.current.setOperatorContext(actionContext ?? null);
  }, [actionContext, iframeWindow]);

  // Clear transient vim state (pending operator, lastExtractId, deck tag) when
  // the active tab/pane changes so chains never cross documents.
  useEffect(() => {
    let prevSnapshot = JSON.stringify(useTabsStore.getState().rootPane);
    const unsubscribe = useTabsStore.subscribe((state) => {
      const next = JSON.stringify(state.rootPane);
      if (next !== prevSnapshot) {
        prevSnapshot = next;
        useVimModeStore.getState().clearTransient();
      }
    });
    return () => unsubscribe();
  }, []);

  // Window blur also clears transient state (operator pending, etc.).
  useEffect(() => {
    const onBlur = () => useVimModeStore.getState().clearTransient();
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, []);

  // Rebuild text model on content changes for markdown/HTML
  useEffect(() => {
    if (docType !== "markdown" && docType !== "html") return;
    if (docType === "markdown" && !contentRef?.current) return;
    if (docType === "html" && !iframeRef?.current) return;

    const target = docType === "markdown"
      ? contentRef!.current!
      : iframeRef!.current?.contentDocument?.body;
    if (!target) return;

    const observer = new MutationObserver(() => {
      if (engineRef.current instanceof VimCursorEngine) engineRef.current.rebuildModel();
    });

    observer.observe(target, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [docType, contentRef, iframeRef]);

  // Refresh cached rects on scroll so they stay accurate
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const scrollContainer = (() => {
      switch (docType) {
        case "epub": return iframeWindow?.document?.scrollingElement as HTMLElement | null;
        case "pdf": return pdfScrollContainer ?? null;
        default: return document.querySelector("[data-document-scroll-container]") as HTMLElement | null;
      }
    })();

    if (!scrollContainer) return;

    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    const handleScroll = () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        if (useVimModeStore.getState().mode !== "inactive") {
          if (engine instanceof VimCursorEngine) engine.refreshRects();
        }
      }, 150);
    };

    scrollContainer.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      scrollContainer.removeEventListener("scroll", handleScroll);
      if (scrollTimer) clearTimeout(scrollTimer);
    };
  }, [docType, iframeWindow, pdfScrollContainer]);

  return { engineRef };
}

function handleAction(action: VimAction): void {
  const actionCtx = vimActionContextRef;
  if (!actionCtx) return;

  const finishAction = () => {
    // Capture the selection start before clearing so we can move the cursor
    // there (spec: "keep the cursor at the start of the former selection").
    const store = useVimModeStore.getState();
    const selectionStart = Math.min(store.selectionAnchor, store.cursorIndex);
    // Clear selection in both parent and iframe documents
    clearSelection(document);
    try {
      const iframeWin = vimIframeWindowRef;
      if (iframeWin) {
        iframeWin.getSelection()?.removeAllRanges();
      }
    } catch { /* cross-origin */ }
    store.setMode("normal");
    // Defensive: clear any pending operator that may have been left dangling.
    const after = useVimModeStore.getState();
    if (after.pendingOperator) after.setPendingOperator(null);
    if (after.pendingSequence) after.setPendingSequence("");
    // Move cursor to the start of the former selection.
    after.moveCursor(selectionStart);
  };

  switch (action) {
    case "extract":
      doExtract(actionCtx).then(finishAction);
      break;
    case "extract-dialog":
      doExtractWithDialog(actionCtx);
      finishAction();
      break;
    case "yank":
      doYank(actionCtx).then(finishAction);
      break;
    case "highlight":
      doHighlight(actionCtx).then(finishAction);
      break;
    case "flashcard": {
      const cardType = useVimModeStore.getState().defaultVimCardType;
      doFlashcard(actionCtx, { draftCardType: cardType });
      finishAction();
      break;
    }
    case "chain-flashcard": {
      const store = useVimModeStore.getState();
      const lastId = readLastExtractId(store);
      if (lastId) {
        const deckTag = store.consumeNextDeckTag();
        doChainFlashcard(actionCtx, lastId, deckTag);
      }
      finishAction();
      break;
    }
  }
}

// Module-level refs (set by the hook, read by action handler)
let vimActionContextRef: VimActionContext | null = null;
let vimIframeWindowRef: Window | null = null;
