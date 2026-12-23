import { useSessionCheckpoint } from "../../lib/learning-runtime/useSessionSurface";
import { useActiveLearningSpan } from "../../lib/learning-runtime/useActiveLearningSpan";
import { useResolvedThemeAppearance } from '../../themes/appearanceContext';
import { paperReaderCss } from '../../themes/paperMaterialCss';
import { createRetryableLazy } from "../../utils/retryableLazy";
import { RatingOrb } from "../review/RatingOrb";
import { useReaderStopSession } from "../../lib/readingContinuation/useReaderStopSession";
import { videoReadingCheckpoint } from "../../lib/readingContinuation/videoCheckpoint";
import { ReadingStopActions, ReadingStopUnavailable, type ReadingStopActionsProps } from "./ReadingStopActions";
import type { VideoViewerContext } from "../../lib/ai/assistant/scopes";
import { lazy as lazyTranslation, Suspense as TranslationSuspense } from "react";
import { usePaletteSelection, getPaletteSelection, type PaletteSelection } from "../../commandPalette/selectionTranslation";
import { requestDestinationAction } from "../../commandPalette/destinationActions";
import { textAnnotationTargetsAtPoint, type ReaderContextMenuPayload, type PersistedEpubHighlight } from "./annotationContextMenu";
import {
  isDesktopSelectionInViewerContent,
  isMobileSelectionInViewerContent,
  shouldDismissFloatingExtractForMouseEvent,
} from "./documentSelectionBoundary";
import { AnnotationRemovalMenu } from "./AnnotationRemovalMenu";
import { PdfAnnotationsPanel, type PdfAnnotationDraft, type PdfAnnotationsRequest } from "./PdfAnnotationsPanel";
import { pdfAnnotationFromExtract, type PdfAnnotation } from "../../lib/pdf/annotationModel";
import { miningPayloadToFlashcardProvenance } from "../../lib/languageMining/provenance";
import { emitUserInteraction, emitInteractionFeedback } from "../../lib/feedback/orchestrator";
import { playDocumentRatedSound } from "../../utils/soundService";
import { useEffect, useImperativeHandle, useLayoutEffect, useState, useRef, useCallback, useMemo, lazy, Suspense, type CSSProperties, type Ref } from "react";
import { createPortal } from "react-dom";
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Brain,
  CardsThree,
  CaretLeft,
  CaretRight,
  CheckCircle,
  CircleNotch,
  CornersIn,
  CornersOut,
  EyeSlash,
  FileCode,
  Flag,
  Gear,
  Headphones,
  Highlighter,
  Lightbulb,
  List,
  MagnifyingGlass,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  ShareNetwork,
  SidebarSimple,
  Sparkle,
  Star,
  TextT,
  Translate,
  WarningCircle,
  X,
  ArrowSquareOut,
  BookmarkSimple,
  Copy,
  Globe,
  Question,
} from "@phosphor-icons/react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useDocumentStore, useTabsStore, useQueueStore } from "../../stores";
import { useSmartTaggingQueueStore } from "../../stores/smartTaggingQueueStore";
import { useShallow } from "zustand/react/shallow";
import { convertFileSrc, isNativeMobile, isTauri, openExternal } from "../../lib/tauri";
import { markBusy } from "../../lib/memoryScenario/activity";
import { shouldUseNativePdfRangeSource } from "./pdfFeatureFlags";
import { useMobileShell } from "../../hooks/useMobileShell";
import { resolveReadingControlsPosition, useSettingsStore } from "../../stores/settingsStore";
import { handleVolumeRockerNavigation } from "../../utils/volumeRockerNavigation";
import { hasActiveMediaPlayback } from "../../utils/mediaPlayback";
import { attachIframePointerActivityForwarder } from "../../utils/iframePointerActivity";
import { ContextMenu, ContextMenuItemType, type ContextMenuItem } from "../common/ContextMenu";
import { PDFViewer, type PdfViewerNavigationRequest } from "./PDFViewer";
import { MarkdownViewer } from "./MarkdownViewer";
import type { PdfSpeechPage } from "./PDFViewer";
import type { PdfTextWindow } from "../../utils/assistantContext";
import {
  buildDOMSectionInput,
  buildPdfSpeechPageInput,
  extractSpeechSectionsFromDOM,
  type EpubSpeechSection,
} from "../../utils/ttsTextExtraction";
import {
  selectionContextToTTSAnchor,
  sourceAnchorToTTSStartAnchor,
  type SpeechSectionInput,
  type SourceAnchor,
  type TTSStartAnchor,
} from "../../utils/readerSpeechIndex";
import { foldForMatch } from "../../utils/readerSpeechIndex";
import { assessPdfPagesTextUsability } from "../../lib/timedText/pdfScannedDetection";
import {
  findFirstVisibleWord,
  flatOffsetOfWord,
} from "../../utils/visibleText";
import { ImageViewer } from "./ImageViewer";
import {
  NATIVE_READER_POINTER_MOVE_EVENT,
  readNativeReaderPointerPoint,
  resolveHoveredImageElement,
  useLinuxEpubMenuRegion,
} from "./linuxEpubMenu";
import { EmbeddedImageViewer, type EmbeddedImageRequest } from "./EmbeddedImageViewer";
import { attachEmbeddedImageViewer, embeddedImageViewerCss, type EmbeddedImageOpenDetails } from "./embeddedImageDom";
import { XThreadViewer, isXThreadDocument } from "./XThreadViewer";
import { StructuredDocumentViewer } from "../notebooklm/artifacts/StructuredDocumentViewer";
import { EPUBViewer } from "./EPUBViewer";
import { YouTubeViewer } from "./YouTubeViewer";
import { LocalVideoPlayer } from "./LocalVideoPlayerWrapper";
import { AudiobookViewer } from "./AudiobookViewer";
import { GLOBAL_AUDIO_PLAYBACK_ENABLED } from "../../services/audio/audioPlaybackRollout";
import { selectHasActiveAudio, useAudioPlaybackStore } from "../../stores/audioPlaybackStore";
import { findSessionByDocumentId } from "../../api/recordingSessions";
import type { RecordingSession } from "../../types/recordingSession";
import { getAudioEditionByDocument } from "../../api/audioEditions";
import { formatTimeRange, getVideoExtract, type VideoExtract } from "../../api/video-extracts";

const LearningStudio = createRetryableLazy("LearningStudio", () =>
  import("../recording/LearningStudio").then((m) => ({ default: m.LearningStudio }))
);
import { ExtractsList } from "../extracts/ExtractsList";
import { LearningCardsList } from "../learning/LearningCardsList";
import { EditableContentPalette } from "../common/EditableContentPalette";
import { useToast } from "../common/Toast";
import { tourAnchor } from "../onboarding/tour/anchors";
import { CreateExtractDialog } from "../extracts/CreateExtractDialog";
import { QACreatorPopup } from "../extracts/QACreatorPopup";
import { ReaderVisualLessonDialog } from "../study-plans/lessons/ReaderVisualLessonDialog";
import { SocraticMarginThread } from "./SocraticMarginThread";
import { isEditableEventTarget } from "../queue/EndOfItemTriageBar";
import { EditExtractDialog } from "../extracts/EditExtractDialog";
import type { PdfRegionMarkupKind, PdfSelectionContext, SelectionContext, TextSelectionContext, EpubSelectionContext } from "../../types/selection";
import { createExtract, type Extract } from "../../api/extracts";
import { shouldAutoExtract } from "./extractModeGate";
import { QueueNavigationControls } from "../queue/QueueNavigationControls";
import { resolveDisplaySlider, getPriorityInfo } from "../documents/usePriorityPopup";
import { dispatchPriorityCommit } from "../../services/priority/priorityCommit";
import { DocumentMinimap, type MinimapSegment } from "./DocumentMinimap";
import { useInlineExtraction, flashAnimationStyles } from "../../hooks/useInlineExtraction";
import { useToastExtract } from "../../hooks/useToastExtract";
import { useVimReading } from "../../hooks/useVimReading";
import { VimModeIndicator } from "./VimModeIndicator";
import { markItemViewed } from "../../lib/queueSession";
import { useQueueNavigation } from "../../hooks/useQueueNavigation";
import { useContextualBack } from "../../lib/contextualBack";
import { cn } from "../../utils";
import { eventMatchesCombo, getShortcutCombo, matchingReadingShortcut, useShortcutStore } from "../common/KeyboardShortcuts";
import { usePriorityPopup } from "../documents/usePriorityPopup";
import * as documentsApi from "../../api/documents";
import { createLearningItem, generateLearningItemsFromExtract } from "../../api/learning-items";
import { handleAutoGeneration, handleAutoSummarization } from "../../utils/aiExtractUtils";
import { updateDocumentProgressAuto } from "../../api/documents";
import { rateDocumentEngaging } from "../../api/algorithm";
import type { ReviewRating } from "../../api/review";
import { autoExtractWithCache, ensureGLMOllamaRuntime, ensureOCRConfig, isAutoExtractEnabled } from "../../utils/documentAutoExtract";
import { ocrPdfFile } from "../../api/ocrCommands";
import { renderMarkdown } from "../../utils/markdown";
import { processHtmlContent, processPlainTextContent, resolveDocumentHtmlBaseUrl } from "../../utils/documentImport";
import { lookupDictionary, type DictionaryResult } from "../../utils/dictionaryLookup";
import { recordReadingSession } from "../../utils/readingSpeed";
import type { DocumentInitialJump, ExtractSourceContext } from "../../types/extractNavigation";
import type { DocumentSearchState } from "../../types/searchHit";
import { ReaderTTSControls, type ReaderTTSHandle } from "../common/ReaderTTSControls";
import { useIsActiveTab, usePaneId, useTabId } from "../common/Tabs/TabContent";
import { useStudyTrail } from "../../lib/study-plans/reading/trailController";
import { useStudyTrailReader } from "../../lib/study-plans/reading/useStudyTrailReader";
import { StudyTrailControls } from "./StudyTrailControls";
import { GuidedReadingPanel } from "./GuidedReadingPanel";
import { useTabReactivation } from "../../hooks/useTabReactivation";
import { generateShareUrl, copyShareLink, DocumentState, parseStateFromUrl } from "../../lib/shareLink";
import { usePdfUrlState } from "../../hooks/usePdfUrlState";
import { dispatchCommandPaletteOpen, isCommandPaletteOpenShortcut } from "../../utils/commandPaletteShortcut";
import {
  flushAllViewStateWrites,
  getPreferredViewStateKey,
  getViewState,
  getViewStateKey,
  getViewStateKeyCandidates,
  parseViewState,
  setViewState,
} from "../../lib/readerPosition";
import type { ViewState } from "../../types/readerPosition";
import { saveDocumentPosition, cfiPosition, pagePosition } from "../../api/position";
import { readerScrollCheckpoint as getUnifiedPositionForDocument } from "./readerScrollCheckpoint";
import type { DocumentPosition } from "../../types/position";
import { useExtractStore } from "../../stores/extractStore";
import { useVimModeStore } from "../../stores/vimModeStore";
import { usePaletteActionListener } from "../../commandPalette/paletteActionEvents";
import { buildSelectionContext } from "../../utils/vim/selectionContext";
import { extractYouTubeVideoId } from "../../utils/youtubeEmbed";
import {
  SelectionActionsSheet,
  passageAroundSelection,
  type SelectionAiAction,
} from "./SelectionActionsSheet";
import { LearnThisProposalSheet } from "../learn/LearnThisProposalSheet";
import { AskSheet, type AskSheetRequest } from "../assistant/AskSheet";
import { getVisibleSectionText } from "./askSheetHelpers";
import { RecallPromptOverlay } from "./RecallPromptOverlay";
import { useRecallPrompts } from "./useRecallPrompts";
import { useAiAvailability } from "../../lib/ai/useAiAvailability";
import {
  buildPdfSelectionExtractPayload,
  getPdfExtractBlockReason,
  isValidPdfSelection,
  canUsePdfSelectionAction,
  type PdfTextSelectionCapability,
} from "./pdfTextSelection";
import { createScrollDismissGate, isSuppressedSelection } from "./touchSelectionDismissal";
import { useSelectionInteraction } from "./selectionInteraction/useSelectionInteraction";
import type { CapturedSelection, SelectionSurface } from "./selectionInteraction/machine";
import { usePassageScoring } from "./passageScoring/usePassageScoring";
import {
  PassageScoreOverlay,
} from "./passageScoring/PassageScoreOverlay";
import type { PassageActionHandlers } from "./passageScoring/usePassageScoring";
import type { PassageAdapter, PassageLocator } from "./passageScoring/types";
import { PdfPassageAdapter } from "./passageScoring/adapters/pdf";
import { PdfMappedBlockAdapter } from "./passageScoring/adapters/pdfMapped";
import { DomBlockPassageAdapter } from "./passageScoring/adapters/domBlocks";
import { EpubPassageAdapter, type PassageContentDocumentEntry } from "./passageScoring/adapters/epub";
import { buildRenderedSourceText } from "./passageScoring/adapters/sourceText";
import { sha256Short } from "./passageScoring/hash";
import { SelectionActionBar, type SelectionBarAction } from "./selectionInteraction/SelectionActionBar";
import {
  getSelectionActions,
  isSelectionAiActionId,
  selectionActionLabelKey,
  type SelectionActionDescriptor,
  type SelectionActionId,
} from "./selectionInteraction/selectionActionRegistry";
import { attachHtmlSelectionBridge } from "./selectionInteraction/htmlSelectionBridge";
import { isSecondaryContextMenuClick } from "./selectionInteraction/adapters";
import { recordSelectionActionInvocation } from "./selectionInteraction/selectionActionUsage";
import { placeAnchoredBar, type BarPlacement } from "./selectionInteraction/geometry";
import { copySelectionTextToClipboard } from "./SelectionPopup";
import { useI18n } from "../../lib/i18n";
import { useTheme } from "../../contexts/ThemeContext";
import type { StoredHighlight } from "./HighlightLayer";
import { normalizePdfHighlightColor } from "../../utils/highlightColors";
import { applyAnchoredTextHighlights, buildIframeTextSelectionContext, buildTextSelectionContext, type AnchoredTextHighlight } from "../../utils/textHighlights";
import { findQuoteRange, wrapRangeTextWithMark } from "../../utils/selectionAnchors";
import { anchorFromEventTarget, buildArticleLinkMenuItems, classifyArticleLink } from "../../utils/articleLinks";
import { FlashcardStudioModal } from "../review/FlashcardStudioModal";
import { LanguageReaderDomBridge } from "../language/LanguageReaderDomBridge";
import type { PdfCanonicalPage } from "../../types/pdfCanonical";
import { resolveLocalMediaSource, type ResolvedLocalMediaSource } from "./localMediaSource";
import { logAudiobookDiagnostic } from "../../lib/audiobookDiagnostics";
import type { EpubVimRuntime, PdfVimRuntime } from "../../utils/vim/readerRuntimes";
import { InlineDocumentTitle } from "./InlineDocumentTitle";
import { DueDateRescheduleControl } from "./DueDateRescheduleControl";
import { ItemStatsButton } from "../stats/ItemStatsButton";
import type { SectionNode } from "../../utils/sectionIndex";
import type { MarketingSceneApplication } from "../../lib/marketingCapture/sceneApplicators";
import { classifyHtmlReader } from "./htmlReader/documentKind";
import { isReimportFromSourceEligible } from "./htmlReader/reimportEligibility";
import { prepareHtmlDocument } from "./htmlReader/prepareHtmlDocument";
import { ensureReaderStylesheet } from "./htmlReader/readerStylesheet";
import { useArticleAssetRenderUrls } from "./htmlReader/useArticleAssetRenderUrls";
import {
  buildArticleReaderStyles,
  syncCanonicalOverflowAccessibility,
} from "./htmlReader/articleReaderStyles";
import { buildCompatibilityReaderStyles } from "./htmlReader/compatibilityReaderStyles";
import { resolveReaderThemeTokens } from "./htmlReader/readerThemeTokens";
import { attachInterfaceZoomToIframe } from "../../lib/interfaceZoom/iframeForwarding";

const READER_FOCUS_EVENT = "plethora-reader-focus-mode-change";
const READER_FOCUS_CLASS = "plethora-reader-focus-mode";

// Helper to format seconds as MM:SS or HH:MM:SS
function formatTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

type ViewMode = "document" | "extracts" | "cards";
const SelectionTranslationDialog = lazyTranslation(() => import("./SelectionTranslationDialog").then((module) => ({ default: module.SelectionTranslationDialog })));

type PdfViewMode = "pdf" | "ocr-html";

type DocumentType = "pdf" | "epub" | "markdown" | "html" | "youtube" | "video" | "audio" | "image" | "other";
const MARKDOWN_WIDTH_STORAGE_KEY = "plethora.markdown.width-ch";
const MARKDOWN_MIN_WIDTH_CH = 80;
const MARKDOWN_MAX_WIDTH_CH = 180;
const MARKDOWN_DEFAULT_WIDTH_CH = 120;
const MARKDOWN_LEGACY_DEFAULT_WIDTH_CH = 82;
const MARKETING_CAPTURE_CARD = {
  question: "Why does highlighting often fail as study?",
  answer: "It tags importance without encoding: little paraphrase, retrieval, or association. Later recognition of yellow text is mistaken for recall.",
  tags: ["encoding", "memory"],
} as const;

function findMarketingCaptureTextRange(doc: Document, targetText: string): Range | null {
  const root = doc.body;
  if (!root || !targetText) return null;
  const walker = doc.createTreeWalker(root, 4); // NodeFilter.SHOW_TEXT
  const nodes: Text[] = [];
  let combined = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const textNode = node as Text;
    nodes.push(textNode);
    combined += textNode.data;
  }
  const start = combined.indexOf(targetText);
  if (start < 0) return null;
  const end = start + targetText.length;
  let offset = 0;
  let startNode: Text | null = null;
  let endNode: Text | null = null;
  let startOffset = 0;
  let endOffset = 0;
  for (const node of nodes) {
    const nextOffset = offset + node.data.length;
    if (!startNode && start >= offset && start < nextOffset) {
      startNode = node;
      startOffset = start - offset;
    }
    if (endNode === null && end > offset && end <= nextOffset) {
      endNode = node;
      endOffset = end - offset;
      break;
    }
    offset = nextOffset;
  }
  if (!startNode || !endNode) return null;
  const range = doc.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

const DOCUMENT_TYPES: DocumentType[] = ["pdf", "epub", "markdown", "html", "youtube", "video", "audio", "image"];
const AUDIO_EXTENSIONS = new Set(["mp3", "wav", "m4a", "m4b", "aac", "ogg", "flac", "opus", "wma", "aiff"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "webm", "mov", "mkv", "avi", "m4v"]);
const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif", "heic", "heif", "tiff", "tif"]);

const normalizeDocumentType = (value?: string): DocumentType | undefined => {
  if (!value) return undefined;
  const normalized = value.toLowerCase();
  if (DOCUMENT_TYPES.includes(normalized as DocumentType)) {
    return normalized as DocumentType;
  }
  if (normalized === "md" || normalized === "markdown") return "markdown";
  if (normalized === "htm" || normalized === "html") return "html";
  if (AUDIO_EXTENSIONS.has(normalized)) return "audio";
  if (VIDEO_EXTENSIONS.has(normalized)) return "video";
  if (IMAGE_EXTENSIONS.has(normalized)) return "image";
  return undefined;
};

const isEditableBrowserArticleDocument = (doc?: {
  fileType?: string;
  metadata?: {
    source?: string;
    browserImportMode?: string;
    articleHtml?: string;
  };
}) => {
  if (!doc) return false;
  const normalizedType = normalizeDocumentType(doc.fileType);
  return (
    doc.metadata?.source === "browser_extension" &&
    (normalizedType === "html" || normalizedType === "markdown")
  );
};

const sanitizeHtmlDocumentForIframe = (html: string): string => {
  if (typeof DOMParser === "undefined") return html;

  const parsed = new DOMParser().parseFromString(html, "text/html");
  parsed.querySelectorAll("script").forEach((node) => node.remove());

  return `<!DOCTYPE html>\n${parsed.documentElement.outerHTML}`;
};

function isPdfSelectionContext(value: unknown): value is PdfSelectionContext {
  return Boolean(value && typeof value === "object" && (value as { type?: string }).type === "pdf");
}

function isTextSelectionContext(value: unknown): value is TextSelectionContext {
  return Boolean(value && typeof value === "object" && (value as { type?: string }).type === "text");
}

function isEpubSelectionContext(value: unknown): value is EpubSelectionContext {
  return Boolean(value && typeof value === "object" && (value as { type?: string }).type === "epub");
}

function computeExtractPageNumber(params: {
  selectionContext: unknown;
  viewerPageNumber: number;
  scrollPercent: number | undefined;
  totalPages: number;
  isEpubDoc: boolean;
}): number {
  if (isPdfSelectionContext(params.selectionContext)) {
    return params.selectionContext.pages[0]?.pageNumber ?? params.viewerPageNumber;
  }
  if (params.isEpubDoc && params.totalPages > 0 && params.scrollPercent != null) {
    return Math.max(1, Math.ceil((params.scrollPercent / 100) * params.totalPages));
  }
  return params.viewerPageNumber;
}

function toExtractDialogColor(color?: string): string | undefined {
  switch (color) {
    case "yellow":
      return "#fef08a";
    case "green":
      return "#bbf7d0";
    case "blue":
      return "#bfdbfe";
    case "pink":
      return "#fbcfe8";
    case "purple":
      return "#e9d5ff";
    default:
      return color;
  }
}

/**
 * Anchored passage → existing navigation/extract payload. Missing mapping
 * stays undefined; it is never guessed.
 */
const passageRootIds = new WeakMap<Element, number>();
const passageObjectIds = new WeakMap<object, number>();
let nextPassageRootId = 1;

/** Stable per-element id so root replacement rebuilds the adapter, but
 * repeated notifications with the same mounted roots do not. */
function passageRootIdentity(root: Element | null | undefined): string {
  if (!root) return "0";
  let id = passageRootIds.get(root);
  if (id === undefined) {
    id = nextPassageRootId++;
    passageRootIds.set(root, id);
  }
  return String(id);
}

/** Deterministic OCR text page split shared by rendering and passage mapping. */
function splitOcrTextIntoPages(
  text: string,
  pageCount: number
): Array<{ pageNumber: number; text: string }> {
  if (!text.trim()) return [{ pageNumber: 1, text: "" }];
  if (pageCount <= 1) return [{ pageNumber: 1, text }];
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((para) => para.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return [{ pageNumber: 1, text }];
  const paragraphsPerPage = Math.max(1, Math.ceil(paragraphs.length / pageCount));
  const pages: Array<{ pageNumber: number; text: string }> = [];
  for (let i = 0; i < paragraphs.length; i += paragraphsPerPage) {
    pages.push({
      pageNumber: pages.length + 1,
      text: paragraphs.slice(i, i + paragraphsPerPage).join("\n\n"),
    });
  }
  return pages;
}

function passageObjectIdentity(value: object | null | undefined): string {
  if (!value) return "0";
  let id = passageObjectIds.get(value);
  if (id === undefined) {
    id = nextPassageRootId++;
    passageObjectIds.set(value, id);
  }
  return String(id);
}

function passagePageNumber(locator: PassageLocator): number | undefined {
  return locator.kind === "pdf" ? locator.pageNumber : undefined;
}

function selectionContextForPassage(
  locator: PassageLocator,
  text: string,
  documentId: string,
  projectedRects: Array<{ x: number; y: number; width: number; height: number }> | null
): SelectionContext | null {
  if (locator.kind === "pdf") {
    return {
      type: "pdf",
      documentId,
      pages: [
        {
          pageNumber: locator.pageNumber,
          viewportRects: (projectedRects ?? []).map((rect) => ({
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height,
          })),
          pdfRects: [],
        },
      ],
    } satisfies PdfSelectionContext;
  }
  if (locator.kind === "epub") {
    return {
      type: "epub",
      documentId,
      cfiRange: locator.cfiRange,
      selectedText: text,
    } satisfies EpubSelectionContext;
  }
  return {
    type: "text",
    surface: locator.kind === "markdown" ? "markdown" : "html",
    documentId,
    startOffset: locator.startOffset,
    endOffset: locator.endOffset,
    selectedText: text,
    anchor: { textQuote: { exact: text, prefix: "", suffix: "" } },
  } satisfies TextSelectionContext;
}


interface DocumentViewerProps {
  documentId: string;
  /**
   * When true, the viewer is being rendered inside another reading surface
   * (eg Scroll Mode) and should not render its own top chrome.
   */
  embedded?: boolean;
  clearSelectionRef?: Ref<() => void>;
  onSelectionChange?: (selection: string) => void;
  onScrollPositionChange?: (state: { pageNumber: number; scrollPercent: number }) => void;
  initialViewMode?: ViewMode;
  highlightQuery?: string;
  initialJump?: DocumentInitialJump;
  /** Exact loaded HTML source, not a loading or metadata-only signal. */
  onReadableHtml?: (source: { id: string; revision: string }) => void;
  /** Exact loaded foreground source across HTML, PDF, EPUB, and media formats. */
  onReadableSource?: (source: {
    id: string;
    revision: string;
    format: "html" | "pdf" | "epub" | "audio" | "video" | "other";
  }) => void;
  /** Called when the active document fails to load usable content. */
  onLoadFailure?: (id: string, reason: string) => void;
  onReadingControlsDock?: (element: HTMLDivElement | null) => void;
  readingStopUnavailable?: boolean;
  /** Provided only by a host that owns an activated reader session. */
  readingStopSession?: null | (Omit<ReadingStopActionsProps, "commit"> & {
    priorPosition?: DocumentPosition | null;
    commit: (requestId: string, action: import("../../lib/readingContinuation/model").Action,
      capture: () => import("../../types/position").DocumentPosition | null) => Promise<import("./ReadingStopActions").ReadingStopReceipt>;
  });
  autoPlay?: boolean;
  onPdfContextTextChange?: (text: string, window?: PdfTextWindow) => void;
  onPdfOcrContextTextChange?: (text: string | null) => void;
  contextPageWindow?: number;
  onExtractCreated?: (extract: Extract, sourceContext?: ExtractSourceContext) => void;
  extractPostCreateBehavior?: "show-extracts" | "stay-in-reader";
  focusedExtractId?: string;
  /** Video extract to open at its segment bounds. */
  focusedVideoExtractId?: string;
  extractSourceContext?: ExtractSourceContext;
  onVideoContextChange?: (context: VideoViewerContext | null) => void;
  onMediaSectionsChange?: (sections: SectionNode[]) => void;
  hideRatingOrbs?: boolean;
  /**
   * Origin the document was opened from. Only "queue" (active review) keeps
   * the inline rating orbs. Any other origin (or undefined) hides them. Combined
   * with `hideRatingOrbs` into `shouldHideRatingOrbs`.
   */
  openedFrom?: string;
  onEnded?: () => void;
  onArchive?: () => void;
  /** Use the owning queue item's priority target instead of this document's. */
  onPriorityShortcut?: () => void;
  /**
   * Open the document directly in the Audio Edition player (AudiobooksTab
   * "Listen", "Listen from here"). Text documents with a generated edition
   * render the audio player instead of the reading surface when set.
   */
  listenToEdition?: boolean;
  captureReader?: MarketingSceneApplication["reader"];
  captureCardPreview?: MarketingSceneApplication["cardPreview"];
  /**
   * This reader tab was opened from flashcard review ("View source"): shows
   * the "Back to flashcard" return affordance. The review tab stays mounted
   * behind this one, so its session state is intact on return.
   */
  reviewReturn?: boolean;
  /** Coordinated Read vs. Study presentation mode owned by DocumentViewerWrapper. */
  presentationMode?: "read" | "study";
  onEnterStudyMode?: (options?: { selectionText?: string | null }) => void;
  onExitStudyMode?: () => void;
  onRegisterPromoteFlashcard?: (handler: ((prompt: string, explanation: string) => void) | null) => void;
  studyJumpRequest?: {
    id: number;
    quote?: string;
    locator?: import("../../types/searchHit").ExactSearchHitLocation;
  } | null;
}

type ViewerSearchDirection = "next" | "prev";

interface ViewerSearchNavigationRequest {
  direction: ViewerSearchDirection;
  nonce: number;
  targetIndex?: number;
}

type ViewerSearchState = DocumentSearchState;

const DEFAULT_VIEWER_SEARCH_STATE: ViewerSearchState = {
  supported: true,
  available: true,
  totalMatches: 0,
  activeMatchIndex: 0,
};

function ReaderPriorityChip({
  doc,
  onOpenPopup,
  className,
}: {
  doc: { prioritySlider?: number; priorityRating?: number };
  onOpenPopup: () => void;
  className?: string;
}) {
  const slider = resolveDisplaySlider(doc);
  const info = getPriorityInfo(slider);

  return (
    <button
      type="button"
      onClick={onOpenPopup}
      title={`Priority · ${slider}`}
      aria-label="Set priority"
      className={cn(
        "flex items-center gap-1 px-2 h-8 rounded-md text-xs font-medium border border-border bg-muted/40 hover:bg-muted transition-colors flex-shrink-0",
        className,
      )}
    >
      <Flag className="h-3.5 w-3.5" style={{ color: info.color }} fill={info.color} />
      <span style={{ color: info.color }}>{slider}</span>
    </button>
  );
}

export function DocumentViewer({
  documentId,
  embedded = false,
  clearSelectionRef,
  onSelectionChange,
  onScrollPositionChange,
  initialViewMode,
  highlightQuery,
  initialJump: requestedJump,
  readingStopSession: suppliedReadingSession,
  readingStopUnavailable: suppliedReadingStopUnavailable,
  onReadingControlsDock,
  onReadableHtml,
  onReadableSource,
  onLoadFailure,
  autoPlay,
  onPdfContextTextChange,
  onPdfOcrContextTextChange,
  contextPageWindow,
  onExtractCreated,
  extractPostCreateBehavior = "show-extracts",
  focusedExtractId,
  focusedVideoExtractId,
  extractSourceContext,
  onVideoContextChange,
  onMediaSectionsChange,
  hideRatingOrbs = false,
  openedFrom,
  onEnded,
  onArchive,
  onPriorityShortcut,
  listenToEdition,
  captureReader,
  captureCardPreview,
  reviewReturn,
  presentationMode = "read",
  onEnterStudyMode,
  onExitStudyMode,
  onRegisterPromoteFlashcard,
  studyJumpRequest,
}: DocumentViewerProps) {
  useActiveLearningSpan(
    {
      modality: "reading",
      surface: "reader",
      entityKind: "document",
      entityId: documentId,
      documentId,
    },
    Boolean(documentId),
  );
  const toast = useToast();
  const { t } = useI18n();
  const { theme, themes: availableThemes, previewThemeId } = useTheme();
  // Rating orbs are a queue-review affordance: hide them when the caller opts
  // out (Scroll Mode renders its own overlay) or when the document was opened
  // outside the queue (library browsing, search, recents, restored tabs, etc.).
  const stopHost = useReaderStopSession(
    suppliedReadingSession === undefined && !focusedExtractId && !focusedVideoExtractId
      ? documentId : undefined
  );
  const readingStopSession = suppliedReadingSession === undefined ? stopHost.session : suppliedReadingSession;
  const initialJump = requestedJump ?? stopHost.session?.initialJump;
  const shouldHideRatingOrbs = Boolean(readingStopSession) ||
    (suppliedReadingSession === undefined && !stopHost.legacyAllowed) ||
    hideRatingOrbs || openedFrom !== "queue";
  const [focusedVideoExtract, setFocusedVideoExtract] = useState<VideoExtract | null>(null);
  const [focusedVideoExtractError, setFocusedVideoExtractError] = useState<string | null>(null);
  const [dismissedVideoFocusId, setDismissedVideoFocusId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFocusedVideoExtractError(null);
    if (!focusedVideoExtractId || focusedVideoExtractId === dismissedVideoFocusId) {
      setFocusedVideoExtract(null);
      return () => { cancelled = true; };
    }
    void getVideoExtract(focusedVideoExtractId)
      .then((extract) => {
        if (cancelled) return;
        if (!extract || extract.document_id !== documentId) {
          setFocusedVideoExtract(null);
          setFocusedVideoExtractError("This segment does not belong to the open source video.");
          return;
        }
        setFocusedVideoExtract(extract);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFocusedVideoExtract(null);
        setFocusedVideoExtractError(error instanceof Error ? error.message : "Could not open this video segment.");
      });
    return () => { cancelled = true; };
  }, [focusedVideoExtractId, documentId, dismissedVideoFocusId]);

  const focusedVideoBanner = focusedVideoExtract ? (
    <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2 text-sm">
      <div className="min-w-0">
        <div className="truncate font-medium text-foreground">{focusedVideoExtract.title}</div>
        <div className="text-xs text-muted-foreground">{formatTimeRange(focusedVideoExtract)}</div>
      </div>
      <button
        type="button"
        className="shrink-0 rounded border border-border bg-background px-2 py-1 text-xs text-foreground hover:bg-muted"
        onClick={() => {
          setDismissedVideoFocusId(focusedVideoExtract.id);
          setFocusedVideoExtract(null);
        }}
      >
        View full video
      </button>
    </div>
  ) : focusedVideoExtractError ? (
    <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
      {focusedVideoExtractError}
    </div>
  ) : null;

  const { hydrateDocument, setCurrentDocument, updateDocument, updateDocumentOptimistic } = useDocumentStore(
    useShallow(s => ({
      hydrateDocument: s.hydrateDocument,
      setCurrentDocument: s.setCurrentDocument,
      updateDocument: s.updateDocument,
      updateDocumentOptimistic: s.updateDocumentOptimistic,
    }))
  );
  const localDocument = useDocumentStore(s => s.documents.find(d => d.id === documentId));
  const globalCurrentDocument = useDocumentStore(s => s.currentDocument);
  const priorityPopup = usePriorityPopup({ updateDocument });

  // A tab may render while another document is still the store's shared
  // currentDocument. Never let that unrelated document determine this
  // viewer's type or loading state; the tab must stay keyed to its own id.
  const activeGlobalDocument =
    globalCurrentDocument?.id === documentId ? globalCurrentDocument : undefined;
  const localDocumentHasReaderData =
    Boolean(localDocument?.content?.trim()) || localDocument?.metadata != null;
  const currentDocument =
    localDocument && (localDocumentHasReaderData || !activeGlobalDocument)
      ? localDocument
      : activeGlobalDocument;
  const imageReferrerUrl =
    currentDocument?.metadata?.originalUrl ||
    currentDocument?.metadata?.url ||
    (currentDocument?.filePath?.startsWith("http") ? currentDocument.filePath : undefined);
  const { closeTab, tabs, updateTab, setActiveTab, findPaneContainingTab } = useTabsStore();
  const queueItems = useQueueStore(s => s.items);
  const reloadForCurrentMode = useQueueStore(s => s.reloadForCurrentMode);
  const { settings, updateSettings } = useSettingsStore();
  const preferredReadingControls = resolveReadingControlsPosition(settings.scrollQueue.readingControlsPosition);

  const paneId = usePaneId();
  const tabId = useTabId();
  const studyRequest = useStudyTrail((state) => tabId && state.tabId === tabId &&
    state.request?.assignment.documentId === documentId ? state.request : null);
  const hasStudyTrailControls = useStudyTrail((state) => Boolean(tabId && state.tabId === tabId && state.request));
  // TabContent already tracks the active tab for the current pane. Using that
  // context avoids a startup race where the tab store has not yet rebuilt its
  // pane indexes, which otherwise prevents the active viewer from hydrating.
  const tabContextIsActive = useIsActiveTab();
  const isTabActive = tabContextIsActive;

  const renameDocument = useCallback(async (title: string) => {
    const result = await updateDocumentOptimistic(documentId, { title });
    if (!result.success) {
      toast.error(t("viewer.renameFailed"));
      return false;
    }

    emitUserInteraction("action.committed");
    for (const tab of tabs) {
      if (tab.data?.documentId === documentId) updateTab(tab.id, { title });
    }
    const matchingQueueIds = useQueueStore.getState().items
      .filter((item) => item.documentId === documentId)
      .map((item) => item.id);
    useQueueStore.getState().applyItemDeltas(matchingQueueIds, { documentTitle: title });
    return true;
  }, [documentId, tabs, t, toast, updateDocumentOptimistic, updateTab]);

  const [pageNumber, setPageNumber] = useState(1);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [scale, setScale] = useState(1.0);
  const [zoomMode, setZoomMode] = useState<"custom" | "fit-width" | "fit-page">("fit-width");
  const [fileData, setFileData] = useState<Uint8Array | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [useNativePdfRange, setUseNativePdfRange] = useState(false);
  const [epubUrl, setEpubUrl] = useState<string | null>(null);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [isHtmlFrameReady, setIsHtmlFrameReady] = useState(false);
  const [htmlFrameRevision, setHtmlFrameRevision] = useState(0);
  const [mediaSource, setMediaSource] = useState<ResolvedLocalMediaSource | null>(null);
  const mediaSourceRef = useRef<ResolvedLocalMediaSource | null>(null);
  const mediaSourceRequestRef = useRef(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pagesRendered, setPagesRendered] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(focusedExtractId ? "extracts" : initialViewMode ?? "document");
  const studyModeOpen = presentationMode === "study";
  const [displayedDocumentId, setDisplayedDocumentId] = useState<string | null>(null);
  const isDocumentView = viewMode === "document";
  useEffect(() => {
    if (isDocumentView && documentId) setDisplayedDocumentId(documentId);
  }, [documentId, isDocumentView]);
  const [isPaletteMode, setIsPaletteMode] = useState(false);
  const [isExtractMode, setIsExtractMode] = useState(false);
  const [videoContext, setVideoContext] = useState<VideoViewerContext | null>(null);
  const videoStopSampleRef = useRef<{ documentId: string; seconds: number } | null>(null);
  const epubReadingCfiRef = useRef<(() => string | null) | null>(null);
  const readingSessionStartRef = useRef(Date.now());
  const containerRef = useRef<HTMLDivElement>(null);
  const getDocumentScrollContainer = useCallback(
    () => containerRef.current?.querySelector<HTMLDivElement>("div[data-document-scroll-container]") ?? null,
    [],
  );

  // Expose explicit flashcard promotion to StudyModeWorkspace via FlashcardStudioModal
  useEffect(() => {
    if (!onRegisterPromoteFlashcard) return;
    onRegisterPromoteFlashcard((prompt, explanation) => {
      setFlashcardStudioSeed({
        key: `study-mode:${documentId}:${Date.now()}`,
        documentId,
        excerpt: `${prompt}\n\n${explanation}`.trim(),
        initialQuestion: prompt.trim(),
        initialAnswer: explanation.trim(),
        draftCardType: "qa",
        resetDraftCards: true,
        autoEditDraft: true,
        deckTag: currentDocument?.title ?? null,
      });
    });
    return () => onRegisterPromoteFlashcard(null);
  }, [currentDocument?.title, documentId, onRegisterPromoteFlashcard]);

  // Handle explicit citation jump requests from StudyModeWorkspace
  const lastHandledStudyJumpIdRef = useRef<number>(0);
  useEffect(() => {
    if (!studyJumpRequest || studyJumpRequest.id === lastHandledStudyJumpIdRef.current) return;
    lastHandledStudyJumpIdRef.current = studyJumpRequest.id;
    const loc = studyJumpRequest.locator;
    if (loc?.kind === "pdf" && typeof loc.pageNumber === "number") {
      setPageNumber(Math.max(1, loc.pageNumber));
    } else if (loc && "scrollPercent" in loc && typeof loc.scrollPercent === "number") {
      const container = getDocumentScrollContainer();
      if (container) {
        const pct = loc.scrollPercent > 1 ? loc.scrollPercent / 100 : loc.scrollPercent;
        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        container.scrollTo({ top: pct * maxScroll, behavior: "smooth" });
      }
    }
  }, [getDocumentScrollContainer, studyJumpRequest]);

  // Clear transient video context when switching documents.
  useEffect(() => {
    setVideoContext(null);
    readingSessionStartRef.current = Date.now();
  }, [documentId]);

  // Resolve associated recording session if this document is owned by one (Task 2.1)
  const [recordingSession, setRecordingSession] = useState<RecordingSession | null>(null);
  useEffect(() => {
    let active = true;
    if (!currentDocument?.id) {
      setRecordingSession(null);
      return;
    }
    findSessionByDocumentId(currentDocument.id)
      .then((sess) => {
        if (active) {
          setRecordingSession(sess);
        }
      })
      .catch(() => {
        if (active) {
          setRecordingSession(null);
        }
      });
    return () => {
      active = false;
    };
  }, [currentDocument?.id]);

  useEffect(() => {
    const onLanguageSrsDraft = (event: Event) => {
      const draft = (event as CustomEvent<{ question?: string; answer?: string; documentId?: string; draftKey?: string; provenance?: { profileId?: string; sourceAnchor?: unknown; origin?: string }; interactionMetadata?: { sourceFingerprint?: string } }>).detail;
      if (!draft?.question?.trim() || (draft.documentId && draft.documentId !== documentId)) return;
      setFlashcardStudioSeed({
        key: `language-practice-draft-${draft.draftKey ?? Date.now()}`,
        documentId: draft.documentId ?? documentId,
        excerpt: `${draft.question.trim()}\n${draft.answer?.trim() ?? ""}`,
        draftCardType: "qa",
        resetDraftCards: true,
        autoEditDraft: true,
        deckTag: "language",
        languageProvenance: { ...draft.provenance, sourceFingerprint: draft.interactionMetadata?.sourceFingerprint, origin: draft.provenance?.origin ?? "sentence" },
      });
    };
    window.addEventListener("plethora-language-srs-draft", onLanguageSrsDraft);
    return () => window.removeEventListener("plethora-language-srs-draft", onLanguageSrsDraft);
  }, [documentId]);

  useEffect(() => {
    return () => {
      if (!currentDocument) return;
      const minutesSpent = (Date.now() - readingSessionStartRef.current) / 60000;
      if (minutesSpent < 0.5) return;
      const plainText = String(currentDocument.content || "").replace(/<[^>]+>/g, " ");
      const wordsRead = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
      const normalizedDocType = normalizeDocumentType(String(currentDocument.fileType || "")) || "other";
      recordReadingSession({
        docType: normalizedDocType,
        wordsRead,
        minutesSpent,
      });
    };
  }, [currentDocument]);

  // Notify parent of video context changes
  useEffect(() => {
    onVideoContextChange?.(videoContext);
  }, [videoContext, onVideoContextChange]);

  // Inject flash animation styles for inline extraction
  useEffect(() => {
    const styleId = "inline-extraction-styles";
    if (document.getElementById(styleId)) return;
    
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = flashAnimationStyles;
    document.head.appendChild(style);
    
    return () => {
      style.remove();
    };
  }, []);

  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewerSearchState, setViewerSearchState] = useState<ViewerSearchState>(DEFAULT_VIEWER_SEARCH_STATE);
  const [viewerSearchNavRequest, setViewerSearchNavRequest] = useState<ViewerSearchNavigationRequest | null>(null);
  const [markdownWidthCh, setMarkdownWidthCh] = useState<number>(() => {
    if (typeof window === "undefined") return MARKDOWN_DEFAULT_WIDTH_CH;
    const raw = window.localStorage.getItem(MARKDOWN_WIDTH_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : NaN;
    if (Number.isNaN(parsed)) return MARKDOWN_DEFAULT_WIDTH_CH;
    // Migrate old default to the new wider default automatically.
    if (parsed === MARKDOWN_LEGACY_DEFAULT_WIDTH_CH) return MARKDOWN_DEFAULT_WIDTH_CH;
    return Math.min(MARKDOWN_MAX_WIDTH_CH, Math.max(MARKDOWN_MIN_WIDTH_CH, parsed));
  });
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [iframeElement, setIframeElement] = useState<HTMLIFrameElement | null>(null);
  const [htmlFrameLoadSequence, setHtmlFrameLoadSequence] = useState(0);
  const [embeddedImage, setEmbeddedImage] = useState<EmbeddedImageRequest | null>(null);
  const openEmbeddedImage = useCallback((image: EmbeddedImageOpenDetails) => {
    setEmbeddedImage({ ...image });
  }, []);
  const genericImageDescription = t("viewer.genericImageDescription");
  useEffect(() => {
    setEmbeddedImage(null);
  }, [currentDocument?.id]);
  const [marketingCapturePlacement, setMarketingCapturePlacement] = useState<BarPlacement | null>(null);
  const [marketingCaptureRegion, setMarketingCaptureRegion] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const marketingCaptureAppliedRef = useRef<{
    frame: HTMLIFrameElement;
    key: string;
  } | null>(null);
  const setIframeRef = useCallback((element: HTMLIFrameElement | null) => {
    iframeRef.current = element;
    setIframeElement((current) => current === element ? current : element);
  }, []);
  const htmlViewerContainerRef = useRef<HTMLDivElement | null>(null);
  const htmlSearchMatchesRef = useRef<HTMLElement[]>([]);
  const [showHtmlSettings, setShowHtmlSettings] = useState(false);
  const viewerSearchNavCounterRef = useRef(0);
  const jumpTextQuote =
    initialJump && "textQuote" in initialJump && typeof initialJump.textQuote === "string" && initialJump.textQuote.trim()
      ? initialJump.textQuote.trim()
      : undefined;
  const jumpHighlightQuery = jumpTextQuote ?? (highlightQuery?.trim() ? highlightQuery.trim() : undefined);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const exitAppFullscreen = useCallback(() => {
    if (!isFullscreen) return false;
    // Native mobile fullscreen is owned by the operating system. The app
    // handles Back only for the browser Fullscreen API and its reader-focus
    // fallback mode.
    if (isNativeMobile()) return false;

    const fullscreenDocument = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      msExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element | null;
      msFullscreenElement?: Element | null;
    };
    const fullscreenElement = document.fullscreenElement ||
      fullscreenDocument.webkitFullscreenElement || fullscreenDocument.msFullscreenElement;
    const exit = document.exitFullscreen ?? fullscreenDocument.webkitExitFullscreen ?? fullscreenDocument.msExitFullscreen;

    if (!fullscreenElement || !exit) {
      // Reader-focus fallback is app state rather than an OS/browser surface.
      setIsFullscreen(false);
      return true;
    }

    try {
      const result = exit.call(document);
      void Promise.resolve(result).catch(() => setIsFullscreen(false));
    } catch {
      setIsFullscreen(false);
    }
    return true;
  }, [isFullscreen]);
  useContextualBack(exitAppFullscreen, {
    priority: 10,
    owner: paneId && tabId ? { scope: "view", paneId, tabId } : undefined,
    isEligible: () => isFullscreen && !isNativeMobile(),
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [minimapPosition, setMinimapPosition] = useState(0); // 0-1
  const [ocrContextText, setOcrContextText] = useState<string | null>(null);
  const [readerContextText, setReaderContextText] = useState<string>("");
  // Section-structured speech text for anchored TTS (null while unresolved —
  // ReaderTTSControls then falls back to indexing the flat text).
  const [speechSections, setSpeechSections] = useState<SpeechSectionInput[] | null>(null);
  // Imperative TTS handle: selection "Read from here" and TOC retargeting.
  const ttsHandleRef = useRef<ReaderTTSHandle | null>(null);
  // Section-key → iframe body for anchored spoken-word highlighting (EPUB).
  const [epubSectionContainers, setEpubSectionContainers] = useState<Map<string, HTMLElement>>(
    () => new Map(),
  );

  const [epubAdvanceSignal, setEpubAdvanceSignal] = useState(0);

  const [epubIframeWindow, setEpubIframeWindow] = useState<Window | null>(null);

  // Infer fileType from filePath if it's missing (legacy data or import issue)
  const inferFileType = (doc?: typeof currentDocument): DocumentType => {
    if (!doc) return "other";
    if (doc.fileType && doc.fileType !== "other") {
      const normalized = normalizeDocumentType(doc.fileType);
      if (normalized) return normalized;
    }
    if (doc.filePath?.startsWith("kindle://") ||
      doc.metadata?.source === "kindle-clippings") {
      return "markdown";
    }
    // Fallback: infer from file extension
    const ext = doc.filePath?.split(".").pop()?.toLowerCase();
    const inferred = normalizeDocumentType(ext);
    if (inferred) return inferred;
    if (doc.tags?.some((tag) => {
      const normalizedTag = tag.toLowerCase();
      return normalizedTag === "audiobook" || normalizedTag === "audio";
    })) {
      return "audio";
    }
    if (
      doc.fileType === "youtube" ||
      doc.filePath?.includes("youtube.com") ||
      doc.filePath?.includes("youtu.be") ||
      doc.metadata?.url?.includes("youtube.com") ||
      doc.metadata?.url?.includes("youtu.be") ||
      doc.metadata?.originalUrl?.includes("youtube.com") ||
      doc.metadata?.originalUrl?.includes("youtu.be")
    ) {
      return "youtube";
    }
    if (doc.content) {
      return "markdown";
    }
    return "other";
  };

  const [isEpubLoaded, setIsEpubLoaded] = useState(false);
  useEffect(() => {
    setIsEpubLoaded(false);
    setPagesRendered(false);
  }, [documentId]);

  const docType = inferFileType(currentDocument);
  const readingMediaPosition = readingStopSession?.priorPosition;
  const readingResumeSeconds = readingMediaPosition?.type === "time" ? readingMediaPosition.seconds : undefined;
  useEffect(() => {
    if (!isDocumentView || isLoading || currentDocument?.id !== documentId) return;
    const revision = currentDocument.contentHash || currentDocument.contentUpdatedAt;
    if (!revision) return;
    if (docType === "html") {
      if (!isHtmlFrameReady || !iframeElement?.contentDocument?.body?.textContent?.trim()) return;
      onReadableHtml?.({ id: documentId, revision });
      onReadableSource?.({ id: documentId, revision, format: "html" });
      return;
    }
    if (docType === "pdf") {
      if (!pagesRendered) return;
      onReadableSource?.({ id: documentId, revision, format: "pdf" });
      return;
    }
    if (docType === "epub") {
      if (!isEpubLoaded) return;
      onReadableSource?.({ id: documentId, revision, format: "epub" });
      return;
    }
    if (docType === "audio" || docType === "video") {
      if (!mediaSource) return;
      onReadableSource?.({ id: documentId, revision, format: docType });
      return;
    }
    if (currentDocument.content?.trim()) {
      onReadableSource?.({ id: documentId, revision, format: "other" });
    }
  }, [onReadableHtml, onReadableSource, docType, isDocumentView, isLoading, isHtmlFrameReady,
    pagesRendered, isEpubLoaded, mediaSource, currentDocument, documentId, iframeElement]);
  useEffect(() => {
    if (!onLoadFailure || isLoading || !documentId) return;
    if (!currentDocument) {
      onLoadFailure(documentId, "Document unavailable");
    }
  }, [onLoadFailure, isLoading, currentDocument, documentId]);
  useEffect(() => {
    if (docType !== "html" || !iframeElement?.contentDocument) return;
    return attachEmbeddedImageViewer({
      root: iframeElement.contentDocument,
      styleManagedByReader: true,
      genericLabel: genericImageDescription,
      open: openEmbeddedImage,
    });
  }, [docType, genericImageDescription, htmlFrameLoadSequence, iframeElement, openEmbeddedImage]);
  const [pdfTextLayerRoots, setPdfTextLayerRoots] = useState<(HTMLDivElement | null)[]>([]);
  const [pdfScrollContainer, setPdfScrollContainer] = useState<HTMLElement | null>(null);
  const [pdfCanonicalPages, setPdfCanonicalPages] = useState<ReadonlyMap<number, PdfCanonicalPage>>(() => new Map());
  const pdfChunkLevelHighlight = useMemo(() => {
    if (docType !== "pdf" || pdfCanonicalPages.size === 0) return false;
    const readyPages = [...pdfCanonicalPages.values()].filter((page) => page.state === "ready");
    if (!readyPages.length) return false;
    const usability = assessPdfPagesTextUsability(readyPages);
    return usability.usability !== "word-level";
  }, [docType, pdfCanonicalPages]);
  const [epubVimRuntime, setEpubVimRuntime] = useState<EpubVimRuntime | null>(null);
  const [pdfVimRuntime, setPdfVimRuntime] = useState<PdfVimRuntime | null>(null);
  const [markdownStudyRoot, setMarkdownStudyRoot] = useState<HTMLDivElement | null>(null);
  const [ocrTextRoot, setOcrTextRoot] = useState<HTMLDivElement | null>(null);
  const handlePdfTextLayersChange = useCallback((roots: (HTMLDivElement | null)[], container: HTMLElement | null) => {
    setPdfTextLayerRoots(roots);
    setPdfScrollContainer(container);
  }, []);

  // Auto-scroll TTS state
  const ttsScrollTargetRef = useRef(0);
  const ttsScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ocrResult, setOcrResult] = useState<{
    pages: Array<{ pageNumber: number; text: string }>;
    combinedText: string;
    format: "text" | "markdown" | "html";
    pageCount: number;
  } | null>(null);
  const [pdfViewMode, setPdfViewMode] = useState<PdfViewMode>("pdf");
  const pdfSectionContainers = useMemo(() => {
    if (docType !== "pdf" || pdfViewMode === "ocr-html") return null;
    const map = new Map<string, HTMLElement>();
    pdfTextLayerRoots.forEach((root, idx) => {
      if (root) map.set(`page:${idx + 1}`, root);
    });
    const scrollRoot = pdfScrollContainer;
    if (scrollRoot) {
      scrollRoot.querySelectorAll<HTMLElement>("[data-pdf-reflow-page]").forEach((el) => {
        const page = el.getAttribute("data-pdf-reflow-page");
        if (page) map.set(`page:${page}`, el);
      });
    }
    return map;
  }, [docType, pdfViewMode, pdfTextLayerRoots, pdfScrollContainer, pdfCanonicalPages]);
  const [isOcrConverting, setIsOcrConverting] = useState(false);
  const [restoreRequestId, setRestoreRequestId] = useState(0);
  const [pdfNavigationRequest, setPdfNavigationRequest] = useState<PdfViewerNavigationRequest | null>(null);
  const [pdfAnnotationsRequest, setPdfAnnotationsRequest] = useState<PdfAnnotationsRequest | null>(null);
  const [pdfRegionTool, setPdfRegionTool] = useState<{ documentId: string; kind: PdfRegionMarkupKind } | null>(null);
  const [restoreState, setRestoreState] = useState<ViewState | null>(null);
  // Start with auto-scroll suppressed until restoration completes (or we confirm there's no saved position)
  const [suppressPdfAutoScroll, setSuppressPdfAutoScroll] = useState(true);
  const restoreScrollDoneRef = useRef(false);
  const restorationInProgressRef = useRef(false);
  const scrollSaveTimeoutRef = useRef<number | null>(null);
  const observedScrollDocumentRef = useRef<string | null>(null);
  const htmlScrollTimeoutRef = useRef<number | null>(null);
  const htmlRestorationPendingRef = useRef<ViewState | null>(null);
  const htmlResumeReloadAtRef = useRef(0);
  const pendingViewStateRef = useRef<ViewState | null>(null);
  const lastViewStateRef = useRef<ViewState | null>(null);
  const pdfFingerprintRef = useRef<string | null>(null);
  const lastScrollStateRef = useRef<{
    pageNumber: number;
    scrollTop: number;
    scrollLeft: number;
    scrollHeight: number;
    clientHeight: number;
    scrollPercent: number;
    scale?: number;
  } | null>(null);
  const lastScrollMetaRef = useRef<{ storageKey?: string; documentId?: string | null } | null>(null);
  const skipStoredScrollRef = useRef(false);
  // Track current page number for cleanup to use
  const currentPageRef = useRef(pageNumber);
  const scaleRef = useRef(scale);
  const zoomModeRef = useRef(zoomMode);
  const viewModeRef = useRef(viewMode);

  const scrollStorageKey = currentDocument?.id
    ? `document-scroll-position:${currentDocument.id}`
    : undefined;
  const queueScrollTab = useMemo(
    () => tabs.find((tab) => tab.type === "queue-scroll") ?? null,
    [tabs]
  );

  const resumeQueueFromExtract = useCallback(() => {
    if (!queueScrollTab) return;
    const pane = findPaneContainingTab(queueScrollTab.id);
    if (!pane) return;
    setActiveTab(pane.id, queueScrollTab.id);
  }, [findPaneContainingTab, queueScrollTab, setActiveTab]);

  // "Back to flashcard": the review tab is a singleton that stayed mounted
  // behind this reader, so activating it restores the session verbatim
  // (queue position, flipped state, progress counters).
  const flashcardReturnTab = useMemo(
    () => tabs.find((tab) => tab.type === "review") ?? null,
    [tabs]
  );
  const returnToFlashcard = useCallback(() => {
    if (!flashcardReturnTab) return;
    const pane = findPaneContainingTab(flashcardReturnTab.id);
    if (!pane) return;
    setActiveTab(pane.id, flashcardReturnTab.id);
    // Focus back on the review surface so keyboard users resume grading
    // without a stray tab stop.
    requestAnimationFrame(() => {
      const reviewSurface = document.querySelector('[data-review-session-surface="true"]');
      if (reviewSurface instanceof HTMLElement) reviewSurface.focus();
    });
  }, [findPaneContainingTab, flashcardReturnTab, setActiveTab]);

  // Listen for fullscreen changes (for PWA/browser environment)
  useEffect(() => {
    if (isTauri()) return;

    const handleFullscreenChange = () => {
      const fullscreenElement = document.fullscreenElement ||
        (document as any).webkitFullscreenElement ||
        (document as any).msFullscreenElement;
      setIsFullscreen(!!fullscreenElement);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('msfullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('msfullscreenchange', handleFullscreenChange);
    };
  }, []);

  // In browser/PWA, entering document fullscreen should collapse app chrome and keep only
  // the reading surface (plus assistant panel where available in parent layouts).
  useEffect(() => {
    if (isTauri() || embedded) return;

    document.body.classList.toggle(READER_FOCUS_CLASS, isFullscreen);
    window.dispatchEvent(
      new CustomEvent(READER_FOCUS_EVENT, {
        detail: { active: isFullscreen },
      })
    );

    return () => {
      document.body.classList.remove(READER_FOCUS_CLASS);
      window.dispatchEvent(
        new CustomEvent(READER_FOCUS_EVENT, {
          detail: { active: false },
        })
      );
    };
  }, [embedded, isFullscreen]);

  const resolvePreferredViewStateKey = useCallback(
    (docId?: string | null) =>
      getPreferredViewStateKey({
        documentId: docId ?? currentDocument?.id ?? null,
        contentHash: currentDocument?.contentHash ?? null,
        pdfFingerprint: pdfFingerprintRef.current,
      }),
    [currentDocument?.contentHash, currentDocument?.id]
  );

  const resolveViewStateKeyCandidates = useCallback(
    (docId?: string | null) =>
      getViewStateKeyCandidates({
        documentId: docId ?? currentDocument?.id ?? null,
        contentHash: currentDocument?.contentHash ?? null,
        pdfFingerprint: pdfFingerprintRef.current,
      }),
    [currentDocument?.contentHash, currentDocument?.id]
  );

  // Audio Edition player mode (openspec add-audio-editions-and-hands-free-
  // study-mode): when a tab opens a document with `listenToEdition`, text
  // documents (EPUB/PDF/article) with a generated edition render the audio
  // player instead of the reading surface. For text documents we also probe
  // for a ready edition so the floating "Listen from here" control (task 4.2)
  // can appear. Audio documents always keep the player.
  const [readyEditionInfo, setReadyEditionInfo] = useState<{
    ready: boolean;
    totalDurationSec: number;
  }>({ ready: false, totalDurationSec: 0 });
  useEffect(() => {
    if (docType === "audio") {
      setReadyEditionInfo({ ready: false, totalDurationSec: 0 });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const edition = await getAudioEditionByDocument(documentId);
        if (!cancelled) {
          const readySections = (edition?.sections ?? []).filter(
            (s) => s.generationStatus === "ready"
          );
          setReadyEditionInfo({
            ready: readySections.length > 0,
            totalDurationSec: readySections.reduce((acc, s) => acc + (s.durationSec || 0), 0),
          });
        }
      } catch {
        if (!cancelled) setReadyEditionInfo({ ready: false, totalDurationSec: 0 });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [docType, documentId]);

  const hasReadyEdition = readyEditionInfo.ready;
  const renderEditionPlayer = docType === "audio" || (listenToEdition === true && hasReadyEdition);

  /** Open this document's Audio Edition player (task 4.2 "Listen from here"). */
  const openEditionPlayer = (fromSeconds: number) => {
    // Dynamic import: the wrapper imports this module, so a static import
    // here would create a load-time cycle.
    void import("./DocumentViewerWrapper").then(({ DocumentViewer: PlayerTab }) => {
      useTabsStore.getState().addTab({
        title: currentDocument.title,
        icon: <Headphones className="w-4 h-4 text-primary" />,
        type: "document-viewer",
        content: PlayerTab,
        closable: true,
        data: {
          documentId,
          listenToEdition: true,
          autoPlay: true,
          initialJump: { kind: "audio", timeSeconds: fromSeconds },
        },
      });
    });
  };

  const readingOcr = docType === "pdf" && pdfViewMode === "ocr-html" && !!ocrResult;
  const domSpeechSurface = readingOcr ? "pdf-ocr-html"
    : docType === "markdown" || docType === "html" ? docType : null;
  const domSpeechRoot = docType === "markdown" ? markdownStudyRoot
    : readingOcr && ocrResult.format !== "html" ? ocrTextRoot
    : domSpeechSurface && isHtmlFrameReady ? iframeElement?.contentDocument?.body : null;
  const highlightContainer = domSpeechRoot ?? (docType === "pdf" && !readingOcr ? pdfScrollContainer : null);

  const viewerSearchSupported = docType === "pdf" || docType === "epub" || docType === "markdown" || docType === "html" || docType === "youtube";
  const normalizedViewerSearchQuery = searchQuery.trim();
  const initialSearchQuery = highlightQuery?.trim() || jumpHighlightQuery || "";
  const effectiveEpubSearchQuery = normalizedViewerSearchQuery || (docType === "epub" ? initialSearchQuery : "");
  const reportViewerSearchState = useCallback((next: Partial<ViewerSearchState>) => {
    setViewerSearchState((prev) => {
      if (
        prev.totalMatches === (next.totalMatches ?? prev.totalMatches) &&
        prev.activeMatchIndex === (next.activeMatchIndex ?? prev.activeMatchIndex) &&
        prev.supported === (next.supported ?? prev.supported) &&
        prev.available === (next.available ?? prev.available) &&
        prev.unavailableReason === next.unavailableReason
      ) {
        return prev; // bail out — no actual change
      }
      return {
        ...prev,
        ...next,
        supported: next.supported ?? prev.supported,
        available: next.available ?? prev.available,
        totalMatches: next.totalMatches ?? prev.totalMatches,
        activeMatchIndex: next.activeMatchIndex ?? prev.activeMatchIndex,
        unavailableReason: next.unavailableReason,
      };
    });
  }, []);
  const canUseEditPalette = viewMode === "document"
    && (
      docType === "markdown"
      || docType === "html"
      || docType === "epub"
      || isEditableBrowserArticleDocument(currentDocument)
    );
  const buildExtractSourceContext = useCallback((): ExtractSourceContext | undefined => {
    const title = currentDocument?.title || localDocument?.title;
    if (!documentId || !title) return undefined;

    let sourceKind: ExtractSourceContext["sourceKind"] = "source";
    if (docType === "pdf" || docType === "epub" || docType === "markdown") {
      sourceKind = "book";
    } else if (
      docType === "html" ||
      docType === "youtube" ||
      isEditableBrowserArticleDocument(currentDocument ?? localDocument ?? undefined)
    ) {
      sourceKind = "article";
    }

    let jump: DocumentInitialJump | undefined;
    if (docType === "pdf") {
      jump = { kind: "pdf", pageNumber };
    } else if (docType === "epub" && currentDocument?.currentCfi) {
      jump = { kind: "epub", cfi: currentDocument.currentCfi };
    } else if (docType === "html") {
      jump = {
        kind: "html",
        scrollPercent: lastScrollStateRef.current?.scrollPercent ?? currentDocument?.currentScrollPercent ?? 0,
      };
    } else if (docType === "markdown") {
      jump = {
        kind: "markdown",
        scrollPercent: lastScrollStateRef.current?.scrollPercent ?? currentDocument?.currentScrollPercent ?? 0,
      };
    }

    return {
      documentId,
      sourceTitle: title,
      sourceKind,
      queueType: embedded ? "queue-scroll" : undefined,
      initialJump: jump,
    };
  }, [currentDocument, docType, documentId, embedded, localDocument, pageNumber]);

  useEffect(() => {
    htmlSearchMatchesRef.current = [];
    setViewerSearchNavRequest(null);
    setViewerSearchState({
      ...DEFAULT_VIEWER_SEARCH_STATE,
      supported: viewerSearchSupported,
      available: viewerSearchSupported,
      unavailableReason: undefined,
    });
  }, [documentId, viewerSearchSupported]);

  useEffect(() => {
    if (normalizedViewerSearchQuery) return;
    setViewerSearchState((prev) => ({
      ...prev,
      supported: viewerSearchSupported,
      available: viewerSearchSupported,
      totalMatches: 0,
      activeMatchIndex: 0,
      unavailableReason: undefined,
    }));
  }, [normalizedViewerSearchQuery, viewerSearchSupported]);

  useEffect(() => {
    setIsPaletteMode(false);
  }, [documentId]);

  useEffect(() => {
    return () => {
      if (mediaSourceRef.current?.revokeSrcOnDispose) {
        URL.revokeObjectURL(mediaSourceRef.current.src);
      }
    };
  }, []);

  useEffect(() => {
    if (viewMode !== "document") {
      setIsPaletteMode(false);
    }
  }, [viewMode]);

  const saveEditableDocumentContent = useCallback(async (content: string) => {
    if (!currentDocument) return;
    const updated = await documentsApi.updateDocumentContent(currentDocument.id, content);
    updateDocument(currentDocument.id, { content: updated.content ?? content });
    if (docType === "html") {
      setHtmlContent(updated.content ?? content);
    }
  }, [currentDocument, docType, updateDocument]);

  // Handle URL hash state changes (back/forward navigation)
  const handleUrlHashChange = useCallback((state: {
    pageNumber?: number;
    scale?: number;
    zoomMode?: "custom" | "fit-width" | "fit-page";
    scrollPercent?: number;
  }) => {
    if (state.pageNumber !== undefined) {
      setPageNumber(state.pageNumber);
    }
    if (state.scale !== undefined) {
      setScale(state.scale);
    }
    if (state.zoomMode !== undefined) {
      setZoomMode(state.zoomMode);
    }
    // Scroll percent will be handled by the restoration logic
    if (state.scrollPercent !== undefined) {
      // Trigger a restore with the scroll percent
      const container = getDocumentScrollContainer();
      if (container) {
        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        container.scrollTop = (state.scrollPercent / 100) * maxScroll;
      }
    }
  }, []);

  const enablePdfUrlSync = false;

  // URL hash state synchronization for PDF back/forward navigation
  const { pushState: pushUrlState } = usePdfUrlState(
    {
      pageNumber,
      scale,
      zoomMode,
      scrollPercent: lastScrollStateRef.current?.scrollPercent,
    },
    {
      enabled: enablePdfUrlSync && viewMode === "document" && docType === "pdf",
      debounceMs: 800,
      onHashChange: handleUrlHashChange,
    }
  );
  const hasDocumentHistory =
    (currentDocument?.reps ?? currentDocument?.readingCount ?? 0) > 0
    || !!currentDocument?.dateLastReviewed;

  useEffect(() => {
    lastScrollMetaRef.current = { storageKey: scrollStorageKey, documentId: currentDocument?.id ?? null };
  }, [scrollStorageKey, currentDocument?.id]);

  // Keep currentPageRef in sync with pageNumber state
  useEffect(() => {
    currentPageRef.current = pageNumber;
  }, [pageNumber]);

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    zoomModeRef.current = zoomMode;
  }, [zoomMode]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  // Track the last page user viewed, independent of scroll suppression
  // This ensures we save the correct page even if scroll handler was suppressed
  const lastViewedPageRef = useRef(pageNumber);
  useEffect(() => {
    lastViewedPageRef.current = pageNumber;
  }, [pageNumber]);

  const [selectedText, setSelectedText] = useState("");
  const [translationSelection, setTranslationSelection] = useState<PaletteSelection | null>(null);
  useEffect(() => { setTranslationSelection(null); }, [documentId, tabContextIsActive]);
  const [selectionContext, setSelectionContext] = useState<SelectionContext | null>(null);
  usePaletteSelection({ documentId, tabId, paneId, text: selectedText,
    sourceAnchor: { sourceType: docType === "pdf" || docType === "epub" || docType === "html" || docType === "markdown" ? docType : "text", documentId, sourceId: documentId, locator: { selection: JSON.stringify(selectionContext) } },
  }, tabContextIsActive);

  const [initialHighlightColor, setInitialHighlightColor] = useState<string | undefined>(undefined);
  const [pdfTextSelectionCapability, setPdfTextSelectionCapability] = useState<PdfTextSelectionCapability | null>(null);
  const [isExtractDialogOpen, setIsExtractDialogOpen] = useState(false);
  const [flashcardStudioSeed, setFlashcardStudioSeed] = useState<{ key: string; documentId?: string | null; excerpt?: string; initialQuestion?: string; initialAnswer?: string; draftCardType?: "qa" | "cloze" | "multiple-choice" | "image-occlusion" | null; imageAssetId?: string; resetDraftCards?: boolean; autoEditDraft?: boolean; extractId?: string; deckTag?: string | null; languageProvenance?: { profileId?: string; sourceAnchor?: unknown; sourceFingerprint?: string; origin?: string } } | null>(null);
  const [isDockedQAOpen, setIsDockedQAOpen] = useState(false);
  const [visualSelection, setVisualSelection] = useState<{ documentId: string; passage: string } | null>(null);
  useEffect(() => { setVisualSelection(null); }, [documentId, isDocumentView, isTabActive]);
  const [isSocraticMarginOpen, setIsSocraticMarginOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (!mod || event.altKey) return;
      const lower = event.key.toLowerCase();
      if (!event.shiftKey && lower === "j") {
        event.preventDefault();
        setIsSocraticMarginOpen((prev) => !prev);
      } else if (event.shiftKey && lower === "q") {
        event.preventDefault();
        setIsDockedQAOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onLanguageMiningDraft = (event: Event) => {
      const payload = (event as CustomEvent<{ sourceId?: string; documentId?: string; text?: string; context?: string; sourceFingerprint?: string; sourceAnchor?: unknown; mediaId?: string; mediaStartMs?: number; mediaEndMs?: number; mediaRange?: { mediaId: string; startMs: number; endMs: number } }>).detail;
      if (!payload?.text?.trim()) return;
      if (payload.documentId && payload.documentId !== documentId) return;
      setFlashcardStudioSeed({
        key: `language-mining-${payload.sourceId ?? documentId}-${payload.sourceFingerprint ?? Date.now()}`,
        documentId: payload.documentId ?? documentId,
        excerpt: payload.context?.trim() || payload.text.trim(),
        draftCardType: "qa",
        resetDraftCards: true,
        autoEditDraft: true,
        deckTag: "language",
        languageProvenance: miningPayloadToFlashcardProvenance(payload),
      });
    };
    window.addEventListener("plethora-language-mining-draft", onLanguageMiningDraft);
    return () => window.removeEventListener("plethora-language-mining-draft", onLanguageMiningDraft);
  }, [documentId]);
  const [dictionaryResult, setDictionaryResult] = useState<DictionaryResult | null>(null);
  const [isDictionaryLoading, setIsDictionaryLoading] = useState(false);
  const [contextMenuState, setContextMenuState] = useState<(ReaderContextMenuPayload & { visible: boolean }) | null>(null);
  const [lastSelection, setLastSelection] = useState("");
  const pdfClearSelectionRef = useRef<() => void>(null);

  // Guard that suppresses selection re-population for a short window after an
  // extract is created. On mobile (esp. EPUB/OCR-HTML), creating an extract
  // applies a highlight whose DOM mutation re-fires the viewer's selection
  // callback and resurrects `selectedText`/`lastSelection` — which keeps the
  // floating "Create Extract" button on screen (tapping it again makes a
  // duplicate). While this is set, `updateSelection` ignores incoming non-empty
  // selections so the button stays dismissed after creation.
  const suppressSelectionUntilRef = useRef(0);
  const lastDocumentIdRef = useRef<string | null>(null);
  const lastLoadedDocumentIdRef = useRef<string | null>(null); // Track successfully loaded documents
  const loadGenerationRef = useRef<number>(0);

  // Mobile PWA text selection state
  const [mobileSelection, setMobileSelection] = useState<{
    text: string;
    /** Selection plus surrounding block text, used as the AI passage. */
    passage: string;
    position: { x: number; y: number };
    showButton: boolean;
  }>({ text: "", passage: "", position: { x: 0, y: 0 }, showButton: false });
  // The actions sheet owns dismissal once it is open (scrim/Escape), so a
  // selection cleared by focusing the sheet's own input must not close it.
  const mobileSheetOpenRef = useRef(false);
  // Text of the selection currently surfaced to the touch actions sheet, and
  // of the one the user explicitly dismissed it for. Dismissal must NOT clear
  // the native selection on Android (removeAllRanges during the native action
  // mode wedges the WebView), so the live selection survives — without this
  // guard the next selectionchange would re-surface the same selection and
  // snap the sheet open. The key is TEXT, not offsets: reflow DOM churn
  // (lazy page sections appending around the live selection) shifts
  // anchor/focus offsets and would defeat an offset-keyed guard.
  const activeSelectionKeyRef = useRef<string | null>(null);
  const dismissedSelectionKeyRef = useRef<string | null>(null);
  // Timestamp of the last dismissal (diagnostics only — suppression is
  // gesture-cleared, not time-boxed; a fresh touchstart in the content or a
  // collapsed native selection re-enables the sheet for the same text).
  const dismissedSelectionAtRef = useRef(0);
  // Set when an AI action is picked from the selection context menu; drives the
  // result sheet. Null means no AI request is on screen.
  const [aiSheetRequest, setAiSheetRequest] = useState<{
    action: SelectionAiAction;
    text: string;
    passage: string;
  } | null>(null);
  // Mobile AskSheet (mobile-ask-sheet-library-qa): bottom-sheet composer +
  // docked answer cards, replacing the pill-menu Ask path when the
  // `askSheetMobile` flag is on. Null request = closed.
  const [askSheetRequest, setAskSheetRequest] = useState<AskSheetRequest | null>(null);
  const [askSheetOpen, setAskSheetOpen] = useState(false);
  const askSheetMobile = settings.features.askSheetMobile === true;
  // Passage extract-worthiness: an anchored suggestion can open the existing
  // extract editor with the exact source text, without synthesizing a DOM
  // selection. The request carries the validated locator, never a cloned Range.
  const [passageExtractRequest, setPassageExtractRequest] = useState<{
    text: string;
    locator: PassageLocator;
    selectionContext: SelectionContext | null;
    pageNumber?: number;
  } | null>(null);
  // EPUB rendition content documents registered for passage scoring (spine
  // switches add/remove entries; geometry is derived from the live iframe).
  const passageContentEntriesRef = useRef<PassageContentDocumentEntry[]>([]);
  const [passageContentVersion, setPassageContentVersion] = useState(0);
  // "Learn this" proposal request from the desktop context menu (task 2.3).
  const [learnThisRequest, setLearnThisRequest] = useState<{
    text: string;
    passage: string;
    extractId?: string;
    staticCandidates?: Array<{
      question: string;
      answer: string;
      cardType?: "qa";
      tags?: string[];
    }>;
    staticProvenance?: { provider: string; model?: string; modelClass: string };
  } | null>(null);
  const openMarketingLearnThis = useCallback(() => {
    if (!captureReader?.selection) return;
    const candidate = captureCardPreview ?? MARKETING_CAPTURE_CARD;
    setLearnThisRequest({
      text: captureReader.selection.text,
      passage: captureReader.selection.text,
      extractId: captureCardPreview?.sourceExtractId ?? captureReader.selection.extractId,
      staticCandidates: [{
        question: candidate.question,
        answer: candidate.answer,
        cardType: "qa",
        tags: [...candidate.tags],
      }],
      staticProvenance: { provider: "Plethora fixture", modelClass: "pre-authored" },
    });
  }, [captureCardPreview, captureReader]);

  useEffect(() => {
    if (!captureReader || docType !== "html" || !iframeElement || !isHtmlFrameReady) return;
    const applicationKey = `${documentId}:${captureReader.targetText}:${captureReader.selection ? "selected" : "open"}:${captureCardPreview ? "preview" : "reader"}`;
    if (
      marketingCaptureAppliedRef.current?.frame === iframeElement &&
      marketingCaptureAppliedRef.current.key === applicationKey
    ) return;
    marketingCaptureAppliedRef.current = { frame: iframeElement, key: applicationKey };
    const frameDoc = iframeElement.contentDocument;
    const frameWindow = iframeElement.contentWindow;
    if (!frameDoc || !frameWindow) return;
    const range = findMarketingCaptureTextRange(frameDoc, captureReader.targetText);
    if (!range) {
      document.body.dataset.marketingReaderReady = "error";
      document.body.dataset.marketingError = `Reader target not found: ${captureReader.targetText}`;
      return;
    }

    if (captureReader.selection) {
      const selection = frameWindow.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range.cloneRange());
    }

    let settleTimer = 0;
    let secondFrame = 0;
    let firstFrame = 0;
    // Let the normal reader restoration path finish first, then deliberately
    // position the exact text range. The app may restore saved progress just
    // after iframe load; positioning earlier would be overwritten on mobile.
    settleTimer = window.setTimeout(() => {
      const initialRect = range.getBoundingClientRect();
      const scrollingElement = frameDoc.scrollingElement ?? frameDoc.documentElement;
      const viewportHeight = scrollingElement.clientHeight || frameWindow.innerHeight;
      const targetScrollTop = Math.max(
        0,
        scrollingElement.scrollTop + initialRect.top - (viewportHeight - initialRect.height) / 2,
      );
      // The reader stylesheet enables smooth scrolling for human navigation.
      // Disable it for capture so readiness cannot race an in-flight animation.
      (scrollingElement as HTMLElement).style.setProperty("scroll-behavior", "auto", "important");
      frameDoc.documentElement.style.setProperty("scroll-behavior", "auto", "important");
      frameDoc.body?.style.setProperty("scroll-behavior", "auto", "important");
      scrollingElement.scrollTop = targetScrollTop;
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => {
        const localRect = range.getBoundingClientRect();
        const frameRect = iframeElement.getBoundingClientRect();
        const viewportRect = {
          left: frameRect.left + localRect.left,
          top: frameRect.top + localRect.top,
          width: Math.max(1, localRect.width),
          height: Math.max(1, localRect.height),
        };
        setMarketingCaptureRegion(viewportRect);
        setMarketingCapturePlacement(
          captureReader.selection && !captureCardPreview
            ? placeAnchoredBar(
                viewportRect,
                { width: 720, height: 54 },
                { width: window.innerWidth, height: window.innerHeight },
                { top: 8, right: 8, bottom: 8, left: 8 },
                { preferBelow: window.innerWidth < 768 },
              )
            : null,
        );
        if (captureCardPreview) openMarketingLearnThis();
        document.body.dataset.marketingReaderReady = "1";
        });
      });
    }, 1_000);

    return () => {
      window.clearTimeout(settleTimer);
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [captureCardPreview, captureReader, docType, documentId, iframeElement, isHtmlFrameReady, openMarketingLearnThis]);
  const aiAvailability = useAiAvailability("prompt", "interactive");
  const backgroundAiAvailability = useAiAvailability("prompt");
  // Phase-1 flag (default off): "Learn this" structured proposals.
  const aiLearnThisEnabled = useSettingsStore((s) => s.settings.features.aiLearnThis);
  // Phase-4 active recall (default off + mode kill switch, design D19).
  const aiActiveRecallEnabled = useSettingsStore((s) => s.settings.features.aiActiveRecall);
  const activeRecallMode = useSettingsStore((s) => s.settings.ai.activeRecallMode);
  // "Keep this question" promotion target: opens the Learn-this preview
  // sheet with a static, pre-accepted candidate (only acceptance creates a card).
  const [recallPromotion, setRecallPromotion] = useState<{
    question: string;
    expectedAnswer: string;
    conceptKeys: string[];
    passage: string;
  } | null>(null);
  // ── Selection-interaction controller V2 (overhaul-reader-selection-ux) ──
  // Ships behind the `selectionInteractionV2` flag (default off): the machine
  // owns suppression/settle/ready/action phases; touch UI visibility derives
  // from the phase, never from live selection text. Flag off = legacy paths.
  const selectionV2 = useSettingsStore((s) => s.settings.features.selectionInteractionV2);
  const selectionSurface = useMemo<SelectionSurface>(() => {
    if (docType === "epub") return "epub";
    if (docType === "pdf") return pdfViewMode === "ocr-html" ? "pdf-ocr-html" : "pdf-fixed";
    if (docType === "markdown") return "markdown";
    return "html";
  }, [docType, pdfViewMode]);
  const docTypeRef = useRef(docType);
  docTypeRef.current = docType;
  const selectionController = useSelectionInteraction({
    surface: selectionSurface,
    documentId: currentDocument?.id ?? null,
    enabled: selectionV2 && viewMode === "document" && Boolean(currentDocument),
    // Touches on modal dialogs (the overflow menu sheet, result sheet) must
    // not demote the machine — they are own-UI, not content gestures.
    isOwnUi: (target) =>
      target instanceof Element && target.closest('[role="dialog"]') !== null,
    getReaderContext: () => ({
      page: currentPageRef.current,
      scrollPercent: lastScrollStateRef.current?.scrollPercent ?? null,
    }),
    onReady: (sel) => {
      // Parity with the legacy stability effect: settled touch selections
      // drive the extract flows (selectedText/lastSelection) on non-PDF
      // surfaces, plus whatever anchor context the bridge captured.
      if (docTypeRef.current !== "pdf") {
        setSelectedText(sel.text);
        setLastSelection(sel.text);
        if (sel.selectionContext) setSelectionContext(sel.selectionContext as SelectionContext);
      }
    },
    onInvalidate: () => {
      // Reading context ended: abort any in-flight AI run + close derived UI.
      setAiSheetRequest(null);
      setContextMenuState(null);
    },
  });
  // Controller methods used inside hot callbacks — kept as a ref so callback
  // identities (updateSelection, context-menu builders) stay stable across
  // phase changes.
  const selectionControllerRef = useRef(selectionController);
  selectionControllerRef.current = selectionController;
  const selectionV2Ref = useRef(selectionV2);
  selectionV2Ref.current = selectionV2;

  const recallPrompts = useRecallPrompts({
    enabled: aiActiveRecallEnabled,
    mode: activeRecallMode,
    aiAvailable: backgroundAiAvailability.available,
    documentId: currentDocument?.id ?? null,
    documentTitle: currentDocument?.title ?? null,
    isSelecting: selectedText.trim().length > 0,
    // V2: real reflow/selection-interaction signal from the selection
    // controller — recall prompts pause while a selection interaction is
    // active (previously a hardcoded false placeholder).
    isReflowActive: selectionV2 && selectionController.phase !== "idle",
    // Media documents are playback surfaces — recall prompts stay suppressed.
    isPlaybackActive:
      docType === "video" || docType === "audio" || docType === "youtube",
    getScrollPercent: () => lastScrollStateRef.current?.scrollPercent ?? null,
  });
  // Touch selection UI shows on any mobile shell (native phone/tablet or narrow
  // browser/PWA) — not just PWA. The old `isPWA()` gate made it unreachable in
  // the native Android/iOS build.
  const isMobileTouch = useMobileShell();
  const readingControlsPosition = isMobileTouch && (embedded || preferredReadingControls !== "top")
    ? "bottom"
    : preferredReadingControls;
  const readingStopUnavailable = suppliedReadingSession === undefined
    ? stopHost.failed
    : suppliedReadingStopUnavailable;
  const isMobileTouchRef = useRef(isMobileTouch);
  isMobileTouchRef.current = isMobileTouch;
  const isEpubOrTextDoc =
    docType === "epub" ||
    docType === "markdown" ||
    docType === "html" ||
    docType === "other" ||
    (docType === "pdf" && pdfViewMode === "ocr-html");
  const activeExtractSelection = isEpubOrTextDoc
    ? (selectedText || lastSelection)
    : selectedText;
  const activeExtractSelectionRef = useRef(activeExtractSelection);
  activeExtractSelectionRef.current = activeExtractSelection;

  // V2 touch UI is gated to mobile shells; desktop keeps its context menu.
  const selectionV2Active = selectionV2 && isMobileTouch && viewMode === "document";

  // Non-PDF viewers already answer a long-press with the selection context
  // menu (itself a bottom sheet), so there the AI actions are rows in *that*
  // menu and this sheet only renders the result. PDF has no context menu — it
  // had the floating lightbulb — so there the sheet is the whole menu.
  //
  // It opens off `activeExtractSelection` rather than the DOM selection because
  // EPUB and HTML render inside an iframe, where the top-level
  // `window.getSelection()` feeding `mobileSelection` is always empty.
  const mobileSheetText = mobileSelection.text || activeExtractSelection;
  // On touch PDF surfaces the actions sheet must open ONLY from the
  // stability-gated selectionchange path below (mobileSelection.text) — never
  // straight off `activeExtractSelection`, which PDFViewer commits at the
  // first finger-lift, mid-gesture. That used to drop the modal scrim over
  // the native drag handles before the user could adjust the selection.
  const isPdfTouchSurface = isMobileTouch && docType === "pdf" && pdfViewMode !== "ocr-html";
  const mobileSheetSource = isPdfTouchSurface ? mobileSelection.text : mobileSheetText;
  const legacyMobileMenuSheetOpen =
    isMobileTouch && viewMode === "document" && Boolean(mobileSheetSource);
  // V2 (task 3.2): sheet openness derives from the controller phase (AI run,
  // visible result) — never from live selection text, so a collapsed native
  // selection can never unmount a running/result sheet. The full action menu
  // is the shared context menu, opened deliberately via the bar's ⋯.
  const mobileMenuSheetOpen = selectionV2
    ? selectionV2Active &&
      (selectionController.phase === "actionRunning" ||
        selectionController.phase === "resultVisible")
    : legacyMobileMenuSheetOpen;
  const mobileSheetOpen = mobileMenuSheetOpen || Boolean(aiSheetRequest);
  useEffect(() => {
    mobileSheetOpenRef.current = mobileSheetOpen;
  }, [mobileSheetOpen]);
  // Scroll dismissal targets only the selection menu sheet — the AI result
  // sheet scrolls its own content and must survive content scrolls.
  const mobileMenuSheetOpenRef = useRef(false);
  useEffect(() => {
    mobileMenuSheetOpenRef.current = mobileMenuSheetOpen;
  }, [mobileMenuSheetOpen]);

  // V2: register the HTML document's iframe (html docType renders inside an
  // iframe like EPUB) so selection activity there drives the machine too.
  // attachHtmlSelectionBridge is load-aware: a srcDoc navigation replaces
  // the iframe's Document after mount, and the bridge must re-attach to the
  // live document or touch selections never reach the machine (only the
  // native system pill would show — EPUB re-registers per spine item for the
  // same reason). See selectionInteraction/htmlSelectionBridge.ts.
  useEffect(() => {
    if (!selectionV2 || docType !== "html" || !iframeElement) return;
    return attachHtmlSelectionBridge({
      frame: iframeElement,
      controller: selectionControllerRef.current,
      documentId,
    });
  }, [selectionV2, docType, iframeElement, documentId]);

  // V2: view-mode switches (pdf ↔ reflow ↔ ocr-html) invalidate selection
  // geometry (task 5.3).
  const lastPdfViewModeRef = useRef(pdfViewMode);
  useEffect(() => {
    if (lastPdfViewModeRef.current !== pdfViewMode) {
      lastPdfViewModeRef.current = pdfViewMode;
      if (selectionV2) selectionControllerRef.current.invalidate("view-mode-changed");
    }
  }, [pdfViewMode, selectionV2]);

  const handleDictionaryLookup = useCallback(async () => {
    const word = activeExtractSelection.trim().split(/\s+/)[0] || "";
    if (!word) return;
    setIsDictionaryLoading(true);
    try {
      const result = await lookupDictionary(word);
      setDictionaryResult(result);
    } catch (error) {
      toast.error(t("viewer.lookupFailed"), error instanceof Error ? error.message : t("viewer.failedToLookupWord"));
    } finally {
      setIsDictionaryLoading(false);
    }
  }, [activeExtractSelection, toast]);

  const { extracts, loadExtracts } = useExtractStore();

  useEffect(() => {
    if (!isTabActive) return;
    if (currentDocument?.id) {
      loadExtracts(currentDocument.id);
    }
  }, [currentDocument?.id, isTabActive, loadExtracts]);

  // Cross-device sync: when an extract arrives from another device, reload this
  // document's extracts so the minimap / highlights / extract count update live
  // without a manual navigation. The store also self-refreshes, but this ensures
  // the *current* document's extracts are reloaded even if the store's last
  // loaded document differed.
  const currentDocumentIdRef = useRef<string | undefined>(currentDocument?.id);
  currentDocumentIdRef.current = currentDocument?.id;
  useEffect(() => {
    const handler = () => {
      if (!isTabActive) return;
      const docId = currentDocumentIdRef.current;
      if (docId) loadExtracts(docId);
    };
    window.addEventListener("plethora:synced-extract", handler);
    window.addEventListener("plethora:synced-extract-deleted", handler);
    return () => {
      window.removeEventListener("plethora:synced-extract", handler);
      window.removeEventListener("plethora:synced-extract-deleted", handler);
    };
  }, [isTabActive, loadExtracts]);
  
  const minimapSegments: MinimapSegment[] = useMemo(() => {
    const segments: MinimapSegment[] = [];
    
    // Add segments for each extract
    for (const extract of extracts) {
      if (extract.documentId === currentDocument?.id) {
        // Calculate position from page number or scroll percentage
        let position = 0;
        if (extract.pageNumber && currentDocument?.totalPages) {
          position = extract.pageNumber / currentDocument.totalPages;
        } else if (extract.position) {
          position = extract.position;
        } else if (extract.scrollPercent) {
          position = extract.scrollPercent / 100;
        }
        
        if (position > 0) {
          segments.push({
            start: Math.max(0, position - 0.01),
            end: Math.min(1, position + 0.01),
            type: "extracted",
            id: extract.id,
            label: extract.title || t("viewer.extract"),
          });
        }
      }
    }
    
    return segments;
  }, [extracts, currentDocument?.id, currentDocument?.totalPages]);

  const pdfAnnotations = useMemo(() => docType === "pdf"
    ? extracts.map((extract) => pdfAnnotationFromExtract(extract, documentId)).filter((entry): entry is PdfAnnotation => entry !== null)
    : [], [docType, documentId, extracts]);

  const openPdfAnnotations = useCallback((draft?: PdfAnnotationDraft) => {
    setPdfRegionTool(null);
    setPdfAnnotationsRequest({ documentId, draft });
  }, [documentId]);

  const reconcilePdfAnnotation = useCallback((extract: Extract) => {
    useExtractStore.setState((state) => {
      const exists = state.extracts.some((item) => item.id === extract.id);
      if (exists) {
        return { extracts: state.extracts.map((item) => item.id === extract.id ? extract : item), revision: state.revision + 1 };
      }
      if (state.loadedDocumentId !== null && state.loadedDocumentId !== extract.document_id) return state;
      return { extracts: [...state.extracts, extract], revision: state.revision + 1 };
    });
  }, []);

  const goToPdfAnnotation = useCallback((entry: PdfAnnotation) => {
    const first = entry.pages[0];
    setPdfAnnotationsRequest(null);
    setPdfViewMode("pdf");
    setViewMode("document");
    setPageNumber(first.pageNumber);
    setPdfNavigationRequest((prev) => ({
      id: (prev?.id ?? 0) + 1,
      pageNumber: first.pageNumber,
      original: true,
      rect: first.pdfRects[0],
      fingerprint: entry.context.fingerprint ?? undefined,
    }));
  }, []);

  const persistedDocumentHighlights = useMemo(() => {
    const relevantExtracts = extracts.filter((extract: any) => {
      const extractDocumentId = extract.document_id ?? extract.documentId;
      return extractDocumentId === currentDocument?.id;
    });

    const pdfHighlights: StoredHighlight[] = pdfAnnotations.flatMap((entry) => entry.markup.removed
      ? []
      : entry.pages.map((page) => ({
          id: `${entry.id}:${page.pageNumber}`,
          annotation: { extractId: entry.id, documentId, text: entry.content, color: entry.color },
          pageNumber: page.pageNumber,
          pdfRects: page.pdfRects,
          color: normalizePdfHighlightColor(entry.color),
          text: entry.content,
          note: entry.note,
          createdAt: Date.parse(entry.createdAt) || 0,
          wordIds: entry.context.canonical?.wordIds,
          markup: entry.markup,
        })));
    const epubHighlights: PersistedEpubHighlight[] = [];
    const markdownHighlights: AnchoredTextHighlight[] = [];
    const htmlHighlights: AnchoredTextHighlight[] = [];

    for (const extract of relevantExtracts) {
      const context = extract.selection_context ?? extract.selectionContext;
      const highlightColor = extract.highlight_color ?? extract.highlightColor;
      const title = extract.content ?? extract.page_title ?? extract.pageTitle ?? "";

      const annotation = { extractId: String(extract.id), documentId, text: title, color: highlightColor };
      if (isEpubSelectionContext(context)) {
        const ranges = context.cfiRanges?.length ? context.cfiRanges : [context.cfiRange];
        ranges.forEach((cfiRange, rangeIndex) => epubHighlights.push({
          id: `${String(extract.id)}:${rangeIndex}`,
          annotation,
          cfiRange,
          color: highlightColor,
          text: title,
        }));
        continue;
      }

      if (isTextSelectionContext(context)) {
        const descriptor: AnchoredTextHighlight = {
          id: String(extract.id),
          annotation,
          startOffset: context.startOffset,
          endOffset: context.endOffset,
          color: highlightColor,
          title,
        };
        if (context.surface === "markdown") {
          markdownHighlights.push(descriptor);
        } else if (context.surface === "html") {
          htmlHighlights.push(descriptor);
        }
      }
    }

    return {
      pdfHighlights,
      epubHighlights,
      markdownHighlights,
      htmlHighlights,
    };
  }, [currentDocument?.id, documentId, extracts, pdfAnnotations]);

  const htmlContextMenuDetachRef = useRef<(() => void) | null>(null);
  useEffect(() => () => { htmlContextMenuDetachRef.current?.(); }, [documentId]);
  const htmlHighlightsRef = useRef(persistedDocumentHighlights.htmlHighlights);
  htmlHighlightsRef.current = persistedDocumentHighlights.htmlHighlights;
  useEffect(() => { setContextMenuState(null); }, [documentId]);

  const MAX_SELECTION_CHARS = 10000;
  const updateSelection = useCallback((rawText: string | null | undefined, context?: SelectionContext | null) => {
    const text = rawText?.trim() ?? "";
    const hasText = text.length > 0 && text.length <= MAX_SELECTION_CHARS;

    // Suppress selection resurrection right after an extract is created (see
    // suppressSelectionUntilRef). Only block *non-empty* re-fires; empty
    // selections are still applied so the floating button can be dismissed.
    if (hasText && Date.now() < suppressSelectionUntilRef.current) {
      return;
    }

    if (docType === "pdf" && pdfViewMode !== "ocr-html") {
      if (hasText && isPdfSelectionContext(context) && isValidPdfSelection(text, context)) {
        setSelectedText(text);
        setLastSelection(text);
        setSelectionContext(context ?? null);
        if (selectionV2) {
          // V2: the validated PDF commit feeds the controller. On touch the
          // commit only supplies the canonical context (the stability path
          // owns the phase — task 5.1); desktop mouse-up commits READY
          // directly (mouse-up semantics preserved).
          const controller = selectionControllerRef.current;
          controller.setLiveSelectionContext(context ?? null);
          if (!controller.isRecentTouch()) {
            controller.commitLiveSelectionAsReady(context ?? null);
          }
        }
      } else {
        setSelectedText("");
        if (context === null || context === undefined || !isPdfSelectionContext(context) || !isValidPdfSelection(text, context)) {
          setSelectionContext(null);
        }
      }
      return;
    }

    if (hasText) {
      setSelectedText(text);
      setLastSelection(text);
      if (context) {
        setSelectionContext(context);
        if (selectionV2) selectionControllerRef.current.setLiveSelectionContext(context);
      } else if (context === undefined) {
        // Preserve existing selectionContext — generic selectionchange events
        // (e.g. from EPUB handleSelectionChange) pass undefined and should not
        // wipe context set by rendition.on("selected")
      }
    } else {
      setSelectedText("");
      if (context === null || context === undefined) {
        setSelectionContext(null);
      }
      // Preserve the last selection for extract actions when the native range collapses.
    }
  }, [MAX_SELECTION_CHARS, docType, pdfViewMode, selectionV2]);

  const clearTextSelection = useCallback(() => {
    setSelectedText("");
    setLastSelection("");
    setSelectionContext(null);
    setInitialHighlightColor(undefined);
    setContextMenuState(null);
    // On touch shells, NEVER clear the native selection programmatically:
    // removeAllRanges() while Android's native selection action mode is up
    // wedges the WebView input (the app stops responding to touches). The OS
    // clears the selection natively on the next tap; our own UI state above
    // is what the dismissal logic reads, so nothing lingers visually.
    if (isMobileTouch) return;
    // Clear the browser's text selection
    window.getSelection()?.removeAllRanges();
    // A continuous EPUB can have several mounted chapters, each with its own selection.
    const readerFrames = containerRef.current?.querySelectorAll<HTMLIFrameElement>("[data-document-content='true'] iframe");
    readerFrames?.forEach((iframe) => {
      try {
        iframe.contentWindow?.getSelection()?.removeAllRanges();
      } catch { /* cross-origin guard */ }
    });
  }, [isMobileTouch]);

  const clearTextSelectionRef = useRef(clearTextSelection);
  clearTextSelectionRef.current = clearTextSelection;

  useImperativeHandle(clearSelectionRef, () => () => {
    pdfClearSelectionRef.current?.();
    clearTextSelection();
  }, [clearTextSelection]);

  // Dismiss the selection UI after creating an extract. Clears the current
  // selection AND arms a short-lived guard (see suppressSelectionUntilRef) so
  // that selection callbacks re-fired by the highlight's DOM mutation don't
  // resurrect the floating "Create Extract" button (which would let a second
  // tap create a duplicate extract). 800ms covers the post-save re-render /
  // EPUB annotation application window on mobile.
  const dismissSelectionAfterExtract = useCallback(() => {
    suppressSelectionUntilRef.current = Date.now() + 800;
    clearTextSelection();
  }, [clearTextSelection]);

  const persistScrollState = useCallback(
    (
      state: {
        pageNumber: number;
        scrollTop: number;
        scrollLeft: number;
        scrollHeight: number;
        clientHeight: number;
        scrollPercent: number;
        scale?: number;
      },
      override?: { storageKey?: string; documentId?: string | null; updatedAt?: number },
      viewStateOverride?: ViewState | null
    ) => {
      const storageKey = override?.storageKey ?? scrollStorageKey;
      if (!storageKey) return;
      const docId = override?.documentId ?? currentDocument?.id;
      const docType = normalizeDocumentType(currentDocument?.fileType);
      // EPUB and media renderers persist their own CFI/playhead positions.
      // Never send the generic reader's scroll snapshot for those surfaces.
      const unifiedPosition = getUnifiedPositionForDocument(docType, state);
      if (!unifiedPosition) return;
      const updatedAt = override?.updatedAt ?? Date.now();
      const payload = {
        pageNumber: state.pageNumber,
        scrollPercent: state.scrollPercent,
        scrollTop: state.scrollTop,
        scrollLeft: state.scrollLeft,
        scrollHeight: state.scrollHeight,
        clientHeight: state.clientHeight,
        updatedAt,
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));

      // Also sync to PDFViewer's legacy key if it's a PDF
      if (docId && docType === "pdf") {
        const legacyPayload = {
          type: "page", // Unified format often uses 'type'
          page: state.pageNumber,
          scrollTop: state.scrollTop,
          percent: state.scrollPercent,
          updatedAt
        };
        localStorage.setItem(`pdf-position-${docId}`, JSON.stringify(legacyPayload));
      }

      const primaryViewStateKey = docId ? resolvePreferredViewStateKey(docId) : null;
      const legacyViewStateKey = docId ? getViewStateKey({ documentId: docId }) : null;
      const viewState =
        viewStateOverride ??
        (docId
          ? {
            docId,
            pageNumber: state.pageNumber,
            scale: state.scale ?? scale,
            zoomMode,
            rotation: 0,
            viewMode,
            dest: lastViewStateRef.current?.dest ?? null,
            scrollTop: state.scrollTop,
            scrollLeft: state.scrollLeft,
            scrollPercent: state.scrollPercent,
            updatedAt,
            version: 1,
          }
          : null);

      if (viewState && (primaryViewStateKey || legacyViewStateKey)) {
        if (primaryViewStateKey) setViewState(primaryViewStateKey, viewState);
        if (legacyViewStateKey && legacyViewStateKey !== primaryViewStateKey) {
          setViewState(legacyViewStateKey, viewState);
        }
        lastViewStateRef.current = viewState;
      }

      if (docId) {
        // Save using the legacy method (includes positionJson via viewState)
        const persistProgress = updateDocumentProgressAuto(docId, state.pageNumber, state.scrollPercent, null, viewState ?? undefined)
          .catch((error) => console.warn("Failed to save document progress:", error));
        // Also save unified position via the position API (primary source)
        const persistPosition = unifiedPosition && saveDocumentPosition(docId, unifiedPosition)
          .catch((error) => console.warn("Failed to save unified position:", error));
        return Promise.all([persistProgress, persistPosition]);
      }
    },
    [currentDocument?.id, currentDocument?.fileType, resolvePreferredViewStateKey, scale, scrollStorageKey, viewMode, zoomMode]
  );

  const handleScrollPositionChange = useCallback(
    (state: {
      pageNumber: number;
      scrollTop: number;
      scrollLeft: number;
      scrollHeight: number;
      clientHeight: number;
      scrollPercent: number;
      scale?: number;
      dest?: ViewState["dest"];
      pdfAnchor?: ViewState["pdfAnchor"];
    }) => {
      // Don't save scroll state during restoration to prevent overwriting saved position with "Page 1"
      if (restorationInProgressRef.current || suppressPdfAutoScroll) {
        return;
      }

      // Quantize minimap updates to 0.5% increments so scrolling does not
      // trigger a 60fps full re-render of the DocumentViewer tree.
      const nextMinimap = Math.round(Math.max(0, Math.min(1, state.scrollPercent / 100)) * 200) / 200;
      setMinimapPosition((prev) => (Math.abs(prev - nextMinimap) >= 0.005 ? nextMinimap : prev));

      lastScrollStateRef.current = state;
      observedScrollDocumentRef.current = currentDocument?.id ?? null;
      onScrollPositionChange?.({
        pageNumber: state.pageNumber,
        scrollPercent: state.scrollPercent,
      });

      const docId = currentDocument?.id;
      const primaryViewStateKey = docId ? resolvePreferredViewStateKey(docId) : null;
      const legacyViewStateKey = docId ? getViewStateKey({ documentId: docId }) : null;
      if (docId && (primaryViewStateKey || legacyViewStateKey)) {
        const updatedAt = Date.now();
        const viewState: ViewState = {
          docId,
          pageNumber: state.pageNumber,
          scale: scaleRef.current,
          zoomMode: zoomModeRef.current,
          rotation: 0,
          viewMode,
          dest: state.dest ?? null,
          pdfAnchor: state.pdfAnchor ?? null,
          scrollTop: state.scrollTop,
          scrollLeft: state.scrollLeft,
          scrollPercent: state.scrollPercent,
          updatedAt,
          version: 1,
        };
        lastViewStateRef.current = viewState;
        if (primaryViewStateKey) setViewState(primaryViewStateKey, viewState);
        if (legacyViewStateKey && legacyViewStateKey !== primaryViewStateKey) {
          setViewState(legacyViewStateKey, viewState);
        }
      }

      if (!scrollStorageKey) return;
      if (scrollSaveTimeoutRef.current !== null) return;

      scrollSaveTimeoutRef.current = window.setTimeout(() => {
        scrollSaveTimeoutRef.current = null;
        persistScrollState(state);
      }, 500);
    },
    [currentDocument?.id, onScrollPositionChange, persistScrollState, resolvePreferredViewStateKey, scale, scrollStorageKey, viewMode, zoomMode]
  );

  const handleUserScrollDuringRestore = useCallback(() => {
    restoreScrollDoneRef.current = true;
    restorationInProgressRef.current = false;
    pendingViewStateRef.current = null;
    setRestoreState(null);
    setSuppressPdfAutoScroll(false);

  }, [setRestoreState, setSuppressPdfAutoScroll, suppressPdfAutoScroll]);

  const cancelPdfRestoreAttempt = useCallback((_reason: string) => {
    restoreScrollDoneRef.current = true;
    restorationInProgressRef.current = false;
    pendingViewStateRef.current = null;
    setRestoreState(null);
    setSuppressPdfAutoScroll(false);

  }, [restoreState, suppressPdfAutoScroll]);

  const captureHtmlScrollState = useCallback(() => {
    try {
      const win = iframeRef.current?.contentWindow;
      const doc = iframeRef.current?.contentDocument;
      if (!win || !doc) return null;
      const el = doc.scrollingElement || doc.documentElement;
      const scrollTop = win.scrollY ?? el?.scrollTop ?? 0;
      const scrollLeft = win.scrollX ?? el?.scrollLeft ?? 0;
      const scrollHeight = el?.scrollHeight ?? 0;
      const clientHeight = el?.clientHeight ?? win.innerHeight ?? 0;
      const maxScroll = Math.max(0, scrollHeight - clientHeight);
      const scrollPercent = maxScroll > 0 ? (scrollTop / maxScroll) * 100 : 0;
      return {
        pageNumber,
        scrollTop,
        scrollLeft,
        scrollHeight,
        clientHeight,
        scrollPercent,
        scale,
      };
    } catch {
      return null;
    }
  }, [pageNumber, scale]);

  const captureScrollState = useCallback(() => {
    const container = getDocumentScrollContainer();
    if (container) {
      const scrollTop = container.scrollTop;
      const scrollLeft = container.scrollLeft;
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      const scrollPercent = maxScroll > 0 ? (scrollTop / maxScroll) * 100 : 0;
      return {
        pageNumber,
        scrollTop,
        scrollLeft,
        scrollHeight: container.scrollHeight,
        clientHeight: container.clientHeight,
        scrollPercent,
        scale,
      };
    }
    // Fall back to HTML iframe scroll for HTML/OCR-HTML documents
    const isHtml = (currentDocument?.fileType as DocumentType) === "html" ||
      ((currentDocument?.fileType as DocumentType) === "pdf" && pdfViewMode === "ocr-html");
    if (isHtml) {
      return captureHtmlScrollState();
    }
    return null;
  }, [pageNumber, scale, currentDocument?.fileType, pdfViewMode, captureHtmlScrollState]);

  // Persist view-state changes that affect coordinate resolution even if the user doesn't scroll.
  // Example: zoom mode/scale changes should not cause us to "forget" the exact anchor in the document.
  useEffect(() => {
    if (docType !== "pdf") return;
    if (viewMode !== "document") return;
    if (!currentDocument?.id) return;
    if (restorationInProgressRef.current || suppressPdfAutoScroll) return;

    const state = lastScrollStateRef.current ?? captureScrollState() ?? {
      pageNumber: pageNumber || 1,
      scrollTop: 0,
      scrollLeft: 0,
      scrollPercent: 0,
    };

    const docId = currentDocument.id;
    const primaryKey = resolvePreferredViewStateKey(docId);
    const legacyKey = getViewStateKey({ documentId: docId });
    const nextViewState: ViewState = {
      docId,
      pageNumber: state.pageNumber,
      scale,
      zoomMode,
      rotation: 0,
      viewMode,
      dest: lastViewStateRef.current?.dest ?? null,
      pdfAnchor: lastViewStateRef.current?.pdfAnchor ?? null,
      scrollTop: state.scrollTop,
      scrollLeft: state.scrollLeft,
      scrollPercent: state.scrollPercent,
      updatedAt: Date.now(),
      version: 1,
    };

    lastViewStateRef.current = nextViewState;
    if (primaryKey) setViewState(primaryKey, nextViewState);
    if (legacyKey && legacyKey !== primaryKey) setViewState(legacyKey, nextViewState);
  }, [captureScrollState, currentDocument?.id, docType, resolvePreferredViewStateKey, scale, suppressPdfAutoScroll, viewMode, zoomMode]);

  const saveScrollProgress = useCallback((reason: string) => {
    const isSupportedDoc = docType === "pdf" || docType === "html";
    if (!isSupportedDoc || viewMode !== "document") return;
    if (!scrollStorageKey) return;
    const state = observedScrollDocumentRef.current === currentDocument?.id
      ? lastScrollStateRef.current
      : null;
    if (!state) return;
    const viewState = lastViewStateRef.current
      ? { ...lastViewStateRef.current, updatedAt: Date.now() }
      : null;
    return persistScrollState(state, undefined, viewState);
  }, [currentDocument?.id, docType, persistScrollState, scrollStorageKey, viewMode]);

  // Timer for tracking reading time
  const startTimeRef = useRef(Date.now());

  const queueNav = useQueueNavigation();

  const isDocumentInQueue = useMemo(() => {
    return queueNav.documentGroups.some(group => group.documentId === documentId);
  }, [queueNav.documentGroups, documentId]);

  // Inline extraction handlers
  const handleInlineExtract = useCallback(async (options: { documentId: string; text: string; context?: string }) => {
    try {
      const extract = await createExtract({
        document_id: options.documentId,
        content: options.text,
        note: options.context,
        // Capture the positional anchor while the selection is still live so
        // cards generated from this extract can navigate back to it.
        selection_context: selectionContext ?? undefined,
      });

      handleAutoGeneration(extract.id, extract.content).catch((err) =>
        console.error("Auto-generation failed:", err)
      );
      handleAutoSummarization(extract.content).then((summary) => {
        if (summary) {
        }
      }).catch((err) =>
        console.error("Auto-summarization failed:", err)
      );

      emitUserInteraction("reader.annotation-saved");
      toast.success(t("viewer.extractCreated"));
      // Refresh extracts for minimap
      loadExtracts(options.documentId);
    } catch (error) {
      console.error("Failed to create extract:", error);
      throw error;
    }
  }, [t, toast, loadExtracts, selectionContext]);

  const handleInlineCloze = useCallback(async (options: { documentId: string; text: string; context?: string }) => {
    try {
      const extract = await createExtract({
        document_id: options.documentId,
        content: options.text,
        note: options.context,
        tags: ["cloze"],
        selection_context: selectionContext ?? undefined,
      });
      await generateLearningItemsFromExtract(extract.id);
      emitUserInteraction("reader.annotation-saved");
      toast.success(t("viewer.clozeCreated"));
      loadExtracts(options.documentId);
    } catch (error) {
      console.error("Failed to create cloze:", error);
      throw error;
    }
  }, [toast, loadExtracts, selectionContext]);

  const { createChainedClozeFromSelection } = useInlineExtraction({
    documentId,
    onExtract: handleInlineExtract,
    onCloze: handleInlineCloze,
    enabled: viewMode === "document",
  });

  // Listen for app-wide Ctrl+E extract-text shortcut
  const selectedTextRef = useRef(selectedText);
  selectedTextRef.current = selectedText;
  useEffect(() => {
    const handleExtractText = () => {
      const text = selectedTextRef.current;
      if (!text?.trim() || !documentId) return;
      void handleInlineExtract({ documentId, text });
    };
    window.addEventListener("extract-text", handleExtractText);
    return () => window.removeEventListener("extract-text", handleExtractText);
  }, [documentId, handleInlineExtract]);

  // Listen for app-wide document-prev / document-next shortcuts (Ctrl+[ / Ctrl+])
  useEffect(() => {
    const handlePrevDoc = () => {
      if (tabContextIsActive && queueNav.totalDocuments > 0) {
        queueNav.goToPreviousDocument();
      }
    };
    const handleNextDoc = () => {
      if (tabContextIsActive && queueNav.totalDocuments > 0) {
        queueNav.goToNextDocument();
      }
    };
    window.addEventListener("document-prev", handlePrevDoc);
    window.addEventListener("document-next", handleNextDoc);
    return () => {
      window.removeEventListener("document-prev", handlePrevDoc);
      window.removeEventListener("document-next", handleNextDoc);
    };
  }, [tabContextIsActive, queueNav]);

  // Listen for the app-wide priority shortcut re-dispatched from inside the
  // EPUB iframe (its keydown events never reach the main window listener).
  useEffect(() => {
    const handlePriorityShortcut = () => {
      if (onPriorityShortcut) {
        onPriorityShortcut();
      } else if (currentDocument) {
        void priorityPopup.open([currentDocument.id], [currentDocument]);
      }
    };
    window.addEventListener("doc-priority-shortcut", handlePriorityShortcut);
    return () => window.removeEventListener("doc-priority-shortcut", handlePriorityShortcut);
  }, [currentDocument, onPriorityShortcut, priorityPopup]);

  // Toast-based instant extract creation
  const [editExtractFromToast, setEditExtractFromToast] = useState<Extract | null>(null);
  const [isEditExtractDialogOpen, setIsEditExtractDialogOpen] = useState(false);
  const { createInstantExtract } = useToastExtract({
    onEditExtract: (extract) => {
      setEditExtractFromToast(extract);
      setIsEditExtractDialogOpen(true);
    },
  });

  // ── Passage extract-worthiness (change
  // `complete-reader-extract-worthiness-integration`) ────────────────────────
  // A source revision changes on edits (content digest/date), never on
  // resize/zoom/reflow. Identity is computed by the adapter from this revision.
  const passageSourceRevision = useMemo(() => {
    if (!currentDocument) return "";
    const content = currentDocument.content ?? "";
    const contentIdentity = content
      ? sha256Short(content, 16)
      : (currentDocument.contentHash ?? "");
    return [
      "rev1",
      currentDocument.id,
      currentDocument.dateModified,
      docType,
      pdfViewMode,
      contentIdentity,
      ocrResult ? sha256Short(ocrResult.combinedText, 12) : "",
    ].join(":");
  }, [
    currentDocument?.id,
    currentDocument?.dateModified,
    currentDocument?.content,
    currentDocument?.contentHash,
    docType,
    pdfViewMode,
    ocrResult,
  ]);

  const passageOcrPages = useMemo(() => {
    if (!ocrResult) return [] as Array<{ pageNumber: number; text: string }>;
    if (ocrResult.pages.length) return ocrResult.pages;
    if (ocrResult.format === "html") {
      return [{ pageNumber: 1, text: ocrResult.combinedText }];
    }
    return splitOcrTextIntoPages(ocrResult.combinedText, ocrResult.pageCount || 1);
  }, [ocrResult]);

  const passageAdapterKey = useMemo(
    () =>
      [
        "passage-adapter",
        passageSourceRevision,
        docType,
        pdfViewMode,
        viewMode,
        pdfTextLayerRoots.map(passageRootIdentity).join(","),
        passageObjectIdentity(pdfCanonicalPages),
        passageObjectIdentity(ocrResult),
        passageContentVersion,
        isHtmlFrameReady ? "html-ready" : "html-pending",
        iframeElement ? "iframe" : "no-iframe",
      ].join("|"),
    [
      passageSourceRevision,
      docType,
      pdfViewMode,
      viewMode,
      pdfTextLayerRoots,
      pdfCanonicalPages,
      ocrResult,
      passageOcrPages,
      passageContentVersion,
      isHtmlFrameReady,
      iframeElement,
    ]
  );

  const passageAdapterFactory = useCallback((): PassageAdapter | null => {
    if (!currentDocument || viewMode !== "document") return null;
    const revision = passageSourceRevision;
    if (!revision) return null;
    const ownerToken = `doc:${currentDocument.id}`;

    if (docType === "pdf") {
      if (pdfViewMode === "ocr-html") {
        const doc = iframeElement?.contentDocument;
        const root = doc?.body;
        if (doc && root) {
          return new DomBlockPassageAdapter({
            ownerToken: `${ownerToken}:ocr-html`,
            documentId: currentDocument.id,
            sourceRevision: revision,
            kind: "html",
            roots: [{ doc, root }],
            sourceText: () =>
              buildRenderedSourceText(ocrResult?.combinedText ?? null, "html"),
          });
        }
        // Non-HTML OCR output renders inline `.ocr-page` sections. Preserve
        // canonical page + text-offset anchors; skip when mapping is absent.
        const inlineRoot = containerRef.current;
        if (inlineRoot) {
          const pageTextByNumber = new Map(
            passageOcrPages.map((page) => [page.pageNumber, page.text])
          );
          return new PdfMappedBlockAdapter({
            ownerToken: `${ownerToken}:ocr-pages`,
            documentId: currentDocument.id,
            sourceRevision: revision,
            root: inlineRoot,
            pageSelector: ".ocr-page[data-ocr-page-number]",
            pageNumber: (section) =>
              Number((section as HTMLElement).dataset.ocrPageNumber),
            pageText: (pageNumber) => pageTextByNumber.get(pageNumber) ?? null,
          });
        }
        return null;
      }

      const mountedTextLayers = pdfTextLayerRoots.filter(
        (root): root is HTMLDivElement => Boolean(root?.isConnected)
      );
      if (mountedTextLayers.length > 0) {
        return new PdfPassageAdapter({
          ownerToken: `${ownerToken}:pdf`,
          documentId: currentDocument.id,
          sourceRevision: revision,
          textLayers: pdfTextLayerRoots,
        });
      }

      // Reflow rendering replaces the fixed page layers; preserve canonical
      // page/offset anchors when the canonical page text is available.
      const reflowRoot = pdfScrollContainer ?? containerRef.current;
      if (reflowRoot?.querySelector("[data-pdf-reflow-page]")) {
        return new PdfMappedBlockAdapter({
          ownerToken: `${ownerToken}:pdf-reflow`,
          documentId: currentDocument.id,
          sourceRevision: revision,
          root: reflowRoot,
          pageSelector: "[data-pdf-reflow-page]",
          pageNumber: (section) => Number(section.getAttribute("data-pdf-reflow-page")),
          pageText: (pageNumber) => {
            const page = pdfCanonicalPages.get(pageNumber);
            if (!page) return null;
            const text = page.blocks
              .map((block) => block.text)
              .filter((value) => value.trim().length > 0)
              .join("\n\n");
            return text || null;
          },
        });
      }
      return null;
    }

    if (docType === "epub") {
      const entries = passageContentEntriesRef.current;
      if (entries.length === 0) return null;
      return new EpubPassageAdapter({
        ownerToken: `${ownerToken}:epub`,
        documentId: currentDocument.id,
        sourceRevision: revision,
        entries,
      });
    }

    if (docType === "markdown") {
      const root = containerRef.current?.querySelector(
        '[data-language-content-root="true"]'
      );
      const doc = root?.ownerDocument ?? null;
      if (!root || !doc) return null;
      return new DomBlockPassageAdapter({
        ownerToken: `${ownerToken}:markdown`,
        documentId: currentDocument.id,
        sourceRevision: revision,
        kind: "markdown",
        roots: [{ doc, root }],
        sourceText: () =>
          buildRenderedSourceText(currentDocument.content ?? null, "markdown"),
      });
    }

    if (
      docType === "html" &&
      isHtmlFrameReady &&
      !isXThreadDocument(currentDocument)
    ) {
      const doc = iframeElement?.contentDocument;
      const root = doc?.body;
      if (!doc || !root) return null;
      return new DomBlockPassageAdapter({
        ownerToken: `${ownerToken}:html`,
        documentId: currentDocument.id,
        sourceRevision: revision,
        kind: "html",
        roots: [{ doc, root }],
        sourceText: () =>
          buildRenderedSourceText(currentDocument.content ?? null, "html"),
      });
    }
    return null;
  }, [
    currentDocument,
    viewMode,
    passageSourceRevision,
    docType,
    pdfViewMode,
    iframeElement,
    ocrResult,
    pdfTextLayerRoots,
    pdfScrollContainer,
    pdfCanonicalPages,
    passageOcrPages,
    isHtmlFrameReady,
  ]);

  const passageProjectedRectsRef = useRef<
    (passageId: string) => import("./passageScoring/types").PassageProjectedRect[] | null
  >(() => null);
  const passageScoringRef = useRef<ReturnType<typeof usePassageScoring> | null>(null);

  const passageHandlers = useMemo<PassageActionHandlers>(
    () => ({
      canCreateObjects:
        docType === "pdf" ||
        docType === "epub" ||
        docType === "markdown" ||
        docType === "html" ||
        docType === "other",
      learnThisEnabled: aiLearnThisEnabled,
      createExtract: ({ snapshot, text }) => {
        const context = selectionContextForPassage(
          snapshot.locator,
          text,
          currentDocument?.id ?? documentId,
          passageProjectedRectsRef.current(snapshot.passageId)
        );
        setPassageExtractRequest({
          text,
          locator: snapshot.locator,
          selectionContext: context,
          pageNumber: passagePageNumber(snapshot.locator),
        });
      },
      createFlashcard: ({ text }) => {
        setFlashcardStudioSeed({
          key: `passage-card-${currentDocument?.id ?? documentId}-${Date.now()}`,
          documentId: currentDocument?.id ?? documentId,
          excerpt: text,
          draftCardType: "qa",
          resetDraftCards: true,
          autoEditDraft: true,
        });
      },
      createCloze: ({ text }) => {
        setFlashcardStudioSeed({
          key: `passage-cloze-${currentDocument?.id ?? documentId}-${Date.now()}`,
          documentId: currentDocument?.id ?? documentId,
          excerpt: text,
          draftCardType: "cloze",
          resetDraftCards: true,
          autoEditDraft: true,
        });
      },
      learnThis: ({ text }) => {
        setLearnThisRequest({ text, passage: text });
      },
      highlight: ({ snapshot, text }) => {
        const context = selectionContextForPassage(
          snapshot.locator,
          text,
          currentDocument?.id ?? documentId,
          passageProjectedRectsRef.current(snapshot.passageId)
        );
        void createInstantExtract({
          documentId: currentDocument?.id ?? documentId,
          text,
          color: "yellow",
          pageNumber: passagePageNumber(snapshot.locator),
          selectionContext: context ?? undefined,
        });
      },
    }),
    [docType, aiLearnThisEnabled, currentDocument, documentId, createInstantExtract]
  );

  const passageScoring = usePassageScoring({
    documentId: currentDocument?.id,
    documentTitle: currentDocument?.title,
    sourceRevision: passageSourceRevision,
    adapterFactory: passageAdapterFactory,
    adapterKey: passageAdapterKey,
    isForeground: isTabActive && viewMode === "document" && !studyRequest,
    featureEnabled: settings.features.aiExtractWorthiness !== false,
    durable: true,
    handlers: passageHandlers,
  });
  passageProjectedRectsRef.current = passageScoring.projectRects;
  passageScoringRef.current = passageScoring;

  useEffect(() => {
    passageContentEntriesRef.current = [];
    setPassageContentVersion((version) => version + 1);
  }, [currentDocument?.id]);

  // A live selection/drag pauses passage work immediately (legacy and V2
  // selection paths both surface here).
  useEffect(() => {
    if (selectionController.phase !== "idle" || selectedText.trim().length > 0) {
      passageScoringRef.current?.noteActivity("selection");
    }
  }, [selectionController.phase, selectedText]);

  // Zoom / typography / reflow changes invalidate in-flight work but keep the
  // stable source identity. Geometry is reprojected on the next frame.
  useEffect(() => {
    passageScoringRef.current?.noteActivity("reflow");
  }, [
    scale,
    zoomMode,
    markdownWidthCh,
    settings.documents.htmlSettings.fontSize,
    settings.documents.htmlSettings.lineHeight,
    settings.documents.htmlSettings.fontFamily,
  ]);



  /**
   * Extract Mode: turn a completed selection straight into an extract.
   *
   * Every viewer — PDF, EPUB, Markdown, HTML — funnels its selection through
   * `updateSelection`, which lands in `selectedText`, so gating here covers all
   * four without touching any of them individually. Position metadata still
   * comes from each viewer's own `selectionContext`, via the same
   * `computeExtractPageNumber` call the manual button uses.
   *
   * Until this existed, `isExtractMode` only changed the cursor and the toggle's
   * own styling — nothing read it, so the mode did nothing.
   */
  const extractModeBusyRef = useRef(false);
  useEffect(() => {
    if (
      !shouldAutoExtract({
        isExtractMode,
        viewMode,
        selectedText: activeExtractSelection,
        busy: extractModeBusyRef.current,
      })
    ) {
      return;
    }
    const text = activeExtractSelection.trim();

    extractModeBusyRef.current = true;
    void (async () => {
      try {
        await createInstantExtract({
          documentId,
          text,
          pageNumber: computeExtractPageNumber({
            selectionContext,
            viewerPageNumber: pageNumber,
            scrollPercent: lastScrollStateRef.current?.scrollPercent,
            totalPages,
            isEpubDoc: docType === "epub",
          }),
          selectionContext: selectionContext ?? undefined,
        });
        dismissSelectionAfterExtract();
      } catch (error) {
        // Never fail silently here: the user has no button to retry with, so a
        // swallowed error looks exactly like a captured passage.
        console.error("Extract mode auto-extract failed:", error);
        toast.error(t("viewer.extractFailed"));
      } finally {
        extractModeBusyRef.current = false;
      }
    })();
  }, [
    isExtractMode,
    viewMode,
    activeExtractSelection,
    documentId,
    selectionContext,
    pageNumber,
    totalPages,
    docType,
    createInstantExtract,
    dismissSelectionAfterExtract,
    toast,
    t,
  ]);

  // Leaving the document view (or unmounting) must not leave the mode armed —
  // reopening a document should never start auto-extracting unannounced.
  useEffect(() => {
    if (viewMode !== "document") setIsExtractMode(false);
  }, [viewMode]);

  // --- Vimium `:` command-bar capture listeners ---
  // These resolve the current selection with a documented fallback chain
  // (vim visual → vim cursor paragraph → mouse → empty) and dispatch the
  // appropriate extract/flashcard/highlight pipeline.
  useEffect(() => {
    if (!currentDocument) return;
    const docId = currentDocument.id;

    // Resolve the target text for a capture command.
    const resolveSelectionText = (): string => {
      // 1. Vim visual selection (already in the DOM Selection API).
      const liveDom = window.getSelection()?.toString() ?? "";
      if (liveDom.trim()) return liveDom;
      // 2. Vim cursor paragraph — when vim normal mode is active with no
      //    selection, fall back to the paragraph at the cursor. We use the
      //    DOM Selection's anchor node's nearest block ancestor text.
      const vimMode = useVimModeStore.getState();
      if (vimMode.mode === "normal" || vimMode.mode === "visual" || vimMode.mode === "visual-line") {
        const sel = window.getSelection();
        const node = sel?.anchorNode;
        if (node) {
          let el = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
          while (el && !isBlockElementForVimium(el.tagName)) el = el.parentElement;
          if (el && el.textContent?.trim()) return el.textContent.trim();
        }
      }
      // 3. Mouse-driven React selection state.
      if (selectedTextRef.current.trim()) return selectedTextRef.current;
      return "";
    };

    const notifyEmpty = () => {
      toast.error("Select something first");
    };

    const routeDocumentVim = (action: "extract" | "extract-dialog" | "highlight" | "flashcard" | "extract2card", color?: string): boolean => {
      const vim = useVimModeStore.getState();
      if (!vim.selectionRange || !vim.cursorPosition) return false;
      window.dispatchEvent(new CustomEvent("vim-reading-action", { detail: { action, color } }));
      return true;
    };

    const onExtract = () => {
      if (routeDocumentVim("extract")) return;
      const text = resolveSelectionText();
      if (!text) return notifyEmpty();
      void createInstantExtract({
        documentId: docId,
        text,
        pageNumber: computeExtractPageNumber({
          selectionContext,
          viewerPageNumber: lastScrollStateRef.current?.pageNumber || 1,
          scrollPercent: lastScrollStateRef.current?.scrollPercent,
          totalPages: currentDocument?.totalPages ?? 0,
          isEpubDoc: docType === "epub",
        }),
        selectionContext: selectionContext ?? undefined,
      });
      clearTextSelection();
    };

    const onExtractDialog = () => {
      if (routeDocumentVim("extract-dialog")) return;
      const text = resolveSelectionText();
      if (!text) return notifyEmpty();
      setSelectedText(text);
      setLastSelection(text);
      setIsExtractDialogOpen(true);
    };

    const onFlashcard = (e: Event) => {
      const detail = (e as CustomEvent).detail as { cardType?: "qa" | "cloze" | "multiple-choice" } | undefined;
      if (routeDocumentVim("flashcard")) return;
      const text = resolveSelectionText();
      if (!text) return notifyEmpty();
      const cardType = detail?.cardType ?? useVimModeStore.getState().defaultVimCardType;
      const deckTag = useVimModeStore.getState().consumeNextDeckTag();
      setFlashcardStudioSeed({
        key: `vimium-${docId}-${Date.now()}`,
        documentId: docId,
        excerpt: text,
        draftCardType: cardType,
        resetDraftCards: true,
        autoEditDraft: true,
        deckTag: deckTag ?? undefined,
      });
    };

    const onExtract2Card = async () => {
      if (routeDocumentVim("extract2card")) return;
      const text = resolveSelectionText();
      if (!text) return notifyEmpty();
      const extract = await createInstantExtract({
        documentId: docId,
        text,
        pageNumber: computeExtractPageNumber({
          selectionContext,
          viewerPageNumber: lastScrollStateRef.current?.pageNumber || 1,
          scrollPercent: lastScrollStateRef.current?.scrollPercent,
          totalPages: currentDocument?.totalPages ?? 0,
          isEpubDoc: docType === "epub",
        }),
        selectionContext: selectionContext ?? undefined,
      });
      const extractId = (extract as { id?: string } | null)?.id;
      useVimModeStore.getState().setLastExtractId(extractId ?? null);
      if (extractId) {
        const deckTag = useVimModeStore.getState().consumeNextDeckTag();
        setFlashcardStudioSeed({
          key: `vimium-e2c-${docId}-${Date.now()}`,
          documentId: docId,
          extractId,
          resetDraftCards: true,
          autoEditDraft: true,
          deckTag: deckTag ?? undefined,
        });
      }
      dismissSelectionAfterExtract();
    };

    const onHighlight = (e: Event) => {
      const detail = (e as CustomEvent).detail as { color?: string } | undefined;
      if (routeDocumentVim("highlight", detail?.color)) return;
      const text = resolveSelectionText();
      if (!text) return notifyEmpty();
      const palette = ["yellow", "green", "blue", "pink", "purple"] as const;
      type PaletteColor = typeof palette[number];
      const requested = detail?.color?.toLowerCase();
      if (requested && !palette.includes(requested as PaletteColor)) {
        toast.error(`Unknown color: ${detail?.color}`);
        return;
      }
      const color = (requested as PaletteColor) ?? undefined;
      void createInstantExtract({
        documentId: docId,
        text,
        color,
        pageNumber: computeExtractPageNumber({
          selectionContext,
          viewerPageNumber: lastScrollStateRef.current?.pageNumber || 1,
          scrollPercent: lastScrollStateRef.current?.scrollPercent,
          totalPages: currentDocument?.totalPages ?? 0,
          isEpubDoc: docType === "epub",
        }),
        selectionContext: selectionContext ?? undefined,
      });
      dismissSelectionAfterExtract();
    };

    window.addEventListener("vimium:extract", onExtract);
    window.addEventListener("vimium:extract-dialog", onExtractDialog);
    window.addEventListener("vimium:flashcard", onFlashcard);
    window.addEventListener("vimium:extract2card", onExtract2Card);
    window.addEventListener("vimium:highlight", onHighlight);
    return () => {
      window.removeEventListener("vimium:extract", onExtract);
      window.removeEventListener("vimium:extract-dialog", onExtractDialog);
      window.removeEventListener("vimium:flashcard", onFlashcard);
      window.removeEventListener("vimium:extract2card", onExtract2Card);
      window.removeEventListener("vimium:highlight", onHighlight);
    };
  }, [currentDocument, docType, selectionContext, createInstantExtract, dismissSelectionAfterExtract]);

  // Vim reading mode
  const { engineRef: vimEngineRef } = useVimReading({
    docType: docType as "epub" | "pdf" | "markdown" | "html",
    documentId: currentDocument?.id ?? "",
    iframeWindow: epubIframeWindow,
    iframeRef,
    contentRef: undefined,
    scrollContainerRef: null,
    pdfTextLayerRoots: pdfTextLayerRoots,
    pdfScrollContainer: pdfScrollContainer,
    epubRuntime: epubVimRuntime,
    pdfRuntime: pdfVimRuntime,
    onEscapeWithOverlay: () => {
      if (!activeExtractSelectionRef.current) return false;
      clearTextSelectionRef.current();
      return true;
    },
    actionContext: currentDocument ? {
      documentId: currentDocument.id,
      // Read the LIVE DOM selection (vim sets it directly via the DOM API,
      // which may not have propagated to React selectedTextRef yet).
      getSelectedText: () => window.getSelection()?.toString() || selectedTextRef.current || "",
      getPageNumber: () => computeExtractPageNumber({
        selectionContext,
        viewerPageNumber: lastScrollStateRef.current?.pageNumber || 1,
        scrollPercent: lastScrollStateRef.current?.scrollPercent,
        totalPages: currentDocument?.totalPages ?? 0,
        isEpubDoc: docType === "epub",
      }),
      getSelectionContext: () => {
        // Try to build a fresh context from the live DOM selection first.
        // Falls back to the React selectionContext state for PDF (which is
        // populated by PDFViewer's onSelectionChange handler with page rects).
        const live = buildSelectionContext({
          doc: document,
          docType: docType as "pdf" | "epub" | "markdown" | "html",
          documentId: currentDocument.id,
          epubIframeWindow: docType === "epub" ? epubIframeWindow : null,
          textSurface: docType === "html" ? "html" : "markdown",
        });
        return live ?? selectionContext;
      },
      createInstantExtract,
      openExtractDialog: (text: string) => {
        setSelectedText(text);
        setLastSelection(text);
        setIsExtractDialogOpen(true);
      },
      openFlashcardStudio: (params) => {
        const deckTag = useVimModeStore.getState().consumeNextDeckTag();
        setFlashcardStudioSeed({
          key: params.key,
          documentId: params.documentId,
          excerpt: params.excerpt,
          draftCardType: params.draftCardType,
          resetDraftCards: true,
          autoEditDraft: true,
          deckTag,
        });
      },
      openFlashcardStudioForExtract: (params) => {
        setFlashcardStudioSeed({
          key: params.key,
          documentId: params.documentId,
          extractId: params.extractId,
          resetDraftCards: true,
          autoEditDraft: true,
          deckTag: params.deckTag ?? undefined,
        });
      },
      setLastExtractId: (id) => useVimModeStore.getState().setLastExtractId(id),
      clearTextSelection,
    } : undefined,
    isModalOpen: isExtractDialogOpen || !!flashcardStudioSeed,
  });

  /**
   * The passage handed to an AI action: the selection plus the text around it.
   *
   * The live selection can be in the top-level document (markdown, PDF text
   * layer) or inside a reader iframe (EPUB spine section, HTML document), and
   * only the iframe knows its own text — so ask each surface in turn and take
   * the first that yields more than the selection itself.
   */
  const buildSelectionPassage = useCallback((selectedText: string): string => {
    const sources: Array<Window | null | undefined> = [
      epubIframeWindow,
      iframeRef.current?.contentWindow,
      window,
    ];
    for (const source of sources) {
      try {
        const selection = source?.getSelection?.();
        if (!selection || !selection.toString().trim()) continue;
        const passage = passageAroundSelection(selection, selectedText);
        if (passage !== selectedText) return passage;
      } catch {
        // Cross-origin iframe: nothing readable here, try the next source.
      }
    }
    return selectedText;
  }, [epubIframeWindow]);

  // Build context menu items for text selection across readers.
  // The item set/order/gating derives from the shared selection-action
  // registry (change: hyperlink-selection-context-actions, design D1);
  // MENU_ITEM_BUILDERS is this host's one handler route per action id.
  const buildContextMenuItems = useCallback((selectedText: string, contextOverride?: SelectionContext | null): ContextMenuItem[] => {
    const effectiveContext = contextOverride === undefined ? selectionContext : contextOverride;

    const runAiAction = (action: SelectionAiAction) => {
      recordSelectionActionInvocation(action);
      // V2: route through the controller — the run consumes the
      // immutable snapshot, so a collapsing native selection cannot
      // cancel it. Legacy: capture now, while the selection is live.
      const controller = selectionControllerRef.current;
      const snapshot = selectionV2 ? controller.captureForAction() : null;
      if (snapshot) {
        setAiSheetRequest({ action, text: snapshot.text, passage: snapshot.passage });
        return;
      }
      setAiSheetRequest({
        action,
        text: selectedText,
        passage: buildSelectionPassage(selectedText),
      });
    };

    const createExtractFromMenu = (color?: string) => {
      recordSelectionActionInvocation(color ? "highlight" : "extract");
      const controller = selectionControllerRef.current;
      const snapshot = selectionV2 ? controller.captureForAction() : null;
      if (snapshot) {
        void createInstantExtract({
          documentId: snapshot.documentId || documentId,
          text: snapshot.text,
          color,
          pageNumber: computeExtractPageNumber({
            selectionContext: snapshot.selectionContext ?? effectiveContext,
            viewerPageNumber: lastScrollStateRef.current?.pageNumber || 1,
            scrollPercent: lastScrollStateRef.current?.scrollPercent,
            totalPages: currentDocument?.totalPages ?? 0,
            isEpubDoc: docType === "epub",
          }),
          selectionContext: snapshot.selectionContext ?? effectiveContext ?? undefined,
        });
        controller.dismiss({ suppressCurrentText: true });
        dismissSelectionAfterExtract();
        return;
      }
      createInstantExtract({
        documentId,
        text: selectedText,
        color,
        pageNumber: computeExtractPageNumber({
          selectionContext: effectiveContext,
          viewerPageNumber: lastScrollStateRef.current?.pageNumber || 1,
          scrollPercent: lastScrollStateRef.current?.scrollPercent,
          totalPages: currentDocument?.totalPages ?? 0,
          isEpubDoc: docType === "epub",
        }),
        selectionContext: effectiveContext ?? undefined,
      });
      dismissSelectionAfterExtract();
    };

    const MENU_ITEM_BUILDERS: Partial<Record<SelectionActionId, (action: SelectionActionDescriptor) => ContextMenuItem>> = {
      extract: (action) => ({
        id: action.id,
        label: t(selectionActionLabelKey(action, "menu")),
        icon: <action.icon className="w-4 h-4" />,
        onClick: () => createExtractFromMenu(),
      }),
      extractDialog: (action) => ({
        id: action.id,
        label: t(selectionActionLabelKey(action, "menu")),
        icon: <action.icon className="w-4 h-4" />,
        onClick: () => {
          recordSelectionActionInvocation("extractDialog");
          setSelectedText(selectedText);
          setLastSelection(selectedText);
          setSelectionContext(effectiveContext ?? null);
          setIsExtractDialogOpen(true);
        },
      }),
      highlight: (action) => ({
        id: action.id,
        label: t(selectionActionLabelKey(action, "menu")),
        icon: <action.icon className="w-4 h-4" />,
        type: ContextMenuItemType.Submenu,
        children: (["yellow", "green", "blue", "pink", "purple"] as const).map((color) => ({
          id: `highlight-${color}`,
          label: t(`viewer.${color}Highlight`),
          onClick: () => createExtractFromMenu(color),
        })),
      }),
      copy: (action) => ({
        id: action.id,
        label: t(selectionActionLabelKey(action, "menu")),
        shortcut: "Ctrl+C",
        icon: <action.icon className="w-4 h-4" />,
        onClick: () => {
          recordSelectionActionInvocation("copy");
          navigator.clipboard.writeText(selectedText);
        },
      }),
      dictionary: (action) => ({
        id: action.id,
        label: t(selectionActionLabelKey(action, "menu")),
        icon: <action.icon className="w-4 h-4" />,
        onClick: () => {
          const word = selectedText.trim().split(/\s+/)[0] || "";
          if (!word) return;
          recordSelectionActionInvocation("dictionary");
          setIsDictionaryLoading(true);
          lookupDictionary(word)
            .then((result) => setDictionaryResult(result))
            .catch((error) => {
              toast.error(t("viewer.lookupFailed"), error instanceof Error ? error.message : t("viewer.failedToLookupWord"));
            })
            .finally(() => setIsDictionaryLoading(false));
        },
      }),
      flashcard: (action) => ({
        id: action.id,
        label: t(selectionActionLabelKey(action, "menu")),
        icon: <action.icon className="w-4 h-4" />,
        onClick: () => {
          recordSelectionActionInvocation("flashcard");
          setFlashcardStudioSeed({
            key: `ctx-${currentDocument?.id}-${Date.now()}`,
            documentId: currentDocument?.id,
            excerpt: selectedText,
            draftCardType: "qa",
            resetDraftCards: true,
            autoEditDraft: true,
          });
        },
      }),
      learnThis: (action) => ({
        id: action.id,
        label: t(selectionActionLabelKey(action, "menu")),
        icon: <action.icon className="w-4 h-4" />,
        onClick: () => {
          recordSelectionActionInvocation("learnThis");
          setLearnThisRequest({
            text: selectedText,
            passage: buildSelectionPassage(selectedText),
          });
        },
      }),
      studyPlan: (action) => ({
        id: action.id,
        label: t(selectionActionLabelKey(action, "menu")),
        icon: <action.icon className="w-4 h-4" />,
        onClick: () => {
          recordSelectionActionInvocation("studyPlan");
          const sourceDocumentId = currentDocument?.id ?? documentId;
          const documentTitle = currentDocument?.title;
          const excerpt = selectedText.length <= 1600 ? selectedText : undefined;
          void requestDestinationAction({
            destination: "study-plans",
            action: "create",
            prefill: {
              documentIds: sourceDocumentId ? [sourceDocumentId] : [],
              title: documentTitle,
              pendingSource:
                sourceDocumentId && excerpt
                  ? { documentId: sourceDocumentId, excerpt, documentTitle }
                  : undefined,
            },
          });
        },
      }),
    };
    const buildAiMenuItem = (action: SelectionActionDescriptor): ContextMenuItem => ({
      id: `ai-${action.id}`,
      label: t(selectionActionLabelKey(action, "menu")),
      icon: <action.icon className="w-4 h-4" />,
      onClick: () => {
        if (isSelectionAiActionId(action.id)) runAiAction(action.id);
      },
    });

    const menuActions = getSelectionActions("menu", {
      aiAvailable: aiAvailability.available,
      learnThisEnabled: aiLearnThisEnabled,
    });

    const items: ContextMenuItem[] = [];
    let lastGroup = -1;
    for (const action of menuActions) {
      if (lastGroup !== -1 && action.menuGroup !== lastGroup) {
        items.push({ id: `sep-${action.menuGroup}`, label: "", type: ContextMenuItemType.Separator });
      }
      lastGroup = action.menuGroup ?? 0;
      const build = MENU_ITEM_BUILDERS[action.id];
      if (build) {
        items.push(build(action));
      } else if (isSelectionAiActionId(action.id)) {
        items.push(buildAiMenuItem(action));
      } else if (import.meta.env.DEV) {
        // Registry/menu drift must surface in development, never silently.
        console.warn(`[DocumentViewer] No context-menu builder for selection action "${action.id}"`);
      }
    }

    if (currentDocument && selectedText.trim()) {
      items.push({
        id: "practice-passage",
        label: "Practice this passage",
        icon: <Lightbulb className="w-4 h-4" />,
        onClick: () => setVisualSelection({ documentId: currentDocument.id, passage: selectedText.trim() }),
      });
    }

    if (isPdfSelectionContext(effectiveContext) && isValidPdfSelection(selectedText, effectiveContext)) {
      items.push({
        id: "pdf-annotate-selection",
        label: t("viewer.pdfMarkupAdd"),
        icon: <Highlighter className="w-4 h-4" />,
        onClick: () => openPdfAnnotations({ content: selectedText, context: effectiveContext }),
      });
    }

    return items;
  }, [openPdfAnnotations, documentId, selectionContext, docType, currentDocument, createInstantExtract, dismissSelectionAfterExtract, toast, t, aiAvailability.available, aiLearnThisEnabled, buildSelectionPassage, selectionV2, selectedText]);

  const loadDocumentDataInner = useCallback(async (doc: typeof currentDocument) => {
    if (!doc) return;

    const currentGen = ++loadGenerationRef.current;
    setIsLoading(true);
    setHtmlContent(null);

    // Infer fileType from filePath if missing (handles empty string or undefined)
    const ext = doc.filePath?.split('.').pop()?.toLowerCase();
    const inferredType = normalizeDocumentType(doc.fileType) ?? normalizeDocumentType(ext) ?? "";
    const needsFileData = inferredType === "pdf" || inferredType === "epub";

    if (mediaSourceRef.current?.revokeSrcOnDispose) {
      URL.revokeObjectURL(mediaSourceRef.current.src);
    }
    mediaSourceRequestRef.current += 1;
    mediaSourceRef.current = null;
    setMediaSource(null);
    setMediaError(null);
    setPdfUrl(null);
    setUseNativePdfRange(false);
    setEpubUrl(null);

    if (needsFileData) {
      setFileData(null);
      // No file path means the document row was replicated from another device
      // but its file hasn't been downloaded here yet (or the path was lost in a
      // prior sync cycle). This is an expected state, not a crash: leave
      // fileData null so the viewer renders the "needs download / not synced"
      // fallback below instead of throwing a confusing load error.
      if (!doc.filePath) {
        if (currentGen === loadGenerationRef.current) {
          setIsLoading(false);
        }
        return;
      }
      try {
        // The bounded-range PDF source (PDFDataRangeTransport over the native
        // read_pdf_document_range command) is the default load path for PDFs in
        // the Tauri runtime on desktop AND mobile (design D10): pdf.js pulls
        // only the byte ranges it needs, so no whole-file buffer crosses the
        // IPC boundary. The whole-file readDocumentFile path below remains as
        // an explicit fallback when the range source is disabled or the
        // platform has no native commands (web/PWA).
        if (inferredType === "pdf" && isTauri()) {
          if (shouldUseNativePdfRangeSource({ isTauriRuntime: true, fileType: inferredType })) {
            if (currentGen !== loadGenerationRef.current) return;
            setUseNativePdfRange(true);
            setIsLoading(false);
            lastLoadedDocumentIdRef.current = doc.id;
            return;
          }
        }

        // On native mobile with the range source disabled, handing pdf.js a
        // streaming URL (convertFileSrc) still avoids reading the whole file
        // into a JS Uint8Array (a ~180MB document allocates a fixed ~189MB
        // array and blows the 512MB Java heap at launch when a document tab is
        // session-restored as active).
        if (isNativeMobile() && inferredType === "pdf") {
          const url = await convertFileSrc(doc.filePath);
          if (currentGen !== loadGenerationRef.current) return;
          setPdfUrl(url);
          setIsLoading(false);
          lastLoadedDocumentIdRef.current = doc.id;
          return;
        }

        // EPUBs stream from the backend loopback HTTP server instead of being
        // read whole into webview memory. The previous whole-file path
        // (readDocumentFile → Uint8Array → fileData.slice().buffer → epubjs)
        // OOMed the webview for files above ~20–30 MB (confirmed: 26 MB and
        // 84 MB both failed). epubjs/JSZip load a ZIP by URL and issue their
        // own byte-range requests, so they fetch only the central directory
        // and the spine entries they need. This also sidesteps the WebKitGTK
        // XMLHttpRequest-on-asset:// blocker that previously forced the whole
        // file path on Linux, because the loopback server speaks plain HTTP.
        // Design reference: openspec/changes/stream-epub-resources/design.md.
        if (inferredType === "epub") {
          try {
            const url = await documentsApi.getEpubStreamUrl(doc.filePath);
            if (currentGen !== loadGenerationRef.current) return;
            if (!url) {
              throw new Error("EPUB stream URL was empty.");
            }
            setEpubUrl(url);
            lastLoadedDocumentIdRef.current = doc.id;
          } catch (error) {
            if (currentGen !== loadGenerationRef.current) return;
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error("[DocumentViewer] Failed to resolve EPUB stream URL:", error);
            setMediaError(
              `Unable to open this EPUB${doc.title ? ` (${doc.title})` : ""}. ${errorMessage}`,
            );
            lastLoadedDocumentIdRef.current = null;
          } finally {
            if (currentGen === loadGenerationRef.current) {
              setIsLoading(false);
            }
          }
          return;
        }

        // Load PDF file data directly via backend in Tauri.
        // The convertFileSrc URL approach causes WebKit/CORS errors on Linux (WebKitGTK)
        // because pdfjs uses XMLHttpRequest internally, which is blocked on asset://.
        const rawBytes = await documentsApi.readDocumentFile(doc.filePath);
        if (currentGen !== loadGenerationRef.current) return;
        if (rawBytes.length === 0) {
          throw new Error(`${inferredType.toUpperCase()} file is empty.`);
        }
        // Ensure the Uint8Array has its own independent ArrayBuffer.
        // WebView2 (Windows) can detach the buffer during IPC transfer, causing
        // structuredClone failures when pdfjs-dist passes data to its worker.
        const bytes = new Uint8Array(rawBytes);
        setFileData(bytes);
        lastLoadedDocumentIdRef.current = doc.id;
      } catch (error) {
        if (currentGen !== loadGenerationRef.current) return;
        console.error(`Failed to load ${inferredType}:`, error);
        setMediaError(error instanceof Error ? error.message : String(error));
        lastLoadedDocumentIdRef.current = null;
      } finally {
        if (currentGen === loadGenerationRef.current) {
          setIsLoading(false);
        }
      }
    } else if (inferredType === "audio") {
      setMediaError(null);
      if (!doc.filePath) {
        if (currentGen !== loadGenerationRef.current) return;
        setMediaError("Audio document is missing a file path.");
        setIsLoading(false);
        lastLoadedDocumentIdRef.current = null;
      } else if (isTauri() || GLOBAL_AUDIO_PLAYBACK_ENABLED) {
        // AudiobookViewer (or GlobalAudioController when global playback is
        // enabled) owns the source lifecycle, including m4b preparation,
        // range streaming, browser-file object URL release, and fallbacks.
        // Let it mount immediately instead of waiting for a second source
        // resolution request here.
        if (currentGen !== loadGenerationRef.current) return;
        setIsLoading(false);
        lastLoadedDocumentIdRef.current = doc.id;
      } else {
        // The browser player cannot resolve browser-file:// paths itself, so
        // retain the browser object-URL resolution as a non-blocking setup step.
        const sourceRequest = mediaSourceRequestRef.current;
        void resolveLocalMediaSource(doc.filePath, "audio")
          .then((resolvedSource) => {
            if (currentGen !== loadGenerationRef.current) return;
            if (sourceRequest !== mediaSourceRequestRef.current) return;
            mediaSourceRef.current = resolvedSource;
            setMediaSource(resolvedSource);
            lastLoadedDocumentIdRef.current = doc.id;
            logAudiobookDiagnostic("source_resolution", {
              documentId: doc.id,
              filePath: doc.filePath,
              strategy: resolvedSource.strategy,
              status: "success",
            });
          })
          .catch((error) => {
            if (currentGen !== loadGenerationRef.current) return;
            if (sourceRequest !== mediaSourceRequestRef.current) return;
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error("[DocumentViewer] Failed to resolve audio source:", error);
            logAudiobookDiagnostic("source_resolution", {
              documentId: doc.id,
              filePath: doc.filePath,
              status: "failed",
              message: errorMessage,
            }, "error");
            setMediaError(errorMessage);
            lastLoadedDocumentIdRef.current = null;
          });
        if (currentGen === loadGenerationRef.current) {
          setIsLoading(false);
        }
      }
    } else if (inferredType === "video") {
      try {
        setMediaError(null);
        if (!doc.filePath) {
          throw new Error("Video document is missing a file path.");
        }
        const resolvedSource = await resolveLocalMediaSource(doc.filePath, inferredType);
        if (currentGen !== loadGenerationRef.current) return;
        mediaSourceRef.current = resolvedSource;
        setMediaSource(resolvedSource);
        lastLoadedDocumentIdRef.current = doc.id;
      } catch (error) {
        if (currentGen !== loadGenerationRef.current) return;
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error("[DocumentViewer] Failed to load video file:", error);
        setMediaError(errorMessage);
        lastLoadedDocumentIdRef.current = null;
      } finally {
        if (currentGen === loadGenerationRef.current) {
          setIsLoading(false);
        }
      }
    } else if (inferredType === "html") {
      if (isEditableBrowserArticleDocument(doc)) {
        if (currentGen === loadGenerationRef.current) {
          setIsLoading(false);
          lastLoadedDocumentIdRef.current = doc.id;
        }
      } else if (!doc.content && doc.filePath) {
        try {
          const bytes = await documentsApi.readDocumentFile(doc.filePath);
          if (currentGen !== loadGenerationRef.current) return;
          const text = new TextDecoder("utf-8").decode(bytes);
          const baseUrl = doc.metadata?.source || doc.filePath;
          const processed = processHtmlContent(text, baseUrl, doc.title, true);
          setHtmlContent(processed);
          lastLoadedDocumentIdRef.current = doc.id;
          try {
            const updated = await documentsApi.updateDocumentContent(doc.id, processed);
            updateDocument(doc.id, { content: updated.content ?? processed });
          } catch (error) {
            console.warn("[DocumentViewer] Failed to persist HTML content:", error);
            updateDocument(doc.id, { content: processed });
          }
        } catch (error) {
          if (currentGen !== loadGenerationRef.current) return;
          console.error(`[DocumentViewer] Failed to load html file:`, error);
          setMediaError(error instanceof Error ? error.message : String(error));
          lastLoadedDocumentIdRef.current = null;
        } finally {
          if (currentGen === loadGenerationRef.current) {
            setIsLoading(false);
          }
        }
      } else {
        if (currentGen === loadGenerationRef.current) {
          setIsLoading(false);
          lastLoadedDocumentIdRef.current = doc.id;
        }
      }
    } else {
      if (currentGen === loadGenerationRef.current) {
        setIsLoading(false);
        lastLoadedDocumentIdRef.current = doc.id;
      }
    }

    // Auto-extract should never block document open. Keep PDF opens lightweight and
    // defer extraction to explicit actions (OCR toggle) to avoid UI lock-ups.
    if (isAutoExtractEnabled() && doc.filePath && inferredType !== "pdf") {
      void (async () => {
        try {
          const extractionResult = await autoExtractWithCache(
            doc.id,
            doc.filePath,
            inferredType
          );

          if (currentGen !== loadGenerationRef.current) return;
          // Store extraction result for use in the UI
          if (extractionResult.ocrUsed && extractionResult.text) {
            setOcrContextText(extractionResult.text);
          }
        } catch (error) {
          console.error("[DocumentViewer] Auto-extract failed:", error);
        }
      })();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- complex init callback with many captured values; intentional empty deps
  }, []);

  // Busy-marking wrapper for the memory benchmark harness: an in-flight
  // document load counts as a non-quiescent state (memoryScenario/activity.ts).
  // `markBusy` is a runtime-gated no-op unless the harness env is present.
  const loadDocumentData = useCallback(
    async (doc: typeof currentDocument) => {
      markBusy(true);
      try {
        await loadDocumentDataInner(doc);
      } finally {
        markBusy(false);
      }
    },
    [loadDocumentDataInner],
  );

  useEffect(() => {
    if (!isTabActive) return;
    if (!documentId) return;

    let cancelled = false;

    setOcrContextText(null);
    setContextMenuState(null);

    // Only reload if documentId actually changed, OR if we haven't successfully loaded this document yet
    const shouldLoad = documentId !== lastDocumentIdRef.current ||
      documentId !== lastLoadedDocumentIdRef.current;

    if (shouldLoad) {
      lastDocumentIdRef.current = documentId;

      // Reset timer when document changes
      startTimeRef.current = Date.now();

      // Mark as viewed in session (for smart queue filtering)
      markItemViewed(documentId, false);

      const storeDoc = useDocumentStore.getState().documents.find((d) => d.id === documentId);
      const startedFromStore = Boolean(storeDoc && (storeDoc.filePath || storeDoc.content));
      if (startedFromStore && storeDoc) {
        setCurrentDocument(storeDoc);
        void loadDocumentData(storeDoc);
      }

      // A document can briefly fail to resolve right after import (e.g. the
      // backend write hasn't settled yet), so retry a couple of times before
      // treating it as genuinely missing.
      const attemptHydrate = (attemptsLeft: number) => {
        hydrateDocument(documentId)
          .then((fetched) => {
            if (cancelled) return;
            if (!fetched) {
              if (startedFromStore) return;
              if (attemptsLeft > 0) {
                setTimeout(() => {
                  if (!cancelled) attemptHydrate(attemptsLeft - 1);
                }, 400);
                return;
              }
              setIsLoading(false);
              setMediaError("Document not found in database.");
              lastLoadedDocumentIdRef.current = null;
              return;
            }
            setCurrentDocument(fetched);
            if (!startedFromStore || fetched.filePath !== storeDoc?.filePath) {
              void loadDocumentData(fetched);
            }
          })
          .catch((error) => {
            if (!cancelled && !startedFromStore) {
              console.error("Failed to hydrate document by id:", error);
              setIsLoading(false);
              setMediaError(error instanceof Error ? error.message : String(error));
              lastLoadedDocumentIdRef.current = null;
            }
          });
      };

      attemptHydrate(2);
    }

    return () => {
      cancelled = true;
      // Capture and save scroll position on document switch or unmount
      const container = getDocumentScrollContainer();
      let state = lastScrollStateRef.current;
      if (container) {
        const scrollTop = container.scrollTop;
        const scrollLeft = container.scrollLeft;
        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        const scrollPercent = maxScroll > 0 ? (scrollTop / maxScroll) * 100 : 0;
        state = {
          pageNumber: currentPageRef.current,
          scrollTop,
          scrollLeft,
          scrollHeight: container.scrollHeight,
          clientHeight: container.clientHeight,
          scrollPercent,
        };
        const storageKey = `document-scroll-position:${documentId}`;
        const payload = {
          pageNumber: state.pageNumber,
          scrollPercent: state.scrollPercent,
          scrollTop: state.scrollTop,
          scrollLeft: state.scrollLeft,
          scrollHeight: state.scrollHeight,
          clientHeight: state.clientHeight,
          updatedAt: Date.now(),
        };
        localStorage.setItem(storageKey, JSON.stringify(payload));
      }

      const viewState = lastViewStateRef.current
        ? { ...lastViewStateRef.current, updatedAt: Date.now() }
        : null;

      const pageNum = state?.pageNumber ?? currentPageRef.current;
      const pct = state?.scrollPercent ?? lastScrollStateRef.current?.scrollPercent ?? null;

      updateDocumentProgressAuto(documentId, pageNum, pct, null, viewState ?? undefined)
        .catch((error) => console.warn("Failed to save document progress on cleanup:", error));

      const unifiedPosition = getUnifiedPositionForDocument(docType, state || {
        pageNumber: pageNum,
        scrollPercent: pct ?? 0,
        scrollTop: state?.scrollTop ?? 0,
        scrollLeft: state?.scrollLeft ?? 0,
        scrollHeight: state?.scrollHeight ?? 0,
        clientHeight: state?.clientHeight ?? 0,
      });

      if (unifiedPosition) {
        saveDocumentPosition(documentId, unifiedPosition)
          .catch((error) => console.warn("Failed to save unified position on cleanup:", error));
      }
    };
  }, [documentId, isTabActive, hydrateDocument, setCurrentDocument, loadDocumentData, docType]);

  // Re-load the open document's file bytes when its filePath arrives after the
  // viewer was already mounted — i.e. the post-sync-download case. The main load
  // effect above runs at most once per documentId (guarded by
  // lastLoadedDocumentIdRef), so without this, a freshly-downloaded EPUB/PDF
  // would leave the viewer stuck on "source not loaded" until the user navigates
  // away and back. We only act when this is the open document, the path just
  // became usable, and we don't already have file data for it.
  // Guard the deref: if currentDocument is null (e.g. launch before a doc is
  // selected) and documentId is also undefined, `currentDocument?.id ===
  // documentId` is `undefined === undefined` → true, which would then evaluate
  // `currentDocument.filePath` on a null object and crash. Require a real
  // currentDocument before reading its path.
  const openFilePath =
    currentDocument && currentDocument.id === documentId
      ? currentDocument.filePath
      : undefined;
  // Stable descriptor for the local-video player: an inline object literal here
  // would change identity on every viewer re-render, making the player's
  // useMemo-derived candidate array look new each time and churning its
  // source-resolution effect for content-identical sources.
  const localVideoSource = useMemo(
    () =>
      mediaSource
        ? {
            src: mediaSource.src,
            mimeType: mediaSource.mimeType,
            strategy: mediaSource.strategy,
            alreadyPlayable: true,
          }
        : null,
    [mediaSource],
  );
  useEffect(() => {
    if (!isTabActive) return;
    if (!documentId || !openFilePath) return;
    // Only file-based types (pdf/epub) need a reload; audio/video/markdown/etc.
    // resolve their source through a different path.
    const ext = openFilePath.split(".").pop()?.toLowerCase();
    const inferred = normalizeDocumentType(currentDocument?.fileType) ?? normalizeDocumentType(ext);
    if (inferred !== "pdf" && inferred !== "epub") return;
    if (fileData || epubUrl) return; // already loaded
    // Allow the main load effect's guard to re-admit this document, then load.
    lastLoadedDocumentIdRef.current = null;
    if (currentDocument) {
      void loadDocumentData(currentDocument);
    }
  }, [openFilePath, documentId, currentDocument, fileData, epubUrl, isTabActive, loadDocumentData]);

  useEffect(() => {
    if (focusedExtractId) {
      setViewMode("extracts");
      return;
    }
    if (initialViewMode) {
      setViewMode(initialViewMode);
      return;
    }
    setViewMode("document");
  }, [documentId, initialViewMode, focusedExtractId]);

  useEffect(() => {
    if (docType !== "pdf") return;
    setPagesRendered(false);
  }, [docType, scale, zoomMode, currentDocument?.id]);

  useLinuxEpubMenuRegion(
    containerRef,
    isTabActive && docType === "html" && Boolean(iframeElement),
  );

  // Image Save hover listener
  useEffect(() => {
    const figureSourceLabel =
      docType === "html"
        ? "HTML figure"
        : docType === "markdown"
          ? "Markdown figure"
          : "Document figure";

    const handleMouseOver = (e: MouseEvent) => {
      const img = isTabActive ? resolveHoveredImageElement(e.target, window.document) : null;
      if (img && containerRef.current?.contains(img)) {
        const src = img.currentSrc || img.src || img.getAttribute("src") || "";
        if (!src) return;
        const rect = img.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        window.dispatchEvent(
          new CustomEvent("image-hover", {
            detail: {
              src,
              documentId,
              referrerUrl: imageReferrerUrl,
              sourceLabel: figureSourceLabel,
              rect: {
                left: rect.left,
                top: rect.top,
                width: rect.width,
                height: rect.height,
              },
            },
          })
        );
      }
    };

    const handleMouseOut = (e: MouseEvent) => {
      const img = isTabActive ? resolveHoveredImageElement(e.target, window.document) : null;
      if (img && containerRef.current?.contains(img)) {
        window.dispatchEvent(new CustomEvent("image-leave"));
      }
    };

    const mainDoc = window.document;
    mainDoc.addEventListener("mouseover", handleMouseOver);
    mainDoc.addEventListener("mouseout", handleMouseOut);

    const iframe = iframeElement;
    let iframeDoc: Document | null = null;
    let hoveredIframeImg: HTMLImageElement | null = null;
    const dispatchIframeImageHover = (img: HTMLImageElement) => {
      const src = img.currentSrc || img.src || img.getAttribute("src") || "";
      if (!src) return;
      const rect = img.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const iframeRect = iframe?.getBoundingClientRect();
      if (!iframeRect) return;
      hoveredIframeImg = img;
      window.dispatchEvent(
        new CustomEvent("image-hover", {
          detail: {
            src,
            documentId,
            referrerUrl: imageReferrerUrl,
            sourceLabel: figureSourceLabel,
            rect: {
              left: rect.left + iframeRect.left,
              top: rect.top + iframeRect.top,
              width: rect.width,
              height: rect.height,
            },
          },
        })
      );
    };
    const clearIframeImageHover = () => {
      if (!hoveredIframeImg) return;
      hoveredIframeImg = null;
      window.dispatchEvent(new CustomEvent("image-leave"));
    };

    const handleIframeMouseOver = (e: MouseEvent) => {
      const img = resolveHoveredImageElement(e.target, iframeDoc);
      if (img) dispatchIframeImageHover(img);
    };

    const handleIframeMouseOut = (e: MouseEvent) => {
      const img = resolveHoveredImageElement(e.target, iframeDoc);
      if (img) {
        hoveredIframeImg = null;
        window.dispatchEvent(new CustomEvent("image-leave"));
      }
    };

    const handleNativePointerMove = (event: Event) => {
      if (!isTabActive || !iframe || !iframeDoc) {
        clearIframeImageHover();
        return;
      }
      const point = readNativeReaderPointerPoint(event, iframe);
      if (!point) return;
      if (!point.inside) {
        clearIframeImageHover();
        return;
      }
      const iframeRect = iframe.getBoundingClientRect();
      const target = iframeDoc.elementFromPoint?.(
        point.x - iframeRect.left,
        point.y - iframeRect.top,
      );
      const img = resolveHoveredImageElement(target ?? null, iframeDoc);
      if (img) {
        dispatchIframeImageHover(img);
      } else {
        clearIframeImageHover();
      }
    };

    const markReadingInteraction = () => window.dispatchEvent(new Event("reader-interaction"));
    const readerInteractionEvents = ["pointerdown", "wheel", "keydown", "touchstart"];

    const attachToIframe = () => {
      try {
        iframeDoc = iframe?.contentDocument || iframe?.contentWindow?.document || null;
        if (iframeDoc) {
          for (const event of readerInteractionEvents) {
            iframeDoc.addEventListener(event, markReadingInteraction, { passive: true });
          }
          iframeDoc.addEventListener("mouseover", handleIframeMouseOver);
          iframeDoc.addEventListener("mouseout", handleIframeMouseOut);
        }
      } catch (err) {
        console.warn("Could not attach hover listeners to HTML iframe", err);
      }
    };

    if (iframe) {
      iframe.addEventListener("load", attachToIframe);
      window.addEventListener(NATIVE_READER_POINTER_MOVE_EVENT, handleNativePointerMove);
      attachToIframe();
    }

    return () => {
      mainDoc.removeEventListener("mouseover", handleMouseOver);
      mainDoc.removeEventListener("mouseout", handleMouseOut);
      if (iframe) {
        iframe.removeEventListener("load", attachToIframe);
        window.removeEventListener(NATIVE_READER_POINTER_MOVE_EVENT, handleNativePointerMove);
      }
      if (iframeDoc) {
        try {
          for (const event of readerInteractionEvents) iframeDoc.removeEventListener(event, markReadingInteraction);
          iframeDoc.removeEventListener("mouseover", handleIframeMouseOver);
          iframeDoc.removeEventListener("mouseout", handleIframeMouseOut);
        } catch { /* ignore */ }
      }
      clearIframeImageHover();
    };
  }, [docType, documentId, iframeElement, imageReferrerUrl, isTabActive]);

  // Save scroll progress when switching away from document view (e.g., to extracts or cards)
  const prevViewModeRef = useRef<ViewMode | null>(null);
  useEffect(() => {
    if (prevViewModeRef.current === "document" && viewMode !== "document") {
      setContextMenuState(null);
      // Flush any pending HTML iframe scroll capture
      if (htmlScrollTimeoutRef.current !== null) {
        clearTimeout(htmlScrollTimeoutRef.current);
        htmlScrollTimeoutRef.current = null;
        const state = captureHtmlScrollState();
        if (state) lastScrollStateRef.current = state;
      }
      saveScrollProgress("viewMode change");
    }
    prevViewModeRef.current = viewMode;
  }, [viewMode, saveScrollProgress, captureHtmlScrollState]);

  useSessionCheckpoint(async () => {
    if (docType === "html") {
      const latest = captureHtmlScrollState();
      if (latest) lastScrollStateRef.current = latest;
      await saveScrollProgress("guided session checkpoint");
    } else if (docType === "markdown" && lastScrollStateRef.current) {
      await persistScrollState(lastScrollStateRef.current);
    }
  });

  // Track if this tab is currently visible/active
  const isVisibleRef = useRef(true);

  const reloadHtmlIframeAfterResume = useCallback(() => {
    if (!isTabActive || docType !== "html" || viewModeRef.current !== "document") return;
    const iframe = iframeRef.current;
    const srcDoc = iframe?.srcdoc || iframe?.getAttribute("srcdoc") || "";
    if (!iframe || !srcDoc) return;

    const now = Date.now();
    if (now - htmlResumeReloadAtRef.current < 500) return;
    htmlResumeReloadAtRef.current = now;

    const state = captureHtmlScrollState() ?? lastScrollStateRef.current;
    if (currentDocument?.id && state) {
      htmlRestorationPendingRef.current = {
        docId: currentDocument.id,
        pageNumber: state.pageNumber,
        scale: scaleRef.current,
        zoomMode: zoomModeRef.current,
        rotation: 0,
        viewMode: viewModeRef.current,
        dest: null,
        scrollTop: state.scrollTop,
        scrollLeft: state.scrollLeft,
        scrollPercent: state.scrollPercent,
        updatedAt: now,
        version: 1,
      };
    }

    // WKWebView can discard a srcdoc iframe's rendered backing store while
    // its container or the app is hidden. Assigning the same srcdoc is a
    // no-op in WebKit, so remount the active frame and restore its scroll in
    // the onLoad handler. Inactive tabs stay untouched for responsiveness.
    setIsHtmlFrameReady(false);
    setHtmlFrameRevision((revision) => revision + 1);
  }, [isTabActive, docType, captureHtmlScrollState, currentDocument?.id]);

  const recoverHtmlIframeAfterTabReactivation = useCallback(() => {
    // TabContent keeps inactive tabs mounted under display:none. WebKit can
    // discard the iframe backing store in that state without firing a document
    // visibility or window focus event. If the DOM is intact, a compositor
    // repaint is enough and avoids reparsing a large article on every tab
    // switch. Fall back to a remount only when WebKit also discarded the DOM.
    if (!isTabActive || docType !== "html" || viewModeRef.current !== "document") return;
    const iframe = iframeRef.current;
    const body = iframe?.contentDocument?.body;
    if (iframe && body && body.childNodes.length > 0) {
      iframe.style.transform = "translateZ(0)";
      requestAnimationFrame(() => {
        if (iframeRef.current === iframe) {
          iframe.style.removeProperty("transform");
          setIsHtmlFrameReady(true);
        }
      });
      return;
    }
    htmlResumeReloadAtRef.current = 0;
    reloadHtmlIframeAfterResume();
  }, [isTabActive, docType, reloadHtmlIframeAfterResume]);
  useTabReactivation(isTabActive, recoverHtmlIframeAfterTabReactivation);

  // Save position when tab becomes hidden (user switches to another tab)
  // and restore position when tab becomes visible again
  useEffect(() => {
    const handleVisibilityChange = () => {
      const isVisible = !document.hidden;
      const wasVisible = isVisibleRef.current;
      
      if (!isVisible && wasVisible) {
        // Tab is being hidden - save position immediately
        
        // IMPORTANT: Flush any pending debounced scroll save before saving
        if (scrollSaveTimeoutRef.current !== null) {
          clearTimeout(scrollSaveTimeoutRef.current);
          scrollSaveTimeoutRef.current = null;
          // Persist the last scroll state immediately
          if (lastScrollStateRef.current) {
            persistScrollState(lastScrollStateRef.current);
          }
        }
        
        // Also call saveScrollProgress for any additional cleanup
        saveScrollProgress("tab-hidden");
        
        // CRITICAL: Also write directly to localStorage to bypass setViewState debounce
        // This ensures the position is available immediately when tab becomes visible again
        if (currentDocument?.id && lastScrollStateRef.current) {
          const state = lastScrollStateRef.current;
          const now = Date.now();
          
          // Write to the view state key directly (bypassing debounce)
          const viewState: ViewState = {
            docId: currentDocument.id,
            pageNumber: state.pageNumber,
            scale: scaleRef.current,
            zoomMode: zoomModeRef.current,
            rotation: 0,
            viewMode: viewModeRef.current,
            dest: null,
            scrollTop: state.scrollTop,
            scrollLeft: state.scrollLeft,
            scrollPercent: state.scrollPercent,
            updatedAt: now,
            version: 1,
          };
          const primaryKey = resolvePreferredViewStateKey(currentDocument.id);
          const legacyKey = getViewStateKey({ documentId: currentDocument.id });
          if (primaryKey) localStorage.setItem(primaryKey, JSON.stringify(viewState));
          if (legacyKey && legacyKey !== primaryKey) localStorage.setItem(legacyKey, JSON.stringify(viewState));
          lastViewStateRef.current = viewState;
          
          // Also update legacy keys
          localStorage.setItem(`document-scroll-position:${currentDocument.id}`, JSON.stringify({
            pageNumber: state.pageNumber,
            scrollPercent: state.scrollPercent,
            scrollTop: state.scrollTop,
            scrollLeft: state.scrollLeft,
            scrollHeight: state.scrollHeight,
            clientHeight: state.clientHeight,
            updatedAt: now,
          }));
          localStorage.setItem(`pdf-position-${currentDocument.id}`, JSON.stringify({
            type: "page",
            page: state.pageNumber,
            scrollTop: state.scrollTop,
            percent: state.scrollPercent,
            updatedAt: now
          }));
        }
        
        isVisibleRef.current = false;
      } else if (isVisible && !wasVisible) {
        // Tab is becoming visible again
        isVisibleRef.current = true;
        reloadHtmlIframeAfterResume();
        
        // A mounted reader retains its viewport while hidden. Reopening a
        // destroyed reader runs the normal initial restoration path instead.

      }
    };

    // Also handle pagehide event (fires when page is being unloaded/navigated away)
    const handlePageHide = () => {
      flushAllViewStateWrites();
      
      // Flush any pending debounced save before page hides
      if (scrollSaveTimeoutRef.current !== null) {
        clearTimeout(scrollSaveTimeoutRef.current);
        scrollSaveTimeoutRef.current = null;
        if (lastScrollStateRef.current) {
          persistScrollState(lastScrollStateRef.current);
        }
      }
      
      saveScrollProgress("pagehide");
    };

    // Handle beforeunload as an extra safety measure (especially for desktop browsers)
    const handleBeforeUnload = () => {
      flushAllViewStateWrites();
      
      // Flush any pending debounced save
      if (scrollSaveTimeoutRef.current !== null) {
        clearTimeout(scrollSaveTimeoutRef.current);
        scrollSaveTimeoutRef.current = null;
        if (lastScrollStateRef.current) {
          persistScrollState(lastScrollStateRef.current);
        }
      }
      
      saveScrollProgress("beforeunload");
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", recoverHtmlIframeAfterTabReactivation);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handleBeforeUnload);
    
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", recoverHtmlIframeAfterTabReactivation);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [documentId, docType, currentDocument?.id, saveScrollProgress, resolvePreferredViewStateKey, resolveViewStateKeyCandidates, persistScrollState, reloadHtmlIframeAfterResume, recoverHtmlIframeAfterTabReactivation]);

  // Restore scroll position for this document
  useEffect(() => {
    // Only reset restoration state when document ID changes, not on viewMode change
    // to avoid race conditions with pending restoration
    restorationInProgressRef.current = false;
    restoreScrollDoneRef.current = false;
    setPdfNavigationRequest(null);
    setRestoreRequestId(0);
    setPagesRendered(false);
    setScale(1.0);
    setZoomMode("fit-width");
    pendingViewStateRef.current = null;
    lastViewStateRef.current = null;
    lastScrollStateRef.current = null;
    setRestoreState(null);
  }, [currentDocument?.id]);


  // Parse URL fragment and restore state after document is loaded
  useEffect(() => {
    if (!currentDocument || !documentId || !enablePdfUrlSync) return;

    skipStoredScrollRef.current = false;
    const state = parseStateFromUrl();
    const hasUrlState = state.scroll !== undefined || state.pos !== undefined || state.zoom !== undefined;
    skipStoredScrollRef.current = hasUrlState;

    // Restore page number from fragment
    if (state.pos !== undefined) {
      setPageNumber(state.pos);
      // If URL provides position, allow auto-scroll to navigate there
      if (hasUrlState) {
        setSuppressPdfAutoScroll(false);
        restoreScrollDoneRef.current = true;
        restorationInProgressRef.current = false;
      }
    }

    // Restore zoom/scale from fragment
    if (state.zoom !== undefined) {
      if (typeof state.zoom === 'number') {
        setScale(state.zoom);
        setZoomMode('custom');
      } else if (state.zoom === 'page-width' || state.zoom === 'fit-width') {
        setZoomMode('fit-width');
      } else if (state.zoom === 'fit-page') {
        setZoomMode('fit-page');
      }
    }

    if (state.scroll !== undefined) {
      setRestoreState({
        docId: currentDocument.id, pageNumber: state.pos ?? currentDocument.currentPage ?? 1,
        scale: scaleRef.current, zoomMode: zoomModeRef.current, rotation: 0,
        viewMode: "document", dest: null, scrollPercent: state.scroll,
        updatedAt: Date.now(), version: 1,
      });
      setSuppressPdfAutoScroll(true);
    }

    // TODO: Restore highlights and extracts from fragment IDs
    // This would require loading the specific highlights/extracts and displaying them
    // For now, we just parse the state but don't restore highlights/extracts
    if (state.highlights || state.extracts) {
    }
  }, [currentDocument, documentId]);

  useEffect(() => {
    if (viewMode !== "document") return;
    if (docType !== "pdf" && docType !== "html") return;
    if (isLoading) return;
    if (!currentDocument?.id) return;
    if (restoreScrollDoneRef.current) return;
    if (
      (docType === "pdf" && initialJump?.kind === "pdf") ||
      (docType === "html" && initialJump?.kind === "html")
    ) {
      setRestoreState(null);
      pendingViewStateRef.current = null;
      lastViewStateRef.current = null;
      setSuppressPdfAutoScroll(false);
      restoreScrollDoneRef.current = true;
      restorationInProgressRef.current = false;
      return;
    }
    if (skipStoredScrollRef.current) {
      setSuppressPdfAutoScroll(false);
      restoreScrollDoneRef.current = true;
      restorationInProgressRef.current = false;
      return;
    }

    // Mark restoration as in progress to prevent reset effect from clearing state
    restorationInProgressRef.current = true;

    const docId = currentDocument.id;
    const preferredKey = resolvePreferredViewStateKey(docId);
    const candidateKeys = resolveViewStateKeyCandidates(docId);
    let localViewState: ViewState | null = null;
    let localViewStateKey: string | null = null;
    for (const key of candidateKeys) {
      const candidate = getViewState(key);
      if (!candidate) continue;
      if (!localViewState || candidate.updatedAt > localViewState.updatedAt) {
        localViewState = candidate;
        localViewStateKey = key;
      }
    }

    // Migrate legacy/local state into the preferred key so future restores use the stable, namespaced key.
    if (preferredKey && localViewState && localViewStateKey && localViewStateKey !== preferredKey) {
      setViewState(preferredKey, localViewState);
    }
    const remoteRaw = (currentDocument as any)?.currentViewState ?? (currentDocument as any)?.current_view_state;
    let remoteViewState: ViewState | null = null;
    if (typeof remoteRaw === "string") {
      remoteViewState = parseViewState(remoteRaw);
    } else if (remoteRaw && typeof remoteRaw === "object" && typeof (remoteRaw as ViewState).updatedAt === "number") {
      remoteViewState = remoteRaw as ViewState;
    }

    let selectedViewState = localViewState;
    if (remoteViewState && (!selectedViewState || remoteViewState.updatedAt > selectedViewState.updatedAt)) {
      selectedViewState = {
        ...remoteViewState,
        docId: remoteViewState.docId || docId,
      };
    }

    // `current_view_state` is not synced across devices; if the synced document
    // carries a newer position timestamp than our local view-state, yield to
    // the synced position path below instead of restoring a stale local page.
    const docModifiedMs = currentDocument?.dateModified
      ? new Date(currentDocument.dateModified).getTime()
      : 0;
    const hasSyncedProgress = Boolean(
      (currentDocument as any)?.positionJson ?? (currentDocument as any)?.position_json
      ?? (typeof currentDocument?.currentScrollPercent === "number" ? currentDocument.currentScrollPercent : null)
      ?? (typeof currentDocument?.currentPage === "number" && currentDocument.currentPage > 1 ? currentDocument.currentPage : null),
    );
    if (
      selectedViewState &&
      !remoteViewState &&
      hasSyncedProgress &&
      Number.isFinite(docModifiedMs) &&
      docModifiedMs > selectedViewState.updatedAt
    ) {
      selectedViewState = null;
    }

    if (!selectedViewState) {
      let legacyParsed: { scrollPercent?: number; scrollTop?: number; pageNumber?: number; updatedAt?: number } | null = null;
      const stored = scrollStorageKey ? localStorage.getItem(scrollStorageKey) : null;
      // Also check PDFViewer's legacy key as fallback
      const legacyStored = docId ? localStorage.getItem(`pdf-position-${docId}`) : null;

      if (stored) {
        try {
          legacyParsed = JSON.parse(stored);
        } catch {
          legacyParsed = null;
        }
      }
      
      // If no DocumentViewer state, or if PDFViewer state is newer, use PDFViewer state
      if (legacyStored) {
        try {
          const legacyState = JSON.parse(legacyStored);
          // If we don't have stored state, or legacy state has a timestamp and it's newer
          // Note: legacy state might not have updatedAt, so we prioritize 'stored' if it exists unless we're sure
          if (!legacyParsed || (legacyState.updatedAt && (!legacyParsed.updatedAt || legacyState.updatedAt > legacyParsed.updatedAt))) {
             // Adapt legacy state format to our needs
             const adapted = {
               pageNumber: legacyState.page ?? legacyState.pageNumber ?? 1,
               scrollTop: legacyState.scrollTop,
               scrollPercent: legacyState.percent ?? legacyState.scrollPercent,
               updatedAt: legacyState.updatedAt
             };
             legacyParsed = adapted;
          }
        } catch {
          // Ignore parse errors
        }
      }
      const remoteUpdatedAt = currentDocument?.dateModified
        ? new Date(currentDocument.dateModified).getTime()
        : 0;
      const localUpdatedAt = legacyParsed?.updatedAt ?? 0;
      
      // Check for positionJson (unified position storage) first
      const positionJson = (currentDocument as any)?.positionJson ?? (currentDocument as any)?.position_json;
      let parsedPosition: { type: string; page?: number; percent?: number; cfi?: string; offset?: number } | null = null;
      if (positionJson) {
        try {
          parsedPosition = typeof positionJson === 'string' ? JSON.parse(positionJson) : positionJson;
        } catch {
          parsedPosition = null;
        }
      }
      
      const hasRemoteProgress = typeof currentDocument?.currentScrollPercent === "number" || parsedPosition !== null;

      if ((hasRemoteProgress && remoteUpdatedAt > localUpdatedAt) || !legacyParsed) {
        // Use positionJson if available, otherwise fall back to legacy fields
        if (parsedPosition) {
          let pageNumber = 1;
          let scrollPercent: number | null = null;
          
          switch (parsedPosition.type) {
            case 'page':
              pageNumber = parsedPosition.page ?? 1;
              // Estimate scroll percent from page number if total pages is known
              if (currentDocument?.totalPages && currentDocument.totalPages > 0) {
                scrollPercent = ((pageNumber - 1) / currentDocument.totalPages) * 100;
              }
              break;
            case 'scroll':
              scrollPercent = parsedPosition.percent ?? 0;
              break;
            case 'cfi':
              // For EPUB CFI, we can't easily convert to page number
              // Keep scrollPercent from legacy fields if available
              scrollPercent = currentDocument?.currentScrollPercent ?? 0;
              break;
          }
          
          legacyParsed = {
            scrollPercent: scrollPercent ?? undefined,
            pageNumber: pageNumber,
            updatedAt: remoteUpdatedAt || Date.now(),
          };
        } else {
          legacyParsed = hasRemoteProgress
            ? {
              scrollPercent: currentDocument.currentScrollPercent,
              pageNumber: currentDocument.currentPage ?? undefined,
              updatedAt: remoteUpdatedAt || Date.now(),
            }
            : null;
        }
      }

      if (legacyParsed) {
        // Use refs for scale/zoomMode/viewMode to avoid dependency issues
        selectedViewState = {
          docId,
          pageNumber: legacyParsed.pageNumber ?? 1,
          scale: scaleRef.current,
          zoomMode: zoomModeRef.current,
          rotation: 0,
          viewMode: viewModeRef.current,
          dest: null,
          scrollTop: legacyParsed.scrollTop ?? null,
          scrollPercent: legacyParsed.scrollPercent ?? null,
          updatedAt: legacyParsed.updatedAt ?? Date.now(),
          version: 1,
        };
      }
    }

    if (!selectedViewState) {
      setSuppressPdfAutoScroll(false);
      restoreScrollDoneRef.current = true;
      restorationInProgressRef.current = false;
      return;
    }

    pendingViewStateRef.current = selectedViewState;
    lastViewStateRef.current = selectedViewState;
    currentPageRef.current = selectedViewState.pageNumber;

    // For HTML documents, queue restoration for the iframe onLoad handler
    if (docType === "html") {
      htmlRestorationPendingRef.current = selectedViewState;
      restoreScrollDoneRef.current = true;
      restorationInProgressRef.current = true;
      return;
    }

    setRestoreState(selectedViewState);
    setSuppressPdfAutoScroll(true);

    if (selectedViewState.zoomMode) {
      setZoomMode(selectedViewState.zoomMode);
    }
    if (typeof selectedViewState.scale === "number") {
      setScale(selectedViewState.scale);
    }
    if (typeof selectedViewState.pageNumber === "number" && selectedViewState.pageNumber > 0) {
      setPageNumber(selectedViewState.pageNumber);
    }
    // Note: restorationInProgressRef will be cleared by the verification effect after restoration completes
  }, [currentDocument, docType, initialJump, isLoading, resolvePreferredViewStateKey, resolveViewStateKeyCandidates, scrollStorageKey, viewMode]);

  // The child owns readiness, destination geometry and arrival verification.
  // Parent retry loops formerly reissued saved positions after a TOC selection
  // (especially a same-page selection), competing with the reader itself.
  const handleInitialRestoreComplete = useCallback(() => {
    restoreScrollDoneRef.current = true;
    restorationInProgressRef.current = false;
    pendingViewStateRef.current = null;
    setRestoreState(null);
    setSuppressPdfAutoScroll(false);
  }, []);

  // NOTE: a previous effect unconditionally called loadQueue() on every
  // DocumentViewer mount. In Scroll Mode, a new DocumentViewer mounts on every
  // item advance, so this re-fetched and re-sorted the shared queue store
  // constantly — reshuffling the background queue list while the user read. The
  // queue is already loaded by the queue views on first activation and by the
  // explicit Toolbar refresh; the post-action reload after archiving (below)
  // remains. Removing this mount-reload keeps the queue order stable.
  // Note: visibilitychange handling is done in the effect above with restoration logic

  useEffect(() => {
    return () => {
      if (scrollSaveTimeoutRef.current !== null) {
        clearTimeout(scrollSaveTimeoutRef.current);
        scrollSaveTimeoutRef.current = null;
      }
      if (htmlScrollTimeoutRef.current !== null) {
        clearTimeout(htmlScrollTimeoutRef.current);
        htmlScrollTimeoutRef.current = null;
      }

      const storageKey = lastScrollMetaRef.current?.storageKey;
      const documentId = lastScrollMetaRef.current?.documentId;

      if (!storageKey || !documentId) {
        return;
      }
      const activeDocType = docTypeRef.current;
      if (activeDocType !== "pdf" && activeDocType !== "markdown" && activeDocType !== "html") {
        return;
      }
      if (restorationInProgressRef.current) {
        return;
      }
      if (observedScrollDocumentRef.current !== documentId && !lastScrollStateRef.current) {
        return;
      }

      // Always try to capture the latest scroll state from DOM first
      // This is more reliable than the debounced ref which might be stale
      let stateToSave = lastScrollStateRef.current;
      
      // Try reading from DOM first - the scroll container might still be available
      const container = getDocumentScrollContainer();
      if (container) {
        const scrollTop = container.scrollTop;
        const scrollLeft = container.scrollLeft;
        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        const scrollPercent = maxScroll > 0 ? (scrollTop / maxScroll) * 100 : 0;
        
        if (scrollTop > 0 || (observedScrollDocumentRef.current === documentId && !stateToSave)) {
          stateToSave = {
            pageNumber: currentPageRef.current,
            scrollTop,
            scrollLeft,
            scrollHeight: container.scrollHeight,
            clientHeight: container.clientHeight,
            scrollPercent,
          };
        }
      }

      if (!stateToSave) {
        const fallbackViewState = lastViewStateRef.current;
        if (!fallbackViewState) {
          return;
        }
        stateToSave = {
          pageNumber: fallbackViewState.pageNumber ?? currentPageRef.current,
          scrollTop: fallbackViewState.scrollTop ?? 0,
          scrollLeft: fallbackViewState.scrollLeft ?? 0,
          scrollHeight: 0,
          clientHeight: 0,
          scrollPercent: fallbackViewState.scrollPercent ?? 0,
        };
      }

      const payload = {
        pageNumber: stateToSave.pageNumber,
        scrollPercent: stateToSave.scrollPercent,
        scrollTop: stateToSave.scrollTop,
        scrollLeft: stateToSave.scrollLeft,
        scrollHeight: stateToSave.scrollHeight,
        clientHeight: stateToSave.clientHeight,
        updatedAt: Date.now(),
      };

      localStorage.setItem(storageKey, JSON.stringify(payload));
      
      // Also sync to PDFViewer's legacy key
      if (documentId) {
        const legacyPayload = {
          type: "page",
          page: stateToSave.pageNumber,
          scrollTop: stateToSave.scrollTop,
          percent: stateToSave.scrollPercent,
          updatedAt: Date.now()
        };
        localStorage.setItem(`pdf-position-${documentId}`, JSON.stringify(legacyPayload));
      }

      const primaryViewStateKey = resolvePreferredViewStateKey(documentId) ?? getPreferredViewStateKey({ documentId });
      const legacyViewStateKey = getViewStateKey({ documentId });
      const viewState = lastViewStateRef.current
        ? {
          ...lastViewStateRef.current,
          scale: scaleRef.current,
          zoomMode: zoomModeRef.current,
          updatedAt: Date.now(),
        }
        : {
          docId: documentId,
          pageNumber: stateToSave.pageNumber,
          scale: scaleRef.current,
          zoomMode: zoomModeRef.current,
          rotation: 0,
          viewMode: viewModeRef.current,
          dest: null,
          scrollTop: stateToSave.scrollTop,
          scrollLeft: stateToSave.scrollLeft,
          scrollPercent: stateToSave.scrollPercent,
          updatedAt: Date.now(),
          version: 1,
        };

      if (primaryViewStateKey) setViewState(primaryViewStateKey, viewState);
      if (legacyViewStateKey && legacyViewStateKey !== primaryViewStateKey) {
        setViewState(legacyViewStateKey, viewState);
      }
      flushAllViewStateWrites();

      updateDocumentProgressAuto(documentId, stateToSave.pageNumber, stateToSave.scrollPercent, null, viewState)
        .catch((error) => console.warn("Failed to save document progress on cleanup:", error));
    };
  }, []);

  useEffect(() => {
    if (!documentId) return;
    setOcrResult(null);
    setPdfViewMode("pdf");
    setPdfTextSelectionCapability(null);
  }, [documentId]);

  useEffect(() => {
    if (docType === "pdf" || docType === "markdown" || docType === "html" || docType === "epub") return;

    const handleSelection = () => {
      const selection = window.getSelection();
      if (!selection) return;
      if (!isDesktopSelectionInViewerContent(selection, containerRef.current)) {
        return;
      }
      updateSelection(selection.toString(), undefined);
    };

    document.addEventListener("mouseup", handleSelection);
    document.addEventListener("keyup", handleSelection);

    return () => {
      document.removeEventListener("mouseup", handleSelection);
      document.removeEventListener("keyup", handleSelection);
    };
  }, [docType, updateSelection]);

  // Mobile PWA: surface text-selection actions only once the selection is
  // STABLE. The previous version opened the actions sheet on the first
  // `selectionchange` — i.e. the instant a long-press selected one word —
  // and its full-screen scrim then covered the native drag handles, so the
  // selection could never be adjusted (and dismissing the sheet mid-action-
  // mode wedged the WebView). Now the sheet waits until the selection has
  // stopped changing for SELECTION_STABLE_MS *and* no touch is active: a
  // long-press hold or a handle drag keeps re-arming the wait.
  useEffect(() => {
    // V2: the selection-interaction controller replaces this effect entirely —
    // including the empty-selection `hideSelectionUi()` path, which the
    // machine can only apply to selecting/settling/ready (a running/result
    // action survives selection collapse).
    if (selectionV2) return;
    if (!isMobileTouch) return;

    const SELECTION_STABLE_MS = 500;
    // If a touch is still down when the stability timer fires (long-press
    // hold, handle drag), defer in short steps — but never forever: Android
    // swallows touchend for gestures the system consumes (native selection
    // handles), and an unbounded defer loop kept the CPU busy forever.
    const MAX_DEFER_MS = 3000;

    let stableTimer: ReturnType<typeof setTimeout> | null = null;
    let touchActive = false;
    let deferStartedAt = 0;

    const clearStableTimer = () => {
      if (stableTimer) {
        clearTimeout(stableTimer);
        stableTimer = null;
      }
    };

    const hideSelectionUi = () => {
      clearStableTimer();
      // The selection is gone, so a future selection is a fresh gesture that
      // deserves a fresh sheet — drop the dismissal guard.
      dismissedSelectionKeyRef.current = null;
      dismissedSelectionAtRef.current = 0;
      activeSelectionKeyRef.current = null;
      setMobileSelection(prev =>
        prev.text ? { text: "", passage: "", position: { x: 0, y: 0 }, showButton: false } : prev,
      );
    };

    // A live, non-empty selection anchored inside document content, or null.
    const readDocumentSelection = (): Selection | null => {
      const selection = window.getSelection();
      return isMobileSelectionInViewerContent(selection, containerRef.current) ? selection : null;
    };

    // Scroll dismissal: close the sheet, drop app-level selection state, and
    // record the suppression — but NEVER touch the native selection (Android
    // wedge workaround; it dissolves on its own or survives harmlessly).
    const dismissSelectionUiFromScroll = () => {
      clearStableTimer();
      if (activeSelectionKeyRef.current) {
        dismissedSelectionKeyRef.current = activeSelectionKeyRef.current;
        dismissedSelectionAtRef.current = Date.now();
      }
      setMobileSelection(prev =>
        prev.text ? { text: "", passage: "", position: { x: 0, y: 0 }, showButton: false } : prev,
      );
    };

    // Scroll events don't bubble, but they DO reach capture listeners on the
    // document, so one listener covers every content scroller (PDF fixed and
    // reflow containers, markdown/HTML hosts). Only scrollers inside the
    // document content count — the actions sheet and other overlays scroll
    // their own trees and must not dismiss anything.
    const scrollDismissGate = createScrollDismissGate();

    const isDocumentContentScrollTarget = (target: EventTarget | null): target is Element => {
      if (!(target instanceof Element)) return false;
      if (!containerRef.current?.contains(target)) return false;
      if (target.closest("[data-assistant-panel='true']")) return false;
      return target.closest("[data-document-content='true'], .prose, .textLayer") !== null;
    };

    const handleScrollCapture = (e: Event) => {
      // Only a pending stability timer or the selection menu sheet responds;
      // the AI result sheet owns its own lifecycle.
      if (!mobileMenuSheetOpenRef.current && !stableTimer) return;
      if (!isDocumentContentScrollTarget(e.target)) return;
      if (scrollDismissGate.track(e.target, (e.target as Element).scrollTop, (e.target as Element).scrollLeft)) {
        dismissSelectionUiFromScroll();
      }
    };

    const surfaceStableSelection = () => {
      if (mobileSheetOpenRef.current) return; // sheet owns dismissal once open
      const selection = readDocumentSelection();
      if (!selection) {
        hideSelectionUi();
        return;
      }
      // Still touching (long-press hold or an active handle drag): re-check
      // shortly instead of dropping the scrim over the user's finger.
      if (touchActive) {
        if (!deferStartedAt) deferStartedAt = Date.now();
        if (Date.now() - deferStartedAt > MAX_DEFER_MS) {
          // Touch state is stuck (system-consumed gesture): stop waiting.
          hideSelectionUi();
          return;
        }
        clearStableTimer();
        stableTimer = setTimeout(surfaceStableSelection, 150);
        return;
      }
      deferStartedAt = 0;
      const text = selection.toString().trim();
      // Text-keyed suppression with no expiry: reflow DOM churn around the
      // still-live native selection fires selectionchange on every scroll,
      // and any of those re-arming the sheet is exactly the reported bug. The
      // guard clears on a fresh gesture (handleTouchStart) or when the native
      // selection collapses (hideSelectionUi), so deliberately re-selecting
      // the same passage still opens the sheet.
      if (isSuppressedSelection(dismissedSelectionKeyRef.current, text)) {
        return;
      }
      activeSelectionKeyRef.current = text;

      try {
        const rect = selection.getRangeAt(0).getBoundingClientRect();
        setMobileSelection({
          text,
          passage: passageAroundSelection(selection, text),
          // Positioned centered above the selection (kept for callers that
          // still anchor UI to it).
          position: { x: rect.left + rect.width / 2, y: rect.top - 60 },
          showButton: true,
        });

        if (docType !== "pdf") {
          // For non-PDF content, mobile selection directly drives extract text.
          setSelectedText(text);
          setLastSelection(text);
        }
        // No auto-hide: the actions sheet is modal and dismissed explicitly.
      } catch {
        // Range might be invalid, ignore
      }
    };

    const handleSelectionChange = () => {
      if (!readDocumentSelection()) {
        hideSelectionUi();
        return;
      }
      clearStableTimer();
      stableTimer = setTimeout(surfaceStableSelection, SELECTION_STABLE_MS);
    };

    const handleTouchStart = (e: Event) => {
      touchActive = true;
      // A fresh gesture in the content can re-select suppressed text
      // deliberately — clear the dismissal guard so the sheet may open again.
      // Touches on the sheet/scrim (outside the content) keep the guard.
      if (
        e.target instanceof Element &&
        containerRef.current?.contains(e.target) &&
        !e.target.closest("[data-assistant-panel='true']")
      ) {
        const inContent = e.target.closest("[data-document-content='true'], .prose, .textLayer");
        if (inContent) {
          dismissedSelectionKeyRef.current = null;
          dismissedSelectionAtRef.current = 0;
        }
      }
    };

    const handleTouchEnd = () => {
      // Finger lifted: only clears the touch-active flag. NEVER re-arms the
      // timer from here — touchend fires on EVERY scroll flick, and with the
      // native selection surviving dismissal (Android wedge workaround) that
      // re-opened the actions sheet over unrelated views (e.g. the queue).
      // Handle-drag releases are covered by the stability timer armed by the
      // last selectionchange, deferred above until the touch ends.
      touchActive = false;
      deferStartedAt = 0;
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    document.addEventListener("touchstart", handleTouchStart, { capture: true, passive: true });
    document.addEventListener("touchend", handleTouchEnd, { capture: true, passive: true });
    document.addEventListener("touchcancel", handleTouchEnd, { capture: true, passive: true });
    document.addEventListener("scroll", handleScrollCapture, { capture: true, passive: true });

    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
      document.removeEventListener("touchstart", handleTouchStart, { capture: true } as EventListenerOptions);
      document.removeEventListener("touchend", handleTouchEnd, { capture: true } as EventListenerOptions);
      document.removeEventListener("touchcancel", handleTouchEnd, { capture: true } as EventListenerOptions);
      document.removeEventListener("scroll", handleScrollCapture, { capture: true } as EventListenerOptions);
      clearStableTimer();
    };
  }, [docType, isMobileTouch, setSelectedText, selectionV2]);

  // Dismiss the floating extract button when clicking away or pressing Escape.
  //
  // Previously this only cleared the selection when clicking "empty areas"
  // outside the document content AND only when the browser had no live
  // selection — so clicking anywhere inside the reader body (the most natural
  // "I'm done, go away" gesture) left the button stuck open, and there was no
  // Escape handler at all. Now: any click that isn't on the button itself, a
  // dialog, or a context menu dismisses the selection; Escape dismisses it too.
  useEffect(() => {
    if (!isDocumentView || !isTabActive) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (!shouldDismissFloatingExtractForMouseEvent(e)) {
        return;
      }
      if (activeExtractSelectionRef.current) {
        clearTextSelectionRef.current();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeExtractSelectionRef.current) {
        clearTextSelectionRef.current();
      }
    };

    // Listen in capture phase so controls that stopPropagation() still dismiss
    // the floating Create Extract button, and attach to active reader iframes
    // (EPUB/HTML) whose mousedown/keydown events do not bubble out.
    const docs = new Set<Document>([document]);
    try {
      if (epubIframeWindow?.document) docs.add(epubIframeWindow.document);
    } catch { /* cross-origin guard */ }
    try {
      if (iframeRef.current?.contentDocument) docs.add(iframeRef.current.contentDocument);
    } catch { /* cross-origin guard */ }
    const readerFrames = containerRef.current?.querySelectorAll<HTMLIFrameElement>(
      "[data-document-content='true'] iframe",
    );
    readerFrames?.forEach((frame) => {
      try {
        if (frame.contentDocument) docs.add(frame.contentDocument);
      } catch { /* cross-origin guard */ }
    });

    docs.forEach((doc) => {
      doc.addEventListener("mousedown", handleClickOutside, true);
      doc.addEventListener("keydown", handleEscape);
    });
    return () => {
      docs.forEach((doc) => {
        try {
          doc.removeEventListener("mousedown", handleClickOutside, true);
          doc.removeEventListener("keydown", handleEscape);
        } catch { /* destroyed iframe */ }
      });
    };
  }, [activeExtractSelection, epubIframeWindow, isDocumentView, isTabActive]);

  useEffect(() => {
    onSelectionChange?.(selectedText);
  }, [selectedText, onSelectionChange]);

  const closeViewerSearch = useCallback(() => {
    setShowSearch(false);
    setSearchQuery("");
    setViewerSearchNavRequest(null);
    setViewerSearchState({
      ...DEFAULT_VIEWER_SEARCH_STATE,
      supported: viewerSearchSupported,
      available: viewerSearchSupported,
    });
  }, [viewerSearchSupported]);

  const scrollHtmlIframe = useCallback((direction: "up" | "down") => {
    try {
      const win = iframeRef.current?.contentWindow;
      const doc = iframeRef.current?.contentDocument;
      if (win && doc) {
        const el = doc.scrollingElement || doc.documentElement || doc.body;
        if (el) {
          const step = 120;
          el.scrollBy({ top: direction === "down" ? step : -step, behavior: "smooth" });
        }
      }
    } catch (e) {
      console.warn("Failed to scroll iframe:", e);
    }
  }, []);

  const scrollDocumentContainer = useCallback((direction: "up" | "down") => {
    const container = getDocumentScrollContainer();
    if (container) {
      const step = 120;
      container.scrollBy({ top: direction === "down" ? step : -step, behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-reading-controls-dock]")) return;
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "q") {
        e.preventDefault();
        setIsDockedQAOpen((prev) => !prev);
        return;
      }
      // Don't trigger if typing in input or docked split-sheet
      if (isEditableEventTarget(e.target) || isEditableEventTarget(document.activeElement)) {
        return;
      }
      const isFocusedInViewer = 
        e.target === document.body || 
        (e.target instanceof Node && containerRef.current?.contains(e.target));
      if (!isFocusedInViewer) return;

      // Volume rocker scrolling/paging
      if (isDocumentView && handleVolumeRockerNavigation(
        e,
        settings.interface.volumeRockerScroll || "none",
        {
          pageUp: () => {
            if (isMobileTouch) {
              try {
                window.dispatchEvent(new CustomEvent("plethora-queue-hide-controls"));
              } catch { /* ignore */ }
            }
            handlePrevPage();
          },
          pageDown: () => {
            if (isMobileTouch) {
              try {
                window.dispatchEvent(new CustomEvent("plethora-queue-hide-controls"));
              } catch { /* ignore */ }
            }
            handleNextPage();
          },
          scrollUp: () => {
            if (isMobileTouch) {
              try {
                window.dispatchEvent(new CustomEvent("plethora-queue-hide-controls"));
              } catch { /* ignore */ }
            }
            if (docType === "html") scrollHtmlIframe("up");
            else scrollDocumentContainer("up");
          },
          scrollDown: () => {
            if (isMobileTouch) {
              try {
                window.dispatchEvent(new CustomEvent("plethora-queue-hide-controls"));
              } catch { /* ignore */ }
            }
            if (docType === "html") scrollHtmlIframe("down");
            else scrollDocumentContainer("down");
          },
        },
        {
          mediaPlaybackActive:
            (e.key === "VolumeUp" || e.key === "VolumeDown") &&
            hasActiveMediaPlayback(),
        },
      )) return;

      const mod = e.ctrlKey || e.metaKey;
      const lowerKey = e.key.toLowerCase();

      // F11 (or customized view.fullscreen) for fullscreen toggle
      const fullscreenCombo = getShortcutCombo("view.fullscreen");
      if (fullscreenCombo && eventMatchesCombo(e, fullscreenCombo)) {
        e.preventDefault();
        toggleFullscreen();
        return;
      }

      // Ctrl/Cmd + F for search — respect customizable shortcut binding
      if ((e.ctrlKey || e.metaKey) && e.key === "f") {
        const docSearchCombo = useShortcutStore.getState().shortcuts.find(
          (s) => s.id === "doc.search"
        )?.currentCombo || useShortcutStore.getState().shortcuts.find(
          (s) => s.id === "doc.search"
        )?.defaultCombo;
        if (!docSearchCombo || !eventMatchesCombo(e, docSearchCombo)) {
          return; // not the current binding — let browser handle it
        }
        e.preventDefault();
        if (viewerSearchSupported) {
          setShowSearch(true);
          requestAnimationFrame(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          });
        }
        return;
      }

      // Alt + P — open the priority popup for the open document.
      // Registered through the primary shortcut store so it is discoverable and
      // rebindable, and honored consistently in the reader and the Documents view.
      {
        const priorityCombo = getShortcutCombo("doc.priority");
        if (priorityCombo && eventMatchesCombo(e, priorityCombo)) {
          e.preventDefault();
          if (onPriorityShortcut) {
            onPriorityShortcut();
          } else if (currentDocument) {
            void priorityPopup.open([currentDocument.id], [currentDocument]);
          }
          return;
        }
      }

      // Ctrl/Cmd + E (or customized edit.new-extract / edit.extract-text) for create extract from current selection
      const newExtractCombo = getShortcutCombo("edit.new-extract");
      const extractTextCombo = getShortcutCombo("edit.extract-text");
      if (
        (newExtractCombo && eventMatchesCombo(e, newExtractCombo)) ||
        (extractTextCombo && eventMatchesCombo(e, extractTextCombo))
      ) {
        e.preventDefault();
        setInitialHighlightColor(undefined);
        openExtractDialog();
        return;
      }

      // Ctrl/Cmd + H for highlight selection (mapped to extract dialog with highlight color)
      if (mod && lowerKey === "h") {
        e.preventDefault();
        setInitialHighlightColor("#fef08a");
        openExtractDialog();
        return;
      }

      // Rating shortcuts (1-4) — only when actively reviewing documents in queue
      if (!shouldHideRatingOrbs && openedFrom === "queue" && viewMode === "document" && docType !== "pdf" && docType !== "youtube" && docType !== "audio" && queueNav.totalDocuments > 0) {
        if (e.key >= "1" && e.key <= "4") {
          e.preventDefault();
          handleRatingRef.current?.(parseInt(e.key) as ReviewRating);
          return;
        }
      }

      // J / K smooth scrolling (only when no modifier keys are held)
      if (isDocumentView && !mod && !e.altKey && (lowerKey === "j" || lowerKey === "k")) {
        e.preventDefault();
        const direction = lowerKey === "j" ? "down" : "up";
        if (docType === "html") {
          scrollHtmlIframe(direction);
        } else if (docType === "markdown") {
          scrollDocumentContainer(direction);
        }
      }

      // Arrow keys for navigation when in document mode
      if (isDocumentView) {
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          handlePrevPage();
        } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          handleNextPage();
        }
      }

      // Escape to close dialogs, clear selection, or exit fullscreen
      if (e.key === "Escape") {
        if (showSearch) closeViewerSearch();
        if (dictionaryResult) {
          setDictionaryResult(null);
        }
        if (isExtractDialogOpen) {
          setIsExtractDialogOpen(false);
          clearTextSelection();
        } else if (activeExtractSelection) {
          // If no dialog is open but text is selected, clear the selection
          clearTextSelection();
        }
        if (isFullscreen) {
          toggleFullscreen();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyboard handler captures many stable callbacks; exhaustive deps would cause excessive re-registration
  }, [activeExtractSelection, closeViewerSearch, isDocumentView, isExtractDialogOpen, isFullscreen, showSearch, viewerSearchSupported, viewMode, docType, hasDocumentHistory, queueNav.totalDocuments, scrollHtmlIframe, scrollDocumentContainer, settings.interface.volumeRockerScroll, onPriorityShortcut, shouldHideRatingOrbs, openedFrom]);

  const handlePrevPage = () => {
    if (currentDocument && currentDocument.totalPages) {
      const newPage = Math.max(1, pageNumber - 1);
      if (
        docType === "pdf" &&
        restorationInProgressRef.current &&
        restoreState &&
        restoreState.pageNumber !== newPage
      ) {
        cancelPdfRestoreAttempt("manual-prev-page");
      }
      if (docType === "pdf") {
        cancelPdfRestoreAttempt("manual-page-navigation");
        setPdfNavigationRequest((previous) => ({ id: (previous?.id ?? 0) + 1, pageNumber: newPage }));
      }
      setPageNumber(newPage);
      // Push to history for back/forward navigation
      if (docType === "pdf") {
        pushUrlState({ pageNumber: newPage, scale, zoomMode, scrollPercent: lastScrollStateRef.current?.scrollPercent });
      }
    }
  };

  const handleNextPage = () => {
    if (currentDocument && currentDocument.totalPages) {
      const newPage = Math.min(currentDocument.totalPages!, pageNumber + 1);
      if (
        docType === "pdf" &&
        restorationInProgressRef.current &&
        restoreState &&
        restoreState.pageNumber !== newPage
      ) {
        cancelPdfRestoreAttempt("manual-next-page");
      }
      if (docType === "pdf") {
        cancelPdfRestoreAttempt("manual-page-navigation");
        setPdfNavigationRequest((previous) => ({ id: (previous?.id ?? 0) + 1, pageNumber: newPage }));
      }
      setPageNumber(newPage);
      // Push to history for back/forward navigation
      if (docType === "pdf") {
        pushUrlState({ pageNumber: newPage, scale, zoomMode, scrollPercent: lastScrollStateRef.current?.scrollPercent });
      }
    }
  };

  const handlePageChange = (newPageNumber: number) => {
    if (
      docType === "pdf" &&
      restorationInProgressRef.current &&
      restoreState &&
      restoreState.pageNumber !== newPageNumber
    ) {
      cancelPdfRestoreAttempt("programmatic-page-change");
    }
    setPageNumber(newPageNumber);
    // Push to history for significant page jumps (e.g., TOC navigation)
    if (docType === "pdf" && Math.abs(newPageNumber - pageNumber) > 1) {
      pushUrlState({ pageNumber: newPageNumber, scale, zoomMode, scrollPercent: undefined });
    }
  };

  const handleZoomIn = () => {
    setZoomMode("custom");
    setScale((prev) => Math.min(3.0, prev + 0.25));
  };

  const handleZoomOut = () => {
    setZoomMode("custom");
    setScale((prev) => Math.max(0.5, prev - 0.25));
  };

  const handleResetZoom = () => {
    setZoomMode("custom");
    setScale(1.0);
  };

  const handleWidenMarkdown = useCallback(() => {
    setMarkdownWidthCh((prev) => Math.min(MARKDOWN_MAX_WIDTH_CH, prev + 2));
  }, []);

  const handleNarrowMarkdown = useCallback(() => {
    setMarkdownWidthCh((prev) => Math.max(MARKDOWN_MIN_WIDTH_CH, prev - 2));
  }, []);

  const handleResetMarkdownWidth = useCallback(() => {
    setMarkdownWidthCh(MARKDOWN_DEFAULT_WIDTH_CH);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(MARKDOWN_WIDTH_STORAGE_KEY, String(markdownWidthCh));
  }, [markdownWidthCh]);

  const handlePdfInfo = useCallback((info: { fingerprint?: string | null }) => {
    const fingerprint = info.fingerprint ?? null;
    pdfFingerprintRef.current = fingerprint;
    if (!fingerprint || !currentDocument?.id) return;
    const fpKey = getPreferredViewStateKey({
      documentId: currentDocument.id,
      contentHash: currentDocument.contentHash ?? null,
      pdfFingerprint: fingerprint,
    });
    const fpViewState = fpKey ? getViewState(fpKey) : null;
    const currentUpdatedAt = lastViewStateRef.current?.updatedAt ?? 0;
    if (fpViewState && fpViewState.updatedAt > currentUpdatedAt) {
      lastViewStateRef.current = fpViewState;
      if (fpViewState.zoomMode) setZoomMode(fpViewState.zoomMode);
      if (typeof fpViewState.scale === "number" && Number.isFinite(fpViewState.scale) && fpViewState.scale > 0) {
        setScale(fpViewState.scale);
      }
    }
  }, [currentDocument?.id, currentDocument?.contentHash]);

  const handleDocumentLoad = useCallback((numPages: number, outline: any[] = []) => {

    // Store total pages for TTS auto-advance
    setTotalPages(numPages);

    // This ensures the "Continue Reading" tab can calculate progress correctly
    if (currentDocument && numPages > 0 && !currentDocument.totalPages) {
      documentsApi.updateDocument(currentDocument.id, {
        ...currentDocument,
        totalPages: numPages,
      }).catch(err => {
        console.warn("Failed to update document total pages:", err);
      });
    }
  }, [currentDocument]);

  const handleYouTubeLoad = useCallback((metadata: { duration: number; title: string }) => {
    setVideoContext((previous) => previous ? { ...previous, duration: metadata.duration, title: metadata.title || previous.title } : previous);
  }, []);

  const handlePdfContextTextChange = useCallback(
    (text: string, speechPages?: PdfSpeechPage[], window?: PdfTextWindow) => {
      const preferOcr = settings.documents.ocr.autoOCR || settings.documents.ocr.autoExtractOnLoad;
      const contextForReader = preferOcr && ocrContextText ? ocrContextText : text;
      setReaderContextText(contextForReader);
      if (speechPages && speechPages.length > 0) {
        // Canonical path: per-page sections with pdf-word anchors.
        pdfSpeechPagesRef.current = new Map(speechPages.map((page) => [page.pageNumber, page]));
        setSpeechSections(speechPages.map((page) => buildPdfSpeechPageInput(page)));
      } else if (!preferOcr || !ocrContextText) {
        pdfSpeechPagesRef.current.clear();
        // Legacy marker path: one marker section; the speech index derives
        // page anchors from the `<page number/>` markers itself.
        setSpeechSections([{ key: "pdf-window", text }]);
      }
      if (!onPdfContextTextChange) return;
      onPdfContextTextChange(contextForReader, window);
    },
    [onPdfContextTextChange, ocrContextText, settings.documents.ocr.autoOCR, settings.documents.ocr.autoExtractOnLoad]
  );

  const epubSpeechSectionsRef = useRef<EpubSpeechSection[]>([]);
  const pdfSpeechPagesRef = useRef<Map<number, PdfSpeechPage>>(new Map());

  const handleEpubSpeechSectionsChange = useCallback((sections: EpubSpeechSection[]) => {
    epubSpeechSectionsRef.current = sections;
    setSpeechSections(sections.map((section) => section.input));
    setEpubSectionContainers(new Map(sections.map(({ input, body }) => [input.key, body])));
  }, []);

  /**
   * Resolve the live visible-viewport start anchor (D6), per reader surface.
   * Called only when TTS starts/retargets — never per frame. Returns a
   * SourceAnchor the speech index can locate, or null to fall to the next
   * priority level.
   */
  const resolveReaderViewportAnchor = useCallback((): SourceAnchor | null => {
    try {
      if (docType === "pdf" && pdfViewMode !== "ocr-html") {
        // Fixed-layout PDF: first visible word across rendered text-layer
        // roots in page order (roots are indexed by pageIndex = page-1).
        const roots = pdfTextLayerRoots;
        const scrollRect = pdfScrollContainer?.getBoundingClientRect();
        const viewport = scrollRect
          ? { top: scrollRect.top, bottom: scrollRect.bottom, left: scrollRect.left, right: scrollRect.right }
          : undefined;
        for (let i = 0; i < roots.length; i++) {
          const root = roots[i];
          if (!root) continue;
          const word = findFirstVisibleWord(root, { viewport });
          if (!word) continue;
          const flat = flatOffsetOfWord(root, word);
          const pageNumber = i + 1;
          // Prefer the canonical word table: match by text-order index within
          // the page, verified by folded word text.
          const page = pdfSpeechPagesRef.current.get(pageNumber);
          if (page && page.words.length > 0 && page.text) {
            const before = (root.textContent ?? "").slice(0, flat).split(/\s+/).filter(Boolean).length;
            const candidate = page.words[Math.min(before, page.words.length - 1)];
            const visibleWordText = word.node.textContent?.slice(word.start, word.end) ?? "";
            const candidateText = page.text
              .slice(candidate.offset, candidate.offset + visibleWordText.length + 2)
              .split(/\s+/)[0];
            if (foldForMatch(candidateText) === foldForMatch(visibleWordText)) {
              return { kind: "pdf-word", wordId: candidate.wordId };
            }
          }
          return { kind: "page", pageNumber, pageOffset: flat };
        }
        return null;
      }

      if (docType === "epub") {
        // Topmost mounted section with a visible word; multi-iframe continuous
        // manager safe (document order = spine order; first hit wins).
        const container: ParentNode | null =
          containerRef.current?.querySelector("[data-epub-viewer]") ?? null;
        const iframes = container ? Array.from(container.querySelectorAll("iframe")) : [];
        for (const iframe of iframes) {
          const body = iframe.contentDocument?.body ?? null;
          if (!body) continue;
          const frameRect = iframe.getBoundingClientRect();
          const word = findFirstVisibleWord(body, {
            translateRect: (rect) =>
              new DOMRect(rect.left + frameRect.left, rect.top + frameRect.top, rect.width, rect.height),
            viewport: { top: 0, bottom: window.innerHeight },
          });
          if (!word) continue;
          const flat = flatOffsetOfWord(body, word);
          const anchor = epubSpeechSectionsRef.current.find((section) => section.body === body)?.anchorAtFlat(flat);
          if (anchor) return anchor;
        }
        return null;
      }

      if (docType === "markdown" || (readingOcr && ocrTextRoot)) {
        const root = domSpeechRoot;
        if (!root) return null;
        const viewport = getDocumentScrollContainer() ?? containerRef.current;
        const rect = (viewport ?? root).getBoundingClientRect();
        const word = findFirstVisibleWord(root, {
          viewport: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
        });
        if (!word) return null;
        return { kind: "text", surface: domSpeechSurface, startOffset: flatOffsetOfWord(root, word) };
      }

      // html article + OCR-HTML: the iframe body.
      const body = iframeRef.current?.contentDocument?.body ?? null;
      const frame = iframeRef.current;
      if (!body || !frame) return null;
      const frameRect = frame.getBoundingClientRect();
      const word = findFirstVisibleWord(body, {
        translateRect: (rect) =>
          new DOMRect(rect.left + frameRect.left, rect.top + frameRect.top, rect.width, rect.height),
        viewport: { top: 0, bottom: window.innerHeight },
      });
      if (!word) return null;
      const surface = docType === "pdf" ? "pdf-ocr-html" : "html";
      return { kind: "text", surface, startOffset: flatOffsetOfWord(body, word) };
    } catch {
      return null;
    }
  }, [docType, pdfViewMode, pdfTextLayerRoots, pdfScrollContainer, domSpeechRoot, domSpeechSurface, readingOcr, ocrTextRoot, getDocumentScrollContainer]);

  /**
   * TOC navigation settled: resolve the now-visible anchor and synchronize
   * TTS. Playing → retarget (cancel old audio, auto-resume at the new
   * location); paused → rebase the resume anchor without playing; stopped →
   * queue as the next Play's level-1 anchor (never autoplay from stopped).
   */
  const handleNavigationSettled = useCallback(() => {
    const handle = ttsHandleRef.current;
    if (!handle) return;
    const anchor = resolveReaderViewportAnchor();
    if (!anchor) return;
    const state = handle.playbackState();
    if (state === "playing") {
      // Convert the source anchor into the start-anchor chain's strongest form.
      handle.startFrom(sourceAnchorToTTSStartAnchor(anchor));
    } else {
      // Paused or stopped: queue only — no autoplay.
      handle.queueAnchor(sourceAnchorToTTSStartAnchor(anchor));
    }
  }, [resolveReaderViewportAnchor]);

  /** The reader's authoritative current-position anchor (priority level 3). */
  const resolveReaderPositionAnchor = useCallback((): SourceAnchor | null => {
    if (docType === "pdf" && pdfViewMode !== "ocr-html" && pageNumber > 0) {
      return { kind: "page", pageNumber, pageOffset: 0 };
    }
    return null;
  }, [docType, pdfViewMode, pageNumber]);

  // Handle TTS completion - advance to next chapter/page if available
  const handleTTSComplete = useCallback(() => {
    if (docType === "epub") {
      setEpubAdvanceSignal((prev) => prev + 1);
      return;
    }

    if (docType === "pdf") {
      const nextPage = pageNumber + 1;
      if (nextPage <= totalPages) {
        setPageNumber(nextPage);
      } else {
      }
    }
  }, [docType, pageNumber, totalPages]);

  // Handle TTS chunk change. The old percent-scroll heuristic is gone —
  // viewport following is owned by the spoken-word follow controller inside
  // ReaderTTSControls (comfort offset + user-scroll pause + Re-center). This
  // callback remains for hosts that want chunk/position notifications.
  const handleTTSChunkChange = useCallback((_chunkIndex: number, _scrollPercent: number) => {
    // Intentionally no scrolling here.
  }, []);

  useEffect(() => {
    setSpeechSections(null);
    epubSpeechSectionsRef.current = [];
    setEpubSectionContainers(new Map());
  }, [docType, documentId, readingOcr]);

  useEffect(() => {
    if (!domSpeechSurface) return;
    const sections = extractSpeechSectionsFromDOM(domSpeechRoot, { key: domSpeechSurface })
      .map((section) => buildDOMSectionInput(section, domSpeechSurface));
    setSpeechSections(sections);
    setReaderContextText(sections.map((section) => section.text).join(" "));
  }, [domSpeechSurface, domSpeechRoot, currentDocument?.content, htmlFrameLoadSequence, ocrResult, documentId]);

  useEffect(() => {
    if (docType !== "pdf") return;
    const preferOcr = settings.documents.ocr.autoOCR || settings.documents.ocr.autoExtractOnLoad;
    onPdfOcrContextTextChange?.(ocrContextText);
    if (preferOcr && ocrContextText) {
      setReaderContextText(ocrContextText);
      onPdfContextTextChange?.(ocrContextText);
    }
  }, [
    docType,
    ocrContextText,
    onPdfContextTextChange,
    onPdfOcrContextTextChange,
    settings.documents.ocr.autoOCR,
    settings.documents.ocr.autoExtractOnLoad,
  ]);

  const handleExtractCreated = (extract: Extract) => {
    const sourceContext = buildExtractSourceContext();
    if (extractPostCreateBehavior === "show-extracts") {
      setViewMode("extracts");
    }
    onExtractCreated?.(extract, sourceContext);
  };

  const openExtractDialog = () => {
    if (docType === "pdf" && pdfViewMode !== "ocr-html") {
      const blockReason = getPdfExtractBlockReason({
        selectedText,
        selectionContext: isPdfSelectionContext(selectionContext) ? selectionContext : null,
        capability: pdfTextSelectionCapability,
      });
      if (blockReason === "no_text_layer") {
        toast.info(t("viewer.noSelectableText"), t("viewer.pdfPageImageOnly"));
        return;
      }
      if (blockReason === "missing_selection") {
        toast.info(t("viewer.selectPdfTextFirst"), t("viewer.dragAcrossPdfText"));
        return;
      }
      setIsExtractDialogOpen(true);
      return;
    }

    // For iframe-based viewers, read selection directly from the iframe
    let iframeSelection = "";
    const frame = iframeRef.current;
    if (frame?.contentWindow) {
      iframeSelection = frame.contentWindow.getSelection()?.toString().trim() || "";
    }

    const parentSelection = window.getSelection()?.toString().trim();
    const selectionText = iframeSelection || selectedText.trim() || parentSelection || lastSelection;
    if (selectionText) {
      setSelectedText(selectionText);
      setLastSelection(selectionText);
    }
    setIsExtractDialogOpen(true);
  };

  const handlePdfHighlightSelection = useCallback((color: string, text: string, context: PdfSelectionContext) => {
    const extractColor = toExtractDialogColor(color);
    const payload = buildPdfSelectionExtractPayload({
      documentId,
      selectedText: text,
      selectionContext: context,
      color: extractColor,
    });
    if (!payload) {
      toast.info(t("viewer.selectPdfTextFirst"), t("viewer.dragAcrossPdfText"));
      return;
    }
    createInstantExtract(payload);
    dismissSelectionAfterExtract();
  }, [documentId, createInstantExtract, dismissSelectionAfterExtract, toast, t]);

  const handleExtractFromSnapshot = useCallback(
    async (
      snapshot:
        | CapturedSelection
        | {
            text: string;
            selectionContext?: unknown;
            documentId?: string | null;
            pageNumber?: number;
            color?: string;
            note?: string;
          },
    ): Promise<Extract | null> => {
      const docId = ("documentId" in snapshot && snapshot.documentId) || documentId;
      const text = snapshot.text?.trim();
      if (!text || !docId) return null;

      const effectiveContext = snapshot.selectionContext ?? selectionContext;
      const computedPage =
        "pageNumber" in snapshot && snapshot.pageNumber !== undefined
          ? snapshot.pageNumber
          : computeExtractPageNumber({
              selectionContext: effectiveContext,
              viewerPageNumber: pageNumber,
              scrollPercent: lastScrollStateRef.current?.scrollPercent,
              totalPages,
              isEpubDoc: docType === "epub",
            });

      setMobileSelection((prev) => ({ ...prev, showButton: false }));

      const extract = await createInstantExtract({
        documentId: docId,
        text,
        color: "color" in snapshot ? snapshot.color : undefined,
        note: "note" in snapshot ? snapshot.note : undefined,
        pageNumber: computedPage,
        selectionContext: effectiveContext ?? undefined,
      });

      dismissSelectionAfterExtract();
      return extract;
    },
    [documentId, selectionContext, pageNumber, totalPages, docType, createInstantExtract, dismissSelectionAfterExtract],
  );

  // Mobile: create an extract (instant, no dialog) from the selection, or from
  // an AI result produced for it — both land on the same document/page/context.
  const handleMobileExtract = useCallback(
    async (overrideText?: string): Promise<Extract | null> => {
      if (selectionV2) {
        const controller = selectionControllerRef.current;
        const snapshot = controller.captureForAction(overrideText ? { text: overrideText } : undefined);
        if (snapshot) {
          return handleExtractFromSnapshot(snapshot);
        }
      }
      const text = (overrideText || mobileSelection.text || activeExtractSelection).trim();
      if (!text) return null;

      return handleExtractFromSnapshot({ text });
    },
    [selectionV2, handleExtractFromSnapshot, mobileSelection.text, activeExtractSelection],
  );

  /**
   * Map a selection snapshot's context to a TTS start anchor using each
   * reader's strongest anchor: EPUB CFI range start (never a string search),
   * PDF canonical startWordId → startTokenId → page, and exact text offsets.
   */
  const mapSelectionToTTSAnchor = useCallback(
    (ctx: unknown): TTSStartAnchor | null =>
      selectionContextToTTSAnchor(ctx, {
        surface: docType === "pdf" && pdfViewMode === "ocr-html" ? "pdf-ocr-html" : undefined,
      }),
    [docType, pdfViewMode],
  );

  /** Resolve an EPUB CFI to a speech-index source anchor via the vim runtime. */
  const resolveEpubCfiToAnchor = useCallback(
    (cfi: string): SourceAnchor | null => {
      const runtime = epubVimRuntime;
      if (!runtime) return null;
      try {
        const range = runtime.rangeFromCfi(cfi);
        if (!range) return null;
        const body = range.startContainer.ownerDocument?.body;
        if (!body) return null;
        const doc = range.startContainer.ownerDocument;
        const probe = doc.createRange();
        probe.selectNodeContents(body);
        probe.setEnd(range.startContainer, range.startOffset);
        const flat = probe.toString().length;
        return epubSpeechSectionsRef.current.find((section) => section.body === body)?.anchorAtFlat(flat) ?? null;
      } catch {
        return null;
      }
    },
    [epubVimRuntime],
  );

  // V2: bar chip invocation — the run consumes the immutable snapshot taken
  // at invocation (text/passage/context), never live selection state.
  const handleSelectionBarAction = (action: SelectionBarAction) => {
    const controller = selectionControllerRef.current;
    if (action === "copy") {
      void copySelectionTextToClipboard(controller.readySelection?.text ?? "");
      controller.dismiss({ suppressCurrentText: true });
      return;
    }
    if (action === "extract") {
      const snapshot = controller.captureForAction();
      if (snapshot) {
        void handleExtractFromSnapshot(snapshot);
      }
      controller.dismiss({ suppressCurrentText: true });
      return;
    }
    if (action === "readFromHere") {
      const snapshot = controller.captureForAction();
      const anchor = snapshot ? mapSelectionToTTSAnchor(snapshot.selectionContext) : null;
      controller.dismiss({ suppressCurrentText: true });
      if (anchor) {
        ttsHandleRef.current?.startFrom(anchor);
      } else {
        // Unmappable selection: surface an error, keep playback unchanged.
        toast.error(`${t("selectionBar.readFromHere")}: ${t("common.failed")}`);
      }
      return;
    }
    // Mobile AskSheet (mobile-ask-sheet-library-qa, task 4.3): when the flag is
    // on, the bar's Ask chip opens the bottom-sheet composer instead of the
    // legacy AI action sheet. Desktop and flag-off keep the old path.
    if (action === "ask" && askSheetMobile && isMobileTouch) {
      const snapshot = controller.captureForAction();
      controller.dismiss({ suppressCurrentText: true });
      if (snapshot) {
        setAskSheetRequest({
          passage: snapshot.text,
          documentId: currentDocument?.id ?? documentId,
          documentTitle: currentDocument?.title,
        });
        setAskSheetOpen(true);
      }
      return;
    }
    const snapshot = controller.captureForAction();
    if (!snapshot) return;
    setAiSheetRequest({ action, text: snapshot.text, passage: snapshot.passage });
  };

  const handleAskAboutPage = useCallback(() => {
    const pageContext = getVisibleSectionText();
    setAskSheetRequest({
      pageContext: pageContext || undefined,
      documentId: currentDocument?.id ?? documentId,
      documentTitle: currentDocument?.title,
    });
    setAskSheetOpen(true);
  }, [currentDocument, documentId]);

  // ⋯ opens the full shared action menu (the same list as right-click:
  // extract, note, highlight, copy, dictionary, flashcard, AI) as the
  // bottom sheet the user already knows — deliberately, never mid-gesture.
  const handleSelectionBarOverflow = () => {
    const ready = selectionControllerRef.current.readySelection;
    if (!ready) return;
    setContextMenuState({
      visible: true,
      x: 0,
      y: 0,
      selectedText: ready.text,
      selectionContext: (ready.selectionContext as SelectionContext) ?? null,
    });
  };

  const handleSearch = useCallback((direction: ViewerSearchDirection = "next") => {
    if (!viewerSearchSupported) {
      setViewerSearchState({
        supported: false,
        available: false,
        totalMatches: 0,
        activeMatchIndex: 0,
        unavailableReason: "Search is not available for this document type.",
      });
      return;
    }

    if (!normalizedViewerSearchQuery) {
      setViewerSearchState((prev) => ({
        ...prev,
        supported: true,
        available: true,
        totalMatches: 0,
        activeMatchIndex: 0,
        unavailableReason: undefined,
      }));
      return;
    }

    setViewerSearchState((prev) => {
      if (prev.totalMatches <= 0) {
        setViewerSearchNavRequest({
          direction,
          nonce: ++viewerSearchNavCounterRef.current,
          targetIndex: 0,
        });
        return {
          ...prev,
          supported: true,
          available: prev.available,
          activeMatchIndex: 0,
        };
      }

      const delta = direction === "next" ? 1 : -1;
      const nextIndex = ((prev.activeMatchIndex + delta) % prev.totalMatches + prev.totalMatches) % prev.totalMatches;
      setViewerSearchNavRequest({
        direction,
        nonce: ++viewerSearchNavCounterRef.current,
        targetIndex: nextIndex,
      });
      return {
        ...prev,
        activeMatchIndex: nextIndex,
      };
    });
  }, [normalizedViewerSearchQuery, viewerSearchSupported]);

  const toggleFullscreen = async () => {
    try {
      // PWA/Browser environment - use standard Fullscreen API
      if (!isTauri()) {
        const docWithWebkit = document as Document & {
          webkitExitFullscreen?: () => Promise<void> | void;
          msExitFullscreen?: () => Promise<void> | void;
        };
        const elWithWebkit = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
          msRequestFullscreen?: () => Promise<void> | void;
        };
        const hasNativeFullscreen =
          typeof document.documentElement.requestFullscreen === "function" ||
          typeof elWithWebkit.webkitRequestFullscreen === "function" ||
          typeof elWithWebkit.msRequestFullscreen === "function";

        // Some PWA contexts (notably iOS) don't support the Fullscreen API.
        // Fall back to an in-app reader focus mode that still hides chrome.
        if (!hasNativeFullscreen) {
          setIsFullscreen((prev) => !prev);
          return;
        }

        if (isFullscreen) {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if (docWithWebkit.webkitExitFullscreen) {
            await docWithWebkit.webkitExitFullscreen();
          } else if (docWithWebkit.msExitFullscreen) {
            await docWithWebkit.msExitFullscreen();
          }
        } else {
          const docEl = document.documentElement;
          if (docEl.requestFullscreen) {
            await docEl.requestFullscreen();
          } else if (elWithWebkit.webkitRequestFullscreen) {
            await elWithWebkit.webkitRequestFullscreen();
          } else if (elWithWebkit.msRequestFullscreen) {
            await elWithWebkit.msRequestFullscreen();
          }
        }
        return;
      }

      // Tauri desktop environment
      const appWindow = getCurrentWindow();
      if (isFullscreen) {
        await appWindow.setFullscreen(false);
        setIsFullscreen(false);
      } else {
        await appWindow.setFullscreen(true);
        setIsFullscreen(true);
      }
    } catch (error) {
      console.error("Failed to toggle fullscreen:", error);
      // Browser fallback when Fullscreen API fails at runtime.
      if (!isTauri()) {
        setIsFullscreen((prev) => !prev);
      }
    }
  };

  // ---- Contextual command-palette actions --------------------------------
  // Routes palette action ids to existing handlers. The map is rebuilt each
  // render so handlers always close over fresh state; the listener hook reads
  // it live via a ref (no stale captures, no resubscription).
  usePaletteActionListener(
    "document-viewer",
    {
      "doc.toggleTts": () => ttsHandleRef.current?.toggle?.(),
      "doc.translateSelection": () => {
        const captured = getPaletteSelection();
        if (captured?.documentId === documentId && captured.tabId === tabId) setTranslationSelection(captured);
      },
      "doc.search": () => {
        if (viewerSearchSupported) {
          setShowSearch(true);
          requestAnimationFrame(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          });
        }
      },
      // TOC lives inside the PDF/EPUB sub-viewers; ask the active one to toggle.
      "doc.toggleToc": () => window.dispatchEvent(new CustomEvent("viewer-toggle-toc")),
      "doc.nextPage": () => handleNextPage(),
      "doc.prevPage": () => handlePrevPage(),
      "doc.goToPage": () => {
        // Focus the page indicator input so the user can type a page number.
        const input = document.querySelector<HTMLInputElement>(
          'input[aria-label*="age"], input[placeholder*="age"]'
        );
        input?.focus();
        input?.select();
      },
      "doc.zoomIn": () => handleZoomIn(),
      "doc.zoomOut": () => handleZoomOut(),
      "doc.zoomReset": () => handleResetZoom(),
      "doc.createExtract": () => {
        setInitialHighlightColor(undefined);
        openExtractDialog();
      },
      "doc.highlightSelection": () => {
        setInitialHighlightColor("#fef08a");
        openExtractDialog();
      },
      "doc.toggleFullscreen": () => { void toggleFullscreen(); },
      "doc.toggleVimMode": () => {
        const vim = useVimModeStore.getState();
        vim.setMode(vim.mode === "inactive" ? "normal" : "inactive");
      },
      "doc.smartTag": () => {
        if (currentDocument?.id) {
          useSmartTaggingQueueStore.getState().enqueue(currentDocument.id, { forceRetag: true });
        }
      },
      "doc.suggestTags": () => {
        if (currentDocument?.id) {
          useSmartTaggingQueueStore.getState().enqueue(currentDocument.id, { forceRetag: true });
        }
      },
    },
    { isActive: tabContextIsActive },
  );

  const handleRatingRef = useRef<(rating: ReviewRating) => Promise<void>>(null);
  const handleRating = async (rating: ReviewRating) => {
    if (shouldHideRatingOrbs) return;
    try {
      const timeTaken = Math.round((Date.now() - startTimeRef.current) / 1000);

      await rateDocumentEngaging(documentId, rating, timeTaken);
      playDocumentRatedSound(rating);
      emitInteractionFeedback("queue.document-rated", { rating, documentId }, {
        interactionId: `queue:rate:${documentId}:${rating}:${Date.now()}`,
        origin: "user",
      });

      // Mark as rated in session
      markItemViewed(documentId, true);

      // Reset timer
      startTimeRef.current = Date.now();

      const documentQueueItems = queueItems.filter((item) => item.itemType === "document");
      const currentIndex = documentQueueItems.findIndex((item) => item.documentId === documentId);
      const nextItem = currentIndex >= 0 ? documentQueueItems[currentIndex + 1] : undefined;

      if (nextItem) {
        const nextDoc = useDocumentStore.getState().documents.find((doc) => doc.id === nextItem.documentId);
        const currentTab = tabs.find((tab) => tab.data?.documentId === documentId);

        if (currentTab && nextDoc) {
          updateTab(currentTab.id, {
            title: nextItem.documentTitle,
            icon:
              nextDoc.fileType === "pdf"
                ? "📕"
                : nextDoc.fileType === "epub"
                  ? "📖"
                  : nextDoc.fileType === "youtube"
                    ? "📺"
                    : nextDoc.fileType === "image"
                      ? "🖼️"
                      : "📄",
            data: { ...currentTab.data, documentId: nextItem.documentId },
          });
        }
      } else {
      }
    } catch (error) {
      console.error("Failed to rate document:", error);
    }
  };
  handleRatingRef.current = handleRating;

  const handleDismiss = async () => {
    try {
      await documentsApi.dismissDocument(documentId, true);
      emitInteractionFeedback("action.committed", {}, {
        interactionId: `queue:dismiss:${documentId}:${Date.now()}`,
        origin: "user",
      });
      markItemViewed(documentId, false);
      toast.success(t("queueScroll.documentDismissed"), t("queueScroll.documentDismissedDesc"));
    } catch (error) {
      console.error("Failed to dismiss document:", error);
      toast.error(t("queueScroll.dismissFailed"));
    }
  };

  const handleBack = () => {
    // 1. Try to find by paneId first (desktop/split layout)
    if (paneId) {
      const pane = useTabsStore.getState().findPaneById(paneId);
      if (pane && pane.type === "tabs" && pane.activeTabId) {
        closeTab(pane.activeTabId);
        return;
      }
    }

    // 2. Try to find in tabs array by matching documentId
    const docId = documentId || currentDocument?.id;
    const currentTab = tabs.find((t) => t.data?.documentId === docId);
    if (currentTab) {
      closeTab(currentTab.id);
      return;
    }

    // 3. Fallback: Close the active tab in the tabs store
    const activePaneId = useTabsStore.getState().getTabPaneIds()[0];
    if (activePaneId) {
      const activePane = useTabsStore.getState().findPaneById(activePaneId);
      if (activePane && activePane.type === "tabs" && activePane.activeTabId) {
        closeTab(activePane.activeTabId);
      }
    }
  };

  // Share document with current reading position
  const handleShare = async () => {
    if (!currentDocument) return;

    const state: DocumentState = {};

    // Add page position for documents
    if (pageNumber && docType !== 'youtube') {
      state.pos = pageNumber;
    }

    // Add zoom/scale for PDFs
    if (docType === 'pdf') {
      if (zoomMode === 'custom' && scale !== 1.0) {
        state.zoom = scale;
      } else if (zoomMode !== 'custom') {
        state.zoom = zoomMode === 'fit-width' ? 'page-width' : zoomMode;
      }

      // Add scroll position if meaningful
      const scrollPercent = lastScrollStateRef.current?.scrollPercent;
      if (scrollPercent !== undefined && scrollPercent > 0) {
        state.scroll = Math.round(scrollPercent);
      }
    }

    // Add timestamp for YouTube videos
    if (docType === 'youtube') {
      // YouTube videos store position differently - would need to get from player
      // For now, we'll skip this as YouTubeViewer has its own share button
    }

    // Generate share URL
    const baseUrl = window.location.origin;
    const shareUrl = generateShareUrl(baseUrl, documentId, state);

    // Copy to clipboard with toast notification
    const success = await copyShareLink(shareUrl);
    if (success) {
      toast.success(t("viewer.linkCopied"), t("viewer.linkCopiedDesc"));
    } else {
      toast.error(t("viewer.failedToCopy"), t("viewer.couldNotCopyLink"));
    }
  };

  const splitTextIntoPages = splitOcrTextIntoPages;

  const renderOcrPages = () => {
    if (!ocrResult) return null;

    const showPageBreaks = settings.documents.pdfSettings.showOcrPageBreaks;
    const format = ocrResult.format;

    const pages = ocrResult.pages.length
      ? ocrResult.pages
      : format === "html"
        ? [{ pageNumber: 1, text: ocrResult.combinedText }]
        : splitTextIntoPages(ocrResult.combinedText, ocrResult.pageCount || 1);

    return pages.map((page) => {
      const html = format === "html" ? page.text : renderMarkdown(page.text);
      return (
        <section
          key={page.pageNumber}
          className="ocr-page mb-8"
          data-ocr-page-number={page.pageNumber}
        >
          {showPageBreaks && (
            <div data-tts-skip className="ocr-page-break text-xs uppercase tracking-widest text-muted-foreground border-b border-border pb-2 mb-4">
              Page {page.pageNumber}
            </div>
          )}
          {/* OCR content rendered from backend text extraction */}
          <div dangerouslySetInnerHTML={{ __html: html }} />
        </section>
      );
    });
  };

  // Convert PDF to HTML for better text selection and extraction.
  const handleConvertToHtml = async () => {
    if (!currentDocument || docType !== 'pdf' || !currentDocument.filePath) return;

    setIsOcrConverting(true);
    try {
      try {
        const conversionResult = await documentsApi.convertDocumentPdfToHtml(currentDocument.id, true);
        const renderedHtml = sanitizeHtmlDocumentForIframe(conversionResult.html_content);

        if (!renderedHtml.trim()) {
          throw new Error("PDF conversion returned no HTML content");
        }

        setOcrResult({
          pages: [{ pageNumber: 1, text: renderedHtml }],
          combinedText: renderedHtml,
          format: "html",
          pageCount: currentDocument.totalPages || 1,
        });
        setPdfViewMode("ocr-html");

        toast.success(
          "Converted to HTML",
          conversionResult.saved_path
            ? `Saved HTML to ${conversionResult.saved_path}`
            : "Rendered the converted HTML view"
        );
        return;
      } catch (conversionError) {
        const conversionMessage = conversionError instanceof Error ? conversionError.message : String(conversionError);
        if (!conversionMessage.toLowerCase().includes("no usable text layer")) {
          throw conversionError;
        }

        await ensureOCRConfig(settings.documents.ocr);
        await ensureGLMOllamaRuntime(settings.documents.ocr);

        const fallbackResult = await ocrPdfFile({
          pdf_path: currentDocument.filePath,
          provider: settings.documents.ocr.provider,
          language: settings.documents.ocr.language,
        });

        if (!fallbackResult.success || !fallbackResult.combined_text.trim()) {
          throw new Error(fallbackResult.error || "OCR fallback returned no text");
        }

        const format = (fallbackResult.format || "markdown") as "text" | "markdown" | "html";
        const pages = fallbackResult.pages.map((page) => ({
          pageNumber: page.page_number,
          text: page.text,
        }));

        setOcrResult({
          pages,
          combinedText: fallbackResult.combined_text,
          format,
          pageCount: fallbackResult.page_count,
        });
        setPdfViewMode("ocr-html");

        emitUserInteraction("task.completed");
        toast.success("Converted to HTML", "Rendered OCR-derived HTML for this image-only PDF");
      }
    } catch (error) {
      console.error("Failed to convert PDF to HTML:", error);
      toast.error(
        "PDF conversion failed",
        error instanceof Error ? error.message : "Failed to convert the document to HTML"
      );
    } finally {
      setIsOcrConverting(false);
    }
  };

  const htmlSource = currentDocument?.metadata?.articleHtml || currentDocument?.content || htmlContent || "";
  const htmlReaderClassification = useMemo(
    () =>
      classifyHtmlReader({
        fileType: currentDocument?.fileType,
        metadata: currentDocument?.metadata,
        html: htmlSource,
      }),
    [currentDocument?.fileType, currentDocument?.metadata, htmlSource]
  );

  useEffect(() => {
    for (const diagnostic of htmlReaderClassification.diagnostics) {
      console.warn(`DocumentViewer: ${diagnostic}`);
    }
  }, [currentDocument?.id, htmlReaderClassification.diagnostics]);

  // Explicit "Re-import from source" repair (fix-imported-html-resource-
  // resolution D6): offered for canonical articles/raw-fallback imports and
  // legacy arXiv HTML documents with a stored source URL. Never invoked
  // automatically — requires deliberate user action and network access.
  const [isReimporting, setIsReimporting] = useState(false);
  const reimportFromSourceEligible = useMemo(
    () =>
      currentDocument &&
      isReimportFromSourceEligible(
        { fileType: currentDocument.fileType, metadata: currentDocument.metadata },
        htmlReaderClassification.kind
      ),
    [currentDocument, htmlReaderClassification.kind]
  );

  const handleReimportFromSource = useCallback(async () => {
    const docId = currentDocument?.id;
    if (!docId || isReimporting) return;
    setIsReimporting(true);
    try {
      await useDocumentStore.getState().reimportCanonicalArticle(docId);
      emitUserInteraction("task.completed");
      toast.success(t("viewer.reimportSuccess"));
    } catch (error) {
      // Offline/HTTP failures surface actionably; the stored document is
      // left unchanged by the store action.
      const message = error instanceof Error ? error.message : String(error ?? "");
      toast.error(t("viewer.reimportFailed"), message);
    } finally {
      setIsReimporting(false);
    }
  }, [currentDocument?.id, isReimporting, t, toast]);

  const articleAssetRenderUrls = useArticleAssetRenderUrls(
    htmlReaderClassification.kind === "canonical-article" ? htmlSource : undefined
  );

  const htmlForDisplay = useMemo(() => {
    if (!htmlSource) {
      if (isEditableBrowserArticleDocument(currentDocument)) {
        const sourceUrl = currentDocument?.filePath || "";
        return `<!DOCTYPE html><html><head></head><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; color: #666; text-align: center; padding: 2rem;">
          <div>
            <p>This page had no readable content when saved.</p>
            <p style="font-size: 0.85em; margin-top: 8px; color: #888;">The source may require JavaScript to render content.</p>
            ${sourceUrl.startsWith("http") ? `<p style="font-size: 0.85em; margin-top: 12px;"><a href="${sourceUrl}" target="_blank" rel="noopener" style="color: #2563eb;">Open original page</a></p>` : ""}
          </div>
        </body></html>`;
      }
      return "";
    }

    // Browser extension documents normally store plain text (captured via
    // innerText). Render that through a text-specific boundary so paragraph
    // and line breaks survive iframe parsing; rich captures still use the
    // sanitized HTML path below.
    if (isEditableBrowserArticleDocument(currentDocument)) {
      const preserveImages = settings.documents.webImportPreserveImages;
      const baseUrl = currentDocument?.filePath?.startsWith("http")
        ? currentDocument.filePath
        : window.location.origin;
      if (!currentDocument?.metadata?.articleHtml?.trim()) {
        return processPlainTextContent(htmlSource, currentDocument?.title || "");
      }
      return prepareHtmlDocument({
        html: htmlSource,
        kind: htmlReaderClassification.kind,
        title: currentDocument?.title || "",
        baseUrl,
        preserveImages,
        assetRenderUrls: articleAssetRenderUrls,
      });
    }

    const preserveImages = settings.documents.webImportPreserveImages;
    const baseUrl = resolveDocumentHtmlBaseUrl(currentDocument ?? {}, htmlReaderClassification.kind);
    let html = prepareHtmlDocument({
      html: htmlSource,
      kind: htmlReaderClassification.kind,
      title: currentDocument?.title || "",
      baseUrl,
      preserveImages,
      assetRenderUrls: articleAssetRenderUrls,
    });
    if (!jumpHighlightQuery) return html;

    // Highlight query terms inside HTML text nodes. This runs only when opening via jump navigation.
    try {
      const parser = new DOMParser();
      const highlightDoc = parser.parseFromString(html, "text/html");
      highlightDoc.querySelectorAll("script, style").forEach((el) => el.remove());
      const terms = jumpHighlightQuery
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);
      if (terms.length === 0) return html;

      const walker = highlightDoc.createTreeWalker(highlightDoc.body, NodeFilter.SHOW_TEXT);
      const regex = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");

      const textNodes: Text[] = [];
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        if (!node.nodeValue || !node.nodeValue.trim()) continue;
        textNodes.push(node);
      }

      for (const node of textNodes) {
        const value = node.nodeValue || "";
        if (!regex.test(value)) continue;
        regex.lastIndex = 0;
        const frag = highlightDoc.createDocumentFragment();
        let last = 0;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(value)) !== null) {
          const start = match.index;
          const end = start + match[0].length;
          if (start > last) frag.append(value.slice(last, start));
          const mark = highlightDoc.createElement("mark");
          mark.setAttribute("data-search-highlight", "true");
          mark.style.background = "rgba(245, 158, 11, 0.35)"; // amber
          mark.style.borderRadius = "2px";
          mark.textContent = value.slice(start, end);
          frag.append(mark);
          last = end;
        }
        if (last < value.length) frag.append(value.slice(last));
        node.parentNode?.replaceChild(frag, node);
      }

      return highlightDoc.documentElement.outerHTML;
    } catch {
      return html;
    }
  }, [
    htmlSource,
    settings.documents.webImportPreserveImages,
    jumpHighlightQuery,
    currentDocument,
    htmlReaderClassification.kind,
    articleAssetRenderUrls,
  ]);

  const isOcrHtml = docType === "pdf" && pdfViewMode === "ocr-html" && ocrResult?.format === "html";
  const ocrHtmlForDisplay = useMemo(
    () =>
      isOcrHtml && ocrResult
        ? prepareHtmlDocument({
            html: ocrResult.combinedText,
            kind: 'ocr-html',
            title: currentDocument?.title || 'OCR document',
            baseUrl: resolveDocumentHtmlBaseUrl(currentDocument ?? {}),
            preserveImages: settings.documents.webImportPreserveImages,
          })
        : '',
    [isOcrHtml, ocrResult, currentDocument, settings.documents.webImportPreserveImages]
  );
  const isHtmlViewer = docType === "html" || isOcrHtml;

  // ── In-article hyperlink routing (hyperlink-selection-context-actions 5.1/5.2)
  // Links inside a saved article must not navigate the reader iframe away
  // from the article: same-document fragments navigate natively, safe
  // external links route through Plethora, unsafe schemes never activate.
  const [articleLinkMenu, setArticleLinkMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    url: string;
    mailto: boolean;
  } | null>(null);
  const handleReaderContextMenu = useCallback((payload: ReaderContextMenuPayload) => {
    setArticleLinkMenu(null);
    setContextMenuState({ visible: true, ...payload });
  }, []);


  const openArticleLinkInBrowserTab = useCallback((url: string) => {
    // Dynamic import: TabRegistry (transitively) imports this module through
    // DocumentViewerWrapper, so a static import would create a load-time cycle.
    void import("../tabs/TabRegistry")
      .then(({ WebBrowserTab }) => {
        let host = url;
        try {
          host = new URL(url).hostname;
        } catch { /* keep the raw url as the title */ }
        useTabsStore.getState().addTab({
          title: host,
          icon: "🌐",
          type: "web-browser",
          content: WebBrowserTab,
          closable: true,
          data: { initialUrl: url },
        });
      })
      .catch(() => {
        void openExternal(url);
      });
  }, []);

  const saveArticleLinkToLibrary = useCallback(
    async (url: string) => {
      try {
        const imported = await useDocumentStore.getState().importFromUrl(url);
        toast.success(t("articleLink.saved"), imported.title);
      } catch (err) {
        toast.error(t("articleLink.saveFailed"), err instanceof Error ? err.message : undefined);
      }
    },
    [t, toast],
  );

  const handleArticleLinkActivated = useCallback(
    (target: { url: string; mailto: boolean }) => {
      if (target.mailto) {
        void openExternal(target.url);
        return;
      }
      // The mobile shell has no in-app browser surface; there the Plethora-
      // native destination for a followed link is the reading environment.
      if (isMobileTouch) {
        void saveArticleLinkToLibrary(target.url);
        return;
      }
      openArticleLinkInBrowserTab(target.url);
    },
    [isMobileTouch, openArticleLinkInBrowserTab, saveArticleLinkToLibrary],
  );

  useLayoutEffect(() => {
    if (isHtmlViewer) {
      // Prevent a newly navigated srcdoc from painting with its source site's
      // colors before the reader-theme stylesheet has been injected.
      setIsHtmlFrameReady(false);
    }
  }, [isHtmlViewer, currentDocument?.id, htmlForDisplay, ocrHtmlForDisplay]);

  useEffect(() => {
    if (!isHtmlViewer) return;
    const frame = iframeRef.current;
    if (!frame || !currentDocument?.id) return;

    let teardown: (() => void) | null = null;

    const attach = () => {
      teardown?.();

      try {
        const doc = frame.contentDocument;
        const win = frame.contentWindow;
        const body = doc?.body;
        if (!doc || !win || !body) return;

        applyAnchoredTextHighlights({
          root: body,
          highlights: persistedDocumentHighlights.htmlHighlights,
          signature: `${currentDocument.id}:${htmlForDisplay}`,
        });

        const publishSelection = () => {
          try {
            const selection = win.getSelection();
            if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
              updateSelection("", null);
              return;
            }

            const range = selection.getRangeAt(0);
            const selectedText = range.toString().trim();
            if (!selectedText) {
              updateSelection("", null);
              return;
            }

            let context: TextSelectionContext | null = null;
            try {
              context = buildTextSelectionContext({
                root: body,
                range,
                documentId: currentDocument.id,
                surface: "html",
              });
            } catch {
              // buildTextSelectionContext may fail with cross-document range issues
            }

            updateSelection(context?.selectedText ?? selectedText, context ?? {
              type: "text",
              surface: "html",
              documentId: currentDocument.id,
              startOffset: 0,
              endOffset: selectedText.length,
              selectedText,
            });
          } catch { /* cross-origin selection fetch fails */ }
        };

        const handleIframeMouseDown = (e: MouseEvent) => {
          try {
            const parentEvent = new MouseEvent("mousedown", {
              bubbles: true,
              cancelable: true,
              view: window,
              clientX: e.clientX,
              clientY: e.clientY,
              screenX: e.screenX,
              screenY: e.screenY,
            });
            window.dispatchEvent(parentEvent);
          } catch { /* ignore */ }
        };

        // In-article hyperlink routing: fragments navigate natively; safe
        // links are routed through Plethora; unsafe schemes never activate.
        const handleIframeLinkClick = (e: Event) => {
          const anchor = anchorFromEventTarget(e.target);
          if (!anchor) return;
          const classification = classifyArticleLink(anchor.getAttribute("href"), doc.baseURI);
          if (!classification || classification === "fragment") return;
          e.preventDefault();
          if (classification === "unsafe") return;
          handleArticleLinkActivated(classification);
        };

        doc.addEventListener("selectionchange", publishSelection);
        doc.addEventListener("mouseup", publishSelection);
        doc.addEventListener("keyup", publishSelection);
        doc.addEventListener("mousedown", handleIframeMouseDown);
        doc.addEventListener("click", handleIframeLinkClick);

        teardown = () => {
          try {
            doc.removeEventListener("selectionchange", publishSelection);
            doc.removeEventListener("mouseup", publishSelection);
            doc.removeEventListener("keyup", publishSelection);
            doc.removeEventListener("mousedown", handleIframeMouseDown);
            doc.removeEventListener("click", handleIframeLinkClick);
          } catch { /* ignore */ }
        };
      } catch (err) {
        console.warn("DocumentViewer: Failed to attach selection listeners to iframe", err);
      }
    };

    frame.addEventListener("load", attach);
    let readyComplete = false;
    try {
      readyComplete = frame.contentDocument?.readyState === "complete";
    } catch { /* ignore */ }
    if (readyComplete) {
      attach();
    }

    return () => {
      frame.removeEventListener("load", attach);
      teardown?.();
    };
  }, [
    currentDocument?.id,
    isHtmlViewer,
    htmlForDisplay,
    persistedDocumentHighlights.htmlHighlights,
    updateSelection,
    handleArticleLinkActivated,
  ]);

  // Handle post extraction messages from within thread iframe
  useEffect(() => {
    const handlePostMessage = async (e: MessageEvent) => {
      if (e.data?.type === "PLETHORA_EXTRACT_POST" && currentDocument?.id) {
        const { postId, postIndex, text } = e.data;
        if (!text || !text.trim()) return;
        try {
          const extract = await createExtract({
            document_id: currentDocument.id,
            content: text.trim(),
            note: `Post ${postIndex} (${postId})`,
            page_number: postIndex,
            source_url: currentDocument.metadata?.source ?? currentDocument.filePath,
            tags: ["x", "twitter", "post"],
          });
          emitUserInteraction("reader.annotation-saved");
          toast.success("Post Extracted", `Saved Post ${postIndex} to extracts`);
        } catch (err) {
          console.error("Failed to extract post:", err);
          toast.error("Extraction failed", err instanceof Error ? err.message : "Unknown error");
        }
      }
    };
    window.addEventListener("message", handlePostMessage);
    return () => window.removeEventListener("message", handlePostMessage);
  }, [currentDocument?.id, toast]);

  // Track current page number based on scroll position in OCR HTML iframe
  useEffect(() => {
    if (!isOcrHtml) return;
    const frame = iframeRef.current;
    if (!frame) return;

    let teardown: (() => void) | null = null;

    const attach = () => {
      teardown?.();
      try {
        const doc = frame.contentDocument;
        const win = frame.contentWindow;
        if (!doc || !win) return;

        const updatePage = () => {
          try {
            const pages = doc.querySelectorAll<HTMLDivElement>(".page[id^='page-']");
            if (pages.length === 0) return;

            const scrollTop = win.scrollY || doc.documentElement?.scrollTop || 0;
            const viewportMid = scrollTop + (win.innerHeight / 2);
            let currentPage = 1;

            for (const page of pages) {
              const rect = page.getBoundingClientRect();
              const absoluteTop = rect.top + scrollTop;
              if (absoluteTop <= viewportMid) {
                const match = page.id.match(/^page-(\d+)$/);
                if (match) currentPage = parseInt(match[1], 10);
              }
            }

            setPageNumber(currentPage);
            setTotalPages(pages.length);
          } catch { /* ignore */ }
        };

        win.addEventListener("scroll", updatePage, { passive: true });
        doc.addEventListener("scroll", updatePage, { passive: true });
        updatePage();

        teardown = () => {
          try {
            win.removeEventListener("scroll", updatePage);
            doc.removeEventListener("scroll", updatePage);
          } catch { /* ignore */ }
        };
      } catch (err) {
        console.warn("DocumentViewer: Failed to attach OCR scroll listeners", err);
      }
    };

    frame.addEventListener("load", attach);
    let readyComplete = false;
    try {
      readyComplete = frame.contentDocument?.readyState === "complete";
    } catch { /* ignore */ }
    if (readyComplete) {
      attach();
    }

    return () => {
      frame.removeEventListener("load", attach);
      teardown?.();
    };
  }, [isOcrHtml]);

  // Scroll OCR HTML iframe to the current page when switching from PDF to HTML view
  useEffect(() => {
    if (!isOcrHtml) return;
    const frame = iframeRef.current;
    if (!frame) return;

    const scrollToPage = () => {
      try {
        const doc = frame.contentDocument;
        const win = frame.contentWindow;
        if (!doc || !win) return;

        const pageEl = doc.querySelector<HTMLElement>(`#page-${pageNumber}`);
        if (pageEl) {
          win.scrollTo({ top: pageEl.offsetTop, behavior: "instant" });
        }
      } catch (err) {
        console.warn("DocumentViewer: Failed to scroll OCR iframe to page", err);
      }
    };

    frame.addEventListener("load", scrollToPage);
    let readyComplete = false;
    try {
      readyComplete = frame.contentDocument?.readyState === "complete";
    } catch { /* ignore */ }
    if (readyComplete) {
        scrollToPage();
    }
    return () => {
      try {
        frame.removeEventListener("load", scrollToPage);
      } catch { /* ignore */ }
    };
  }, [isOcrHtml, pageNumber]);

  useEffect(() => {
    if (!isHtmlViewer) return;
    const frame = iframeRef.current;
    if (!frame) return;

    try {
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      const body = doc?.body;
      if (!doc || !win || !body) return;

      const unwrapPreviousSearchMarks = () => {
        const marks = Array.from(doc.querySelectorAll("mark[data-viewer-search='true']")) as HTMLElement[];
        for (const mark of marks) {
          const parent = mark.parentNode;
          if (!parent) continue;
          const textNode = doc.createTextNode(mark.textContent ?? "");
          parent.replaceChild(textNode, mark);
          parent.normalize();
        }
      };

      const query = normalizedViewerSearchQuery;
      unwrapPreviousSearchMarks();
      htmlSearchMatchesRef.current = [];

      if (!viewerSearchSupported) {
        reportViewerSearchState({
          supported: false,
          available: false,
          totalMatches: 0,
          activeMatchIndex: 0,
          unavailableReason: "Search is not available for this document type.",
        });
        return;
      }

      if (!query) {
        reportViewerSearchState({
          supported: true,
          available: true,
          totalMatches: 0,
          activeMatchIndex: 0,
          unavailableReason: undefined,
        });
        return;
      }

      const bodyText = (body.innerText || body.textContent || "").trim();
      if (!bodyText) {
        reportViewerSearchState({
          supported: true,
          available: false,
          totalMatches: 0,
          activeMatchIndex: 0,
          unavailableReason: "This document has no searchable text.",
        });
        return;
      }

      const terms = Array.from(new Set(query.split(/\s+/).map((term) => term.trim()).filter(Boolean))).slice(0, 8);
      if (terms.length === 0) {
        reportViewerSearchState({
          supported: true,
          available: true,
          totalMatches: 0,
          activeMatchIndex: 0,
          unavailableReason: undefined,
        });
        return;
      }

      const regex = new RegExp(`(${terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
      const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const textNodes: Text[] = [];

      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        if (node.parentNode?.nodeName !== "MARK" && node.parentNode?.nodeName !== "SCRIPT" && node.parentNode?.nodeName !== "STYLE") {
          textNodes.push(node);
        }
      }

      for (const node of textNodes) {
        const value = node.nodeValue ?? "";
        if (!regex.test(value)) continue;

        regex.lastIndex = 0;
        const fragment = doc.createDocumentFragment();
        let match: RegExpExecArray | null;
        let lastIndex = 0;

        while ((match = regex.exec(value)) !== null) {
          const start = match.index;
          const end = regex.lastIndex;

          if (start > lastIndex) fragment.append(value.slice(lastIndex, start));

          const mark = doc.createElement("mark");
          mark.setAttribute("data-viewer-search", "true");
          mark.style.background = "rgba(245, 158, 11, 0.28)";
          mark.style.borderRadius = "2px";
          mark.style.padding = "0 1px";
          mark.textContent = value.slice(start, end);
          fragment.append(mark);
          htmlSearchMatchesRef.current.push(mark);
          lastIndex = end;
        }

        if (lastIndex < value.length) fragment.append(value.slice(lastIndex));
        node.parentNode?.replaceChild(fragment, node);
      }

      const totalMatches = htmlSearchMatchesRef.current.length;
      if (totalMatches === 0) {
        reportViewerSearchState({
          supported: true,
          available: true,
          totalMatches: 0,
          activeMatchIndex: 0,
          unavailableReason: undefined,
        });
        return;
      }

      const normalizedIndex = ((viewerSearchState.activeMatchIndex % totalMatches) + totalMatches) % totalMatches;
      htmlSearchMatchesRef.current.forEach((mark, index) => {
        if (index === normalizedIndex) {
          mark.style.background = "rgba(245, 158, 11, 0.52)";
          mark.style.outline = "2px solid rgba(217, 119, 6, 0.85)";
        } else {
          mark.style.background = "rgba(245, 158, 11, 0.28)";
          mark.style.outline = "none";
        }
      });

      const activeMark = htmlSearchMatchesRef.current[normalizedIndex];
      activeMark?.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });

      reportViewerSearchState({
        supported: true,
        available: true,
        totalMatches,
        activeMatchIndex: normalizedIndex,
        unavailableReason: undefined,
      });
    } catch (err) {
      console.warn("DocumentViewer: Failed to run search highlighting (cross-origin)", err);
    }
  }, [
    currentDocument?.id,
    isHtmlViewer,
    htmlForDisplay,
    normalizedViewerSearchQuery,
    reportViewerSearchState,
    viewerSearchState.activeMatchIndex,
    viewerSearchSupported,
  ]);

  const appearance = useResolvedThemeAppearance();
  const htmlSettings = settings.documents.htmlSettings;
  const appliedReaderTheme = useMemo(
    () =>
      (previewThemeId
        ? availableThemes.find((candidate) => candidate.id === previewThemeId)
        : undefined) ?? theme,
    [availableThemes, previewThemeId, theme]
  );

  const injectHtmlViewerStyles = useCallback(() => {
    try {
      const frame = iframeRef.current;
      const doc = frame?.contentDocument;
      if (!doc) return;

      const readerKind = isOcrHtml ? 'ocr-html' : htmlReaderClassification.kind;
      doc.documentElement.dataset.readerKind = readerKind;
      doc
        .querySelectorAll('style:not(#html-viewer-styles), link[rel="stylesheet"]')
        .forEach((element) => element.remove());
      // Canonical articles were stripped during preparation. Avoid touching their
      // article nodes here so theme previews preserve highlights and selection.
      if (readerKind !== 'canonical-article' && doc.documentElement.dataset.appearancePrepared !== 'true') {
        doc.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'));
      }

      doc.documentElement.dataset.appearancePrepared = 'true';
      const style = ensureReaderStylesheet(doc);

      const rootStyle = getComputedStyle(document.documentElement);
      const tokens = appearance?.readerTokens ?? resolveReaderThemeTokens(
        {
          background: rootStyle.getPropertyValue('--color-background').trim(),
          surface: rootStyle.getPropertyValue('--color-card').trim(),
          mutedSurface: rootStyle.getPropertyValue('--color-muted').trim(),
          foreground: rootStyle.getPropertyValue('--color-foreground').trim(),
          mutedForeground: rootStyle.getPropertyValue('--color-muted-foreground').trim(),
          border: rootStyle.getPropertyValue('--color-border').trim(),
          link: rootStyle.getPropertyValue('--color-link').trim(),
          accent:
            rootStyle.getPropertyValue('--color-mode-accent').trim() ||
            rootStyle.getPropertyValue('--color-primary').trim(),
          focus: rootStyle.getPropertyValue('--color-link').trim(),
        },
        appliedReaderTheme
      );

      style.textContent =
        readerKind === 'canonical-article'
          ? buildArticleReaderStyles(tokens, htmlSettings)
          : buildCompatibilityReaderStyles(readerKind, tokens, htmlSettings);

      // HTML theme refreshes remove other stylesheets. Keep the expand-image
      // rules in the reader stylesheet so refreshes and native CSP cannot
      // leave the affordance SVG unstyled in the article flow.
      if (docType === "html") style.textContent += embeddedImageViewerCss;
      style.textContent += paperReaderCss(appearance);

      if (readerKind === 'canonical-article') {
        syncCanonicalOverflowAccessibility(doc);
        frame.contentWindow?.requestAnimationFrame(() => {
          syncCanonicalOverflowAccessibility(doc);
        });
      }
    } catch (error) {
      console.warn('DocumentViewer: Failed to inject HTML viewer styles', error);
    }
  }, [
    appliedReaderTheme,
    appearance,
    docType,
    htmlReaderClassification.kind,
    htmlSettings,
    isOcrHtml,
  ]);

  useEffect(() => {
    if (!isHtmlViewer) return;
    const frame = iframeRef.current;
    if (!frame) return;

    const onLoad = () => injectHtmlViewerStyles();
    try {
      frame.addEventListener('load', onLoad);
    } catch {
      // Cross-origin frames are outside the HTML reader contract.
    }

    try {
      if (frame.contentDocument?.readyState === 'complete') onLoad();
    } catch {
      // Cross-origin frames are outside the HTML reader contract.
    }

    return () => {
      try {
        frame.removeEventListener('load', onLoad);
      } catch {
        // Frame may already have been replaced.
      }
    };
  }, [isHtmlViewer, injectHtmlViewerStyles]);

  const updateHtmlSettings = useCallback(
    (updates: Partial<typeof htmlSettings>) => {
      updateSettings({
        documents: {
          ...settings.documents,
          htmlSettings: { ...settings.documents.htmlSettings, ...updates },
        },
      });
    },
    [settings.documents, updateSettings],
  );

  const increaseHtmlFontSize = useCallback(() => {
    const next = Math.min(32, settings.documents.htmlSettings.fontSize + 1);
    updateHtmlSettings({ fontSize: next });
  }, [settings.documents.htmlSettings.fontSize, updateHtmlSettings]);

  const decreaseHtmlFontSize = useCallback(() => {
    const next = Math.max(12, settings.documents.htmlSettings.fontSize - 1);
    updateHtmlSettings({ fontSize: next });
  }, [settings.documents.htmlSettings.fontSize, updateHtmlSettings]);

  const resetHtmlFontSize = useCallback(() => {
    updateHtmlSettings({ fontSize: 16 });
  }, [updateHtmlSettings]);

  // Ctrl/Cmd + wheel adjusts HTML font size. Reserved primary + `+`/`-`/`0`
  // chords belong to application interface zoom and are not handled here.
  useEffect(() => {
    if (!isHtmlViewer) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) increaseHtmlFontSize();
        else decreaseHtmlFontSize();
      }
    };

    const container = htmlViewerContainerRef.current;
    if (container) {
      container.addEventListener("wheel", handleWheel, { passive: false });
    }

    return () => {
      if (container) container.removeEventListener("wheel", handleWheel);
    };
  }, [isHtmlViewer, increaseHtmlFontSize, decreaseHtmlFontSize]);

  // Key events inside the same-origin HTML reader iframe do not bubble to the
  // parent window. Attach the shared interface-zoom capture handler so the
  // reserved primary-modifier chords still scale the app shell while reading.
  useEffect(() => {
    if (!isHtmlViewer) return;
    return attachInterfaceZoomToIframe(iframeRef.current);
  }, [isHtmlViewer, currentDocument?.id]);

  const scrollHtmlFrameToInitialHit = useCallback(() => {
    if (!initialJump || initialJump.kind !== "html") return;
    const frame = iframeRef.current;
    const win = frame?.contentWindow;
    const doc = frame?.contentDocument;
    if (!win || !doc) return;

    const searchMarks = Array.from(doc.querySelectorAll("mark[data-search-highlight='true']")) as HTMLElement[];
    const normalizedQuote = initialJump.textQuote?.trim().toLowerCase();
    if (!normalizedQuote && initialJump.selector) {
      try {
        const targets = doc.querySelectorAll(initialJump.selector);
        if (targets.length === 1) {
          targets[0].scrollIntoView({ block: "start", inline: "nearest" });
          return;
        }
      } catch { /* An old selector can fall back to the saved approximate scroll position. */ }
    }
    const targetMark =
      (normalizedQuote
        ? searchMarks.find((mark) => (mark.textContent ?? "").trim().toLowerCase() === normalizedQuote) ??
          searchMarks.find((mark) => (mark.textContent ?? "").trim().toLowerCase().includes(normalizedQuote))
        : undefined) ??
      (normalizedQuote ? searchMarks[0] : undefined);

    if (targetMark) {
      targetMark.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
      return;
    }

    // No existing search marks — resolve the quote through the uniqueness-
    // gated anchor finder first: it spans element boundaries, so multi-
    // paragraph selections (durable anchors) land on their passage too.
    if (normalizedQuote) {
      const body = doc.body;
      if (body) {
        const resolvedRange = findQuoteRange(body, {
          textQuote: { exact: initialJump.textQuote?.trim() ?? "", prefix: "", suffix: "" },
        });
        if (resolvedRange) {
          const firstMark = wrapRangeTextWithMark(resolvedRange, (owner) => {
            const mark = owner.createElement("mark");
            mark.setAttribute("data-search-highlight", "true");
            mark.style.background = "rgba(245, 158, 11, 0.35)";
            mark.style.borderRadius = "2px";
            mark.style.padding = "0 1px";
            return mark;
          });
          if (firstMark) {
            firstMark.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
            return;
          }
        }

        // Single-node fast path: search DOM for the text quote and mark it.
        const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        let matchNode: Text | null = null;
        let matchOffset = -1;
        while (walker.nextNode()) {
          const node = walker.currentNode as Text;
          const value = node.nodeValue ?? "";
          const idx = value.toLowerCase().indexOf(normalizedQuote);
          if (idx >= 0 && node.parentElement?.closest("script, style") === null) {
            matchNode = node;
            matchOffset = idx;
            break;
          }
        }
        if (matchNode && matchOffset >= 0) {
          const range = doc.createRange();
          range.setStart(matchNode, matchOffset);
          range.setEnd(matchNode, matchOffset + normalizedQuote.length);
          const mark = doc.createElement("mark");
          mark.setAttribute("data-search-highlight", "true");
          mark.style.background = "rgba(245, 158, 11, 0.35)";
          mark.style.borderRadius = "2px";
          mark.style.padding = "0 1px";
          range.surroundContents(mark);
          range.detach();
          mark.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
          return;
        }
      }
    }

    if (typeof initialJump.scrollPercent === "number") {
      const pct = Math.max(0, Math.min(100, initialJump.scrollPercent));
      const el = doc.scrollingElement || doc.documentElement || doc.body;
      const maxScroll = Math.max(0, el.scrollHeight - win.innerHeight);
      win.scrollTo(0, (pct / 100) * maxScroll);
    }
  }, [initialJump]);

  // Fallback selection handler: read text selection from the iframe when the user
  // releases the mouse inside it. This ensures the extract button appears even if
  // the iframe-internal selectionchange listener didn't attach (race condition on load).
  const handleIframeMouseUp = useCallback(() => {
    if (viewMode !== "document") return;
    try {
      const win = iframeRef.current?.contentWindow;
      const doc = iframeRef.current?.contentDocument;
      if (!win || !doc) return;
      const selection = win.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
      const text = selection.toString().trim();
      if (text) {
        setSelectedText(text);
        setLastSelection(text);
      }
    } catch { /* cross-origin guard */ }
  }, [viewMode]);

  // Right-click context menu for selected text inside the HTML iframe (primary
  // HTML document viewer and OCR HTML view). Attached to the iframe's own
  // contentDocument in the iframe's onLoad handler — a React onContextMenu prop
  // on the <iframe> element itself only fires for the iframe's chrome, not its
  // document content, since the iframe is a separate document context. Mirrors
  // the pattern already used by EPUBViewer for its contents.document listener.
  const attachHtmlIframeContextMenuListener = useCallback(() => {
    try {
      const iframe = iframeRef.current;
      const doc = iframe?.contentDocument;
      if (!iframe || !doc) return;
      htmlContextMenuDetachRef.current?.();
      const handleHtmlContextMenu = (e: Event) => {
        const win = iframe.contentWindow;
        const mouse = e as MouseEvent;
        const annotations = textAnnotationTargetsAtPoint(doc.body, htmlHighlightsRef.current, mouse.clientX, mouse.clientY);
        if (annotations.length) {
          if (selectionV2Ref.current && isMobileTouchRef.current && !isSecondaryContextMenuClick(mouse)) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          const rect = iframe.getBoundingClientRect();
          handleReaderContextMenu({ x: rect.left + mouse.clientX, y: rect.top + mouse.clientY, selectedText: "", annotations });
          return;
        }
        const anchor = anchorFromEventTarget(e.target);
        const selection = win?.getSelection();
        const text = selection?.toString().trim();
        if (!text) {
          // No selection: a link target opens the link action menu (Open /
          // Save to Plethora / Open externally / Copy link) instead of doing
          // nothing. Applies to desktop right-click and mobile long-press.
          if (!anchor) return;
          const classification = classifyArticleLink(anchor.getAttribute("href"), doc.baseURI);
          if (!classification || classification === "fragment" || classification === "unsafe") return;
          e.preventDefault();
          const mouseEvent = e as unknown as MouseEvent;
          const iframeRect = iframe.getBoundingClientRect();
          setContextMenuState(null);
          setArticleLinkMenu({
            visible: true,
            x: iframeRect.left + mouseEvent.clientX,
            y: iframeRect.top + mouseEvent.clientY,
            url: classification.url,
            mailto: classification.mailto,
          });
          return;
        }
        // Android's synthesized long-press contextmenu must not open the menu
        // sheet mid-gesture while the selection controller owns touch UX.
        // Explicit secondary clicks (mouse/pen right-click or Control+click) still pass through.
        if (selectionV2Ref.current && isMobileTouchRef.current && !isSecondaryContextMenuClick(mouse)) return;
        e.preventDefault();
        const mouseEvent = e as unknown as MouseEvent;
        const iframeRect = iframe.getBoundingClientRect();
        setSelectedText(text);
        setLastSelection(text);
        // Desktop right-click must carry the same anchor data as EPUB: build
        // the real TextSelectionContext here instead of dropping provenance.
        const context = buildIframeTextSelectionContext({ win, doc, documentId, surface: "html" });
        setContextMenuState({
          visible: true,
          x: iframeRect.left + mouseEvent.clientX,
          y: iframeRect.top + mouseEvent.clientY,
          selectedText: text,
          selectionContext: context,
        });
      };
      doc.addEventListener("contextmenu", handleHtmlContextMenu);
      htmlContextMenuDetachRef.current = () => doc.removeEventListener("contextmenu", handleHtmlContextMenu);
    } catch { /* cross-origin guard */ }
  }, [documentId, handleReaderContextMenu]);

  // Forward pointer movement from the HTML iframe to the top window, so
  // surfaces gating overlays on parent-window mousemove (Scroll Mode's
  // controls) stay reachable while the cursor is over the document content —
  // including the bottom of the screen. Mirrors the EPUBViewer bridge; see
  // utils/iframePointerActivity.ts.
  const attachHtmlIframePointerActivityForwarder = useCallback(() => {
    try {
      const iframe = iframeRef.current;
      const win = iframe?.contentWindow;
      const doc = iframe?.contentDocument;
      if (!win || !doc) return;
      attachIframePointerActivityForwarder(doc, win.parent);
    } catch { /* cross-origin guard */ }
  }, []);

  // Apply initial jump navigation (page/scroll/time) on document load.
  useEffect(() => {
    if (!currentDocument) return;
    if (!initialJump) return;

    if (docType === "pdf" && initialJump.kind === "pdf" && typeof initialJump.pageNumber === "number") {
      const page = Math.max(1, Math.floor(initialJump.pageNumber));
      setSuppressPdfAutoScroll(false);
      setPageNumber(page);
      return;
    }

    if (docType === "html" && initialJump.kind === "html") {
      // iframe onLoad handles the initial call; retry after a short delay in case onLoad fires before content is parsed
      setTimeout(() => {
        scrollHtmlFrameToInitialHit();
      }, 300);
      return;
    }
  }, [currentDocument, currentDocument?.id, docType, initialJump, scrollHtmlFrameToInitialHit]);

  // Forward app and reading shortcuts when a same-origin iframe has focus (e.g. HTML imports).
  // Key events inside iframes do not bubble to the parent window, so we also bind to the frame window.
  useEffect(() => {
    if (!currentDocument) return;
    if (!isHtmlViewer) return;
    const frame = iframeRef.current;
    if (!frame) return;

    let attached = false;
    const handler = (e: KeyboardEvent) => {
      try {
        if ((e.target as HTMLElement).tagName === "INPUT" ||
          (e.target as HTMLElement).tagName === "TEXTAREA" ||
          (e.target as HTMLElement).isContentEditable) {
          return;
        }

        const lowerKey = e.key.toLowerCase();
        const mod = e.metaKey || e.ctrlKey;
        if (isCommandPaletteOpenShortcut(e)) {
          e.preventDefault();
          dispatchCommandPaletteOpen();
        } else if (
          (readingStopSession && !e.isComposing && matchingReadingShortcut(e)) ||
          (mod && !e.altKey &&
            ((!e.shiftKey && (e.key === "\\" || e.code === "Backslash")) ||
              (e.shiftKey && lowerKey === "q") ||
              (!e.shiftKey && lowerKey === "j")))
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
          window.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: e.key,
              repeat: e.repeat,
              isComposing: e.isComposing,
              code: e.code,
              ctrlKey: e.ctrlKey,
              metaKey: e.metaKey,
              shiftKey: e.shiftKey,
              altKey: e.altKey,
              bubbles: true,
              cancelable: true,
            })
          );
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (dictionaryResult) {
            setDictionaryResult(null);
          }
          if (activeExtractSelection) {
            clearTextSelection();
          }
        } else if (!mod && !e.altKey && lowerKey === "j") {
          e.preventDefault();
          scrollHtmlIframe("down");
        } else if (!mod && !e.altKey && lowerKey === "k") {
          e.preventDefault();
          scrollHtmlIframe("up");
        }
      } catch { /* ignore target access errors */ }
    };

    const attach = () => {
      try {
        const win = frame.contentWindow;
        if (win) {
          win.addEventListener("keydown", handler, true);
          attached = true;
        }
      } catch (err) {
        console.warn("DocumentViewer: Failed to attach keydown listener to iframe window (cross-origin)", err);
      }
    };

    let readyComplete = false;
    try {
      readyComplete = frame.contentDocument?.readyState === "complete";
    } catch { /* ignore */ }

    frame.addEventListener("load", attach);
    if (readyComplete) {
      attach();
    }

    return () => {
      frame.removeEventListener("load", attach);
      if (attached) {
        try {
          frame.contentWindow?.removeEventListener("keydown", handler, true);
        } catch { /* ignore */ }
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- iframe keydown handler with stable callbacks
  }, [readingStopSession, currentDocument, currentDocument?.id, isHtmlViewer, scrollHtmlIframe, dictionaryResult, activeExtractSelection, clearTextSelection]);

  // Capture scroll position from HTML iframe for persistence.
  useEffect(() => {
    if (!isHtmlViewer) return;
    if (viewMode !== "document") return;
    const frame = iframeRef.current;
    if (!frame) return;

    let teardown: (() => void) | null = null;

    const attach = () => {
      teardown?.();
      try {
        const win = frame.contentWindow;
        if (!win) return;

        const onScroll = () => {
          if (restorationInProgressRef.current) return;
          if (htmlScrollTimeoutRef.current !== null) return;
          htmlScrollTimeoutRef.current = window.setTimeout(() => {
            htmlScrollTimeoutRef.current = null;
            const state = captureHtmlScrollState();
            if (state) {
              lastScrollStateRef.current = state;
              handleScrollPositionChange(state);
            }
          }, 500);
        };

        win.addEventListener("scroll", onScroll, true);
        teardown = () => {
          try {
            win.removeEventListener("scroll", onScroll, true);
          } catch { /* ignore if window was already destroyed */ }
        };
      } catch (err) {
        console.warn("DocumentViewer: Failed to attach scroll capturing listener to iframe window (cross-origin)", err);
      }
    };

    frame.addEventListener("load", attach);
    let readyComplete = false;
    try {
      readyComplete = frame.contentDocument?.readyState === "complete";
    } catch { /* ignore */ }
    if (readyComplete) {
      attach();
    }

    return () => {
      frame.removeEventListener("load", attach);
      teardown?.();
      if (htmlScrollTimeoutRef.current !== null) {
        clearTimeout(htmlScrollTimeoutRef.current);
        htmlScrollTimeoutRef.current = null;
      }
    };
  }, [isHtmlViewer, viewMode, captureHtmlScrollState, handleScrollPositionChange, currentDocument?.id]);


  useEffect(() => {
    if (!studyRequest || studyRequest.coarse || studyRequest.signal.aborted) return;
    setViewMode("document");
    setIsPaletteMode(false);
    if (studyRequest.assignment.format === "pdf") setPdfViewMode("pdf");
  }, [studyRequest]);
  useStudyTrailReader({
    document: currentDocument,
    tabId,
    foreground: isTabActive,
    ready: !isLoading && viewMode === "document" && !isPaletteMode &&
      (!isHtmlViewer || isHtmlFrameReady) &&
      (docType !== "pdf" || pdfViewMode !== "ocr-html" || (isOcrHtml && isHtmlFrameReady)),
    surfaceCanShowPassage: docType !== "pdf" || pdfViewMode !== "ocr-html" || isOcrHtml,
    appearanceKey: appearance?.readerTokens.accent ?? appliedReaderTheme?.id,
    epub: epubVimRuntime,
    pdf: pdfVimRuntime,
    root: isHtmlViewer && isHtmlFrameReady
      ? iframeElement?.contentDocument?.body ?? null : markdownStudyRoot,
  });

  if (!currentDocument) {
    // Some embedded surfaces can mount briefly without a document id while
    // their parent is restoring its queue item. Do not let that placeholder
    // cover a valid document viewer in the same webview.
    if (!documentId) return null;
    return (
      <div ref={containerRef} className="flex items-center justify-center h-full">
        <div className="text-muted-foreground">{t("viewer.documentNotFound")}</div>
      </div>
    );
  }

  const hasPageNavigation = docType === "pdf" || docType === "epub";
  // AudiobookViewer resolves native/mobile media sources independently. Once
  // the document identity is known, don't let DocumentViewer's hydration gate
  // hide that player behind a permanent "Loading document..." state.
  const canRenderAudioViewer = renderEditionPlayer;
  const isTextReader = docType === "pdf" || docType === "epub" || docType === "markdown" || docType === "html";
  const retainDocumentView = displayedDocumentId === currentDocument.id &&
    isTextReader && !renderEditionPlayer && !recordingSession;
  const isReaderActive = isDocumentView && isTabActive;
  const studyTrailControls = !embedded && isTabActive && tabId && hasStudyTrailControls
    ? <StudyTrailControls tabId={tabId} />
    : null;

  return (
    <div
      ref={containerRef}
      {...tourAnchor("readerRoot")}
      tabIndex={-1}
      className="flex flex-col h-full min-h-0 overflow-hidden focus:outline-none"
    >
      {/* Toolbar */}
      {/* Toolbar */}
      {!embedded && !isFullscreen && !(isMobileTouch && docType === "epub" && viewMode === "document") && (
        isMobileTouch ? (
          /* Mobile Compact Toolbar */
          <div className="flex items-center justify-between gap-2 py-2 safe-x-pad bg-card border-b border-border min-h-[56px] relative animate-in fade-in slide-in-from-top-2 duration-200">
            {/* Left: Back button and Title */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                onClick={handleBack}
                className="p-2 rounded-md hover:bg-muted transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
                title={t("viewer.backToDocuments")}
              >
                <CaretLeft className="w-5 h-5 text-foreground" />
              </button>
              <InlineDocumentTitle
                title={currentDocument.title}
                onSave={renameDocument}
                renameLabel={t("viewer.renameDocument")}
                inputLabel={t("viewer.documentTitle")}
                className="text-sm"
              />
              {currentDocument.progressPercent !== undefined && currentDocument.progressPercent > 0 && (
                <span className="text-[10px] text-muted-foreground bg-blue-500/10 text-blue-600 px-1.5 py-0.5 rounded font-medium flex-shrink-0">
                  {Math.round(currentDocument.progressPercent)}%
                </span>
              )}
            </div>

            {/* Right: Search, Extract, and More menu */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {!showSearch && studyTrailControls}
              {showSearch ? (
                <div className="absolute inset-x-0 inset-y-0 bg-card z-50 flex items-center gap-2 p-2">
                  <input
                    ref={searchInputRef}
                    type="text"
                    placeholder={t("viewer.searchInDocument")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSearch(e.shiftKey ? "prev" : "next");
                      } else if (e.key === "Escape") {
                        closeViewerSearch();
                      }
                    }}
                    className="flex-1 px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary min-h-[36px]"
                    autoFocus
                  />
                  {normalizedViewerSearchQuery && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleSearch("prev")}
                        disabled={!viewerSearchState.available || viewerSearchState.totalMatches <= 0}
                        className="p-2 hover:bg-muted rounded-md transition-colors disabled:opacity-40 min-w-[36px] min-h-[36px] flex items-center justify-center"
                      >
                        <CaretLeft className="w-4 h-4 text-muted-foreground" />
                      </button>
                      <button
                        onClick={() => handleSearch("next")}
                        disabled={!viewerSearchState.available || viewerSearchState.totalMatches <= 0}
                        className="p-2 hover:bg-muted rounded-md transition-colors disabled:opacity-40 min-w-[36px] min-h-[36px] flex items-center justify-center"
                      >
                        <CaretRight className="w-4 h-4 text-muted-foreground" />
                      </button>
                    </div>
                  )}
                  <button
                    onClick={closeViewerSearch}
                    className="p-2 hover:bg-muted rounded-md transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                  >
                    <X className="w-4 h-4 text-muted-foreground" />
                  </button>
                </div>
              ) : (
                viewerSearchSupported && (
                  <button
                    onClick={() => {
                      setShowSearch(true);
                      requestAnimationFrame(() => {
                        searchInputRef.current?.focus();
                      });
                    }}
                    className="p-2 rounded-md hover:bg-muted transition-colors text-muted-foreground"
                    title={t("viewer.searchInDocumentShortcut")}
                  >
                    <MagnifyingGlass className="w-4 h-4" />
                  </button>
                )
              )}

              <button
                onClick={openExtractDialog}
                className="p-2 rounded-md hover:bg-muted transition-colors text-primary flex-shrink-0"
                title={t("viewer.createExtract")}
                data-extract-button="true"
              >
                <Lightbulb className="w-4 h-4" />
              </button>

              <button
                onClick={() => { setViewMode(viewMode === "extracts" ? "document" : "extracts"); emitUserInteraction("reader.tool-selected"); }}
                className={cn(
                  "p-2 rounded-md transition-colors flex-shrink-0",
                  viewMode === "extracts" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
                )}
                title={t("viewer.viewExtracts")}
              >
                <List className="w-4 h-4" />
              </button>

              <button
                onClick={() =>
                  setFlashcardStudioSeed({
                    key: `manual-${Date.now()}`,
                    documentId: currentDocument.id,
                    resetDraftCards: false,
                    autoEditDraft: false,
                  })
                }
                className="p-2 rounded-md hover:bg-muted transition-colors text-muted-foreground flex-shrink-0"
                title={t("flashcardStudio.title")}
                aria-label={t("flashcardStudio.title")}
              >
                <CardsThree className="w-4 h-4" />
              </button>

              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className={cn(
                  "p-2 rounded-md transition-colors",
                  isMobileMenuOpen ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted"
                )}
                title="More actions"
              >
                <Gear className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile More Actions Popover */}
            {isMobileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/20 backdrop-blur-xs animate-in fade-in duration-200"
                  onClick={() => setIsMobileMenuOpen(false)}
                />
                <div className="absolute top-full right-2 mt-2 w-72 bg-popover border border-border rounded-xl shadow-xl z-50 p-4 space-y-4 animate-in fade-in zoom-in-95 duration-100 max-h-[80vh] overflow-y-auto">
                  <div className="flex items-center justify-between pb-2 border-b border-border/60">
                    <span className="font-semibold text-sm text-foreground">Actions</span>
                    <button
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="p-1 rounded-md hover:bg-muted text-muted-foreground"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground font-medium">Document Priority</span>
                    <ReaderPriorityChip
                      doc={currentDocument}
                      onOpenPopup={() => void priorityPopup.open([currentDocument.id], [currentDocument])}
                      className="w-full justify-center"
                    />
                  </div>

                  {docType === "pdf" && (
                    <button type="button" className="md-state md-focus-ring flex min-h-12 w-full items-center gap-2 rounded-md px-2 text-sm"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        openPdfAnnotations(isPdfSelectionContext(selectionContext)
                          && isValidPdfSelection(selectedText, selectionContext)
                          ? { content: selectedText, context: selectionContext }
                          : undefined);
                      }}>
                      <Highlighter className="h-4 w-4" aria-hidden="true" />
                      {t("viewer.pdfAnnotations")}
                    </button>
                  )}

                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground font-medium">View Mode</span>
                    <div className="flex items-center w-full bg-muted rounded-md p-1">
                      <button
                        onClick={() => {
                          setViewMode("document");
                          setIsMobileMenuOpen(false);
                        }}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors",
                          viewMode === "document"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <TextT className="w-3.5 h-3.5" />
                        <span>Document</span>
                      </button>
                      <button
                        onClick={() => {
                          setViewMode("extracts");
                          setIsMobileMenuOpen(false);
                        }}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors",
                          viewMode === "extracts"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <List className="w-3.5 h-3.5" />
                        <span>Extracts</span>
                      </button>
                      <button
                        onClick={() => {
                          setViewMode("cards");
                          setIsMobileMenuOpen(false);
                        }}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors",
                          viewMode === "cards"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Brain className="w-3.5 h-3.5" />
                        <span>Cards</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between py-1.5 border-t border-border/40">
                    <span className="text-xs text-muted-foreground font-medium">Share document</span>
                    <button
                      onClick={() => {
                        handleShare();
                        setIsMobileMenuOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-foreground px-3 py-1.5 bg-muted rounded-md border border-border"
                    >
                      <ShareNetwork className="w-3.5 h-3.5" />
                      <span>Share Link</span>
                    </button>
                  </div>

                  {askSheetMobile && (
                    <div className="flex items-center justify-between py-1.5 border-t border-border/40">
                      <span className="text-xs text-muted-foreground font-medium">
                        {t("askSheet.askAboutPage")}
                      </span>
                      <button
                        onClick={() => {
                          handleAskAboutPage();
                          setIsMobileMenuOpen(false);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs text-foreground px-3 py-1.5 bg-muted rounded-md border border-border"
                      >
                        <Question className="w-3.5 h-3.5" />
                        <span>{t("askSheet.ask")}</span>
                      </button>
                    </div>
                  )}

                  {docType === "pdf" && (
                    <div className="space-y-2 pt-2 border-t border-border/40">
                      <span className="text-xs text-muted-foreground font-medium block">PDF Controls</span>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-foreground">Extract text layer (OCR)</span>
                        <button
                          onClick={() => {
                            handleConvertToHtml();
                            setIsMobileMenuOpen(false);
                          }}
                          disabled={isOcrConverting}
                          className="p-1.5 rounded-md bg-muted border border-border text-foreground hover:bg-muted/80 disabled:opacity-50"
                        >
                          {isOcrConverting ? (
                            <CircleNotch className="w-4 h-4 animate-spin" />
                          ) : (
                            <FileCode className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      {ocrResult && viewMode === "document" && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-foreground">View Mode</span>
                          <div className="flex items-center bg-muted rounded-md p-0.5">
                            <button
                              onClick={() => {
                                if (pdfViewMode === "ocr-html") {
                                  setRestoreState({
                                    docId: documentId,
                                    pageNumber,
                                    scale,
                                    zoomMode,
                                    updatedAt: Date.now(),
                                  });
                                  setRestoreRequestId((prev) => prev + 1);
                                }
                                setPdfViewMode("pdf");
                              }}
                              className={cn(
                                "px-2 py-1 text-[10px] rounded transition-colors",
                                pdfViewMode === "pdf" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                              )}
                            >
                              PDF
                            </button>
                            <button
                              onClick={() => setPdfViewMode("ocr-html")}
                              className={cn(
                                "px-2 py-1 text-[10px] rounded transition-colors",
                                pdfViewMode === "ocr-html" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                              )}
                            >
                              HTML
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {canUseEditPalette && (
                    <div className="flex items-center justify-between py-1.5 border-t border-border/40">
                      <span className="text-xs text-muted-foreground font-medium">Edit Mode</span>
                      <button
                        onClick={() => {
                          setIsPaletteMode((prev) => !prev);
                          setIsMobileMenuOpen(false);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs text-foreground px-3 py-1.5 bg-muted rounded-md border border-border"
                      >
                        <SidebarSimple className="w-3.5 h-3.5" />
                        <span>{isPaletteMode ? "Reader" : "Palette"}</span>
                      </button>
                    </div>
                  )}

                  {((docType === "pdf" && pdfViewMode === "pdf") || docType === "markdown") && viewMode === "document" && (
                    <div className="space-y-2 pt-2 border-t border-border/40">
                      <span className="text-xs text-muted-foreground font-medium block">Zoom / Width</span>
                      <div className="flex items-center justify-center gap-3">
                        <button
                          onClick={handleZoomOut}
                          className="p-1.5 rounded bg-muted hover:bg-muted/80 text-foreground"
                        >
                          <MagnifyingGlassMinus className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-semibold min-w-[40px] text-center">
                          {docType === "pdf" ? `${Math.round(scale * 100)}%` : `${markdownWidthCh}ch`}
                        </span>
                        <button
                          onClick={handleZoomIn}
                          className="p-1.5 rounded bg-muted hover:bg-muted/80 text-foreground"
                        >
                          <MagnifyingGlassPlus className="w-4 h-4" />
                        </button>
                        <button
                          onClick={handleResetZoom}
                          className="p-1.5 rounded bg-muted hover:bg-muted/80 text-foreground"
                        >
                          <ArrowClockwise className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between py-1.5 border-t border-border/40">
                    <span className="text-xs text-muted-foreground font-medium">Fullscreen</span>
                    <button
                      onClick={() => {
                        toggleFullscreen();
                        setIsMobileMenuOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-foreground px-3 py-1.5 bg-muted rounded-md border border-border"
                    >
                      <CornersOut className="w-3.5 h-3.5" />
                      <span>Focus Mode</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-card p-2 sm:p-4 border-b border-border">
        <div className="flex min-w-0 max-w-full flex-[1_1_32rem] items-center gap-2 overflow-x-auto">
          <button
            onClick={handleBack}
            className="p-2 rounded-md hover:bg-muted transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
            title={t("viewer.backToDocuments")}
          >
            <CaretLeft className="w-5 h-5" />
          </button>
          <div className="hidden sm:block h-6 w-px bg-border" />
          <InlineDocumentTitle
            title={currentDocument.title}
            onSave={renameDocument}
            renameLabel={t("viewer.renameDocument")}
            inputLabel={t("viewer.documentTitle")}
            className="max-w-[120px] text-sm sm:max-w-[200px] md:max-w-md md:text-base"
          />
          <span className="hidden sm:inline text-xs text-muted-foreground bg-muted px-2 py-1 rounded">
            {docType.toUpperCase()}
          </span>
          {/* Ephemeral Thread Save Action */}
          {currentDocument.metadata?.xThread && currentDocument.id.startsWith("x-thread-") && (
            <button
              onClick={async () => {
                try {
                  const saved = await documentsApi.importTwitterThread(currentDocument.filePath);
                  useDocumentStore.getState().updateDocumentOptimistic(currentDocument.id, { id: saved.id });
                  toast.success("Saved to Documents", "Thread saved to your library");
                } catch (err) {
                  toast.error("Save failed", err instanceof Error ? err.message : "Unknown error");
                }
              }}
              className="px-2 py-1 text-xs font-medium bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors flex items-center gap-1"
              title="Save this thread to your permanent documents"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Save to Library</span>
            </button>
          )}
          {/* Compact progress indicator */}
          {currentDocument.progressPercent !== undefined && currentDocument.progressPercent > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-muted-foreground bg-blue-500/10 text-blue-600 px-2 py-1 rounded">
              <div className="w-12 h-1.5 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${currentDocument.progressPercent}%` }}
                />
              </div>
              {Math.round(currentDocument.progressPercent)}%
            </span>
          )}
          
          {/* Priority Control */}
          <ReaderPriorityChip
            doc={currentDocument}
            onOpenPopup={() => void priorityPopup.open([currentDocument.id], [currentDocument])}
          />

          {/* The same Item Statistics view the Queue offers, including the
              time accrued in this reading session up to its last heartbeat. */}
          <ItemStatsButton
            itemType="document"
            itemId={currentDocument.id}
            title={currentDocument.title}
            iconOnly
            className="hidden sm:inline-flex"
          />

          {/* Interactive due date / reschedule control */}
          {stopHost.legacyAllowed && <DueDateRescheduleControl
            documentId={currentDocument.id}
            nextReadingDate={currentDocument.nextReadingDate}
          />}

          {/* Interval modifier indicator */}
          {stopHost.legacyAllowed && currentDocument.intervalModifier != null && currentDocument.intervalModifier !== 1.0 && (
            <span className="hidden sm:inline text-[10px] font-medium px-2 py-1 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400">
              {currentDocument.intervalModifier.toFixed(1)}x
            </span>
          )}

          <div className="hidden sm:block h-6 w-px bg-border mx-1" />

          {/* View Mode Toggle */}
          <div className="flex flex-shrink-0 items-center bg-muted rounded-md p-1">
            <button
              onClick={() => { if (viewMode !== "document") { setViewMode("document"); emitUserInteraction("reader.tool-selected"); } } }
              className={cn(
                "p-2 rounded-md transition-colors",
                viewMode === "document"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title={t("viewer.viewDocument")}
            >
              <TextT className="w-4 h-4" />
            </button>
            <button
              onClick={() => { if (viewMode !== "extracts") { setViewMode("extracts"); emitUserInteraction("reader.tool-selected"); } } }
              className={cn(
                "p-2 rounded-md transition-colors",
                viewMode === "extracts"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title={t("viewer.viewExtracts")}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => { if (viewMode !== "cards") { setViewMode("cards"); emitUserInteraction("reader.tool-selected"); } } }
              className={cn(
                "p-2 rounded-md transition-colors",
                viewMode === "cards"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title={t("viewer.viewLearningCards")}
            >
              <Brain className="w-4 h-4" />
            </button>
          </div>

          {/* Extract Mode Toggle */}
          {viewMode === "document" && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => { setIsExtractMode((prev) => !prev); emitUserInteraction("reader.tool-selected"); }}
                className={cn(
                  "p-2 rounded-md transition-colors",
                  isExtractMode
                    ? "bg-amber-500/15 text-amber-600 ring-1 ring-amber-500/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
                title={isExtractMode ? "Exit extract mode" : "Enter extract mode (auto-extract selections)"}
              >
                <Highlighter className="w-4 h-4" />
              </button>
              {isExtractMode && (
                <span className="hidden sm:inline text-[10px] font-semibold text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded">
                  EXTRACT
                </span>
              )}
              {(settings.studyMode?.showEntryPoints ?? true) && (onEnterStudyMode || onExitStudyMode) && (
                <button
                  type="button"
                  onClick={() => {
                    if (studyModeOpen) {
                      onExitStudyMode?.();
                    } else {
                      onEnterStudyMode?.({ selectionText: activeExtractSelection || null });
                    }
                  }}
                  className={cn(
                    "px-2 py-1 rounded-md text-xs font-medium transition-colors flex items-center gap-1",
                    studyModeOpen
                      ? "bg-primary/15 text-primary ring-1 ring-primary/30"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                  title={studyModeOpen ? "Exit Study Mode" : "Study this document (Optional Study Mode)"}
                  aria-pressed={studyModeOpen}
                  data-testid="reader-study-mode-toggle"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Study</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex min-w-0 max-w-full flex-[1_1_24rem] flex-wrap items-center justify-end gap-1 overflow-x-auto pr-1 sm:gap-2 sm:pr-0">
          {studyTrailControls}
          {/* Search */}
          {showSearch ? (
            <div className="flex items-center gap-2 bg-muted rounded-md p-1">
              <input
                ref={searchInputRef}
                type="text"
                placeholder={t("viewer.searchInDocument")}
                aria-label={t("viewer.searchInDocument")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSearch(e.shiftKey ? "prev" : "next");
                  } else if (e.key === "Escape") {
                    closeViewerSearch();
                  }
                }}
                className="flex-1 md:flex-none px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary md:w-64 min-h-[36px]"
                autoFocus
              />
              {normalizedViewerSearchQuery ? (
                <>
                  <div className="hidden sm:flex items-center gap-1 text-xs text-muted-foreground px-2">
                    {!viewerSearchState.available && viewerSearchState.unavailableReason ? (
                      <span className="max-w-[220px] truncate">{viewerSearchState.unavailableReason}</span>
                    ) : viewerSearchState.totalMatches > 0 ? (
                      <span>{viewerSearchState.activeMatchIndex + 1} / {viewerSearchState.totalMatches}</span>
                    ) : (
                      <span>0 matches</span>
                    )}
                  </div>
                  <button
                    onClick={() => handleSearch("prev")}
                    disabled={!viewerSearchState.available || viewerSearchState.totalMatches <= 0}
                    className="p-2 hover:bg-background rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed min-w-[36px] min-h-[36px] flex items-center justify-center"
                    title="Previous match"
                  >
                    <CaretLeft className="w-4 h-4 text-muted-foreground" />
                  </button>
                  <button
                    onClick={() => handleSearch("next")}
                    disabled={!viewerSearchState.available || viewerSearchState.totalMatches <= 0}
                    className="p-2 hover:bg-background rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed min-w-[36px] min-h-[36px] flex items-center justify-center"
                    title="Next match"
                  >
                    <CaretRight className="w-4 h-4 text-muted-foreground" />
                  </button>
                </>
              ) : null}
              <button
                onClick={closeViewerSearch}
                className="p-2 hover:bg-background rounded-md transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                if (!viewerSearchSupported) return;
                setShowSearch(true);
                requestAnimationFrame(() => {
                  searchInputRef.current?.focus();
                });
              }}
              disabled={!viewerSearchSupported}
              className="flex-shrink-0 p-2 rounded-md hover:bg-muted transition-colors text-muted-foreground"
              title={t("viewer.searchInDocumentShortcut")}
            >
              <MagnifyingGlass className="w-4 h-4" />
            </button>
          )}

          {/* Create Extract Button (manual) */}
          <button
            onClick={openExtractDialog}
            className="flex-shrink-0 p-2 rounded-md hover:bg-muted transition-colors text-primary"
            title={t("viewer.createExtract")}
            data-extract-button="true"
            {...tourAnchor("readerExtractAction")}
          >
            <Lightbulb className="w-4 h-4" />
          </button>

          {docType === "pdf" && (
            <button type="button" className="md-state md-focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted-foreground"
              aria-label={t("viewer.pdfAnnotations")} title={t("viewer.pdfAnnotations")}
              onClick={() => openPdfAnnotations(isPdfSelectionContext(selectionContext)
                && isValidPdfSelection(selectedText, selectionContext)
                ? { content: selectedText, context: selectionContext }
                : undefined)}>
              <Highlighter className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {/* Extracts View Mode Toggle (desktop) */}
          <button
            onClick={() => { setViewMode(viewMode === "extracts" ? "document" : "extracts"); emitUserInteraction("reader.tool-selected"); }}
            className={cn(
              "flex-shrink-0 p-2 rounded-md transition-colors",
              viewMode === "extracts" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
            )}
            title={t("viewer.viewExtracts")}
          >
            <List className="w-4 h-4" />
          </button>

          {/* Flashcard Studio Button */}
          <button
            onClick={() =>
              setFlashcardStudioSeed({
                key: `manual-${Date.now()}`,
                documentId: currentDocument.id,
                resetDraftCards: false,
                autoEditDraft: false,
              })
            }
            className="flex-shrink-0 p-2 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            title={t("flashcardStudio.title")}
            aria-label={t("flashcardStudio.title")}
          >
            <CardsThree className="w-4 h-4" />
          </button>

          {/* Share Button */}
          <button
            onClick={handleShare}
            className="flex-shrink-0 p-2 rounded-md hover:bg-muted transition-colors relative"
            title={t("viewer.shareDocumentLink")}
          >
            <ShareNetwork className="w-4 h-4" />
          </button>

          {/* Convert to HTML Button (PDF only) */}
          {docType === "pdf" && (
            <button
              onClick={handleConvertToHtml}
              disabled={isOcrConverting}
              className={cn(
                "flex-shrink-0 p-2 rounded-md transition-colors relative",
                isOcrConverting
                  ? "bg-muted text-muted-foreground cursor-wait"
                  : "hover:bg-muted text-muted-foreground hover:text-foreground"
              )}
              title={t("viewer.ocrToHtml")}
            >
              {isOcrConverting ? (
                <CircleNotch className="w-4 h-4 animate-spin" />
              ) : (
                <FileCode className="w-4 h-4" />
              )}
            </button>
          )}

          {/* PDF / OCR HTML Toggle */}
          {docType === "pdf" && ocrResult && viewMode === "document" && (
            <div className="flex flex-shrink-0 items-center bg-muted rounded-md p-1">
              <button
                onClick={() => {
                  if (pdfViewMode === "ocr-html") {
                    setRestoreState({
                      docId: documentId,
                      pageNumber,
                      scale,
                      zoomMode,
                      updatedAt: Date.now(),
                    });
                    setRestoreRequestId((prev) => prev + 1);
                  }
                  setPdfViewMode("pdf");
                }}
                className={cn(
                  "px-2 py-1 text-xs rounded-md transition-colors",
                  pdfViewMode === "pdf"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title={t("viewer.viewPdf")}
              >
                PDF
              </button>
              <button
                onClick={() => setPdfViewMode("ocr-html")}
                className={cn(
                  "px-2 py-1 text-xs rounded-md transition-colors",
                  pdfViewMode === "ocr-html"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title={t("viewer.viewOcrHtml")}
              >
                HTML
              </button>
            </div>
          )}

          {canUseEditPalette && (
            <div className="flex flex-shrink-0 items-center bg-muted rounded-md p-1 sm:mr-2">
              <button
                onClick={() => setIsPaletteMode((prev) => !prev)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                  isPaletteMode
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title={isPaletteMode ? "Return to reader" : "Open edit palette"}
              >
                <SidebarSimple className="w-4 h-4" />
                {isPaletteMode ? "Reader" : "Palette"}
              </button>
            </div>
          )}

          {/* Back to flashcard (reader opened from review) */}
          {reviewReturn && flashcardReturnTab && (
            <button
              onClick={returnToFlashcard}
              className="flex flex-shrink-0 items-center gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors min-h-[36px]"
              title={t("review.source.backToCard")}
            >
              <ArrowCounterClockwise className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t("review.source.backToCard")}</span>
            </button>
          )}

          {/* Markdown Width Controls */}
          {docType === "markdown" && viewMode === "document" && !isPaletteMode && (
            <div className="flex items-center bg-muted rounded-md p-1">
              <button
                onClick={handleNarrowMarkdown}
                className="p-2 rounded-md hover:bg-background transition-colors"
                title={t("viewer.narrowTextWidth")}
                disabled={markdownWidthCh <= MARKDOWN_MIN_WIDTH_CH}
              >
                <MagnifyingGlassMinus className="w-4 h-4" />
              </button>
              <span className="text-xs text-muted-foreground min-w-[54px] text-center">
                {markdownWidthCh}ch
              </span>
              <button
                onClick={handleWidenMarkdown}
                className="p-2 rounded-md hover:bg-background transition-colors"
                title={t("viewer.widenTextWidth")}
                disabled={markdownWidthCh >= MARKDOWN_MAX_WIDTH_CH}
              >
                <MagnifyingGlassPlus className="w-4 h-4" />
              </button>
              <button
                onClick={handleResetMarkdownWidth}
                className="p-2 rounded-md hover:bg-background transition-colors"
                title={t("viewer.resetTextWidth")}
              >
                <ArrowClockwise className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Queue Navigation Controls */}
          {viewMode === "document" && queueNav.totalDocuments > 0 && (
            <QueueNavigationControls
              currentDocumentIndex={queueNav.currentDocumentIndex}
              totalDocuments={queueNav.totalDocuments}
              hasMoreChunks={queueNav.canGoToNextChunk}
              onPreviousDocument={queueNav.goToPreviousDocument}
              onNextDocument={queueNav.goToNextDocument}
              onNextChunk={queueNav.goToNextChunk}
            />
          )}

          {/* Page Navigation and Zoom */}
          {hasPageNavigation && docType !== "pdf" && viewMode === "document" && (
            <>
              <div className="h-6 w-px bg-border mx-2" />

              <button
                onClick={handleZoomOut}
                className="p-2 rounded-md hover:bg-muted transition-colors"
                title={t("viewer.zoomOut")}
              >
                <MagnifyingGlassMinus className="w-4 h-4" />
              </button>

              <span className="text-sm text-muted-foreground min-w-[50px] text-center">
                {Math.round(scale * 100)}%
              </span>

              <button
                onClick={handleZoomIn}
                className="p-2 rounded-md hover:bg-muted transition-colors"
                title={t("viewer.zoomIn")}
              >
                <MagnifyingGlassPlus className="w-4 h-4" />
              </button>

              <button
                onClick={handleResetZoom}
                className="p-2 rounded-md hover:bg-muted transition-colors"
                title={t("viewer.resetView")}
              >
                <ArrowClockwise className="w-4 h-4" />
              </button>

              <div className="h-6 w-px bg-border mx-2" />

              {/* Fullscreen Toggle */}
              <button
                onClick={toggleFullscreen}
                className={cn(
                  "p-2 rounded-md transition-colors",
                  isFullscreen
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-muted text-muted-foreground"
                )}
                title={isFullscreen ? t("viewer.exitFullscreen") : t("viewer.enterFullscreen")}
              >
                {isFullscreen ? <CornersIn className="w-4 h-4" /> : <CornersOut className="w-4 h-4" />}
              </button>
            </>
          )}
          </div>
        </div>
        )
      )}

      <div className={cn("flex min-h-0 min-w-0 flex-1", {
        "flex-col": readingControlsPosition === "top",
        "flex-col-reverse": readingControlsPosition === "bottom",
        "flex-row": readingControlsPosition === "left",
        "flex-row-reverse": readingControlsPosition === "right",
      })}>
      {(readingStopSession || readingStopUnavailable) && isDocumentView && (
        <div
          ref={onReadingControlsDock}
          data-reading-controls-dock
          data-edge={readingControlsPosition}
          className={cn(
            // Keep the dock above the floating passage-scoring status (z-30),
            // but below modals and actionable selection menus.
            isMobileTouch
              ? "contents"
              : cn(
                  "relative z-[35] min-w-0 shrink-0 overflow-auto overscroll-contain border-border bg-background px-2 py-1 text-sm",
                  readingControlsPosition === "top" && "max-h-[45%] border-b",
                  readingControlsPosition === "bottom" && "max-h-[45%] border-t pb-[max(0.25rem,env(safe-area-inset-bottom))]",
                  readingControlsPosition === "left" && "w-[min(10rem,36%)] border-r pl-[max(0.5rem,env(safe-area-inset-left))]",
                  readingControlsPosition === "right" && "w-[min(10rem,36%)] border-l pr-[max(0.5rem,env(safe-area-inset-right))]",
                ),
          )}
        >
          {readingStopSession ? <ReadingStopActions key={documentId} {...readingStopSession}
            compact={isMobileTouch}
            onOpenPriority={onPriorityShortcut ?? (() => {
              if (currentDocument) void priorityPopup.open([currentDocument.id], [currentDocument]);
            })}
            vertical={readingControlsPosition === "left" || readingControlsPosition === "right"}
            commit={(requestId, action) => readingStopSession.commit(requestId, action, () => {
              if (!isReaderActive || currentDocument?.id !== documentId) return null;
              if (docType === "youtube" || docType === "video" || renderEditionPlayer) {
                const legacyPosition = currentDocument as { positionJson?: unknown; position_json?: unknown };
                return videoReadingCheckpoint(
                  documentId,
                  videoStopSampleRef.current,
                  initialJump?.kind === "youtube" || initialJump?.kind === "audio" || initialJump?.kind === "video"
                    ? initialJump.timeSeconds
                    : readingResumeSeconds,
                  legacyPosition.positionJson ?? legacyPosition.position_json,
                );
              }
              if (docType === "epub") {
                const cfi = epubReadingCfiRef.current?.();
                return cfi ? cfiPosition(cfi) : null;
              }
              const snapshot = captureScrollState() ?? lastScrollStateRef.current;
              return snapshot ? getUnifiedPositionForDocument(docType, snapshot) ?? null : null;
            })} /> : <ReadingStopUnavailable onRetry={stopHost.refresh} />}
        </div>
      )}
      {/* Content Area */}
      <div className="flex-1 min-h-0 min-w-0 flex relative">
      <div className="relative flex min-w-0 flex-1">
      {/* Keep the reader laid out so PDF offsets and EPUB pagination survive the switch. */}
      <div
        data-document-content="true"
        inert={!isDocumentView}
        className={cn(
          "flex-1 bg-muted/30 relative min-h-0",
          !isDocumentView && "invisible",
          isExtractMode && viewMode === "document" && "cursor-crosshair",
          // Avoid nested scrolling when a child viewer owns its own internal scroll
          // containers.  PDFs restore against their own scroll element; YouTube has
          // transcript/chat panes.  Markdown/HTML/EPUB each have their own scroll
          // container — nested overflow-auto on the parent breaks text selection on
          // Windows (WebView2) because the parent scroll handler captures the
          // mouse-drag selection gesture.
          (
            (docType === "pdf" && !(pdfViewMode === "ocr-html" && ocrResult))
            || docType === "youtube"
            || docType === "markdown"
            || docType === "html"
            || docType === "epub"
          )
            ? "overflow-hidden"
            : "overflow-auto"
        )}
        role="region"
        aria-label="Document content"
        onClick={(e) => {
          // Toggle controls/fullscreen on click/tap if not clicking interactive elements
          const isMobile = window.matchMedia("(max-width: 768px)").matches;
          if (isMobile && !(e.target as HTMLElement).closest('button, input, textarea, a, .interactive, [data-extract-button]')) {
            // For EPUB and YouTube, the viewer handles its own taps. For PDF/others, we handle it here.
            if (docType !== 'epub' && docType !== 'youtube') {
              toggleFullscreen();
            }
          }
        }}
      >
        {/* Floating "Listen from here" control (task 4.2): visible only when a
            ready Audio Edition exists for this text document. The audio start
            position is approximated from the current scroll percent. */}
        {!renderEditionPlayer && hasReadyEdition && viewMode === "document" && (
          <div className="absolute bottom-4 right-4 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                openEditionPlayer(
                  Math.max(
                    0,
                    Math.round(
                      ((lastScrollStateRef.current?.scrollPercent ??
                        currentDocument?.currentScrollPercent ??
                        0) /
                        100) *
                        readyEditionInfo.totalDurationSec
                    )
                  )
                )
              }
              className="flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground pl-3 pr-4 py-2 text-xs font-semibold shadow-lg hover:opacity-90 transition-opacity"
              aria-label="Listen from here with the audio edition"
              title="Listen from here (Audio Edition)"
            >
              <Headphones className="w-4 h-4" />
              Listen from here
            </button>
          </div>
        )}
        {(isDocumentView || retainDocumentView) && (isPaletteMode && canUseEditPalette ? (
          <EditableContentPalette
            title={currentDocument.title}
            badge={docType === "epub" ? "EPUB Palette" : docType === "html" ? "Document Palette" : "Markdown Palette"}
            content={docType === "html" ? (currentDocument.content || htmlContent || "") : (currentDocument.content || "")}
            contentKind={docType === "html" ? "html" : "markdown"}
            sourceUrl={currentDocument.filePath?.startsWith("http") ? currentDocument.filePath : undefined}
            placeholder={docType === "epub"
              ? "Edit the extracted EPUB text here. This is a working text layer, not a full EPUB package editor."
              : "Edit the document text here..."}
            emptyPreviewMessage="The live preview will appear here as you edit."
            onSave={({ content }) => saveEditableDocumentContent(content)}
            onSelectionChange={(text) => updateSelection(text, undefined)}
          />
        ) : recordingSession ? (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-full">
                <CircleNotch className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            }
          >
            <LearningStudio
              documentId={currentDocument.id}
              session={recordingSession}
              initialSeekTimeSec={initialJump?.kind === "audio" || initialJump?.kind === "video" ? initialJump.timeSeconds : undefined}
              initialTranscriptSegmentId={initialJump?.kind === "audio" || initialJump?.kind === "video" ? initialJump.segmentId : undefined}
              onBack={handleBack}
            />
          </Suspense>
        ) : isLoading && !canRenderAudioViewer ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-muted-foreground">{t("viewer.loadingDocument")}</div>
          </div>
        ) : docType === "pdf" && (fileData || pdfUrl || useNativePdfRange) ? (
          pdfViewMode === "ocr-html" && ocrResult ? (
            ocrResult.format === "html" ? (
              <div ref={htmlViewerContainerRef} data-html-viewer="true" className="h-full w-full overflow-hidden bg-background relative">
                {/* Floating settings toggle */}
                <button
                  onClick={() => setShowHtmlSettings(!showHtmlSettings)}
                  className="absolute top-3 right-3 z-30 p-2 bg-card border border-border rounded-lg shadow-md hover:shadow-lg transition-all"
                  title={t("viewer.fontSizeSettings")}
                >
                  <Gear className="w-4 h-4 text-foreground" />
                </button>

                {/* Settings panel */}
                <div
                  className={cn(
                    "absolute top-3 right-14 z-30 bg-card border border-border rounded-lg shadow-lg transition-all",
                    showHtmlSettings ? "opacity-100" : "opacity-0 pointer-events-none",
                  )}
                >
                  <div className="p-3 space-y-3 min-w-[200px]">
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-1">{t("viewer.fontSize")}</div>
                      <div className="flex items-center gap-2">
                        <button onClick={decreaseHtmlFontSize} className="p-1 rounded hover:bg-muted transition-colors" title={t("viewer.decreaseFontSize")}>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
                        </button>
                        <span className="text-sm font-medium min-w-[50px] text-center">{htmlSettings.fontSize}px</span>
                        <button onClick={increaseHtmlFontSize} className="p-1 rounded hover:bg-muted transition-colors" title={t("viewer.increaseFontSize")}>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        </button>
                      </div>
                      <button onClick={resetHtmlFontSize} className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors mt-1">
                        {t("viewer.reset")}
                      </button>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-1">{t("viewer.lineHeight")}</div>
                      <div className="flex items-center gap-2">
                        <input type="range" min="1.2" max="2.2" step="0.1" value={htmlSettings.lineHeight} onChange={(e) => updateHtmlSettings({ lineHeight: parseFloat(e.target.value) })} aria-label={t("viewer.lineHeight")} className="flex-1" />
                        <span className="text-xs text-muted-foreground min-w-[32px] text-right">{htmlSettings.lineHeight.toFixed(1)}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-1">{t("viewer.font")}</div>
                      <div className="flex gap-1">
                        {(["serif", "sans-serif", "monospace"] as const).map((family) => (
                          <button
                            key={family}
                            onClick={() => updateHtmlSettings({ fontFamily: family })}
                            className={cn("px-2 py-1 text-xs rounded transition-colors", htmlSettings.fontFamily === family ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/80")}
                          >
                            {family === "serif" ? t("viewer.serif") : family === "sans-serif" ? t("viewer.sans") : t("viewer.mono")}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <iframe
                  title={`${currentDocument.title} HTML`}
                  ref={setIframeRef}
                  className="h-full w-full border-0"
                  sandbox="allow-same-origin"
                  srcDoc={ocrHtmlForDisplay}
                  onMouseUp={handleIframeMouseUp}
                  onLoad={() => {
                    setHtmlFrameLoadSequence((sequence) => sequence + 1);
                    const loadedFrame = iframeRef.current;
                    injectHtmlViewerStyles();
                    attachHtmlIframeContextMenuListener();
                    attachHtmlIframePointerActivityForwarder();
                    requestAnimationFrame(() => {
                      if (iframeRef.current === loadedFrame) {
                        setIsHtmlFrameReady(true);
                      }
                    });
                  }}
                />
              </div>
            ) : (
              <div
                className="reading-surface min-h-[500px]"
                onContextMenu={(e) => {
                  if (
                    selectionV2Ref.current &&
                    isMobileTouchRef.current &&
                    !isSecondaryContextMenuClick(e.nativeEvent)
                  ) return;
                  const text = window.getSelection()?.toString().trim();
                  if (!text) return;
                  e.preventDefault();
                  e.stopPropagation();
                  handleReaderContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    selectedText: text,
                    selectionContext: null,
                  });
                }}
              >
                <h1 className="reading-title">{currentDocument.title}</h1>
                <div ref={setOcrTextRoot} className="prose prose-sm max-w-none dark:prose-invert reading-prose">
                  {renderOcrPages()}
                </div>
              </div>
            )
          ) : (
          <PDFViewer
            documentId={currentDocument.id}
            clearSelectionRef={pdfClearSelectionRef}
            doc={currentDocument}
            fileData={fileData}
            fileUrl={pdfUrl}
            useNativeRange={useNativePdfRange}
            onTextLayerRootsChange={handlePdfTextLayersChange}
            onCanonicalPagesChange={setPdfCanonicalPages}
            onVimRuntimeChange={setPdfVimRuntime}
            onSelectionContextInvalidated={
              selectionV2
                ? (reason) => selectionControllerRef.current.invalidate(reason)
                : undefined
            }
            onContextMenu={handleReaderContextMenu}
            selectionPopupSuppressed={!isReaderActive || Boolean(contextMenuState?.visible)}
            isReaderActive={isReaderActive}
            pageNumber={pageNumber}
            scale={scale}
            zoomMode={zoomMode}
            onScaleChange={setScale}
            onZoomModeChange={setZoomMode}
            searchQuery={normalizedViewerSearchQuery}
            searchNavigationRequest={
              normalizedViewerSearchQuery
                ? {
                    requestId: viewerSearchNavRequest?.nonce ?? 0,
                    direction: viewerSearchNavRequest?.direction === "prev" ? "previous" : "next",
                    targetIndex: viewerSearchNavRequest?.targetIndex,
                  }
                : null
            }
            suppressAutoScroll={suppressPdfAutoScroll || isExtractDialogOpen}
            onPageChange={handlePageChange}
            onLoad={handleDocumentLoad}
            onPdfInfo={handlePdfInfo}
            onPagesRendered={() => setPagesRendered(true)}
            onScrollPositionChange={handleScrollPositionChange}
            navigationRequest={pdfNavigationRequest}
            parentOwnsRestoration
            onNavigationStart={() => cancelPdfRestoreAttempt("explicit-reader-navigation")}
            onInitialRestoreComplete={handleInitialRestoreComplete}
            onUserScrollDuringRestore={handleUserScrollDuringRestore}
            restoreState={restoreState}
            restoreRequestId={restoreRequestId}
            contextPageWindow={contextPageWindow}
            onTextWindowChange={handlePdfContextTextChange}
            onNavigationSettled={handleNavigationSettled}
            onSelectionChange={updateSelection}
            onTextSelectionCapabilityChange={setPdfTextSelectionCapability}
            onOcrExtractText={async (text, pageNum) => {
              await createInstantExtract({
                documentId: currentDocument.id,
                text,
                pageNumber: pageNum,
              });
            }}
            onSearchResultsChange={(state) => {
              reportViewerSearchState({
                supported: true,
                available: state.isSearchable && state.status !== "unavailable",
                totalMatches: state.totalMatches,
                activeMatchIndex: state.activeMatchIndex >= 0 ? state.activeMatchIndex : 0,
                unavailableReason:
                  state.status === "unavailable" || !state.isSearchable
                    ? "This PDF has no searchable text layer. Run OCR or extract text first."
                    : undefined,
              });
            }}
            persistedHighlights={persistedDocumentHighlights.pdfHighlights}
            onHighlightSelection={handlePdfHighlightSelection}
            onSelectionNote={(text, context) => openPdfAnnotations({ content: text, context, kind: "note" })}
            regionMarkupTool={pdfRegionTool?.documentId === documentId ? pdfRegionTool.kind : undefined}
            onCancelRegionMarkup={() => setPdfRegionTool(null)}
            onDrawRegionMarkup={(context) => openPdfAnnotations({
              content: "",
              context,
              kind: context.pdfMarkup?.kind,
            })}
            onHighlightSelectionWithDialog={(color, text, context) => {
              if (!canUsePdfSelectionAction({ selectedText: text, selectionContext: context })) {
                toast.info(t("viewer.selectPdfTextFirst"), t("viewer.dragAcrossPdfText"));
                return;
              }
              setSelectedText(text);
              setLastSelection(text);
              setSelectionContext(context);
              setInitialHighlightColor(toExtractDialogColor(color));
              setEditExtractFromToast(null);
              setIsExtractDialogOpen(true);
            }}
            highlightQuery={jumpHighlightQuery}
            highlightPageNumber={initialJump?.kind === "pdf" ? initialJump.pageNumber : undefined}
            highlightTextQuote={jumpTextQuote}
          />
          )
        ) : docType === "epub" && (fileData || epubUrl) ? (
          <EPUBViewer
            fileData={fileData}
            fileUrl={epubUrl}
            fileName={currentDocument.title}
            documentId={currentDocument.id}
            doc={currentDocument}
            onBack={handleBack}
            readingToolbarAction={isMobileTouch && !isFullscreen ? studyTrailControls : null}
            autoFocusContent={isReaderActive && !studyRequest}
            isReaderActive={isReaderActive}
            embedded={embedded}
            onLoad={(toc) => {
              setIsEpubLoaded(true);
              handleDocumentLoad(0, toc);
            }}
            onSelectionChange={updateSelection}
            onContextMenu={handleReaderContextMenu}
            onContextTextChange={handlePdfContextTextChange}
            onSpeechSectionsChange={handleEpubSpeechSectionsChange}
            onNavigationSettled={handleNavigationSettled}
            highlightQuery={jumpHighlightQuery}
            initialSearchMatchIndex={initialJump?.kind === "epub" ? initialJump.matchIndex : undefined}
            initialSearchTextQuote={initialJump?.kind === "epub" ? initialJump.textQuote : undefined}
            searchQuery={effectiveEpubSearchQuery}
            searchMatchIndex={initialJump?.kind === "epub" ? initialJump.matchIndex : viewerSearchState.activeMatchIndex}
            onSearchResultsChange={(results) => {
              reportViewerSearchState({
                supported: true,
                available: true,
                totalMatches: results.total,
                activeMatchIndex: results.activeIndex >= 0 ? results.activeIndex : 0,
                unavailableReason: undefined,
              });
            }}
            initialCfi={initialJump?.kind === "epub" ? initialJump.cfi || undefined : undefined}
            readingCfiRef={epubReadingCfiRef}
            persistedHighlights={persistedDocumentHighlights.epubHighlights}
            advanceChapterSignal={epubAdvanceSignal}
            onProgressChange={(percent) => {
              handleScrollPositionChange({
                pageNumber: 1,
                scrollTop: 0,
                scrollLeft: 0,
                scrollHeight: 0,
                clientHeight: 0,
                scrollPercent: percent,
              });
            }}
            onIframeWindowReady={setEpubIframeWindow}
            onImageOpen={openEmbeddedImage}
            onVimRuntimeChange={setEpubVimRuntime}
            selectionInteractionBridge={
              selectionV2
                ? {
                    register: (entry) =>
                      selectionControllerRef.current.registerContentDocument(entry),
                    invalidate: (reason) => selectionControllerRef.current.invalidate(reason),
                  }
                : undefined
            }
            passageContentBridge={
              settings.features.aiExtractWorthiness !== false
                ? {
                    invalidate: () => {
                      passageScoringRef.current?.noteActivity("reflow");
                    },
                    register: (entry) => {
                      const normalized: PassageContentDocumentEntry = {
                        doc: entry.doc,
                        win: entry.win,
                        offset: entry.offset,
                        buildSelectionContext: entry.buildSelectionContext,
                        spineIndex: entry.spineIndex,
                        spineHref: entry.spineHref,
                      };
                      passageContentEntriesRef.current = [
                        ...passageContentEntriesRef.current.filter(
                          (existing) => existing.doc !== entry.doc
                        ),
                        normalized,
                      ];
                      setPassageContentVersion((version) => version + 1);
                      return () => {
                        passageContentEntriesRef.current =
                          passageContentEntriesRef.current.filter(
                            (existing) => existing.doc !== entry.doc
                          );
                        setPassageContentVersion((version) => version + 1);
                      };
                    },
                  }
                : undefined
            }
          />
        ) : renderEditionPlayer ? (
          mediaError && !mediaSource ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center max-w-md px-4">
                <div className="text-6xl mb-4">🎧</div>
                <h3 className="text-xl font-semibold text-foreground mb-2">
                  {t("viewer.couldNotLoadAudiobook")}
                </h3>
                <p className="text-muted-foreground mb-4">
                  {mediaError}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("viewer.fileRemovedOrReimport")}
                </p>
                <button
                  type="button"
                  className="mt-2 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
                  onClick={() => currentDocument && void loadDocumentData(currentDocument)}
                >
                  Retry playback
                </button>
              </div>
            </div>
          ) : (
            <AudiobookViewer
              document={currentDocument}
              // AudiobookViewer resolves local sources itself (including the
              // mobile range-enabled media server). Do not hold the player
              // behind DocumentViewer's separate source-resolution request;
              // that request can be delayed during import and otherwise leaves
              // the tab stuck on the loading screen even though the player can
              // continue resolving its own source.
              fileContent={mediaSource?.src}
              remoteAudioUrl={(currentDocument.filePath.startsWith("http://") || currentDocument.filePath.startsWith("https://") || currentDocument.filePath.startsWith("data:")) ? currentDocument.filePath : undefined}
              // Recover the podcast episode id from metadata.source ("podcast:<id>")
              // so the transcript panel loads the podcast's Groq transcript (keyed by
              // episode id). Without this, AudiobookViewer sees a non-podcast audio
              // doc and shows the generic empty transcribe state.
              episodeId={(currentDocument.metadata?.source?.startsWith("podcast:"))
                ? currentDocument.metadata.source.slice("podcast:".length)
                : undefined}
              episodeTitle={currentDocument.title}
              initialSeekTime={initialJump?.kind === "audio" ? initialJump.timeSeconds : readingResumeSeconds}
              onTimeUpdate={(seconds) => { videoStopSampleRef.current = { documentId, seconds }; }}
              initialTranscriptSegmentId={initialJump?.kind === "audio" ? initialJump.segmentId : undefined}
              autoPlayOnOpen={Boolean(autoPlay && (!initialJump || initialJump.kind === "audio"))}
              onEpisodeEnded={onEnded}
              onBack={handleBack}
              hideTitleHeader={true}
              onAssistantSectionsChange={onMediaSectionsChange}
            />
          )
        ) : docType === "video" ? (
          mediaSource ? (
            <div className="flex h-full w-full flex-col bg-black">
              {focusedVideoBanner}
              <div className="min-h-0 flex-1">
                <LocalVideoPlayer
                  src={localVideoSource!}
                  documentId={currentDocument.id}
                  filePath={currentDocument.filePath}
                  title={currentDocument.title}
                  className="h-full w-full"
                  mediaType="video"
                  onEnded={onEnded}
                  initialSeekTime={
                    focusedVideoExtract?.start_time ??
                    (initialJump?.kind === "video" || initialJump?.kind === "audio"
                      ? initialJump.timeSeconds
                      : readingResumeSeconds)
                  }
                  initialEndTime={focusedVideoExtract?.end_time}
                  armedExtract={focusedVideoExtract}
                  initialTranscriptHighlightQuery={jumpHighlightQuery}
                  initialTranscriptSegmentId={
                    initialJump?.kind === "video" || initialJump?.kind === "audio"
                      ? initialJump.segmentId
                      : undefined
                  }
                  autoPlayOnOpen={
                    Boolean(focusedVideoExtract) ||
                    (!!autoPlay && (initialJump?.kind === "video" || initialJump?.kind === "audio"))
                  }
                  onVideoContextChange={(context) => {
                    if (context) videoStopSampleRef.current = { documentId, seconds: context.currentTime };
                    setVideoContext(context);
                  }}
                />
              </div>
            </div>
          ) : mediaError ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center max-w-md px-4">
                <div className="text-6xl mb-4">🎬</div>
                <h3 className="text-xl font-semibold text-foreground mb-2">
                  {t("viewer.couldNotLoadVideo")}
                </h3>
                <p className="text-muted-foreground mb-4">
                  {mediaError}
                </p>
                <button
                  onClick={() => {
                    if (currentDocument) {
                      lastLoadedDocumentIdRef.current = null;
                      void loadDocumentData(currentDocument);
                    }
                  }}
                  className="px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-xs font-medium hover:bg-primary/90 transition-colors inline-flex items-center gap-1.5 mb-4"
                >
                  <ArrowClockwise className="w-3.5 h-3.5" />
                  {t("selectionSheet.retry") || "Retry"}
                </button>
                <p className="text-sm text-muted-foreground">
                  {t("viewer.fileRemovedOrReimport")}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="text-6xl mb-4">🎬</div>
                <h3 className="text-xl font-semibold text-foreground mb-2">
                  {t("viewer.loadingVideo")}
                </h3>
                <p className="text-muted-foreground">
                  {t("viewer.pleaseWaitWhileVideoLoads")}
                </p>
              </div>
            </div>
          )
        ) : docType === "markdown" || (docType === "other" && Boolean(currentDocument.content)) ? (
          currentDocument.metadata?.structuredContent ? (
            // Imported NotebookLM structured artifact (mind-map / data-table):
            // render through the existing structured viewers rather than as
            // raw JSON text.
            <div className="h-full overflow-auto">
              <StructuredDocumentViewer
                content={currentDocument.metadata.structuredContent}
                title={currentDocument.title}
              />
            </div>
          ) : (
          <div
            className="reading-surface reading-surface-markdown relative min-h-full h-full overflow-x-hidden"
            style={{ "--reading-markdown-max-width": `${markdownWidthCh}ch` } as CSSProperties}
          >
            {embedded && (
              <div className="absolute top-3 right-3 z-20 flex items-center bg-card/85 backdrop-blur border border-border rounded-md p-1">
                <button
                  onClick={handleNarrowMarkdown}
                  className="p-1.5 rounded-md hover:bg-muted transition-colors"
                  title={t("viewer.narrowTextWidth")}
                  disabled={markdownWidthCh <= MARKDOWN_MIN_WIDTH_CH}
                >
                  <MagnifyingGlassMinus className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] text-muted-foreground min-w-[50px] text-center">
                  {markdownWidthCh}ch
                </span>
                <button
                  onClick={handleWidenMarkdown}
                  className="p-1.5 rounded-md hover:bg-muted transition-colors"
                  title={t("viewer.widenTextWidth")}
                  disabled={markdownWidthCh >= MARKDOWN_MAX_WIDTH_CH}
                >
                  <MagnifyingGlassPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <MarkdownViewer
              document={currentDocument}
              content={currentDocument.content}
              onContentRoot={setMarkdownStudyRoot}
              onImageOpen={openEmbeddedImage}
              initialScrollPercent={
                studyRequest && !studyRequest.coarse ? undefined :
                initialJump?.kind === "markdown" || initialJump?.kind === "text"
                  ? initialJump.scrollPercent
                  : currentDocument.currentScrollPercent
              }
              searchQuery={normalizedViewerSearchQuery}
              activeSearchMatchIndex={viewerSearchState.activeMatchIndex}
              onSearchResultsChange={(totalMatches, activeMatchIndex) => {
                reportViewerSearchState({
                  supported: true,
                  available: true,
                  totalMatches,
                  activeMatchIndex: activeMatchIndex,
                  unavailableReason: undefined,
                });
              }}
              highlightQuery={jumpHighlightQuery}
              initialSearchTextQuote={jumpTextQuote}
              highlights={persistedDocumentHighlights.markdownHighlights}
              onSelectionChange={updateSelection}
              onCreateFlashcard={(excerpt) => setFlashcardStudioSeed({
                key: `md-${currentDocument.id}-${Date.now()}`,
                documentId: currentDocument.id,
                excerpt,
                draftCardType: "qa",
                resetDraftCards: true,
                autoEditDraft: true,
              })}
              onContextMenu={handleReaderContextMenu}
              onScrollPositionChange={(scrollPercent) => {
                handleScrollPositionChange({
                  pageNumber: 1,
                  scrollTop: 0,
                  scrollLeft: 0,
                  scrollHeight: 0,
                  clientHeight: 0,
                  scrollPercent,
                });
              }}
            />
          </div>
          )
        ) : docType === "html" && isXThreadDocument(currentDocument) ? (
          <XThreadViewer
            document={currentDocument}
            onCreateFlashcard={(excerpt, provenance) =>
              setFlashcardStudioSeed({
                key: `x-${currentDocument.id}-${Date.now()}`,
                documentId: currentDocument.id,
                excerpt,
                draftCardType: "qa",
                resetDraftCards: true,
                autoEditDraft: true,
              })
            }
            onExtractCreated={() => loadExtracts(currentDocument.id)}
          />
        ) : docType === "html" ? (
          <div ref={htmlViewerContainerRef} data-html-viewer="true" className="h-full w-full overflow-hidden bg-background relative">
            {!isHtmlFrameReady && (
              <div
                className="absolute inset-0 z-20 flex items-center justify-center bg-background"
                aria-label="Preparing article"
              >
                <CircleNotch className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            )}

            {/* Floating settings toggle */}
            <button
              onClick={() => setShowHtmlSettings(!showHtmlSettings)}
              className="absolute top-3 right-3 z-30 p-2 bg-card border border-border rounded-lg shadow-md hover:shadow-lg transition-all"
              title={t("viewer.fontSizeSettings")}
            >
              <Gear className="w-4 h-4 text-foreground" />
            </button>

            {/* Settings panel */}
            <div
              className={cn(
                "absolute top-3 right-14 z-30 bg-card border border-border rounded-lg shadow-lg transition-all",
                showHtmlSettings ? "opacity-100" : "opacity-0 pointer-events-none",
              )}
            >
              <div className="p-3 space-y-3 min-w-[200px]">
                {/* Font size */}
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1">{t("viewer.fontSize")}</div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={decreaseHtmlFontSize}
                      className="p-1 rounded hover:bg-muted transition-colors"
                      title={t("viewer.decreaseFontSize")}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                      </svg>
                    </button>
                    <span className="text-sm font-medium min-w-[50px] text-center">{htmlSettings.fontSize}px</span>
                    <button
                      onClick={increaseHtmlFontSize}
                      className="p-1 rounded hover:bg-muted transition-colors"
                      title={t("viewer.increaseFontSize")}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                    </button>
                  </div>
                  <button
                    onClick={resetHtmlFontSize}
                    className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors mt-1"
                  >
                    {t("viewer.reset")}
                  </button>
                </div>

                {/* Line height */}
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1">{t("viewer.lineHeight")}</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="1.2"
                      max="2.2"
                      step="0.1"
                      value={htmlSettings.lineHeight}
                      onChange={(e) => updateHtmlSettings({ lineHeight: parseFloat(e.target.value) })}
                      aria-label={t("viewer.lineHeight")}
                      className="flex-1"
                    />
                    <span className="text-xs text-muted-foreground min-w-[32px] text-right">{htmlSettings.lineHeight.toFixed(1)}</span>
                  </div>
                </div>

                {/* Font family */}
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1">{t("viewer.font")}</div>
                  <div className="flex gap-1">
                    {(["serif", "sans-serif", "monospace"] as const).map((family) => (
                      <button
                        key={family}
                        onClick={() => updateHtmlSettings({ fontFamily: family })}
                        className={cn(
                          "px-2 py-1 text-xs rounded transition-colors",
                          htmlSettings.fontFamily === family
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted hover:bg-muted/80",
                        )}
                      >
                        {family === "serif" ? t("viewer.serif") : family === "sans-serif" ? t("viewer.sans") : t("viewer.mono")}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Explicit re-import repair for eligible web articles */}
                {reimportFromSourceEligible && (
                  <div className="pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={handleReimportFromSource}
                      disabled={isReimporting}
                      className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs rounded bg-muted hover:bg-muted/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      title={t("viewer.reimportFromSourceHint")}
                    >
                      {isReimporting ? (
                        <CircleNotch className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ArrowClockwise className="w-3.5 h-3.5" />
                      )}
                      {isReimporting ? t("viewer.reimporting") : t("viewer.reimportFromSource")}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {htmlReaderClassification.kind === "capture-failed" ? (
              /* FR-15 recovery notice: the URL was preserved even though the
                 capture failed — retry re-runs the pipeline in place, open
                 original escapes to the platform browser. */
              <div className="reading-surface flex h-full items-center justify-center p-8">
                <div className="max-w-md text-center">
                  <WarningCircle className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-medium text-foreground">
                    {t("captureFailed.title")}
                  </p>
                  {currentDocument.filePath?.startsWith("http") && (
                    <p className="mt-2 break-all text-xs text-muted-foreground">
                      {currentDocument.filePath}
                    </p>
                  )}
                  <div className="mt-5 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleReimportFromSource}
                      disabled={isReimporting || !reimportFromSourceEligible}
                      className="flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs text-primary-foreground disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {isReimporting ? (
                        <CircleNotch className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowClockwise className="h-3.5 w-3.5" />
                      )}
                      {isReimporting ? t("viewer.reimporting") : t("common.retry")}
                    </button>
                    {currentDocument.filePath?.startsWith("http") && (
                      <button
                        type="button"
                        onClick={() => void openExternal(currentDocument.filePath!)}
                        className="rounded bg-muted px-3 py-1.5 text-xs hover:bg-muted/80 transition-colors"
                      >
                        {t("webImport.openOriginal")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
            <iframe
              key={`${currentDocument.id}:${htmlFrameRevision}`}
              title={currentDocument.title}
              ref={setIframeRef}
              className="h-full w-full border-0"
              sandbox="allow-same-origin"
              srcDoc={htmlForDisplay}
              onMouseUp={handleIframeMouseUp}
              onLoad={() => {
                const loadedFrame = iframeRef.current;
                setHtmlFrameLoadSequence((sequence) => sequence + 1);
                injectHtmlViewerStyles();
                attachHtmlIframeContextMenuListener();
                attachHtmlIframePointerActivityForwarder();
                scrollHtmlFrameToInitialHit();
                // Restore saved scroll position (skip if initialJump already scrolled)
                const pending = htmlRestorationPendingRef.current;
                const waitForScrollRestore = Boolean(pending && !initialJump && !studyRequest);
                if (pending && !initialJump && !studyRequest) {
                  // Wait a short delay to ensure injected styles are reflowed by the browser,
                  // avoiding scroll clamping issues on unrendered/unexpanded document.
                  setTimeout(() => {
                    try {
                      if (useStudyTrail.getState().tabId === tabId) return;
                      const win = iframeRef.current?.contentWindow;
                      const doc = iframeRef.current?.contentDocument;
                      if (win && doc) {
                        const el = doc.scrollingElement || doc.documentElement;
                        // Prioritize scrollPercent for layout-resilience and unified position support
                        if (pending.scrollPercent !== null && pending.scrollPercent !== undefined && pending.scrollPercent > 0) {
                          const scrollHeight = el?.scrollHeight ?? 0;
                          const clientHeight = el?.clientHeight ?? win.innerHeight ?? 0;
                          const maxScroll = Math.max(0, scrollHeight - clientHeight);
                          const targetScroll = (pending.scrollPercent / 100) * maxScroll;
                          win.scrollTo(pending.scrollLeft ?? 0, targetScroll);
                        } else if (pending.scrollTop !== null && pending.scrollTop !== undefined) {
                          win.scrollTo(pending.scrollLeft ?? 0, pending.scrollTop);
                        }
                      }
                    } catch (e) {
                      console.warn("Failed to restore scroll position in iframe:", e);
                    }
                  }, 150);
                }
                htmlRestorationPendingRef.current = null;
                restorationInProgressRef.current = false;

                // Keep the opaque preparation layer in place until the
                // injected theme has painted (and any pending scroll restore
                // has run), so source-page colors never flash on screen.
                const reveal = () => {
                  requestAnimationFrame(() => {
                    if (iframeRef.current === loadedFrame) {
                      setIsHtmlFrameReady(true);
                    }
                  });
                };
                if (waitForScrollRestore) {
                  setTimeout(reveal, 180);
                } else {
                  requestAnimationFrame(reveal);
                }
              }}
            />
            )}
          </div>
        ) : docType === "youtube" ? (
          <div className="flex h-full min-h-0 flex-col overflow-hidden">
            {focusedVideoBanner}
            <div className="min-h-0 flex-1">
            <YouTubeViewer
              videoId={
                extractYouTubeVideoId(currentDocument.filePath || "") ??
                extractYouTubeVideoId(currentDocument.metadata?.url || "") ??
                extractYouTubeVideoId(currentDocument.metadata?.originalUrl || "") ??
                extractYouTubeVideoId(currentDocument.content || "") ??
                ""
              }
              documentId={currentDocument.id}
              title={currentDocument.title}
              armedExtract={focusedVideoExtract}
              initialEndTime={focusedVideoExtract?.end_time}
              onLoad={handleYouTubeLoad}
              initialSeekTime={focusedVideoExtract?.start_time ?? (initialJump?.kind === "youtube" ? initialJump.timeSeconds : readingResumeSeconds)}
              transcriptSearchQuery={normalizedViewerSearchQuery}
              activeTranscriptMatchIndex={viewerSearchState.activeMatchIndex}
              onTranscriptSearchStateChange={(state) => {
                reportViewerSearchState({
                  supported: true,
                  available: state.available,
                  totalMatches: state.totalMatches,
                  activeMatchIndex: state.activeMatchIndex >= 0 ? state.activeMatchIndex : 0,
                  unavailableReason: state.available ? undefined : "Transcript search is unavailable for this video.",
                });
              }}
              initialTranscriptHighlightQuery={jumpHighlightQuery}
              initialTranscriptSegmentId={initialJump?.kind === "youtube" ? initialJump.segmentId : undefined}
              autoPlayOnOpen={Boolean(focusedVideoExtract) || (!!autoPlay && initialJump?.kind === "youtube")}
              compactOnMobile={embedded}
              onEnded={onEnded}
              onArchive={() => {
                onArchive?.();
                // Reload the reading Queue for the tab the user lands back on,
                // through the shared, mode-aware chokepoint so it re-issues the
                // ACTIVE filter mode's query (not a raw loadQueue()).
                reloadForCurrentMode();
                const currentTab = tabs.find(t => t.data?.documentId === documentId);
                if (currentTab) {
                  closeTab(currentTab.id);
                }
              }}
              onTranscriptStatusChange={(transcriptStatus) => setVideoContext((previous) => ({
                ...previous, videoId: extractYouTubeVideoId(currentDocument.filePath) ?? "", title: currentDocument.title, transcriptStatus,
                ...(transcriptStatus === "loading" ? { transcript: undefined } : {}),
              }))}
              onTranscriptLoad={(segments) => {
                const transcriptText = segments.map(s => `[${formatTime(s.start)}] ${s.text}`).join("\n");
                setVideoContext(prev => ({
                  ...prev,
                  videoId: extractYouTubeVideoId(currentDocument.filePath) ?? "",
                  title: currentDocument.title,
                  transcript: transcriptText,
                }));
              }}
              onTimeUpdate={(time) => {
                videoStopSampleRef.current = { documentId, seconds: time };
                setVideoContext(prev => prev ? { ...prev, currentTime: time } : null);
              }}
              onSelectionChange={(text) => {
                onSelectionChange?.(text);
              }}
            />
          </div>
          </div>
        ) : docType === "image" ? (
          <ImageViewer
            documentId={currentDocument.id}
            title={currentDocument.title}
            filePath={currentDocument.filePath}
          />
        ) : (
          <div className="flex items-center justify-center h-full">
            <div className="text-center max-w-md px-4">
              <div className="text-6xl mb-4">📄</div>
              <h3 className="text-xl font-semibold text-foreground mb-2">
                {t("viewer.previewNotAvailable")}
              </h3>
              <p className="text-muted-foreground mb-4">
                {t("viewer.documentTypePreviewComingSoon", { type: docType })}
                {docType !== "epub" && currentDocument.filePath?.endsWith(".epub") && " (fileType was empty, inferred from extension)"}
              </p>
              {docType === "epub" && !fileData && !epubUrl && (
                <>
                  <p className="text-sm text-orange-500 mb-4">
                    {t("viewer.epubDetectedButNotLoaded")}
                  </p>
                  {mediaError && (
                    <div className="mb-4 space-y-2">
                      <p className="text-sm text-destructive">
                        {mediaError}
                      </p>
                      <button
                        onClick={() => {
                          if (currentDocument) {
                            lastLoadedDocumentIdRef.current = null;
                            void loadDocumentData(currentDocument);
                          }
                        }}
                        className="px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-xs font-medium hover:bg-primary/90 transition-colors inline-flex items-center gap-1.5"
                      >
                        <ArrowClockwise className="w-3.5 h-3.5" />
                        {t("selectionSheet.retry") || "Retry"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ))}

        {/* Orb Rating Buttons - right side of viewer */}
        {!shouldHideRatingOrbs && viewMode === "document" && docType !== "pdf" && docType !== "youtube" && docType !== "audio" && isDocumentInQueue && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-3 pointer-events-auto z-40">
            {!hasDocumentHistory ? (
              <RatingOrb
                onPointerDown={() => emitInteractionFeedback("queue.orb-pressed", { orbType: "good" }, { interactionId: `queue:orb-press:good:${Date.now()}`, origin: "user" })}
                onClick={() => handleRating(3)}
                action="good" title={t("queueScroll.markAsReadGood")}
              >
                <CheckCircle className="w-7 h-7" />
              </RatingOrb>
            ) : (
              <>
                <RatingOrb
                  onPointerDown={() => emitInteractionFeedback("queue.orb-pressed", { orbType: "again" }, { interactionId: `queue:orb-press:again:${Date.now()}`, origin: "user" })}
                  onClick={() => handleRating(1)}
                  action="again" title={t("queueScroll.againTitle")}
                >
                  <WarningCircle className="w-6 h-6" />
                </RatingOrb>

                <RatingOrb
                  onPointerDown={() => emitInteractionFeedback("queue.orb-pressed", { orbType: "hard" }, { interactionId: `queue:orb-press:hard:${Date.now()}`, origin: "user" })}
                  onClick={() => handleRating(2)}
                  action="hard" title={t("queueScroll.hardTitle")}
                >
                  <Star className="w-6 h-6" />
                </RatingOrb>

                <RatingOrb
                  onPointerDown={() => emitInteractionFeedback("queue.orb-pressed", { orbType: "good" }, { interactionId: `queue:orb-press:good:${Date.now()}`, origin: "user" })}
                  onClick={() => handleRating(3)}
                  action="good" title={t("queueScroll.goodTitle")}
                >
                  <CheckCircle className="w-6 h-6" />
                </RatingOrb>

                <RatingOrb
                  onPointerDown={() => emitInteractionFeedback("queue.orb-pressed", { orbType: "easy" }, { interactionId: `queue:orb-press:easy:${Date.now()}`, origin: "user" })}
                  onClick={() => handleRating(4)}
                  action="easy" title={t("queueScroll.easyTitle")}
                >
                  <Sparkle className="w-6 h-6" />
                </RatingOrb>

                {/* Dismiss */}
                <RatingOrb
                  onPointerDown={() => emitInteractionFeedback("queue.orb-pressed", { orbType: "dismiss" }, { interactionId: `queue:orb-press:dismiss:${Date.now()}`, origin: "user" })}
                  onClick={handleDismiss}
                  action="dismiss" title={t("queueScroll.dismissTitle")}
                >
                  <EyeSlash className="w-6 h-6" />
                </RatingOrb>
              </>
            )}
          </div>
        )}

        {/* Document Minimap - VS Code style */}
        {isDocumentView && isTextReader && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2 z-30 opacity-50 hover:opacity-100 transition-opacity">
            <DocumentMinimap
              segments={minimapSegments}
              currentPosition={minimapPosition}
              totalHeight={300}
              onSegmentClick={(position) => {
                // Navigate to position in document.
                if (docType === "html") {
                  const frame = iframeRef.current;
                  const win = frame?.contentWindow;
                  const doc = frame?.contentDocument;
                  if (win && doc) {
                    const el = doc.scrollingElement || doc.documentElement || doc.body;
                    const maxScroll = Math.max(0, el.scrollHeight - win.innerHeight);
                    win.scrollTo(0, position * maxScroll);
                  }
                  return;
                }

                const container = getDocumentScrollContainer();
                if (container) {
                  const targetScroll = position * Math.max(0, container.scrollHeight - container.clientHeight);
                  container.scrollTo({ top: targetScroll, behavior: "smooth" });
                }
              }}
            />
          </div>
        )}

        {isReaderActive && isTextReader && (
          <ReaderTTSControls
            ref={ttsHandleRef}
            text={readerContextText}
            sections={speechSections}
            documentId={documentId}
            documentLanguage={currentDocument?.metadata?.language}
            resolveViewportAnchor={resolveReaderViewportAnchor}
            resolvePositionAnchor={resolveReaderPositionAnchor}
            cfiToEpubAnchor={docType === "epub" ? resolveEpubCfiToAnchor : undefined}
            sectionContainers={
              docType === "epub"
                ? epubSectionContainers
                : docType === "pdf"
                  ? pdfSectionContainers
                  : null
            }
            onComplete={handleTTSComplete}
            autoAdvance={true}
            docType={docType === "pdf" ? "pdf" : docType === "epub" ? "epub" : "scroll"}
            startPosition={{
              pageNumber: docType === "pdf" || docType === "epub" ? pageNumber : null,
              scrollPercent: docType !== "pdf" && docType !== "epub"
                ? (lastScrollStateRef.current?.scrollPercent ?? currentDocument?.currentScrollPercent ?? 0)
                : docType === "epub"
                  ? currentDocument?.currentScrollPercent ?? 0
                  : null,
            }}
            onChunkChange={handleTTSChunkChange}
            chunkLevelHighlight={!readingOcr && pdfChunkLevelHighlight}
            highlightContainer={highlightContainer}
            className={cn(
              "absolute z-40",
              embedded ? "bottom-3 left-3 right-3" : "bottom-4 left-1/2 -translate-x-1/2"
            )}
          />
        )}
      </div>
      {viewMode === "extracts" && (
        <div {...tourAnchor("readerExtractsPanel")} className="absolute inset-0 overflow-auto bg-background p-6">
          <ExtractsList
            documentId={currentDocument.id}
            documentTitle={currentDocument.title}
            focusedExtractId={focusedExtractId}
            sourceContext={extractSourceContext}
            onBackToSource={extractSourceContext ? () => setViewMode("document") : undefined}
            onResumeQueue={extractSourceContext?.queueType === "queue-scroll" && queueScrollTab ? resumeQueueFromExtract : undefined}
          />
        </div>
      )}
      {viewMode === "cards" && (
        <div className="absolute inset-0 overflow-auto bg-background p-6">
          <LearningCardsList documentId={currentDocument.id} />
        </div>
      )}
      </div>
      {!embedded && !studyModeOpen && isTabActive && tabId && hasStudyTrailControls && (
        <GuidedReadingPanel
          tabId={tabId}
          isMobile={isMobileTouch}
          onOpenNotes={() => setViewMode("extracts")}
        />
      )}
      </div>

      </div>

      {/* Floating Action Button for Extract Creation. On mobile the actions
          sheet covers this, so it would only duplicate the "Create extract" row. */}
      {/* V2 touch: the anchored pill bar owns selection actions — the legacy
          floating extract button (which appears straight off the selection
          event, mid-gesture) stays desktop-only until the flag is removed. */}
      {!studyModeOpen &&
        !(selectionV2 && isMobileTouch) &&
        activeExtractSelection &&
        viewMode === "document" &&
        !mobileSheetOpen && (
        <div
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-[70] pointer-events-auto animate-in slide-in-from-bottom-4 duration-200"
          data-extract-button="true"
        >
          <div className="flex items-center gap-2 rounded-2xl border border-border/70 bg-background/92 p-2 shadow-2xl backdrop-blur-md">
            <button
              onClick={(e) => {
                if (e.shiftKey) {
                  openExtractDialog();
                } else {
                  createInstantExtract({
                    documentId,
                    text: activeExtractSelection,
                    pageNumber: computeExtractPageNumber({
                      selectionContext,
                      viewerPageNumber: pageNumber,
                      scrollPercent: lastScrollStateRef.current?.scrollPercent,
                      totalPages,
                      isEpubDoc: docType === "epub",
                    }),
                    selectionContext: selectionContext ?? undefined,
                  });
                  dismissSelectionAfterExtract();
                }
              }}
              className="group flex items-center gap-3 rounded-xl bg-primary px-4 py-3 text-primary-foreground shadow-lg ring-1 ring-primary/20 transition-all min-h-[52px] text-sm font-semibold hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 active:translate-y-0"
              title={t("viewer.createExtractFromSelection")}
              aria-label={t("viewer.createExtractFromSelectionChars", { count: activeExtractSelection.length })}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground/14 transition-colors group-hover:bg-primary-foreground/20">
                <Lightbulb className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="flex flex-col items-start leading-tight">
                <span>{t("viewer.createExtract")}</span>
                <span className="text-[11px] font-medium text-primary-foreground/80">
                  {t("extracts.selectedText")}
                </span>
              </span>
              <span className="rounded-full bg-primary-foreground/14 px-2.5 py-1 text-xs font-semibold text-primary-foreground">
                {activeExtractSelection.length}
              </span>
            </button>
            <button
              onClick={handleDictionaryLookup}
              disabled={isDictionaryLoading}
              className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-3 text-foreground shadow-sm transition-colors min-h-[52px] hover:bg-muted disabled:opacity-60"
              title={t("viewer.lookupDictionaryThesaurus")}
            >
              <Translate className="w-4 h-4" />
              <span className="text-xs">{isDictionaryLoading ? t("viewer.lookingUp") : t("viewer.lookup")}</span>
            </button>
          </div>
        </div>
      )}

      {dictionaryResult && (
        <div
          data-dictionary-popup="true"
          className="fixed bottom-[7.5rem] md:bottom-24 right-4 md:right-6 z-[72] w-[min(420px,calc(100vw-2rem))] rounded-lg border border-border bg-card p-3 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">{dictionaryResult.word}</p>
              {dictionaryResult.definitions[0] && (
                <p className="mt-1 text-xs text-muted-foreground">{dictionaryResult.definitions[0]}</p>
              )}
              {dictionaryResult.synonyms.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {t("viewer.synonyms", { synonyms: dictionaryResult.synonyms.slice(0, 5).join(", ") })}
                </p>
              )}
            </div>
            <button
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setDictionaryResult(null)}
            >
              {t("viewer.close")}
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              className="rounded bg-primary px-2.5 py-1.5 text-xs text-primary-foreground"
              onClick={async () => {
                await createLearningItem({
                  item_type: "flashcard",
                  question: `Define: ${dictionaryResult.word}`,
                  answer: dictionaryResult.definitions[0] || dictionaryResult.synonyms.join(", "),
                  allow_duplicate: true,
                });
                emitUserInteraction("reader.annotation-saved");
                toast.success(t("viewer.vocabularyCardCreated"));
                setDictionaryResult(null);
              }}
            >
              {t("viewer.createVocabularyCard")}
            </button>
          </div>
        </div>
      )}

      {/* V2: compact anchored action bar for settled touch selections —
          the user's most-used actions. No scrim; if it appears while the user
          is still deciding, touching a handle again instantly hides it. The
          full menu sheet is opened deliberately via ⋯. */}
      {marketingCaptureRegion && createPortal(
        <span
          data-showcase-region="select-passage"
          aria-hidden="true"
          className="pointer-events-none fixed z-[9997] block"
          style={marketingCaptureRegion}
        />,
        document.body,
      )}
      <SelectionActionBar
        placement={
          marketingCapturePlacement ?? (
            selectionV2Active &&
            selectionController.phase === "ready" &&
            !contextMenuState?.visible
              ? selectionController.placement
              : null
          )
        }
        onAction={handleSelectionBarAction}
        onOverflow={handleSelectionBarOverflow}
        onDismiss={() => selectionController.dismiss({ suppressCurrentText: true })}
        aiAvailable={captureReader?.selection ? true : aiAvailability.available}
        canReadAloud={isDocumentView && isTextReader}
        onMeasure={selectionController.registerBarSize}
        readerContainerRef={containerRef}
        showLearnThis={Boolean(captureReader?.selection && !captureCardPreview)}
        onLearnThis={openMarketingLearnThis}
        prioritySlider={currentDocument ? resolveDisplaySlider(currentDocument) : undefined}
        priorityExplicitlySet={Boolean(currentDocument?.priorityExplicitlySet ?? true)}
        parentTitle={currentDocument?.title}
        onNudgePriority={(nextSlider) => {
          if (!currentDocument) return;
          void dispatchPriorityCommit({ kind: "document", id: currentDocument.id }, nextSlider);
        }}
        onOpenSocraticMargin={() => setIsSocraticMarginOpen(true)}
        onWorkThrough={currentDocument ? () => {
          const passage = selectionController.readySelection?.text?.trim() || window.getSelection()?.toString().trim() || selectionController.readySelection?.passage;
          if(passage?.trim()) setVisualSelection({documentId:currentDocument.id,passage});
        } : undefined}
        onChainedCloze={() => {
          const text = activeExtractSelection?.trim() || window.getSelection()?.toString().trim() || "";
          if (!text || !documentId) return;
          const sel = window.getSelection();
          const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
          void createChainedClozeFromSelection({
            documentId,
            text,
            scrollContainer: containerRef.current,
            range,
            parentPrioritySlider: currentDocument ? resolveDisplaySlider(currentDocument) : undefined,
          });
          selectionController.dismiss({ suppressCurrentText: true });
        }}
      />

      {/* Mobile AskSheet (mobile-ask-sheet-library-qa): bottom-sheet composer
          + docked answer cards. Mobile-gated inside AskSheet; the flag gates
          the entry points above. */}
      <AskSheet
        open={askSheetOpen}
        onClose={() => {
          setAskSheetOpen(false);
          setAskSheetRequest(null);
        }}
        request={askSheetRequest}
      />

      {/* Mobile: bottom sheet of actions for the current text selection. */}
      <SelectionActionsSheet
        open={mobileSheetOpen}
        text={
          aiSheetRequest?.text ||
          (selectionV2 ? selectionController.readySelection?.text : mobileSheetSource) ||
          mobileSheetText
        }
        passage={
          aiSheetRequest?.passage ||
          (selectionV2 ? selectionController.readySelection?.passage : mobileSelection.passage)
        }
        initialAction={aiSheetRequest?.action}
        operationId={selectionV2 ? selectionController.capturedAction?.operationId : undefined}
        onSettled={
          selectionV2
            ? (operationId, outcome) =>
                selectionControllerRef.current.notifyActionSettled(operationId, outcome)
            : undefined
        }
        onClose={() => {
          setAiSheetRequest(null);
          if (selectionV2) {
            // Machine-driven dismissal: suppress this exact selection's text
            // (the native selection survives on Android) and drop the
            // anchored bar. A running/result phase is only here because the
            // user closed it — abort happens in the sheet's own unmount.
            selectionControllerRef.current.dismiss({ suppressCurrentText: true });
          } else {
            // Remember this exact selection as dismissed. On Android the native
            // selection survives dismissal (clearing it programmatically wedges
            // the WebView), so without this guard the next touchend re-surfaces
            // the same selection and the sheet snaps open again.
            if (activeSelectionKeyRef.current) {
              dismissedSelectionKeyRef.current = activeSelectionKeyRef.current;
              dismissedSelectionAtRef.current = Date.now();
            }
          }
          setMobileSelection({ text: "", passage: "", position: { x: 0, y: 0 }, showButton: false });
          clearTextSelection();
        }}
        onCreateExtract={() => handleMobileExtract()}
        onCreateExtractFromResult={(resultText) => handleMobileExtract(resultText)}
        learnThis={{
          documentId: currentDocument?.id,
          documentTitle: currentDocument?.title,
          selectionContext: selectionContext ?? undefined,
        }}
      />

      {/* "Learn this" proposal preview (desktop context menu entry, task 2.3) */}
      <LearnThisProposalSheet
        open={!!learnThisRequest}
        text={learnThisRequest?.text ?? ""}
        passage={learnThisRequest?.passage ?? ""}
        documentId={currentDocument?.id}
        documentTitle={currentDocument?.title}
        selectionContext={selectionContext ?? undefined}
        extractId={learnThisRequest?.extractId}
        staticCandidates={learnThisRequest?.staticCandidates}
        staticProvenance={learnThisRequest?.staticProvenance}
        onClose={() => setLearnThisRequest(null)}
      />

      {/* "Keep this question" promotion: the same preview flow, seeded with
          the promoted recall question as a static pre-accepted candidate. */}
      {recallPromotion && (
        <LearnThisProposalSheet
          open
          text={recallPromotion.question}
          passage={recallPromotion.passage}
          documentId={currentDocument?.id}
          documentTitle={currentDocument?.title}
          staticCandidates={[
            {
              question: recallPromotion.question,
              answer: recallPromotion.expectedAnswer,
              cardType: "qa" as const,
              conceptKeys: recallPromotion.conceptKeys,
            },
          ]}
          staticProvenance={{ provider: "recall-question", modelClass: "fast" }}
          onClose={() => setRecallPromotion(null)}
        />
      )}

      {/* Active-recall prompt card (Phase 4, task 5.5): a sibling overlay —
          never a modal — so the reader's position is untouched. */}
      <RecallPromptOverlay
        open={recallPrompts.phase !== "idle"}
        prompt={recallPrompts.prompt}
        phase={recallPrompts.phase}
        assessment={recallPrompts.assessment}
        assessmentError={recallPrompts.assessmentError}
        onSubmitAnswer={(answer) => void recallPrompts.submitAnswer(answer)}
        onDismiss={() => recallPrompts.dismiss()}
        onNotToday={recallPrompts.notToday}
        onKeep={() => {
          const promoted = recallPrompts.keepQuestion();
          if (promoted) {
            setRecallPromotion({
              question: promoted.question,
              expectedAnswer: promoted.expectedAnswer,
              conceptKeys: promoted.conceptKeys,
              passage: promoted.passage,
            });
          }
        }}
      />

      {/* Create Extract Dialog */}
      <CreateExtractDialog
        documentId={currentDocument.id}
        selectedText={activeExtractSelection}
        pageNumber={computeExtractPageNumber({
          selectionContext,
          viewerPageNumber: pageNumber,
          scrollPercent: lastScrollStateRef.current?.scrollPercent,
          totalPages,
          isEpubDoc: docType === "epub",
        })}
        selectionContext={selectionContext}
        initialHighlightColor={initialHighlightColor}
        isOpen={isExtractDialogOpen}
        onClose={() => {
          setIsExtractDialogOpen(false);
          dismissSelectionAfterExtract();
        }}
        onCreate={handleExtractCreated}
      />

      {/* Passage suggestion → the same extract editor, opened with the exact
          anchored source text. No synthetic DOM selection is fabricated. */}
      <CreateExtractDialog
        documentId={currentDocument.id}
        selectedText={passageExtractRequest?.text ?? ""}
        pageNumber={passageExtractRequest?.pageNumber}
        selectionContext={passageExtractRequest?.selectionContext ?? null}
        isOpen={Boolean(passageExtractRequest)}
        onClose={() => setPassageExtractRequest(null)}
        onCreate={() => {
          setPassageExtractRequest(null);
          loadExtracts(currentDocument.id);
        }}
      />

      {/* Edit Extract Dialog (opened from toast "Edit" action) */}
      {editExtractFromToast && (
        <EditExtractDialog
          extract={editExtractFromToast}
          isOpen={isEditExtractDialogOpen}
          onClose={() => {
            setIsEditExtractDialogOpen(false);
            setEditExtractFromToast(null);
          }}
          onUpdate={(extract) => {
            setIsEditExtractDialogOpen(false);
            setEditExtractFromToast(null);
            loadExtracts(extract.document_id);
          }}
        />
      )}

      {/* Floating Fullscreen Control Bar (visible on hover in fullscreen mode) */}
      {isFullscreen && (
        <div className="fixed top-0 left-0 right-0 z-50 group">
          {/* Semi-transparent trigger area */}
          <div className="h-8 bg-transparent hover:bg-black/20 transition-colors">
            {/* Control bar that appears on hover */}
            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-2 py-2">
              <button
                onClick={toggleFullscreen}
                className="flex items-center gap-2 px-4 py-2 bg-background/95 backdrop-blur-sm border border-border rounded-lg shadow-lg hover:bg-background transition-colors"
                title={t("viewer.exitFullscreen")}
              >
                <CornersIn className="w-4 h-4 text-foreground" />
                <span className="text-sm font-medium text-foreground">{t("viewer.exitFullscreenShort")}</span>
                <span className="text-xs text-muted-foreground ml-2">{t("viewer.pressF11OrEsc")}</span>
              </button>
              {studyTrailControls}
              {GLOBAL_AUDIO_PLAYBACK_ENABLED && <FullscreenAudioChromeButton label={t("audio.player")} />}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Floating Fullscreen Button (when not in fullscreen) */}
      {!isFullscreen && !isTauri() && (
        <button
          onClick={toggleFullscreen}
          className="fixed bottom-[calc(80px+var(--shell-audio-player-height,0px)+env(safe-area-inset-bottom,0px))] right-4 z-40 md:hidden"
          title={t("viewer.enterFullscreen")}
          aria-label={t("viewer.enterFullscreenMode")}
        >
          <div className="flex items-center justify-center w-12 h-12 bg-card/95 backdrop-blur-sm border border-border rounded-full shadow-lg hover:bg-card active:scale-95 transition-all">
            <CornersOut className="w-5 h-5 text-foreground" />
          </div>
        </button>
      )}

      {translationSelection && translationSelection.documentId === documentId && tabContextIsActive && (
        <TranslationSuspense fallback={null}><SelectionTranslationDialog selection={translationSelection} onClose={() => setTranslationSelection(null)} /></TranslationSuspense>
      )}

      {/* Text selection context menu (EPUB/HTML/Markdown viewers and PDF
          selections — native, reflow, and OCR-HTML surfaces all feed
          contextMenuState) */}
      {pdfAnnotationsRequest?.documentId === documentId && isReaderActive && (
        <PdfAnnotationsPanel
          request={pdfAnnotationsRequest}
          annotations={pdfAnnotations}
          onClose={() => setPdfAnnotationsRequest(null)}
          onPersist={reconcilePdfAnnotation}
          onNavigate={goToPdfAnnotation}
          onCloze={(entry) => {
            setPdfAnnotationsRequest(null);
            setFlashcardStudioSeed({
              key: `annotation-cloze-${entry.id}-${Date.now()}`,
              documentId,
              extractId: entry.id,
              excerpt: entry.content,
              draftCardType: "cloze",
              resetDraftCards: true,
              autoEditDraft: true,
            });
          }}
          onBeginRegion={(kind) => {
            setPdfAnnotationsRequest(null);
            setPdfRegionTool({ documentId, kind });
            setPdfViewMode("pdf");
            setViewMode("document");
            setPdfNavigationRequest((prev) => ({ id: (prev?.id ?? 0) + 1, pageNumber, original: true }));
          }}
        />
      )}
      <AnnotationRemovalMenu
        key={documentId}
        documentId={documentId}
        menu={isReaderActive && contextMenuState?.annotations?.length ? contextMenuState : null}
        onInspect={docType === "pdf" && pdfViewMode !== "ocr-html" ? (target) => setPdfAnnotationsRequest({
          documentId, annotationId: target.extractId,
        }) : undefined}
        onClose={() => setContextMenuState(null)}
      />
      {isReaderActive && !contextMenuState?.annotations?.length && contextMenuState?.visible && (
        <ContextMenu
          menuId="text-selection-context-menu"
          items={buildContextMenuItems(contextMenuState.selectedText, contextMenuState.selectionContext)}
          visible={contextMenuState.visible}
          position={{ x: contextMenuState.x, y: contextMenuState.y }}
          onClose={() => setContextMenuState(null)}
          preserveSelection
        />
      )}

      {/* In-article hyperlink action menu (right-click / long-press on a link
          with no text selection — hyperlink-selection-context-actions 5.2) */}
      {articleLinkMenu?.visible && (
        <ContextMenu
          menuId="article-link-context-menu"
          visible
          position={{ x: articleLinkMenu.x, y: articleLinkMenu.y }}
          onClose={() => setArticleLinkMenu(null)}
          items={buildArticleLinkMenuItems({
            url: articleLinkMenu.url,
            mailto: articleLinkMenu.mailto,
            t,
            icons: {
              open: <Globe className="w-4 h-4" />,
              save: <BookmarkSimple className="w-4 h-4" />,
              external: <ArrowSquareOut className="w-4 h-4" />,
              copy: <Copy className="w-4 h-4" />,
            },
            actions: {
              onOpen: (target) => handleArticleLinkActivated(target),
              onSave: (url) => void saveArticleLinkToLibrary(url),
              onOpenExternal: (url) => void openExternal(url),
              onCopyLink: (url) => {
                navigator.clipboard.writeText(url).catch(() => undefined);
              },
            },
          })}
        />
      )}

      {/* Flashcard Studio from right-click context menu */}
      <FlashcardStudioModal
        isOpen={!!flashcardStudioSeed}
        onClose={() => setFlashcardStudioSeed(null)}
        seed={flashcardStudioSeed}
      />

      {isDockedQAOpen && (
        <QACreatorPopup
          documentId={currentDocument.id}
          mode="docked"
          onGrabSelection={() =>
            activeExtractSelection?.trim() ||
            window.getSelection()?.toString().trim() ||
            null
          }
          onCreated={() => {
            setIsDockedQAOpen(false);
          }}
          onCancel={() => setIsDockedQAOpen(false)}
        />
      )}

      {visualSelection && isReaderActive && currentDocument?.id===visualSelection.documentId && (
        <ReaderVisualLessonDialog documentId={visualSelection.documentId} title={currentDocument.title} passage={visualSelection.passage} onClose={()=>setVisualSelection(null)}/>
      )}
      <SocraticMarginThread
        isOpen={isSocraticMarginOpen}
        documentId={currentDocument.id}
        selectedText={
          activeExtractSelection?.trim() ||
          window.getSelection()?.toString().trim() ||
          lastSelection ||
          ""
        }
        onClose={() => setIsSocraticMarginOpen(false)}
        onConvertToExtract={async ({ content, notes }) => {
          await createExtract({
            document_id: currentDocument.id,
            content,
            note: notes,
          });
        }}
        onConvertToFlashcard={async ({ question, answer }) => {
          await createLearningItem({
            document_id: currentDocument.id,
            item_type: "Flashcard",
            question,
            answer,
          });
        }}
      />

      {/* Vim reading mode indicator */}
      <VimModeIndicator />

      {docType === "markdown" && (
        <LanguageReaderDomBridge
          root={containerRef.current}
          contentSelector="[data-language-content-root]"
          surface="markdown"
          sourceId={currentDocument.id}
        />
      )}
      {docType === "html" && iframeElement?.contentDocument && (
        <LanguageReaderDomBridge
          root={iframeElement.contentDocument}
          surface="html"
          sourceId={currentDocument.id}
        />
      )}
      {docType === "epub" && epubIframeWindow?.document && (
        <LanguageReaderDomBridge
          root={epubIframeWindow.document}
          surface="epub"
          sourceId={currentDocument.id}
        />
      )}
      {docType === "pdf" && pdfViewMode === "pdf" && (
        <LanguageReaderDomBridge
          root={document}
          surface="pdf-fixed"
          sourceId={currentDocument.id}
          pdfTextLayerRoots={pdfTextLayerRoots}
          pdfCanonicalPages={pdfCanonicalPages}
        />
      )}
      {docType === "pdf" && pdfViewMode === "pdf" && document.querySelector(".pdf-reflow-content") && (
        <LanguageReaderDomBridge
          root={document}
          contentSelector=".pdf-reflow-content"
          surface="pdf-reflow"
          sourceId={currentDocument.id}
        />
      )}
      {docType === "pdf" && pdfViewMode === "ocr-html" && iframeElement?.contentDocument && (
        <LanguageReaderDomBridge
          root={iframeElement.contentDocument}
          surface="html"
          sourceId={currentDocument.id}
        />
      )}

      {/* Passage extract-worthiness indicator (absolute chrome; reserves no
          document space and hides while the adapter is detached). */}
      {!studyRequest && <PassageScoreOverlay
        results={passageScoring.results}
        projectRects={passageScoring.projectRects}
        narrow={isMobileTouch}
        visible={passageScoring.visible}
        openPassageId={passageScoring.openPassageId}
        onOpen={passageScoring.openSuggestion}
        onClose={passageScoring.closeSuggestion}
        onAction={(action, passageId) => {
          void passageScoring.performAction(action, passageId);
        }}
        onDismiss={(passageId) => {
          void passageScoring.dismiss(passageId);
        }}
        onShowSource={passageScoring.showSource}
        statusReasonKey={passageScoring.statusReasonKey}
        canCreateObjects={passageHandlers.canCreateObjects}
        learnThisEnabled={aiLearnThisEnabled}
      />}
      {embeddedImage && (
        <EmbeddedImageViewer
          image={embeddedImage}
          onClose={() => setEmbeddedImage(null)}
          fallbackFocusRef={containerRef}
        />
      )}
    </div>
  );
}

/** Block-level element check used by the Vimium `:` command selection fallback. */
function isBlockElementForVimium(tag: string): boolean {
  const t = tag.toUpperCase();
  return (
    t === "P" || t === "DIV" || t === "LI" || t === "BLOCKQUOTE" ||
    t === "H1" || t === "H2" || t === "H3" || t === "H4" || t === "H5" || t === "H6" ||
    t === "SECTION" || t === "ARTICLE" || t === "TD" || t === "TH" || t === "PRE"
  );
}

function FullscreenAudioChromeButton({ label }: { label: string }) {
  const hasActiveAudio = useAudioPlaybackStore(selectHasActiveAudio);
  if (!hasActiveAudio) return null;
  return (
    <button
      type="button"
      onClick={() => useAudioPlaybackStore.setState({ expanded: true })}
      className="flex items-center gap-2 px-4 py-2 bg-background/95 backdrop-blur-sm border border-border rounded-lg shadow-lg hover:bg-background transition-colors"
      aria-label={label}
      title={label}
    >
      <Headphones className="w-4 h-4 text-foreground" aria-hidden="true" />
      <span className="text-sm font-medium text-foreground">{label}</span>
    </button>
  );
}
