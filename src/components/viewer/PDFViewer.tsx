import { useSessionCheckpoint } from "../../lib/learning-runtime/useSessionSurface";
import { usePaletteActionListener } from "../../commandPalette/paletteActionEvents";
import { renderedAnnotationTargetsAtPoint, type ReaderContextMenuPayload } from "./annotationContextMenu";
import { isSecondaryContextMenuClick } from "./selectionInteraction/adapters";
import { shouldDismissViewerSelectionForMouseEvent } from "./documentSelectionBoundary";
import { ReaderNavigationOwner, observeReaderInput, announceReaderNavigation } from "../../lib/readerNavigation";
import { canElementScrollHorizontally, createHorizontalWheelPageTurner } from "../../lib/horizontalWheelNavigation";
import { pdfDestinationPoint, pdfDestinationScale, pdfReflowDestinationBlock } from "./pdfTocDestination";
import { useEffect, useId, useImperativeHandle, useRef, useState, useCallback, useMemo, useReducer, type CSSProperties, type Ref } from "react";
import * as pdfjsLib from "pdfjs-dist";
// URL of the compiled bootstrap worker chunk (src/workers/pdfjs.worker.ts).
// Vite's worker cache emits ONE chunk for this file shared by both this
// `?worker&url` import and the `new Worker(new URL(...))` construction below —
// previously workerSrc pointed at a separate `pdf.worker.min.mjs?url` asset,
// which shipped the ~1 MB PDF.js worker twice in every build. The bootstrap
// chunk is a valid workerSrc target for PDF.js's same-thread fake-worker
// fallback because it is emitted as an ES module (worker.format "es" in
// vite.config.ts) re-exporting WorkerMessageHandler.
import pdfWorkerSrc from "../../workers/pdfjs.worker?worker&url";
import { EventBus } from "pdfjs-dist/web/pdf_viewer.mjs";
import { PdfPageViewWrapper } from "./PdfPageView";
import { PdfPageThumbnails } from "./PdfPageThumbnails";
import { PdfViewControls } from "./PdfViewControls";
import { PdfNavigationHistory, type PdfHistoryDirection, type PdfHistoryLocation } from "./pdfNavigationHistory";
import { buildPdfSpreadOffsets, isPdfSpread, loadPdfViewPreferences, pdfRowBounds, savePdfViewPreferences, type PdfViewPreferences } from "./pdfReadingLayout";
import { PdfEmbeddedLinks } from "./pdfEmbeddedLinks";
import { PdfSaveRotatedCopyButton } from "./PdfSaveRotatedCopyButton";
import { PdfFileActions } from "./PdfFileActions";
import { markPdfText, pdfTextMatchRanges } from "./pdfTextMarks";
import {
  ArrowLeft,
  ArrowRight,
  CaretLeft,
  CaretRight,
  CornersIn,
  CornersOut,
  FileText,
  List,
  Scan,
  FrameCorners,
  SlidersHorizontal,
  TextAa,
  X,
} from "@phosphor-icons/react";
import { cn } from "../../utils";
import { eventMatchesCombo, getShortcutCombo } from "../common/KeyboardShortcuts";
import type { PdfDest, ViewState } from "../../types/readerPosition";
import type { PdfRect, PdfSelectionContext, ViewportRect } from "../../types/selection";
import type { DocumentPosition } from "../../types/position";
import type { DocumentMetadata, Document } from "../../types/document";
import type { PdfTextWindow } from "../../utils/assistantContext";

/**
 * Speech-index metadata for one page of the canonical text window: the page's
 * emitted text (no `<page number/>` marker) plus the offset→wordId table built
 * from its canonical body blocks, so TTS anchors resolve to canonical word IDs.
 */
export interface PdfSpeechPage {
  pageNumber: number;
  text: string;
  words: Array<{ offset: number; wordId: string }>;
}
import { saveDocumentPosition, getDocumentPosition, pagePosition } from "../../api/position";
import { getDocumentAuto, updateDocumentProgressAuto } from "../../api/documents";
import { getFormFactor, isNativeMobile, isTauri } from "../../lib/tauri";
import { useMobileShell } from "../../hooks/useMobileShell";
import { shouldUseNativePdfRangeSource, isPdfFeatureEnabled, pdfReflowEngine } from "./pdfFeatureFlags";
import { markBusy } from "../../lib/memoryScenario/activity";
import { enrichPdfSelectionWithCanonical } from "../../lib/pdf/canonicalSelection";
import {
  hitTestPdfChar,
  lineRangeAtPdfCaret,
  paragraphRangeAtPdfCaret,
  resolveGeometricSelection,
  wordRangeAtPdfCaret,
  type PdfCaretPosition,
  type PdfPageCharLayout,
} from "../../lib/pdf/pdfCharLayout";
import { ensureRegionAssetUrl, releaseDocumentResources } from "../../lib/pdf/reflowAssets";
import { createPdfDocumentHolder } from "../../lib/pdf/pdfDocumentHolder";
import {
  buildPdfPageOffsets,
  deriveCurrentPageFromOffsets,
  shouldSuppressProgrammaticScroll,
  type NavigationMode,
} from "./pdfNavigationStability";
import {
  derivePdfTextSelectionCapability,
  selectionAnchorsInTextLayers,
  selectionIntersectsTextLayers,
  canUsePdfSelectionAction,
  type PdfTextSelectionCapability,
} from "./pdfTextSelection";
import {
  reducePdfSelectionPersistence,
  initialPdfSelectionPersistenceState,
  type SelectionClearReason,
} from "./pdfSelectionPersistence";
import { resolvePdfContextMenu } from "./pdfContextMenu";
import { useI18n } from "../../lib/i18n";

/**
 * Build the offset→wordId table for a canonical page's emitted text: body
 * blocks in reading order, their wordIds paired positionally with the words of
 * each block's text. Blocks whose word count doesn't match their wordIds
 * contribute no anchors (their words fall back to page anchors).
 */
function buildPageWordTable(
  orderedBlocks: Array<{ text?: string; altText?: string; wordIds?: string[] }>,
  pageText: string,
): PdfSpeechPage["words"] {
  const words: PdfSpeechPage["words"] = [];
  let searchFrom = 0;
  for (const block of orderedBlocks) {
    const text = (block.text || block.altText || "").trim();
    if (!text) continue;
    const blockStart = pageText.indexOf(text, searchFrom);
    if (blockStart < 0) continue;
    searchFrom = blockStart + text.length;
    const ids = block.wordIds ?? [];
    const matches = [...text.matchAll(/\S+/g)];
    if (ids.length !== matches.length) continue;
    matches.forEach((match, i) => words.push({ offset: blockStart + match.index, wordId: ids[i] }));
  }
  words.sort((a, b) => a.offset - b.offset);
  return words;
}
import { useVimModeStore } from "../../stores/vimModeStore";
import { useDocumentOutlineStore } from "../../stores/documentOutlineStore";
// 3-layer architecture components
import type { StoredHighlight } from "./HighlightLayer";
import { SelectionPopup, type HighlightColor } from "./SelectionPopup";
import { OcrRegionSelector } from "./OcrRegionSelector";
import { PdfFigureDialog } from "./PdfFigureDialog";
import { cropPdfFigure, type PdfFigureCrop } from "../../lib/pdf/figureTutoring";
import { OcrProgressOverlay } from "./OcrProgressOverlay";
import { OcrTextPreview } from "./OcrTextPreview";
import { usePdfOcrManager } from "./PdfOcrManager";
import { createPdfLoadSourceFactories } from "./pdfLoadSources";
import { createNativePdfRangeSource, type NativePdfRangeTransport } from "./nativePdfRangeTransport";
import { normalizePdfError, pdfErrorUserMessage, pdfRecoveryActionsFor, shouldRetryPdfWorker, type NormalizedPdfError } from "./pdfErrors";
import { PdfDiagnostics } from "./pdfDiagnostics";
import { initialPdfReaderState, reducePdfReaderState } from "./pdfReaderState";
import { createBrowserPdfReflowCache } from "./pdfReflowCache";
import { createPdfReflowDocument, pdfReflowCacheKey, type PdfReflowBlock, type PdfReflowDocument } from "./pdfReflowTypes";
import { PdfReflowScheduler } from "./pdfReflowScheduler";
import { PdfCanonicalScheduler } from "./pdfCanonicalScheduler";
import { PdfReflowRenderer } from "./PdfReflowRenderer";
import { PdfCanonicalReflowRenderer, type PdfVisualAssetDims } from "./PdfCanonicalReflowRenderer";
import { createPdfCanonicalPageCache, type PdfCanonicalPageCache } from "./pdfCanonicalCache";
import { canonicalReflowSelectionFromRange } from "./pdfCanonicalReflowSelection";
import { graphicalFallbackPage, ocrCanonicalPage } from "./pdfCanonicalOcr";
import { isPdfReflowDebugEnabled, PdfCanonicalDebugOverlay } from "./PdfCanonicalDebugOverlay";
import { anchorFromCanonicalBlock, resolveCanonicalAnchor } from "./pdfAnchorResolver";
import type { PdfCanonicalBlock, PdfCanonicalPage } from "../../types/pdfCanonical";
import { PDF_CANONICAL_ENGINE_VERSION, PDF_CANONICAL_SCHEMA_VERSION } from "../../types/pdfCanonical";
import { useSettingsStore } from "../../stores/settingsStore";
import { loadPdfMobilePreferences, pdfMobilePreferencesFromSettings, savePdfMobilePreferences } from "./pdfMobilePreferences";
import { PdfReflowOcrController, type PdfPageOcrUpdate } from "./pdfReflowOcr";
import { anchorFromReflowBlock, resolveReflowBlock } from "./pdfAnchorResolver";
import type { PdfVimRuntime } from "../../utils/vim/readerRuntimes";
import { useReaderVolumeNavigation } from "../../hooks/useReaderVolumeNavigation";
import { ReaderTapZones } from "./ReaderTapZones";
// Import PDF.js text layer styles
import "pdfjs-dist/web/pdf_viewer.css";
import "./PDFViewer.css";

interface PdfPageIndicatorProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  pageNumber: number;
  pageLabel?: string;
  numPages: number;
  effectiveStartPage: number;
  effectiveEndPage: number;
  totalEffectivePages: number;
  isChunked: boolean;
  onJump: (page: number) => void;
}

function PdfPrintedPageLabel({ label, descriptionId }: { label?: string; descriptionId?: string }) {
  const { t } = useI18n();
  if (!descriptionId || !label) return null;

  const description = t("viewer.printedPageLabel", { label });
  return (
    <>
      <bdi aria-hidden="true" title={description} className="ms-1.5 max-w-20 truncate">
        ({label})
      </bdi>
      <span id={descriptionId} className="sr-only">{description}</span>
    </>
  );
}

/**
 * Inline "go to page" field for the PDF viewer toolbar.
 *
 * Reads as plain muted text ("Page X of Y" or "X/Y") while unfocused; becomes
 * an editable number input on focus (click or ⌘G). The field always edits the
 * absolute book page number (`pageNumber`), which is what `onJump` accepts and
 * what `handleGoToPage` clamps to the effective chunk bounds. Out-of-range
 * values are silently clamped; Enter jumps, Esc cancels, ArrowUp/Down nudge ±1,
 * mouse-wheel flips pages.
 */
function PdfPageIndicator({
  inputRef,
  pageNumber,
  pageLabel,
  numPages,
  effectiveStartPage,
  effectiveEndPage,
  totalEffectivePages,
  isChunked,
  onJump,
}: PdfPageIndicatorProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(String(pageNumber));
  const focusedRef = useRef(false);
  const labelId = useId();
  const descriptionId = pageLabel && pageLabel !== String(pageNumber) ? labelId : undefined;
  const printedLabelDisplay = <PdfPrintedPageLabel label={pageLabel} descriptionId={descriptionId} />;

  // Keep the draft in sync with the live page number (scroll, prev/next, TOC,
  // deep-link) — but only while the field is NOT being edited.
  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(String(pageNumber));
    }
  }, [pageNumber]);

  const clamp = useCallback(
    (value: number) => {
      const lo = Math.min(1, effectiveStartPage);
      return Math.max(lo, Math.min(effectiveEndPage, value));
    },
    [effectiveStartPage, effectiveEndPage]
  );

  const commit = useCallback(() => {
    const parsed = parseInt(draft, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(pageNumber));
      return;
    }
    const target = clamp(parsed);
    setDraft(String(target));
    if (target !== pageNumber) {
      onJump(target);
    }
  }, [draft, pageNumber, clamp, onJump]);

  const revert = useCallback(() => {
    setDraft(String(pageNumber));
    inputRef.current?.blur();
  }, [pageNumber, inputRef]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
        inputRef.current?.blur();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        revert();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onJump(clamp(pageNumber + 1));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        onJump(clamp(pageNumber - 1));
      }
    },
    [commit, revert, clamp, pageNumber, onJump, inputRef]
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLInputElement>) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 1 : -1;
      onJump(clamp(pageNumber + delta));
    },
    [clamp, pageNumber, onJump]
  );

  const inputClass =
    "w-[2rem] md:w-[2.25rem] bg-transparent border-none outline-none text-center font-medium text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none focus:bg-background focus:border focus:border-border focus:rounded focus:ring-2 focus:ring-primary transition-colors";
  const inputStyle = { MozAppearance: "textfield" } as React.CSSProperties;
  const pageInput = (
    <input
      ref={inputRef}
      type="number"
      inputMode="numeric"
      value={draft}
      min={isChunked ? Math.min(1, effectiveStartPage) : 1}
      max={isChunked ? effectiveEndPage : numPages || undefined}
      aria-label={t("viewer.goToPage")}
      aria-describedby={descriptionId}
      size={4}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => {
        focusedRef.current = true;
        e.target.select();
      }}
      onBlur={() => {
        focusedRef.current = false;
        commit();
      }}
      onKeyDown={handleKeyDown}
      onWheel={handleWheel}
      className={inputClass}
      style={inputStyle}
    />
  );

  if (isChunked) {
    // Chunked view: "Page <in> of N  (Book Page <in>)". The editable value is
    // the absolute book page (what onJump accepts); the leading chunk-relative
    // number is shown read-only for orientation.
    const relativePage = pageNumber - effectiveStartPage + 1;
    return (
      <span
        className="text-xs md:text-sm text-muted-foreground min-w-[70px] md:min-w-[100px] text-center whitespace-nowrap px-2 inline-flex items-center justify-center gap-1"
        role="group"
        aria-label="Page indicator"
      >
        <span className="hidden md:inline">Page {relativePage} of {totalEffectivePages}</span>
        <span className="md:hidden">{relativePage}/{totalEffectivePages}</span>
        <span className="text-[10px] text-muted-foreground opacity-80 inline-flex items-center gap-0.5">
          (Book P.
          {pageInput}
          )
        </span>
        {printedLabelDisplay}
      </span>
    );
  }

  // Non-chunked view: "<in> / N"
  return (
    <span
      className="text-xs md:text-sm text-muted-foreground min-w-[70px] md:min-w-[100px] text-center whitespace-nowrap px-2 inline-flex items-center justify-center"
      role="group"
      aria-label="Page indicator"
    >
      {pageInput}
      <span className="select-none ml-0.5">/ {numPages}</span>
      {printedLabelDisplay}
    </span>
  );
}

// Configure the PDF.js worker.
//
// We build the Worker ourselves and pass it via `workerPort` rather than
// handing PDF.js a `workerSrc` URL string. Two reasons:
//
//  1. Vite rewrites `new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url)`
//     into an *absolute* "/assets/pdf.worker.min-<hash>.mjs" path. On Tauri
//     Android (origin http://asset.localhost), and especially on older
//     Android WebViews such as the Boox Palma's, spawning a module worker
//     from that absolute path fails. PDF.js then falls back to its fake
//     worker, re-reads `PDFWorker.workerSrc`, and throws
//       "No GlobalWorkerOptions.workerSrc specified."
//     which surfaces as "Failed to load PDF". Passing a Worker instance via
//     `workerPort` skips the throwing getter entirely.
//
//  2. The `new Worker(new URL(...), { type: "module" })` form makes Vite emit
//     a *relative* asset reference (same pattern as our argon2id / alignment
//     workers), which resolves correctly under Tauri's custom protocol.
//
// The bootstrap worker (`src/workers/pdfjs.worker.ts`) also installs the
// Promise/Uint8Array polyfills PDF.js v5 needs on older WebViews.
//
// This runs in the main thread only (browser/Tauri), not in Node test runs
// where `Worker` is unavailable and pdfjs is mocked anyway (see test/setup.ts).
try {
  // Keep workerSrc populated even when workerPort is preferred. If Android's
  // WebView rejects the module Worker, PDF.js can still import this bundle as
  // its same-thread fallback instead of throwing that workerSrc is missing.
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerSrc;
  if (typeof Worker !== "undefined") {
    pdfjsLib.GlobalWorkerOptions.workerPort = new Worker(
      new URL("../../workers/pdfjs.worker.ts", import.meta.url),
      { type: "module" }
    );
  }
} catch {
  // Worker construction is best-effort: if it fails, PDF.js will fall back
  // to its fake (same-thread) worker via the load-retry logic below.
  console.warn("[PDFViewer] Could not construct PDF worker, using fallback");
}

/**
 * Ensure the PDF.js worker module has been evaluated on the MAIN thread so the
 * same-thread "fake worker" fallback can find it.
 *
 * Vite bundles worker entries with `preserveEntrySignatures: false`, so the
 * emitted pdfjs.worker chunk has NO module exports — PDF.js's fallback loader
 * (`(await import(workerSrc)).WorkerMessageHandler`) would read `undefined`
 * from the namespace. Evaluating the module also sets `globalThis.pdfjsWorker`
 * as a side effect, and PDF.js checks that global FIRST, so importing it here
 * (idempotent, only on the fallback path) makes the global-check win before
 * PDF.js attempts the namespace lookup.
 */
async function ensureFakeWorkerModuleLoaded(): Promise<void> {
  const g = globalThis as unknown as { pdfjsWorker?: { WorkerMessageHandler?: unknown } };
  if (g.pdfjsWorker?.WorkerMessageHandler) return;
  try {
    await import(/* @vite-ignore */ pdfWorkerSrc);
  } catch (err) {
    console.warn("[PDFViewer] Failed to preload fake-worker module:", err);
  }
}

// Suppress verbose PDF.js warnings (Unicode mismatch, unknown glyph name, etc.)
// Only show errors, not warnings or info messages
(pdfjsLib as any).GlobalWorkerOptions.verbosity = 0;

// Suppress PDF.js 5.x internal TypeError("Cannot read properties of null (reading 'parentNode')")
// that fires during page virtualization / scroll cleanup. PDF.js private fields (#e, #container)
// reference DOM nodes that get detached before the async text-layer pump finishes.
// Register at module scope so the handler is active before any async PDF.js work begins
// (the useEffect-based handler can be too late on some platforms / WebView engines).
if (typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    if (reason instanceof TypeError && /parentNode/.test(String(reason.message))) {
      event.preventDefault();
    }
  });
}

export type PdfViewerNavigationRequest = { id: number; pageNumber: number };

interface PDFViewerProps {
  documentId: string;
  clearSelectionRef?: Ref<() => void>;
  /** Full document, for offering a download when the local file is missing
   *  (e.g. a synced PDF whose bytes haven't transferred yet). Optional. */
  doc?: Document;
  fileData?: Uint8Array | null;
  fileUrl?: string | null;
  useNativeRange?: boolean;
  pageNumber: number;
  scale: number;
  zoomMode?: ZoomMode;
  suppressAutoScroll?: boolean;
  highlightQuery?: string;
  highlightPageNumber?: number;
  highlightTextQuote?: string;
  searchQuery?: string;
  searchNavigationRequest?: {
    requestId: number;
    direction?: "next" | "previous";
    targetIndex?: number;
  } | null;
  onPageChange?: (pageNumber: number) => void;
  onScaleChange?: (scale: number) => void;
  onZoomModeChange?: (zoomMode: ZoomMode) => void;
  onLoad?: (numPages: number, outline: any[]) => void;
  onPagesRendered?: () => void;
  onScrollPositionChange?: (state: {
    pageNumber: number;
    scrollTop: number;
    scrollLeft: number;
    scrollHeight: number;
    clientHeight: number;
    scrollPercent: number;
    scale?: number;
    dest?: PdfDest | null;
    pdfAnchor?: ViewState["pdfAnchor"];
  }) => void;
  onPdfInfo?: (info: { fingerprint?: string | null }) => void;
  restoreState?: ViewState | null;
  restoreRequestId?: number;
  onUserScrollDuringRestore?: () => void;
  /** DocumentViewer owns initial saved-position restoration when mounted there. */
  parentOwnsRestoration?: boolean;
  navigationRequest?: PdfViewerNavigationRequest | null;
  onNavigationStart?: () => void;
  onInitialRestoreComplete?: () => void;
  contextPageWindow?: number;
  onTextWindowChange?: (text: string, speechPages?: PdfSpeechPage[], window?: PdfTextWindow) => void;
  /** TOC navigation settled — the host resolves the visible TTS anchor. */
  onNavigationSettled?: () => void;
  onSelectionChange?: (text: string, context?: PdfSelectionContext | null) => void;
  onSelectionNote?: (text: string, context: PdfSelectionContext) => void;
  regionMarkupTool?: string;
  onCancelRegionMarkup?: () => void;
  onDrawRegionMarkup?: (context: PdfSelectionContext) => void;
  onTextSelectionCapabilityChange?: (capability: PdfTextSelectionCapability) => void;
  onSearchResultsChange?: (state: {
    query: string;
    totalMatches: number;
    activeMatchIndex: number;
    isSearchable: boolean;
    status: "idle" | "searching" | "ready" | "unavailable";
  }) => void;
  onOcrExtractText?: (text: string, pageNumber: number) => void;
  persistedHighlights?: StoredHighlight[];
  onHighlightSelection?: (color: HighlightColor, text: string, context: PdfSelectionContext) => void;
  onHighlightSelectionWithDialog?: (color: HighlightColor, text: string, context: PdfSelectionContext) => void;
  metadata?: DocumentMetadata;
  ttsQuery?: string;
  ttsHighlightEnabled?: boolean;
  onTextLayerRootsChange?: (roots: (HTMLDivElement | null)[], scrollContainer: HTMLElement | null) => void;
  onCanonicalPagesChange?: (pages: ReadonlyMap<number, PdfCanonicalPage>) => void;
  onVimRuntimeChange?: (runtime: PdfVimRuntime | null) => void;
  /** Right-click on a committed selection asks the host to open its shared
   *  text-selection context menu. Mirrors EPUBViewer's contract; coords are
   *  top-document client coords (PDF surfaces are not iframed). */
  onContextMenu?: (event: ReaderContextMenuPayload) => void;
  /** While true the floating selection popup stays hidden — the host's context
   *  menu supersedes it, and the popup returns when this flips back false. */
  selectionPopupSuppressed?: boolean;
  isReaderActive?: boolean;
  /**
   * Selection-interaction invalidation port (V2, overhaul-reader-selection-ux):
   * fired when reflow relayout (typography slider changes), reflow
   * regeneration / OCR page replacement, or mobile mode switches invalidate
   * selection geometry. The host forwards it to the selection controller.
   */
  onSelectionContextInvalidated?: (reason: string) => void;
}

type PdfSearchMatch = {
  pageNumber: number;
  pageMatchIndex: number;
  globalIndex: number;
};

type ZoomMode = "custom" | "fit-width" | "fit-page";
const VIRTUALIZATION_THRESHOLD_PAGES = 12;
const VIRTUAL_WINDOW_PAGES = 3;
const EMPTY_HIGHLIGHTS: StoredHighlight[] = [];
const PAGE_GAP_PX = 24;
const ENABLE_PDF_VIRTUALIZATION = true;

const PDF_NAV_STABILITY_FLAG_KEY = "plethora.feature.pdfNavigationStability";
const PDF_NAV_STABILITY_DEBUG_KEY = "plethora.debug.pdfNavigationStability";

export function PDFViewer({
  documentId,
  clearSelectionRef,
  doc,
  fileData,
  fileUrl,
  useNativeRange = false,
  pageNumber,
  scale,
  zoomMode: externalZoomMode,
  suppressAutoScroll = false,
  highlightQuery,
  highlightPageNumber,
  highlightTextQuote,
  searchQuery,
  searchNavigationRequest,
  onPageChange,
  onScaleChange,
  onZoomModeChange,
  onLoad,
  onPagesRendered,
  onScrollPositionChange,
  onPdfInfo,
  restoreState,
  restoreRequestId,
  onUserScrollDuringRestore,
  parentOwnsRestoration = false,
  navigationRequest,
  onNavigationStart,
  onInitialRestoreComplete,
  contextPageWindow = 2,
  onTextWindowChange,
  onNavigationSettled,
  onSelectionChange,
  onTextSelectionCapabilityChange,
  onSearchResultsChange,
  onOcrExtractText,
  persistedHighlights = [],
  onHighlightSelection,
  onHighlightSelectionWithDialog,
  metadata,
  ttsQuery,
  ttsHighlightEnabled,
  onTextLayerRootsChange,
  onCanonicalPagesChange,
  onVimRuntimeChange,
  onContextMenu,
  selectionPopupSuppressed = false,
  isReaderActive = true,
  onSelectionContextInvalidated,
}: PDFViewerProps) {
  const { t } = useI18n();

  const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const loadedPdfRef = useRef<typeof pdf>(null);
  const [pageLabels, setPageLabels] = useState<string[] | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<NormalizedPdfError | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const diagnosticsRef = useRef(new PdfDiagnostics());
  const [readerState, setReaderState] = useState(initialPdfReaderState);
  const [passwordValue, setPasswordValue] = useState("");
  const passwordSubmitRef = useRef<((password: string) => void) | null>(null);
  const [pdfSourceIdentity, setPdfSourceIdentity] = useState<{ identity: string; fingerprint: string } | null>(null);
  const [reflowDocument, setReflowDocument] = useState<PdfReflowDocument | null>(null);
  const [mobilePdfMode, setMobilePdfMode] = useState<"fixed" | "reflow">("fixed");
  usePaletteActionListener(
    "document-viewer",
    { "doc.toggleReflow": () => setMobilePdfMode((mode) => mode === "reflow" ? "fixed" : "reflow") },
    { isActive: isReaderActive ? undefined : false },
  );
  // V2: fixed ↔ reflow switches invalidate selection geometry (the reflowed
  // representation and the fixed text layer are different DOM).
  const lastMobilePdfModeRef = useRef<"fixed" | "reflow">("fixed");
  useEffect(() => {
    if (lastMobilePdfModeRef.current !== mobilePdfMode) {
      lastMobilePdfModeRef.current = mobilePdfMode;
      onSelectionContextInvalidated?.("view-mode-changed");
    }
  }, [mobilePdfMode, onSelectionContextInvalidated]);
  const reflowCacheRef = useRef(createBrowserPdfReflowCache());
  const reflowSchedulerRef = useRef<PdfReflowScheduler | null>(null);
  const isTauriRuntime = isTauri();
  const reflowEngine = pdfReflowEngine(isTauriRuntime);
  const canonicalPipelineActive = reflowEngine === "canonical";
  const [canonicalPages, setCanonicalPages] = useState<Map<number, PdfCanonicalPage>>(new Map());
  const canonicalCacheRef = useRef<PdfCanonicalPageCache | null>(null);
  const canonicalSchedulerRef = useRef<PdfCanonicalScheduler | null>(null);
  const canonicalReadyRef = useRef<Set<number>>(new Set());
  const modeOverriddenRef = useRef(false);
  const isPhone = typeof window !== "undefined" && getFormFactor() === "phone";
  const shouldRunPrototype = reflowEngine === "prototype" && (isPhone || mobilePdfMode === "reflow");
  const isMobileShell = useMobileShell();
  const isMobileShellRef = useRef(isMobileShell);
  isMobileShellRef.current = isMobileShell;
  // Selection-interaction controller (V2) gates the touch contextmenu path.
  const selectionInteractionV2 = useSettingsStore((s) => s.settings.features.selectionInteractionV2);
  const selectionInteractionV2Ref = useRef(selectionInteractionV2);
  selectionInteractionV2Ref.current = selectionInteractionV2;
  const pdfSettings = useSettingsStore((state) => state.settings.documents.pdfSettings);
  const updateSettingsCategory = useSettingsStore((state) => state.updateSettingsCategory);
  const [mobilePreferences, setMobilePreferences] = useState(() => loadPdfMobilePreferences(documentId, pdfMobilePreferencesFromSettings(pdfSettings)));
  const [showMobileSettings, setShowMobileSettings] = useState(false);
  const [mobileChromeVisible, setMobileChromeVisible] = useState(true);
  const reflowOcrRef = useRef(new PdfReflowOcrController());
  const [pageOcrUpdate, setPageOcrUpdate] = useState<PdfPageOcrUpdate | null>(null);
  const [reflowSearchBlockId, setReflowSearchBlockId] = useState<string | null>(null);

  useEffect(() => {
    onCanonicalPagesChange?.(canonicalPages);
  }, [canonicalPages, onCanonicalPagesChange]);

  useEffect(() => {
    setMobilePreferences(loadPdfMobilePreferences(documentId, pdfMobilePreferencesFromSettings(pdfSettings)));
  }, [documentId]);

  const updateMobilePreferences = useCallback((updates: Partial<typeof mobilePreferences>) => {
    setMobilePreferences((current) => {
      const next = { ...current, ...updates };
      savePdfMobilePreferences(documentId, next);
      return next;
    });
    // V2: reflow typography changes (font size/line height/margins/family)
    // re-flow the word-span DOM and invalidate selection geometry.
    if (Object.keys(updates).some((key) => key.startsWith("reflow"))) {
      onSelectionContextInvalidated?.("reflow-relayout");
    }
  }, [documentId, onSelectionContextInvalidated]);
  const [outline, setOutline] = useState<any[]>([]);
  const [flatOutline, setFlatOutline] = useState<{ title: string; dest: any; pageNumber: number }[]>([]);
  const [showTOC, setShowTOC] = useState(false);
  const [pdfSidebarView, setPdfSidebarView] = useState<"outline" | "thumbnails" | "view">("outline");
  const pdfSidebarId = useId();
  const [zoomMode, setZoomMode] = useState<ZoomMode>(externalZoomMode || "custom");
  const savedFixedView = useMemo(() => loadPdfViewPreferences(documentId), [documentId]);
  const [fixedViewState, setFixedViewState] = useState<{ documentId: string; value: PdfViewPreferences }>();
  const fixedView = fixedViewState?.documentId === documentId ? fixedViewState.value : savedFixedView;
  const spreadView = isPdfSpread(fixedView.layout);

  // Allow the document-viewer palette action "Toggle Table of Contents" to
  // toggle this sub-viewer's TOC panel (the parent DocumentViewer dispatches
  // the event; only the active sub-viewer is mounted to hear it).
  useEffect(() => {
    const onToggle = () => {
      setPdfSidebarView("outline");
      setShowTOC((prev) => !prev);
    };
    window.addEventListener("viewer-toggle-toc", onToggle);
    return () => window.removeEventListener("viewer-toggle-toc", onToggle);
  }, []);

  const effectiveStartPage = useMemo(() => {
    return metadata?.chunkStartPage ?? 1;
  }, [metadata]);

  const effectiveEndPage = useMemo(() => {
    return metadata?.chunkEndPage ?? numPages;
  }, [metadata, numPages]);

  const totalEffectivePages = useMemo(() => {
    return effectiveEndPage - effectiveStartPage + 1;
  }, [effectiveStartPage, effectiveEndPage]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pageInputRef = useRef<HTMLInputElement>(null);
  const outerContainerRef = useRef<HTMLDivElement>(null);
  const pageContainerRefs = useRef<(HTMLDivElement | null)[]>([]);
  // canvas now lives inside PDFPageView's .canvasWrapper; we keep a ref to it
  // (populated via the onCanvasRef callback from PdfPageViewWrapper) so OCR
  // region selection can still capture from it.
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const textLayerRootsRef = useRef<(HTMLDivElement | null)[]>([]);
  const vimRuntimeListenersRef = useRef(new Set<(event: { kind: "content" | "geometry" | "destroyed"; pageNumber?: number }) => void>());
  const pageViewportRefs = useRef<(import("pdfjs-dist").PageViewport | null)[]>([]);
  const pageScaleRefs = useRef<(number | null)[]>([]);
  // Keep measured heights after virtualization unmounts a page. Replacing
  // known pages with uniform estimates changes spacer height and causes jumps.
  const pageHeightCacheRef = useRef(new Map<number, number>());
  const [pageGeometryRevision, setPageGeometryRevision] = useState(0);
  // Shared pdf.js EventBus — every PDFPageView for this document shares it.
  // We listen for textlayerrendered/pagerendered on it to know when to grab
  // pageView.textLayer.div.
  const eventBusRef = useRef<EventBus | null>(null);
  if (eventBusRef.current === null) {
    eventBusRef.current = new EventBus();
  }
  const scrollRafRef = useRef<number | null>(null);
  const pageNumberRef = useRef(pageNumber);
  const onPageChangeRef = useRef(onPageChange);
  const onVimRuntimeChangeRef = useRef(onVimRuntimeChange);
  const isProgrammaticScrollRef = useRef(false);
  // Keep pageNumberRef in sync so async page-view callbacks can check it
  useEffect(() => { pageNumberRef.current = pageNumber; }, [pageNumber]);
  useEffect(() => { onPageChangeRef.current = onPageChange; }, [onPageChange]);
  useEffect(() => { onVimRuntimeChangeRef.current = onVimRuntimeChange; }, [onVimRuntimeChange]);

  // If the page number update came from scroll syncing, don't auto-scroll to the top of the page.
  // (pageNumberRef sync is above)
  const pageUpdateFromScrollRef = useRef(false);
  // If the user scrolls during an in-flight restore attempt, cancel further restore retries.
  const userScrolledDuringRestoreRef = useRef(false);
  const userScrollSignaledRef = useRef(false);
  const textCacheRef = useRef<Map<number, string>>(new Map());
  const lastSelectionWasPdfRef = useRef(false);
  const persistedHighlightsRef = useRef(persistedHighlights);
  persistedHighlightsRef.current = persistedHighlights;
  const onContextMenuRef = useRef(onContextMenu);
  onContextMenuRef.current = onContextMenu;
  const pageTextSelectionAvailabilityRef = useRef<Map<number, boolean>>(new Map());
  // Track the last restored page to prevent scroll events from resetting backwards
  const searchResultsRef = useRef<PdfSearchMatch[]>([]);
  const pageSearchMatchesRef = useRef<Map<number, PdfSearchMatch[]>>(new Map());
  const searchQueryRef = useRef("");
  const searchStatusRef = useRef<"idle" | "searching" | "ready" | "unavailable">("idle");
  const isSearchableRef = useRef(true);
  const activeSearchMatchIndexRef = useRef(-1);
  const pendingSearchScrollRef = useRef<number | null>(null);
  const searchRequestTokenRef = useRef(0);
  const lastProcessedSearchNavRequestRef = useRef<number | null>(null);

  const highlightsByPage = useMemo(() => {
    const map = new Map<number, StoredHighlight[]>();
    for (const highlight of persistedHighlights) {
      const list = map.get(highlight.pageNumber);
      if (list) list.push(highlight);
      else map.set(highlight.pageNumber, [highlight]);
    }
    return map;
  }, [persistedHighlights]);

  const getHighlightsForPage = useCallback(
    (pageNumberForHighlights: number) =>
      highlightsByPage.get(pageNumberForHighlights) ?? EMPTY_HIGHLIGHTS,
    [highlightsByPage],
  );

  // OCR mode manager
  const ocr = usePdfOcrManager();
  const figureToolbarButton = useRef<HTMLButtonElement>(null);
  const [figureSelection, setFigureSelection] = useState<{ documentId: string; page: number } | null>(null);
  const [figurePreview, setFigurePreview] = useState<{ crop: PdfFigureCrop; documentId: string; page: number } | null>(null);
  const [figureCaptureError, setFigureCaptureError] = useState<string | null>(null);
  const selectingFigure = isReaderActive && mobilePdfMode === "fixed" && figureSelection?.documentId === documentId && figureSelection.page === pageNumber;

  useEffect(() => {
    setFigureSelection(null);
    setFigurePreview(null);
    setFigureCaptureError(null);
  }, [documentId, isReaderActive]);

  useEffect(() => {
    setFigureSelection(null);
    setFigureCaptureError(null);
  }, [pageNumber, mobilePdfMode]);

  // Reset OCR mode when page changes or document unloads
  useEffect(() => {
    if (ocr.flowState !== "idle") {
      ocr.exitOcrMode();
    }
  }, [pageNumber]);  

  // Persisted-selection state: the committed PDF selection (the source of
  // truth for the per-page overlay), the floating popup visibility/rect, and
  // the selected text. Every transition goes through
  // reducePdfSelectionPersistence so the commit/clear semantics are
  // centralized and unit-tested (see pdfSelectionPersistence.ts).
  const [persistedSelection, dispatchPersistence] = useReducer(
    reducePdfSelectionPersistence,
    initialPdfSelectionPersistenceState,
  );
  const persistedSelectionRef = useRef<PdfSelectionContext | null>(null);
  useEffect(() => {
    persistedSelectionRef.current = persistedSelection.selection;
  }, [persistedSelection.selection]);
  // Selected-text mirror so event-time readers (contextmenu) see the latest
  // commit without re-registering on every reducer state change.
  const persistedSelectedTextRef = useRef("");
  useEffect(() => {
    persistedSelectedTextRef.current = persistedSelection.selectedText;
  }, [persistedSelection.selectedText]);
  // Bumped when a page viewport changes while a selection is persisted, so the
  // per-page overlay re-derives its rects even when the geometry change did
  // not flow through the `scale` prop (e.g. a relayout that resizes pages).
  const [, setSelectionOverlayNonce] = useState(0);
  const [fallbackPageSize, setFallbackPageSize] = useState<{ width: number; height: number } | null>(null);
  // Bumped by the ResizeObserver so fit-width/fit-page recomputes per-page scale.
  const resizeNonceRef = useRef(0);
  const [, setResizeNonce] = useState(0);

  const notifyTextLayersChange = useCallback(() => {
    onTextLayerRootsChange?.([...textLayerRootsRef.current], scrollContainerRef.current);
  }, [onTextLayerRootsChange]);

  // ── PdfPageViewWrapper lifecycle callbacks ──────────────────────────────
  // These bridge the imperative pdf.js page views into the refs that the rest
  // of this component (selection, scroll math, search/TTS, OCR) depends on.
  //
  // `applyTextLayerHighlights` and `recomputePageOffsets` are defined further
  // down this component; we hold them in forward refs so the page-view
  // callbacks (declared here, before those functions) can invoke them without
  // reordering the whole file.
  const applyTextLayerHighlightsRef = useRef<((pageIndex: number) => void) | null>(null);
  const recomputePageOffsetsRef = useRef<(() => void) | null>(null);

  const handleSlotRef = useCallback((idx: number, slot: HTMLDivElement | null) => {
    pageContainerRefs.current[idx] = slot;
    if (slot) requestAnimationFrame(() => { applyResizeAnchorRef.current?.(); applyPendingNavigationRef.current?.(); initialRestoreAttemptRef.current?.(); });
  }, []);

  const pageViewRotationsRef = useRef<number[]>([]);
  const handleViewportChange = useCallback((idx: number, viewport: import("pdfjs-dist").PageViewport, rotation = 0) => {
    pageViewportRefs.current[idx] = viewport;
    pageScaleRefs.current[idx] = viewport.scale;
    pageViewRotationsRef.current[idx] = rotation;
    const height = viewport.height / viewport.scale;
    if (pageHeightCacheRef.current.get(idx) !== height) {
      pageHeightCacheRef.current.set(idx, height);
      setPageGeometryRevision((revision) => revision + 1);
    }
    recomputePageOffsetsRef.current?.();
    requestAnimationFrame(() => { applyResizeAnchorRef.current?.(); applyPendingNavigationRef.current?.(); initialRestoreAttemptRef.current?.(); });
    vimRuntimeListenersRef.current.forEach((listener) => listener({ kind: "geometry", pageNumber: idx + 1 }));
    // Re-derive persisted-selection overlay rects when page geometry changes
    // (zoom / relayout) even if the change did not flow through the `scale`
    // prop — the overlay converts from PDF-space rects at render time.
    if (persistedSelectionRef.current) {
      setSelectionOverlayNonce((n) => n + 1);
    }
  }, []);

  const handleCanvasRef = useCallback((idx: number, canvas: HTMLCanvasElement | null) => {
    canvasRefs.current[idx] = canvas;
  }, []);

  // Geometric per-character layout per page (1-indexed) for SumatraPDF-grade
  // character-by-character selection in Fixed mode.
  const pageCharLayoutsRef = useRef<Map<number, PdfPageCharLayout>>(new Map());
  const [liveDragRectsByPage, setLiveDragRectsByPage] = useState<Map<number, PdfRect[]> | null>(null);
  const geomDragRef = useRef<{
    anchor: PdfCaretPosition;
    focus: PdfCaretPosition;
    rafId: number | null;
  } | null>(null);

  const handleCharLayoutReady = useCallback((idx: number, layout: PdfPageCharLayout | null) => {
    const pageNum = idx + 1;
    if (layout) {
      pageCharLayoutsRef.current.set(pageNum, layout);
    } else {
      pageCharLayoutsRef.current.delete(pageNum);
    }
  }, []);

  const handleTextLayerReady = useCallback((idx: number, textLayerDiv: HTMLDivElement | null) => {
    textLayerRootsRef.current[idx] = textLayerDiv;
    notifyTextLayersChange();
    // Re-apply search / TTS / jump-highlight marks now that the text layer is fresh.
    applyTextLayerHighlightsRef.current?.(idx);
    vimRuntimeListenersRef.current.forEach((listener) => listener({ kind: "content", pageNumber: idx + 1 }));
  }, [notifyTextLayersChange]);

  // Update parent with text layer roots and scroll container on load/mount
  useEffect(() => {
    if (scrollContainerRef.current) {
      notifyTextLayersChange();
    }
  }, [pdf, mobilePdfMode, reflowDocument, canonicalPages, notifyTextLayersChange]);
  const [textSelectionCapability, setTextSelectionCapability] = useState<PdfTextSelectionCapability>(() =>
    derivePdfTextSelectionCapability(pageTextSelectionAvailabilityRef.current, 0, pageNumber),
  );
  // Lazy loading: track which pages should be rendered
  const [renderedPageRange, setRenderedPageRange] = useState<{ start: number; end: number }>({ start: 1, end: 1 });
  const renderedPageRangeRef = useRef({ start: 1, end: 1 });
  const pendingNavRef = useRef<{ token: number; pageNumber: number; destArray: any[] | null; requestedZoom?: number | null; historyLocation?: PdfHistoryLocation } | null>(null);
  const navigationOwnerRef = useRef(new ReaderNavigationOwner());
  const historyKey = pdf && pdfSourceIdentity
    ? `plethora.pdf.history.v1:${documentId}:${pdfSourceIdentity.fingerprint}:${effectiveStartPage}-${effectiveEndPage}`
    : undefined;
  const pdfNavigationHistory = useMemo(() => new PdfNavigationHistory(historyKey), [documentId, historyKey]);
  const pdfNavigationHistoryRef = useRef(pdfNavigationHistory);
  pdfNavigationHistoryRef.current = pdfNavigationHistory;
  const [, refreshNavigationHistory] = useReducer((revision: number) => revision + 1, 0);
  const readHistoryLocationRef = useRef<(pageNumber?: number) => PdfHistoryLocation | undefined>(() => undefined);
  readHistoryLocationRef.current = (page = pageNumberRef.current) => {
    const container = scrollContainerRef.current;
    if (!container) return undefined;
    const location = { pageNumber: page, zoomMode, scale };
    if (mobilePdfMode === "reflow") {
      const section = container.querySelector<HTMLElement>(`[data-pdf-reflow-page="${page}"]`);
      const offset = section && section.offsetHeight > 0
        ? (container.getBoundingClientRect().top - section.getBoundingClientRect().top) / section.offsetHeight
        : 0;
      return { ...location, mode: "reflow", pageOffset: Math.min(1, Math.max(0, offset)) };
    }
    const view = pageViewportRefs.current[page - 1];
    const slot = pageContainerRefs.current[page - 1];
    const point = view && slot
      ? view.convertToPdfPoint(container.scrollLeft - slot.offsetLeft, container.scrollTop - slot.offsetTop)
      : undefined;
    return { ...location, mode: "fixed", point: point ? [point[0], point[1]] : undefined };
  };
  const settleNavigationHistory = useCallback((token: number, pageNumber?: number) => {
    const destination = readHistoryLocationRef.current(pageNumber);
    if (destination && pdfNavigationHistoryRef.current.settle(token, destination)) refreshNavigationHistory();
  }, []);
  const searchHistoryTokenRef = useRef<number | null>(null);
  const [navigationRevision, setNavigationRevision] = useState(0);
  const applyPendingNavigationRef = useRef<(() => void) | null>(null);
  const standaloneRestoreStartedRef = useRef(false);
  const publishNavigationPositionRef = useRef<(() => void) | null>(null);
  const userScrollLockoutUntilRef = useRef(0);
  const navTokenCounterRef = useRef(0);
  const activeNavTokenRef = useRef<number | null>(null);
  const latestTocRequestTokenRef = useRef<number | null>(null);
  const onNavigationSettledRef = useRef(onNavigationSettled);
  const onNavigationStartRef = useRef(onNavigationStart);
  onNavigationStartRef.current = onNavigationStart;
  onNavigationSettledRef.current = onNavigationSettled;
  // Origin of the current programmatic navigation; only TOC-initiated
  // completions notify TTS synchronization.
  const navOriginRef = useRef<"toc" | "other">("other");
  const claimedRestoreRequestRef = useRef<number | null>(null);
  const initialRestoreAttemptRef = useRef<(() => void) | null>(null);
  const pendingResizeAnchorRef = useRef<{ ticket: number; page: number; x: number; y: number } | null>(null);
  const applyResizeAnchorRef = useRef<(() => void) | null>(null);
  const pdfNavStabilityEnabledRef = useRef(true);
  const pdfNavStabilityDebugRef = useRef(false);
  // Host element of the floating selection popup. Clicks on it must not be
  // treated as "outside any PDF page" clears.
  const selectionPopupHostRef = useRef<HTMLDivElement | null>(null);

  // Position persistence refs
  const docIdRef = useRef<string>("");
  const lastSavedPositionRef = useRef<DocumentPosition | null>(null);
  const lastPositionRef = useRef<DocumentPosition | null>(null);
  const positionSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRestoringPositionRef = useRef(false);

  // Central clear path for the persisted selection (spec: explicit clear
  // semantics). `clearNative` is false only for the in-page-drag trigger, where
  // the browser is about to start a new selection gesture and must keep its own
  // range intact — the committed overlay/text still reset.
  const clearPersistedSelection = useCallback(
    (reason: SelectionClearReason, clearNative = true) => {
      persistedSelectionRef.current = null;
      persistedSelectedTextRef.current = "";
      dispatchPersistence({ type: "clear", reason });
      lastSelectionWasPdfRef.current = false;
      if (clearNative) {
        window.getSelection()?.removeAllRanges();
      }
      onSelectionChange?.("", null);
    },
    [onSelectionChange],
  );

  useImperativeHandle(
    clearSelectionRef,
    () => () => clearPersistedSelection("action-complete", false),
    [clearPersistedSelection],
  );

  // Hide the floating popup without clearing the persisted overlay (scroll,
  // re-layout, or an action like "Add note" that does not consume the
  // selection).
  const hideSelectionPopup = useCallback(() => {
    dispatchPersistence({ type: "hide-popup" });
  }, []);

  // Clear selection helper (used by popup actions that consume the selection).
  const clearSelection = useCallback(() => {
    clearPersistedSelection("action-complete");
  }, [clearPersistedSelection]);

  // Handle highlight creation from popup
  const handleHighlight = useCallback(
    (color: HighlightColor) => {
      const { selection, selectedText } = persistedSelection;
      if (!canUsePdfSelectionAction({ selectedText, selectionContext: selection })) return;
      onHighlightSelection?.(color, selectedText.trim(), selection);

      // Clear selection after highlighting
      clearSelection();
    },
    [onHighlightSelection, persistedSelection.selection, persistedSelection.selectedText, clearSelection]
  );

  const handleHighlightWithDialog = useCallback(
    (color: HighlightColor) => {
      const { selection, selectedText } = persistedSelection;
      if (!canUsePdfSelectionAction({ selectedText, selectionContext: selection })) return;
      onHighlightSelectionWithDialog?.(color, selectedText.trim(), selection);

      clearSelection();
    },
    [onHighlightSelectionWithDialog, persistedSelection.selection, persistedSelection.selectedText, clearSelection]
  );

  // Handle copy action from popup
  const handleCopy = useCallback(() => {
    // Copy is handled inside SelectionPopup component
    clearSelection();
  }, [clearSelection]);

  // Handle add note from popup
  const handleAddNote = useCallback(() => {
    // TODO: Implement note modal
    console.log("Add note for selection:", persistedSelection.selection);
    hideSelectionPopup();
  }, [persistedSelection.selection, hideSelectionPopup]);

  // Handle popup dismiss
  const handlePopupDismiss = useCallback(() => {
    clearSelection();
  }, [clearSelection]);

  // Pan state
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const scrollPositionRef = useRef({ x: 0, y: 0 });
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);
  const fixedColumnIndexRef = useRef(0);

  const highlightConfigRef = useRef<{ query: string; pageNumber: number; textQuote?: string; resolved: boolean; ticket: number } | null>(null);
  useEffect(() => {
    if (highlightQuery && highlightPageNumber) {
      highlightConfigRef.current = {
        query: highlightQuery,
        pageNumber: highlightPageNumber,
        textQuote: highlightTextQuote?.trim() || undefined,
        resolved: false,
        ticket: navigationOwnerRef.current.ticket,
      };
    } else {
      highlightConfigRef.current = null;
    }
  }, [highlightQuery, highlightPageNumber, highlightTextQuote]);

  const zoomButtonRef = useRef<HTMLButtonElement>(null);
  const handlePrevPageRef = useRef<() => void>(() => {});
  const handleNextPageRef = useRef<() => void>(() => {});

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleHorizontalWheel = createHorizontalWheelPageTurner({
      onPrev: () => handlePrevPageRef.current(),
      onNext: () => handleNextPageRef.current(),
      canConsumeNativeScroll: (event) => canElementScrollHorizontally(event.target, event.deltaX, container),
    });

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        
        const currentScale = scale;
        const zoomStep = 0.05;
        const delta = e.deltaY < 0 ? zoomStep : -zoomStep;
        const newScale = Math.min(3.0, Math.max(0.5, currentScale + delta));
        
        if (newScale !== currentScale) {
          onZoomModeChange?.("custom");
          setZoomMode("custom");
          onScaleChange?.(newScale);
        }
        return;
      }

      handleHorizontalWheel(e);
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      container.removeEventListener("wheel", handleWheel);
    };
  }, [scale, onScaleChange, onZoomModeChange]);

  useEffect(() => {
    const btn = zoomButtonRef.current;
    if (!btn) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      
      const currentScale = scale;
      const zoomStep = 0.05;
      const delta = e.deltaY < 0 ? zoomStep : -zoomStep;
      const newScale = Math.min(3.0, Math.max(0.5, currentScale + delta));
      
      if (newScale !== currentScale) {
        onZoomModeChange?.("custom");
        setZoomMode("custom");
        onScaleChange?.(newScale);
      }
    };

    btn.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      btn.removeEventListener("wheel", handleWheel);
    };
  }, [scale, onScaleChange, onZoomModeChange]);

  const publishSearchResults = useCallback(
    (overrides?: Partial<{
      query: string;
      totalMatches: number;
      activeMatchIndex: number;
      isSearchable: boolean;
      status: "idle" | "searching" | "ready" | "unavailable";
    }>) => {
      onSearchResultsChange?.({
        query: overrides?.query ?? searchQueryRef.current,
        totalMatches: overrides?.totalMatches ?? searchResultsRef.current.length,
        activeMatchIndex: overrides?.activeMatchIndex ?? activeSearchMatchIndexRef.current,
        isSearchable: overrides?.isSearchable ?? isSearchableRef.current,
        status: overrides?.status ?? searchStatusRef.current,
      });
    },
    [onSearchResultsChange],
  );

  const extractPdfPageText = useCallback(
    async (pdfDoc: pdfjsLib.PDFDocumentProxy, pageNum: number) => {
      const cache = textCacheRef.current;
      if (cache.has(pageNum)) return cache.get(pageNum) ?? "";
      try {
        const page = await pdfDoc.getPage(pageNum);
        const content = await page.getTextContent();
        const text = content.items
          .map((item: any) => ("str" in item ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        cache.set(pageNum, text);
        return text;
      } catch (err) {
        console.warn("Failed to extract PDF text for page", pageNum, err);
        cache.set(pageNum, "");
        return "";
      }
    },
    [],
  );

  const getSearchHighlightPattern = useCallback((query: string) => {
    const normalized = query.trim().replace(/\s+/g, " ");
    if (!normalized) return null;
    const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(escaped.replace(/\s+/g, "\\s+"), "gi");
  }, []);

  const applyTextLayerHighlights = useCallback((pageIndex: number) => {
    const root = textLayerRootsRef.current[pageIndex];
    if (!root) return;

    for (const mark of root.querySelectorAll("mark.pdf-search-highlight, mark.pdf-tts-highlight")) {
      const parent = mark.parentElement;
      mark.replaceWith(mark.textContent ?? "");
      parent?.normalize();
    }
    const spans = Array.from(root.querySelectorAll<HTMLSpanElement>("span"))
      .filter((span) => span.childElementCount === 0);
    for (const span of spans) delete span.dataset.searchMarkCount;

    if (ttsHighlightEnabled && ttsQuery && pageIndex === pageNumberRef.current - 1) {
      let fullText = "";
      const charMaps: { spanIndex: number; charIndex: number }[] = [];

      spans.forEach((span, spanIdx) => {
        const text = span.textContent || "";
        for (let i = 0; i < text.length; i++) {
          fullText += text[i];
          charMaps.push({ spanIndex: spanIdx, charIndex: i });
        }
        fullText += " ";
        charMaps.push({ spanIndex: -1, charIndex: -1 });
      });

      const cleanQuery = ttsQuery.trim().replace(/\s+/g, " ");
      const escapedQuery = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regexStr = escapedQuery.replace(/ /g, "\\s+");
      const regex = new RegExp(regexStr, "gi");

      const match = regex.exec(fullText);
      if (match) {
        const startIdx = match.index;
        const endIdx = startIdx + match[0].length;

        const spansToHighlight = new Map<number, { start: number; end: number }>();
        for (let i = startIdx; i < endIdx; i++) {
          const map = charMaps[i];
          if (map && map.spanIndex !== -1) {
            if (!spansToHighlight.has(map.spanIndex)) {
              spansToHighlight.set(map.spanIndex, { start: map.charIndex, end: map.charIndex + 1 });
            } else {
              const range = spansToHighlight.get(map.spanIndex)!;
              range.end = Math.max(range.end, map.charIndex + 1);
            }
          }
        }

        spansToHighlight.forEach((range, spanIdx) => {
          markPdfText(spans[spanIdx], [range], "pdf-tts-highlight");
        });

        // Highlight rendering never owns following. useSpokenWordFollow is
        // the sole TTS viewport writer and observes real-input interruption.
        return;
      }
    }

    const normalizedSearchQuery = searchQueryRef.current.trim();
    const searchRe = normalizedSearchQuery ? getSearchHighlightPattern(normalizedSearchQuery) : null;
    if (searchRe) {
      const pageMatches = pageSearchMatchesRef.current.get(pageIndex + 1) ?? [];
      let pageSearchMarkCount = 0;
      for (const span of spans) {
        const text = span.textContent ?? "";
        const count = markPdfText(span, pdfTextMatchRanges(text, searchRe), "pdf-search-highlight", (mark) => {
          mark.dataset.searchMatch = "true";
          mark.dataset.searchMatchPageOrder = String(pageSearchMarkCount);
          pageSearchMarkCount += 1;
        });
        if (count > 0) span.dataset.searchMarkCount = String(count);
      }

      const activeMatch = searchResultsRef.current[activeSearchMatchIndexRef.current];
      const activePageOrder =
        activeMatch && activeMatch.pageNumber === pageIndex + 1 ? activeMatch.pageMatchIndex : -1;
      const marks = Array.from(root.querySelectorAll("mark[data-search-match='true']")) as HTMLElement[];
      const activeMark = activePageOrder >= 0 ? marks[activePageOrder] : null;
      if (activeMark) {
        activeMark.classList.add("pdf-search-highlight-target");
        if (pendingSearchScrollRef.current === activeSearchMatchIndexRef.current) {
          const searchTicket = navigationOwnerRef.current.ticket;
          requestAnimationFrame(() => {
            if (!navigationOwnerRef.current.owns(searchTicket) || pendingSearchScrollRef.current === null) return;
            activeMark.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
            pendingSearchScrollRef.current = null;
            const token = searchHistoryTokenRef.current;
            if (token !== null) {
              searchHistoryTokenRef.current = null;
              settleNavigationHistory(token, pageIndex + 1);
            }
          });
        }
      } else if (pageMatches.length === 0 && pendingSearchScrollRef.current === activeSearchMatchIndexRef.current) {
        pendingSearchScrollRef.current = null;
      }
      return;
    }

    const cfg = highlightConfigRef.current;
    if (!cfg) return;
    // Search a window of pages around the estimated page to handle page estimation errors
    if (cfg.resolved && cfg.pageNumber - 1 !== pageIndex) return;
    const pageDelta = Math.abs(pageIndex - (cfg.pageNumber - 1));
    if (pageDelta > 3) return;

    const query = cfg.query.trim();
    if (!query) return;
    const terms = Array.from(new Set(query.split(/\s+/).map((t) => t.trim()).filter((t) => t.length >= 2))).slice(0, 8);
    if (terms.length === 0) return;

    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`(${escaped.join("|")})`, "gi");

    for (const span of spans) {
      markPdfText(span, pdfTextMatchRanges(span.textContent ?? "", re), "pdf-search-highlight");
    }

    const marks = Array.from(root.querySelectorAll("mark.pdf-search-highlight")) as HTMLElement[];
    const normalizedQuote = cfg.textQuote?.toLowerCase();
    const targetMark =
      (normalizedQuote
        ? marks.find((mark) => (mark.textContent ?? "").trim().toLowerCase() === normalizedQuote) ??
          marks.find((mark) => (mark.textContent ?? "").trim().toLowerCase().includes(normalizedQuote))
        : undefined) ??
      marks[0];

    if (!targetMark) return;

    // Mark as resolved so other pages don't also try to highlight
    cfg.resolved = true;
    cfg.pageNumber = pageIndex + 1;

    targetMark.classList.add("pdf-search-highlight-target");
    requestAnimationFrame(() => {
      if (navigationOwnerRef.current.owns(cfg.ticket)) targetMark.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
    });
  }, [getSearchHighlightPattern, settleNavigationHistory]);
  // Wire the forward ref so PdfPageViewWrapper's onTextLayerReady can re-apply
  // search/TTS/jump marks onto a freshly rendered text layer.
  applyTextLayerHighlightsRef.current = applyTextLayerHighlights;

  const reapplyVisibleTextLayerHighlights = useCallback(() => {
    textLayerRootsRef.current.forEach((root, pageIndex) => {
      if (root) {
        applyTextLayerHighlights(pageIndex);
      }
    });
  }, [applyTextLayerHighlights]);

  const beginExplicitNavigation = useCallback((recordHistory = false) => {
    navigationOwnerRef.current.beginToc();
    announceReaderNavigation(scrollContainerRef.current);
    pendingSearchScrollRef.current = null;
    onNavigationStartRef.current?.();
    userScrolledDuringRestoreRef.current = true;
    latestTocRequestTokenRef.current = null;
    pendingNavRef.current = null;
    activeNavTokenRef.current = null;
    navOriginRef.current = "other";
    userScrollLockoutUntilRef.current = 0;
    const token = ++navTokenCounterRef.current;
    pdfNavigationHistoryRef.current.cancel();
    searchHistoryTokenRef.current = null;
    if (recordHistory) {
      const origin = readHistoryLocationRef.current();
      if (origin) pdfNavigationHistoryRef.current.begin(token, origin);
    }
    setNavigationRevision(token);
    return token;
  }, []);

  const focusSearchMatch = useCallback(
    (requestedIndex: number, options?: { scroll?: boolean }) => {
      if (searchResultsRef.current.length === 0) {
        activeSearchMatchIndexRef.current = -1;
        publishSearchResults({ activeMatchIndex: -1 });
        return;
      }

      const token = options?.scroll !== false ? beginExplicitNavigation(true) : null;
      if (token !== null) searchHistoryTokenRef.current = token;
      const clampedIndex = Math.max(0, Math.min(requestedIndex, searchResultsRef.current.length - 1));
      activeSearchMatchIndexRef.current = clampedIndex;
      if (options?.scroll !== false) {
        pendingSearchScrollRef.current = clampedIndex;
      }
      publishSearchResults({ activeMatchIndex: clampedIndex });
      reapplyVisibleTextLayerHighlights();

      const target = searchResultsRef.current[clampedIndex];
      if (!target) return;

      if (token !== null && pageNumber !== target.pageNumber) {
        activeNavTokenRef.current = token;
        pendingNavRef.current = { token, pageNumber: target.pageNumber, destArray: null };
        isProgrammaticScrollRef.current = true;
        onPageChange?.(target.pageNumber);
        return;
      }

      const ticket = navigationOwnerRef.current.ticket;
      requestAnimationFrame(() => {
        if (!navigationOwnerRef.current.owns(ticket)) return;
        applyTextLayerHighlights(target.pageNumber - 1);
      });
    },
    [beginExplicitNavigation, applyTextLayerHighlights, onPageChange, pageNumber, publishSearchResults, reapplyVisibleTextLayerHighlights],
  );

  useEffect(() => {
    reapplyVisibleTextLayerHighlights();
  }, [highlightPageNumber, highlightQuery, highlightTextQuote, reapplyVisibleTextLayerHighlights]);

  useEffect(() => {
    reapplyVisibleTextLayerHighlights();
  }, [ttsQuery, ttsHighlightEnabled, reapplyVisibleTextLayerHighlights]);

  const publishTextSelectionCapability = useCallback(
    (availability: ReadonlyMap<number, boolean>, totalPagesOverride?: number) => {
      const capability = derivePdfTextSelectionCapability(
        availability,
        totalPagesOverride ?? numPages,
        pageNumber,
      );
      setTextSelectionCapability(capability);
      onTextSelectionCapabilityChange?.(capability);
    },
    [numPages, onTextSelectionCapabilityChange, pageNumber],
  );

  const setPageTextSelectionAvailability = useCallback(
    (pageNum: number, hasSelectableText: boolean) => {
      const current = pageTextSelectionAvailabilityRef.current;
      if (current.get(pageNum) === hasSelectableText) return;
      const next = new Map(current);
      next.set(pageNum, hasSelectableText);
      pageTextSelectionAvailabilityRef.current = next;
      publishTextSelectionCapability(next);
    },
    [publishTextSelectionCapability],
  );

  // Update zoom mode when external prop changes
  useEffect(() => {
    if (externalZoomMode) {
      setZoomMode(externalZoomMode);
    }
  }, [externalZoomMode]);

  useEffect(() => {
    try {
      const value = localStorage.getItem(PDF_NAV_STABILITY_FLAG_KEY);
      if (value === "0" || value === "false") {
        pdfNavStabilityEnabledRef.current = false;
      } else if (value === "1" || value === "true") {
        pdfNavStabilityEnabledRef.current = true;
      }
    } catch {
      pdfNavStabilityEnabledRef.current = true;
    }
    try {
      const debugValue = localStorage.getItem(PDF_NAV_STABILITY_DEBUG_KEY);
      pdfNavStabilityDebugRef.current = debugValue === "1" || debugValue === "true";
    } catch {
      pdfNavStabilityDebugRef.current = false;
    }
  }, []);

  // Disable browser-native scroll restoration to prevent "bouncing" during PDF load.
  // Without this, the browser tries to restore scroll position before the PDF has rendered,
  // causing the viewport to bounce between browser-attempted and app-controlled positions.
  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    if (pdfNavStabilityDebugRef.current) {
      console.debug("[PDFViewer] Disabled browser scroll restoration (was:", previous, ")");
    }
    return () => {
      history.scrollRestoration = (previous as ScrollRestoration) || 'auto';
    };
  }, []);

  const logNav = useCallback((event: string, details?: Record<string, unknown>) => {
    if (!pdfNavStabilityEnabledRef.current || !pdfNavStabilityDebugRef.current) return;
    console.debug("[PDFViewer][nav]", event, details ?? {});
  }, []);

  const setNavigationMode = useCallback((mode: NavigationMode, reason: string) => {
    logNav("ownership", { state: navigationOwnerRef.current.state, legacyMode: mode, reason });
  }, [logNav]);

  const markUserScrollOwnership = useCallback((reason: string) => {
    navigationOwnerRef.current.userScroll();
    pdfNavigationHistoryRef.current.cancel();
    searchHistoryTokenRef.current = null;
    latestTocRequestTokenRef.current = null;
    activeNavTokenRef.current = null;
    pendingNavRef.current = null;
    pendingSearchScrollRef.current = null;
    pendingResizeAnchorRef.current = null;
    userScrolledDuringRestoreRef.current = true;
    isRestoringPositionRef.current = false;
    isProgrammaticScrollRef.current = false;
    onUserScrollDuringRestore?.();
    userScrollLockoutUntilRef.current = Infinity;
    setNavigationMode("user-scroll", reason);
  }, [onUserScrollDuringRestore, setNavigationMode]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    return observeReaderInput(container, () => markUserScrollOwnership("direct-input"));
  }, [markUserScrollOwnership, pdf]);

  useEffect(() => {
    let mounted = true;
    const nativeTransports: NativePdfRangeTransport[] = [];
    // Owns the pdf.js loading task / document for THIS effect instance, so a
    // document change destroys the old document and an unmount destroys the
    // last one (task 5.1).
    const pdfDocumentHolder = createPdfDocumentHolder();

    const loadPDF = async () => {
      setIsLoading(true);
      setError(null);
      setPdf(null);
      setPageLabels(null);
      setPdfSourceIdentity(null);
      setReflowDocument(null);
      setCanonicalPages(new Map());
      canonicalReadyRef.current.clear();
      canonicalCacheRef.current = null;
      setMobilePdfMode("fixed");
      reflowSchedulerRef.current?.cancel();
      setReaderState(reducePdfReaderState(initialPdfReaderState, { type: "OPEN" }));
      setPasswordValue("");
      passwordSubmitRef.current = null;

      // Task 6.3: a whole-file load in the Tauri runtime is an explicit
      // fallback and must be observable — a silent regression to whole-file
      // loading would otherwise be invisible until the memory benchmark moves.
      if (!useNativeRange && fileData && isTauriRuntime) {
        const flagOn = shouldUseNativePdfRangeSource({ isTauriRuntime: true, fileType: "pdf" });
        diagnosticsRef.current.recordFallback(
          flagOn ? "range-source-unavailable" : "range-source-disabled",
        );
      }

      try {
        const loadDocument = async () => {
          // Embedded fonts must be enabled for accurate text layer positioning and selection.
          // Previously disabled on WebKitGTK/Tauri to avoid glyph parsing issues, but this
          // broke text selectability on PDFs that work fine in native Linux readers.
          const shouldDisableFontFace = false;
          const awaitLoadingTask = async (
            loadingTask: pdfjsLib.PDFDocumentLoadingTask,
            sourceFailure?: Promise<never>,
          ) => {
            loadingTask.onPassword = (updatePassword, reason) => {
              if (!mounted) return;
              const incorrect = reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD;
              passwordSubmitRef.current = updatePassword;
              setPasswordValue("");
              setReaderState((state) => reducePdfReaderState(state, { type: "REQUEST_PASSWORD", incorrect }));
            };
            return sourceFailure
              ? await Promise.race([loadingTask.promise, sourceFailure])
              : await loadingTask.promise;
          };
          if (useNativeRange) {
            const loadNative = async () => {
              const native = await createNativePdfRangeSource(documentId);
              if (!mounted) {
                native.transport.abort();
                throw new DOMException("PDF load cancelled", "AbortError");
              }
              nativeTransports.push(native.transport);
              diagnosticsRef.current = native.diagnostics;
              setPdfSourceIdentity({ identity: native.info.identity, fingerprint: native.info.fingerprint });
              const loadingTask = pdfjsLib.getDocument({
                range: native.transport,
                length: native.info.size,
                rangeChunkSize: native.info.maxChunkSize,
                verbosity: 0,
                disableStream: true,
                disableAutoFetch: true,
                disableFontFace: shouldDisableFontFace,
                isEvalSupported: false,
              } as any);
              pdfDocumentHolder.setLoadingTask(loadingTask);
              return await awaitLoadingTask(loadingTask, native.failure);
            };

            try {
              return await loadNative();
            } catch (nativeError) {
              const normalized = normalizePdfError(nativeError);
              if (!shouldRetryPdfWorker(normalized)) throw normalized;
              // A readable native source can still hit a worker bootstrap bug.
              // Recreate both worker and range transport for the retry; source
              // failures never enter this branch.
              try { pdfjsLib.GlobalWorkerOptions.workerPort?.terminate(); } catch {}
              pdfjsLib.GlobalWorkerOptions.workerPort = null;
              pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerSrc;
              await ensureFakeWorkerModuleLoaded();
              return await loadNative();
            }
          }

          const sources = createPdfLoadSourceFactories({
            fileUrl,
            fileData,
            disableFontFace: shouldDisableFontFace,
          });

          if (sources.length === 0) {
            throw new Error("No PDF source available.");
          }

          let lastError: unknown = null;
          for (const sourceFactory of sources) {
            try {
              const source = sourceFactory.create();
              const loadingTask = pdfjsLib.getDocument(source as any);
              pdfDocumentHolder.setLoadingTask(loadingTask);
              return await awaitLoadingTask(loadingTask);
            } catch (workerError) {
              // Some packaged runtimes fail to initialize the PDF worker.
              // Retry without a worker so PDFs still render. Create a fresh source:
              // PDF.js may detach data buffers while trying to transfer them to its worker.
              try {
                console.warn("[PDFViewer] Worker/source load failed, retrying with workerPort cleared:", workerError);
                // Drop the worker port so PDF.js falls back to its inline fake
                // (same-thread) worker. Clearing workerPort (not workerSrc) is
                // the correct reset path now that we configure via workerPort.
                try { pdfjsLib.GlobalWorkerOptions.workerPort?.terminate(); } catch {}
                pdfjsLib.GlobalWorkerOptions.workerPort = null;
                pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerSrc;
                await ensureFakeWorkerModuleLoaded();
                const source = sourceFactory.create();
                const fallbackTask = pdfjsLib.getDocument(source as any);
                pdfDocumentHolder.setLoadingTask(fallbackTask);
                return await awaitLoadingTask(fallbackTask);
              } catch (fallbackError) {
                lastError = fallbackError;
              }
            }
          }
          throw lastError ?? new Error("Failed to load PDF from all sources.");
        };

        const pdfDoc = await loadDocument();

        if (!mounted) return;

        pageTextSelectionAvailabilityRef.current = new Map();
        const initialCapability = derivePdfTextSelectionCapability(
          pageTextSelectionAvailabilityRef.current,
          pdfDoc.numPages,
          1,
        );
        setTextSelectionCapability(initialCapability);
        onTextSelectionCapabilityChange?.(initialCapability);
        loadedPdfRef.current = pdfDoc;
        setPdf(pdfDoc);
        pdfDocumentHolder.setDocument(pdfDoc);
        if (!useNativeRange) {
          const fingerprint = (pdfDoc as any).fingerprints?.[0] ?? (pdfDoc as any).fingerprint ?? documentId;
          setPdfSourceIdentity({ identity: String(fingerprint), fingerprint: String(fingerprint) });
        }
        setReaderState((state) => reducePdfReaderState(state, { type: "READY" }));
        onPdfInfo?.({ fingerprint: (pdfDoc as any).fingerprint ?? null });
        textCacheRef.current = new Map();
        pageOffsetsRef.current = [];
        setNumPages(pdfDoc.numPages);
        try {
          const first = await pdfDoc.getPage(1);
          const vp = first.getViewport({ scale: 1 });
          setFallbackPageSize({ width: vp.width, height: vp.height });
        } catch {
          setFallbackPageSize(null);
        }
        // Clear and initialize rendered pages tracking
        renderedPagesRef.current.clear();
        // Windowed rendering: start with a small range around the initial page.
        const initialBuffer = 2;
        const startPage = metadata?.chunkStartPage ?? 1;
        const endPage = metadata?.chunkEndPage ?? pdfDoc.numPages;
        const start = Math.max(startPage, pageNumber - initialBuffer);
        const end = Math.min(endPage, pageNumber + initialBuffer);
        setRenderedPageRange({ start, end });
        renderedPageRangeRef.current = { start, end };
        onLoad?.(pdfDoc.numPages, []);

        void pdfDoc.getPageLabels?.().then(
          (labels) => { if (mounted) setPageLabels(labels); },
          () => { /* Label metadata is optional. */ },
        );

        // Get outline (table of contents) without blocking initial page render
        void pdfDoc.getOutline().then(
          (outlineData) => {
            if (!mounted || !outlineData) return;
            setOutline(outlineData);
            if (documentId) {
              try {
                useDocumentOutlineStore.getState().setOutline(documentId, { pdfOutline: outlineData });
              } catch {}
            }
          },
          () => { /* Outline metadata is optional. */ },
        );

      } catch (err) {
        if (!mounted) return;
        const normalized = normalizePdfError(err);
        diagnosticsRef.current.update({ errorCategory: normalized.category });
        setError(normalized);
        setReaderState((state) => reducePdfReaderState(state, { type: "FAIL", error: normalized }));
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    loadPDF();

    return () => {
      mounted = false;
      // Task 5.1: destroy the pdf.js document and its loading task (this also
      // aborts an in-flight load). Runs on unmount AND on document change.
      loadedPdfRef.current = null;
      pdfDocumentHolder.reset();
      releaseDocumentResources(documentId);
      for (const transport of nativeTransports) transport.abort();
      passwordSubmitRef.current = null;
      // Task 5.2: release per-page rendering state held by the viewer.
      textCacheRef.current = new Map();
      renderedPagesRef.current.clear();
      pageOffsetsRef.current = [];
      reflowSchedulerRef.current?.cancel();
      reflowOcrRef.current?.cancel();
      // Task 5.5: drop reader-owned listeners even if the vim adapter's
      // unsubscribe chain (onVimRuntimeChange(null) -> adapter.dispose) has
      // not run yet — the Set must not outlive the reader.
      vimRuntimeListenersRef.current.clear();
      canvasRefs.current = [];
      textLayerRootsRef.current = [];
      pageViewportRefs.current = [];
    };
    // Note: onLoad is intentionally excluded from deps - it's a callback that
    // shouldn't trigger reloading the PDF source.
  }, [documentId, fileData, fileUrl, isTauriRuntime, onTextSelectionCapabilityChange, retryNonce, useNativeRange]);

  // Lazy analysis window around the reader (design D10): analyze at most this
  // many pages away from the current one per scheduler run. Whole-document
  // runs kept a 691-page book analyzing (raster + IPC + Rust) for hours in
  // the background, starving the UI; page changes restart with a fresh
  // window and analyzed pages are cache-hits, so nothing is lost.
  const ANALYSIS_WINDOW_PAGES = 8;

  useEffect(() => {
    if (!pdf || !pdfSourceIdentity || !shouldRunPrototype) {
      reflowSchedulerRef.current?.cancel();
      return;
    }
    let disposed = false;
    const cache = reflowCacheRef.current;
    const base = createPdfReflowDocument({
      documentId,
      sourceIdentity: pdfSourceIdentity.identity,
      fingerprint: pdfSourceIdentity.fingerprint,
      pageCount: pdf.numPages,
      language: metadata?.language,
    });
    const start = async () => {
      const cached = await cache.get(pdfReflowCacheKey(base));
      const initial = cached ?? base;
      if (disposed) return;
      setReflowDocument(initial);
      setReaderState((state) => reducePdfReaderState(state, { type: "ANALYZE" }));
      const scheduler = new PdfReflowScheduler(pdf, initial, cache, (page, document) => {
        if (disposed) return;
        const readyPages = Object.values(document.pages).filter((candidate) => candidate.state === "ready");
        const confidence = readyPages.length
          ? readyPages.reduce((sum, candidate) => sum + candidate.confidence, 0) / readyPages.length
          : 0;
        const classification = page.classification;
        const next = { ...document, confidence, classification };
        setReflowDocument(next);
        diagnosticsRef.current.update({ classification });
        setReaderState((state) => reducePdfReaderState(state, { type: "PARTIAL_REFLOW" }));
        const preferred = mobilePreferences.preferredMobileMode;
        if (!modeOverriddenRef.current && page.pageNumber === pageNumber
          && (preferred === "reflow" || (preferred === "auto" && classification === "semantic"))) {
          setMobilePdfMode("reflow");
        }
      });
      reflowSchedulerRef.current = scheduler;
      await scheduler.start(pageNumber, ANALYSIS_WINDOW_PAGES);
      if (!disposed) setReaderState((state) => reducePdfReaderState(state, { type: "READY" }));
    };
    void start();
    return () => {
      disposed = true;
      reflowSchedulerRef.current?.cancel();
    };
  }, [documentId, metadata?.language, mobilePreferences.preferredMobileMode, pdf, pdfSourceIdentity, shouldRunPrototype]);

  // Canonical (v2) pipeline: only run background raster+Rust analysis when
  // Reflow mode is active, on mobile (where auto-reflow may activate), or when
  // the layout debug overlay is enabled. Running it eagerly in desktop Fixed
  // mode rasterizes up to 17 pages to PNG/base64 on the main thread and causes
  // heavy stutter on older CPUs (e.g. Windows 10 / i5-7300HQ).
  const shouldRunCanonicalAnalysis =
    canonicalPipelineActive &&
    (mobilePdfMode === "reflow" || isPhone || isPdfReflowDebugEnabled());

  useEffect(() => {
    if (!pdf || !pdfSourceIdentity || !shouldRunCanonicalAnalysis) {
      canonicalSchedulerRef.current?.cancel();
      return;
    }
    let disposed = false;
    canonicalCacheRef.current = createPdfCanonicalPageCache({
      documentId,
      sourceIdentity: pdfSourceIdentity.identity,
      schemaVersion: PDF_CANONICAL_SCHEMA_VERSION,
      engineVersion: PDF_CANONICAL_ENGINE_VERSION,
    });
    canonicalReadyRef.current = new Set();
    setCanonicalPages(new Map());
    setReaderState((state) => reducePdfReaderState(state, { type: "ANALYZE" }));
    const onPage = (page: PdfCanonicalPage) => {
      if (disposed) return;
      if (page.state === "ready") canonicalReadyRef.current.add(page.pageNumber);
      else canonicalReadyRef.current.delete(page.pageNumber);
      setCanonicalPages((prev) => new Map(prev).set(page.pageNumber, page));
      setReaderState((state) => reducePdfReaderState(state, { type: "PARTIAL_REFLOW" }));
      const preferred = mobilePreferences.preferredMobileMode;
      if (!modeOverriddenRef.current && page.pageNumber === pageNumber && page.state === "ready"
        && (preferred === "reflow" || (preferred === "auto" && (page.classification === "semantic" || page.classification === "semantic-with-warnings")))) {
        setMobilePdfMode("reflow");
      }
    };
    const scheduler = new PdfCanonicalScheduler(pdf, canonicalCacheRef.current, onPage);
    canonicalSchedulerRef.current = scheduler;
    void scheduler.start(pageNumber, canonicalReadyRef.current, ANALYSIS_WINDOW_PAGES).finally(() => {
      if (!disposed) setReaderState((state) => reducePdfReaderState(state, { type: "READY" }));
    });
    return () => {
      disposed = true;
      scheduler.cancel();
      if (canonicalSchedulerRef.current === scheduler) {
        canonicalSchedulerRef.current = null;
      }
    };
  }, [shouldRunCanonicalAnalysis, documentId, mobilePreferences.preferredMobileMode, pdf, pdfSourceIdentity]);

  useEffect(() => {
    if (reflowSchedulerRef.current) void reflowSchedulerRef.current.start(pageNumber, ANALYSIS_WINDOW_PAGES);
  }, [pageNumber]);

  useEffect(() => {
    if (shouldRunCanonicalAnalysis && canonicalSchedulerRef.current) {
      void canonicalSchedulerRef.current.start(pageNumber, canonicalReadyRef.current, ANALYSIS_WINDOW_PAGES);
    }
  }, [pageNumber, shouldRunCanonicalAnalysis]);

  /**
   * Placeholder list for the reflow stream: the window around the reader
   * (+5/−2, design D10) whose pages are not analyzed yet. Keeps scroll
   * height stable while the scheduler catches up.
   */
  const pendingCanonicalPages = useMemo(() => {
    if (!pdf) return [];
    const pending: number[] = [];
    for (let page = Math.max(1, pageNumber - 2); page <= Math.min(pdf.numPages, pageNumber + 5); page += 1) {
      const state = canonicalPages.get(page)?.state;
      if (!state || state === "pending" || state === "processing") pending.push(page);
    }
    return pending;
  }, [canonicalPages, pageNumber, pdf]);

  // Lazy source-crop assets for visual blocks (task 6.2): render → upload →
  // object URL, once per block per document. The measured crop dims travel
  // alongside so the renderer can reserve the figure's aspect box before
  // the lazy PNG ever loads.
  const [canonicalAssetUrls, setCanonicalAssetUrls] = useState<Map<string, string>>(new Map());
  const [canonicalAssetDims, setCanonicalAssetDims] = useState<Map<string, PdfVisualAssetDims>>(new Map());
  const inFlightAssetIdsRef = useRef<Set<string>>(new Set());
  const canonicalAssetUrlsRef = useRef<Map<string, string>>(new Map());
  const canonicalAssetDimsRef = useRef<Map<string, PdfVisualAssetDims>>(new Map());

  // Reset asset maps when the document changes
  useEffect(() => {
    inFlightAssetIdsRef.current.clear();
    canonicalAssetUrlsRef.current.clear();
    canonicalAssetDimsRef.current.clear();
    setCanonicalAssetUrls(new Map());
    setCanonicalAssetDims(new Map());
  }, [documentId]);

  useEffect(() => {
    if (!pdf || !pdfSourceIdentity || !canonicalPipelineActive || canonicalPages.size === 0) return;
    const context = {
      documentId,
      sourceIdentity: pdfSourceIdentity.identity,
      schemaVersion: PDF_CANONICAL_SCHEMA_VERSION,
      engineVersion: PDF_CANONICAL_ENGINE_VERSION,
    };
    const visualBlocks = [...canonicalPages.values()]
      .flatMap((page) => page.blocks)
      .filter((block) =>
        block.kind === "figure" || block.kind === "equation"
        || (block.kind === "table" && !block.table)
        || block.kind === "unknown-visual",
      );

    for (const block of visualBlocks) {
      if (canonicalAssetUrlsRef.current.has(block.id) || inFlightAssetIdsRef.current.has(block.id)) {
        continue;
      }
      const region = block.sourceRegions[0];
      if (!region) continue;
      inFlightAssetIdsRef.current.add(block.id);
      void (async () => {
        try {
          const asset = await ensureRegionAssetUrl({
            pdf,
            pageNumber: block.pageNumber,
            rect: region.bbox,
            context,
          });
          if (asset) {
            canonicalAssetUrlsRef.current.set(block.id, asset.url);
            canonicalAssetDimsRef.current.set(block.id, { width: asset.width, height: asset.height });
            setCanonicalAssetUrls(new Map(canonicalAssetUrlsRef.current));
            setCanonicalAssetDims(new Map(canonicalAssetDimsRef.current));
          }
        } catch (err) {
          console.warn(`[PDF reflow] Failed to load visual asset for block ${block.id}:`, err);
        } finally {
          inFlightAssetIdsRef.current.delete(block.id);
        }
      })();
    }
  }, [canonicalPages, canonicalPipelineActive, documentId, pdf, pdfSourceIdentity]);

  const handleReflowScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || isProgrammaticScrollRef.current) return;
    const sections = Array.from(container.querySelectorAll<HTMLElement>("[data-pdf-reflow-page]"));
    let current = pageNumber;
    for (const section of sections) {
      if (section.offsetTop <= container.scrollTop + 96) current = Number(section.dataset.pdfReflowPage ?? current);
      else break;
    }
    if (current !== pageNumber) onPageChange?.(current);
    const currentBlockElement = Array.from(container.querySelectorAll<HTMLElement>(`[data-pdf-reflow-page="${current}"] [data-pdf-reflow-block]`))
      .find((element) => element.getBoundingClientRect().bottom >= container.getBoundingClientRect().top + 16);
    const blockId = currentBlockElement?.dataset.pdfReflowBlock;
    const canonicalBlock = canonicalPages.get(current)?.blocks.find((candidate) => candidate.id === blockId);
    const block = reflowDocument?.pages[current]?.blocks.find((candidate) => candidate.id === blockId);
    const denominator = Math.max(1, container.scrollHeight - container.clientHeight);
    onScrollPositionChange?.({
      pageNumber: current,
      scrollTop: container.scrollTop,
      scrollLeft: 0,
      scrollHeight: container.scrollHeight,
      clientHeight: container.clientHeight,
      scrollPercent: (container.scrollTop / denominator) * 100,
      // Canonical anchors carry a word id (primary); v1 anchors fall back
      // to block/textQuote (design D9).
      pdfAnchor: canonicalBlock
        ? anchorFromCanonicalBlock(canonicalBlock, pdfSourceIdentity?.fingerprint, canonicalBlock.wordIds[0])
        : block
          ? anchorFromReflowBlock(block, pdfSourceIdentity?.fingerprint)
          : { pageNumber: current, fingerprint: pdfSourceIdentity?.fingerprint },
    });
  }, [canonicalPages, onPageChange, onScrollPositionChange, pageNumber, pdfSourceIdentity?.fingerprint, reflowDocument]);

  // v1 reflow: map the live DOM range to its [data-pdf-reflow-block] owner and
  // build the block-scoped selection context. Returns null when the range does
  // not resolve to a block (caller decides whether that clears the selection).
  const buildV1ReflowBlockSelection = useCallback(
    (selection: Selection, text: string): { text: string; context: PdfSelectionContext } | null => {
      if (!reflowDocument) return null;
      const node = selection.getRangeAt(0).commonAncestorContainer;
      const baseElement = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
      const element = baseElement?.closest<HTMLElement>("[data-pdf-reflow-block]");
      const blockId = element?.dataset.pdfReflowBlock;
      const block = Object.values(reflowDocument.pages).flatMap((page) => page.blocks).find((candidate) => candidate.id === blockId);
      if (!block) return null;
      return {
        text,
        context: {
          type: "pdf",
          documentId,
          fingerprint: pdfSourceIdentity?.fingerprint,
          source: "native",
          pages: [{
            pageNumber: block.source.pageNumber,
            viewportRects: [],
            pdfRects: block.source.rects.map((rect) => ({ x1: rect.x, y1: rect.y, x2: rect.x + rect.width, y2: rect.y + rect.height })),
          }],
          tokenData: block.source.tokenIds.length ? {
            startTokenId: block.source.tokenIds[0],
            endTokenId: block.source.tokenIds.at(-1)!,
            tokenIds: block.source.tokenIds,
          } : undefined,
          reflowBlockIds: [block.id],
          mappingConfidence: block.source.confidence,
        },
      };
    },
    [documentId, pdfSourceIdentity?.fingerprint, reflowDocument],
  );

  // Derive the current reflow selection (canonical v2 first, v1 block fallback)
  // without emitting anything. Shared by the mouseup handler and the
  // contextmenu listener so both report identical provenance.
  const buildReflowSelectionContext = useCallback((): { text: string; context: PdfSelectionContext } | null => {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (!text || !selection?.rangeCount || selection.isCollapsed) return null;
    // Canonical (v2): DOM range → data-w word spans → word-exact anchor.
    if (canonicalPipelineActive && canonicalPages.size > 0) {
      const container = scrollContainerRef.current;
      const canonical = container
        ? canonicalReflowSelectionFromRange(selection, container, canonicalPages, documentId, pdfSourceIdentity?.fingerprint)
        : null;
      if (canonical) {
        return { text: canonical.text, context: canonical.context };
      }
      // Fallback for multi-page or non-word elements: preserve selection so context menu / Learn This works
      const baseElement = selection.anchorNode instanceof Element ? selection.anchorNode : selection.anchorNode?.parentElement;
      const pageEl = baseElement?.closest<HTMLElement>("[data-pdf-reflow-page]");
      const pageNum = pageEl ? Number(pageEl.dataset.pdfReflowPage) : (pageNumberRef.current || 1);
      return {
        text,
        context: {
          type: "pdf",
          documentId,
          fingerprint: pdfSourceIdentity?.fingerprint,
          source: "native",
          pages: [{
            pageNumber: pageNum,
            viewportRects: [],
            pdfRects: [],
          }],
        },
      };
    }
    const v1 = buildV1ReflowBlockSelection(selection, text);
    if (v1) return v1;
    return {
      text,
      context: {
        type: "pdf",
        documentId,
        fingerprint: pdfSourceIdentity?.fingerprint,
        source: "native",
        pages: [{
          pageNumber: pageNumberRef.current || 1,
          viewportRects: [],
          pdfRects: [],
        }],
      },
    };
  }, [buildV1ReflowBlockSelection, canonicalPipelineActive, canonicalPages, documentId, pdfSourceIdentity?.fingerprint]);

  const handleReflowSelection = useCallback(() => {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (!text || !selection?.rangeCount || selection.isCollapsed) {
      onSelectionChange?.("", null);
      return;
    }
    const result = buildReflowSelectionContext();
    if (result) {
      onSelectionChange?.(result.text, result.context);
    } else {
      onSelectionChange?.("", null);
    }
  }, [buildReflowSelectionContext, onSelectionChange]);

  const handleMobileSurfaceClick = useCallback((event: React.MouseEvent) => {
    if (!isPhone || event.target instanceof Element && event.target.closest("button,a,input,select,textarea,[role=dialog]")) return;
    if (window.getSelection()?.toString().trim()) return;
    setMobileChromeVisible((visible) => !visible);
  }, [isPhone]);

  const handleViewOriginalBlock = useCallback((block: PdfReflowBlock) => {
    modeOverriddenRef.current = true;
    setMobilePdfMode("fixed");
    onPageChange?.(block.source.pageNumber);
  }, [onPageChange]);

  const handleViewOriginalCanonicalBlock = useCallback((block: PdfCanonicalBlock) => {
    modeOverriddenRef.current = true;
    setMobilePdfMode("fixed");
    onPageChange?.(block.pageNumber);
  }, [onPageChange]);

  // OCR / graphical fallback for scanned pages (tasks 7.3–7.5): the
  // degradation ladder never leaves a page unreadable.
  const handleCanonicalOcr = useCallback(async (page: PdfCanonicalPage) => {
    if (!pdf || !pdfSourceIdentity) return;
    const result = await ocrCanonicalPage({
      pdf,
      pageNumber: page.pageNumber,
      context: {
        documentId,
        sourceIdentity: pdfSourceIdentity.identity,
        schemaVersion: PDF_CANONICAL_SCHEMA_VERSION,
        engineVersion: PDF_CANONICAL_ENGINE_VERSION,
      },
    });
    if (result && loadedPdfRef.current === pdf) {
      setCanonicalPages((prev) => new Map(prev).set(page.pageNumber, result));
      // V2: OCR replaces the page's word-span DOM under any live selection.
      onSelectionContextInvalidated?.("ocr-page-replaced");
    }
  }, [documentId, pdf, pdfSourceIdentity, onSelectionContextInvalidated]);

  const handleCanonicalGraphicalFallback = useCallback(async (page: PdfCanonicalPage) => {
    if (!pdf || !pdfSourceIdentity) return;
    const result = await graphicalFallbackPage({
      pdf,
      pageNumber: page.pageNumber,
      context: {
        documentId,
        sourceIdentity: pdfSourceIdentity.identity,
        schemaVersion: PDF_CANONICAL_SCHEMA_VERSION,
        engineVersion: PDF_CANONICAL_ENGINE_VERSION,
      },
    });
    if (result && loadedPdfRef.current === pdf) {
      setCanonicalPages((prev) => new Map(prev).set(page.pageNumber, result));
    }
  }, [documentId, pdf, pdfSourceIdentity]);

  // Identity-stable pass-throughs so the memoized reflow page sections skip
  // re-rendering when these reach the renderer as props.
  const handleCanonicalOcrRequest = useCallback(
    (page: PdfCanonicalPage) => { void handleCanonicalOcr(page); },
    [handleCanonicalOcr],
  );
  const handleCanonicalGraphicalFallbackRequest = useCallback(
    (page: PdfCanonicalPage) => { void handleCanonicalGraphicalFallback(page); },
    [handleCanonicalGraphicalFallback],
  );
  // Sorted once per analysis update, not per host render — a fresh array here
  // re-renders every memoized page section on each scroll/state update.
  const canonicalReflowPages = useMemo(
    () => [...canonicalPages.values()].sort((a, b) => a.pageNumber - b.pageNumber),
    [canonicalPages],
  );

  const claimRestoreRequest = useCallback((requestId: number | undefined) => {
    if (requestId !== undefined && requestId > 0 && claimedRestoreRequestRef.current !== requestId) {
      claimedRestoreRequestRef.current = requestId;
      navigationOwnerRef.current.beginToc();
      pendingNavRef.current = null;
      activeNavTokenRef.current = null;
      latestTocRequestTokenRef.current = null;
      userScrollLockoutUntilRef.current = 0;
      userScrolledDuringRestoreRef.current = false;
    }
    return navigationOwnerRef.current.ticket;
  }, []);

  const scrollReflowToPage = useCallback((targetPage: number, behavior: ScrollBehavior = "smooth") => {
    const container = scrollContainerRef.current;
    const section = container?.querySelector<HTMLElement>(`[data-pdf-reflow-page="${targetPage}"]`);
    if (!section) return false;
    section.scrollIntoView({ block: "start", behavior });
    onPageChange?.(targetPage);
    return true;
  }, [onPageChange]);

  useEffect(() => {
    const owner = navigationOwnerRef.current;
    if (mobilePdfMode !== "reflow" || !restoreState) return;
    const explicit = (restoreRequestId ?? 0) > 0;
    if (!explicit && !owner.canRestore) return;
    const ticket = claimRestoreRequest(restoreRequestId);
    if (userScrolledDuringRestoreRef.current) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const canonical = restoreState.pdfAnchor ? resolveCanonicalAnchor(canonicalPages, restoreState.pdfAnchor) : null;
    const prototype = restoreState.pdfAnchor && !canonical && reflowDocument ? resolveReflowBlock(reflowDocument, restoreState.pdfAnchor) : null;
    const blockId = canonical?.block.id ?? prototype?.id;
    if (restoreState.pdfAnchor && !blockId) return; // analysis readiness reruns
    const target = blockId
      ? Array.from(container.querySelectorAll<HTMLElement>("[data-pdf-reflow-block]")).find((element) => element.dataset.pdfReflowBlock === blockId)
      : container.querySelector<HTMLElement>(`[data-pdf-reflow-page="${restoreState.pageNumber}"]`);
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      if (!owner.owns(ticket) || (!explicit && !owner.canRestore)) return;
      const top = Math.max(0, Math.min(container.scrollHeight - container.clientHeight,
        container.scrollTop + target.getBoundingClientRect().top - container.getBoundingClientRect().top - 16));
      isProgrammaticScrollRef.current = true;
      container.scrollTo({ top, behavior: "auto" });
      if (Math.abs(container.scrollTop - top) > 2) return;
      owner.settle(ticket);
      isProgrammaticScrollRef.current = false;
      onInitialRestoreComplete?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [mobilePdfMode, canonicalPages, reflowDocument, restoreState, restoreRequestId, onInitialRestoreComplete, claimRestoreRequest]);

  useEffect(() => {
    if (mobilePdfMode !== "reflow" || !highlightPageNumber) return;
    const quote = (highlightTextQuote || highlightQuery || "").trim().toLocaleLowerCase();
    const block = quote
      ? reflowDocument?.pages[highlightPageNumber]?.blocks.find((candidate) => candidate.text.toLocaleLowerCase().includes(quote))
      : undefined;
    if (block) {
      setReflowSearchBlockId(block.id);
      requestAnimationFrame(() => document.getElementById(block.id)?.scrollIntoView({ block: "center", behavior: "smooth" }));
    } else {
      scrollReflowToPage(highlightPageNumber);
    }
  }, [highlightPageNumber, highlightQuery, highlightTextQuote, mobilePdfMode, reflowDocument, scrollReflowToPage]);

  useEffect(() => {
    if (mobilePdfMode !== "reflow" || !searchQuery?.trim()) {
      setReflowSearchBlockId(null);
      return;
    }
    // Canonical (v2) search (task 8.2): matches carry word ids and render in
    // the reflow view; the fixed view keeps its own text-layer search.
    if (canonicalPipelineActive && canonicalPages.size > 0) {
      const query = searchQuery.trim().toLocaleLowerCase();
      const matches = [...canonicalPages.values()]
        .sort((a, b) => a.pageNumber - b.pageNumber)
        .flatMap((page) =>
          page.blocks
            .filter((block) => block.text.toLocaleLowerCase().includes(query)
              || (block.altText ?? "").toLocaleLowerCase().includes(query))
            .map((block) => ({ id: block.id, wordIds: block.wordIds })),
        );
      const targetIndex = Math.max(0, Math.min(matches.length - 1, searchNavigationRequest?.targetIndex ?? 0));
      const target = matches[targetIndex];
      setReflowSearchBlockId(target?.id ?? null);
      onSearchResultsChange?.({
        query: searchQuery,
        totalMatches: matches.length,
        activeMatchIndex: target ? targetIndex : -1,
        isSearchable: true,
        status: "ready",
      });
      if (target) requestAnimationFrame(() => document.getElementById(target.id)?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }
    if (!reflowDocument) {
      setReflowSearchBlockId(null);
      return;
    }
    const query = searchQuery.trim().toLocaleLowerCase();
    const matches = Object.values(reflowDocument.pages)
      .sort((a, b) => a.pageNumber - b.pageNumber)
      .flatMap((page) => page.blocks.filter((block) => block.text.toLocaleLowerCase().includes(query)));
    const targetIndex = Math.max(0, Math.min(matches.length - 1, searchNavigationRequest?.targetIndex ?? 0));
    const target = matches[targetIndex];
    setReflowSearchBlockId(target?.id ?? null);
    onSearchResultsChange?.({
      query: searchQuery,
      totalMatches: matches.length,
      activeMatchIndex: target ? targetIndex : -1,
      isSearchable: true,
      status: "ready",
    });
    if (target) requestAnimationFrame(() => document.getElementById(target.id)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }, [canonicalPages, canonicalPipelineActive, mobilePdfMode, onSearchResultsChange, reflowDocument, searchNavigationRequest?.requestId, searchNavigationRequest?.targetIndex, searchQuery]);

  const handleRequestPageOcr = useCallback(async (reflowPage: import("./pdfReflowTypes").PdfReflowPage) => {
    if (!pdf || !reflowDocument) return;
    setReaderState((state) => reducePdfReaderState(state, { type: "START_OCR" }));
    const pageProxy = await pdf.getPage(reflowPage.pageNumber);
    const recognized = await reflowOcrRef.current.recognize(
      pageProxy,
      reflowPage.pageNumber,
      useSettingsStore.getState().settings.documents.ocr.language || "eng",
      (update) => {
        setPageOcrUpdate(update);
        diagnosticsRef.current.update({ ocrState: update.state === "low-confidence" ? "ready" : update.state });
      },
    );
    if (recognized) {
      const next = await reflowCacheRef.current.putPage(reflowDocument, recognized);
      setReflowDocument(next);
      setReaderState((state) => reducePdfReaderState(state, { type: "PARTIAL_REFLOW" }));
    } else {
      setReaderState((state) => reducePdfReaderState(state, { type: "READY" }));
    }
  }, [pdf, reflowDocument]);

  useEffect(() => {
    publishTextSelectionCapability(pageTextSelectionAvailabilityRef.current);
  }, [numPages, pageNumber, publishTextSelectionCapability]);

  // Update rendered page window around the current page.
  useEffect(() => {
    if (!pdf || numPages <= 0) return;
    const buffer = 2;
    const startPage = metadata?.chunkStartPage ?? 1;
    const endPage = metadata?.chunkEndPage ?? numPages;
    const start = Math.max(startPage, pageNumber - buffer);
    const end = Math.min(endPage, pageNumber + buffer);
    const current = renderedPageRangeRef.current;
    if (current.start === start && current.end === end) return;
    setRenderedPageRange({ start, end });
  }, [pdf, numPages, pageNumber, metadata]);

  // Store documentId in ref for use in callbacks
  useEffect(() => {
    docIdRef.current = documentId;
  }, [documentId]);

  // Save reading position to localStorage and backend
  const saveReadingPosition = useCallback(async (position: DocumentPosition) => {
    const docId = docIdRef.current;
    if (!docId) return;

    // Avoid redundant saves
    const lastSaved = lastSavedPositionRef.current;
    if (lastSaved && JSON.stringify(lastSaved) === JSON.stringify(position)) {
      return;
    }

    // The harness treats an in-flight position persistence as non-quiescent
    // (memoryScenario/activity.ts); a runtime-gated no-op otherwise.
    markBusy(true);
    try {
      console.log("[PDFViewer] Saving reading position:", { docId, position });

      // Save to localStorage as backup
      localStorage.setItem(`pdf-position-${docId}`, JSON.stringify(position));

      // Save to backend
      try {
        await saveDocumentPosition(docId, position);
        
        // Also update document progress if it's a page position
        if (position.type === 'page') {
          await updateDocumentProgressAuto(docId, position.page, null, null);
        }
        
        lastSavedPositionRef.current = position;
      } catch (err) {
        console.warn("[PDFViewer] Failed to save position to backend:", err);
      }
    } finally {
      markBusy(false);
    }
  }, []);

  // Debounced save for scroll events
  useSessionCheckpoint(async () => {
    if (lastPositionRef.current) await saveReadingPosition(lastPositionRef.current);
  });

  const debouncedSavePosition = useCallback((position: DocumentPosition) => {
    lastPositionRef.current = position;
    if (positionSaveTimeoutRef.current) {
      clearTimeout(positionSaveTimeoutRef.current);
    }
    positionSaveTimeoutRef.current = setTimeout(() => {
      saveReadingPosition(position);
    }, 500);
  }, [saveReadingPosition]);

  // Load reading position from backend or localStorage
  const loadReadingPosition = useCallback(async (): Promise<DocumentPosition | null> => {
    const docId = docIdRef.current;
    if (!docId) return null;

    // Try backend first
    try {
      const remotePosition = await getDocumentPosition(docId);
      if (remotePosition) {
        console.log("[PDFViewer] Loaded position from backend:", remotePosition);
        return remotePosition;
      }
    } catch (err) {
      console.warn("[PDFViewer] Failed to load position from backend:", err);
    }

    // Fall back to localStorage
    const localData = localStorage.getItem(`pdf-position-${docId}`);
    if (localData) {
      try {
        const position = JSON.parse(localData) as DocumentPosition;
        console.log("[PDFViewer] Loaded position from localStorage:", position);
        return position;
      } catch (e) {
        console.warn("[PDFViewer] Failed to parse localStorage position:", e);
      }
    }

    // Try legacy format (just page number stored in document)
    try {
      const doc = await getDocumentAuto(docId);
      if (doc?.current_page && doc.current_page > 1) {
        console.log("[PDFViewer] Using legacy current_page from document:", doc.current_page);
        return pagePosition(doc.current_page);
      }
    } catch (err) {
      console.warn("[PDFViewer] Failed to load document data:", err);
    }

    return null;
  }, []);

  useEffect(() => {
    navigationOwnerRef.current = new ReaderNavigationOwner();
    standaloneRestoreStartedRef.current = false;
    claimedRestoreRequestRef.current = null;
    pendingNavRef.current = null;
    activeNavTokenRef.current = null;
    latestTocRequestTokenRef.current = null;
    pageHeightCacheRef.current.clear();
    userScrollLockoutUntilRef.current = 0;
    const owner = navigationOwnerRef.current;
    return () => {
      owner.userScroll();
      activeNavTokenRef.current = null;
      latestTocRequestTokenRef.current = null;
      pendingNavRef.current = null;
    };
  }, [pdf]);

  // Standalone viewer fallback. DocumentViewer explicitly owns saved-state
  // loading when present, so clearing its restoreState never starts this path.
  useEffect(() => {
    if (!pdf || numPages === 0 || parentOwnsRestoration || restoreState || standaloneRestoreStartedRef.current) return;
    standaloneRestoreStartedRef.current = true;
    const owner = navigationOwnerRef.current;
    const ticket = owner.ticket;
    let cancelled = false;
    let frame = 0;
    const valid = () => !cancelled && owner.owns(ticket) && owner.canRestore;
    void (async () => {
      isRestoringPositionRef.current = true;
      const position = await loadReadingPosition();
      if (!valid()) return;
      if (!position) { owner.settle(ticket); isRestoringPositionRef.current = false; return; }
      const targetPage = position.type === "page" ? Math.max(1, Math.min(position.page, numPages)) : null;
      if (targetPage !== null) onPageChangeRef.current?.(targetPage);
      const attempt = () => {
        if (!valid()) return;
        const container = scrollContainerRef.current;
        if (!container) return;
        let top: number;
        if (position.type === "page") {
          const page = pageContainerRefs.current[targetPage! - 1];
          if (!page || !pageViewportRefs.current[targetPage! - 1] || page.offsetHeight <= 0) return;
          top = page.offsetTop + page.offsetHeight * (position.offset ?? 0);
        } else if (position.type === "scroll") {
          top = position.percent / 100 * Math.max(0, container.scrollHeight - container.clientHeight);
        } else { owner.settle(ticket); isRestoringPositionRef.current = false; return; }
        top = Math.min(Math.max(0, top), Math.max(0, container.scrollHeight - container.clientHeight));
        isProgrammaticScrollRef.current = true;
        container.scrollTop = top;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (!valid() || Math.abs(container.scrollTop - top) > 2) return;
          owner.settle(ticket);
          isProgrammaticScrollRef.current = false;
          isRestoringPositionRef.current = false;
        });
      };
      initialRestoreAttemptRef.current = attempt;
      attempt();
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      initialRestoreAttemptRef.current = null;
    };
    // One request per loaded PDF. Prop changes must not restart stored progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, numPages, parentOwnsRestoration, loadReadingPosition]);

  // Cleanup on unmount: cancel all render tasks, text layers, highlights, and timeouts.
  useEffect(() => {
    return () => {
      if (positionSaveTimeoutRef.current) {
        clearTimeout(positionSaveTimeoutRef.current);
        if (lastPositionRef.current) {
          void saveReadingPosition(lastPositionRef.current);
        }
      }
        // Note: per-page PDFPageView teardown (canvas + text layer cancel/destroy)
      // is handled by each PdfPageViewWrapper's own effect cleanup when React
      // unmounts it. No manual cancel loop is needed here.
    };
  }, [saveReadingPosition]);

  useEffect(() => {
    if (!pdf || numPages <= 0) return;
    // Any zoom change invalidates previous renders (especially fit-width/page).
    renderedPagesRef.current.clear();
    recomputePageOffsets();
  }, [scale, zoomMode, numPages, pdf]);

  // ── Rendered-page tracking ──────────────────────────────────────────────
  // Pages are now rendered declaratively by PdfPageViewWrapper components in
  // the JSX below (keyed by page number, mounted for the current rendered
  // range). This effect just syncs the range ref and signals onPagesRendered
  // once the window is covered.
  useEffect(() => {
    if (!pdf || numPages <= 0) return;
    renderedPageRangeRef.current = renderedPageRange;
    onPagesRendered?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, numPages, renderedPageRange, scale, zoomMode]);

  const onTextWindowChangeRef = useRef(onTextWindowChange);
  onTextWindowChangeRef.current = onTextWindowChange;
  const publishesTextWindow = Boolean(onTextWindowChange);
  useEffect(() => {
    if (!pdf || loadedPdfRef.current !== pdf || !publishesTextWindow) return;

    const start = Math.max(1, pageNumber - contextPageWindow);
    const end = Math.min(pdf.numPages, pageNumber + contextPageWindow);
    let cancelled = false;
    const canonicalBody = (page: number) => {
      const model = canonicalPipelineActive ? canonicalPages.get(page) : undefined;
      const ordered = model?.state === "ready"
        ? model.blocks.filter((block) => block.role === "body").sort((a, b) => a.readingOrder - b.readingOrder)
        : [];
      const text = ordered.map((block) => block.text || block.altText || "").filter(Boolean).join("\n\n");
      return { ordered, text };
    };
    const source = {
      documentId,
      version: [pdfSourceIdentity?.identity, ...(pdf.fingerprints ?? [])].filter(Boolean).join(":"),
      pageCount: pdf.numPages,
      isCurrent: () => loadedPdfRef.current === pdf,
      loadPageText: async (page: number) => {
        if (loadedPdfRef.current !== pdf || !Number.isSafeInteger(page) || page < 1 || page > pdf.numPages) {
          return "";
        }
        return canonicalBody(page).text || extractPdfPageText(pdf, page);
      },
    };
    const updateWindow = () => {
      if (cancelled) return;
      const speechPages: PdfSpeechPage[] = [];
      for (let page = start; page <= end; page += 1) {
        const { ordered, text: canonicalText } = canonicalBody(page);
        const text = canonicalText || textCacheRef.current.get(page);
        if (!text?.trim()) continue;
        speechPages.push({
          pageNumber: page,
          text,
          words: canonicalText ? buildPageWordTable(ordered, text) : [],
        });
      }
      const text = speechPages.map((page) => `<page number="${page.pageNumber}"/>${page.text}`).join("\n\n");
      onTextWindowChangeRef.current?.(text, speechPages, {
        documentId,
        activePage: pageNumber,
        activePageText: speechPages.find((page) => page.pageNumber === pageNumber)?.text,
        source,
      });
    };

    updateWindow();
    for (let page = start; page <= end; page += 1) {
      if (!textCacheRef.current.has(page)) {
        void extractPdfPageText(pdf, page).then((text) => { if (text) updateWindow(); });
      }
    }
    return () => { cancelled = true; };
  }, [canonicalPages, canonicalPipelineActive, contextPageWindow, documentId, extractPdfPageText, pageNumber, pdf, pdfSourceIdentity, publishesTextWindow]);

  useEffect(() => {
    searchQueryRef.current = searchQuery?.trim() ?? "";
    const requestToken = ++searchRequestTokenRef.current;
    const navigationTicket = navigationOwnerRef.current.ticket;

    if (!pdf || numPages <= 0) {
      searchResultsRef.current = [];
      pageSearchMatchesRef.current = new Map();
      activeSearchMatchIndexRef.current = -1;
      pendingSearchScrollRef.current = null;
      searchStatusRef.current = "idle";
      isSearchableRef.current = true;
      publishSearchResults({
        query: searchQueryRef.current,
        totalMatches: 0,
        activeMatchIndex: -1,
        isSearchable: true,
        status: "idle",
      });
      reapplyVisibleTextLayerHighlights();
      return;
    }

    if (!searchQueryRef.current) {
      searchResultsRef.current = [];
      pageSearchMatchesRef.current = new Map();
      activeSearchMatchIndexRef.current = -1;
      pendingSearchScrollRef.current = null;
      searchStatusRef.current = "idle";
      isSearchableRef.current = true;
      publishSearchResults({
        query: "",
        totalMatches: 0,
        activeMatchIndex: -1,
        isSearchable: true,
        status: "idle",
      });
      reapplyVisibleTextLayerHighlights();
      return;
    }

    const queryPattern = getSearchHighlightPattern(searchQueryRef.current);
    searchStatusRef.current = "searching";
    publishSearchResults({
      query: searchQueryRef.current,
      totalMatches: searchResultsRef.current.length,
      activeMatchIndex: activeSearchMatchIndexRef.current,
      isSearchable: isSearchableRef.current,
      status: "searching",
    });

    const run = async () => {
      const nextResults: PdfSearchMatch[] = [];
      const matchesByPage = new Map<number, PdfSearchMatch[]>();
      let anySearchableText = false;

      for (let page = effectiveStartPage; page <= effectiveEndPage; page += 1) {
        const text = await extractPdfPageText(pdf, page);
        if (requestToken !== searchRequestTokenRef.current) {
          return;
        }
        if (text) {
          anySearchableText = true;
        }
        if (!text || !queryPattern) {
          continue;
        }

        const pageMatches: PdfSearchMatch[] = [];
        let match: RegExpExecArray | null;
        while ((match = queryPattern.exec(text)) !== null) {
          const result: PdfSearchMatch = {
            pageNumber: page,
            pageMatchIndex: pageMatches.length,
            globalIndex: nextResults.length,
          };
          pageMatches.push(result);
          nextResults.push(result);
          if (match[0].length === 0) {
            queryPattern.lastIndex += 1;
          }
        }
        queryPattern.lastIndex = 0;
        if (pageMatches.length > 0) {
          matchesByPage.set(page, pageMatches);
        }
      }

      if (requestToken !== searchRequestTokenRef.current) {
        return;
      }

      searchResultsRef.current = nextResults;
      pageSearchMatchesRef.current = matchesByPage;
      isSearchableRef.current = anySearchableText;
      searchStatusRef.current = anySearchableText ? "ready" : "unavailable";

      const nextActiveIndex = nextResults.length > 0 ? 0 : -1;
      activeSearchMatchIndexRef.current = nextActiveIndex;
      pendingSearchScrollRef.current = nextActiveIndex >= 0 && navigationOwnerRef.current.owns(navigationTicket) ? nextActiveIndex : null;

      publishSearchResults({
        query: searchQueryRef.current,
        totalMatches: nextResults.length,
        activeMatchIndex: nextActiveIndex,
        isSearchable: anySearchableText,
        status: searchStatusRef.current,
      });
      reapplyVisibleTextLayerHighlights();

      if (nextActiveIndex >= 0 && navigationOwnerRef.current.owns(navigationTicket)) {
        focusSearchMatch(nextActiveIndex);
      }
    };

    void run();
  }, [
    extractPdfPageText,
    focusSearchMatch,
    getSearchHighlightPattern,
    numPages,
    pdf,
    publishSearchResults,
    reapplyVisibleTextLayerHighlights,
    searchQuery,
    effectiveStartPage,
    effectiveEndPage,
  ]);

  useEffect(() => {
    if (!searchNavigationRequest) return;
    if (lastProcessedSearchNavRequestRef.current === searchNavigationRequest.requestId) return;
    lastProcessedSearchNavRequestRef.current = searchNavigationRequest.requestId;

    if (searchResultsRef.current.length === 0) {
      publishSearchResults({ activeMatchIndex: -1 });
      return;
    }

    const currentIndex = activeSearchMatchIndexRef.current >= 0 ? activeSearchMatchIndexRef.current : 0;
    if (typeof searchNavigationRequest.targetIndex === "number") {
      focusSearchMatch(searchNavigationRequest.targetIndex);
      return;
    }

    if (searchNavigationRequest.direction === "previous") {
      focusSearchMatch((currentIndex - 1 + searchResultsRef.current.length) % searchResultsRef.current.length);
      return;
    }

    focusSearchMatch((currentIndex + 1) % searchResultsRef.current.length);
  }, [focusSearchMatch, publishSearchResults, searchNavigationRequest]);

  // Preserve the live source point when fit geometry changes. A percentage
  // snapshot of the whole virtual document is not a stable reading anchor.
  applyResizeAnchorRef.current = () => {
    const anchor = pendingResizeAnchorRef.current;
    const container = scrollContainerRef.current;
    if (!anchor || !container?.clientWidth || !container.clientHeight) return;
    if (!navigationOwnerRef.current.owns(anchor.ticket) || activeNavTokenRef.current !== null) {
      pendingResizeAnchorRef.current = null;
      return;
    }
    const page = pageContainerRefs.current[anchor.page - 1];
    const viewport = pageViewportRefs.current[anchor.page - 1];
    if (!page || !viewport) return;
    const [x, y] = viewport.convertToViewportPoint(anchor.x, anchor.y);
    container.scrollTop = Math.max(0, Math.min(container.scrollHeight - container.clientHeight, page.offsetTop + y));
    container.scrollLeft = Math.max(0, Math.min(container.scrollWidth - container.clientWidth, page.offsetLeft + x));
    pendingResizeAnchorRef.current = null;
  };
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !pdf) return;
    let frame = 0;
    let lastWidth = container.clientWidth;
    let lastHeight = container.clientHeight;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (width <= 0 || height <= 0 || (width === lastWidth && height === lastHeight)) return;
        lastWidth = width; lastHeight = height;
        if (zoomMode !== "fit-width" && zoomMode !== "fit-page") return;
        if (!navigationOwnerRef.current.canRestore && activeNavTokenRef.current === null && mobilePdfMode === "fixed") {
          const currentPage = pageNumberRef.current;
          const page = pageContainerRefs.current[currentPage - 1];
          const viewport = pageViewportRefs.current[currentPage - 1];
          if (page && viewport) {
            const [x, y] = viewport.convertToPdfPoint(container.scrollLeft - page.offsetLeft, container.scrollTop - page.offsetTop);
            pendingResizeAnchorRef.current = { ticket: navigationOwnerRef.current.ticket, page: currentPage, x, y };
          }
        }
        resizeNonceRef.current += 1;
        setResizeNonce(resizeNonceRef.current);
      });
    });
    observer.observe(container);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [pdf, zoomMode, mobilePdfMode]);

  const buildPdfSelectionContext = useCallback((): PdfSelectionContext | null => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;

    const textLayers = textLayerRootsRef.current.filter(Boolean) as HTMLDivElement[];
    if (textLayers.length === 0) return null;
    if (!selectionAnchorsInTextLayers(selection, textLayers)) return null;
    if (!selectionIntersectsTextLayers(selection, textLayers)) return null;

    const text = selection.toString().trim();
    if (!text) return null;

    const range = selection.getRangeAt(0);
    const rects = Array.from(range.getClientRects())
      .filter((rect) => rect.width > 0 && rect.height > 0);

    if (rects.length === 0) return null;

    const pages = new Map<number, { pageNumber: number; viewportRects: ViewportRect[]; pdfRects: PdfRect[] }>();

    rects.forEach((rect) => {
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      for (let i = 0; i < pageContainerRefs.current.length; i += 1) {
        const pageEl = pageContainerRefs.current[i];
        const viewport = pageViewportRefs.current[i];
        if (!pageEl || !viewport) continue;
        const bounds = pageEl.getBoundingClientRect();
        if (centerX < bounds.left || centerX > bounds.right || centerY < bounds.top || centerY > bounds.bottom) {
          continue;
        }

        const viewportRect = {
          left: rect.left - bounds.left,
          top: rect.top - bounds.top,
          width: rect.width,
          height: rect.height,
        };
        const [x1, y1] = viewport.convertToPdfPoint(viewportRect.left, viewportRect.top);
        const [x2, y2] = viewport.convertToPdfPoint(
          viewportRect.left + viewportRect.width,
          viewportRect.top + viewportRect.height
        );
        const pdfRect = { x1, y1, x2, y2 };

        const pageNumber = i + 1;
        if (!pages.has(pageNumber)) {
          pages.set(pageNumber, { pageNumber, viewportRects: [], pdfRects: [] });
        }
        pages.get(pageNumber)?.viewportRects.push(viewportRect);
        pages.get(pageNumber)?.pdfRects.push(pdfRect);
        break;
      }
    });

    if (pages.size === 0) return null;

    return {
      type: "pdf",
      documentId,
      fingerprint: (pdf as any)?.fingerprint ?? null,
      source: "native",
      pages: Array.from(pages.values()).sort((a, b) => a.pageNumber - b.pageNumber),
    };
  }, [documentId, pdf]);

  useEffect(() => {
    if (!pdf || numPages <= 0) { onVimRuntimeChangeRef.current?.(null); return; }
    const runtime: PdfVimRuntime = {
      documentId,
      pageCount: numPages,
      currentPageNumber: () => pageNumberRef.current,
      loadPageText: async (targetPage, signal) => {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        const page = await pdf.getPage(targetPage);
        const content = await page.getTextContent();
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        return content.items.filter((item) => "str" in item).map((raw) => {
          const item = raw as any;
          return ({
          str: item.str,
          transform: item.transform,
          width: item.width,
          height: item.height,
          hasEOL: item.hasEOL,
          });
        });
      },
      revealPage: async (targetPage, signal) => {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        beginExplicitNavigation();
        const start = Math.max(metadata?.chunkStartPage ?? 1, targetPage - 2);
        const end = Math.min(metadata?.chunkEndPage ?? numPages, targetPage + 2);
        setRenderedPageRange({ start, end });
        onPageChangeRef.current?.(targetPage);
        for (let attempt = 0; attempt < 20; attempt += 1) {
          if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
          const reflowPage = scrollContainerRef.current?.querySelector(`[data-pdf-reflow-page="${targetPage}"]`);
          if (reflowPage) { reflowPage.scrollIntoView({ block: "start", behavior: "instant" }); return; }
          const pageElement = pageContainerRefs.current[targetPage - 1];
          if (pageElement?.isConnected) { pageElement.scrollIntoView({ block: "center", behavior: "instant" }); return; }
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
      },
      textLayer: (targetPage) => scrollContainerRef.current?.querySelector<HTMLElement>(
        `[data-pdf-reflow-page="${targetPage}"]`,
      ) ?? textLayerRootsRef.current[targetPage - 1],
      pageSelectionContext: (targetPage, range) => {
        const pageElement = pageContainerRefs.current[targetPage - 1];
        const viewport = pageViewportRefs.current[targetPage - 1];
        if (!pageElement || !viewport) return null;
        const bounds = pageElement.getBoundingClientRect();
        const viewportRects: ViewportRect[] = [];
        const pdfRects: PdfRect[] = [];
        for (const rect of Array.from(range.getClientRects())) {
          if (rect.width <= 0 || rect.height <= 0) continue;
          const local = { left: rect.left - bounds.left, top: rect.top - bounds.top, width: rect.width, height: rect.height };
          const [x1, y1] = viewport.convertToPdfPoint(local.left, local.top);
          const [x2, y2] = viewport.convertToPdfPoint(local.left + local.width, local.top + local.height);
          viewportRects.push(local); pdfRects.push({ x1, y1, x2, y2 });
        }
        return { pageNumber: targetPage, viewportRects, pdfRects };
      },
      subscribe: (listener) => { vimRuntimeListenersRef.current.add(listener); return () => vimRuntimeListenersRef.current.delete(listener); },
    };
    onVimRuntimeChangeRef.current?.(runtime);
    return () => { onVimRuntimeChangeRef.current?.(null); };
  }, [beginExplicitNavigation, documentId, metadata?.chunkEndPage, metadata?.chunkStartPage, numPages, pdf]);

  useEffect(() => {
    if (mobilePdfMode !== "reflow") return;
    vimRuntimeListenersRef.current.forEach((listener) => listener({ kind: "geometry" }));
  }, [canonicalPages, mobilePdfMode]);

  // Mirror fixed/reflow mode and OCR flow state in refs for event-time readers.
  const mobilePdfModeRef = useRef(mobilePdfMode);
  mobilePdfModeRef.current = mobilePdfMode;
  const ocrFlowStateRef = useRef(ocr.flowState);
  ocrFlowStateRef.current = ocr.flowState;

  // Selection persistence (SumatraPDF-style geometric character selection +
  // committed overlay, with native DOM fallback for touch/unindexed pages).
  useEffect(() => {
    if (!onSelectionChange || !isReaderActive) return;

    // Resolve a client point (clientX, clientY) to a caret position on the
    // nearest rendered PDF page that has a built character layout.
    const hitTestClientPoint = (
      clientX: number,
      clientY: number,
      requireInsidePage: boolean,
    ): PdfCaretPosition | null => {
      let bestPageNum = -1;
      let bestDist = Infinity;

      for (let i = 0; i < pageContainerRefs.current.length; i += 1) {
        const pageEl = pageContainerRefs.current[i];
        const viewport = pageViewportRefs.current[i];
        const pageNum = i + 1;
        const layout = pageCharLayoutsRef.current.get(pageNum);
        if (!pageEl || !viewport || !layout || layout.chars.length === 0) continue;

        const bounds = pageEl.getBoundingClientRect();
        if (bounds.width <= 0 || bounds.height <= 0) continue;

        if (requireInsidePage) {
          if (
            clientX < bounds.left ||
            clientX > bounds.right ||
            clientY < bounds.top ||
            clientY > bounds.bottom
          ) {
            continue;
          }
          bestPageNum = pageNum;
          break;
        }

        const dy =
          clientY < bounds.top
            ? bounds.top - clientY
            : clientY > bounds.bottom
              ? clientY - bounds.bottom
              : 0;
        const dx =
          clientX < bounds.left
            ? bounds.left - clientX
            : clientX > bounds.right
              ? clientX - bounds.right
              : 0;
        const dist = dy * 10 + dx;
        if (dist < bestDist) {
          bestDist = dist;
          bestPageNum = pageNum;
        }
      }

      if (bestPageNum < 1) return null;
      const pageEl = pageContainerRefs.current[bestPageNum - 1];
      const viewport = pageViewportRefs.current[bestPageNum - 1];
      const layout = pageCharLayoutsRef.current.get(bestPageNum);
      if (!pageEl || !viewport || !layout) return null;

      const bounds = pageEl.getBoundingClientRect();
      const relX = clientX - bounds.left;
      const relY = clientY - bounds.top;
      const [pdfX, pdfY] = viewport.convertToPdfPoint(relX, relY);
      if (!Number.isFinite(pdfX) || !Number.isFinite(pdfY)) return null;

      return hitTestPdfChar(layout, pdfX, pdfY);
    };

    const buildContextFromGeometric = (
      resolved: NonNullable<ReturnType<typeof resolveGeometricSelection>>,
    ): { context: PdfSelectionContext; popupRect: DOMRect | null } | null => {
      const pages: PdfSelectionContext["pages"] = [];
      let minLeft = Infinity;
      let minTop = Infinity;
      let maxRight = -Infinity;
      let maxBottom = -Infinity;

      for (const page of resolved.pages) {
        const pageIndex = page.pageNumber - 1;
        const pageEl = pageContainerRefs.current[pageIndex];
        const viewport = pageViewportRefs.current[pageIndex];
        if (!pageEl || !viewport) continue;
        const bounds = pageEl.getBoundingClientRect();
        const viewportRects: ViewportRect[] = [];

        for (const pdfRect of page.pdfRects) {
          const [vx1, vy1, vx2, vy2] = viewport.convertToViewportRectangle([
            pdfRect.x1,
            pdfRect.y1,
            pdfRect.x2,
            pdfRect.y2,
          ]);
          const left = Math.min(vx1, vx2);
          const top = Math.min(vy1, vy2);
          const width = Math.abs(vx2 - vx1);
          const height = Math.abs(vy2 - vy1);
          if (!Number.isFinite(left) || !Number.isFinite(top) || width <= 0 || height <= 0) {
            continue;
          }
          viewportRects.push({ left, top, width, height });
          minLeft = Math.min(minLeft, bounds.left + left);
          minTop = Math.min(minTop, bounds.top + top);
          maxRight = Math.max(maxRight, bounds.left + left + width);
          maxBottom = Math.max(maxBottom, bounds.top + top + height);
        }

        if (viewportRects.length > 0) {
          pages.push({
            pageNumber: page.pageNumber,
            viewportRects,
            pdfRects: page.pdfRects,
          });
        }
      }

      if (pages.length === 0) return null;

      const popupRect =
        Number.isFinite(minLeft) && maxRight > minLeft && maxBottom > minTop
          ? new DOMRect(minLeft, minTop, maxRight - minLeft, maxBottom - minTop)
          : null;

      return {
        context: {
          type: "pdf",
          documentId,
          fingerprint: (pdf as any)?.fingerprint ?? null,
          source: "native",
          pages,
        },
        popupRect,
      };
    };

    const commitGeometricSelection = (
      anchor: PdfCaretPosition,
      focus: PdfCaretPosition,
    ): boolean => {
      const resolved = resolveGeometricSelection(pageCharLayoutsRef.current, anchor, focus);
      if (!resolved) return false;
      const built = buildContextFromGeometric(resolved);
      if (!built) return false;

      // Update refs synchronously so a right-click immediately after mouseup
      // always sees the committed selection and never drops it.
      persistedSelectionRef.current = built.context;
      persistedSelectedTextRef.current = resolved.text;
      lastSelectionWasPdfRef.current = true;

      dispatchPersistence({
        type: "commit",
        selection: built.context,
        text: resolved.text,
        rect: built.popupRect,
      });
      onSelectionChange(resolved.text, built.context);
      return true;
    };

    // Fallback commit path for native DOM selection (e.g. touch devices or pages
    // whose geometric char layout has not finished loading yet).
    const commitSelection = async (): Promise<boolean> => {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return false;

      const textLayers = textLayerRootsRef.current.filter(Boolean) as HTMLDivElement[];
      if (
        textLayers.length === 0 ||
        !selectionAnchorsInTextLayers(selection, textLayers) ||
        !selectionIntersectsTextLayers(selection, textLayers)
      ) {
        return false;
      }

      const context = buildPdfSelectionContext();
      if (!context) return false;

      const domText = selection.toString().trim();
      if (!domText) return false;

      let enrichedContext = context;
      let text = domText;
      if (isPdfFeatureEnabled("canonicalPdfModel") && shouldRunCanonicalAnalysis) {
        enrichedContext = await enrichPdfSelectionWithCanonical(context);
        text = enrichedContext.canonical?.text?.trim() || domText;
      }

      persistedSelectionRef.current = enrichedContext;
      persistedSelectedTextRef.current = text;
      lastSelectionWasPdfRef.current = true;
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      dispatchPersistence({ type: "commit", selection: enrichedContext, text, rect });
      onSelectionChange(text, enrichedContext);
      return true;
    };

    const scheduleLiveDragPaint = () => {
      const drag = geomDragRef.current;
      if (!drag || drag.rafId !== null) return;
      drag.rafId = requestAnimationFrame(() => {
        const current = geomDragRef.current;
        if (!current) return;
        current.rafId = null;
        const resolved = resolveGeometricSelection(
          pageCharLayoutsRef.current,
          current.anchor,
          current.focus,
        );
        if (!resolved) {
          setLiveDragRectsByPage(null);
          return;
        }
        const map = new Map<number, PdfRect[]>();
        for (const page of resolved.pages) {
          if (page.pdfRects.length > 0) map.set(page.pageNumber, page.pdfRects);
        }
        setLiveDragRectsByPage(map);
      });
    };

    const handleMouseMove = (e: MouseEvent) => {
      const drag = geomDragRef.current;
      if (!drag) return;
      const nextCaret = hitTestClientPoint(e.clientX, e.clientY, false);
      if (!nextCaret) return;
      if (
        nextCaret.pageNumber === drag.focus.pageNumber &&
        nextCaret.charIndex === drag.focus.charIndex &&
        nextCaret.lineIndex === drag.focus.lineIndex
      ) {
        return;
      }
      drag.focus = nextCaret;
      scheduleLiveDragPaint();
    };

    // Handle mouse up to finalize either an active geometric drag or a native
    // DOM selection fallback.
    const handleMouseUp = (e: MouseEvent) => {
      // Only the primary button finalizes selections. A right-click's mouseup
      // must not re-commit (and re-surface the popup) while the context menu
      // handles the gesture.
      if (e.button !== 0 || e.ctrlKey) return;

      const drag = geomDragRef.current;
      if (drag) {
        if (drag.rafId !== null) cancelAnimationFrame(drag.rafId);
        geomDragRef.current = null;
        setLiveDragRectsByPage(null);
        const committed = commitGeometricSelection(drag.anchor, drag.focus);
        if (!committed && lastSelectionWasPdfRef.current) {
          clearPersistedSelection("outside-page-click");
        }
        return;
      }

      // A mouseup on the selection popup (focus moved to a popup control) can
      // drop the native selection in WKWebView. That is a focus move, NOT a
      // dismissal — the popup's own click handler decides what happens to the
      // selection — so never run the empty-selection clear path for it.
      const releasedOnPopup =
        e.target instanceof Node && selectionPopupHostRef.current?.contains(e.target) === true;
      if (releasedOnPopup || !shouldDismissViewerSelectionForMouseEvent(e)) return;
      setTimeout(() => {
        void commitSelection().then((committed) => {
          if (!committed && lastSelectionWasPdfRef.current) {
            // mouseup landed on an empty/non-PDF selection — drop the old one.
            clearPersistedSelection("outside-page-click");
          }
        });
      }, 0);
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (!shouldDismissViewerSelectionForMouseEvent(e)) return;
      const target = e.target as Node;
      if (!(target instanceof Node)) return;
      if (selectionPopupHostRef.current?.contains(target)) return;

      const scrollContainer = scrollContainerRef.current;
      if (!scrollContainer || !scrollContainer.contains(target)) return;

      // Ignore interactive controls inside overlays (e.g. OCR buttons, links).
      const targetEl = target instanceof Element ? target : target.parentElement;
      if (targetEl?.closest("button, a, input, select, textarea, [role=button], .annotationLayer, .pdf-ocr-overlay")) {
        return;
      }

      // In Fixed mode (with OCR idle), use SumatraPDF-style geometric character
      // selection whenever the clicked page has a built character layout.
      if (mobilePdfModeRef.current === "fixed" && ocrFlowStateRef.current === "idle") {
        const pageEl = targetEl?.closest<HTMLElement>("[data-pdf-page]");
        const pageNum = pageEl ? Number(pageEl.dataset.pageNumber) : NaN;
        const layout = Number.isFinite(pageNum) ? pageCharLayoutsRef.current.get(pageNum) : undefined;
        if (layout && layout.chars.length > 0) {
          const caret = hitTestClientPoint(e.clientX, e.clientY, true);
          if (caret) {
            // Prevent Chromium/WebView2 from starting its buggy DOM selection
            // over absolutely-positioned .textLayer spans & .markedContent.
            e.preventDefault();
            window.getSelection()?.removeAllRanges();

            if (persistedSelectionRef.current) {
              clearPersistedSelection("new-in-page-drag", /* clearNative */ false);
            }

            if (e.detail === 2) {
              const range = wordRangeAtPdfCaret(layout, caret.charIndex);
              if (range && range.end > range.start) {
                const anchor = { pageNumber: caret.pageNumber, charIndex: range.start };
                const focus = { pageNumber: caret.pageNumber, charIndex: range.end };
                geomDragRef.current = { anchor, focus, rafId: null };
                scheduleLiveDragPaint();
                return;
              }
            } else if (e.detail >= 3) {
              const range = paragraphRangeAtPdfCaret(layout, caret.charIndex) ?? lineRangeAtPdfCaret(layout, caret.charIndex);
              if (range && range.end > range.start) {
                const anchor = { pageNumber: caret.pageNumber, charIndex: range.start };
                const focus = { pageNumber: caret.pageNumber, charIndex: range.end };
                geomDragRef.current = { anchor, focus, rafId: null };
                scheduleLiveDragPaint();
                return;
              }
            }

            geomDragRef.current = { anchor: caret, focus: caret, rafId: null };
            return;
          }
        }
      }

      const clickedTextLayer = textLayerRootsRef.current.some(
        (layer) => layer && (layer === target || layer.contains(target)),
      );
      if (clickedTextLayer && persistedSelectionRef.current) {
        clearPersistedSelection("new-in-page-drag", /* clearNative */ false);
        return;
      }
      const hasNativeSelection = Boolean(window.getSelection()?.toString().trim());
      if (!hasNativeSelection) {
        clearPersistedSelection("outside-page-click");
      }
    };

    // Ctrl+C / Cmd+C copies the committed geometric PDF selection cleanly.
    const handleCopy = (e: ClipboardEvent) => {
      const active = document.activeElement;
      if (
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        (active instanceof HTMLElement && active.isContentEditable)
      ) {
        return;
      }
      const nativeText = window.getSelection()?.toString() ?? "";
      if (nativeText.trim().length > 0) return;
      const text = persistedSelectedTextRef.current;
      if (!text) return;
      e.clipboardData?.setData("text/plain", text);
      e.preventDefault();
    };

    // Escape clears a persisted selection (overlay, popup, downstream state).
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!persistedSelectionRef.current) return;
      clearPersistedSelection("escape");
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("copy", handleCopy);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      if (geomDragRef.current?.rafId != null) {
        cancelAnimationFrame(geomDragRef.current.rafId);
      }
      geomDragRef.current = null;
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onSelectionChange, buildPdfSelectionContext, clearPersistedSelection, documentId, isReaderActive, pdf, shouldRunCanonicalAnalysis]);

  // Right-click on a committed selection surfaces the host's shared
  // text-selection context menu (same contract as EPUBViewer). The PDF text
  // layers and the reflow DOM live in the top document, so pointer coords are
  // already in the coordinate space the menu positions itself in. Without a
  // valid selection the platform's default menu passes through untouched.
  useEffect(() => {
    if (!onContextMenu || !isReaderActive) return;

    const handleContextMenu = (e: MouseEvent) => {
      // Android synthesizes contextmenu on long-press text selection; with the
      // selection-interaction controller active the anchored bar + ⋯ overflow
      // own touch menus, so the sheet must not appear mid-gesture. Desktop
      // right-click and explicit secondary clicks on mobile viewports remain allowed.
      if (selectionInteractionV2Ref.current && isMobileShellRef.current && !isSecondaryContextMenuClick(e)) return;
      const target = e.target as Node | null;
      const container = scrollContainerRef.current;
      if (!target || !container || !container.contains(target)) return;

      // Prioritize an active committed selection over underlying saved
      // highlights so right-clicking a new selection always opens the selection
      // menu and never drops the selection.
      let payload = resolvePdfContextMenu({
        clientX: e.clientX,
        clientY: e.clientY,
        reflowSurfaceActive: mobilePdfMode === "reflow" && Boolean(container.querySelector(".pdf-mobile-reflow, .pdf-reflow-content, [data-pdf-reflow-page]")),
        committedSelection: persistedSelectionRef.current,
        committedText: persistedSelectedTextRef.current,
        liveReflowSelection: mobilePdfMode === "reflow" ? buildReflowSelectionContext() : null,
      });
      if (!payload && mobilePdfMode !== "reflow") {
        const liveDomText = window.getSelection()?.toString().trim() ?? "";
        const liveDomContext = liveDomText ? buildPdfSelectionContext() : null;
        if (liveDomText && liveDomContext) {
          payload = {
            x: e.clientX,
            y: e.clientY,
            selectedText: liveDomText,
            selectionContext: liveDomContext,
          };
        }
      }
      if (payload) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onContextMenuRef.current?.(payload);
        return;
      }

      const highlights = persistedHighlightsRef.current;
      const annotations = renderedAnnotationTargetsAtPoint(container, highlights, e.clientX, e.clientY);
      if (annotations.length) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onContextMenuRef.current?.({ x: e.clientX, y: e.clientY, selectedText: "", annotations });
      }
    };

    document.addEventListener("contextmenu", handleContextMenu, { capture: true });
    return () => document.removeEventListener("contextmenu", handleContextMenu, { capture: true });
  }, [onContextMenu, isReaderActive, mobilePdfMode, buildReflowSelectionContext, buildPdfSelectionContext]);

  // A new document (or a fresh pdf.js proxy) invalidates the persisted
  // selection's geometry and page context — clear it. `clearPersistedSelection`
  // is intentionally excluded from the deps: its only dependency is the parent
  // callback, whose identity may change on unrelated re-renders.
  useEffect(() => {
    if (persistedSelectionRef.current) {
      clearPersistedSelection("document-change");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, pdf]);

  // OCR region selection is a new in-page pointer gesture — clear any persisted
  // selection when OCR becomes active so the two never overlap.
  useEffect(() => {
    if (ocr.flowState !== "idle") {
      clearPersistedSelection("new-in-page-drag");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ocr.flowState]);

  // Per-page PDF-space rects of the active drag or persisted selection, for the
  // overlay. Pages without rects (or no committed selection) are simply not
  // painted; committed state survives so scrolling back re-paints them.
  const selectionPdfRectsByPage = useMemo(() => {
    if (liveDragRectsByPage) return liveDragRectsByPage;
    const selection = persistedSelection.selection;
    if (!selection) return null;
    const map = new Map<number, PdfRect[]>();
    for (const page of selection.pages) {
      if (page.pdfRects.length > 0) map.set(page.pageNumber, page.pdfRects);
    }
    return map;
  }, [liveDragRectsByPage, persistedSelection.selection]);

  // Resolve the per-page display scale from the current zoom mode.
  // fit-width / fit-page need the scroll container width/height, so this must
  // run at render time (not in renderPage, which no longer exists). The result
  // is passed as the `scale` prop to each PdfPageViewWrapper.
  const computeActualScale = useCallback(
    (baseViewportWidth: number, baseViewportHeight: number): number => {
      const wrapWidth = (scrollContainerRef.current?.clientWidth ?? baseViewportWidth) - 32;
      const pageWidth = spreadView ? (wrapWidth - PAGE_GAP_PX) / 2 : wrapWidth;
      if (zoomMode === "fit-width") {
        if (pageWidth > 0) return pageWidth / baseViewportWidth;
        return scale;
      }
      if (zoomMode === "fit-page") {
        const scrollContainer = scrollContainerRef.current;
        const containerHeight = (scrollContainer?.clientHeight ?? baseViewportHeight) - 32;
        if (pageWidth > 0 && containerHeight > 0) {
          return Math.min(pageWidth / baseViewportWidth, containerHeight / baseViewportHeight);
        }
        return scale;
      }
      return scale;
    },
    [zoomMode, scale, spreadView],
  );

  // Resolve the display scale for every page from the current zoom mode + the
  // base page size (page 1's scale-1 viewport). Most PDFs have uniform page
  // sizes, so this is a single value applied to all pages. For mixed-size PDFs
  // this is approximate per-page but matches the previous behavior closely
  // enough; PdfPageViewWrapper re-draws each page at its own true viewport.
  // `resizeNonce` is bumped by the ResizeObserver so fit-width/fit-page
  // recomputes when the container resizes (e.g. assistant panel drag).
  const fixedFallbackSize = useMemo(() => {
    return fallbackPageSize && fixedView.rotation % 180 !== 0
      ? { width: fallbackPageSize.height, height: fallbackPageSize.width }
      : fallbackPageSize;
  }, [fallbackPageSize, fixedView.rotation]);
  const resolvedScale = useMemo(() => {
    // Read resizeNonce to recompute on container resize.
    void resizeNonceRef.current;
    const base = fixedFallbackSize;
    if (!base) return scale;
    return computeActualScale(base.width, base.height);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixedFallbackSize, scale, zoomMode, computeActualScale, resizeNonceRef.current]);
  const fallbackPageStyle = useMemo(() => fixedFallbackSize ? {
    minWidth: Math.round(fixedFallbackSize.width * resolvedScale),
    minHeight: Math.round(fixedFallbackSize.height * resolvedScale),
  } : undefined, [fixedFallbackSize, resolvedScale]);
  // pageScales is a sparse array mirroring pageViewportRefs indexing; every
  // entry resolves to resolvedScale (uniform). Kept as an array so the JSX can
  // read `pageScales[index]` uniformly in case per-page scaling is added later.
  const pageScales = useMemo<(number)[]>(() => {
    const arr = new Array(Math.max(0, numPages)).fill(resolvedScale);
    return arr;
  }, [numPages, resolvedScale]);


  const getCurrentPageFromScrollTop = useCallback((scrollTop: number) => {
    if (fixedView.layout === "single") return pageNumber;
    const hit = deriveCurrentPageFromOffsets(pageOffsetsRef.current, numPages, pageNumber, scrollTop, 24);
    const [first, last] = pdfRowBounds(hit, fixedView.layout, effectiveStartPage, effectiveEndPage);
    return pageNumber >= first && pageNumber <= last ? pageNumber : first;
  }, [numPages, pageNumber, fixedView.layout, effectiveStartPage, effectiveEndPage]);

  const completeProgrammaticNavigation = useCallback((token: number) => {
    if (activeNavTokenRef.current !== token) return;
    if (searchHistoryTokenRef.current !== token) {
      settleNavigationHistory(token, pendingNavRef.current?.pageNumber);
    }
    activeNavTokenRef.current = null;
    pendingNavRef.current = null;
    isProgrammaticScrollRef.current = false;
    navigationOwnerRef.current.settle(navigationOwnerRef.current.ticket);
    setNavigationMode("idle", "destination-verified");
    publishNavigationPositionRef.current?.();
    if (navOriginRef.current === "toc") {
      navOriginRef.current = "other";
      onNavigationSettledRef.current?.();
    }
  }, [setNavigationMode, settleNavigationHistory]);

  const applyPendingNavigation = useCallback(() => {
    const pending = pendingNavRef.current;
    const container = scrollContainerRef.current;
    if (!pending || !container || activeNavTokenRef.current !== pending.token) return;
    if (mobilePdfMode === "reflow") return;
    const pageContainer = pageContainerRefs.current[pending.pageNumber - 1];
    const viewport = pageViewportRefs.current[pending.pageNumber - 1];
    // Virtual slots alone are not destinations. Wait for real page geometry.
    if (!pageContainer || !viewport || pageContainer.offsetHeight <= 0) return;
    if (pageViewRotationsRef.current[pending.pageNumber - 1] !== fixedView.rotation) return;
    if (pending.historyLocation && pending.historyLocation.zoomMode !== zoomMode) return;
    const requestedZoom = pending.requestedZoom ?? (pending.historyLocation ? resolvedScale : null);
    if (typeof requestedZoom === "number" && requestedZoom > 0 && Math.abs(viewport.scale - requestedZoom) > 0.001) return;
    const restoredPoint = pending.historyLocation?.mode === "fixed" ? pending.historyLocation.point : undefined;
    const restoredPosition = restoredPoint && viewport.convertToViewportPoint(...restoredPoint);
    const point = restoredPosition
      ? { x: restoredPosition[0], y: restoredPosition[1] }
      : pdfDestinationPoint(pending.destArray, viewport);
    const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
    const top = point.y === null ? container.scrollTop : Math.min(maxTop, Math.max(0, pageContainer.offsetTop + point.y - (restoredPosition ? 0 : 16)));
    const left = point.x === null ? container.scrollLeft : Math.min(Math.max(0, container.scrollWidth - container.clientWidth), Math.max(0, pageContainer.offsetLeft + point.x));
    isProgrammaticScrollRef.current = true;
    container.scrollTo({ top, left, behavior: "auto" });
    // Verify actual arrival on the next layout frame, recomputing coordinates
    // if rendering changed the page geometry. User input clears pending first.
    requestAnimationFrame(() => {
      if (activeNavTokenRef.current !== pending.token) return;
      if (Math.abs(container.scrollTop - top) <= 2 && Math.abs(container.scrollLeft - left) <= 2) {
        completeProgrammaticNavigation(pending.token);
      }
    });
  }, [mobilePdfMode, completeProgrammaticNavigation, fixedView.rotation, resolvedScale, zoomMode]);
  applyPendingNavigationRef.current = applyPendingNavigation;
  useEffect(() => { applyPendingNavigation(); }, [applyPendingNavigation, pageNumber, numPages, navigationRevision, pageGeometryRevision]);

  const processedNavigationRequestRef = useRef<number | null>(null);
  useEffect(() => {
    if (!navigationRequest || processedNavigationRequestRef.current === navigationRequest.id) return;
    processedNavigationRequestRef.current = navigationRequest.id;
    const token = beginExplicitNavigation();
    activeNavTokenRef.current = token;
    pendingNavRef.current = { token, pageNumber: navigationRequest.pageNumber, destArray: null };
    isProgrammaticScrollRef.current = true;
    applyPendingNavigation();
  }, [navigationRequest, beginExplicitNavigation, applyPendingNavigation]);

  // Track the last restoreRequestId we've processed to detect new restore attempts
  const lastProcessedRestoreIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!restoreState || restoreRequestId === undefined) return;
    const explicit = restoreRequestId > 0;
    if (!explicit && !navigationOwnerRef.current.canRestore) return;
    const ticket = claimRestoreRequest(restoreRequestId);
    const container = scrollContainerRef.current;
    if (!container) return;

    // Only reset user scroll tracking when this is a genuinely NEW restore attempt
    // (i.e., restoreRequestId changed for the first time, not just re-triggered by verification)
    const isNewRestore = lastProcessedRestoreIdRef.current === null ||
                         restoreRequestId < (lastProcessedRestoreIdRef.current ?? 0);
    if (isNewRestore) {
      userScrolledDuringRestoreRef.current = false;
      userScrollSignaledRef.current = false;
    }
    lastProcessedRestoreIdRef.current = restoreRequestId;
    let canceled = false;
    let settleFrame = 0;

    const attempt = () => {
      if (canceled || !navigationOwnerRef.current.owns(ticket) || (!explicit && !navigationOwnerRef.current.canRestore)) return;
      if (mobilePdfMode === "reflow") return;
      if (restoreState.pdfAnchor && isPhone && mobilePreferences.preferredMobileMode !== "fixed" && isPdfFeatureEnabled("semanticReflow")) return;
      if (userScrolledDuringRestoreRef.current) return;
      const activeContainer = scrollContainerRef.current;
      if (!activeContainer) return;

      const clampedPageNumber = Math.max(effectiveStartPage, Math.min(restoreState.pageNumber, Math.max(effectiveStartPage, effectiveEndPage || 1)));
      const pageIndex = clampedPageNumber - 1;
      const pageEl = pageContainerRefs.current[pageIndex];
      const viewport = pageViewportRefs.current[pageIndex];

      let targetScrollTop: number | null = null;
      let targetScrollLeft: number | null = null;
      const maxScroll = Math.max(0, activeContainer.scrollHeight - activeContainer.clientHeight);

      if (restoreState.dest && pageEl && viewport && pageEl.offsetHeight > 0) {
        const left = restoreState.dest.left ?? 0;
        const top = restoreState.dest.top ?? 0;
        const [viewportX, viewportY] = viewport.convertToViewportPoint(left, top);
        if (Number.isFinite(viewportY)) {
          targetScrollTop = pageEl.offsetTop + viewportY;
        }
        if (Number.isFinite(viewportX)) {
          targetScrollLeft = viewportX;
        }
      } else if (
        typeof restoreState.scrollTop === "number"
        || typeof restoreState.scrollPercent === "number"
      ) {
        const scrollLeft = typeof restoreState.scrollLeft === "number" ? restoreState.scrollLeft : null;
        if (typeof restoreState.scrollPercent === "number" && maxScroll > 0) {
          const percentScrollTop = (restoreState.scrollPercent / 100) * maxScroll;
          if (typeof restoreState.scrollTop === "number") {
            const delta = Math.abs(restoreState.scrollTop - percentScrollTop);
            const threshold = Math.max(200, maxScroll * 0.05);
            targetScrollTop = delta > threshold ? percentScrollTop : restoreState.scrollTop;
          } else {
            targetScrollTop = percentScrollTop;
          }
        } else if (typeof restoreState.scrollTop === "number") {
          targetScrollTop = restoreState.scrollTop;
        }
        targetScrollLeft = scrollLeft;
      } else if (pageEl && pageEl.offsetTop !== undefined) {
        targetScrollTop = pageEl.offsetTop;
      }

      const hasEnoughLayout =
        maxScroll > 0 ||
        (!!pageEl && pageEl.offsetHeight > 0) ||
        (activeContainer.scrollHeight > 0 && activeContainer.clientHeight > 0);

      if (targetScrollTop === null || !hasEnoughLayout || (restoreState.dest && !viewport)) return; // geometry callbacks retry

      const clamped = Math.min(Math.max(0, targetScrollTop), maxScroll > 0 ? maxScroll : targetScrollTop);
      if (shouldSuppressProgrammaticScroll({
        enabled: pdfNavStabilityEnabledRef.current,
        source: "restore",
        now: Date.now(),
        lockoutUntil: userScrollLockoutUntilRef.current,
        activeToken: activeNavTokenRef.current,
      })) {
        logNav("restore-scroll-suppressed-by-user-lockout", {
          page: clampedPageNumber,
          lockoutUntil: userScrollLockoutUntilRef.current,
        });
        return;
      }
      if (pdfNavStabilityEnabledRef.current) {
        setNavigationMode("programmatic-nav", "restore-request");
      }
      isProgrammaticScrollRef.current = true;
      activeContainer.scrollTop = clamped;

      if (targetScrollLeft !== null) {
        const maxScrollLeft = Math.max(0, activeContainer.scrollWidth - activeContainer.clientWidth);
        activeContainer.scrollLeft = Math.min(Math.max(0, targetScrollLeft), maxScrollLeft);
      }

      cancelAnimationFrame(settleFrame);
      settleFrame = requestAnimationFrame(() => {
        if (canceled || !navigationOwnerRef.current.owns(ticket) || (!explicit && !navigationOwnerRef.current.canRestore)) return;
        if (Math.abs(activeContainer.scrollTop - clamped) > 2) return;
        isProgrammaticScrollRef.current = false;
        navigationOwnerRef.current.settle(ticket);
        setNavigationMode("idle", "initial-restoration-verified");
        onInitialRestoreComplete?.();
      });
    };

    initialRestoreAttemptRef.current = attempt;
    attempt();

    return () => {
      canceled = true;
      initialRestoreAttemptRef.current = null;
      cancelAnimationFrame(settleFrame);
    };
  }, [logNav, mobilePdfMode, numPages, onInitialRestoreComplete, restoreRequestId, restoreState, setNavigationMode, claimRestoreRequest]);

  // Reset restore tracking when restoreState becomes null (restoration complete/cancelled)
  useEffect(() => {
    if (!restoreState) {
      lastProcessedRestoreIdRef.current = null;
    }
  }, [restoreState]);


  const columnScrollLeft = (index: number, container: HTMLDivElement) => {
    const logicalIndex = mobilePreferences.fixedColumnDirection === "rtl"
      ? Math.max(0, mobilePreferences.fixedColumns - 1 - index)
      : index;
    return logicalIndex * (container.clientWidth * (1 - mobilePreferences.fixedColumnOverlap));
  };

  const handlePrevPage = () => {
    const token = beginExplicitNavigation();
    if (mobilePdfMode === "fixed" && mobilePreferences.fixedMobileMode === "columns" && fixedColumnIndexRef.current > 0) {
      fixedColumnIndexRef.current -= 1;
      const container = scrollContainerRef.current;
      if (container) container.scrollTo({ left: columnScrollLeft(fixedColumnIndexRef.current, container), behavior: "smooth" });
      return;
    }
    if (pageNumber > effectiveStartPage) {
      const nextPageNumber = pageNumber - 1;
      if (mobilePdfMode === "reflow") {
        if (scrollReflowToPage(nextPageNumber)) return;
        setMobilePdfMode("fixed");
      }
      activeNavTokenRef.current = token;
      pendingNavRef.current = { token, pageNumber: nextPageNumber, destArray: null };
      if (pdfNavStabilityEnabledRef.current) {
        setNavigationMode("programmatic-nav", "prev-page");
        isProgrammaticScrollRef.current = true;
      }
      onPageChange?.(nextPageNumber);
    }
  };

  const handleNextPage = () => {
    const token = beginExplicitNavigation();
    if (mobilePdfMode === "fixed" && mobilePreferences.fixedMobileMode === "columns" && fixedColumnIndexRef.current < mobilePreferences.fixedColumns - 1) {
      fixedColumnIndexRef.current += 1;
      const container = scrollContainerRef.current;
      if (container) container.scrollTo({ left: columnScrollLeft(fixedColumnIndexRef.current, container), behavior: "smooth" });
      return;
    }
    if (pageNumber < effectiveEndPage) {
      fixedColumnIndexRef.current = 0;
      const nextPageNumber = pageNumber + 1;
      if (mobilePdfMode === "reflow") {
        if (scrollReflowToPage(nextPageNumber)) return;
        setMobilePdfMode("fixed");
      }
      activeNavTokenRef.current = token;
      pendingNavRef.current = { token, pageNumber: nextPageNumber, destArray: null };
      if (pdfNavStabilityEnabledRef.current) {
        setNavigationMode("programmatic-nav", "next-page");
        isProgrammaticScrollRef.current = true;
      }
      onPageChange?.(nextPageNumber);
    }
  };

  handlePrevPageRef.current = handlePrevPage;
  handleNextPageRef.current = handleNextPage;

  useReaderVolumeNavigation({
    onNextPage: handleNextPage,
    onPrevPage: handlePrevPage,
  });

  // Programmatic jump to an arbitrary page. Mirrors handlePrevPage/NextPage's
  // token + pendingNav dance so the navigation-stability guards treat this as
  // an authoritative programmatic nav (no snap-back). Silently clamps to the
  // effective chunk bounds.
  const handleGoToPage = (targetPage: number) => {
    if (!Number.isFinite(targetPage)) return;
    const clamped = Math.max(effectiveStartPage, Math.min(effectiveEndPage, targetPage));
    if (clamped === pageNumber) return;
    const token = beginExplicitNavigation(true);
    if (mobilePdfMode === "reflow") {
      if (scrollReflowToPage(clamped, "auto")) {
        settleNavigationHistory(token, clamped);
        return;
      }
      setMobilePdfMode("fixed");
    }
    activeNavTokenRef.current = token;
    pendingNavRef.current = { token, pageNumber: clamped, destArray: null };
    if (pdfNavStabilityEnabledRef.current) {
      setNavigationMode("programmatic-nav", "go-to-page");
      isProgrammaticScrollRef.current = true;
    }
    onPageChange?.(clamped);
  };

  const handleHistoryNavigation = (direction: PdfHistoryDirection) => {
    const destination = pdfNavigationHistory.peek(direction);
    const origin = readHistoryLocationRef.current();
    if (!destination || !origin || !onPageChange) return;
    if (destination.pageNumber < effectiveStartPage || destination.pageNumber > effectiveEndPage) return;
    const token = beginExplicitNavigation();
    pdfNavigationHistory.begin(token, origin, direction);
    activeNavTokenRef.current = token;
    const targetMode = reflowEngine === "disabled" ? "fixed" : destination.mode;
    modeOverriddenRef.current = true;
    setMobilePdfMode(targetMode);
    setZoomMode(destination.zoomMode);
    onZoomModeChange?.(destination.zoomMode);
    onScaleChange?.(destination.scale);
    pendingNavRef.current = {
      token,
      pageNumber: destination.pageNumber,
      destArray: null,
      requestedZoom: targetMode === "fixed" && destination.zoomMode === "custom" && onScaleChange ? destination.scale : null,
      historyLocation: destination,
    };
    isProgrammaticScrollRef.current = true;
    onPageChange(destination.pageNumber);
  };

  const closePdfSidebar = () => {
    setShowTOC(false);
    outerContainerRef.current?.focus({ preventScroll: true });
  };

  const activateThumbnail = (targetPage: number) => {
    closePdfSidebar();
    handleGoToPage(targetPage);
  };

  const changeFixedView = (value: PdfViewPreferences) => {
    const origin = readHistoryLocationRef.current();
    const token = beginExplicitNavigation();
    hideSelectionPopup();
    if (fixedView.rotation !== value.rotation) pageHeightCacheRef.current.clear();
    setFixedViewState({ documentId, value });
    savePdfViewPreferences(documentId, value);
    if (!origin || origin.mode !== "fixed") return;
    activeNavTokenRef.current = token;
    isProgrammaticScrollRef.current = true;
    pendingNavRef.current = { token, pageNumber: origin.pageNumber, destArray: null, historyLocation: origin };
  };

  const resolveOutlineDest = useCallback(async (dest: any) => {
    if (!pdf) return null;

    // Some PDFs/creators return a direct page index (0-based). Keep supporting it.
    if (typeof dest === "number" && Number.isFinite(dest)) {
      const pageIndex = Math.max(0, Math.min(Math.max(0, numPages - 1), dest));
      return { pageIndex, destArray: null as any[] | null };
    }

    let destArray: any[] | null = null;
    if (typeof dest === "string") {
      try {
        destArray = (await pdf.getDestination(dest)) as any[] | null;
      } catch {
        destArray = null;
      }
    } else if (Array.isArray(dest)) {
      destArray = dest as any[];
    }

    if (!destArray || !Array.isArray(destArray) || destArray.length === 0) return null;

    const pageRef = destArray[0];
    try {
      if (typeof pageRef === "number" && Number.isFinite(pageRef)) {
        const pageIndex = Math.max(0, Math.min(Math.max(0, numPages - 1), pageRef));
        return { pageIndex, destArray };
      }

      // PDF.js uses a Ref object for the page reference in explicit destinations.
      const pageIndex = await pdf.getPageIndex(pageRef as any);
      if (!Number.isFinite(pageIndex)) return null;
      return { pageIndex, destArray };
    } catch {
      return null;
    }
  }, [pdf, numPages]);

  const handleTocClick = useCallback(async (dest: any) => {
    const owner = navigationOwnerRef.current;
    const ticket = owner.beginToc();
    announceReaderNavigation(scrollContainerRef.current);
    pendingSearchScrollRef.current = null;
    onNavigationStartRef.current?.();
    userScrolledDuringRestoreRef.current = true;
    isRestoringPositionRef.current = false;
    pendingNavRef.current = null;
    userScrollLockoutUntilRef.current = 0;
    const requestToken = ++navTokenCounterRef.current;
    const origin = readHistoryLocationRef.current();
    pdfNavigationHistoryRef.current.cancel();
    searchHistoryTokenRef.current = null;
    if (origin) pdfNavigationHistoryRef.current.begin(requestToken, origin);
    activeNavTokenRef.current = requestToken;
    navOriginRef.current = "toc";
    latestTocRequestTokenRef.current = requestToken;
    const abandon = () => {
      if (latestTocRequestTokenRef.current !== requestToken) return;
      activeNavTokenRef.current = null;
      latestTocRequestTokenRef.current = null;
      pendingNavRef.current = null;
      isProgrammaticScrollRef.current = false;
      pdfNavigationHistoryRef.current.cancel();
      owner.settle(ticket);
    };
    const resolved = await resolveOutlineDest(dest);
    if (!resolved) {
      if (latestTocRequestTokenRef.current !== requestToken) {
        logNav("stale-toc-resolve-ignored", { requestToken, reason: "no-resolved-destination" });
      }
      abandon();
      return;
    }
    if (latestTocRequestTokenRef.current !== requestToken) {
      logNav("stale-toc-resolve-ignored", {
        requestToken,
        latestToken: latestTocRequestTokenRef.current,
      });
      return;
    }

    const nextPageNumber = resolved.pageIndex + 1;
    if (nextPageNumber < effectiveStartPage || nextPageNumber > effectiveEndPage) {
      console.warn("TOC click is out of bounds for the current chunk:", nextPageNumber);
      abandon();
      return;
    }

    let zoom: number | null = null;
    const container = scrollContainerRef.current;
    if (mobilePdfMode === "fixed" && onScaleChange && container && pdf) {
      let page;
      try { page = await pdf.getPage(nextPageNumber); }
      catch (error) { abandon(); console.warn("Unable to load PDF destination", error); return; }
      if (latestTocRequestTokenRef.current !== requestToken) return;
      zoom = pdfDestinationScale(resolved.destArray, page.getViewport({ scale: 1 }), container.clientWidth, container.clientHeight);
      if (zoom !== null) {
        setZoomMode("custom");
        onZoomModeChange?.("custom");
        onScaleChange(zoom);
      }
    }
    activeNavTokenRef.current = requestToken;
    pendingNavRef.current = { token: requestToken, pageNumber: nextPageNumber, destArray: resolved.destArray, requestedZoom: zoom };
    if (pdfNavStabilityEnabledRef.current) {
      setNavigationMode("programmatic-nav", "toc-click");
      isProgrammaticScrollRef.current = true;
    }
    setShowTOC(false);
    if (document.activeElement?.closest("[data-pdf-navigation-sidebar]")) {
      outerContainerRef.current?.focus({ preventScroll: true });
    }
    setNavigationRevision(requestToken);
    onPageChange?.(nextPageNumber);
    if (mobilePdfMode === "fixed") applyPendingNavigation();
  }, [logNav, mobilePdfMode, onPageChange, applyPendingNavigation, resolveOutlineDest, setNavigationMode, effectiveStartPage, effectiveEndPage, onScaleChange, onZoomModeChange, pdf]);

  const embeddedNavigationRef = useRef(handleTocClick);
  embeddedNavigationRef.current = handleTocClick;
  const embeddedLinks = useMemo(() => new PdfEmbeddedLinks(
    (destination) => embeddedNavigationRef.current(destination),
  ), []);

  useEffect(() => {
    const pending = pendingNavRef.current;
    if (mobilePdfMode !== "reflow" || !pending || !pdf) return;
    let cancelled = false;
    void (async () => {
      const page = await pdf.getPage(pending.pageNumber);
      if (cancelled || activeNavTokenRef.current !== pending.token) return;
      const canonical = canonicalPages.get(pending.pageNumber);
      const prototype = reflowDocument?.pages[pending.pageNumber];
      if (canonical?.state !== "ready" && prototype?.state !== "ready") return; // analysis callback reruns
      const viewport = page.getViewport({ scale: 1 });
      const blockId = pending.destArray
        ? pdfReflowDestinationBlock(pending.destArray, viewport, canonical?.blocks, prototype?.blocks)
        : null;
      if (pending.destArray && !blockId) return;
      const container = scrollContainerRef.current;
      const target = blockId ? Array.from(container?.querySelectorAll<HTMLElement>("[data-pdf-reflow-block]") ?? []).find((element) => element.dataset.pdfReflowBlock === blockId)
        : container?.querySelector<HTMLElement>(`[data-pdf-reflow-page="${pending.pageNumber}"]`);
      if (!target || !container) return;
      const offset = pending.historyLocation?.mode === "reflow"
        ? target.offsetHeight * pending.historyLocation.pageOffset
        : -16;
      const top = Math.max(0, Math.min(container.scrollHeight - container.clientHeight,
        container.scrollTop + target.getBoundingClientRect().top - container.getBoundingClientRect().top + offset));
      isProgrammaticScrollRef.current = true;
      container.scrollTo({ top, behavior: "auto" });
      if (Math.abs(container.scrollTop - top) <= 2) completeProgrammaticNavigation(pending.token);
    })();
    return () => { cancelled = true; };
  }, [mobilePdfMode, navigationRevision, canonicalPages, reflowDocument, pdf, completeProgrammaticNavigation]);

  const handleZoomModeChange = (mode: ZoomMode) => {
    setZoomMode(mode);
    onZoomModeChange?.(mode);
  };

  const applyFixedMobileMode = (mode: typeof mobilePreferences.fixedMobileMode) => {
    updateMobilePreferences({ fixedMobileMode: mode });
    fixedColumnIndexRef.current = 0;
    if (mode === "fit-width") return handleZoomModeChange("fit-width");
    if (mode === "fit-page") return handleZoomModeChange("fit-page");
    const container = scrollContainerRef.current;
    const pageSize = fallbackPageSize;
    if (!container || !pageSize) return handleZoomModeChange("fit-width");
    if (mode === "columns") {
      const columnWidth = pageSize.width / Math.max(1, mobilePreferences.fixedColumns);
      const nextScale = Math.max(0.5, Math.min(4, (container.clientWidth - 32) / columnWidth));
      setZoomMode("custom");
      onZoomModeChange?.("custom");
      onScaleChange?.(nextScale);
      requestAnimationFrame(() => container.scrollTo({ left: columnScrollLeft(0, container), behavior: "smooth" }));
      return;
    }
    const sourceRects = reflowDocument?.pages[pageNumber]?.blocks.flatMap((block) => block.source.rects) ?? [];
    if (sourceRects.length === 0) return handleZoomModeChange("fit-width");
    const left = Math.min(...sourceRects.map((rect) => rect.x));
    const right = Math.max(...sourceRects.map((rect) => rect.x + rect.width));
    const nextScale = Math.max(0.5, Math.min(4, (container.clientWidth - 24) / Math.max(1, right - left)));
    setZoomMode("custom");
    onZoomModeChange?.("custom");
    onScaleChange?.(nextScale);
    requestAnimationFrame(() => container.scrollTo({ left: Math.max(0, left * nextScale - 12), behavior: "smooth" }));
  };

  const renderOutline = (items: any[], depth = 0): React.ReactElement[] => {
    return items.map((item, index) => (
      <div key={index}>
        <button
          onClick={() => {
            if (item.dest) handleTocClick(item.dest);
          }}
          className={cn(
            "block w-full text-left px-3 py-2 text-sm text-foreground hover:bg-muted rounded-md transition-colors",
            depth > 0 && "pl-6"
          )}
          style={{ paddingLeft: `${depth * 16 + 12}px` }}
        >
          {item.title}
        </button>
        {item.items && renderOutline(item.items, depth + 1)}
      </div>
    ));
  };

  // Pre-resolve outline destinations to flat sorted page numbers
  useEffect(() => {
    if (!pdf || outline.length === 0) {
      setFlatOutline([]);
      return;
    }

    let active = true;
    const resolveFlatOutline = async () => {
      const flat: { title: string; dest: any; pageNumber: number }[] = [];

      const traverse = async (items: any[]): Promise<any[]> => {
        const resolvedItems: any[] = [];
        for (const item of items) {
          if (!active) return resolvedItems;
          let pageNumber = typeof item.pageNumber === "number" ? item.pageNumber : undefined;
          if (item.dest) {
            try {
              const resolved = await resolveOutlineDest(item.dest);
              if (resolved) {
                pageNumber = resolved.pageIndex + 1;
                flat.push({
                  title: item.title,
                  dest: item.dest,
                  pageNumber,
                });
              }
            } catch (err) {
              console.warn("Failed to resolve outline item dest:", err);
            }
          }
          const children = item.items && item.items.length > 0
            ? await traverse(item.items)
            : item.items;
          resolvedItems.push({
            ...item,
            ...(pageNumber !== undefined ? { pageNumber } : {}),
            items: children,
          });
        }
        return resolvedItems;
      };

      const resolvedTree = await traverse(outline);

      if (active) {
        // Sort by page number to make linear traversal correct
        flat.sort((a, b) => a.pageNumber - b.pageNumber);
        setFlatOutline(flat);
        if (documentId && resolvedTree.length > 0) {
          try {
            useDocumentOutlineStore.getState().setOutline(documentId, { pdfOutline: resolvedTree });
          } catch {}
        }
      }
    };

    void resolveFlatOutline();
    return () => {
      active = false;
    };
  }, [pdf, outline, resolveOutlineDest]);

  const handlePrevToc = useCallback(() => {
    if (flatOutline.length === 0) return;
    
    let targetIndex = -1;
    for (let i = 0; i < flatOutline.length; i++) {
      if (flatOutline[i].pageNumber < pageNumber) {
        targetIndex = i;
      } else {
        break;
      }
    }
    
    if (targetIndex !== -1) {
      void handleTocClick(flatOutline[targetIndex].dest);
    }
  }, [flatOutline, pageNumber, handleTocClick]);

  const handleNextToc = useCallback(() => {
    if (flatOutline.length === 0) return;
    
    let targetIndex = -1;
    for (let i = 0; i < flatOutline.length; i++) {
      if (flatOutline[i].pageNumber > pageNumber) {
        targetIndex = i;
        break;
      }
    }
    
    if (targetIndex !== -1) {
      void handleTocClick(flatOutline[targetIndex].dest);
    }
  }, [flatOutline, pageNumber, handleTocClick]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, .annotationLayer") || target.isContentEditable) {
      return;
    }

    const lowerKey = e.key.toLowerCase();

    if (lowerKey === "j") {
      if (useVimModeStore.getState().mode === "inactive") {
        e.preventDefault();
        const container = scrollContainerRef.current;
        if (container) {
          container.scrollBy({ top: 120, behavior: "smooth" });
        }
      }
    } else if (lowerKey === "k") {
      if (useVimModeStore.getState().mode === "inactive") {
        e.preventDefault();
        const container = scrollContainerRef.current;
        if (container) {
          container.scrollBy({ top: -120, behavior: "smooth" });
        }
      }
    } else if (lowerKey === "h" || e.key === "ArrowLeft") {
      if (useVimModeStore.getState().mode === "inactive") {
        e.preventDefault();
        handlePrevToc();
      }
    } else if (lowerKey === "l" || e.key === "ArrowRight") {
      if (useVimModeStore.getState().mode === "inactive") {
        e.preventDefault();
        handleNextToc();
      }
    } else if (e.key === "ArrowUp") {
      handlePrevPage();
    } else if (e.key === "ArrowDown") {
      handleNextPage();
    } else if (e.key === "Home") {
      e.preventDefault();
      const token = beginExplicitNavigation();
      activeNavTokenRef.current = token;
      pendingNavRef.current = { token, pageNumber: effectiveStartPage, destArray: null };
      if (pdfNavStabilityEnabledRef.current) {
        setNavigationMode("programmatic-nav", "home-key");
        isProgrammaticScrollRef.current = true;
      }
      onPageChange?.(effectiveStartPage);
    } else if (e.key === "End") {
      e.preventDefault();
      const token = beginExplicitNavigation();
      activeNavTokenRef.current = token;
      pendingNavRef.current = { token, pageNumber: effectiveEndPage, destArray: null };
      if (pdfNavStabilityEnabledRef.current) {
        setNavigationMode("programmatic-nav", "end-key");
        isProgrammaticScrollRef.current = true;
      }
      onPageChange?.(effectiveEndPage);
    } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
      e.preventDefault();
      setFigureSelection(null);
      if (ocr.flowState === "idle") {
        ocr.enterOcrMode();
      } else {
        ocr.exitOcrMode();
      }
    } else {
      const goToPageCombo = getShortcutCombo("doc.go-to-page");
      if (goToPageCombo && eventMatchesCombo(e.nativeEvent, goToPageCombo)) {
        e.preventDefault();
        const el = pageInputRef.current;
        if (el) {
          el.focus();
          el.select();
        }
      }
    }
  };

  // Autofocus the outer container on mount to enable immediate keyboard navigation
  useEffect(() => {
    if (outerContainerRef.current) {
      outerContainerRef.current.focus();
    }
  }, []);

  // Pan/drag handlers for zoomed content
  /** Reflow-mode tap handling: taps outside the action sheet dismiss it.
   * Hide-only — clearing native ranges from JS while the WebView's own
   * selection action mode is up wedges it (UI freeze), so the popup just
   * hides; the browser selection dissolves on the next tap naturally. */
  const handleReflowMouseDown = useCallback((e: React.MouseEvent) => {
    const target = e.target as Node;
    if (selectionPopupHostRef.current?.contains(target)) return;
    if (window.getSelection()?.toString()) return;
    hideSelectionPopup();
  }, [hideSelectionPopup]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 2 || e.ctrlKey) return;
    // Only enable drag when:
    // 1. Zoomed in significantly (scale > 1.2) or in custom zoom mode
    // 2. Not clicking on the text layer (to allow text selection)
    // 3. Middle mouse button or holding space (for pan mode)
    const isMiddleButton = e.button === 1;
    const isZoomedIn = scale > 1.2 || zoomMode === "custom";
    
    if (isZoomedIn || isMiddleButton) {
      const targetNode = e.target as Node;
      
      // Don't drag-pan if clicking on text layer or on a page with geometric
      // character selection (allow text selection unless middle-dragging).
      const isClickingText = textLayerRootsRef.current.some((layer) => 
        layer && (layer === targetNode || layer.contains(targetNode))
      );
      const targetEl = targetNode instanceof Element ? targetNode : targetNode.parentElement;
      if (!isMiddleButton && targetEl?.closest(".annotationLayer")) return;
      const pageEl = targetEl?.closest<HTMLElement>("[data-pdf-page]");
      const pageNum = pageEl ? Number(pageEl.dataset.pageNumber) : NaN;
      const hasGeomText =
        !isMiddleButton &&
        Number.isFinite(pageNum) &&
        (pageCharLayoutsRef.current.get(pageNum)?.chars.length ?? 0) > 0;
      
      if (isClickingText || hasGeomText) {
        // Allow text selection to proceed
        return;
      }
      
      // Start dragging
      setIsDragging(true);
      const sp = scrollPositionRef.current;
      setDragStart({ x: e.clientX - sp.x, y: e.clientY - sp.y });
      
      // Prevent default to avoid text selection during drag
      if (isMiddleButton) {
        e.preventDefault();
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const container = scrollContainerRef.current;
    if (container) {
      const newX = e.clientX - dragStart.x;
      const newY = e.clientY - dragStart.y;
      container.scrollLeft = -newX;
      container.scrollTop = -newY;
      scrollPositionRef.current = { x: newX, y: newY };
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (event: React.TouchEvent) => {
    if (mobilePdfMode !== "fixed" || event.touches.length !== 2) return;
    const [first, second] = Array.from(event.touches);
    pinchRef.current = {
      distance: Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY),
      scale,
    };
  };

  const handleTouchMove = (event: React.TouchEvent) => {
    if (!pinchRef.current || event.touches.length !== 2) return;
    event.preventDefault();
    const [first, second] = Array.from(event.touches);
    const distance = Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
    const next = Math.max(0.5, Math.min(4, pinchRef.current.scale * distance / Math.max(1, pinchRef.current.distance)));
    setZoomMode("custom");
    onZoomModeChange?.("custom");
    onScaleChange?.(next);
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
  };

  const selectionStatusLabel = useMemo(() => {
    if (textSelectionCapability.analyzedPages === 0) {
      return "Detecting selectable text...";
    }
    if (!textSelectionCapability.hasSelectableText) {
      return "No selectable text layer detected";
    }
    if (textSelectionCapability.currentPageHasSelectableText === false) {
      return "This page has no selectable text";
    }
    return "Text selection available";
  }, [textSelectionCapability]);

  // Track which pages have been rendered
  const renderedPagesRef = useRef<Set<number>>(new Set());
  const pageOffsetsRef = useRef<number[]>([]);
  const offsetsUpdateRafRef = useRef<number | null>(null);
  const shouldVirtualize = (ENABLE_PDF_VIRTUALIZATION && numPages > VIRTUALIZATION_THRESHOLD_PAGES) || effectiveStartPage > 1 || effectiveEndPage < numPages;
  const virtualStartPage = shouldVirtualize ? Math.max(effectiveStartPage, pageNumber - VIRTUAL_WINDOW_PAGES) : effectiveStartPage;
  const virtualEndPage = shouldVirtualize ? Math.min(effectiveEndPage, pageNumber + VIRTUAL_WINDOW_PAGES) : effectiveEndPage;
  const cachedPageOffsets = useMemo(() => {
    void pageGeometryRevision;
    return buildPdfPageOffsets(numPages, fallbackPageSize?.height ?? 1100, pageHeightCacheRef.current, resolvedScale, PAGE_GAP_PX);
  }, [pageGeometryRevision, numPages, fallbackPageSize, resolvedScale]);
  const topSpacerHeight = shouldVirtualize ? cachedPageOffsets[virtualStartPage - 1] : 0;
  const bottomSpacerHeight = shouldVirtualize ? cachedPageOffsets[numPages] - cachedPageOffsets[virtualEndPage] : 0;

  const recomputePageOffsets = useCallback(() => {
    if (offsetsUpdateRafRef.current !== null) return;
    offsetsUpdateRafRef.current = requestAnimationFrame(() => {
      offsetsUpdateRafRef.current = null;
      const container = scrollContainerRef.current;
      if (!container?.clientWidth || !container.clientHeight) return;
      pageOffsetsRef.current = cachedPageOffsets.slice(0, numPages).map((offset, index) => pageContainerRefs.current[index]?.offsetTop ?? offset);
    });
  }, [cachedPageOffsets, numPages]);
  // Wire the forward ref so PdfPageViewWrapper's onViewportChange can trigger
  // a page-offset recompute (scroll math depends on rendered page sizes).
  recomputePageOffsetsRef.current = recomputePageOffsets;

  // When the virtual window moves, pages outside it unmount via React (the JSX
  // below only renders pages in [virtualStartPage, virtualEndPage]); each
  // PdfPageViewWrapper's own cleanup destroys its PDFPageView. Null out the
  // stale refs here as a safety net so scroll/offset math doesn't read dangling
  // entries before garbage collection reclaims them.
  useEffect(() => {
    if (!shouldVirtualize) return;
    for (let i = 0; i < numPages; i += 1) {
      if (i < virtualStartPage - 1 || i > virtualEndPage - 1) {
        pageContainerRefs.current[i] = null;
        canvasRefs.current[i] = null;
        textLayerRootsRef.current[i] = null;
        pageViewportRefs.current[i] = null;
        pageScaleRefs.current[i] = null;
      }
    }
    notifyTextLayersChange();
  }, [numPages, shouldVirtualize, virtualEndPage, virtualStartPage, notifyTextLayersChange]);

  useEffect(() => {
    if (!isReaderActive || numPages <= 0) return;
    recomputePageOffsets();
    // Recompute again shortly to catch late layout (fonts, text layer, etc).
    const t = setTimeout(() => recomputePageOffsets(), 150);
    return () => clearTimeout(t);
  }, [isReaderActive, numPages, recomputePageOffsets]);

  // Sync scroll position
  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!isReaderActive || !container?.clientWidth || !container.clientHeight) return;
    scrollPositionRef.current = { x: -container.scrollLeft, y: -container.scrollTop };

    // Dismiss selection popup on scroll to prevent floating overlapping menus.
    // The persisted overlay stays — the committed selection survives scrolling.
    if (persistedSelection.popupVisible) {
      hideSelectionPopup();
    }

    if (scrollRafRef.current !== null) return;

    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      if (!container.clientWidth || !container.clientHeight || isProgrammaticScrollRef.current) return;
      if (navigationOwnerRef.current.state === "initial-restoration") markUserScrollOwnership("user-scroll");

      // User scrolled. If we're still trying to restore, don't snap them back later.
      if (restoreState && restoreRequestId !== undefined) {
        userScrolledDuringRestoreRef.current = true;
        if (!userScrollSignaledRef.current) {
          userScrollSignaledRef.current = true;
          onUserScrollDuringRestore?.();
        }
      }

      const scrollTop = container.scrollTop;
      let currentPage = getCurrentPageFromScrollTop(scrollTop);

      if (currentPage !== pageNumber && !suppressAutoScroll) {
        pageUpdateFromScrollRef.current = true;
        onPageChange?.(currentPage);
      }

      let dest: PdfDest | null = null;
      const pageIndex = currentPage - 1;
      const pageEl = pageContainerRefs.current[pageIndex];
      const viewport = pageViewportRefs.current[pageIndex];
      const pageScale = pageScaleRefs.current[pageIndex] ?? scale;
      if (pageEl && viewport) {
        const relativeTop = Math.max(0, scrollTop - pageEl.offsetTop);
        const relativeLeft = Math.max(0, container.scrollLeft - pageEl.offsetLeft);
        const [pdfX, pdfY] = viewport.convertToPdfPoint(relativeLeft, relativeTop);
        dest = {
          kind: "XYZ",
          left: Number.isFinite(pdfX) ? pdfX : null,
          top: Number.isFinite(pdfY) ? pdfY : null,
          zoom: Number.isFinite(pageScale) ? pageScale : null,
        };
      }

      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      const scrollPercent = maxScroll > 0 ? (scrollTop / maxScroll) * 100 : 0;
      const scrollLeft = container.scrollLeft;
      onScrollPositionChange?.({
        pageNumber: currentPage,
        scrollTop,
        scrollLeft,
        scrollHeight: container.scrollHeight,
        clientHeight: container.clientHeight,
        scrollPercent,
        scale: pageScaleRefs.current[pageIndex] ?? scale,
        dest,
      });

      // Save position on scroll (debounced)
      if (!isRestoringPositionRef.current) {
        const pageEl = pageContainerRefs.current[pageIndex];
        // A page can be visible before its top crosses the viewport. Preserve
        // its number even when virtualization hasn't mounted its element yet.
        const offset = pageEl && pageEl.offsetHeight > 0
          ? Math.min(1, Math.max(0, (scrollTop - pageEl.offsetTop) / pageEl.offsetHeight))
          : undefined;
        const position = pagePosition(currentPage, offset);
        debouncedSavePosition(position);
      }
    });
  };
  publishNavigationPositionRef.current = mobilePdfMode === "reflow" ? handleReflowScroll : handleScroll;


  return (
    <div
      ref={outerContainerRef}
      className="flex flex-col h-full min-h-0 bg-background" data-paper-surface="chrome"
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      {isReaderActive && doc && figurePreview?.documentId === documentId && (
        <PdfFigureDialog
          crop={figurePreview.crop}
          doc={doc}
          pageNumber={figurePreview.page}
          onClose={() => {
            setFigurePreview(null);
            figureToolbarButton.current?.focus({ preventScroll: true });
          }}
        />
      )}
      {readerState.phase === "password-required" && (
        <form
          className="m-4 rounded-lg border border-border bg-card p-4 text-foreground"
          onSubmit={(event) => {
            event.preventDefault();
            if (!passwordValue || !passwordSubmitRef.current) return;
            setReaderState((state) => reducePdfReaderState(state, { type: "OPEN" }));
            passwordSubmitRef.current(passwordValue);
            setPasswordValue("");
          }}
        >
          <p className="font-medium">
            {readerState.incorrectPassword ? "That password did not unlock the PDF." : "This PDF is password protected."}
          </p>
          <div className="mt-3 flex gap-2">
            <input
              autoFocus
              type="password"
              autoComplete="off"
              value={passwordValue}
              onChange={(event) => setPasswordValue(event.target.value)}
              aria-label="PDF password"
              className="min-h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3"
            />
            <button type="submit" className="min-h-11 rounded-md bg-primary px-4 text-primary-foreground">
              Unlock
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive text-destructive rounded-lg m-4">
          <p className="font-medium">{pdfErrorUserMessage(error)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {pdfRecoveryActionsFor(error, { hasSyncedFile: false, hasLocalFile: Boolean(doc?.filePath) }).includes("retry") && (
              <button
                type="button"
                className="min-h-11 rounded-md border border-destructive/40 px-4 text-sm font-medium"
                onClick={() => setRetryNonce((value) => value + 1)}
              >
                Try again
              </button>
            )}
            {doc?.filePath && pdfRecoveryActionsFor(error, { hasSyncedFile: false, hasLocalFile: true }).includes("open-original") && (
              <button
                type="button"
                className="min-h-11 rounded-md border border-destructive/40 px-4 text-sm"
                onClick={() => void import("@tauri-apps/plugin-opener").then(({ openPath }) => openPath(doc.filePath))}
              >
                Open original
              </button>
            )}
            {pdfRecoveryActionsFor(error, { hasSyncedFile: false, hasLocalFile: Boolean(doc?.filePath) }).includes("copy-diagnostics") && <button
              type="button"
              className="min-h-11 rounded-md border border-destructive/40 px-4 text-sm"
              onClick={() => void navigator.clipboard?.writeText(diagnosticsRef.current.toSafeText())}
            >
              Copy diagnostics
            </button>}
          </div>
          {pdfRecoveryActionsFor(error, { hasSyncedFile: false, hasLocalFile: Boolean(doc?.filePath) }).includes("locate") && (
            <p className="mt-2 text-sm">Re-import or locate the original PDF from the document menu.</p>
          )}
        </div>
      )}

      <div className="flex flex-1 min-h-0 relative">
        {/* Navigation overlay on mobile, inline on desktop. */}
        {showTOC && (
          <>
            <div
              className="md:hidden fixed inset-0 bg-black/50 z-40"
              onClick={closePdfSidebar}
            />
            <aside
              id={pdfSidebarId}
              aria-label={t(pdfSidebarView === "outline" ? "viewer.tableOfContents" : "viewer.pdfThumbnails")}
              data-pdf-navigation-sidebar
              className="fixed inset-y-0 start-0 z-50 flex w-[min(18rem,90vw)] shrink-0 flex-col border-e border-border bg-card md:relative md:w-64"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  closePdfSidebar();
                }
              }}
            >
              <div className="flex items-center gap-1 border-b border-border px-2 py-1">
                {(["outline", "thumbnails"] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    aria-pressed={view === pdfSidebarView}
                    disabled={view === "thumbnails" && !pdf}
                    onClick={() => setPdfSidebarView(view)}
                    className={cn(
                      "md-state min-h-11 rounded-md px-2 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
                      view === pdfSidebarView ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {t(view === "outline" ? "viewer.tableOfContents" : "viewer.pdfThumbnails")}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={t("common.close")}
                  onClick={closePdfSidebar}
                  className="md-state ms-auto flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {pdfSidebarView === "thumbnails" && pdf ? (
                <PdfPageThumbnails
                  key={historyKey}
                  pdf={pdf}
                  firstPage={effectiveStartPage}
                  lastPage={effectiveEndPage}
                  currentPage={pageNumber}
                  pageLabels={pageLabels}
                  onNavigate={activateThumbnail}
                />
              ) : (
                <nav className="min-h-0 flex-1 overflow-y-auto p-2">
                  {outline.length > 0 ? renderOutline(outline) : (
                    <p className="px-3 py-2 text-sm text-muted-foreground">No table of contents available</p>
                  )}
                </nav>
              )}
            </aside>
          </>
        )}

        {/* Main Viewer Area */}
        {/* min-w-0 is load-bearing: without it the toolbar's nowrap buttons
            (min-content ~511px) stretch this column past a phone viewport and
            clip the reading column's right edge off-screen. */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Viewer Toolbar */}
          <div className={cn(
            "pdf-reader-toolbar flex items-center justify-between py-1 md:py-2 safe-x-pad border-b border-border bg-card gap-2 overflow-x-auto transition-all duration-200",
            isPhone && !mobileChromeVisible && "pointer-events-none absolute inset-x-0 top-0 z-30 -translate-y-full opacity-0",
          )}>
            <div className="flex flex-shrink-0 items-center gap-0.5 md:gap-1">
              {pdf && reflowEngine !== "disabled" && (
                <button
                  type="button"
                  className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                  aria-pressed={mobilePdfMode === "reflow"}
                  aria-label={mobilePdfMode === "fixed" ? "Switch to reflow view" : "Switch to original PDF view"}
                  title={mobilePdfMode === "fixed" ? "Reflow" : "Original"}
                  onClick={() => {
                    modeOverriddenRef.current = true;
                    setMobilePdfMode((current) => {
                      const next = current === "fixed" ? "reflow" : "fixed";
                      updateMobilePreferences({ preferredMobileMode: next });
                      return next;
                    });
                  }}
                >
                  {mobilePdfMode === "fixed" ? <TextAa className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </button>
              )}
              {isPhone && (
                <button
                  type="button"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground"
                  onClick={() => setShowMobileSettings(true)}
                  aria-label="PDF reading settings"
                >
                  <SlidersHorizontal className="h-5 w-5" />
                </button>
              )}
              <button
                type="button"
                aria-expanded={showTOC}
                aria-controls={showTOC ? pdfSidebarId : undefined}
                onClick={() => {
                  setPdfSidebarView("outline");
                  setShowTOC(!showTOC);
                }}
                className={cn(
                  "p-2 rounded-md transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center",
                  showTOC ? "bg-muted text-foreground" : "hover:bg-muted text-muted-foreground"
                )}
                title={t("viewer.toggleToc")}
              >
                <List className="w-4 h-4 md:w-4 md:h-4" />
              </button>
              {pdf && useNativeRange && pdfSourceIdentity && isTauriRuntime && !isNativeMobile() && (
                <PdfSaveRotatedCopyButton
                  documentId={documentId}
                  pageNumber={pageNumber}
                  sourceIdentity={pdfSourceIdentity.identity}
                />
              )}
              {pdf && <PdfFileActions
                key={documentId}
                pdf={pdf}
                documentId={documentId}
                pageNumber={pageNumber}
                sourceIdentity={useNativeRange && isTauriRuntime && !isNativeMobile() ? pdfSourceIdentity?.identity : undefined}
              />}

              <button
                onClick={() => {
                  setFigureSelection(null);
                  if (ocr.flowState === "idle") ocr.enterOcrMode();
                  else ocr.exitOcrMode();
                }}
                className={cn(
                  "p-2 rounded-md transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center",
                  ocr.flowState !== "idle" ? "bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400" : "hover:bg-muted text-muted-foreground"
                )}
                title="OCR Select (Ctrl+Shift+O)"
              >
                <Scan className="w-4 h-4 md:w-4 md:h-4" />
              </button>

              {pdf && doc && mobilePdfMode === "fixed" && (
                <button
                  type="button"
                  ref={figureToolbarButton}
                  aria-label="Explain PDF figure"
                  title="Explain PDF figure: draw a box around the figure"
                  aria-pressed={selectingFigure}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md p-2 text-xs min-w-[36px] min-h-[36px]",
                    selectingFigure ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted",
                  )}
                  onClick={() => {
                    setFigureCaptureError(null);
                    if (selectingFigure) {
                      setFigureSelection(null);
                    } else {
                      ocr.exitOcrMode();
                      setFigureSelection({ documentId, page: pageNumber });
                    }
                  }}
                >
                  <FrameCorners className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden xl:inline">Explain figure</span>
                </button>
              )}

              <div className="hidden md:block h-6 w-px bg-border mx-2" />

              {(["back", "forward"] as const).map((direction) => {
                const Icon = direction === "back" ? ArrowLeft : ArrowRight;
                const label = t(direction === "back" ? "viewer.pdfPreviousLocation" : "viewer.pdfNextLocation");
                return (
                  <button
                    key={direction}
                    type="button"
                    aria-label={label}
                    title={label}
                    disabled={!pdfNavigationHistory.peek(direction)}
                    onClick={() => handleHistoryNavigation(direction)}
                    className="md-state flex min-h-10 min-w-10 items-center justify-center rounded-md hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
                  </button>
                );
              })}

              <button
                onClick={handlePrevPage}
                disabled={pageNumber <= effectiveStartPage}
                className="p-2 rounded-md hover:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-w-[36px] min-h-[36px] flex items-center justify-center"
                title={t("viewer.previousPage")}
              >
                <CaretLeft className="w-4 h-4" />
              </button>

              <PdfPageIndicator
                inputRef={pageInputRef}
                pageNumber={pageNumber}
                pageLabel={pageLabels?.[pageNumber - 1]}
                numPages={numPages}
                effectiveStartPage={effectiveStartPage}
                effectiveEndPage={effectiveEndPage}
                totalEffectivePages={totalEffectivePages}
                isChunked={metadata?.chunkIndex !== undefined}
                onJump={handleGoToPage}
              />

              <button
                onClick={handleNextPage}
                disabled={pageNumber >= effectiveEndPage}
                className="p-2 rounded-md hover:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-w-[36px] min-h-[36px] flex items-center justify-center"
                title={t("viewer.nextPage")}
              >
                <CaretRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-shrink-0 items-center gap-0.5 md:gap-1">
              {/* Zoom Mode Buttons - Hide some on mobile */}
              <button
                onClick={() => handleZoomModeChange("fit-page")}
                className={cn(
                  "hidden md:flex p-2 rounded-md transition-colors min-w-[36px] min-h-[36px] items-center justify-center",
                  zoomMode === "fit-page" ? "bg-muted text-foreground" : "hover:bg-muted text-muted-foreground"
                )}
                title={t("viewer.fitToPage")}
              >
                <CornersOut className="w-4 h-4" />
              </button>

              <button
                onClick={() => handleZoomModeChange("fit-width")}
                className={cn(
                  "p-2 rounded-md transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center",
                  zoomMode === "fit-width" ? "bg-muted text-foreground" : "hover:bg-muted text-muted-foreground"
                )}
                title={t("viewer.fitToWidth")}
              >
                <CornersIn className="w-4 h-4" />
              </button>

              <div className="h-6 w-px bg-border mx-2" />

              <button
                ref={zoomButtonRef}
                onClick={() => handleZoomModeChange("custom")}
                className={cn(
                  "p-2 rounded-md transition-colors",
                  zoomMode === "custom" ? "bg-muted text-foreground" : "hover:bg-muted text-muted-foreground"
                )}
                title={t("viewer.customZoom")}
              >
                <span className="text-xs font-medium">
                  {Math.round(scale * 100)}%
                </span>
              </button>
            </div>
          </div>

          {selectingFigure && (
            <div className="flex items-center justify-between gap-3 border-y border-border bg-card px-3 py-1 text-sm">
              <span role="status">{figureCaptureError ?? "Drag a box around the figure on this page, then preview it."}</span>
              <button type="button" className="rounded border border-border px-2 py-1" onClick={() => setFigureSelection(null)}>Cancel figure selection</button>
            </div>
          )}
          {/* Canvas Container */}
          <ReaderTapZones
            onPrevPage={handlePrevPage}
            onNextPage={handleNextPage}
            onToggleChrome={() => setMobileChromeVisible((v) => !v)}
            className="flex-1 min-h-0 min-w-0 flex flex-col"
          >
          <div
            ref={scrollContainerRef}
            onScroll={mobilePdfMode === "reflow" ? handleReflowScroll : handleScroll}
            className={cn(
              "flex-1 min-h-0 overflow-auto",
              mobilePdfMode === "fixed"
                ? "bg-muted/30 p-4 [contain:strict]"
                : cn(
                    "bg-background px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5",
                    // Reflow fits the viewport width (spec: pdf-reflow-reading)
                    // — except original-size images, the one mode whose content
                    // is expected to scroll horizontally.
                    mobilePdfMode === "reflow" && mobilePreferences.reflowImageScaling === "original"
                      ? "overflow-x-auto"
                      : "overflow-x-clip",
                  ),
              isDragging && "cursor-grabbing",
              !isDragging && ocr.flowState === "idle" && (scale > 1 || zoomMode === "custom") && "cursor-grab",
              ocr.flowState !== "idle" && !isDragging && "cursor-crosshair"
            )}
            onMouseDown={mobilePdfMode === "fixed" ? handleMouseDown : handleReflowMouseDown}
            onMouseMove={mobilePdfMode === "fixed" ? handleMouseMove : undefined}
            onMouseUp={mobilePdfMode === "fixed" ? handleMouseUp : handleReflowSelection}
            onMouseLeave={mobilePdfMode === "fixed" ? handleMouseLeave : undefined}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            data-document-scroll-container
            onClick={handleMobileSurfaceClick}
          >
            {mobilePdfMode === "reflow" && (canonicalPipelineActive || reflowDocument || canonicalPages.size > 0) ? (
              <div
                className="pdf-mobile-reflow mx-auto w-full max-w-[42rem]"
                dir={mobilePreferences.reflowDirection}
                data-image-scaling={mobilePreferences.reflowImageScaling}
                data-reader-theme={mobilePreferences.reflowTheme}
                data-paper-surface={mobilePreferences.reflowTheme === "system" ? "reading" : undefined}
                style={{
                  paddingInline: `${mobilePreferences.reflowMargin}px`,
                  colorScheme: mobilePreferences.reflowTheme === "system" ? undefined : mobilePreferences.reflowTheme,
                  backgroundColor: mobilePreferences.reflowTheme === "light" ? "#fffdf8" : mobilePreferences.reflowTheme === "dark" ? "#171717" : undefined,
                  color: mobilePreferences.reflowTheme === "light" ? "#24211d" : mobilePreferences.reflowTheme === "dark" ? "#f3f0e8" : undefined,
                  "--pdf-reflow-font-size": `${mobilePreferences.reflowFontSize}px`,
                  "--pdf-reflow-line-height": mobilePreferences.reflowLineHeight,
                  "--pdf-reflow-font-family": mobilePreferences.reflowFontFamily === "serif"
                    ? "Georgia, 'Times New Roman', serif"
                    : mobilePreferences.reflowFontFamily === "monospace"
                      ? "ui-monospace, SFMono-Regular, monospace"
                      : "ui-sans-serif, system-ui, sans-serif",
                } as CSSProperties}
              >
                {canonicalPipelineActive ? (
                  <PdfCanonicalReflowRenderer
                    pages={canonicalReflowPages}
                    pendingPageNumbers={pendingCanonicalPages}
                    onViewOriginal={handleViewOriginalCanonicalBlock}
                    highlights={persistedHighlights}
                    activeSearchBlockId={reflowSearchBlockId}
                    assetUrls={canonicalAssetUrls}
                    assetDims={canonicalAssetDims}
                    onRequestOcr={handleCanonicalOcrRequest}
                    onRequestGraphicalFallback={handleCanonicalGraphicalFallbackRequest}
                  />
                ) : (
                  <PdfReflowRenderer
                    pages={Object.values(reflowDocument?.pages ?? {}).sort((a, b) => a.pageNumber - b.pageNumber)}
                    onViewOriginal={handleViewOriginalBlock}
                    onRequestOcr={(page) => void handleRequestPageOcr(page)}
                    highlights={persistedHighlights}
                    activeSearchBlockId={reflowSearchBlockId}
                  />
                )}
                {pageOcrUpdate && pageOcrUpdate.state !== "ready" && (
                  <div className="sticky bottom-3 mt-4 rounded-xl border border-border bg-card/95 p-3 text-sm shadow-lg backdrop-blur" role="status">
                    <div className="flex items-center justify-between gap-3">
                      <span>{pageOcrUpdate.message ?? `Recognizing page ${pageOcrUpdate.pageNumber}`}</span>
                      {(pageOcrUpdate.state === "queued" || pageOcrUpdate.state === "processing") && (
                        <button type="button" className="min-h-11 px-3" onClick={() => { reflowOcrRef.current.cancel(); setPageOcrUpdate({ ...pageOcrUpdate, state: "cancelled" }); }}>Cancel</button>
                      )}
                    </div>
                    <progress className="mt-2 w-full" max="100" value={pageOcrUpdate.progress} />
                  </div>
                )}
              </div>
            ) : isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-muted-foreground">{t("viewer.loadingPdf")}</div>
              </div>
            ) : (
              <div className="mx-auto flex w-full min-w-max flex-col items-center gap-6">
                {shouldVirtualize && topSpacerHeight > 0 && (
                  <div
                    aria-hidden="true"
                    style={{ height: `${Math.max(0, Math.round(topSpacerHeight))}px` }}
                    className="w-full"
                  />
                )}
                {Array.from({ length: Math.max(0, virtualEndPage - virtualStartPage + 1) }, (_, offset) => {
                  const pageNum = virtualStartPage + offset;
                  const index = pageNum - 1;
                  return (
                    <PdfPageViewWrapper
                      embeddedLinks={embeddedLinks}
                      key={pageNum}
                      pdf={pdf}
                      documentId={documentId}
                      scrollContainerRef={scrollContainerRef}
                      isReaderActive={isReaderActive}
                      pageIndex={index}
                      scale={pageScales[index] ?? scale}
                      rotation={fixedView.rotation}
                      eventBus={eventBusRef.current!}
                      highlights={getHighlightsForPage(pageNum)}
                      selectionPdfRects={selectionPdfRectsByPage?.get(pageNum) ?? null}
                      ocrActive={(selectingFigure || ocr.flowState !== "idle") && pageNum === pageNumber}
                      onTextLayerReady={handleTextLayerReady}
                      onViewportChange={handleViewportChange}
                      onSlotRef={handleSlotRef}
                      onCanvasRef={handleCanvasRef}
                      onTextSelectionAvailability={setPageTextSelectionAvailability}
                      onCharLayoutReady={handleCharLayoutReady}
                      style={fallbackPageStyle}
                    >
                      {/* Canonical layout debug overlay (task 8.5). */}
                      {isPdfReflowDebugEnabled() && canonicalPipelineActive
                        && canonicalPages.get(pageNum)?.state === "ready" ? (() => {
                          const model = canonicalPages.get(pageNum)!;
                          const pageScale = pageScales[index] ?? scale;
                          // The render applies the viewer rotation, so its CSS
                          // size swaps model dims on quarter-rotated pages.
                          const quarter = model.rotation % 180 === 90;
                          return (
                            <PdfCanonicalDebugOverlay
                              page={model}
                              rotation={model.rotation}
                              viewportWidth={(quarter ? model.height : model.width) * pageScale}
                              viewportHeight={(quarter ? model.width : model.height) * pageScale}
                            />
                          );
                        })() : null}
                      {selectingFigure && pageNum === pageNumber && (
                        <OcrRegionSelector
                          key={"figure:" + pageNum}
                          getCanvas={() => canvasRefs.current[index]}
                          isActive={true}
                          purpose="figure"
                          onCancel={() => setFigureSelection(null)}
                          onRegionSelected={(rect) => {
                            const canvas = canvasRefs.current[index];
                            if (!canvas) return;
                            try {
                              const crop = cropPdfFigure(canvas, rect);
                              setFigureSelection(null);
                              setFigureCaptureError(null);
                              setFigurePreview({ crop, documentId, page: pageNum });
                            } catch {
                              setFigureCaptureError("Couldn’t capture that area. Try selecting a different-sized box.");
                            }
                          }}
                        />
                      )}
                      {/* OCR region selection and overlays - only on current page */}
                      {!selectingFigure && ocr.flowState !== "idle" && pageNum === pageNumber && (
                        <>
                          {ocr.flowState === "selecting" && (
                            <OcrRegionSelector
                              canvasRef={{ current: canvasRefs.current[index] }}
                              isActive={true}
                              onRegionSelected={(rect) => {
                                const canvas = canvasRefs.current[index];
                                if (canvas) ocr.handleRegionSelected(rect, canvas);
                              }}
                              onCancel={ocr.exitOcrMode}
                            />
                          )}
                          {(ocr.flowState === "processing" || ocr.flowState === "previewing" || ocr.flowState === "error") && ocr.selectedRect && (() => {
                            const canvas = canvasRefs.current[index];
                            if (!canvas) return null;
                            const cssScale = canvas.getBoundingClientRect().width / canvas.width;
                            return (
                              <>
                                {ocr.flowState === "processing" && (
                                  <OcrProgressOverlay
                                    selectionRect={ocr.selectedRect}
                                    cssScale={cssScale}
                                    progress={0}
                                    status="Processing..."
                                  />
                                )}
                                {(ocr.flowState === "previewing" || ocr.flowState === "error") && (
                                  <OcrTextPreview
                                    ocrResult={ocr.ocrResult}
                                    editedText={ocr.editedText}
                                    language={ocr.language}
                                    isLoading={false}
                                    error={ocr.error}
                                    selectionRect={ocr.selectedRect}
                                    cssScale={cssScale}
                                    canvasRect={canvas.getBoundingClientRect()}
                                    onTextChange={ocr.setEditedText}
                                    onLanguageChange={ocr.setLanguage}
                                    onCreateExtract={() => {
                                      const text = ocr.editedText.trim();
                                      if (text && onOcrExtractText) {
                                        onOcrExtractText(text, pageNumber);
                                        ocr.exitOcrMode();
                                      }
                                    }}
                                    onRetry={() => ocr.retryOcr()}
                                    onCancel={ocr.exitOcrMode}
                                  />
                                )}
                              </>
                            );
                          })()}
                        </>
                      )}
                    </PdfPageViewWrapper>
                  );
                })}
                {shouldVirtualize && bottomSpacerHeight > 0 && (
                  <div
                    aria-hidden="true"
                    style={{ height: `${Math.max(0, Math.round(bottomSpacerHeight))}px` }}
                    className="w-full"
                  />
                )}
              </div>
            )}
          </div>
          </ReaderTapZones>

          {showMobileSettings && isPhone && (
            <div className="fixed inset-0 z-[80] flex items-end bg-black/45" onClick={() => setShowMobileSettings(false)}>
              <div
                className="w-full rounded-t-2xl bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 text-foreground shadow-2xl"
                onClick={(event) => event.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="PDF reading settings"
              >
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-semibold">Reading settings</h2>
                  <button type="button" className="flex min-h-11 min-w-11 items-center justify-center" onClick={() => setShowMobileSettings(false)} aria-label="Close settings">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <label className="mb-4 block text-sm">
                  Text size <span className="float-right tabular-nums">{mobilePreferences.reflowFontSize}px</span>
                  <input className="mt-2 w-full" type="range" min="15" max="30" value={mobilePreferences.reflowFontSize} onChange={(event) => updateMobilePreferences({ reflowFontSize: Number(event.target.value) })} />
                </label>
                <label className="mb-4 block text-sm">
                  Line spacing <span className="float-right tabular-nums">{mobilePreferences.reflowLineHeight.toFixed(2)}</span>
                  <input className="mt-2 w-full" type="range" min="1.3" max="2.2" step="0.05" value={mobilePreferences.reflowLineHeight} onChange={(event) => updateMobilePreferences({ reflowLineHeight: Number(event.target.value) })} />
                </label>
                <label className="mb-4 block text-sm">
                  Page margins <span className="float-right tabular-nums">{mobilePreferences.reflowMargin}px</span>
                  <input className="mt-2 w-full" type="range" min="0" max="36" value={mobilePreferences.reflowMargin} onChange={(event) => updateMobilePreferences({ reflowMargin: Number(event.target.value) })} />
                </label>
                <div className="mb-4 grid grid-cols-3 gap-2" aria-label="Font family">
                  {(["serif", "sans-serif", "monospace"] as const).map((font) => (
                    <button key={font} type="button" className={cn("min-h-11 rounded-md border px-2 text-sm", mobilePreferences.reflowFontFamily === font && "border-primary bg-primary/10")} onClick={() => updateMobilePreferences({ reflowFontFamily: font })}>{font}</button>
                  ))}
                </div>
                <div className="mb-4 grid grid-cols-3 gap-2" aria-label="Text direction">
                  {(["auto", "ltr", "rtl"] as const).map((direction) => (
                    <button key={direction} type="button" className={cn("min-h-11 rounded-md border px-2 uppercase", mobilePreferences.reflowDirection === direction && "border-primary bg-primary/10")} onClick={() => updateMobilePreferences({ reflowDirection: direction })}>{direction}</button>
                  ))}
                </div>
                <div className="mb-4 grid grid-cols-3 gap-2" aria-label="Reader theme">
                  {(["system", "light", "dark"] as const).map((theme) => (
                    <button key={theme} type="button" className={cn("min-h-11 rounded-md border px-2", mobilePreferences.reflowTheme === theme && "border-primary bg-primary/10")} onClick={() => updateMobilePreferences({ reflowTheme: theme })}>{theme}</button>
                  ))}
                </div>
                <div className="mb-4 grid grid-cols-3 gap-2" aria-label="Image scaling">
                  {(["fit", "original", "hide"] as const).map((imageScaling) => (
                    <button key={imageScaling} type="button" className={cn("min-h-11 rounded-md border px-2", mobilePreferences.reflowImageScaling === imageScaling && "border-primary bg-primary/10")} onClick={() => updateMobilePreferences({ reflowImageScaling: imageScaling })}>{imageScaling}</button>
                  ))}
                </div>
                <div className="mb-4 grid grid-cols-2 gap-2" aria-label="Original page layout">
                  {(["fit-width", "fit-page", "crop", "columns"] as const).map((mode) => (
                    <button key={mode} type="button" className={cn("min-h-11 rounded-md border px-2 text-sm", mobilePreferences.fixedMobileMode === mode && "border-primary bg-primary/10")} onClick={() => applyFixedMobileMode(mode)}>{mode.replace("-", " ")}</button>
                  ))}
                </div>
                {mobilePreferences.fixedMobileMode === "columns" && (
                  <label className="mb-4 block text-sm">
                    Document columns
                    <select className="mt-2 min-h-11 w-full rounded-md border border-border bg-background px-3" value={mobilePreferences.fixedColumns} onChange={(event) => updateMobilePreferences({ fixedColumns: Number(event.target.value) })}>
                      <option value={1}>1 column</option>
                      <option value={2}>2 columns</option>
                      <option value={3}>3 columns</option>
                    </select>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {(["ltr", "rtl"] as const).map((direction) => <button key={direction} type="button" className={cn("min-h-11 rounded-md border uppercase", mobilePreferences.fixedColumnDirection === direction && "border-primary bg-primary/10")} onClick={() => updateMobilePreferences({ fixedColumnDirection: direction })}>{direction}</button>)}
                    </div>
                    <span className="mt-3 block">Panel overlap {Math.round(mobilePreferences.fixedColumnOverlap * 100)}%</span>
                    <input className="mt-1 w-full" type="range" min="0" max="0.25" step="0.01" value={mobilePreferences.fixedColumnOverlap} onChange={(event) => updateMobilePreferences({ fixedColumnOverlap: Number(event.target.value) })} />
                  </label>
                )}
                <button
                  type="button"
                  className="min-h-11 w-full rounded-md border border-border text-sm font-medium"
                  onClick={() => updateSettingsCategory("documents", { pdfSettings: { ...pdfSettings, ...mobilePreferences } })}
                >
                  Use these defaults for new PDFs
                </button>
              </div>
            </div>
          )}

          {/* Page Navigation Footer */}
          {numPages > 0 && !isLoading && (!isPhone || mobileChromeVisible) && (
            <div className="flex items-center justify-center gap-4 p-3 border-t border-border bg-card text-xs text-muted-foreground">
              <span>Use arrow keys to navigate</span>
              <span>•</span>
              <span>{selectionStatusLabel}</span>
              <span>•</span>
              <button
                onClick={() => setShowTOC(!showTOC)}
                className="hover:text-foreground transition-colors"
              >
                Toggle TOC
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Selection Popup - Floating context menu for text selection. Wrapped so
          mousedowns on the popup can be distinguished from clicks outside any
          PDF page (which clear the persisted selection). */}
      <div ref={selectionPopupHostRef}>
        <SelectionPopup
          visible={persistedSelection.popupVisible && !isPhone && !selectionPopupSuppressed}
          selectionRect={persistedSelection.popupRect}
          selectedText={persistedSelection.selectedText}
          onHighlight={handleHighlight}
          onHighlightWithDialog={handleHighlightWithDialog}
          onCopy={handleCopy}
          onAddNote={handleAddNote}
          onDismiss={handlePopupDismiss}
        />
      </div>
    </div>
  );
}
