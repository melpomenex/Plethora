import { useSessionCheckpoint } from "../lib/learning-runtime/useSessionSurface";
import { guidedSessionController, useGuidedSessionClock } from "../lib/learning-runtime/guidedSessionController";
import { isSessionMediaFile } from "../lib/learning-runtime/sessionSurfaces";
import { getQueueOrderingMode } from "../stores/queueOrderingSettings";
import { compareManualQueueOrder, resolveQueueItemDisplaySlider, type ManualQueueOrderKey } from "../utils/queueManualOrder";
import { freezeAssistantSource } from "../lib/ai/assistant/sourceEnvelope";
import { highestOverlayPriority } from "../lib/overlayStack";
import { useRegisterMobileAssistant, useMobileAssistantController } from "../components/assistant/mobile/MobileAssistantContext";
import type { VideoViewerContext } from "../lib/ai/assistant/scopes";
import { SELECTION_ASK_EVENT, type SelectionAskEventDetail } from "../utils/selectionAskHandoff";
import { emitInteractionFeedback, createFeedbackInteractionId } from "../lib/feedback/orchestrator";
import { playDocumentRatedSound } from "../utils/soundService";
import { useContext, useEffect, useLayoutEffect, useState, useRef, useCallback, useMemo } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { useShallow } from "zustand/react/shallow";
import { useI18n } from "../lib/i18n";
import { dispatchLanguageHostAction } from "../lib/languageHost";
import { queueVideoExtractTutorRequest } from "../lib/languageHost/queue";
import { useTabsStore, type TabPane } from "../stores/tabsStore";
import {
  ArrowsClockwise,
  ArrowSquareOut,
  ChatCircle,
  CircleNotch,
  Code,
  Eye,
  EyeSlash,
  Info,
  Lightbulb,
  Sliders,
  Sparkle,
  TextT,
  Translate,
  WarningCircle,
  Waves,
  X,
} from "@phosphor-icons/react";
import { lookupDictionary, type DictionaryResult } from "../utils/dictionaryLookup";
import { getStoredAssistantProvider, persistAssistantProvider, type AssistantProviderId } from "../utils/assistantProvider";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useQueueStore } from "../stores/queueStore";
import { useCollectionStore } from "../stores/collectionStore";
import type { QueueItem } from "../types/queue";
import { useDocumentStore } from "../stores/documentStore";
import { defaultSettings, useSettingsStore } from "../stores/settingsStore";
import { useLanguageProfileStore } from "../stores/languageProfileStore";
import { DocumentViewer } from "../components/viewer/DocumentViewerWrapper";
import { resolveHoveredImageElement } from "../components/viewer/linuxEpubMenu";
import { AudiobookViewer } from "../components/viewer/AudiobookViewer";
import { GLOBAL_AUDIO_PLAYBACK_ENABLED } from "../services/audio/audioPlaybackRollout";
import { useAudioPlaybackStore } from "../stores/audioPlaybackStore";
import { FlashcardScrollItem } from "../components/review/FlashcardScrollItem";
import { InlineCardEditor } from "../components/review/InlineCardEditor";
import { cardMutationCoordinator } from "../api/learningItemMutationCoordinator";
import {
  reconcileItemRemoval,
  reconcileItemRating,
  type SessionState,
} from "../lib/sessionTransition";
import { useReaderStopSession } from "../lib/readingContinuation/useReaderStopSession";
import {
  commitReadingForegroundActivation,
  getReadingStopContext,
  listRecentReadingReceipts,
  previewReadingOffers,
  submitReadingStopCommand,
  type ReadingForegroundProposal,
} from "../lib/readingContinuation/commands";
import { readerCalendar } from "../lib/readingContinuation/hostCalendar";
import { videoReadingCheckpoint } from "../lib/readingContinuation/videoCheckpoint";
import type { OfferLane } from "../lib/readingContinuation/projection";
import {
  buildScrollReadingScope,
  canonicalSlotDocumentId,
  nextEligibleReadingSlot,
} from "./queueScrollReadingStop";
import { ReadingStopActions, ReadingStopUnavailable, type ReadingStopActionsProps } from "../components/viewer/ReadingStopActions";
import { rateDocumentEngaging, getSmartStartPosition } from "../api/algorithm";
import { getDueItems, getLearningItem, type LearningItem } from "../api/learning-items";
import { normalizeLearningItem } from "../api/normalizeLearningItem";
import { sanitizeHtml } from "../components/common/RichContentRenderer";
import { getDueExtracts, submitExtractReview } from "../api/extract-review";
import { useVideoExtractReview } from "../hooks/useVideoExtractReview";
import { deleteVideoExtract, setVideoExtractQueueMembership } from "../api/video-extracts";
import { createExtract, deleteExtract, getExtract, updateExtract, type Extract } from "../api/extracts";
import { dispatchPriorityCommit, resolveDisplaySlider, resolveExtractDisplaySlider } from "../services/priority/priorityCommit";
import { usePriorityPopup } from "../components/documents/usePriorityPopup";
import { eventMatchesCombo, getShortcutCombo, matchingReadingShortcut } from "../components/common/KeyboardShortcuts";
import {
  buildNeuralQueue,
  getNeuralQueueResolvedFront,
  consumeNeuralQueueElement,
  refillNeuralQueueIfDepleted,
  getNeuralQueueRemaining,
  type ResolvedNeuralQueueEntry,
  type NeuralElementKind,
} from "../api/neural-queue";
import { resolveEmbeddingConfigForRag } from "../components/assistant/ragConfig";
import {
  isPaidEmbeddingProvider,
  requestPaidConsent,
} from "../utils/aiBillingConsent";
import {
  buildNeuralScrollItems as neuralBuildNeuralScrollItems,
  neuralSeedFromItem,
  NEURAL_FETCH_BATCH,
} from "./queueScrollNeural";
import { ExtractScrollItem } from "../components/review/ExtractScrollItem";
import { ClozeCreatorPopup } from "../components/extracts/ClozeCreatorPopup";
import { QACreatorPopup } from "../components/extracts/QACreatorPopup";
import { CreateExtractDialog } from "../components/extracts/CreateExtractDialog";
import { QueueExtractsView } from "../components/queue/QueueExtractsView";
import { FlashcardStudioModal } from "../components/review/FlashcardStudioModal";
import { LearningCardsList } from "../components/learning/LearningCardsList";
import { submitReview } from "../api/review";
import {
  canonicalLearningItemId,
  filterStaleDueLearningItems,
  getReviewSyncRevision,
  reconcileScheduledReview,
  subscribeReviewSync,
} from "../lib/reviewSync";
import {
  clampCompositionToAvailability,
  composeSession,
  type ComposedSession,
  type CompositionTargets,
} from "./queueScrollBudget";
import { DEFAULT_COMBINED_SORT_CONFIG, orderScrollItemsByCombinedCriterion, selectByQuotaInOrder } from "../utils/queueScrollOrder";
import {
  endOfUtcDayMs,
  gateScrollItemsByComposition,
  gateScrollItemsByType,
  isRescheduledPastToday,
  resolveMissingExtractContent,
  resolveMissingQueueCards,
} from "./queueScrollItemTypes";
import { orderFeedPriorities } from "./queueScrollExternalPriority";
import {
  FLASHCARD_REVEAL_EVENT,
  resolveScrollRatingKey,
  usesNativeGradeKeys,
} from "./queueScrollKeyboard";
import {
  reanchorSessionPosition,
  resolveFlashcardRevealGate,
  shouldBuildScrollSession,
} from "./queueScrollSessionLifecycle";
import {
  getUnreadItemsAuto,
  getSubscribedFeedsAuto,
  type FeedItem as RSSFeedItem,
  type Feed as RSSFeed,
  markItemReadAuto,
  toggleItemFavoriteAuto,
  getArticleFullContent,
  fetchArticleFullContent,
} from "../api/rss";
import { cleanArticleHtml } from "../components/media/RSSFullContentView";
import { getEpisodeQueue, markEpisodePlayed, importPodcastEpisodeAsDocument, type PodcastEpisode } from "../api/podcast";
import { cn } from "../utils";
import type { SessionItemTypes } from "../utils/reviewUx";
import type { Document } from "../types/document";
import { scoreRssRelevance, type RssClassifier } from "../utils/rssRelevance";
import { scoreRssItemsSemantic } from "../api/rss-preferences";
import { useClassifiersStore } from "../stores/classifiersStore";
import { RelevanceIndicator } from "../components/media/RelevanceIndicator";
import { ItemDetailsPopover, type ItemDetailsTarget } from "../components/common/ItemDetailsPopover";
import type { TaggedItemSummary } from "../api/tags";
import { useUndoableOperations } from "../api/undoable";
import { AssistantPanel, type AssistantContext, type AssistantPosition, ASSISTANT_MIN_WIDTH, READER_MIN_WIDTH } from "../components/assistant/AssistantPanel";
import { AskSheet, type AskSheetRequest } from "../components/assistant/AskSheet";
import { useToast } from "../components/common/Toast";
import { useMobileShell } from "../hooks/useMobileShell";
import { usePresentation } from "../contexts/PresentationContext";
import { RSSQueueSettingsModal } from "../components/settings/RSSQueueSettings";
import { createDocument, updateDocumentContent, updateDocumentPriority, dismissDocument, getDocument, extractDocumentText } from "../api/documents";
import { trimToTokenWindow } from "../utils/tokenizer";
import { fetchYouTubeTranscript } from "../api/youtube";
import { buildDOMSectionInput, extractSpeechSectionsFromDOM } from "../utils/ttsTextExtraction";
import type { SpeechSectionInput } from "../utils/readerSpeechIndex";
import { ReaderTTSControls } from "../components/common/ReaderTTSControls";
import { usePaneId, useIsActiveTab, useTabId } from "../components/common/Tabs/TabContent";
import { useQueueTimeTracker, type QueueTimedTarget } from "../hooks/useQueueTimeTracker";
import { DocumentViewer as DocumentViewerTab } from "../components/tabs/TabRegistry";
import { ScrollQueueSettings } from "../components/queue/ScrollQueueSettings";
import { ScrollOverlayControls } from "../components/queue/ScrollOverlayControls";
import { EndOfItemTriageBar, isEditableEventTarget } from "../components/queue/EndOfItemTriageBar";
import { buildTimeboxPlaylist, type TimeboxPresetId } from "../utils/timeboxPlaylistBuilder";
import { TimeboxSessionLauncher, TimeboxCompletionRing } from "../components/queue/TimeboxSessionLauncher";
import {
  TriageCompostSweepModal,
  getStaleCompostCandidates,
  type CompostCandidate,
} from "../components/queue/TriageCompostSweepModal";
import type { QueueProvenanceInfo } from "../components/queue/QueueProvenancePill";
import type { ExtractSourceContext } from "../types/extractNavigation";
import { bulkSuspendItems, bulkUpdateTypedItemPriorities, getQueueExternalPriorities, postponeItem } from "../api/queue";
import { ModernSummaryPanel } from "../components/media/summary";
import { useSummaryCache } from "../utils/rssSummary";
import {
  SUMMARY_LENGTH_CONFIG,
  SUMMARY_LOADING_STAGES,
  type SummaryLength,
  type SummaryFocus,
} from "../types/rssSummary";
import { chatWithLLM, type LLMMessage } from "../api/llm";
import { getAIConfig, type AIConfig } from "../api/ai";
import { useLLMProvidersStore } from "../stores/llmProvidersStore";
import { getActiveCloudConfig } from "../lib/ai/providers/cloudProvider";
import { providerAllowsKeylessAccess, providerRequiresApiKey, type ConfiguredLLMProvider } from "../utils/llmProviderUtils";
import {
  resolvePdfContextForPrompt,
  type ResolveAssistantPromptOptions,
  resolveGenericAssistantContext,
  type ResolvedAssistantContext,
  type PdfTextWindow,
} from "../utils/assistantContext";
import {
  hasActiveTextSelection,
  isEligibleOverlayTapTarget,
  isStationaryTap,
} from "../utils/queueOverlayActivation";
import {
  handleVolumeRockerNavigation,
  isVolumeRockerNavigationKey,
} from "../utils/volumeRockerNavigation";
import { IFRAME_POINTER_ACTIVITY_EVENT } from "../utils/iframePointerActivity";
import {
  SelectionActionsSheet,
  passageAroundSelection,
  type SelectionAiAction,
} from "../components/viewer/SelectionActionsSheet";
import { copySelectionTextToClipboard } from "../components/viewer/SelectionPopup";
import { useSelectionInteraction } from "../components/viewer/selectionInteraction/useSelectionInteraction";
import {
  SelectionActionBar,
  type SelectionBarAction,
} from "../components/viewer/selectionInteraction/SelectionActionBar";
import { t as translateRecentFeature } from "../lib/i18n";


/**
 * Default item types for a Scroll Mode tab whose `data` carries no
 * `itemTypes` (e.g. opened by some route other than the Queue): all three
 * types on — the pre-existing behaviour, so nothing else regresses.
 */
const DEFAULT_ITEM_TYPES: SessionItemTypes = { documents: true, extracts: true, learningItems: true };

const buildTranscriptText = (segments: Array<{ text: string }>): string =>
  segments
    .map((segment) => segment.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

const stripHtmlToText = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const extractYouTubeId = (urlOrId: string): string => {
  if (!urlOrId) return "";
  if (/^[a-zA-Z0-9_-]{11}$/.test(urlOrId)) return urlOrId;

  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = urlOrId.match(pattern);
    if (match) return match[1];
  }

  return urlOrId;
};

const prioritySliderToRating = (slider: number): number => {
  if (slider >= 81) return 5;
  if (slider >= 61) return 4;
  if (slider >= 41) return 3;
  if (slider >= 21) return 2;
  return 1;
};

interface VideoExtractQueueRef {
  id: string;
  title: string;
  documentId: string;
  sourceTitle: string;
  startTime: number;
  endTime: number;
  reviewCount: number;
  nextReviewDate?: string;
  firstSeenAt?: string | null;
}

/**
 * Unified scroll item type for documents, RSS articles, and flashcards
 */
interface ScrollItem {
  id: string;
  type: "document" | "rss" | "flashcard" | "extract" | "podcast" | "video-extract";
  documentId?: string;
  documentTitle: string;
  videoExtract?: VideoExtractQueueRef;
  rssItem?: RSSFeedItem;
  rssFeed?: RSSFeed;
  podcastEpisode?: PodcastEpisode;
  learningItem?: LearningItem;
  extract?: Extract;
  /** Topic/category for variety mixing */
  category?: string;
  /** Estimated reading time in minutes */
  estimatedTime?: number;
  /** Priority for engagement ordering */
  engagementScore?: number;
  queuePriority?: number;
  /** RSS relevance score (0.0-1.0) from classifier-based scoring */
  relevanceScore?: number;
  /** Semantic preference info (exemplar-driven reason) for the indicator */
  semanticReason?: {
    score?: number | null;
    driver_exemplar_title?: string | null;
    driver_sentiment?: "like" | "dislike" | null;
  };
  /**
   * The element_tree.id this item came from in neural review (undefined in
   * normal Scroll Mode). Used to correlate with the neural_queue so advancing
   * can `consume` the right element and trigger a refill when depleted.
   */
  neuralElementId?: number;
  hasAudioEdition?: boolean;
  audioEditionId?: string;
}

const getQueueItemConversationKey = (item?: ScrollItem): string | undefined => {
  if (!item) return undefined;
  if (item.type === "document" && item.documentId) return `document:${item.documentId}`;
  if (item.type === "extract" && item.extract) return `document:${item.extract.document_id || item.id}`;
  if (item.type === "video-extract" && item.videoExtract) return `video:${item.videoExtract.documentId || item.id}`;
  if (item.type === "rss" && item.rssItem) return `web:${item.rssItem.link || item.rssItem.id || item.id}`;
  return `queue-item:${item.id}`;
};

function scrollManualKey(
  item: ScrollItem,
  documents: ReadonlyMap<string, Document>,
  externalPriorities: Readonly<Record<string, number>>,
): ManualQueueOrderKey {
  if (item.type === "flashcard" && item.learningItem) {
    const card = item.learningItem;
    return {
      id: card.id,
      itemType: "learning-item",
      priority: resolveQueueItemDisplaySlider({
        itemType: "learning-item",
        prioritySlider: card.priority_slider,
        priorityExplicitlySet: card.priority_explicitly_set,
      }),
      dueDate: card.due_date,
    };
  }
  if (item.type === "extract" && item.extract) {
    const extract = item.extract;
    return {
      id: extract.id,
      itemType: "extract",
      priority: resolveExtractDisplaySlider(extract, documents.get(extract.document_id)),
      dueDate: extract.next_review_date,
    };
  }
  if (item.type === "video-extract" && item.videoExtract) {
    const video = item.videoExtract;
    const parent = documents.get(video.documentId);
    return {
      id: video.id,
      itemType: "video-extract",
      priority: externalPriorities[`video-extract:${video.id}`] ??
        item.queuePriority ?? (parent ? resolveDisplaySlider(parent) : 50),
      dueDate: video.nextReviewDate,
    };
  }
  if (item.type === "rss" || item.type === "podcast") {
    const itemType = item.type === "rss" ? "rss-article" : "podcast-episode";
    const id = item.rssItem?.id ?? item.podcastEpisode?.id ?? item.id.replace(/^rss-/, "");
    return { id, itemType, priority: externalPriorities[`${itemType}:${id}`] ?? item.queuePriority ?? 50 };
  }
  const doc = item.documentId ? documents.get(item.documentId) : undefined;
  return {
    id: item.documentId ?? item.id,
    itemType: "document",
    priority: doc ? resolveDisplaySlider(doc) : item.queuePriority ?? 50,
    dueDate: doc?.nextReadingDate,
  };
}

/**
 * Map due flashcards to scroll items. Shared by the optimal path and the
 * sequential path's top-up so both entry points build identical cards.
 */
function toFlashcardScrollItems(
  cards: LearningItem[],
  stableRandom: (str: string, offset?: number) => number
): ScrollItem[] {
  return cards.map((rawItem) => {
    const canonicalId = rawItem.id.replace(/^flashcard-/, "");
    const item = rawItem.id.startsWith("flashcard-") ? { ...rawItem, id: canonicalId } : rawItem;
    return {
      id: `flashcard-${canonicalId}`,
      type: "flashcard" as const,
      documentTitle: item.question.substring(0, 50) + (item.question.length > 50 ? "..." : ""),
      learningItem: item,
      category: item.tags?.[0] ?? "flashcards",
      estimatedTime: 2, // Flashcards are quick
      // Use stable random based on item ID to prevent re-render loops
      engagementScore: 5 + stableRandom(canonicalId, 1) * 2,
    };
  });
}

/**
 * Map document queue rows to scroll items, skipping archived documents.
 * Shared by the optimal path and the sequential path's top-up.
 */
function toDocumentScrollItems(
  items: QueueItem[],
  documentsMap: ReadonlyMap<string, Document>,
  stableRandom: (str: string, offset?: number) => number
): ScrollItem[] {
  return items
    .map((item): ScrollItem | null => {
      if (item.itemType !== "document") return null;
      const doc = documentsMap.get(item.documentId);
      if (doc?.isArchived) {
        return null;
      }
      const isNew = !doc?.dateLastReviewed;
      const priority = item.priority ?? 5;
      const recencyBoost = isNew ? 2 : 0;
      const baseScore = priority + recencyBoost;
      const serendipityBonus = stableRandom(item.id, 2) * 1.5;

      return {
        id: item.id,
        type: "document" as const,
        documentId: item.documentId,
        documentTitle: item.documentTitle,
        category: doc?.category ?? item.tags?.[0] ?? "uncategorized",
        estimatedTime: item.estimatedTime ?? 10,
        engagementScore: baseScore + serendipityBonus,
        hasAudioEdition: item.hasAudioEdition,
        audioEditionId: item.audioEditionId,
      };
    })
    .filter((item): item is ScrollItem => item !== null);
}

/**
 * Map video-extract queue rows to their own scroll identity. The source video
 * remains available for playback/context, but the reviewable entity is the
 * extract.
 */
function toVideoExtractScrollItems(
  items: QueueItem[],
  documentsMap: ReadonlyMap<string, Document>,
  stableRandom: (str: string, offset?: number) => number,
): ScrollItem[] {
  return items
    .filter((item) => item.itemType === "video-extract")
    .map((item): ScrollItem | null => {
      const doc = documentsMap.get(item.documentId);
      const extractId = item.entityId ?? item.id;
      const startTime = item.startTime;
      const endTime = item.endTime;
      if (typeof startTime !== "number" || typeof endTime !== "number") return null;
      return {
        id: `video-extract-${extractId}`,
        type: "video-extract",
        documentId: item.documentId,
        documentTitle: item.entityTitle ?? item.documentTitle,
        videoExtract: {
          id: extractId,
          title: item.entityTitle ?? item.documentTitle,
          documentId: item.documentId,
          sourceTitle: doc?.title ?? item.documentTitle,
          startTime,
          endTime,
          reviewCount: item.reps ?? 0,
          nextReviewDate: item.dueDate,
          firstSeenAt: null,
        },
        category: item.category ?? doc?.category ?? "video",
        estimatedTime: item.estimatedTime ?? 5,
        engagementScore: (item.priority ?? 5) + stableRandom(extractId, 3) * 1.5,
        queuePriority: resolveQueueItemDisplaySlider(item),
      };
    })
    .filter((item): item is ScrollItem => item !== null);
}

/**
 * Map due extracts to scroll items. Shared by the optimal path and the
 * sequential path's top-up.
 */
function toExtractScrollItems(
  extracts: Extract[],
  documentsMap: ReadonlyMap<string, Document>,
  fallbackTitle: string,
  stableRandom: (str: string, offset?: number) => number
): ScrollItem[] {
  return extracts.map((extract) => {
    const doc = documentsMap.get(extract.document_id);
    const title = doc ? doc.title : fallbackTitle;

    return {
      id: `extract-${extract.id}`,
      type: "extract" as const,
      documentTitle: title,
      extract: extract,
      category: extract.category ?? doc?.category ?? "extracts",
      estimatedTime: 3,
      engagementScore: 5 + stableRandom(extract.id, 4) * 1.5,
    };
  });
}

/**
 * Remove duplicate scroll items by id, keeping the first occurrence — the
 * sequential path's own rows come first, so they always take priority over
 * topped-up items from the due pools.
 */
function dedupeById(items: ScrollItem[]): ScrollItem[] {
  const seen = new Set<string>();
  const result: ScrollItem[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

/**
 * Resolve neural-queue entries into renderable ScrollItems. Thin wrapper over
 * the testable `buildNeuralScrollItems` in `queueScrollNeural.ts` — the
 * structural `NeuralScrollItem` it returns is a subset of ScrollItem, so the
 * cast is sound. See that module for the resolution/ordering rationale.
 */
async function buildNeuralScrollItems(
  entries: ResolvedNeuralQueueEntry[],
  documentsMap: ReadonlyMap<string, Document>,
  fallbackTitle: string,
): Promise<ScrollItem[]> {
  return (await neuralBuildNeuralScrollItems(entries, documentsMap, fallbackTitle)) as ScrollItem[];
}

// Session storage keys for smart resume
const SESSION_KEYS = {
  LAST_POSITION: "scroll-mode-last-position",
  SESSION_TIMESTAMP: "scroll-mode-session-time",
  ITEMS_REVIEWED: "scroll-mode-items-reviewed",
  RATED_IDS: "scroll-mode-rated-ids",
  READ_RSS_IDS: "scroll-mode-read-rss-ids",
} as const;

/**
 * QueueScrollPage - TikTok-style vertical scrolling through document queue, flashcards, and RSS articles
 *
 * Features:
 * - Full-screen immersive document reading and flashcard review
 * - Mouse wheel scroll navigation (scroll down = next, scroll up = previous)
 * - Smooth transitions between items
 * - Inline rating controls for documents and flashcards
 * - RSS article reading with mark as read
 * - Position indicator
 * - FSRS-6 Engaging algorithm with variety mixing
 * - Smart start position (resumes or varies start for engagement)
 */
export function QueueScrollPage() {
  const { t } = useI18n();
  const { filteredItems: allQueueItems, loadQueue, customSubset, postponeItemSmart } = useQueueStore(useShallow(s => ({
    filteredItems: s.filteredItems,
    loadQueue: s.loadQueue,
    customSubset: s.customSubset,
    postponeItemSmart: s.postponeItemSmart,
  })));
  const { deleteDocument: deleteDocumentUndoable, deleteExtract: deleteExtractUndoable, deleteLearningItem: deleteLearningItemUndoable } = useUndoableOperations();
  const { documents, loadDocuments, addDocument, updateDocument } = useDocumentStore(useShallow(s => ({
    documents: s.documents,
    loadDocuments: s.loadDocuments,
    addDocument: s.addDocument,
    updateDocument: s.updateDocument,
  })));
  const { open: openPriorityPopup } = usePriorityPopup();
  const { rootPane, closeTab, updateTab, addTab, tabs } = useTabsStore(useShallow(s => ({
    rootPane: s.rootPane,
    closeTab: s.closeTab,
    updateTab: s.updateTab,
    addTab: s.addTab,
    tabs: s.tabs,
  })));
  const { settings, updateSettingsCategory } = useSettingsStore(useShallow(s => ({
    settings: s.settings,
    updateSettingsCategory: s.updateSettingsCategory,
  })));
  const queueLanguageLearningEnabled = useSettingsStore((s) => s.settings.languageLearning.enabled);
  const queueActiveLanguageProfile = useLanguageProfileStore((s) => s.activeProfile);
  const paneId = usePaneId();

  const isActiveTab = useIsActiveTab();

  // The tab this scroll view lives in. Resolve it from *our own* pane, and only
  // while we are the active tab — the previous version read the first pane's
  // activeTabId, i.e. whatever tab was globally active. Because the position
  // effect below re-fires whenever that id changes, switching to any other tab
  // made this component write its scroll position into *that* tab's data,
  // wiping fields it did not own (a document-viewer's documentId, for one,
  // which left it rendering nothing at all).
  const activeTabId = useMemo(() => {
    if (!isActiveTab) return null;
    const findPane = (pane: typeof rootPane): TabPane | null => {
      if (pane.type === "tabs") return pane.id === paneId ? pane : null;
      if (pane.type === "split") {
        for (const child of pane.children) {
          const found = findPane(child);
          if (found) return found;
        }
      }
      return null;
    };
    return findPane(rootPane)?.activeTabId ?? null;
  }, [rootPane, paneId, isActiveTab]);

  // Merge into the tab's existing data. `updateTab` spreads at the Tab level, so
  // passing `data` wholesale replaces it and silently drops any key we didn't set.
  const patchTabData = useCallback(
    (tabId: string, patch: Record<string, unknown>) => {
      const existing = useTabsStore.getState().tabs.find((t) => t.id === tabId)?.data ?? {};
      updateTab(tabId, { data: { ...existing, ...patch } });
    },
    [updateTab]
  );

  // Prune rated/dismissed items from persisted `customQueueItems` so reopening
  // the app or switching back to Scroll Mode does not replay completed items.
  const pruneCustomQueueItem = useCallback(
    (matchesItem: (item: QueueItem) => boolean) => {
      if (!activeTabId) return;
      const currentCustomItems = useTabsStore
        .getState()
        .tabs.find((t) => t.id === activeTabId)?.data?.customQueueItems as QueueItem[] | undefined;
      if (!Array.isArray(currentCustomItems) || currentCustomItems.length === 0) return;
      const filtered = currentCustomItems.filter((item) => !matchesItem(item));
      if (filtered.length !== currentCustomItems.length) {
        patchTabData(activeTabId, { customQueueItems: filtered });
      }
    },
    [activeTabId, patchTabData]
  );
  const toast = useToast();

  // Derive ONLY the queue-related fields the builders/persisters read from the
  // active tab's data. The wrapper object returned here is rebuilt every render
  // (because `tabs` changes on every navigation), but the EFFECT dependency
  // arrays below list the individual FIELDS (e.g. `.customQueueItems`) rather
  // than the wrapper, so React compares them with Object.is. Because the queue
  // is written once into tab data at creation and only `currentIndex`/
  // `renderedIndex` are patched on navigation, those field references stay
  // stable across navigation and the builders do NOT re-run on every step.
  const sessionTabId = useTabId();
  const activeTabQueueData = useMemo(() => {
    const activeTab = tabs.find((tab) => tab.id === (sessionTabId ?? activeTabId));
    return {
      guidedStageKey: activeTab?.data?.guidedStageKey as string | undefined,
      guidedStageKind: activeTab?.data?.guidedStageKind as string | undefined,
      customQueueItems: activeTab?.data?.customQueueItems as QueueItem[] | undefined,
      queueScrollMode: activeTab?.data?.queueScrollMode as "queue-list" | "optimal" | undefined,
      itemTypes: (activeTab?.data?.itemTypes as SessionItemTypes | undefined) ?? DEFAULT_ITEM_TYPES,
      persistedCurrentIndex: activeTab?.data?.currentIndex as number | undefined,
    };
  }, [tabs, activeTabId, sessionTabId]);

  const contextWindowTokens = settings.ai.maxTokens;
  const aiModel = settings.ai.model;

  // Use smart start position instead of always starting at 0
  const [currentIndex, setCurrentIndex] = useState(0);
  const [renderedIndex, setRenderedIndex] = useState(0);
  const removedIdsRef = useRef<Set<string>>(new Set());
  const sessionGenerationRef = useRef<number>(1);
  const revealRevisionRef = useRef<number>(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showRatingControls, setShowRatingControls] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRssSettings, setShowRssSettings] = useState(false);
  const [isImageExpanded, setIsImageExpanded] = useState(settings.rssQueue.showCoverImage ?? false);

  // Full content states
  const [showFullContent, setShowFullContent] = useState(false);
  const [fullContentMap, setFullContentMap] = useState<Map<string, string>>(new Map());
  const [loadingFullContent, setLoadingFullContent] = useState<Set<string>>(new Set());
  const [fullContentErrors, setFullContentErrors] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    setIsImageExpanded(settings.rssQueue.showCoverImage ?? false);
  }, [currentIndex, settings.rssQueue.showCoverImage]);
  const [scrollItems, setScrollItems] = useState<ScrollItem[]>([]);
  const [isCompostSweepOpen, setIsCompostSweepOpen] = useState(false);
  const [activeTimeboxPreset, setActiveTimeboxPreset] = useState<TimeboxPresetId | null>(null);
  const [unboxedItemsBackup, setUnboxedItemsBackup] = useState<ScrollItem[] | null>(null);

  const compostCandidates = useMemo<CompostCandidate[]>(() => {
    const extractItems = scrollItems
      .filter((item) => item.type === "extract" && item.extract)
      .map((item) => ({
        id: item.extract!.id,
        title: item.documentTitle || "Extract",
        content: item.extract!.content,
        prioritySlider: item.extract!.priority_slider ?? item.queuePriority ?? 50,
        postponeCount: (item.extract as { postpone_count?: number }).postpone_count ?? 0,
        documentTitle: item.documentTitle,
      }));
    return getStaleCompostCandidates(extractItems, 3);
  }, [scrollItems]);

  const handleSelectTimeboxPreset = useCallback(
    (preset: TimeboxPresetId) => {
      const source = unboxedItemsBackup ?? scrollItems;
      if (!unboxedItemsBackup) {
        setUnboxedItemsBackup(scrollItems);
      }
      const playlist = buildTimeboxPlaylist(source, { preset });
      setActiveTimeboxPreset(preset);
      setScrollItems(playlist.items);
      setCurrentIndex(0);
    },
    [scrollItems, unboxedItemsBackup]
  );

  const handleClearTimeboxPreset = useCallback(() => {
    setActiveTimeboxPreset(null);
    if (unboxedItemsBackup) {
      setScrollItems(unboxedItemsBackup);
      setUnboxedItemsBackup(null);
      setCurrentIndex(0);
    }
  }, [unboxedItemsBackup]);
  const [externalPriorities, setExternalPriorities] = useState<Record<string, number>>({});
  const externalPriorityRevision = useRef(0);
  const [externalPrioritiesLoaded, setExternalPrioritiesLoaded] = useState(false);
  const needsExternalPriorities = Boolean(
    settings.rssQueue?.includeInQueue || settings.podcastQueue?.includeInQueue ||
    activeTabQueueData.customQueueItems?.some((item) => item.itemType === "rss-article" || item.itemType === "video-extract") ||
    allQueueItems.some((item) => item.itemType === "video-extract")
  );
  useEffect(() => {
    if (!needsExternalPriorities) return;
    let cancelled = false;
    const revision = externalPriorityRevision.current;
    void getQueueExternalPriorities().then((rows) => {
      if (!cancelled && revision === externalPriorityRevision.current) setExternalPriorities(Object.fromEntries(rows.map((row) => [`${row.kind}:${row.itemId}`, row.slider])));
    }).catch((error) => console.warn("Failed to load feed priorities:", error))
      .finally(() => { if (!cancelled) setExternalPrioritiesLoaded(true); });
    return () => { cancelled = true; };
  }, [needsExternalPriorities, allQueueItems]);

  useEffect(() => {
    return cardMutationCoordinator.registerReconciler((updated) => {
      setScrollItems((prev) =>
        prev.map((item) =>
          item.type === "flashcard" && item.learningItem?.id === updated.id
            ? {
                ...item,
                learningItem: updated,
                documentTitle: updated.question.substring(0, 50) + (updated.question.length > 50 ? "..." : ""),
              }
            : item
        )
      );
    });
  }, []);
  // Session-lifetime composition snapshot for the optimal branch (see the
  // build effect): the composed per-type counts are established when the
  // session is built and re-applied (clamped to availability) on every
  // rebuild, so a mid-session rating cannot shrink the session and drop
  // cards it promised. Keyed by mode + tab so reopening a tab recomposes
  // while an open tab keeps its counts; re-snapshotted when the user
  // explicitly changes the composition settings, or when a pool GROWS past
  // what the snapshot was established against (late-arriving data — the
  // first builds of a mount race the due-item and queue loads).
  const compositionSnapshotRef = useRef<{
    key: string;
    targets: CompositionTargets;
    counts: CompositionTargets;
    available: CompositionTargets;
  } | null>(null);
  // Composition report of the last-built OPTIMAL session (the path where the
  // shares are authoritative): what each type supplied and how far it fell
  // short of its share. Shown as a note in the Queue Settings panel. The
  // sequential path clears it — its session is a list replay with top-ups, so
  // a share gap there is not the final session's gap.
  const [compositionReport, setCompositionReport] = useState<{
    counts: { documents: number; extracts: number; flashcards: number };
    shortfall: { documents: number; extracts: number; flashcards: number };
  } | null>(null);
  // ── Neural review mode ("Go neural") ────────────────────────────────────
  // When active, scrollItems come from the neural_queue (spreading activation
  // seeded at the item the user was reading) instead of the normal queue.
  // The pre-neural snapshot is restored on exit so the user returns to exactly
  // where they were — the priority queue is never mutated.
  const strictManual = settings.smartQueue?.queueOrderingMode === "strict_manual";
  const activeCollectionId = useCollectionStore((state) => state.activeCollectionId);
  const strictCollectionId = strictManual ? activeCollectionId : undefined;
  const [isNeuralMode, setIsNeuralMode] = useState(false);
  const [isNeuralLoading, setIsNeuralLoading] = useState(false);
  const [neuralRemaining, setNeuralRemaining] = useState<number | null>(null);
  const [preNeuralScrollItems, setPreNeuralScrollItems] = useState<ScrollItem[] | null>(null);
  const [preNeuralIndex, setPreNeuralIndex] = useState(0);
  // The seed (kind + ref id) the user entered neural from, kept in a ref so the
  // refill-after-consume path can re-seed without re-deriving it. Per the
  // backend contract, refill re-seeds at the *consumed* element, so this holds
  // the most-recently-studied element, updated on each advance.
  const neuralSeedRef = useRef<{ kind: NeuralElementKind; refId: string } | null>(null);
  // The embedding config used at neural-build time, kept so the refill-after-
  // consume path passes the same config (semantic neighbors stay in play).
  const neuralEmbeddingConfigRef = useRef<import("../api/ai-learning").EmbeddingConfig | null>(null);
  const [dueFlashcards, setDueFlashcards] = useState<LearningItem[]>([]);
  const [dueExtracts, setDueExtracts] = useState<Extract[]>([]);
  // Maps podcast episodeId → real Document.id, so extracts created from a
  // podcast's transcript resolve to a genuine document row (the synthetic
  // document passed to AudiobookViewer otherwise uses the episode id, which
  // fails the extracts.document_id FK). Resolved lazily via
  // importPodcastEpisodeAsDocument (idempotent — returns existing doc if any).
  const [podcastDocIds, setPodcastDocIds] = useState<Record<string, string>>({});
  const [isRating, setIsRating] = useState(false);
  const guidedRating = useRef<Promise<void> | null>(null);
  useSessionCheckpoint(async () => { await guidedRating.current; });
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [builtGuidedStage, setBuiltGuidedStage] = useState<string>();
  const [ratedDocumentIds, setRatedDocumentIds] = useState<Set<string>>(new Set());
  // Non-due extract content resolved for this tab session. The queue-list
  // rebuild re-derives from static tab data on every rating; this cache keeps
  // it from re-fetching the same non-due extracts on each rebuild. Reset on
  // tab unmount/remount (refs do not survive a closed-and-reopened tab).
  const resolvedExtractCacheRef = useRef<Map<string, Extract>>(new Map());
  // Track flashcards/extracts reviewed or dismissed this session. In queue-list
  // mode the build effect re-derives scrollItems from the static customQueueItems
  // tab data whenever dueFlashcards/dueExtracts change, which re-inserts a card
  // that was just rated/dismissed (customQueueItems is never mutated). Filtering
  // these sets in the rebuild closes that loop — mirrors ratedDocumentIds.
  const [ratedFlashcardIds, setRatedFlashcardIds] = useState<Set<string>>(new Set());
  const [ratedExtractIds, setRatedExtractIds] = useState<Set<string>>(new Set());
  const [ratedVideoExtractIds, setRatedVideoExtractIds] = useState<Set<string>>(new Set());
  const videoReview = useVideoExtractReview();
  const queryClient = useContext(QueryClientContext);
  const [readRssItemIds, setReadRssItemIds] = useState<Set<string>>(new Set());
  const [itemsReviewedThisSession, setItemsReviewedThisSession] = useState(0);
  const [, setAssistantInputActive] = useState(false);
  const [assistantPosition, setAssistantPosition] = useState<AssistantPosition>(() => {
    const saved = localStorage.getItem("assistant-panel-position");
    return saved === "left" ? "left" : "right";
  });
  // Live assistant width reported through `onWidthChange` (clamped to
  // ASSISTANT_MIN_WIDTH..ASSISTANT_MAX_WIDTH). Consumed so the host owns the
  // split and the reader below keeps `minWidth: READER_MIN_WIDTH` — the EPUB
  // ResizeObserver turns the width change into a live `rendition.resize`
  // reflow, identical to the document-viewer layout (#17).
  const assistantPanelWidthRef = useRef<number | null>(null);

  // AI Summary panel state — mirrors the summary experience from RSS Scroll
  // Mode, but works across document and RSS items in the unified Optimal Queue.
  const { getCachedSummary, cacheSummary } = useSummaryCache();
  const [showSummary, setShowSummary] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryText, setSummaryText] = useState("");
  const [loadingStage, setLoadingStage] = useState<keyof typeof SUMMARY_LOADING_STAGES>("analyzing");
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [modernSummaryMode, setModernSummaryMode] = useState<"modern" | "terminal">(() => {
    const saved = localStorage.getItem("queue-summary-display-mode");
    return saved === "terminal" ? "terminal" : "modern";
  });
  const [modernSummaryLength, setModernSummaryLength] = useState<SummaryLength>(() => {
    const saved = localStorage.getItem("queue-summary-length");
    return saved === "brief" || saved === "medium" || saved === "detailed" ? saved : "medium";
  });
  const [modernSummaryFocus, setModernSummaryFocus] = useState<SummaryFocus>(() => {
    const saved = localStorage.getItem("queue-summary-focus");
    return saved === "key-points" || saved === "actionable" || saved === "background" ? saved : "key-points";
  });
  const [summaryPanelWidth, setSummaryPanelWidth] = useState(() => {
    const saved = localStorage.getItem("queue-summary-width");
    const parsed = saved ? parseInt(saved, 10) : NaN;
    return Number.isNaN(parsed) ? 320 : parsed;
  });
  const transcriptCacheRef = useRef<Map<string, string>>(new Map());
  const transcriptFetchInFlightRef = useRef<Set<string>>(new Set());

  const [selectedProvider, setSelectedProvider] = useState<AssistantProviderId>(() =>
    getStoredAssistantProvider("openai"),
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrollViewMode, setScrollViewMode] = useState<"document" | "extracts" | "cards">("document");
  // Assistant panel visibility — persisted across sessions. The floating toggle
  // was removed in a prior refactor (queue-scroll-mode-ui-fix); restored here so
  // the user can show/hide the assistant from the scroll-mode top bar without it
  // overlapping audiobook controls (the original conflict).
  const [isAssistantVisible, setIsAssistantVisible] = useState<boolean>(() => {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem("assistant-panel-visible") !== "false";
  });
  const mobileAssistant = useMobileAssistantController();
  const mobileShell = useMobileShell();
  const toggleAssistantVisibility = useCallback(() => {
    if (mobileShell && mobileAssistant) {
      void (async () => { if (document.fullscreenElement) await document.exitFullscreen(); requestAnimationFrame(() => mobileAssistant.open()); })();
      return;
    }
    setIsAssistantVisible((prev) => {
      const next = !prev;
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("assistant-panel-visible", String(next));
      }
      return next;
    });
  }, [mobileShell, mobileAssistant]);
  const isMobile = mobileShell;
  const { viewportWidth } = usePresentation();
  const canFitAssistant = viewportWidth >= READER_MIN_WIDTH + ASSISTANT_MIN_WIDTH;
  const [rssSelectedText, setRssSelectedText] = useState("");
  const lastRssSelectionRef = useRef("");
  const activeRssSelection = rssSelectedText || lastRssSelectionRef.current;
  const MAX_SELECTION_CHARS = 10000;
  // Persist provider selection
  useEffect(() => {
    persistAssistantProvider(selectedProvider);
  }, [selectedProvider]);

  // Reset view mode and hide controls when scrolling to a new item
  useEffect(() => {
    setScrollViewMode("document");
    setShowControls(false);
  }, [currentIndex]);

  // Synchronize rating controls visibility with overlay controls on mobile
  useEffect(() => {
    if (isMobile) {
      setShowRatingControls(showControls);
    }
  }, [showControls, isMobile]);

  const providers = [
    { id: "openai", name: "OpenAI", icon: Sparkle, color: "text-green-500" },
    { id: "anthropic", name: "Anthropic", icon: ChatCircle, color: "text-orange-500" },
    { id: "gemini", name: "Gemini", icon: Sparkle, color: "text-blue-400" },
    { id: "deepseek", name: "DeepSeek", icon: Waves, color: "text-blue-500" },
    { id: "ollama", name: "Ollama", icon: Code, color: "text-blue-500" },
    { id: "openrouter", name: "OpenRouter", icon: Sliders, color: "text-purple-500" },
    { id: "custom", name: "Custom", icon: Sliders, color: "text-teal-500" },
  ] as const;

  // Popup state
  const [activeExtractForCloze, setActiveExtractForCloze] = useState<{ id: string, text: string, extractContent?: string, range: [number, number] } | null>(null);
  const [activeExtractForQA, setActiveExtractForQA] = useState<string | null>(null);
  const [isExtractDialogOpen, setIsExtractDialogOpen] = useState(false);
  const [flashcardStudioSeed, setFlashcardStudioSeed] = useState<{ key: string; documentId?: string | null; excerpt?: string; draftCardType?: "qa" | "cloze" | "image-occlusion" | null; imageAssetId?: string; resetDraftCards?: boolean; autoEditDraft?: boolean; extractId?: string } | null>(null);
  const [editingLearningItem, setEditingLearningItem] = useState<LearningItem | null>(null);

  const handleEditInStudio = (card: LearningItem) => {
    const canonicalId = card.id.replace(/^flashcard-/, "");
    const canonicalCard = card.id.startsWith("flashcard-") ? { ...card, id: canonicalId } : card;
    const interactionMetadata =
      (canonicalCard as any).interaction_metadata ?? (canonicalCard as any).interactionMetadata;
    const occlusionAssetId = interactionMetadata?.imageOcclusionAssetId;
    setEditingLearningItem(null);
    if (occlusionAssetId) {
      window.dispatchEvent(
        new CustomEvent("plethora:create-image-occlusion", {
          detail: { assetId: occlusionAssetId, documentId: canonicalCard.document_id ?? undefined },
        })
      );
      return;
    }
    setFlashcardStudioSeed({
      key: `queue-edit-${canonicalCard.id}-${Date.now()}`,
      documentId: canonicalCard.document_id ?? null,
      excerpt: canonicalCard.question || canonicalCard.cloze_text || "",
      resetDraftCards: true,
    });
  };

  const lastScrollTime = useRef(0);
  const scrollCooldown = 500; // ms between scroll actions
  const containerRef = useRef<HTMLDivElement>(null);
  const [mobileExtractRatingFooter, setMobileExtractRatingFooter] = useState<HTMLDivElement | null>(null);
  const rssContentRef = useRef<HTMLDivElement>(null);
  // Tracks whether the current flashcard's answer is revealed, so the global
  // 1-4 rating keys follow the card's own "reveal before rating" rule.
  const flashcardRevealedRef = useRef(false);
  const handleFlashcardReveal = useCallback((revealed: boolean) => {
    flashcardRevealedRef.current = revealed;
  }, []);
  // handleRating is declared below the keydown effect that calls it; route the
  // call through this ref (kept current by an effect) to avoid a TDZ error.
  const rateCurrentItemRef = useRef<(rating: number, grade?: number) => void>(() => {});

  // Mobile PWA text selection state for RSS items
  const [mobileRssSelection, setMobileRssSelection] = useState<{
    text: string;
    /** Selection plus surrounding article text, used as the AI passage. */
    passage: string;
    position: { x: number; y: number };
    showButton: boolean;
  }>({ text: "", passage: "", position: { x: 0, y: 0 }, showButton: false });
  // The actions sheet owns dismissal once open, so a selection cleared by
  // focusing the sheet's own input must not close it.
  const mobileRssSheetOpenRef = useRef(false);
  useEffect(() => {
    mobileRssSheetOpenRef.current = mobileRssSelection.showButton;
  }, [mobileRssSelection.showButton]);

  // Dictionary lookup state for RSS selections
  const [dictionaryResult, setDictionaryResult] = useState<DictionaryResult | null>(null);
  const [isDictionaryLoading, setIsDictionaryLoading] = useState(false);
  // `isMobile` (declared above via useMobileShell()) drives the touch selection
  // UI. The old `isPWA()` gate made it unreachable in the native Android/iOS
  // build; useMobileShell() covers native phones/tablets and narrow browsers.

  const buildQueueExtractSourceContext = useCallback((params: {
    documentId: string;
    title: string;
    sourceKind: ExtractSourceContext["sourceKind"];
  }): ExtractSourceContext => ({
    documentId: params.documentId,
    sourceTitle: params.title,
    sourceKind: params.sourceKind,
    queueType: "queue-scroll",
  }), []);

  const openExtractInDocumentTab = useCallback((params: {
    documentId: string;
    documentTitle: string;
    extract: Extract;
    sourceContext: ExtractSourceContext;
  }) => {
    addTab({
      title: params.documentTitle,
      icon: <TextT className="w-4 h-4 text-muted-foreground" />,
      type: "document-viewer",
      content: DocumentViewerTab,
      closable: true,
      data: {
        documentId: params.documentId,
        initialViewMode: "extracts",
        focusedExtractId: params.extract.id,
        extractSourceContext: params.sourceContext,
      },
    }, paneId);
  }, [addTab, paneId]);

  useEffect(() => {
    const savedRatedIds = sessionStorage.getItem(SESSION_KEYS.RATED_IDS);
    if (savedRatedIds) {
      try {
        setRatedDocumentIds(new Set(JSON.parse(savedRatedIds)));
      } catch {
        // ignore parse errors
      }
    }

    const savedReadRssIds = sessionStorage.getItem(SESSION_KEYS.READ_RSS_IDS);
    if (savedReadRssIds) {
      try {
        setReadRssItemIds(new Set(JSON.parse(savedReadRssIds)));
      } catch {
        // ignore parse errors
      }
    }

    const savedItemsReviewed = sessionStorage.getItem(SESSION_KEYS.ITEMS_REVIEWED);
    if (savedItemsReviewed) {
      setItemsReviewedThisSession(parseInt(savedItemsReviewed, 10) || 0);
    }
  }, []);

  useEffect(() => {
    sessionStorage.setItem(SESSION_KEYS.RATED_IDS, JSON.stringify(Array.from(ratedDocumentIds)));
  }, [ratedDocumentIds]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_KEYS.READ_RSS_IDS, JSON.stringify(Array.from(readRssItemIds)));
  }, [readRssItemIds]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_KEYS.ITEMS_REVIEWED, String(itemsReviewedThisSession));
  }, [itemsReviewedThisSession]);

  // Image Save hover listener for RSS articles / direct images inside QueueScrollPage
  useEffect(() => {
    const handleMouseOver = (e: MouseEvent) => {
      const img = resolveHoveredImageElement(e.target, window.document);
      if (img && rssContentRef.current?.contains(img)) {
        const src = img.currentSrc || img.src || img.getAttribute("src") || "";
        if (!src) return;
        const rect = img.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        window.dispatchEvent(
          new CustomEvent("image-hover", {
            detail: {
              src,
              sourceLabel: "Article figure",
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
      const img = resolveHoveredImageElement(e.target, window.document);
      if (img && rssContentRef.current?.contains(img)) {
        window.dispatchEvent(new CustomEvent("image-leave"));
      }
    };

    const doc = window.document;
    doc.addEventListener("mouseover", handleMouseOver);
    doc.addEventListener("mouseout", handleMouseOut);

    return () => {
      doc.removeEventListener("mouseover", handleMouseOver);
      doc.removeEventListener("mouseout", handleMouseOut);
    };
  }, []);

  const handleExtractUpdate = useCallback((extractId: string, updates: { content: string; html_content?: string; notes?: string }) => {
    setScrollItems(prev => prev.map((item) => (
      item.type === "extract" && item.extract?.id === extractId
        ? {
            ...item,
            extract: {
              ...item.extract,
              content: updates.content,
              ...(updates.html_content !== undefined ? { html_content: updates.html_content } : {}),
              notes: updates.notes,
              date_modified: new Date().toISOString(),
            },
          }
        : item
    )));
  }, []);

  const updateRssSelection = useCallback(() => {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (!text) {
      setRssSelectedText("");
      return;
    }

    const container = rssContentRef.current;
    const anchorNode = selection?.anchorNode ?? null;
    const focusNode = selection?.focusNode ?? null;
    const selectionInContainer = !!container
      && ((anchorNode && container.contains(anchorNode)) || (focusNode && container.contains(focusNode)));
    if (!selectionInContainer) {
      setRssSelectedText("");
      return;
    }

    if (text.length > MAX_SELECTION_CHARS) {
      setRssSelectedText("");
      return;
    }

    setRssSelectedText(text);
    lastRssSelectionRef.current = text;
  }, [MAX_SELECTION_CHARS]);

  const clearRssTextSelection = useCallback(() => {
    setRssSelectedText("");
    lastRssSelectionRef.current = "";
    setDictionaryResult(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  const documentsMap = useMemo(() => {
    const map = new Map<string, typeof documents[number]>();
    for (let i = 0; i < documents.length; i++) {
      const d = documents[i];
      map.set(d.id, d);
    }
    return map;
  }, [documents]);

  // Filter documents
  // When a custom semantic cluster is active, use those items as the base queue instead
  const documentQueueItems = useMemo(() => {
    const baseItems = customSubset ?? allQueueItems;
    return baseItems.filter((item) => {
      if (item.itemType !== "document") return false;
      if (ratedDocumentIds.has(item.documentId)) return false;
      const doc = documentsMap.get(item.documentId);
      if (!doc) return false;
      if (doc.isDismissed || doc.isArchived) return false;
      return true;
    });
  }, [allQueueItems, customSubset, documentsMap, ratedDocumentIds]);

  const videoExtractQueueItems = useMemo(() => {
    const baseItems = customSubset ?? allQueueItems;
    return baseItems.filter((item) => {
      if (item.itemType !== "video-extract") return false;
      const id = item.entityId ?? item.id;
      if (ratedVideoExtractIds.has(id)) return false;
      if (removedIdsRef.current.has(id)) return false;
      const doc = documentsMap.get(item.documentId);
      if (!doc || doc.isDismissed || doc.isArchived) return false;
      return true;
    });
  }, [allQueueItems, customSubset, documentsMap, ratedVideoExtractIds]);

  // Smart start position calculation
  const calculateSmartStart = useCallback(async (totalItems: number) => {
    if (totalItems === 0) return { position: 0, shouldShowToast: false, lastPosition: 0 };

    const lastPositionStr = sessionStorage.getItem(SESSION_KEYS.LAST_POSITION);
    const lastPosition = lastPositionStr ? parseInt(lastPositionStr, 10) : undefined;

    try {
      const response = await getSmartStartPosition({
        total_items: totalItems,
        last_session_position: lastPosition,
        items_reviewed_this_session: itemsReviewedThisSession,
        // Use timestamp as seed for reproducible variety
        seed: Date.now(),
      });

      return {
        position: response.start_position,
        shouldShowToast: response.is_resuming && lastPosition !== undefined && lastPosition > 0,
        lastPosition: lastPosition ?? 0,
      };
    } catch (error) {
      console.error("Failed to get smart start position:", error);
      return { position: 0, shouldShowToast: false, lastPosition: 0 };
    }
  }, [itemsReviewedThisSession]);

  // IMPORTANT: Await loadDocuments() to prevent race condition in YouTube filter
  // Now uses smart start position for variety
  useEffect(() => {
    let cancelled = false;
    const loadAllData = async () => {
      setIsLoadingData(true);

      try {
        // This ensures the YouTube filter has all documents loaded before computing
        await loadDocuments();
        if (useQueueStore.getState().items.length === 0) {
          await loadQueue();
        }

        const syncRevisionAtStart = getReviewSyncRevision();
        const [rawDueItems, extracts] = await Promise.all([
          getDueItems(strictCollectionId),
          getDueExtracts(strictCollectionId),
        ]);
        if (cancelled) return;
        const dueItems = filterStaleDueLearningItems(rawDueItems, syncRevisionAtStart);
        setDueFlashcards(dueItems.map(normalizeLearningItem).filter((item): item is LearningItem => item !== null && !item.is_suspended));
        setDueExtracts(extracts);
      } catch (error) {
        console.error("Failed to load review items:", error);
      } finally {
        if (!cancelled) setIsLoadingData(false);
      }
    };
    void loadAllData();
    return () => { cancelled = true; };
  }, [strictCollectionId]);

  // Restore the exact last-viewed position once items are loaded, falling back to
  // the backend "smart start" (engagement-variety) algorithm only for a genuinely
  // fresh session. This makes "navigate away → back to Scroll Mode" land on the
  // exact item the user was reading, and also survives closing/reopening the tab
  // (position is persisted into tab.data + sessionStorage on every index change).
  const restoredPositionRef = useRef(false);
  useEffect(() => {
    if (strictManual || scrollItems.length === 0 || currentIndex !== 0 || restoredPositionRef.current) {
      return;
    }

    // 1. Try the persisted position from this tab's data (survives tab close/reopen).
    let restoredIndex: number | null = null;
    const persistedIndex = activeTabQueueData.persistedCurrentIndex;
    if (typeof persistedIndex === "number" && persistedIndex > 0 && persistedIndex < scrollItems.length) {
      restoredIndex = persistedIndex;
    }

    // 2. Fall back to the session-storage position (survives app reload within a session).
    if (restoredIndex === null) {
      const lastPositionStr = sessionStorage.getItem(SESSION_KEYS.LAST_POSITION);
      const lastPosition = lastPositionStr ? parseInt(lastPositionStr, 10) : NaN;
      if (!Number.isNaN(lastPosition) && lastPosition > 0 && lastPosition < scrollItems.length) {
        restoredIndex = lastPosition;
      }
    }

    if (restoredIndex !== null) {
      // Exact restore — do NOT run the engagement-variety algorithm here.
      restoredPositionRef.current = true;
      setCurrentIndex(restoredIndex);
      setRenderedIndex(restoredIndex);
      return;
    }

    // 3. Genuinely fresh session — run the smart-start algorithm for variety.
    restoredPositionRef.current = true;
    calculateSmartStart(scrollItems.length).then(result => {
      const { position: startPos, shouldShowToast, lastPosition } = result;
      if (startPos > 0) {
        setCurrentIndex(startPos);
        setRenderedIndex(startPos);

        if (activeTabId) {
          patchTabData(activeTabId, {
            currentIndex: startPos,
            renderedIndex: startPos,
            sessionTimestamp: Date.now(),
          });
        }

        // Only show toast when position is actually applied
        if (shouldShowToast) {
          toast.info(t("queueScroll.resuming"), t("queueScroll.resumingPosition", { position: lastPosition + 1, total: scrollItems.length }));
        }
      }
    });
  }, [strictManual, scrollItems.length, currentIndex, calculateSmartStart, activeTabId, patchTabData, toast, activeTabQueueData.persistedCurrentIndex]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_KEYS.LAST_POSITION, String(currentIndex));

    if (activeTabId) {
      patchTabData(activeTabId, { currentIndex, renderedIndex });
    }
  }, [currentIndex, renderedIndex, activeTabId, patchTabData]);

  // Load/fetch full content for the active RSS item in the queue
  useEffect(() => {
    const currentItem = scrollItems[currentIndex];
    if (!currentItem || currentItem.type !== "rss" || !showFullContent || !currentItem.rssItem) return;

    const item = currentItem.rssItem;
    const itemId = item.id;
    const itemLink = item.link;

    // 1. Already in memory map
    if (fullContentMap.has(itemId)) return;

    // 2. Already in object
    if (item.fullContent) {
      setFullContentMap((prev) => {
        const next = new Map(prev);
        next.set(itemId, item.fullContent!);
        return next;
      });
      return;
    }

    const loadContent = async () => {
      setLoadingFullContent((prev) => {
        const next = new Set(prev);
        next.add(itemId);
        return next;
      });
      setFullContentErrors((prev) => {
        const next = new Map(prev);
        next.delete(itemId);
        return next;
      });

      try {
        // Try getting cached content first
        const cached = await getArticleFullContent(itemId);
        if (cached?.content) {
          setFullContentMap((prev) => {
            const next = new Map(prev);
            next.set(itemId, cached.content!);
            return next;
          });
          // Update item in scroll list to keep it updated
          setScrollItems((prev) =>
            prev.map((si) =>
              si.type === "rss" && si.rssItem?.id === itemId
                ? {
                    ...si,
                    rssItem: {
                      ...si.rssItem,
                      fullContent: cached.content,
                      fullContentFetchedAt: cached.fetchedAt,
                    } as any,
                  }
                : si
            )
          );
        } else {
          // Fetch from network/API
          const result = await fetchArticleFullContent(itemId, itemLink);
          if (result.success && result.fullContent) {
            setFullContentMap((prev) => {
              const next = new Map(prev);
              next.set(itemId, result.fullContent!);
              return next;
            });
            // Update item in scroll list
            setScrollItems((prev) =>
              prev.map((si) =>
                si.type === "rss" && si.rssItem?.id === itemId
                  ? {
                      ...si,
                      rssItem: {
                        ...si.rssItem,
                        fullContent: result.fullContent,
                        fullContentFetchedAt: result.fetchedAt,
                      } as any,
                    }
                  : si
              )
            );
          } else {
            setFullContentErrors((prev) => {
              const next = new Map(prev);
              next.set(itemId, result.error || "Failed to fetch full article content");
              return next;
            });
          }
        }
      } catch (err) {
        setFullContentErrors((prev) => {
          const next = new Map(prev);
          next.set(itemId, err instanceof Error ? err.message : "Unknown error occurred");
          return next;
        });
      } finally {
        setLoadingFullContent((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      }
    };

    void loadContent();
  }, [currentIndex, showFullContent, scrollItems]);

  // Cache for `getStableRandom` — a deterministic per-id jitter used when
  // mapping due pools to scroll items, so re-renders don't reshuffle.
  const stableRandomCacheRef = useRef<Map<string, number>>(new Map());

  const getStableRandom = useCallback((str: string, offset: number = 0): number => {
    const key = str + "|" + offset;
    const cache = stableRandomCacheRef.current;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    hash = ((hash << 5) - hash) + offset;
    hash = hash & hash;
    const val = Math.abs(hash) / 2147483647;
    if (cache.size > 2048) {
      const first = cache.keys().next().value;
      if (first) cache.delete(first);
    }
    cache.set(key, val);
    return val;
  }, []);

  // Build/rebuild the composed session from its external inputs. Rating and
  // dismissal mutate the established session in place via
  // `advanceAfterRemoval`; rebuilding when that lock is released would restart
  // the mix at the current numeric index and replace the queued successor.
  const wasRatingOnLastBuildEffectRunRef = useRef(false);

  // Mirrors of scrollItems/currentIndex for the async build path. The build
  // effect's dependency array deliberately excludes them, so by the time an
  // async build completes its closure would hold pre-rating state; the refs
  // are synced after every commit (and at each `applySessionItems` write), so
  // a rebuild always reconciles against the session the user is looking at.
  const scrollItemsRef = useRef<ScrollItem[]>([]);
  const currentIndexRef = useRef(0);
  useEffect(() => {
    scrollItemsRef.current = scrollItems;
    currentIndexRef.current = currentIndex;
  }, [scrollItems, currentIndex]);

  // Whether a dropped current item can still be meaningfully presented. A
  // rebuild that no longer contains the item in view re-inserts it — unless
  // its backing entity was deleted, suspended, or rated elsewhere, in which
  // case the session advances off it exactly once (the spec's
  // external-removal path; identical to today's wholesale replacement).
  const canPresentItem = useCallback((item: ScrollItem): boolean => {
    if (!item) return false;
    if (removedIdsRef.current.has(item.id)) return false;
    switch (item.type) {
      case "document": {
        if (!item.documentId || ratedDocumentIds.has(item.documentId) || removedIdsRef.current.has(item.documentId)) return false;
        const doc = documentsMap.get(item.documentId);
        return !!doc && !doc.isArchived && !doc.isDismissed;
      }
      case "flashcard":
        return !!item.learningItem && !ratedFlashcardIds.has(item.learningItem.id) && !removedIdsRef.current.has(item.learningItem.id);
      case "extract":
        return !!item.extract && !ratedExtractIds.has(item.extract.id) && !removedIdsRef.current.has(item.extract.id);
      case "video-extract":
        return !!item.videoExtract
          && !ratedVideoExtractIds.has(item.videoExtract.id)
          && !removedIdsRef.current.has(item.videoExtract.id);
      case "rss":
        return (!item.rssItem || !readRssItemIds.has(item.rssItem.id)) && !(item.rssItem && removedIdsRef.current.has(item.rssItem.id));
      default:
        return true;
    }
  }, [documentsMap, ratedDocumentIds, ratedFlashcardIds, ratedExtractIds, ratedVideoExtractIds, readRssItemIds]);

  // The single write point for session rebuilds: re-anchor the item in view
  // by id before replacing the list, so a rebuild — whatever triggered it —
  // can never displace or drop it. currentIndex and renderedIndex move
  // together with no transition: the item on screen does not change, so
  // there is nothing to animate. Intentional advances (`advanceAfterRemoval`,
  // `goToNext`/`goToPrevious`, neural mode's own writes) bypass this helper —
  // they own the index.
  const applySessionItems = useCallback((nextItems: ScrollItem[]) => {
    const prevItems = scrollItemsRef.current;
    const prevIndex = currentIndexRef.current;
    const current = prevItems[prevIndex];
    const currentId = current?.id ?? null;

    const barrierFiltered = nextItems.filter((item) => {
      if (removedIdsRef.current.has(item.id)) return false;
      if (item.type === "flashcard" && item.learningItem && removedIdsRef.current.has(item.learningItem.id)) return false;
      if (item.type === "extract" && item.extract && removedIdsRef.current.has(item.extract.id)) return false;
      if (item.type === "video-extract" && item.videoExtract && removedIdsRef.current.has(item.videoExtract.id)) return false;
      if (item.type === "document" && item.documentId && removedIdsRef.current.has(item.documentId)) return false;
      return true;
    });

    let items = barrierFiltered;
    let nextIndex: number;
    if (
      currentId === null ||
      barrierFiltered.some((it) => it.id === currentId) ||
      (!strictManual && canPresentItem(current))
    ) {
      const reconciled = reanchorSessionPosition(prevItems, currentId, barrierFiltered);
      items = reconciled.items;
      nextIndex = reconciled.currentIndex;
    } else {
      nextIndex = Math.min(prevIndex, Math.max(0, barrierFiltered.length - 1));
    }
    scrollItemsRef.current = items;
    currentIndexRef.current = nextIndex;
    setScrollItems(items);
    setCurrentIndex(nextIndex);
    setRenderedIndex(nextIndex);
  }, [canPresentItem, strictManual]);

  useEffect(() => {
    const wasRating = wasRatingOnLastBuildEffectRunRef.current;
    wasRatingOnLastBuildEffectRunRef.current = isRating;
    if (!shouldBuildScrollSession({ isRating, wasRating })) return;
    // Neural mode owns scrollItems — the normal queue-build must not overwrite
    // the spreading-activation session, and `applySessionItems` below must
    // never re-anchor against it (its positions are consumed element-by-
    // element, not composed). This early return is what keeps the re-anchor
    // on this side of the boundary; it re-runs when neural mode is exited
    // (isNeuralMode flips to false, restoring the snapshot separately).
    if (isNeuralMode || (strictManual && (isLoadingData || (needsExternalPriorities && !externalPrioritiesLoaded)))) return;
    let cancelled = false;

    const orderManual = (items: ScrollItem[]) => items
      .map((item) => ({ item, key: scrollManualKey(item, documentsMap, externalPriorities) }))
      .sort((a, b) => compareManualQueueOrder(a.key, b.key))
      .map(({ item }) => item);

    const loadPodcastItems = async (): Promise<ScrollItem[]> => {
      const podcastSettings = settings.podcastQueue ?? defaultSettings.podcastQueue;
      if (podcastSettings.includeInQueue) {
        try {
          const episodes = await getEpisodeQueue();
          // Filter to unplayed if unreadOnly is enabled
          const filteredEpisodes = podcastSettings.unreadOnly
            ? episodes.filter((ep) => !ep.played)
            : [...episodes];
          filteredEpisodes.sort((a, b) => (externalPriorities[`podcast-episode:${b.id}`] ?? 50) - (externalPriorities[`podcast-episode:${a.id}`] ?? 50));

          // Limit to maxItemsPerSession
          const limitedEpisodes = podcastSettings.maxItemsPerSession > 0
            ? filteredEpisodes.slice(0, podcastSettings.maxItemsPerSession)
            : filteredEpisodes;

          return limitedEpisodes.map((ep) => ({
            id: `podcast-${ep.id}`,
            type: "podcast" as const,
            documentTitle: ep.title,
            podcastEpisode: ep,
            category: "podcast",
            estimatedTime: ep.duration ? Math.ceil(ep.duration / 60) : 30,
            engagementScore: 5 + getStableRandom(ep.id, 5) * 2,
          }));
        } catch (error) {
          console.warn("[QueueScroll] Failed to load podcast episodes for queue:", error);
        }
      }

      return [];
    };

    const buildScrollItems = async () => {
      const customQueueItems = activeTabQueueData.customQueueItems;
      const queueScrollMode = activeTabQueueData.queueScrollMode;
      const guidedStageKey = activeTabQueueData.guidedStageKey;

      if (queueScrollMode === "queue-list" || (customQueueItems && customQueueItems.length > 0)) {
        const sourceQueueItems = customQueueItems ?? (strictManual ? allQueueItems : documentQueueItems);

        const extractsMap = new Map(dueExtracts.map((e) => [e.id, e]));
        const flashcardsMap = new Map(dueFlashcards.map((f) => [f.id, f]));

        // Queue extracts that are not part of the currently-due set have no
        // entry in `extractsMap`; their queue rows only carry a bounded
        // `learningHint` preview. Resolve the real extract content up front,
        // in one batched fetch, so each card renders the extract's full
        // content instead of a truncated synthetic stand-in.
        const resolvedExtractsMap = await resolveMissingExtractContent(
          sourceQueueItems,
          extractsMap,
          getExtract,
          ratedExtractIds,
          resolvedExtractCacheRef.current,
        );
        const resolvedCards = await resolveMissingQueueCards(sourceQueueItems, flashcardsMap, getLearningItem, ratedFlashcardIds);
        if (cancelled) return;
        if (resolvedCards.failures.length > 0) toast.error(t("queueScroll.cardsUnavailable"));

        const isFromCustomSnapshot = Boolean(customQueueItems && customQueueItems.length > 0);
        const endOfTodayMs = endOfUtcDayMs();
        const sequentialItems: ScrollItem[] = sourceQueueItems
          .map((item) => {
            const sourceDocument = documentsMap.get(item.documentId);
            if ((strictManual || guidedStageKey) && (sourceDocument?.isArchived || sourceDocument?.isDismissed)) return null;
            if (item.itemType === "extract") {
              // Skip extracts already reviewed/dismissed this session — without
              // this, the rebuild re-inserts them (customQueueItems is static).
              if (item.extractId && ratedExtractIds.has(item.extractId)) return null;
              if (!item.extractId && ratedExtractIds.has(item.id)) return null;
              const extractId = item.extractId ?? item.id;
              const extractObj = extractsMap.get(extractId) ?? resolvedExtractsMap.get(extractId);
              // Omit extracts whose content cannot be resolved (e.g. deleted)
              // rather than rendering a blank or truncated card.
              if (!extractObj) return null;
              if (
                isFromCustomSnapshot &&
                isRescheduledPastToday(extractObj.next_review_date, item.dueDate, endOfTodayMs)
              ) {
                return null;
              }
              const doc = documentsMap.get(item.documentId);
              return {
                id: item.id.startsWith("extract-") ? item.id : `extract-${extractId}`,
                type: "extract" as const,
                documentTitle: item.documentTitle || doc?.title || t("queueScroll.unknownDocument"),
                extract: extractObj,
                category: item.category ?? doc?.category ?? "extracts",
                estimatedTime: item.estimatedTime ?? 3,
                engagementScore: item.priority ?? 5,
                queuePriority: resolveQueueItemDisplaySlider(item),
              } as ScrollItem;
            }

            if (item.itemType === "learning-item") {
              // Skip flashcards already reviewed/dismissed this session — without
              // this, the rebuild re-inserts them (customQueueItems is static).
              const rawCardId = item.learningItemId ?? item.id;
              const cardId = rawCardId.replace(/^flashcard-/, "");
              if (
                ratedFlashcardIds.has(cardId) ||
                ratedFlashcardIds.has(rawCardId) ||
                ratedFlashcardIds.has(item.id)
              ) {
                return null;
              }
              const cardObj =
                flashcardsMap.get(cardId) ??
                flashcardsMap.get(rawCardId) ??
                resolvedCards.cards.get(cardId) ??
                resolvedCards.cards.get(rawCardId);
              if (!cardObj || cardObj.is_suspended) return null;
              if (
                isFromCustomSnapshot &&
                isRescheduledPastToday(cardObj.due_date, item.dueDate, endOfTodayMs)
              ) {
                return null;
              }
              const canonicalCard = cardObj.id.startsWith("flashcard-")
                ? { ...cardObj, id: cardObj.id.replace(/^flashcard-/, "") }
                : cardObj;
              return {
                id: item.id.startsWith("flashcard-") ? item.id : `flashcard-${canonicalCard.id}`,
                type: "flashcard" as const,
                documentTitle: item.documentTitle || (canonicalCard.question ? canonicalCard.question.substring(0, 50) : ""),
                learningItem: canonicalCard,
                category: item.tags?.[0] ?? "flashcards",
                estimatedTime: item.estimatedTime ?? 2,
                engagementScore: item.priority ?? 5,
                queuePriority: resolveQueueItemDisplaySlider(item),
              } as ScrollItem;
            }

            if (item.itemType === "rss-article") {
              return {
                id: item.id.startsWith("rss-") ? item.id : `rss-${item.id}`,
                type: "rss" as const,
                documentTitle: item.documentTitle,
                rssItem: (item as any).rssItem,
                rssFeed: (item as any).rssFeed,
                category: (item as any).rssFeed?.category ?? "rss",
                estimatedTime: item.estimatedTime ?? 5,
                engagementScore: 10,
                queuePriority: resolveQueueItemDisplaySlider(item),
              } as ScrollItem;
            }

            if (item.itemType === "video-extract") {
              const extractId = item.entityId || item.id;
              if (ratedVideoExtractIds.has(extractId)) return null;
              if (typeof item.startTime !== "number" || typeof item.endTime !== "number") return null;
              const doc = documentsMap.get(item.documentId);
              return {
                id: `video-extract-${extractId}`,
                type: "video-extract" as const,
                documentId: item.documentId,
                documentTitle: item.entityTitle ?? item.documentTitle,
                videoExtract: {
                  id: extractId,
                  title: item.entityTitle ?? item.documentTitle,
                  documentId: item.documentId,
                  sourceTitle: doc?.title ?? item.documentTitle,
                  startTime: item.startTime,
                  endTime: item.endTime,
                  reviewCount: item.reps ?? 0,
                  nextReviewDate: item.dueDate,
                  firstSeenAt: null,
                },
                category: item.category ?? doc?.category ?? "video",
                estimatedTime: item.estimatedTime ?? 5,
                engagementScore: item.priority ?? 5,
                queuePriority: resolveQueueItemDisplaySlider(item),
              } as ScrollItem;
            }

            // Default: document
            // Skip documents already rated/dismissed this session — without
            // this, the rebuild re-inserts them (customQueueItems is static),
            // so Dismiss looked like it advanced and then reloaded the item.
            if (item.documentId && ratedDocumentIds.has(item.documentId)) return null;
            const doc = documentsMap.get(item.documentId);
            if (doc?.isArchived || doc?.isDismissed) return null;
            if (
              isFromCustomSnapshot &&
              isRescheduledPastToday(doc?.nextReadingDate, item.dueDate, endOfTodayMs)
            ) {
              return null;
            }
            return {
              id: item.id,
              type: "document" as const,
              documentId: item.documentId,
              documentTitle: item.documentTitle,
              category: doc?.category ?? item.tags?.[0] ?? "uncategorized",
              estimatedTime: item.estimatedTime ?? 10,
              engagementScore: item.priority ?? 5,
              queuePriority: resolveQueueItemDisplaySlider(item),
              hasAudioEdition: item.hasAudioEdition,
              audioEditionId: item.audioEditionId,
            } as ScrollItem;
          })
          .filter((item): item is ScrollItem => item !== null);

        // The sequential source is usually the already-filtered queue list, but
        // when a tab was opened without items (`documentQueueItems` fallback)
        // apply the same item-type gate so the selection is still honoured.
        const gatedSequentialItems = gateScrollItemsByType(
          sequentialItems,
          activeTabQueueData.itemTypes,
        );

        if (guidedStageKey) {
          const kind = activeTabQueueData.guidedStageKind;
          const podcasts = kind === "media" || kind === "mixed" || kind === "incremental" ? await loadPodcastItems() : [];
          const rssSettings = settings.rssQueue ?? defaultSettings.rssQueue;
          let rss: ScrollItem[] = [];
          if (kind !== "media" && rssSettings.includeInQueue) {
            const source = await (rssSettings.unreadOnly
              ? getUnreadItemsAuto()
              : getSubscribedFeedsAuto().then(feeds => feeds.flatMap(feed => feed.items.map(item => ({ feed, item })))))
              .catch(() => []);
            const maxAgeMs = rssSettings.maxItemAgeDays * 86_400_000;
            rss = source.filter(({ feed, item }) =>
              !rssSettings.excludedFeedIds.includes(feed.id) &&
              (!rssSettings.includedFeedIds.length || rssSettings.includedFeedIds.includes(feed.id)) &&
              (!maxAgeMs || !(Date.now() - Date.parse(item.pubDate) > maxAgeMs)) &&
              !readRssItemIds.has(item.id))
              .sort((a, b) => (externalPriorities[`rss-article:${b.item.id}`] ?? 50) -
                (externalPriorities[`rss-article:${a.item.id}`] ?? 50) ||
                (rssSettings.preferRecent ? Date.parse(b.item.pubDate) - Date.parse(a.item.pubDate) : 0))
              .slice(0, rssSettings.maxItemsPerSession || source.length)
              .map(({ feed, item }) => ({
                id: `rss-${item.id}`, type: "rss", documentTitle: item.title, rssItem: item, rssFeed: feed,
              }));
          }
          if (cancelled) return;
          const items = dedupeById([...gatedSequentialItems, ...rss, ...podcasts]);
          applySessionItems(strictManual ? orderManual(items) : items);
          setCompositionReport(null);
          setBuiltGuidedStage(guidedStageKey);
          return;
        }

        if (strictManual) {
          applySessionItems(orderManual(dedupeById(gatedSequentialItems)));
          setCompositionReport(null);
          return;
        }

        // Partition the source rows into the three composition pools. RSS
        // articles draw from the Documents share, mirroring the optimal path.
        const documentPool = gatedSequentialItems.filter(
          (item) => item.type === "document" || item.type === "rss"
        );
        const extractPool = gatedSequentialItems.filter(
          (item) => item.type === "extract" || item.type === "video-extract"
        );
        const flashcardPool = gatedSequentialItems.filter((item) => item.type === "flashcard");

        // The composition targets apply here too, with the Queue item-type
        // toggles taking precedence: an unchecked type contributes no items
        // and its share is redistributed across the checked types. (The
        // zeroing matters for the top-ups below — without it, an unchecked
        // type's share would pull due items of that type back into the
        // session from outside the gated list.)
        const itemTypes = activeTabQueueData.itemTypes;
        const sequentialTargets = {
          documents: settings.scrollQueue.composition.documents,
          extracts:
            itemTypes.extracts === false ? 0 : settings.scrollQueue.composition.extracts,
          flashcards:
            itemTypes.learningItems === false ? 0 : settings.scrollQueue.composition.flashcards,
        };
        const composed = composeSession({
          targets: sequentialTargets,
          available: {
            documents: documentPool.length,
            extracts: extractPool.length,
            flashcards: flashcardPool.length,
          },
        });

        // Top up under-supplied pools from the same due pools the optimal path
        // uses, deduplicated by item id with the source rows taking priority
        // within their own type — this is what makes "reading queue +
        // Flashcards at 55%" produce flashcards. A hand-picked semantic
        // cluster (customSubset) is exempt: composition governs counts within
        // the cluster but never introduces items from outside it.
        //
        // Documents are topped up too: when the active filter returned few or
        // no documents (e.g. a flashcard-leaning "Due All" list), pull due
        // documents from the wider queue store so the Documents slider can
        // still be honoured. Without this, a flashcard-only source leaves the
        // document pool empty and the session degrades to sequential cards.
        let toppedDocuments = documentPool;
        let toppedExtracts = extractPool;
        let toppedFlashcards = flashcardPool;
        if (!customSubset) {
          if (composed.documents > documentPool.length) {
            toppedDocuments = dedupeById([
              ...documentPool,
              ...toDocumentScrollItems(
                documentQueueItems,
                documentsMap,
                getStableRandom,
              ),
            ]);
          }
          if (composed.extracts > extractPool.length) {
            toppedExtracts = dedupeById([
              ...extractPool,
              ...toExtractScrollItems(
                dueExtracts,
                documentsMap,
                t("queueScroll.unknownDocument"),
                getStableRandom,
              ),
              ...toVideoExtractScrollItems(
                videoExtractQueueItems,
                documentsMap,
                getStableRandom,
              ),
            ]);
          }
          if (composed.flashcards > flashcardPool.length) {
            toppedFlashcards = dedupeById([
              ...flashcardPool,
              ...toFlashcardScrollItems(dueFlashcards, getStableRandom),
            ]);
          }
        }

        // When the rows came from the Queue list, that list IS the preview of
        // this session: honour the composed per-type quota by walking the rows
        // IN LIST ORDER, so Scroll Mode replays what the user was just looking
        // at instead of a differently-sorted set of the same items. The list
        // already orders by the combined criterion (`orderQueueItems`), so
        // re-sorting here only made the two surfaces disagree.
        if (customQueueItems && customQueueItems.length > 0) {
          const { selected, shortfall } = selectByQuotaInOrder(gatedSequentialItems, composed);
          // Top-ups are the tail of each `topped*` array (dedupeById keeps the
          // pool items first). They were never in the list, so no position in
          // it can be faithful — append them rather than pretend otherwise.
          const extras = [
            ...toppedDocuments.slice(documentPool.length).slice(0, shortfall.documents),
            ...toppedExtracts.slice(extractPool.length).slice(0, shortfall.extracts),
            ...toppedFlashcards.slice(flashcardPool.length).slice(0, shortfall.flashcards),
          ];
          if (!cancelled) {
            setCompositionReport(null);
            applySessionItems([...selected, ...extras]);
          }
          return;
        }

        const nonReviewItems = toppedDocuments.slice(0, composed.documents);
        const limitedExtracts = toppedExtracts.slice(0, composed.extracts);
        const limitedFlashcards = toppedFlashcards.slice(0, composed.flashcards);

        // Order by combined criterion: priority (primary)
        // + topic/item proportion bias + stable per-id jitter. Higher-priority
        // items surface first, with a topic/item mix so a flashcard-heavy
        // source doesn't present all flashcards up front. Runs once per session
        // build (not per render), preserving resumability.
        const mixedItems = orderScrollItemsByCombinedCriterion([
          ...nonReviewItems,
          ...limitedFlashcards,
          ...limitedExtracts,
        ]);

        if (!cancelled) {
          setCompositionReport(null);
          applySessionItems(mixedItems);
        }
        return;
      }

      // When a custom semantic cluster is active, filter flashcards/extracts to only those
      // belonging to documents in the subset
      const subsetDocIds = customSubset
        ? new Set(customSubset.map(item => item.documentId))
        : null;
      const parentIsActive = (documentId: string) => {
        const parent = documentsMap.get(documentId);
        return !!parent && !parent.isArchived && !parent.isDismissed;
      };
      const activeFlashcards = dueFlashcards.filter((item) =>
        (!subsetDocIds || subsetDocIds.has(item.document_id)) &&
        (!strictManual || !item.document_id || parentIsActive(item.document_id)),
      );
      const activeExtracts = dueExtracts.filter((extract) =>
        (!subsetDocIds || subsetDocIds.has(extract.document_id)) &&
        (!strictManual || parentIsActive(extract.document_id)),
      );

      // Honour the composition shares: a type participates iff its share is
      // above 0. Gated at the source lists so composeSession and
      // orderScrollItemsByCombinedCriterion compute against real totals. The
      // Customize Queue toggles do not apply to the optimal path — the shares
      // are the sole control. Feed items (RSS, podcast) are not covered by
      // the shares and stay settings-driven, drawing from the Documents share.
      const compositionTargets = settings.scrollQueue.composition;
      const flashcardItems: ScrollItem[] = gateScrollItemsByComposition(
        toFlashcardScrollItems(activeFlashcards, getStableRandom),
        compositionTargets,
      );

      const docItems: ScrollItem[] = gateScrollItemsByComposition(
        toDocumentScrollItems(documentQueueItems, documentsMap, getStableRandom),
        compositionTargets,
      );

      let orderedDocItems = docItems;
      let readingContinuationActive = false;
      if (!strictManual && !customSubset) {
        try {
          const scopeDef = buildScrollReadingScope({
            scope: {
              collections: activeCollectionId ? [activeCollectionId] : null,
            },
            candidateDocuments: documents,
          });
          const runStorageKey = `plethora:reading-run:${scopeDef.scopeKey}`;
          let runId = readingRunIdRef.current.get(scopeDef.scopeKey);
          if (!runId && typeof sessionStorage !== "undefined") {
            runId = sessionStorage.getItem(runStorageKey) ?? undefined;
          }
          if (!runId) {
            runId = crypto.randomUUID();
            if (typeof sessionStorage !== "undefined") {
              sessionStorage.setItem(runStorageKey, runId);
            }
          }
          readingRunIdRef.current.set(scopeDef.scopeKey, runId);
          readingScopeRef.current = { ...scopeDef, run: runId };
          const preview = await previewReadingOffers({
            scope: scopeDef.scopeKey,
            run: runId,
            members: scopeDef.members,
            seen: [...activatedReadingDocIdsRef.current],
            failed: [...failedReadingDocIdsRef.current],
            now: Date.now(),
            limit: 10,
          });
          if (preview && !cancelled) {
            readingContinuationActive = true;
            readingOwnerRef.current = preview.owner;
            for (const id of preview.seen) {
              activatedReadingDocIdsRef.current.add(id);
            }
            preview.ids.forEach((id, idx) => {
              const reason = preview.reasons[idx];
              if (reason) offerReasonMapRef.current.set(id, reason);
            });
            const byId = new Map(docItems.map((item) => [item.documentId ?? item.id, item]));
            const prioritizedIds = [
              ...(preview.activeDocument ? [preview.activeDocument] : []),
              ...preview.ids.filter((id) => id !== preview.activeDocument),
            ];
            const rfpDocs: ScrollItem[] = [];
            for (const id of prioritizedIds) {
              const found = byId.get(id);
              if (found) rfpDocs.push(found);
            }
            if (rfpDocs.length > 0) {
              orderedDocItems = rfpDocs;
            }
          }
        } catch {
          // Fall back to existing queue order if continuation preview is unavailable.
        }
      }

      const rssSettings = settings.rssQueue ?? defaultSettings.rssQueue;
      let rssItems: ScrollItem[] = [];

      if (customSubset) {
        // If customSubset is active, we bypass settings and ONLY load RSS items explicitly selected in the cluster!
        const rssSubsets = customSubset.filter(item => item.itemType === "rss-article" as any);
        rssItems = rssSubsets.map(item => {
          const rssItem = (item as any).rssItem as RSSFeedItem;
          const rssFeed = (item as any).rssFeed as RSSFeed;
          return {
            id: item.id,
            type: "rss" as const,
            documentTitle: item.documentTitle,
            rssItem,
            rssFeed,
            category: rssFeed?.category ?? "rss",
            estimatedTime: 5,
            engagementScore: 10, // Max priority for custom subset items
          };
        }).filter(item => !!item.rssItem && !readRssItemIds.has(item.rssItem.id));
      } else if (rssSettings.includeInQueue) {
        // Get items based on unread setting
        let rssItemsToProcess: { feed: RSSFeed; item: RSSFeedItem }[];
        if (rssSettings.unreadOnly) {
          rssItemsToProcess = await getUnreadItemsAuto();
        } else {
          const allFeeds = await getSubscribedFeedsAuto();
          rssItemsToProcess = allFeeds.flatMap(feed =>
            feed.items.map(item => ({ feed, item }))
          );
        }

        // Filter by feed inclusion/exclusion
        const filteredRssItems = rssItemsToProcess.filter(({ feed, item }) => {
          if (rssSettings.excludedFeedIds.includes(feed.id)) return false;

          // Check if feed is explicitly included (if inclusion list is not empty)
          if (rssSettings.includedFeedIds.length > 0) {
            return rssSettings.includedFeedIds.includes(feed.id);
          }

          if (rssSettings.maxItemAgeDays > 0) {
            const publishedAt = Date.parse(item.pubDate);
            if (!Number.isNaN(publishedAt)) {
              const maxAgeMs = rssSettings.maxItemAgeDays * 24 * 60 * 60 * 1000;
              if (Date.now() - publishedAt > maxAgeMs) {
                return false;
              }
            }
          }

          return true;
        });

        // Sort by date if preferRecent is enabled
        if (rssSettings.preferRecent) {
          filteredRssItems.sort((a, b) =>
            new Date(b.item.pubDate).getTime() - new Date(a.item.pubDate).getTime()
          );
        }

        // Limit items per session
        filteredRssItems.sort((a, b) => (externalPriorities[`rss-article:${b.item.id}`] ?? 50) - (externalPriorities[`rss-article:${a.item.id}`] ?? 50));
        const limitedRssItems = rssSettings.maxItemsPerSession > 0
          ? filteredRssItems.slice(0, rssSettings.maxItemsPerSession)
          : filteredRssItems;

        // Score RSS items for relevance using classifiers + semantic preference
        const classifierStoreState = useClassifiersStore.getState();
        if (
          typeof classifierStoreState.loadClassifiers === "function" &&
          !classifierStoreState.hasLoaded &&
          !classifierStoreState.isLoading
        ) {
          try {
            await classifierStoreState.loadClassifiers();
          } catch {
            // Degrade gracefully when classifiers cannot be fetched.
          }
        }
        const classifiers = useClassifiersStore.getState().classifiers;
        const hasClassifiers = classifiers.length > 0;

        // Semantic preference scores are computed once per assembly against
        // the local like/dislike cluster profile; items without embeddings (or
        // a cold-start profile) simply keep their metadata-only score.
        let semanticScores: Map<string, { score?: number | null }> = new Map();
        try {
          semanticScores = await scoreRssItemsSemantic(
            limitedRssItems.map(({ item }) => `rss-${item.id}`),
          );
        } catch {
          // Base ranking still applies.
        }

        const hasSemanticScores = Array.from(semanticScores.values()).some(
          (entry) => entry.score != null && Number.isFinite(entry.score),
        );
        const hasRankingSignals = hasClassifiers || hasSemanticScores;

        rssItems = limitedRssItems.map(({ feed, item }) => {
          let relevanceScore: number | undefined;
          let engagementScore: number;

          if (hasRankingSignals) {
            relevanceScore = scoreRssRelevance(
              {
                itemTitle: item.title,
                itemAuthor: item.author,
                itemTags: item.categories ?? [],
                feedId: feed.id,
                feedTitle: feed.title,
                pubDate: item.pubDate,
              },
              classifiers.map((c): RssClassifier => ({
                classifier_type: c.classifier_type,
                value: c.value,
                sentiment: c.sentiment,
                scope: c.scope,
                feed_id: c.feed_id,
              })),
              {
                semanticScore: semanticScores.get(`rss-${item.id}`)?.score ?? null,
                saved: Boolean(item.favorite),
              },
            );
            // Scale relevance 0-1 to engagementScore 0-10
            engagementScore = relevanceScore * 10;
          } else {
            engagementScore = 4 + getStableRandom(item.id, 3);
          }

          return {
            id: `rss-${item.id}`,
            type: "rss",
            documentTitle: item.title,
            rssItem: item,
            rssFeed: feed,
            category: feed.category ?? "rss",
            estimatedTime: 5,
            engagementScore,
            relevanceScore,
            semanticReason: semanticScores.get(`rss-${item.id}`),
          };
        });

        // Sort RSS items by relevance (highest first) — unless preferRecent is
        // enabled, in which case we keep the chronological order from above.
        if (!rssSettings.preferRecent && hasRankingSignals) {
          rssItems.sort((a, b) => (b.relevanceScore ?? 0.5) - (a.relevanceScore ?? 0.5));
        } else if (rssSettings.preferRecent && hasRankingSignals) {
          // Within the chronological grouping, sort by relevance as tiebreaker
          rssItems.sort((a, b) => {
            const dateDiff = new Date(b.rssItem!.pubDate).getTime() - new Date(a.rssItem!.pubDate).getTime();
            if (Math.abs(dateDiff) > 0) return dateDiff > 0 ? 1 : -1;
            return (b.relevanceScore ?? 0.5) - (a.relevanceScore ?? 0.5);
          });
        }
        rssItems.sort((a, b) => (externalPriorities[`rss-article:${b.rssItem?.id}`] ?? 50) - (externalPriorities[`rss-article:${a.rssItem?.id}`] ?? 50));
      }

      const podcastItems = await loadPodcastItems();

      const extractItems: ScrollItem[] = gateScrollItemsByComposition(
        [
          ...toExtractScrollItems(
            activeExtracts,
            documentsMap,
            t("queueScroll.unknownDocument"),
            getStableRandom,
          ),
          ...toVideoExtractScrollItems(
            videoExtractQueueItems,
            documentsMap,
            getStableRandom,
          ),
        ],
        compositionTargets,
      );

      // Compose the session from the three composition sliders. Feed items
      // (RSS, podcast) draw from the Documents share, so they count toward the
      // documents availability alongside documents themselves. The shares are
      // passed unmodified — the composition is authoritative for this path.
      const targets = settings.scrollQueue.composition;
      const nonReviewItems = [...orderedDocItems, ...rssItems, ...podcastItems];
      const available = {
        documents: nonReviewItems.length,
        extracts: extractItems.length,
        flashcards: flashcardItems.length,
      };
      // Session-lifetime composition snapshot: the composed counts are
      // established when this session (mode + tab) is built and re-applied on
      // every rebuild, clamped to current availability. Without this, rating
      // one document reduces the pool `composeSession` anchors on, shrinking
      // the recomposed session and slicing unreviewed cards off the tail.
      // Re-snapshot only when the session identity changes, the user
      // explicitly changes the composition settings, or a pool GREW past the
      // availability the snapshot was established against — growth is
      // late-arriving data (the mount builds race the due-item/queue loads),
      // never a rating, so the anti-shrink guarantee is untouched.
      const snapshotKey = `${activeTabQueueData.queueScrollMode ?? "optimal"}:${activeTabId ?? "none"}`;
      const snapshot = compositionSnapshotRef.current;
      const snapshotStale =
        snapshot === null ||
        snapshot.key !== snapshotKey ||
        snapshot.targets.documents !== targets.documents ||
        snapshot.targets.extracts !== targets.extracts ||
        snapshot.targets.flashcards !== targets.flashcards ||
        available.documents > snapshot.available.documents ||
        available.extracts > snapshot.available.extracts ||
        available.flashcards > snapshot.available.flashcards;
      let composed: ComposedSession;
      if (snapshotStale) {
        composed = composeSession({ targets, available });
        compositionSnapshotRef.current = {
          key: snapshotKey,
          targets: { ...targets },
          counts: {
            documents: composed.documents,
            extracts: composed.extracts,
            flashcards: composed.flashcards,
          },
          available: {
            documents: available.documents,
            extracts: available.extracts,
            flashcards: available.flashcards,
          },
        };
      } else {
        composed = clampCompositionToAvailability(snapshot.counts, available);
      }
      const limitPool = (items: ScrollItem[], limit: number) =>
        (strictManual ? orderManual(items) : items).slice(0, limit);
      const composedItems = [
        ...limitPool(nonReviewItems, composed.documents),
        ...limitPool(flashcardItems, composed.flashcards),
        ...limitPool(extractItems, composed.extracts),
      ];

      // The session's presentation order tracks the configured mix: the
      // combined-criterion sort's proportion bias targets the topic share of
      // the COMPOSED counts (documents + extracts vs flashcards), so a 60/40
      // setting reads as 60/40 while scrolling, and scarcity is handled for
      // free (a short type's deficit is already reflected in the counts). A
      // single-type session gets a 0 or 1 target, where the bias short-
      // circuits and priority alone orders the session.
      const composedTotal =
        composed.documents + composed.extracts + composed.flashcards;
      const targetTopicShare =
        composedTotal > 0
          ? (composed.documents + composed.extracts) / composedTotal
          : 0.5;
      const mixedItems = (strictManual || readingContinuationActive)
        ? (strictManual ? orderManual(composedItems) : composedItems)
        : orderScrollItemsByCombinedCriterion(
        composedItems,
        {
          ...DEFAULT_COMBINED_SORT_CONFIG,
          targetTopicShare,
        }
      );

      if (!cancelled) {
        setCompositionReport({
          counts: {
            documents: composed.documents,
            extracts: composed.extracts,
            flashcards: composed.flashcards,
          },
          shortfall: composed.shortfall,
        });
        applySessionItems(strictManual ? mixedItems : orderFeedPriorities(mixedItems, externalPriorities));
      }
    };

    void buildScrollItems();
    return () => {
      cancelled = true;
    };
  }, [allQueueItems, strictManual, isLoadingData, needsExternalPriorities, externalPrioritiesLoaded, documentQueueItems, documentsMap, dueFlashcards, dueExtracts, externalPriorities, isRating, isNeuralMode, readRssItemIds, settings.scrollQueue, settings.rssQueue, settings.podcastQueue, activeTabQueueData.customQueueItems, activeTabQueueData.queueScrollMode, activeTabQueueData.itemTypes, activeTabQueueData.guidedStageKey, activeTabQueueData.guidedStageKind, ratedFlashcardIds, ratedExtractIds, ratedVideoExtractIds, ratedDocumentIds, customSubset, videoExtractQueueItems]);

  // Current item (for display during transition)
  const currentItem = scrollItems[currentIndex];
  const isGuidedRunning = useGuidedSessionClock(state => state.phase === "running");
  useEffect(() => {
    if (!activeTabId || !activeTabQueueData.guidedStageKey || !isGuidedRunning) return;
    const media = currentItem?.type === "podcast" || currentItem?.type === "video-extract" ||
      isSessionMediaFile(currentItem?.documentId ? documentsMap.get(currentItem.documentId)?.fileType : undefined);
    if (isLoadingData || builtGuidedStage !== activeTabQueueData.guidedStageKey) {
      guidedSessionController.reportSurface(activeTabId, "waiting");
    } else if (currentItem) {
      guidedSessionController.reportSurface(activeTabId, media ? "media" : "reading", media ? currentItem.documentId ?? currentItem.podcastEpisode?.id ?? null : null);
      guidedSessionController.recordQueuePosition(activeTabId, currentIndex);
    } else if (guidedSessionController.ownsTab(activeTabId)) {
      void guidedSessionController.end("exhausted");
    }
  }, [activeTabId, activeTabQueueData.guidedStageKey, builtGuidedStage, isGuidedRunning, isLoadingData, currentIndex, currentItem, documentsMap]);


  // Keep the flashcard-reveal gate glued to the card actually in view: reset
  // it as soon as a DIFFERENT flashcard becomes current, instead of waiting
  // for the card component's mount report one effect-pass later. That window
  // let a keyboard 1-4 double-tap rate a fresh card under the previous
  // card's revealed state. A rebuild that preserves the current card does
  // not touch the gate — its reveal state survives the rebuild.
  const lastFlashcardIdRef = useRef<string | null>(null);
  useEffect(() => {
    const gate = resolveFlashcardRevealGate(currentItem, lastFlashcardIdRef.current);
    lastFlashcardIdRef.current = gate.flashcardId;
    if (gate.revealed !== null) {
      handleFlashcardReveal(gate.revealed);
    }
  }, [currentItem, handleFlashcardReveal]);

  const currentDocument = useMemo(() => {
    if (!currentItem || currentItem.type !== "document" || !currentItem.documentId) return null;
    return documentsMap.get(currentItem.documentId) ?? null;
  }, [currentItem, documentsMap]);

  // Idle-aware replacement for the old wall-clock dwell measurement. Only
  // documents and extracts have a cumulative time column, so only they can
  // receive time for an item the user skipped past; flashcard time travels
  // with the review itself.
  const queueTimedTarget = useMemo<QueueTimedTarget | null>(() => {
    if (!currentItem) return null;
    if (currentItem.type === "document" && currentItem.documentId) {
      return { itemType: "document", itemId: currentItem.documentId };
    }
    if (currentItem.type === "extract" && currentItem.extract) {
      return { itemType: "extract", itemId: currentItem.extract.id };
    }
    return null;
  }, [currentItem]);
  const { consumeActiveSeconds, notifyEngagement } = useQueueTimeTracker(
    currentItem?.id,
    queueTimedTarget
  );

  const isNewDocument =
    currentItem?.type === "video-extract" && currentItem.videoExtract
      ? currentItem.videoExtract.reviewCount === 0
      : currentDocument
        ? (currentDocument.reps ?? currentDocument.readingCount ?? 0) <= 0
          && !currentDocument.dateLastReviewed
        : false;
  const currentPrioritySlider = currentItem
    ? scrollManualKey(currentItem, documentsMap, externalPriorities).priority
    : undefined;

  const handlePriorityChange = useCallback(async (slider: number) => {
    const activeItem = currentItem;
    if (!activeItem) return;

    if (activeItem.type === "document" && activeItem.documentId) {
      await dispatchPriorityCommit({ kind: "document", id: activeItem.documentId }, slider);
      useQueueStore.getState().invalidateQueueGeneration();
      const [documentsResult, queueResult] = await Promise.allSettled([
        loadDocuments(),
        loadQueue(),
      ]);
      if (documentsResult.status === "rejected") {
        console.warn("[QueueScroll] Failed to refresh documents after priority update:", documentsResult.reason);
      }
      if (queueResult.status === "rejected") {
        console.warn("[QueueScroll] Failed to refresh queue after priority update:", queueResult.reason);
      }
      return;
    }

    if (activeItem.type === "extract" && activeItem.extract) {
      const extractId = activeItem.extract.id;
      await dispatchPriorityCommit({ kind: "extract", id: extractId }, slider);
      useQueueStore.getState().invalidateQueueGeneration();
      const updated = await getExtract(extractId);
      if (!updated) throw new Error("Could not read the updated extract priority");
      setDueExtracts((prev) =>
        prev.map((extract) => extract.id === extractId ? updated : extract)
      );
      setScrollItems((prev) => prev.map((item) =>
        item.type === "extract" && item.extract?.id === extractId ? { ...item, extract: updated } : item
      ));
      const queueResult = await Promise.allSettled([loadQueue()]);
      if (queueResult[0].status === "rejected") {
        console.warn("[QueueScroll] Failed to refresh queue after extract priority update:", queueResult[0].reason);
      }
      return;
    }

    if (activeItem.type === "flashcard" && activeItem.learningItem) {
      const cardId = activeItem.learningItem.id;
      const result = await dispatchPriorityCommit({ kind: "learningItem", id: cardId }, slider);
      useQueueStore.getState().invalidateQueueGeneration();
      const updated = normalizeLearningItem(result.learningItem);
      if (!updated) throw new Error("Could not read the updated flashcard priority");
      setDueFlashcards((prev) => prev.map((card) => card.id === cardId ? updated : card));
      setScrollItems((prev) => prev.map((item) =>
        item.type === "flashcard" && item.learningItem?.id === cardId
          ? { ...item, learningItem: updated }
          : item
      ));
      const queueResult = await Promise.allSettled([loadQueue()]);
      if (queueResult[0].status === "rejected") {
        console.warn("[QueueScroll] Failed to refresh queue after flashcard priority update:", queueResult[0].reason);
      }
      return;
    }

    const target = activeItem.type === "video-extract" && activeItem.videoExtract
      ? { kind: "video-extract" as const, id: activeItem.videoExtract.id }
      : activeItem.type === "rss" && activeItem.rssItem
      ? { kind: "rss-article" as const, id: activeItem.rssItem.id }
      : activeItem.type === "podcast" && activeItem.podcastEpisode
        ? { kind: "podcast-episode" as const, id: activeItem.podcastEpisode.id }
        : null;
    if (target) {
      const result = await bulkUpdateTypedItemPriorities([target], slider);
      if (result.failed.length) throw new Error(result.errors.join("; "));
      useQueueStore.getState().invalidateQueueGeneration();
      externalPriorityRevision.current += 1;
      setExternalPriorities((previous) => ({ ...previous, [`${target.kind}:${target.id}`]: Math.max(0, Math.min(100, Math.round(slider))) }));
    }
  }, [currentItem, loadDocuments, loadQueue]);

  const openCurrentItemPriority = useCallback(() => {
    if (!isActiveTab || !currentItem || typeof currentPrioritySlider !== "number") return;
    void openPriorityPopup([], [], {
      initialSlider: currentPrioritySlider,
      onCommit: handlePriorityChange,
    });
  }, [isActiveTab, currentItem, currentPrioritySlider, handlePriorityChange, openPriorityPopup]);

  // Rendered item tracks the active item identity (R06)
  const renderedItem = scrollItems[currentIndex];
  const renderedReadingDocId = renderedItem?.type === "document" || renderedItem?.type === "podcast"
    ? canonicalSlotDocumentId(renderedItem, podcastDocIds) ?? undefined
    : undefined;
  const readingStopHost = useReaderStopSession(renderedReadingDocId);
  const podcastReadingSample = useRef<{ documentId: string; seconds: number } | null>(null);
  const [readingDock, setReadingDock] = useState<HTMLDivElement | null>(null);
  const [readingDockLift, setReadingDockLift] = useState(0);
  useLayoutEffect(() => {
    if (!readingDock || readingDock.dataset.edge !== "bottom" || isMobile || !isActiveTab) {
      setReadingDockLift(0);
      return;
    }
    const measure = () => {
      const top = readingDock.getBoundingClientRect().top;
      setReadingDockLift(Math.max(0, Math.ceil(window.innerHeight - top)));
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(readingDock);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [readingDock, settings.scrollQueue.readingControlsPosition, isMobile, isActiveTab]);
  const allowsNumericReadingRating =
    (currentItem?.type !== "document" && currentItem?.type !== "podcast") ||
    (currentItem.id === renderedItem?.id && readingStopHost.legacyAllowed);

  const rss = renderedItem?.rssItem;
  const rssSource = showFullContent ? fullContentMap.get(rss?.id ?? "") || rss?.fullContent
    : rss?.content || rss?.description;
  const rssHtml = useMemo(() => sanitizeHtml(showFullContent ? cleanArticleHtml(rssSource || "") : rssSource || ""),
    [rssSource, showFullContent]);
  const [rssSpeechRoot, setRssSpeechRoot] = useState<HTMLDivElement | null>(null);
  const [rssSpeechSections, setRssSpeechSections] = useState<SpeechSectionInput[]>([]);
  useEffect(() => {
    const sections = extractSpeechSectionsFromDOM(rssSpeechRoot)
      .map((section) => buildDOMSectionInput(section, "rss"));
    setRssSpeechSections(sections);
  }, [rssSpeechRoot, rssHtml]);

  const queueItemConversationKey = useMemo(
    () => getQueueItemConversationKey(renderedItem ?? currentItem),
    [renderedItem, currentItem]
  );

  // V2 (overhaul-reader-selection-ux task 6.2): the shared controller owns the
  // mobile RSS selection lifecycle — stability-gated anchored bar, snapshot-
  // owned AI runs. The legacy selectionchange effect below stays for rollback.
  const selectionV2 =
    useSettingsStore((s) => s.settings.features.selectionInteractionV2) &&
    isMobile &&
    renderedItem?.type === "rss";
  const [selectionBarOverflowOpen, setSelectionBarOverflowOpen] = useState(false);
  // Mobile AskSheet (mobile-ask-sheet-library-qa follow-up): the bottom-sheet
  // composer + docked answer cards, same as DocumentViewer. Gated by the
  // `askSheetMobile` flag; null request = closed.
  const [askSheetRequest, setAskSheetRequest] = useState<AskSheetRequest | null>(null);
  const [askSheetOpen, setAskSheetOpen] = useState(false);
  const askSheetMobile = useSettingsStore((s) => s.settings.features.askSheetMobile) === true;
  const [pendingAiAction, setPendingAiAction] = useState<{
    action: SelectionAiAction;
    text: string;
    passage: string;
  } | null>(null);
  const selectionController = useSelectionInteraction({
    surface: "rss",
    documentId: renderedItem?.id ?? null,
    enabled: selectionV2,
    onReady: (sel) => {
      setRssSelectedText(sel.text);
    },
    onInvalidate: () => {
      setPendingAiAction(null);
      setSelectionBarOverflowOpen(false);
    },
  });
  useEffect(() => {
    if (!selectionV2 || !rssContentRef.current) return;
    return selectionController.registerContentRoot(rssContentRef.current);
  }, [selectionV2, selectionController, renderedItem?.id]);

  const handleSelectionBarAction = (action: SelectionBarAction) => {
    if (action === "copy") {
      void copySelectionTextToClipboard(selectionController.readySelection?.text ?? "");
      selectionController.dismiss({ suppressCurrentText: true });
      return;
    }
    // Mobile AskSheet (mobile-ask-sheet-library-qa follow-up): when the flag
    // is on, the bar's Ask chip opens the bottom-sheet composer instead of
    // the legacy AI action sheet. Flag-off keeps the old path below.
    if (action === "ask" && askSheetMobile && isMobile) {
      const snapshot = selectionController.captureForAction();
      selectionController.dismiss({ suppressCurrentText: true });
      if (snapshot) {
        setAskSheetRequest({
          passage: snapshot.text,
          documentId: renderedItem?.documentId ?? renderedItem?.id,
          documentTitle: renderedItem?.documentTitle,
        });
        setAskSheetOpen(true);
      }
      return;
    }
    const snapshot = selectionController.captureForAction();
    if (!snapshot) return;
    if (action === "extract") {
      setRssSelectedText(snapshot.text);
      void handleCreateRssExtract(snapshot.text);
      selectionController.dismiss();
      return;
    }
    if (action === "readFromHere") {
      // Document readers own TTS starts; copy is handled above.
      selectionController.dismiss();
      return;
    }
    setPendingAiAction({ action: action as SelectionAiAction, text: snapshot.text, passage: snapshot.passage });
  };

  // When a podcast episode is the rendered queue item, ensure it has a real
  // Document row so extracts taken from its transcript persist correctly.
  // importPodcastEpisodeAsDocument is idempotent (returns the existing doc if
  // the episode was already imported), so this is safe to call on each mount.
  useEffect(() => {
    if (renderedItem?.type !== "podcast" || !renderedItem.podcastEpisode) return;
    const episodeId = renderedItem.podcastEpisode.id;
    if (podcastDocIds[episodeId]) return; // already resolved
    let cancelled = false;
    (async () => {
      try {
        const doc = await importPodcastEpisodeAsDocument(episodeId);
        if (!cancelled && doc?.id) {
          setPodcastDocIds((prev) => ({ ...prev, [episodeId]: doc.id }));
        }
      } catch (e) {
        // Non-fatal: extracts will fall back to the synthetic id (may not
        // persist), but playback + transcript still work.
        console.warn("[QueueScrollPage] Failed to import podcast episode as document:", e);
      }
    })();
    return () => { cancelled = true; };
  }, [renderedItem, podcastDocIds]);

  useEffect(() => {
    if (!renderedItem || renderedItem.type !== "rss") {
      setRssSelectedText("");
      return;
    }

    const handleSelection = () => updateRssSelection();
    document.addEventListener("mouseup", handleSelection);
    document.addEventListener("keyup", handleSelection);

    return () => {
      document.removeEventListener("mouseup", handleSelection);
      document.removeEventListener("keyup", handleSelection);
    };
  }, [renderedItem, updateRssSelection]);

  useEffect(() => {
    setRssSelectedText("");
    setMobileRssSelection({ text: "", passage: "", position: { x: 0, y: 0 }, showButton: false });
  }, [renderedItem?.id]);

  // Mobile PWA: Handle text selection for RSS content
  useEffect(() => {
    // V2 (overhaul-reader-selection-ux task 6.2): the shared controller owns
    // this path while the flag is on; the listeners below are the rollback.
    if (selectionV2) return;
    if (!isMobile) return;
    if (renderedItem?.type !== "rss") return;

    let rafId: number | null = null;

    const handleSelectionChange = () => {
      // Cancel any pending RAF to avoid multiple updates
      if (rafId) {
        cancelAnimationFrame(rafId);
      }

      rafId = requestAnimationFrame(() => {
        if (mobileRssSheetOpenRef.current) return;

        const selection = window.getSelection();
        if (!selection) {
          setMobileRssSelection(prev => ({ ...prev, showButton: false }));
          return;
        }

        const text = selection.toString().trim();

        const anchorElement = selection.anchorNode instanceof Element
          ? selection.anchorNode
          : selection.anchorNode?.parentElement;
        const focusElement = selection.focusNode instanceof Element
          ? selection.focusNode
          : selection.focusNode?.parentElement;

        const container = rssContentRef.current;
        const isInRssContent = container &&
          ((anchorElement && container.contains(anchorElement)) ||
            (focusElement && container.contains(focusElement)));

        if (!text || text.length === 0 || !isInRssContent) {
          setMobileRssSelection(prev => ({ ...prev, showButton: false }));
          return;
        }

        try {
          const range = selection.getRangeAt(0);
          const rect = range.getBoundingClientRect();

          // Position the button centered above the selection
          const x = rect.left + rect.width / 2;
          const y = rect.top - 60; // 60px above selection

          setMobileRssSelection({
            text,
            passage: passageAroundSelection(selection, text),
            position: { x, y },
            showButton: true,
          });

          // Also update the regular RSS selection state
          setRssSelectedText(text);
          // No auto-hide: the actions sheet is modal and dismissed explicitly.
        } catch {
          // Range might be invalid, ignore
        }
      });
    };

    // Also handle touchend for immediate response on mobile
    const handleTouchEnd = () => {
      // Small delay to allow selection to be finalized, then use RAF
      setTimeout(handleSelectionChange, 100);
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    document.addEventListener("touchend", handleTouchEnd);

    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
      document.removeEventListener("touchend", handleTouchEnd);
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [isMobile, renderedItem?.type, selectionV2]);

  const detailsTarget = useMemo<ItemDetailsTarget | null>(() => {
    if (!currentItem) return null;

    if (currentItem.type === "video-extract" && currentItem.videoExtract) {
      const queueItem = allQueueItems.find(
        (item) => item.itemType === "video-extract" && (item.entityId ?? item.id) === currentItem.videoExtract!.id
      );
      return {
        type: "video-extract",
        id: currentItem.videoExtract.id,
        title: currentItem.videoExtract.title,
        tags: queueItem?.tags,
        sourceTitle: currentItem.videoExtract.sourceTitle,
        documentId: currentItem.videoExtract.documentId,
      };
    }

    if (currentItem.type === "document" && currentItem.documentId) {
      const doc = documents.find(d => d.id === currentItem.documentId);
      return {
        type: "document",
        id: currentItem.documentId,
        title: currentItem.documentTitle,
        tags: doc?.tags,
        category: doc?.category,
      };
    }

    if (currentItem.type === "flashcard" && currentItem.learningItem) {
      return {
        type: "learning-item",
        id: currentItem.learningItem.id,
        title: currentItem.documentTitle,
        tags: currentItem.learningItem.tags,
      };
    }

    if (currentItem.type === "extract" && currentItem.extract) {
      return {
        type: "extract",
        id: currentItem.extract.id,
        title: currentItem.documentTitle,
        tags: currentItem.extract.tags,
        category: currentItem.extract.category,
      };
    }

    if (currentItem.type === "rss") {
      return {
        type: "rss",
        title: currentItem.documentTitle,
        source: currentItem.rssFeed?.title,
        link: currentItem.rssItem?.link,
      };
    }

    return null;
  }, [currentItem, documents, allQueueItems]);

  // Matching QueueItem for the Details popover's postpone action — postponeItemSmart
  // needs the full queue-store shape (priority, etc.), not the lighter ScrollItem.
  // Only document/flashcard items are postponable (matches QueueContextMenu's canPostpone).
  const detailsQueueItem = useMemo(() => {
    if (!currentItem) return null;
    if (currentItem.type === "document" && currentItem.documentId) {
      return allQueueItems.find(
        (qi) => qi.itemType === "document" && qi.documentId === currentItem.documentId
      ) ?? null;
    }
    if (currentItem.type === "flashcard" && currentItem.learningItem) {
      return allQueueItems.find(
        (qi) => qi.itemType === "learning-item" && qi.learningItemId === currentItem.learningItem?.id
      ) ?? null;
    }
    if (currentItem.type === "video-extract" && currentItem.videoExtract) {
      return allQueueItems.find(
        (qi) => qi.itemType === "video-extract"
          && (qi.entityId ?? qi.id) === currentItem.videoExtract?.id
      ) ?? null;
    }
    return null;
  }, [currentItem, allQueueItems]);

  const handleDetailsPostpone = useCallback(async () => {
    if (!detailsQueueItem) throw new Error("Item not found in queue");
    const result = await postponeItemSmart(detailsQueueItem);
    if (detailsQueueItem.itemType === "video-extract") {
      void queryClient?.invalidateQueries({ queryKey: ["video-extracts"] });
    }
    return result;
  }, [detailsQueueItem, postponeItemSmart, queryClient]);

  const currentProvenanceInfo = useMemo<QueueProvenanceInfo | undefined>(() => {
    if (!currentItem) return undefined;
    const isInheritedChild =
      currentItem.type === "extract"
        ? currentItem.extract?.priority_slider == null
        : currentItem.type === "flashcard"
          ? currentItem.learningItem?.priority_explicitly_set === false
          : currentItem.type === "video-extract"
            ? true
            : false;
    const explicitSet =
      currentItem.type === "document"
        ? Boolean(currentDocument?.priorityExplicitlySet ?? true)
        : !isInheritedChild;

    return {
      itemId: currentItem.id,
      itemType: currentItem.type,
      orderingMode: strictManual ? "strict_manual" : "adaptive",
      algorithmType:
        currentItem.learningItem?.algorithm_type ??
        detailsQueueItem?.algorithmType ??
        settings.learning?.algorithm,
      prioritySlider: currentPrioritySlider ?? 50,
      priorityExplicitlySet: explicitSet,
      parentDocumentId: currentItem.documentId,
      parentDocumentTitle:
        currentItem.type === "document"
          ? undefined
          : (currentDocument?.title || currentItem.documentTitle || undefined),
      stability:
        currentItem.learningItem?.memory_state?.stability ??
        detailsQueueItem?.stability,
      retrievability: detailsQueueItem?.retrievability,
    };
  }, [
    currentItem,
    currentDocument,
    currentPrioritySlider,
    detailsQueueItem,
    settings.learning?.algorithm,
    strictManual,
  ]);

  const handleNavigateToTaggedItem = useCallback((item: TaggedItemSummary) => {
    if (item.itemType === "document") {
      addTab({
        title: item.title,
        icon: <TextT className="w-4 h-4 text-muted-foreground" />,
        type: "document-viewer",
        content: DocumentViewerTab,
        closable: true,
        data: { documentId: item.id },
      }, paneId);
      return;
    }

    if (item.itemType === "extract" && item.documentId) {
      addTab({
        title: item.title,
        icon: <TextT className="w-4 h-4 text-muted-foreground" />,
        type: "document-viewer",
        content: DocumentViewerTab,
        closable: true,
        data: {
          documentId: item.documentId,
          initialViewMode: "extracts",
          focusedExtractId: item.id,
        },
      }, paneId);
      return;
    }

    if (item.itemType === "learning-item" && item.documentId) {
      addTab({
        title: item.title,
        icon: <TextT className="w-4 h-4 text-muted-foreground" />,
        type: "document-viewer",
        content: DocumentViewerTab,
        closable: true,
        data: { documentId: item.documentId },
      }, paneId);
      return;
    }

    toast.error(t("itemDetails.cannotOpenItem"));
  }, [addTab, paneId, toast, t]);

  const [selection, setSelection] = useState("");
  const readerClearSelectionRef = useRef<() => void>(null);
  const clearAssistantSelection = useCallback(() => {
    readerClearSelectionRef.current?.();
    setSelection("");
  }, []);
  const [scrollState, setScrollState] = useState<{ pageNumber?: number; scrollPercent?: number }>({});
  const [debouncedScrollPercent, setDebouncedScrollPercent] = useState<number | undefined>(undefined);

  const [liveVideoContext, setLiveVideoContext] = useState<VideoViewerContext | null>(null);
  const liveVideoRef = useRef(liveVideoContext);
  liveVideoRef.current = liveVideoContext;
  const [pdfContextText, setPdfContextText] = useState<string | undefined>(undefined);
  const [pdfOcrContextText, setPdfOcrContextText] = useState<string | null>(null);
  const [documentContent, setDocumentContent] = useState<string | undefined>(undefined);

  const selectionRef = useRef(selection);
  const pdfContextTextRef = useRef(pdfContextText);
  const pdfTextWindowRef = useRef<PdfTextWindow | undefined>(undefined);
  const pdfOcrContextTextRef = useRef(pdfOcrContextText);
  const scrollStateRef = useRef(scrollState);
  const documentsRef = useRef(documents);
  const documentContentRef = useRef<string | undefined>(documentContent);
  const assistantContextRef = useRef<AssistantContext | undefined>(undefined);

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  useEffect(() => {
    pdfContextTextRef.current = pdfContextText;
  }, [pdfContextText]);

  useEffect(() => {
    pdfOcrContextTextRef.current = pdfOcrContextText;
  }, [pdfOcrContextText]);

  useEffect(() => {
    scrollStateRef.current = scrollState;
  }, [scrollState]);

  useEffect(() => {
    documentsRef.current = documents;
  }, [documents]);

  useEffect(() => {
    documentContentRef.current = documentContent;
  }, [documentContent]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedScrollPercent(scrollState.scrollPercent);
    }, 500);
    return () => clearTimeout(timer);
  }, [scrollState.scrollPercent]);

  useEffect(() => {
    setSelection("");
    setScrollState({});
    setDebouncedScrollPercent(undefined);
    setLiveVideoContext(null);
    setAssistantContext(undefined);
    setPdfContextText(undefined);
    setPdfOcrContextText(null);
    setDocumentContent(undefined);
    // Clear any open summary so a stale summary from the previous item doesn't
    // carry over to the newly-rendered item.
    setShowSummary(false);
    setSummaryText("");
    setIsSummarizing(false);
  }, [renderedItem?.id]);

  useEffect(() => {
    const openSelection = (event: Event) => {
      const detail = (event as CustomEvent<SelectionAskEventDetail>).detail;
      if (!detail?.snapshot || detail.snapshot.documentId !== (renderedItem ?? currentItem)?.documentId) return;
      setSelection(detail.snapshot.excerpt);
      setIsAssistantVisible(true);
      // A newly mounted panel consumes the same snapshot after it registers.
      window.setTimeout(() => window.dispatchEvent(new CustomEvent("plethora:selection-ask-replay", { detail })), 0);
    };
    window.addEventListener(SELECTION_ASK_EVENT, openSelection);
    return () => window.removeEventListener(SELECTION_ASK_EVENT, openSelection);
  }, [renderedItem?.id, currentItem?.id]);

  const [assistantContext, setAssistantContext] = useState<AssistantContext | undefined>(undefined);

  useEffect(() => {
    assistantContextRef.current = assistantContext;
  }, [assistantContext]);

  useEffect(() => {
    let isActive = true;
    const assistantItem = renderedItem ?? currentItem;
    if (!assistantItem || assistantItem.type !== "document" || !assistantItem.documentId) {
      setDocumentContent(undefined);
      return;
    }

    const loadDocContent = async () => {
      try {
        const doc = await getDocument(assistantItem.documentId!);
        if (isActive) {
          setDocumentContent(doc?.content ?? undefined);
        }
      } catch (err) {
        console.error("[QueueScroll] Failed to load document content for assistant:", err);
        if (isActive) {
          setDocumentContent(undefined);
        }
      }
    };

    void loadDocContent();
    return () => {
      isActive = false;
    };
  }, [renderedItem?.id, currentItem?.id]);

  const resolveContextForPrompt = useCallback(
    async (prompt: string, options?: ResolveAssistantPromptOptions): Promise<ResolvedAssistantContext> => {
      const maxTokens = contextWindowTokens && contextWindowTokens > 0 ? contextWindowTokens : 2000;
      const assistantItem = renderedItem ?? currentItem;
      const activeSelection = selectionRef.current;
      const pageNumber = scrollStateRef.current.pageNumber;

      if (!assistantItem) {
        return resolveGenericAssistantContext(undefined, "none");
      }

      if (assistantItem.type === "video-extract" && assistantItem.videoExtract) {
        const parentId = assistantItem.videoExtract.documentId;
        const transcript = liveVideoRef.current?.transcript ?? transcriptCacheRef.current.get(parentId);
        return resolveGenericAssistantContext(transcript, "video-transcript", activeSelection);
      }

      if (assistantItem.type === "document" && assistantItem.documentId) {
        const doc = documentsRef.current.find((d) => d.id === assistantItem.documentId);
        if (doc?.fileType === "youtube") {
          return resolveGenericAssistantContext(
            liveVideoRef.current?.transcript ?? transcriptCacheRef.current.get(doc.id),
            "video-transcript",
            activeSelection,
          );
        }

        if (doc?.fileType === "pdf") {
          const preferOcr = settings.documents.ocr.autoOCR || settings.documents.ocr.autoExtractOnLoad;
          return resolvePdfContextForPrompt(prompt, {
            document: doc,
            liveWindowText: pdfContextTextRef.current,
            liveWindow: pdfTextWindowRef.current,
            storedDocumentText: doc.content ?? documentContentRef.current,
            ocrText: pdfOcrContextTextRef.current,
            selection: activeSelection,
            pageNumber,
            contextPageWindow: 2,
            preferOcr,
            extractedTextLoader: doc.id
              ? async () => {
                  const result = await extractDocumentText(doc.id);
                  return result.content;
                }
              : undefined,
          }, maxTokens, aiModel, options);
        }
      }

      return resolveGenericAssistantContext(
        assistantContextRef.current?.content,
        "document",
        activeSelection,
      );
    },
    [aiModel, contextWindowTokens, settings.documents.ocr.autoExtractOnLoad, settings.documents.ocr.autoOCR, renderedItem?.id, currentItem?.id]
  );

  useEffect(() => {
    let cancelled = false;
    const assistantItem = renderedItem ?? currentItem;
    if (!assistantItem) {
      setAssistantContext(undefined);
      return;
    }

    const buildContext = async () => {
      const maxTokens = contextWindowTokens && contextWindowTokens > 0 ? contextWindowTokens : 2000;

      if (assistantItem.type === "video-extract" && assistantItem.videoExtract) {
        const parentId = assistantItem.videoExtract.documentId;
        const doc = documents.find((d) => d.id === parentId);
        const transcript = liveVideoContext?.transcript
          ?? transcriptCacheRef.current.get(parentId);
        if (!cancelled) {
          setAssistantContext({
            type: "video",
            documentId: parentId,
            content: transcript || undefined,
            contextWindowTokens: maxTokens,
            selection: selection || undefined,
            status: transcript ? "ready" : "unavailable",
            source: "video-transcript",
            metadata: {
              title: doc?.title || assistantItem.videoExtract.sourceTitle || undefined,
              videoId: doc ? extractYouTubeId(doc.filePath) : undefined,
            },
            resolveForPrompt: resolveContextForPrompt,
          });
        }
        return;
      }

      if (assistantItem.type === "document" && assistantItem.documentId) {
        const doc = documents.find(d => d.id === assistantItem.documentId);
        const title = doc?.title || assistantItem.documentTitle;
        const titleLine = title ? `Title: ${title}` : null;

        if (doc?.fileType === "youtube") {
          let transcriptText = liveVideoRef.current?.videoId === extractYouTubeId(doc.filePath) ? liveVideoRef.current.transcript : transcriptCacheRef.current.get(doc.id);
          if (!transcriptText && !transcriptFetchInFlightRef.current.has(doc.id)) {
            transcriptFetchInFlightRef.current.add(doc.id);
            try {
              const videoId = extractYouTubeId(doc.filePath);
              if (videoId) {
                const segments = await fetchYouTubeTranscript(videoId);
                if (segments.length > 0) {
                  const text = buildTranscriptText(segments);
                  if (text) {
                    transcriptCacheRef.current.set(doc.id, text);
                    transcriptText = text;
                  }
                }
              }
            } catch (error) {
              console.warn("[QueueScroll] Failed to fetch YouTube transcript for assistant context", doc.id, error);
            } finally {
              transcriptFetchInFlightRef.current.delete(doc.id);
            }
          }

          if (transcriptText) {
            const content = [titleLine, transcriptText].filter(Boolean).join("\n\n");
            const trimmed = content;
            if (!cancelled) {
              setAssistantContext({
                type: "video",
                documentId: assistantItem.documentId,
                content: trimmed || undefined,
                contextWindowTokens: maxTokens,
                selection: selection || undefined,
                status: "ready",
                transcriptStatus: "ready-full",
                coverage: "full",
                source: "video-transcript",
                metadata: {
                  title: title || undefined,
                },
                resolveForPrompt: resolveContextForPrompt,
              });
            }
            return;
          }
        }

        if (doc?.fileType === "youtube") {
          if (!cancelled) setAssistantContext({ type: "video", documentId: doc.id, status: "unavailable", transcriptStatus: "unavailable", metadata: { title: doc.title, videoId: extractYouTubeId(doc.filePath) }, resolveForPrompt: resolveContextForPrompt });
          return;
        }

        let contentText = doc?.content ?? documentContent;
        let sourceVal = "document";
        if (doc?.fileType === "pdf") {
          const preferOcr = settings.documents.ocr.autoOCR || settings.documents.ocr.autoExtractOnLoad;
          const preferredBody = preferOcr
            ? (pdfOcrContextText || pdfContextText)
            : (pdfContextText || pdfOcrContextText);

          contentText = preferredBody || contentText || selection;
          sourceVal = preferredBody === pdfOcrContextText ? "ocr" : (preferredBody === pdfContextText ? "pdf-window" : "document");
        }

        if (!contentText) {
          if (!cancelled) {
            setAssistantContext({
              type: "document",
              documentId: assistantItem.documentId,
              content: undefined,
              contextWindowTokens: maxTokens,
              selection: selection || undefined,
              status: doc?.fileType === "pdf" ? "loading" : "unavailable",
              statusMessage: doc?.fileType === "pdf"
                ? "Document context is still loading. Try again in a moment."
                : "No text content available for this document.",
              metadata: {
                title: title || undefined,
              },
              resolveForPrompt: resolveContextForPrompt,
              getPdfPageSource: () => pdfTextWindowRef.current?.source,
            });
          }
          return;
        }

        const content = [titleLine, contentText]
          .filter(Boolean)
          .join("\n\n");
        const trimmed = content ? await trimToTokenWindow(content, maxTokens, aiModel, selection, debouncedScrollPercent) : undefined;
        if (!cancelled) {
          setAssistantContext({
            type: "document",
            documentId: assistantItem.documentId,
            content: trimmed || undefined,
            contextWindowTokens: maxTokens,
            selection: selection || undefined,
            status: "ready",
            source: sourceVal,
            metadata: {
              title: title || undefined,
            },
            resolveForPrompt: resolveContextForPrompt,
            getPdfPageSource: () => pdfTextWindowRef.current?.source,
          });
        }
        return;
      }

      if (assistantItem.type === "extract" && assistantItem.extract) {
        const extractContent = [assistantItem.extract.content, assistantItem.extract.notes]
          .filter(Boolean)
          .join("\n\n");
        const title = assistantItem.documentTitle ? translateRecentFeature("i18nAudit.ui.title-var0.5216c02e", {var0: assistantItem.documentTitle}) : null;
        const content = [title, extractContent].filter(Boolean).join("\n\n");
        const trimmed = content ? await trimToTokenWindow(content, maxTokens, aiModel, selection, debouncedScrollPercent) : undefined;
        try {
        const parent = documents.find((document) => document.id === assistantItem.extract.document_id)
          ?? await getDocument(assistantItem.extract.document_id);
        const sourceEnvelope = freezeAssistantSource(parent, assistantItem.extract, `extract:${assistantItem.extract.id}`);
        if (!cancelled) {
          setAssistantContext({
            type: "document",
            documentId: sourceEnvelope.documentId,
            contextKey: sourceEnvelope.contextKey,
            extractId: sourceEnvelope.extractId,
            sourceEnvelope,
            privacyDocumentIds: assistantItem.extract.document_id ? [assistantItem.extract.document_id] : undefined,
            content: trimmed || undefined,
            contextWindowTokens: maxTokens,
            selection: selection || undefined,
            status: "ready",
            source: "document",
            metadata: {
              title: assistantItem.documentTitle || undefined,
            },
            resolveForPrompt: resolveContextForPrompt,
          });
        }
        } catch {
          if (!cancelled) setAssistantContext({ type: "document", documentId: assistantItem.extract.document_id,
            extractId: assistantItem.extract.id, contextKey: `extract:${assistantItem.extract.id}`,
            status: "unavailable", statusMessage: "The source document is unavailable. Reopen the extract before asking about it." });
        }
        return;
      }

      if (assistantItem.type === "rss") {
        const title = assistantItem.rssItem?.title ? translateRecentFeature("i18nAudit.ui.title-var0.5216c02e", {var0: assistantItem.rssItem?.title}) : null;
        const rssContent = assistantItem.rssItem?.content || assistantItem.rssItem?.description;
        const content = [title, rssContent].filter(Boolean).join("\n\n");
        const trimmed = content ? await trimToTokenWindow(content, maxTokens, aiModel, rssSelectedText, debouncedScrollPercent) : undefined;
        if (!cancelled) {
          setAssistantContext({
            type: "web",
            url: assistantItem.rssItem?.link || `rss:${assistantItem.rssItem?.id}`,
            content: trimmed || undefined,
            contextWindowTokens: maxTokens,
            selection: rssSelectedText || undefined,
            status: "ready",
            source: "document",
            metadata: {
              title: assistantItem.rssItem?.title || undefined,
            },
            resolveForPrompt: resolveContextForPrompt,
          });
        }
        return;
      }

      setAssistantContext(undefined);
    };

    void buildContext();
    return () => {
      cancelled = true;
    };
  }, [
    currentItem,
    renderedItem,
    documents,
    contextWindowTokens,
    aiModel,
    selection,
    rssSelectedText,
    debouncedScrollPercent,
    pdfContextText,
    pdfOcrContextText,
    documentContent,
    liveVideoContext,
    resolveContextForPrompt,
    settings.documents.ocr.autoOCR,
    settings.documents.ocr.autoExtractOnLoad,
  ]);

  const mobileContext = useMemo<AssistantContext | undefined>(() => {
    const item = renderedItem ?? currentItem;
    if (!item || item.type === "flashcard") return undefined;
    if (item.type === "document" && assistantContext?.documentId !== item.documentId) return undefined;
    if (item.type === "extract" && assistantContext?.extractId !== item.extract?.id) return undefined;
    if (item.type === "rss" && assistantContext?.url !== (item.rssItem?.link || `rss:${item.rssItem?.id}`)) return undefined;
    const base = liveVideoContext ? { ...assistantContext, type: "video" as const, documentId: item.documentId,
      position: { currentTime: liveVideoContext.currentTime }, transcriptStatus: liveVideoContext.transcriptStatus ?? (liveVideoContext.transcript?.trim() ? "ready-full" : undefined),
      coverage: liveVideoContext.transcript?.trim() ? ("full" as const) : undefined,
      content: liveVideoContext.transcript, metadata: { title: liveVideoContext.title, duration: liveVideoContext.duration, videoId: liveVideoContext.videoId },
    } : assistantContext;
    return base ? { ...base, conversationId: queueItemConversationKey } : undefined;
  }, [assistantContext, liveVideoContext, renderedItem, currentItem, queueItemConversationKey]);
  useRegisterMobileAssistant(mobileContext, { revision: (renderedItem ?? currentItem)?.id ?? "queue", priority: 10,
    unavailableReason: askSheetOpen || selection || rssSelectedText ? "selection" : undefined });

  useEffect(() => {
    if (currentItem) {
      if (currentItem.type === "document") {
        const _docInStore = documents.find(d => d.id === currentItem.documentId);
      } else {
      }
    }
  }, [currentIndex, currentItem, scrollItems.length, documents]);

  // Reset the in-item scroll surface to the top after advancing, so the next item
  // is read from the beginning rather than at the previous item's scroll offset.
  // The RSS article scroll container is not keyed to the item, so React reconciles
  // it across items and would otherwise preserve scrollTop.
  const resetScrollToTop = useCallback(() => {
    // RSS article: its scroll parent is the overflow-y-auto wrapper around rssContentRef.
    const rssScrollParent = rssContentRef.current?.parentElement as HTMLElement | null;
    if (rssScrollParent) {
      rssScrollParent.scrollTop = 0;
    }
    // Generic fallback: any other overflow scroll surface inside the viewer.
    const viewer = containerRef.current;
    if (viewer) {
      viewer
        .querySelectorAll<HTMLElement>(".overflow-y-auto, .overflow-auto")
        .forEach((el) => {
          if (el.closest(".assistant-panel")) return;
          el.scrollTop = 0;
        });
    }
    // Document viewers (EPUB/PDF/HTML) manage their own scroll and are keyed by
    // documentId, so they remount to the top naturally.
  }, []);

  // Navigation functions
  const goToNext = useCallback(() => {
    if (activeTabQueueData.guidedStageKey && (!activeTabId || !guidedSessionController.ownsTab(activeTabId) || !guidedSessionController.canInteract())) return;
    if (currentIndex < scrollItems.length - 1 && !isTransitioning && !isRating) {
      setIsTransitioning(true);
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      setRenderedIndex(nextIndex);
      setTimeout(() => {
        setIsTransitioning(false);
        resetScrollToTop();
      }, 300);
    }
  }, [currentIndex, scrollItems.length, isTransitioning, isRating, resetScrollToTop, activeTabId, activeTabQueueData.guidedStageKey]);

  const [recentReadingStop, setRecentReadingStop] = useState<{
    request: string;
    title: string;
    undo: () => Promise<unknown>;
  } | null>(null);
  const [readingNoticeRequest, setReadingNoticeRequest] = useState<string | null>(null);
  const [readingNoticeHovered, setReadingNoticeHovered] = useState(false);
  const [readingNoticeFocused, setReadingNoticeFocused] = useState(false);
  const seenReadingStops = useRef(new Set<string>());
  const [undoingReadingStop, setUndoingReadingStop] = useState<string | null>(null);
  const readingUndoPending = useRef(false);
  const currentReadingHost = useRef({ active: isActiveTab, tab: activeTabId, item: renderedItem?.id });
  currentReadingHost.current = { active: isActiveTab, tab: activeTabId, item: renderedItem?.id };
  const readingRunIdRef = useRef(new Map<string, string>());
  const readingScopeRef = useRef<{ scopeKey: string; members: string[]; run: string } | null>(null);
  const readingOwnerRef = useRef<string | null>(null);
  const activatedReadingDocIdsRef = useRef(new Set<string>());
  const failedReadingDocIdsRef = useRef(new Set<string>());
  const offerReasonMapRef = useRef(new Map<string, OfferLane>());
  const pendingActivationRef = useRef<ReadingForegroundProposal | null>(null);
  const [readingActivationError, setReadingActivationError] = useState<string | null>(null);
  const [readingLoadError, setReadingLoadError] = useState<{ id: string; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listRecentReadingReceipts(5)
      .then((receipts) => {
        if (cancelled || !receipts || receipts.length === 0) return;
        const latest = receipts[0];
        setRecentReadingStop((previous) => {
          if (previous) return previous;
          return {
            request: latest.requestId,
            title: latest.documentTitle || latest.documentId,
            undo: () => {
              const cal = readerCalendar();
              return submitReadingStopCommand({
                version: 2,
                owner: latest.owner,
                document: latest.documentId,
                generation: latest.generation,
                request: crypto.randomUUID(),
                now: cal.now,
                zone: cal.zone,
                expected: latest.heads,
                mutation: { Undo: latest.requestId },
              });
            },
          };
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isActiveTab || !readingNoticeRequest || readingNoticeHovered || readingNoticeFocused ||
        undoingReadingStop === readingNoticeRequest) return;
    const timer = window.setTimeout(() => {
      setReadingNoticeRequest((previous) => previous === readingNoticeRequest ? null : previous);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [isActiveTab, readingNoticeRequest, readingNoticeHovered, readingNoticeFocused, undoingReadingStop]);

  function undoRecentReadingStop() {
    if (readingUndoPending.current || !recentReadingStop) return;
    const { request, undo } = recentReadingStop;
    readingUndoPending.current = true;
    setUndoingReadingStop(request);
    void undo().then(
      () => {
        setRecentReadingStop((previous) => previous?.request === request ? null : previous);
        setReadingNoticeRequest((previous) => previous === request ? null : previous);
      },
      () => toast.error(t("queueScroll.readingUndoFailed")),
    ).finally(() => {
      readingUndoPending.current = false;
      setUndoingReadingStop(null);
    });
  }

  const commitForegroundReadingSlot = useCallback(
    async (source: { id: string; revision: string }) => {
      if (strictManual || isNeuralMode || activeTabQueueData.customQueueItems?.length) return;
      if (!isActiveTab || (typeof document !== "undefined" && document.visibilityState !== "visible")) return;
      if (renderedItem?.type !== "document" || renderedItem.documentId !== source.id) return;
      if (activatedReadingDocIdsRef.current.has(source.id)) return;
      const scopeInfo = readingScopeRef.current;
      if (!scopeInfo || !readingOwnerRef.current) return;

      const existingPending = pendingActivationRef.current;
      if (existingPending && existingPending.document === source.id) {
        try {
          await commitReadingForegroundActivation({
            proposal: existingPending,
            now: Date.now(),
            readable: true,
          });
          pendingActivationRef.current = null;
          setReadingActivationError(null);
          activatedReadingDocIdsRef.current.add(source.id);
        } catch {
          setReadingActivationError("queueScroll.readingActivationFailed");
        }
        return;
      }

      try {
        const preview = await previewReadingOffers({
          scope: scopeInfo.scopeKey,
          run: scopeInfo.run,
          members: scopeInfo.members,
          seen: [...activatedReadingDocIdsRef.current],
          failed: [...failedReadingDocIdsRef.current],
          now: Date.now(),
          limit: 1,
        });
        if (!preview?.topCandidate) return;
        if (
          preview.topCandidate.document !== source.id ||
          preview.topCandidate.contentRevision !== source.revision
        ) {
          return;
        }
        const proposal: ReadingForegroundProposal = {
          owner: preview.owner,
          scope: scopeInfo.scopeKey,
          run: scopeInfo.run,
          request: crypto.randomUUID(),
          document: preview.topCandidate.document,
          generation: preview.topCandidate.generation,
          contentRevision: preview.topCandidate.contentRevision,
          projectionRevision: preview.revision,
          intentHeads: preview.topCandidate.intentHeads,
          phase: preview.phase,
          members: scopeInfo.members,
          failed: [...failedReadingDocIdsRef.current],
          repairs: [],
        };
        pendingActivationRef.current = proposal;
        await commitReadingForegroundActivation({
          proposal,
          now: Date.now(),
          readable: true,
        });
        pendingActivationRef.current = null;
        setReadingActivationError(null);
        activatedReadingDocIdsRef.current.add(source.id);
        offerReasonMapRef.current.set(source.id, preview.topCandidate.reason);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("Stale")) {
          pendingActivationRef.current = null;
          return;
        }
        setReadingActivationError("queueScroll.readingActivationFailed");
      }
    },
    [strictManual, isNeuralMode, activeTabQueueData.customQueueItems, isActiveTab, renderedItem]
  );

  const onReadingStop: ReadingStopActionsProps["onCommitted"] = (receipt, action) => {
    if (!readingStopHost.session || !renderedItem || !renderedReadingDocId) return;
    if (
      action !== "Continue" && action !== "Skip" &&
      !(typeof action === "object" && ("Pick" in action ||
        ("Flag" in action && action.Flag[0] === "done" && action.Flag[1])))
    ) return;
    if (seenReadingStops.current.has(receipt.requestId)) return;
    seenReadingStops.current.add(receipt.requestId);
    const session = readingStopHost.session;
    const origin = currentReadingHost.current;
    const undoId = crypto.randomUUID();
    if (!origin.active || !origin.tab || isTransitioning || isRating) return;
    if (activeTabQueueData.guidedStageKey &&
      (!guidedSessionController.ownsTab(origin.tab) || !guidedSessionController.canInteract())) return;

    // Preserve the established composition and re-check a document's dates
    // instead of trusting a stale preview. This does not spend an R/F/P turn.
    const slots = scrollItemsRef.current;
    const index = currentIndexRef.current;
    const stillCurrent = () => {
      const current = currentReadingHost.current;
      return current.active && current.tab === origin.tab && current.item === origin.item &&
        scrollItemsRef.current === slots && currentIndexRef.current === index;
    };
    void nextEligibleReadingSlot(slots, index, getReadingStopContext, Date.now, stillCurrent, podcastDocIds).then((next) => {
      if (next === null || !stillCurrent()) return;
      setRecentReadingStop({
        request: receipt.requestId,
        title: renderedItem.documentTitle || "",
        undo: () => session.undo(undoId, receipt.requestId),
      });
      setReadingNoticeHovered(false);
      setReadingNoticeFocused(false);
      setReadingNoticeRequest(receipt.requestId);
      currentIndexRef.current = next;
      setCurrentIndex(next);
      setRenderedIndex(next);
      resetScrollToTop();
    });
  };

  const goToPrevious = useCallback(() => {
    if (activeTabQueueData.guidedStageKey && (!activeTabId || !guidedSessionController.ownsTab(activeTabId) || !guidedSessionController.canInteract())) return;
    if (currentIndex > 0 && !isTransitioning && !isRating) {
      setIsTransitioning(true);
      const prevIndex = currentIndex - 1;
      setCurrentIndex(prevIndex);
      setRenderedIndex(prevIndex);
      setTimeout(() => {
        setIsTransitioning(false);
        resetScrollToTop();
      }, 300);
    }
  }, [currentIndex, isTransitioning, isRating, resetScrollToTop, activeTabId, activeTabQueueData.guidedStageKey]);

  const advanceAfterRemoval = useCallback((removedItemId: string) => {
    // In neural mode, consuming the just-studied element and refilling on
    // depletion is the depletion trigger (task 4.11). Fire it alongside the
    // visual removal — it is best-effort and never blocks the advance.
    if (isNeuralMode) {
      const studied = scrollItems.find((it) => it.id === removedItemId);
      const elementId = studied?.neuralElementId;
      if (elementId !== undefined) {
        // Update the seed to the just-studied element so a refill re-seeds
        // there (true "expand from where I am" per the backend contract).
        const nextSeed = neuralSeedFromItem(studied);
        if (nextSeed) neuralSeedRef.current = nextSeed;
        void (async () => {
          try {
            await consumeNeuralQueueElement(elementId);
            if (nextSeed) {
              const refilled = await refillNeuralQueueIfDepleted(
                nextSeed.kind,
                nextSeed.refId,
                neuralEmbeddingConfigRef.current ?? undefined,
              );
              if (refilled !== null) {
                // Queue was rebuilt: fetch the new front and append any entries
                // not already shown so the session continues seamlessly.
                const fresh = await getNeuralQueueResolvedFront(NEURAL_FETCH_BATCH);
                setScrollItems((prev) => {
                  const seen = new Set(prev.map((it) => it.neuralElementId));
                  const unseen = fresh.filter((e) => !seen.has(e.element_id));
                  if (unseen.length === 0) return prev;
                  void buildNeuralScrollItems(unseen, documentsMap, t("queueScroll.unknownDocument")).then(
                    (newItems) => {
                      setScrollItems((cur) => dedupeById([...cur, ...newItems]));
                    },
                  );
                  return prev;
                });
                toast.info(t("neural.refilled"));
              }
            }
            setNeuralRemaining(await getNeuralQueueRemaining());
          } catch {
            // Non-fatal: the advance already happened visually.
          }
        })();
      }
    }

    const sessionState: SessionState<ScrollItem> = {
      items: scrollItemsRef.current,
      currentId: currentItem?.id ?? null,
      reviewedIds: new Set<string>(),
      removedIds: removedIdsRef.current,
      revealRevision: revealRevisionRef.current,
      generation: sessionGenerationRef.current,
    };
    const result = reconcileItemRemoval(sessionState, removedItemId);
    removedIdsRef.current = result.removedIds;
    revealRevisionRef.current = result.revealRevision;

    const removedItem = scrollItemsRef.current.find((it) => it.id === removedItemId);
    if (removedItem) {
      if (removedItem.type === "video-extract" && removedItem.videoExtract?.id) {
        // A video segment is its own session entity. Adding the parent document
        // ID here would hide the source video and every sibling segment.
        removedIdsRef.current.add(removedItem.videoExtract.id);
      } else {
        if (removedItem.learningItem?.id) removedIdsRef.current.add(removedItem.learningItem.id);
        if (removedItem.extract?.id) removedIdsRef.current.add(removedItem.extract.id);
        if (removedItem.documentId) removedIdsRef.current.add(removedItem.documentId);
      }
    }

    scrollItemsRef.current = result.nextItems;
    currentIndexRef.current = result.nextIndex;
    setScrollItems(result.nextItems);
    setCurrentIndex(result.nextIndex);
    setRenderedIndex(result.nextIndex);
    setIsTransitioning(false);
    resetScrollToTop();
  }, [currentIndex, resetScrollToTop, isNeuralMode, scrollItems, documentsMap, toast, t, currentItem]);

  useEffect(() => {
    const syncRev = subscribeReviewSync((event) => {
      if (event.source === "scrollMode") return;
      if (event.type === "review-committed") {
        if (!event.eligible) {
          setDueFlashcards((prev) =>
            prev.filter((item) => canonicalLearningItemId(item.id) !== event.canonicalId)
          );
          setRatedFlashcardIds((prev) => {
            if (prev.has(event.canonicalId)) return prev;
            const next = new Set(prev);
            next.add(event.canonicalId);
            return next;
          });
          const matchingScrollItem = scrollItemsRef.current.find(
            (item) =>
              item.type === "flashcard" &&
              item.learningItem &&
              canonicalLearningItemId(item.learningItem.id) === event.canonicalId
          );
          if (matchingScrollItem) {
            advanceAfterRemoval(matchingScrollItem.id);
          }
        } else {
          const normalized = normalizeLearningItem(event.item as Parameters<typeof normalizeLearningItem>[0]);
          if (normalized && !normalized.is_suspended) {
            setDueFlashcards((prev) => {
              const exists = prev.some(
                (item) => canonicalLearningItemId(item.id) === event.canonicalId
              );
              return exists
                ? prev.map((item) =>
                    canonicalLearningItemId(item.id) === event.canonicalId ? normalized : item
                  )
                : [...prev, normalized];
            });
          }
        }
      } else if (event.type === "review-undone") {
        removedIdsRef.current.delete(event.canonicalId);
        removedIdsRef.current.delete(`flashcard-${event.canonicalId}`);
        setRatedFlashcardIds((prev) => {
          if (!prev.has(event.canonicalId)) return prev;
          const next = new Set(prev);
          next.delete(event.canonicalId);
          return next;
        });
        if (event.eligible) {
          const normalized = normalizeLearningItem(event.item as Parameters<typeof normalizeLearningItem>[0]);
          if (normalized && !normalized.is_suspended) {
            setDueFlashcards((prev) => {
              const exists = prev.some(
                (item) => canonicalLearningItemId(item.id) === event.canonicalId
              );
              return exists
                ? prev.map((item) =>
                    canonicalLearningItemId(item.id) === event.canonicalId ? normalized : item
                  )
                : [...prev, normalized];
            });
          }
        }
      }
    });
    return syncRev;
  }, [advanceAfterRemoval]);

  const handleProvenanceSnooze = useCallback(
    async (days: number) => {
      if (!currentItem) return;
      const targetId =
        detailsQueueItem?.id ??
        (currentItem.type === "flashcard"
          ? currentItem.learningItem?.id
          : currentItem.type === "extract"
            ? currentItem.extract?.id
            : currentItem.type === "video-extract"
              ? currentItem.videoExtract?.id
              : currentItem.documentId) ??
        currentItem.id;
      const targetType =
        detailsQueueItem?.itemType ??
        (currentItem.type === "flashcard" ? "learning-item" : currentItem.type);
      await postponeItem(targetId, days, targetType);
      setItemsReviewedThisSession((prev) => prev + 1);
      advanceAfterRemoval(currentItem.id);
      void loadQueue();
    },
    [advanceAfterRemoval, currentItem, detailsQueueItem, loadQueue]
  );

  const handleDetailsDelete = useCallback(async () => {
    if (!currentItem || isRating) return;
    const flashcardId = currentItem.type === "flashcard" ? currentItem.learningItem?.id : undefined;
    const token = flashcardId
      ? cardMutationCoordinator.acquireMutationToken(flashcardId, "delete")
      : null;
    if (flashcardId && !token) return;

    try {
      if (currentItem.type === "video-extract" && currentItem.videoExtract) {
        await deleteVideoExtract(currentItem.videoExtract.id);
        void queryClient?.invalidateQueries({ queryKey: ["video-extracts"] });
        useQueueStore.getState().invalidateQueueGeneration();
        void useQueueStore.getState().reloadForCurrentMode();
      } else if (currentItem.type === "document" && currentItem.documentId) {
        await deleteDocumentUndoable(currentItem.documentId);
      } else if (currentItem.type === "extract" && currentItem.extract) {
        await deleteExtractUndoable(currentItem.extract.id);
      } else if (currentItem.type === "flashcard" && currentItem.learningItem) {
        await deleteLearningItemUndoable(currentItem.learningItem.id.replace(/^flashcard-/, ""));
      } else {
        token?.release();
        return;
      }
      token?.release();
      advanceAfterRemoval(currentItem.id);
      void loadQueue();
    } catch (err) {
      token?.rollback(err instanceof Error ? err : new Error(String(err)));
      toast.error(t("reviewSession.deleteFailed") || "Delete failed");
    }
  }, [currentItem, isRating, deleteDocumentUndoable, deleteExtractUndoable, deleteLearningItemUndoable, advanceAfterRemoval, loadQueue, queryClient, t]);

  const handleFlashcardDelete = useCallback(async (queueItemId: string, learningItemId: string) => {
    if (isRating) return;
    const canonicalId = learningItemId.replace(/^flashcard-/, "");
    const token = cardMutationCoordinator.acquireMutationToken(canonicalId, "delete");
    if (!token) return;
    try {
      await deleteLearningItemUndoable(canonicalId);
      token.release();
      advanceAfterRemoval(queueItemId);
      void loadQueue();
    } catch (err) {
      token.rollback(err instanceof Error ? err : new Error(String(err)));
      toast.error(t("reviewSession.deleteFailed") || "Delete failed");
    }
  }, [deleteLearningItemUndoable, advanceAfterRemoval, loadQueue, isRating, t]);

  // --- AI Summary (Optimal Queue) ---------------------------------------------------
  // Mirrors the RSS Scroll Mode summary experience but operates on whichever item
  // is currently rendered: a document (using its loaded text content) or an RSS
  // article. Reuses the same summary cache, LLM provider resolution, and
  // ModernSummaryPanel UI as RSS Scroll Mode for consistency.

  // Convert an HTML fragment to plain text for summarization.
  const htmlToText = useCallback((html: string): string => {
    if (typeof document === "undefined") {
      return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    }
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const text = tmp.textContent || tmp.innerText || "";
    return text.replace(/\s+/g, " ").trim();
  }, []);

  const closeSummary = useCallback(() => {
    setShowSummary(false);
  }, []);

  const handleSummarize = useCallback(
    async (params?: { length?: SummaryLength; focus?: SummaryFocus }) => {
      const summaryItem = renderedItem ?? currentItem;
      if (!summaryItem || isSummarizing) return;

      // Resolve the raw text content + identity for the current item.
      let rawContent = "";
      let articleId = "";
      let articleTitle = "";
      let articleUrl: string | undefined;

      if (summaryItem.type === "rss" && summaryItem.rssItem) {
        rawContent = summaryItem.rssItem.content || summaryItem.rssItem.description || "";
        articleId = `rss-${summaryItem.rssItem.id}`;
        articleTitle = summaryItem.rssItem.title;
        articleUrl = summaryItem.rssItem.link;
      } else if (summaryItem.type === "document" && summaryItem.documentId) {
        // Prefer the already-loaded assistant document content; fall back to the
        // document store's plain content if available.
        const doc = documentsRef.current.find((d) => d.id === summaryItem.documentId);
        const fromLoaded = documentContentRef.current;
        rawContent = fromLoaded ?? doc?.content ?? "";
        articleId = `doc-${summaryItem.documentId}`;
        articleTitle = summaryItem.documentTitle || doc?.title || "";
        articleUrl = undefined;
      } else {
        toast.error(t("queueScroll.noContentToSummarize"));
        return;
      }

      const content = htmlToText(rawContent);
      if (!content.trim()) {
        toast.error(t("queueScroll.noContentToSummarize"));
        return;
      }

      const length = params?.length || modernSummaryLength;
      const focus = params?.focus || modernSummaryFocus;

      // Serve from cache when params match.
      const cached = getCachedSummary(articleId, content);
      if (cached && cached.length === length && cached.focus === focus) {
        setSummaryText(cached.content);
        setShowSummary(true);
        return;
      }

      // Resolve an LLM provider (same precedence as RSS Scroll Mode).
      let providerType: string = "openrouter";
      let apiKey: string | undefined;
      let model: string | undefined;
      let baseUrl: string | undefined;

      let aiConfig: AIConfig | null = null;
      try {
        aiConfig = await getAIConfig();
      } catch {
        /* AIConfig may not be initialized yet */
      }

      if (aiConfig?.default_provider && aiConfig.api_keys) {
        const providerMap: Record<string, string> = {
          OpenAI: "openai",
          Anthropic: "anthropic",
          OpenRouter: "openrouter",
          Ollama: "ollama",
        };
        providerType = providerMap[aiConfig.default_provider] ?? "openrouter";
        // get_ai_config REDACTS keys to "*...last4" — a masked value is an
        // unusable placeholder, not a real key. Treat it as absent so the
        // llmProvidersStore fallback below supplies the actual key.
        const rawKey = providerType === "ollama"
          ? undefined
          : (aiConfig.api_keys as Record<string, string | undefined>)[providerType];
        apiKey = rawKey && !rawKey.includes("*") && !rawKey.includes("•")
          ? rawKey
          : undefined;
        model = String(aiConfig.models?.[`${providerType}_model` as keyof typeof aiConfig.models] ?? "");
        baseUrl = providerType === "ollama"
          ? aiConfig.local_settings?.ollama_base_url || undefined
          : providerType === "openai"
            ? aiConfig.local_settings?.openai_base_url || undefined
            : providerType === "deepseek"
              ? aiConfig.local_settings?.deepseek_base_url || undefined
              : undefined;
      }

      if (!apiKey && providerRequiresApiKey(providerType as ConfiguredLLMProvider, baseUrl)) {
        const chosen = getActiveCloudConfig() ?? useLLMProvidersStore.getState().getEnabledProviders().find(
          (p) => (p.apiKey && p.apiKey.trim().length > 0) || providerAllowsKeylessAccess(p.provider, p.baseUrl),
        );
        if (chosen) {
          providerType = chosen.provider;
          apiKey = chosen.apiKey || undefined;
          model = chosen.model || undefined;
          baseUrl = chosen.baseUrl || undefined;
        }
      }

      if (providerRequiresApiKey(providerType as ConfiguredLLMProvider, baseUrl) && !apiKey) {
        toast.error(t("queueScroll.noProviderConfigured"));
        return;
      }

      setIsSummarizing(true);
      setSummaryText("");
      setShowSummary(true);
      setLoadingStage("analyzing");
      setLoadingProgress(SUMMARY_LOADING_STAGES.analyzing.progress);

      try {
        const tokenLimit = SUMMARY_LENGTH_CONFIG[length].tokens;
        const inputWindow = contextWindowTokens && contextWindowTokens > 0 ? contextWindowTokens : 4000;
        const trimmedContent = await trimToTokenWindow(content, inputWindow, String(model || ""));

        const focusInstruction =
          focus === "actionable"
            ? "Focus on actionable takeaways and next steps."
            : focus === "background"
              ? "Provide background context and explain why this matters."
              : "Focus on key points and main conclusions.";

        const messages: LLMMessage[] = [
          {
            role: "system",
            content: `You are a concise article summarizer. ${focusInstruction} Keep the summary under ${tokenLimit} words. Use markdown formatting. Do not include preamble — output only the summary.`,
          },
          {
            role: "user",
            content: `Summarize this article:\n\n${trimmedContent}`,
          },
        ];

        setLoadingStage("extracting");
        setLoadingProgress(SUMMARY_LOADING_STAGES.extracting.progress);

        const summary = (
          await Promise.race([
            chatWithLLM({
              provider: providerType as "openai" | "anthropic" | "gemini" | "deepseek" | "ollama" | "openrouter" | "custom",
              model: model as string | undefined,
              messages,
              maxTokens: Math.max(tokenLimit * 4, 2048),
              apiKey,
              baseUrl,
              temperature: 0.3,
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("Summarization timed out")), 30000)
            ),
          ])
        ).content;

        setLoadingStage("synthesizing");
        setLoadingProgress(SUMMARY_LOADING_STAGES.synthesizing.progress);
        await new Promise((resolve) => setTimeout(resolve, 200));

        setSummaryText(summary);
        setLoadingStage("complete");
        setLoadingProgress(100);

        cacheSummary(articleId, content, summary, { length, focus }, {
          articleTitle,
          articleUrl,
        });
      } catch (error) {
        console.error("Failed to summarize:", error);
        toast.error(
          t("queueScroll.failedSummarize"),
          error instanceof Error ? error.message : "Unknown error"
        );
        setSummaryText("");
      } finally {
        setIsSummarizing(false);
      }
    },
    [
      renderedItem,
      currentItem,
      isSummarizing,
      htmlToText,
      documents,
      modernSummaryLength,
      modernSummaryFocus,
      getCachedSummary,
      cacheSummary,
      contextWindowTokens,
      toast,
      t,
    ]
  );

  // Mouse wheel scroll detection - only navigate when document can't scroll further
  // For EPUB documents, disable auto-advance to allow user to read through the entire book
  useEffect(() => {
    if (settings.scrollQueue.wheelNavigationEnabled === false) {
      return;
    }
    const handleWheel = (e: WheelEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-reading-controls-dock]")) return;
      const now = Date.now();

      if (now - lastScrollTime.current < scrollCooldown) {
        return;
      }

      // EPUBs and PDFs can be lengthy documents, so we don't want to auto-advance when user reaches the end
      // Audio documents need the player to remain visible — wheel events shouldn't navigate away
      // User should be able to scroll through the entire document freely
      let isScrollableDocument = false;
      let isYouTubeItem = false;
      if (currentItem?.type === "document" && currentItem.documentId) {
        const doc = documents.find(d => d.id === currentItem.documentId);
        if (doc) {
          const fileType = doc.fileType || doc.filePath?.split('.').pop()?.toLowerCase();
          isScrollableDocument = fileType === "epub" || fileType === "pdf" || fileType === "audio";
          isYouTubeItem = fileType === "youtube"
            || !!doc.filePath?.includes("youtube.com")
            || !!doc.filePath?.includes("youtu.be");
        }
      }

      // For EPUB, PDF, audio documents, and extract/flashcard review items,
      // don't auto-advance on scroll — the user must rate, dismiss, or use
      // keyboard/navigation buttons to move on. Without this, residual wheel
      // momentum (e.g. trackpad inertia from the prior document) flashes the
      // card and immediately advances past it.
      if (
        isScrollableDocument ||
        currentItem?.type === "podcast" ||
        currentItem?.type === "extract" ||
        currentItem?.type === "flashcard"
      ) {
        return; // Let the document/player/card scroll normally, no auto-advance
      }

      // Find the scrollable content element
      const target = e.target as HTMLElement;
      if (target.closest(".assistant-panel, [data-reading-controls-dock]")) {
        return;
      }
      const transcriptScrollElement = target.closest('[data-transcript-scroll="true"]') as HTMLElement | null;
      const extractScrollContainer = target.closest('[data-extract-scroll="true"]') as HTMLElement | null;
      // For textareas inside extract cards, the textarea itself handles scrolling
      // internally — the parent overflow container never scrolls, so we must check
      // the textarea's scroll position instead of the container's.
      const extractScrollElement = (target.tagName === 'TEXTAREA' && extractScrollContainer)
        ? (target as HTMLElement)
        : extractScrollContainer;
      const scrollableElement = transcriptScrollElement
        || extractScrollElement
        || target.closest('[class*="overflow"]') as HTMLElement
        || target.closest('.prose') as HTMLElement
        || document.documentElement;

      if (scrollableElement) {
        const canScrollDown = scrollableElement.scrollTop < (scrollableElement.scrollHeight - scrollableElement.clientHeight - 10);
        const canScrollUp = scrollableElement.scrollTop > 10;

        if (!(isYouTubeItem && !transcriptScrollElement)) {
          // If scrolling down and document can still scroll down, let it scroll
          if (e.deltaY > 0 && canScrollDown) {
            return; // Let the document scroll normally
          }
          // If scrolling up and document can still scroll up, let it scroll
          if (e.deltaY < 0 && canScrollUp) {
            return; // Let the document scroll normally
          }
        }
      }

      // Document is at edge, navigate to next/previous
      lastScrollTime.current = now;

      // Scroll down = next document
      if (e.deltaY > 0) {
        goToNext();
      }
      // Scroll up = previous document
      else if (e.deltaY < 0) {
        goToPrevious();
      }
    };

    const container = containerRef.current;
    if (container) {
      container.addEventListener("wheel", handleWheel, { passive: true });
      return () => container.removeEventListener("wheel", handleWheel);
    }
  }, [goToNext, goToPrevious, currentItem, documents, settings.scrollQueue.wheelNavigationEnabled]);

  const toggleFullscreen = useCallback(async () => {
    try {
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
    }
  }, [isFullscreen]);

  // Keyboard navigation for TikTok-style scroll mode:
  // Up/Down navigates queue items, Left/Right scrolls item content vertically.
  useEffect(() => {
    const getScrollableContentElement = (): HTMLElement | null => {
      if (!containerRef.current) return null;

      // Prefer transcript panel when present (YouTube items).
      const transcriptEl = containerRef.current.querySelector('[data-transcript-scroll="true"]') as HTMLElement | null;
      if (transcriptEl) {
        return transcriptEl;
      }

      // RSS item container (outer overflow wrapper around the reading surface).
      const rssScrollable = rssContentRef.current?.parentElement as HTMLElement | null;
      if (rssScrollable && rssScrollable.scrollHeight > rssScrollable.clientHeight + 4) {
        return rssScrollable;
      }

      // Document viewer's explicit scroll container (PDF and some other viewers).
      const docScrollContainer = containerRef.current.querySelector('[data-document-scroll-container]') as HTMLElement | null;
      if (docScrollContainer) {
        return docScrollContainer;
      }

      // Fallback: document content host.
      const docContentHost = containerRef.current.querySelector('[data-document-content="true"]') as HTMLElement | null;
      if (docContentHost && docContentHost.scrollHeight > docContentHost.clientHeight + 4) {
        return docContentHost;
      }

      return null;
    };

    const scrollContentVertically = (direction: "up" | "down") => {
      const scrollable = getScrollableContentElement();
      if (!scrollable) return;

      const delta = direction === "down" ? 180 : -180;
      scrollable.scrollBy({ top: delta, behavior: "smooth" });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (highestOverlayPriority() >= 100) return;
      // Don't trigger if typing in input
      const target = e.target as HTMLElement | null;
      if (
        isEditableEventTarget(target) ||
        isEditableEventTarget(document.activeElement)
      ) {
        return;
      }
      if (typeof target?.closest === "function" && target.closest(".assistant-panel, [data-reading-controls-dock]")) {
        return;
      }

      // The dock owns its configured keys, even when remapped to Space or an arrow.
      if (readingDock && matchingReadingShortcut(e)) return;

      // Keep Alt+P bound to the queue item's priority. The embedded
      // DocumentViewer has its own document-only shortcut, but the overlay
      // also reviews extracts whose priority belongs to the extract itself.
      // Handling the shortcut in the queue keeps both entry points on the
      // overlay's active-item commit path.
      const priorityCombo = getShortcutCombo("doc.priority");
      if (
        isActiveTab &&
        priorityCombo &&
        eventMatchesCombo(e, priorityCombo) &&
        typeof currentPrioritySlider === "number"
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openCurrentItemPriority();
        return;
      }

      const isReviewItem = currentItem?.type === "flashcard" || currentItem?.type === "extract";
      const isDocItem = currentItem?.type === "document";

      if (!isDocItem && handleVolumeRockerNavigation(
        e,
        settings.interface.volumeRockerScroll || "none",
        {
          pageUp: () => {
            if (isMobile) {
              setShowControls(false);
              setShowRatingControls(false);
            }
            goToPrevious();
          },
          pageDown: () => {
            if (isMobile) {
              setShowControls(false);
              setShowRatingControls(false);
            }
            goToNext();
          },
          scrollUp: () => {
            if (isMobile) {
              setShowControls(false);
              setShowRatingControls(false);
            }
            scrollContentVertically("up");
          },
          scrollDown: () => {
            if (isMobile) {
              setShowControls(false);
              setShowRatingControls(false);
            }
            scrollContentVertically("down");
          },
        },
      )) return;

      // Space (flashcard reveal) and 1-4 (rating) shortcuts — decided by a
      // pure, unit-tested helper. Flashcards reveal on Space only while the
      // answer is hidden, and rate on 1-4 only after it is revealed, matching
      // the card's own buttons and the review session.
      const ratingKeyAction = resolveScrollRatingKey(e.key, {
        itemType: currentItem?.type,
        flashcardRevealed: flashcardRevealedRef.current,
        isRating,
        ratingAllowed: allowsNumericReadingRating,
        // Native 0-5 grade keys apply ONLY to flashcards (the one item type
        // scheduled by the Adaptive/Precision flashcard scheduler); documents and
        // extracts keep 1-4 keys matching their on-screen buttons.
        nativeGrades: usesNativeGradeKeys(currentItem?.type, settings.learning.algorithm),
      });
      if (ratingKeyAction?.kind === "reveal-flashcard") {
        // The card's own Space handler only fires when focus is inside the
        // card; in Scroll Mode focus sits on the page, so drive the reveal
        // through the window-event bridge instead.
        e.preventDefault();
        e.stopImmediatePropagation();
        window.dispatchEvent(new CustomEvent(FLASHCARD_REVEAL_EVENT));
        return;
      }
      if (ratingKeyAction?.kind === "rate") {
        // Rate the current item with the number keys — the same action as the
        // rating buttons. stopImmediatePropagation prevents a double rating
        // when a per-item handler would also fire.
        e.preventDefault();
        e.stopImmediatePropagation();
        rateCurrentItemRef.current(ratingKeyAction.rating, ratingKeyAction.grade);
        return;
      }

      if (e.key === " ") {
        if (isReviewItem) {
          return;
        }
        e.preventDefault();
        goToNext();
      } else if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        goToNext();
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        goToPrevious();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        scrollContentVertically("down");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        scrollContentVertically("up");
      }

      // Cmd+Shift+Q / Ctrl+Shift+Q to toggle docked Q&A creator when on an extract
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "q") {
        if (currentItem?.type === "extract" && currentItem.extract) {
          e.preventDefault();
          e.stopImmediatePropagation();
          setActiveExtractForQA((prev) =>
            prev === currentItem.extract!.id ? null : currentItem.extract!.id
          );
          return;
        }
      }

      // Cmd+E / Ctrl+E to edit card when on a flashcard
      if ((e.metaKey || e.ctrlKey) && (e.key === "e" || e.key === "E")) {
        if (currentItem?.type === "flashcard" && currentItem.learningItem) {
          e.preventDefault();
          e.stopImmediatePropagation();
          const card = currentItem.learningItem;
          const canonical = card.id.startsWith("flashcard-")
            ? { ...card, id: card.id.replace(/^flashcard-/, "") }
            : card;
          setEditingLearningItem(canonical);
          return;
        }
      }

      const fullscreenCombo = getShortcutCombo("view.fullscreen");
      if (fullscreenCombo && eventMatchesCombo(e, fullscreenCombo)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleFullscreen();
      } else if (e.key === "Escape") {
        // Don't close the tab if an overlay (modal/popup/dialog) is open —
        // let the overlay's own handler consume the Escape instead.
        const overlayOpen = !!(editingLearningItem || flashcardStudioSeed || activeExtractForCloze || activeExtractForQA || isExtractDialogOpen || showSettings || showRssSettings);
        if (overlayOpen) {
          // Don't stop propagation — let the modal/popup handle Escape at bubble phase
          return;
        }
        e.stopImmediatePropagation();
        if (isFullscreen) {
          toggleFullscreen();
          return;
        }
        // Exit scroll mode — close tab and return to previous tab
        if (activeTabId) {
          closeTab(activeTabId);
        }
      } else if (e.key === "h" || e.key === "?") {
        // Toggle controls
        setShowControls((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [readingDock, currentItem, currentItem?.type, isRating, allowsNumericReadingRating, goToNext, goToPrevious, isFullscreen, toggleFullscreen, activeTabId, closeTab, settings.interface.volumeRockerScroll, settings.learning.algorithm, editingLearningItem, isActiveTab, openCurrentItemPriority]);

  // Bridge for TikTok-style vertical paging originating inside the EPUB iframe.
  // Touches inside epub.js's iframe are isolated from the parent document, so the
  // queue's own touch handler can't see them. The EPUBViewer instead pages the
  // book internally (rendition.next/prev) and, when the user is already on the
  // first/last page, dispatches this event so the queue advances to the next item.
  // This is what makes a long EPUB feel like a Kindle: swipe to turn pages, and a
  // swipe past the final page moves on in the queue — no need to "scroll to the
  // bottom" of the whole book.
  useEffect(() => {
    const handleBridge = (e: Event) => {
      const detail = (e as CustomEvent<{ direction: "next" | "prev" }>).detail;
      if (!detail) return;
      // Flashcards and extracts require an explicit rating/dismissal — they
      // must not be skipped by a bridged swipe from the EPUB viewer (or any
      // other dispatcher). A residual/queued swipe event arriving right after
      // advancing onto a card would otherwise flash the card and advance past
      // it before the user can answer. This matches the wheel and touch
      // handlers' guards for these types.
      if (
        currentItem?.type === "flashcard" ||
        currentItem?.type === "extract"
      ) {
        return;
      }
      if (detail.direction === "next") goToNext();
      else goToPrevious();
    };
    const handleLongPressBridge = () => {
      setShowControls(true);
      setShowRatingControls(true);
    };
    const handleHideControlsBridge = () => {
      setShowControls(false);
      setShowRatingControls(false);
    };
    window.addEventListener("plethora-queue-swipe", handleBridge as EventListener);
    window.addEventListener("plethora-queue-long-press", handleLongPressBridge);
    window.addEventListener("plethora-queue-hide-controls", handleHideControlsBridge);
    return () => {
      window.removeEventListener("plethora-queue-swipe", handleBridge as EventListener);
      window.removeEventListener("plethora-queue-long-press", handleLongPressBridge);
      window.removeEventListener("plethora-queue-hide-controls", handleHideControlsBridge);
    };
  }, [goToNext, goToPrevious, currentItem]);

  // Auto-hide controls after 3 seconds of idle (both mobile/touch and desktop).
  //
  // The interaction listeners stay attached even while the controls are
  // hidden, so any mouse movement, touch, or keystroke brings them straight
  // back. This is essential because some content — notably the YouTube
  // <iframe> — swallows pointer events: if the idle timer fires while the
  // cursor is over the video (or after navigating to a new item), the menu
  // must still be recoverable. Earlier this effect early-returned while
  // hidden, deregistering these listeners and leaving the top-layer menu
  // (settings, item details, read/dismiss) permanently stuck invisible.
  useEffect(() => {
    let hideTimeout: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      clearTimeout(hideTimeout);
      hideTimeout = setTimeout(() => {
        if (highestOverlayPriority() >= 100) resetTimer();
        else setShowControls(false);
      }, 3000);
    };

    const handleInteraction = () => {
      if (highestOverlayPriority() >= 100) return;
      setShowControls(true);
      resetTimer();
    };

    const handleTouchActivity = () => {
      // Touch scrolling counts as activity for the idle timer, but only the
      // stationary-tap classifier may change overlay visibility.
      resetTimer();
    };

    // "h"/"?" are the manual show/hide toggle handled by the keydown effect
    // below; don't let them force the controls back on through this listener.
    const handleKeyInteraction = (e: KeyboardEvent) => {
      if (highestOverlayPriority() >= 100) return;
      if (e.key === "h" || e.key === "?") return;
      if (isVolumeRockerNavigationKey(e.key, settings.interface.volumeRockerScroll || "none")) return;
      handleInteraction();
    };

    // Pointer activity forwarded from the content iframes (EPUB, HTML) —
    // see utils/iframePointerActivity.ts. Without this, the controls hid
    // after the idle timeout fired while the cursor was over the reading
    // content and could only be recovered from the non-iframe chrome (top
    // bar, side rails, edges); moving the pointer to the bottom of the
    // content did nothing. Touch keeps its own semantics: it resets the
    // idle timer but must not reveal the controls (mobile is tap-to-toggle).
    const handleIframePointerActivity = (e: Event) => {
      const kind = (e as CustomEvent<{ kind?: string }>).detail?.kind;
      if (kind === "touch") {
        handleTouchActivity();
      } else {
        handleInteraction();
      }
    };

    resetTimer();

    window.addEventListener("mousemove", handleInteraction);
    window.addEventListener("touchstart", handleTouchActivity, { passive: true });
    window.addEventListener("keydown", handleKeyInteraction);
    window.addEventListener(IFRAME_POINTER_ACTIVITY_EVENT, handleIframePointerActivity);

    return () => {
      window.removeEventListener("mousemove", handleInteraction);
      window.removeEventListener("touchstart", handleTouchActivity);
      window.removeEventListener("keydown", handleKeyInteraction);
      window.removeEventListener(IFRAME_POINTER_ACTIVITY_EVENT, handleIframePointerActivity);
      clearTimeout(hideTimeout);
    };
  }, [settings.interface.volumeRockerScroll]);

  // Handle rating (for documents, flashcards, or mark as read for RSS).
  // `grade` carries the exact 0-5 grade under six-grade schemas so
  // the backend schedules natively instead of collapsing via rating_to_grade;
  // the equivalent legacy 1-4 `rating` is still populated.
  const handleRating = async (rating: number, grade?: number) => {
    if (!allowsNumericReadingRating) return;
    if (activeTabQueueData.guidedStageKey && (!activeTabId || !guidedSessionController.ownsTab(activeTabId) || !guidedSessionController.canInteract())) return;

    if (!currentItem) {
      return;
    }

    if (isRating || guidedRating.current) {
      return;
    }

    const flashcardId = currentItem.type === "flashcard" ? currentItem.learningItem?.id : undefined;
    const token = flashcardId
      ? cardMutationCoordinator.acquireMutationToken(flashcardId, "rate")
      : null;
    if (flashcardId && !token) {
      return;
    }

    let resolveGuidedRating: (() => void) | undefined;
    if (activeTabQueueData.guidedStageKey) {
      guidedRating.current = new Promise(resolve => { resolveGuidedRating = resolve; });
    }
    setIsRating(true);
    const ratedItemId = currentItem.id;

    try {
      // Active seconds, not wall-clock: an item left on screen while the user
      // was elsewhere no longer inflates the recorded time. Consuming them
      // here also stops them from being sent again as unrated time.
      notifyEngagement();
      const timeTaken = Math.max(1, consumeActiveSeconds());

      if (currentItem.type === "video-extract" && currentItem.videoExtract) {
        const extractId = currentItem.videoExtract.id;
        const result = await videoReview.rate(extractId, rating);
        if (!result) return;
        emitInteractionFeedback("review.card-graded", { rating }, {
          interactionId: createFeedbackInteractionId(),
          origin: "user",
        });
        setRatedVideoExtractIds(prev => {
          const next = new Set(prev);
          next.add(extractId);
          return next;
        });
        if (rating >= 2) {
          pruneCustomQueueItem((item) => item.itemType === "video-extract" && (item.entityId ?? item.id) === extractId);
        }
        const nextSessionCount = itemsReviewedThisSession + 1;
        setItemsReviewedThisSession(nextSessionCount);
        if (nextSessionCount > 0 && nextSessionCount % 5 === 0) {
          emitInteractionFeedback("review.progress-milestone", { completedCount: nextSessionCount }, {
            interactionId: createFeedbackInteractionId(),
            origin: "user",
          });
        }
        if (scrollItems.length <= 1) {
          emitInteractionFeedback("review.session-completed", {
            reviewsCompleted: nextSessionCount,
            correctCount: nextSessionCount,
            durationMs: 0,
          }, {
            interactionId: createFeedbackInteractionId(),
            origin: "user",
          });
        }
        advanceAfterRemoval(ratedItemId);
        return;
      }

      if (currentItem.type === "document") {
        if (!currentItem.documentId) {
          console.error("[QueueScroll] Document item has no documentId!");
          throw new Error("Document ID is missing");
        }

        // Use the engaging FSRS-6 scheduler!
        const result = await rateDocumentEngaging(currentItem.documentId, rating, timeTaken);
        playDocumentRatedSound(rating);
        emitInteractionFeedback("queue.document-rated", {
          rating,
          grade,
          documentId: currentItem.documentId,
          sessionOffset: itemsReviewedThisSession + 1,
        }, {
          interactionId: createFeedbackInteractionId(),
          origin: "user",
        });

        // Track rated document to prevent immediate re-appearance
        setRatedDocumentIds(prev => {
          const newSet = new Set(prev);
          newSet.add(currentItem.documentId!);
          return newSet;
        });
        // Synchronize Reading Queue store so completed documents do not persist in Queue tab
        if (result?.next_review_date && new Date(result.next_review_date).getTime() <= Date.now()) {
          useQueueStore.getState().applyItemDelta(currentItem.documentId, {
            dueDate: result.next_review_date,
          });
        } else {
          useQueueStore.getState().removeItemsLocally([currentItem.documentId]);
          pruneCustomQueueItem((item) => item.itemType === "document" && item.documentId === currentItem.documentId);
        }

        // Track items reviewed this session
        const nextSessionCount = itemsReviewedThisSession + 1;
        setItemsReviewedThisSession(nextSessionCount);

        // Milestone celebrations: multiples of 5 in session
        if (nextSessionCount > 0 && nextSessionCount % 5 === 0) {
          emitInteractionFeedback("review.progress-milestone", { completedCount: nextSessionCount }, {
            interactionId: createFeedbackInteractionId(),
            origin: "user",
          });
        }

        // Session completion when last item is reviewed
        if (scrollItems.length <= 1) {
          emitInteractionFeedback("review.session-completed", {
            reviewsCompleted: nextSessionCount,
            correctCount: nextSessionCount,
            durationMs: 0,
          }, {
            interactionId: createFeedbackInteractionId(),
            origin: "user",
          });
        }

        advanceAfterRemoval(ratedItemId);
      } else if (currentItem.type === "flashcard" && currentItem.learningItem) {
        // Rate flashcard using the active scheduler (FSRS/Classic four-grade, or
        // Adaptive/Precision natively via `grade`).
        let updatedLearningItem: Awaited<ReturnType<typeof submitReview>> | undefined;
        try {
          updatedLearningItem = await submitReview(currentItem.learningItem.id, rating, timeTaken, undefined, {
            algorithm: settings.learning.algorithm,
          });
          token?.release();
        } catch (err) {
          token?.rollback(err instanceof Error ? err : new Error(String(err)));
          throw err;
        }
        emitInteractionFeedback("review.card-graded", { rating }, { interactionId: createFeedbackInteractionId(), origin: "user" });

        // Synchronize Reading Queue, Review View, and mounted Scroll Mode sessions
        if (updatedLearningItem) {
          reconcileScheduledReview(updatedLearningItem, {
            source: "scrollMode",
            buryExtractId: currentItem.learningItem.extract_id ?? null,
          });
        } else {
          useQueueStore.getState().removeItemsLocally([currentItem.learningItem.id]);
        }

        // Track items reviewed
        setItemsReviewedThisSession(prev => prev + 1);

        // Remove the rated flashcard from both dueFlashcards and scrollItems
        setDueFlashcards(prev => prev.filter(item => item.id !== currentItem.learningItem!.id));
        // Record so the queue-list rebuild (re-derives from static customQueueItems)
        // does not re-insert this card.
        setRatedFlashcardIds(prev => {
          const next = new Set(prev);
          next.add(currentItem.learningItem!.id);
          return next;
        });
        const flashcardScheduledFuture = updatedLearningItem?.due_date
          ? Date.parse(updatedLearningItem.due_date) > endOfUtcDayMs()
          : rating >= 2;
        if (flashcardScheduledFuture) {
          const ratedCardId = currentItem.learningItem.id;
          pruneCustomQueueItem((item) => {
            if (item.itemType !== "learning-item") return false;
            const rawId = (item.learningItemId ?? item.id).replace(/^flashcard-/, "");
            return rawId === ratedCardId || item.id === currentItem.id;
          });
        }
        advanceAfterRemoval(ratedItemId);
      } else if (currentItem.type === "rss" && currentItem.rssItem && currentItem.rssFeed) {
        // Mark RSS item as read
        await markItemReadAuto(currentItem.rssFeed.id, currentItem.rssItem.id, true);
        playDocumentRatedSound(3);

        // Track read RSS item to prevent re-appearance in custom subset rebuilds
        setReadRssItemIds(prev => {
          const newSet = new Set(prev);
          newSet.add(currentItem.rssItem!.id);
          return newSet;
        });
        const ratedRssId = currentItem.rssItem.id;
        pruneCustomQueueItem((item) => item.itemType === "rss-article" && (item.id === currentItem.id || (item as any).rssItem?.id === ratedRssId));

        // Track items reviewed
        setItemsReviewedThisSession(prev => prev + 1);

        // Remove from scroll items and advance — the useEffect rebuild will
        // handle refreshing the full list (filtering out read items via readRssItemIds)
        advanceAfterRemoval(ratedItemId);
      } else if (currentItem.type === "extract" && currentItem.extract) {
        const updatedExtract = await submitExtractReview(currentItem.extract.id, rating, timeTaken);
        useQueueStore.getState().removeItemsLocally([currentItem.extract.id]);

        // Track items reviewed
        setItemsReviewedThisSession(prev => prev + 1);

        setDueExtracts(prev => prev.filter(e => e.id !== currentItem.extract!.id));
        // Record so the queue-list rebuild does not re-insert this extract.
        setRatedExtractIds(prev => {
          const next = new Set(prev);
          next.add(currentItem.extract!.id);
          return next;
        });
        const extractScheduledFuture = updatedExtract?.next_review_date
          ? Date.parse(updatedExtract.next_review_date) > endOfUtcDayMs()
          : rating >= 2;
        if (extractScheduledFuture) {
          const ratedExtractId = currentItem.extract.id;
          pruneCustomQueueItem((item) => item.itemType === "extract" && (item.extractId ?? item.id) === ratedExtractId);
        }
        advanceAfterRemoval(ratedItemId);
      } else if (currentItem.type === "podcast" && currentItem.podcastEpisode) {
        // Mark podcast episode as played
        await markEpisodePlayed(currentItem.podcastEpisode.id, true);
        pruneCustomQueueItem((item) => item.id === currentItem.id);

        // Track items reviewed
        setItemsReviewedThisSession(prev => prev + 1);

        advanceAfterRemoval(ratedItemId);
      }

      // Allow transition to complete, then release rating lock
      setTimeout(() => {
        setIsRating(false);
      }, 300);
    } catch (error) {
      console.error("[QueueScroll] Failed to handle rating:", error);
      toast.error(
        t("queueScroll.ratingFailed"),
        error instanceof Error ? error.message : t("queueScroll.pleaseTryAgain")
      );
    } finally {
      resolveGuidedRating?.();
      guidedRating.current = null;
      // Always reset isRating after a short delay, even on error
      setTimeout(() => {
        setIsRating(false);
      }, 500);
    }
  };

  // Keep the keydown effect's rating hook pointing at the latest handler.
  useEffect(() => {
    rateCurrentItemRef.current = handleRating;
  }, [handleRating]);

  const handleDismiss = async () => {
    if (activeTabQueueData.guidedStageKey && (!activeTabId || !guidedSessionController.ownsTab(activeTabId) || !guidedSessionController.canInteract())) return;

    if (!currentItem) {
      return;
    }

    if (isRating) {
      return;
    }

    // Supported types for dismissal/removal: document, flashcard, extract, video extract
    if (
      currentItem.type !== "document" &&
      currentItem.type !== "flashcard" &&
      currentItem.type !== "extract" &&
      currentItem.type !== "video-extract"
    ) {
      toast.info(t("queueScroll.dismissNotAvailable"), t("queueScroll.onlyDismissableItems") !== "queueScroll.onlyDismissableItems" ? t("queueScroll.onlyDismissableItems") : "Only documents, flashcards, and extracts can be dismissed");
      return;
    }

    setIsRating(true);
    const dismissedItemId = currentItem.id;

    try {
      emitInteractionFeedback("action.committed", {}, {
        interactionId: createFeedbackInteractionId(),
        origin: "user",
      });

      if (currentItem.type === "video-extract" && currentItem.videoExtract) {
        const extractId = currentItem.videoExtract.id;
        await setVideoExtractQueueMembership(extractId, false);
        void queryClient?.invalidateQueries({ queryKey: ["video-extracts"] });
        useQueueStore.getState().invalidateQueueGeneration();
        void useQueueStore.getState().reloadForCurrentMode();
        setRatedVideoExtractIds((prev) => {
          const next = new Set(prev);
          next.add(extractId);
          return next;
        });
        setItemsReviewedThisSession((prev) => prev + 1);
        toast.success(
          t("videoExtract.removedFromQueue") !== "videoExtract.removedFromQueue"
            ? t("videoExtract.removedFromQueue")
            : "Removed from queue",
          t("videoExtract.removedFromQueueDesc") !== "videoExtract.removedFromQueueDesc"
            ? t("videoExtract.removedFromQueueDesc")
            : "The saved extract remains available in the video's Extracts view.",
          {
            action: {
              label: t("queue.undo"),
              onClick: async () => {
                try {
                  await setVideoExtractQueueMembership(extractId, true);
                  await loadQueue();
                  toast.success(t("queue.restored"), t("queue.scheduleUpdated"));
                } catch (error) {
                  toast.error(t("queue.couldNotRestoreItem"), error instanceof Error ? error.message : t("queue.pleaseRefresh"));
                }
              },
            },
          },
        );
      } else if (currentItem.type === "document" && currentItem.documentId) {

        // Call API to dismiss document
        await dismissDocument(currentItem.documentId, true);

        // Patch the local documents store so `documentsMap` reflects
        // isDismissed=true immediately. Without this, a scroll-session rebuild
        // (e.g. from a concurrent queue load) re-filters the stale document as
        // still active and resurrects the just-dismissed item.
        updateDocument(currentItem.documentId, { isDismissed: true });

        // Track dismissed document
        setRatedDocumentIds((prev) => {
          const newSet = new Set(prev);
          newSet.add(currentItem.documentId!);
          return newSet;
        });
        pruneCustomQueueItem((item) => item.itemType === "document" && item.documentId === currentItem.documentId);

        // Track items reviewed this session
        setItemsReviewedThisSession((prev) => prev + 1);

        toast.success(t("queueScroll.documentDismissed"), t("queueScroll.documentDismissedDesc"));
      } else if (currentItem.type === "flashcard" && currentItem.learningItem) {
        const cardId = currentItem.learningItem.id;

        // Call API to suspend flashcard
        await bulkSuspendItems([cardId]);

        // Track items reviewed this session
        setItemsReviewedThisSession((prev) => prev + 1);

        // Remove from dueFlashcards state to prevent re-populating on state recalculation
        setDueFlashcards((prev) => prev.filter((item) => item.id !== cardId));
        // Record so the queue-list rebuild does not re-insert this card.
        setRatedFlashcardIds((prev) => {
          const next = new Set(prev);
          next.add(cardId);
          return next;
        });
        pruneCustomQueueItem((item) => {
          if (item.itemType !== "learning-item") return false;
          const rawId = (item.learningItemId ?? item.id).replace(/^flashcard-/, "");
          return rawId === cardId || item.id === currentItem.id;
        });

        toast.success(
          t("queueScroll.cardSuspended") !== "queueScroll.cardSuspended" ? t("queueScroll.cardSuspended") : "Flashcard suspended",
          t("queueScroll.cardSuspendedDesc") !== "queueScroll.cardSuspendedDesc" ? t("queueScroll.cardSuspendedDesc") : "This flashcard has been suspended and will not appear in reviews."
        );
      } else if (currentItem.type === "extract" && currentItem.extract) {
        const extractId = currentItem.extract.id;

        // Call API to delete extract
        await deleteExtract(extractId);

        // Track items reviewed this session
        setItemsReviewedThisSession((prev) => prev + 1);

        // Remove from dueExtracts state to prevent re-populating on state recalculation
        setDueExtracts((prev) => prev.filter((e) => e.id !== extractId));
        // Record so the queue-list rebuild does not re-insert this extract.
        setRatedExtractIds((prev) => {
          const next = new Set(prev);
          next.add(extractId);
          return next;
        });
        pruneCustomQueueItem((item) => item.itemType === "extract" && (item.extractId ?? item.id) === extractId);

        toast.success(
          t("queueScroll.extractDeleted") !== "queueScroll.extractDeleted" ? t("queueScroll.extractDeleted") : "Extract deleted",
          t("queueScroll.extractDeletedDesc") !== "queueScroll.extractDeletedDesc" ? t("queueScroll.extractDeletedDesc") : "This extract has been deleted successfully."
        );
      }

      advanceAfterRemoval(dismissedItemId);
    } catch (error) {
      console.error(`[QueueScroll] Failed to dismiss ${currentItem.type}:`, error);
      toast.error(
        t("queueScroll.dismissFailed"),
        error instanceof Error ? error.message : t("queueScroll.pleaseTryAgain")
      );
    } finally {
      setTimeout(() => {
        setIsRating(false);
      }, 500);
    }
  };

  const handleRssToggleFavorite = useCallback(async (feedId: string, itemId: string) => {
    try {
      await toggleItemFavoriteAuto(feedId, itemId);
    } catch (error) {
      console.warn("Failed to toggle RSS favorite:", error);
    }
    setScrollItems((prev) =>
      prev.map((item) =>
        item.type === "rss" && item.rssFeed?.id === feedId && item.rssItem?.id === itemId
          ? { ...item, rssItem: { ...item.rssItem!, favorite: !item.rssItem?.favorite } }
          : item
      )
    );
  }, []);

  // Touch gesture handlers — TikTok-style vertical paging plus horizontal swipe
  // ratings for RSS items.
  //
  // Vertical: a deliberate upward drag advances to the next item and a downward
  // drag returns to the previous one, but only once the current item's content is
  // already scrolled to its edge — so the user can read through a long EPUB/PDF or
  // article, then one more flick flips to the next item. For EPUB/PDF/audio (which
  // render inside iframes/canvases where event.target traversal can't reach the
  // real scroll element) we trust the scrollPercent reported by the viewer via
  // scrollStateRef instead.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let currentX = 0;
    let currentY = 0;
    let touchStartTarget: EventTarget | null = null;
    let longPressTimeout: ReturnType<typeof setTimeout> | null = null;
    let longPressTriggered = false;
    // Track the last scrollable element we found during the move so the edge
    // check at touchend stays consistent even if target changed mid-gesture.
    let trackedScrollEl: HTMLElement | null = null;
    let extractReadingScroll: HTMLElement | null = null;
    let extractReadingStart = 0;

    const handleTouchStart = (e: TouchEvent) => {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      currentX = touchStartX;
      currentY = touchStartY;
      touchStartTime = Date.now();
      touchStartTarget = e.target;
      trackedScrollEl = null;
      extractReadingScroll = e.target instanceof HTMLElement
        ? e.target.closest<HTMLElement>("[data-extract-reading-scroll]")
        : null;
      extractReadingStart = extractReadingScroll?.scrollTop ?? 0;
      longPressTriggered = false;
      if (longPressTimeout) clearTimeout(longPressTimeout);
      if (isMobile && isEligibleOverlayTapTarget(touchStartTarget)) {
        longPressTimeout = setTimeout(() => {
          if (hasActiveTextSelection(window.getSelection())) return;
          longPressTriggered = true;
          setShowControls(true);
          setShowRatingControls(true);
        }, 550);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      currentX = e.touches[0].clientX;
      currentY = e.touches[0].clientY;
      if (!isStationaryTap(
        { x: touchStartX, y: touchStartY },
        { x: currentX, y: currentY },
      ) && longPressTimeout) {
        clearTimeout(longPressTimeout);
        longPressTimeout = null;
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (longPressTimeout) {
        clearTimeout(longPressTimeout);
        longPressTimeout = null;
      }
      if (longPressTriggered) {
        longPressTriggered = false;
        return;
      }
      const touchEndX = currentX;
      const touchEndY = currentY;
      const deltaX = touchEndX - touchStartX;
      const deltaY = touchEndY - touchStartY;
      const deltaTime = Date.now() - touchStartTime;

      const absDeltaX = Math.abs(deltaX);
      const absDeltaY = Math.abs(deltaY);
      // Pixels of movement per ms. A casual flick is ~0.4–1.0 px/ms.
      const velocity = deltaTime > 0 ? Math.sqrt(deltaX * deltaX + deltaY * deltaY) / deltaTime : 0;

      const target = e.target as HTMLElement;
      if (target.closest(".assistant-panel, [data-reading-controls-dock]")) return;

      if (isStationaryTap(
        { x: touchStartX, y: touchStartY },
        { x: touchEndX, y: touchEndY },
      )) {
        if (
          isEligibleOverlayTapTarget(touchStartTarget)
          && !hasActiveTextSelection(window.getSelection())
        ) {
          setShowControls((visible) => !visible);
        }
        return;
      }

      // Horizontal swipe → RSS rate/favorite (unchanged behavior).
      if (absDeltaX > absDeltaY) {
        const minSwipeDistance = 50;
        const minVelocity = 0.3;
        if (absDeltaX > minSwipeDistance && velocity > minVelocity) {
          if (currentItem?.type === "rss" && currentItem.rssFeed && currentItem.rssItem) {
            if (deltaX > 0) {
              void handleRating(1);
            } else if (deltaX < 0) {
              void handleRssToggleFavorite(currentItem.rssFeed.id, currentItem.rssItem.id);
            }
          }
        }
        return;
      }

      // --- Vertical: TikTok-style paging ---
      // Require either a firm drag (>= 90px) or a brisk flick (>= 0.45 px/ms).
      // Lowering both thresholds makes the gesture feel responsive on phones.
      const minDragDistance = 90;
      const minFlickVelocity = 0.45;
      if (absDeltaY < minDragDistance && velocity < minFlickVelocity) return;

      if (target.closest("[data-extract-rating-footer]")) return;
      if (extractReadingScroll) {
        const { scrollTop, scrollHeight, clientHeight } = extractReadingScroll;
        if (scrollTop !== extractReadingStart) return;
        if (deltaY < 0 ? scrollTop < scrollHeight - clientHeight - 1 : scrollTop > 1) return;
      }

      // Determine document type so we can pick the right "at edge?" signal.
      let isScrollableDocument = false;
      let isYouTubeItem = false;
      if (currentItem?.type === "document" && currentItem.documentId) {
        const doc = documents.find(d => d.id === currentItem.documentId);
        if (doc) {
          const fileType = doc.fileType || doc.filePath?.split('.').pop()?.toLowerCase();
          isScrollableDocument = fileType === "epub" || fileType === "pdf" || fileType === "audio";
          isYouTubeItem = fileType === "youtube"
            || !!doc.filePath?.includes("youtube.com")
            || !!doc.filePath?.includes("youtu.be");
        }
      }

      // For EPUB/PDF/audio the real scroll element lives in an iframe/canvas, so
      // target-traversal can't see it.
      //  - EPUB: touches are fully isolated inside the epub.js iframe, so this
      //    parent handler never even fires for them. Vertical paging is handled
      //    inside EPUBViewer (turn page → dispatch "plethora-queue-swipe" past
      //    the last page). Nothing to do here.
      //  - PDF/audio: use the viewer-reported scroll percent (>= 98% bottom,
      //    <= 2% top) since the document's own scroller isn't reachable via
      //    event.target.
      if (isScrollableDocument) {
        const doc = currentItem?.documentId ? documents.find(d => d.id === currentItem.documentId) : undefined;
        const isEpub = (doc?.fileType || doc?.filePath?.split('.').pop()?.toLowerCase()) === "epub";
        // EPUB swipes are handled entirely inside its iframe; ignore them here so
        // we don't double-advance or fight the bridge.
        if (isEpub) return;
        const pct = scrollStateRef.current.scrollPercent ?? 0;
        // Drag up (deltaY < 0) at the bottom → next; drag down at top → previous.
        if (deltaY < 0 && pct >= 98) {
          goToNext();
        } else if (deltaY > 0 && pct <= 2) {
          goToPrevious();
        }
        return;
      }

      // For everything else (RSS, extract, YouTube, flashcard, podcast), find the
      // scrollable element from the DOM and check its edges directly.
      const transcriptScrollElement = target.closest('[data-transcript-scroll="true"]') as HTMLElement | null;
      const extractScrollContainer = target.closest('[data-extract-scroll="true"]') as HTMLElement | null;
      const extractScrollElement = (target.tagName === 'TEXTAREA' && extractScrollContainer)
        ? (target as HTMLElement)
        : extractScrollContainer;
      const scrollableElement = transcriptScrollElement
        || extractScrollElement
        || trackedScrollEl
        || target.closest('[class*="overflow"]') as HTMLElement
        || target.closest('.prose') as HTMLElement
        || document.documentElement;
      trackedScrollEl = scrollableElement;

      let canScrollDown = false;
      let canScrollUp = false;
      if (scrollableElement) {
        canScrollDown = scrollableElement.scrollTop < (scrollableElement.scrollHeight - scrollableElement.clientHeight - 10);
        canScrollUp = scrollableElement.scrollTop > 10;
      }

      // YouTube: only page when the transcript isn't the active scroller (so the
      // video page itself flips), matching the prior wheel behavior.
      if (!(isYouTubeItem && !transcriptScrollElement)) {
        if (deltaY < 0 && canScrollDown) return;
        if (deltaY > 0 && canScrollUp) return;
      }

      if (deltaY < 0) {
        goToNext();
      } else if (deltaY > 0) {
        goToPrevious();
      }
    };

    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: true });
    container.addEventListener("touchend", handleTouchEnd);
    const handleTouchCancel = () => {
      if (longPressTimeout) clearTimeout(longPressTimeout);
      longPressTimeout = null;
      longPressTriggered = false;
      touchStartTarget = null;
      trackedScrollEl = null;
    };

    container.addEventListener("touchcancel", handleTouchCancel);

    return () => {
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      container.removeEventListener("touchcancel", handleTouchCancel);
      if (longPressTimeout) clearTimeout(longPressTimeout);
    };
  }, [currentItem, documents, goToNext, goToPrevious, handleRating, handleRssToggleFavorite, isMobile]);

  // `overrideText` lets an AI result be extracted with the same source wiring
  // as the selection it came from.
  const handleCreateRssExtract = useCallback(async (overrideText?: string): Promise<Extract | null> => {
    if (!renderedItem || renderedItem.type !== "rss" || !renderedItem.rssItem) return null;

    const selectionText = (overrideText ?? activeRssSelection).trim();
    if (!selectionText) return null;

    const rssItem = renderedItem.rssItem;
    const rssContent = rssItem.content || rssItem.description || "";
    const rssLink = rssItem.link || `rss:${rssItem.id}`;
    const existingDoc = documents.find((doc) => doc.filePath === rssLink);
    let documentId = existingDoc?.id;

    try {
      if (!documentId) {
        const created = await createDocument(
          rssItem.title || renderedItem.documentTitle,
          rssLink,
          "html"
        );
        addDocument(created);
        documentId = created.id;
      }

      if (rssContent && documentId) {
        await updateDocumentContent(documentId, rssContent);
        updateDocument(documentId, {
          content: rssContent,
          title: rssItem.title || renderedItem.documentTitle,
          filePath: rssLink,
          fileType: "html",
        });
      }

      let createdExtract: Extract | null = null;
      if (documentId) {
        createdExtract = await createExtract({ document_id: documentId, content: selectionText });
      }

      const sourceContext = documentId
        ? buildQueueExtractSourceContext({
            documentId,
            title: rssItem.title || renderedItem.documentTitle,
            sourceKind: "article",
          })
        : null;

      toast.success(
        t("queueScroll.extractCreated"),
        t("queueScroll.savedFromRSS"),
        createdExtract && sourceContext
          ? {
              action: {
                label: translateRecentFeature("i18nAudit.ui.view-extract.f40d27bd"),
                onClick: () => openExtractInDocumentTab({
                  documentId,
                  documentTitle: rssItem.title || renderedItem.documentTitle,
                  extract: createdExtract,
                  sourceContext,
                }),
              },
            }
          : undefined
      );
      clearRssTextSelection();
      return createdExtract;
    } catch (error) {
      console.error("Failed to create extract from RSS item:", error);
      toast.error(
        t("queueScroll.failedCreateExtract"),
        error instanceof Error ? error.message : t("queueScroll.anErrorOccurred")
      );
      return null;
    }
  }, [renderedItem, activeRssSelection, documents, addDocument, updateDocument, toast, buildQueueExtractSourceContext, openExtractInDocumentTab, clearRssTextSelection]);

  // Mobile PWA: Handle extract creation from mobile RSS selection
  const handleMobileRssExtract = useCallback(async (): Promise<Extract | null> => {
    if (!mobileRssSelection.text) return null;

    // Set the RSS selected text and last selection ref
    setRssSelectedText(mobileRssSelection.text);
    lastRssSelectionRef.current = mobileRssSelection.text;

    // Hide the mobile button
    setMobileRssSelection(prev => ({ ...prev, showButton: false }));

    // Call the regular handler
    return handleCreateRssExtract();
  }, [mobileRssSelection.text, handleCreateRssExtract]);

  // Dictionary Lookup for selected RSS text
  const handleRssDictionaryLookup = useCallback(async () => {
    const word = activeRssSelection.trim().split(/\s+/)[0] || "";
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
  }, [activeRssSelection, toast]);

  // Dismiss the floating RSS selection drawer on click away or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // Don't dismiss when interacting with the floating button, dictionary display, dialogs, or context menus
      if (
        target.closest('[data-extract-button="true"]') ||
        target.closest('[role="dialog"]') ||
        target.closest('.context-menu') ||
        target.closest('[data-dictionary-popup="true"]')
      ) {
        return;
      }
      if (activeRssSelection) {
        clearRssTextSelection();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeRssSelection) {
        clearRssTextSelection();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [activeRssSelection, clearRssTextSelection]);

  const handleExit = () => {
    if (activeTabQueueData.guidedStageKey && activeTabId && guidedSessionController.ownsTab(activeTabId)) {
      void guidedSessionController.end("finished");
      return;
    }
    if (activeTabId) {
      closeTab(activeTabId);
    }
  };

  /**
   * Enter neural review ("Go neural"): build a queue by spreading activation
   * from the current item, then swap the scroll session over to it. The
   * pre-neural session is snapshotted so exit restores it exactly. The priority
   * queue is never mutated — neural mode only reads it.
   */
  const handleGoNeural = useCallback(async () => {
    if (activeTabQueueData.guidedStageKey || getQueueOrderingMode() === "strict_manual") return;
    const seed = neuralSeedFromItem(currentItem);
    if (!seed) return; // RSS/podcast have no element_tree node.
    setIsNeuralLoading(true);
    try {
      // Resolve the user's embedding config so semantic-similarity edges fire
      // when the collection is indexed. A failure here is non-fatal — neural
      // review still works on the tree-topology relationships alone.
      let embeddingConfig: import("../api/ai-learning").EmbeddingConfig | null = null;
      try {
        embeddingConfig = await resolveEmbeddingConfigForRag();
        // ai-billing-safety #14: a paid cloud embedding provider with consent
        // off silently yields no config — surface the opt-in so the user can
        // choose to enable semantic neighbors. Denial keeps tree-topology-only.
        if (!embeddingConfig && isPaidEmbeddingProvider(settings.embedding.provider)) {
          const granted = await requestPaidConsent({
            kind: "embeddings",
            provider: settings.embedding.provider,
            model:
              settings.embedding.openaiModel ??
              settings.embedding.cohereModel ??
              settings.embedding.openrouterModel ??
              settings.embedding.ollamaModel,
            label: settings.embedding.provider,
          });
          if (granted) embeddingConfig = await resolveEmbeddingConfigForRag();
        }
      } catch {
        // No embedding provider configured — semantic neighbors will be a no-op.
      }
      neuralEmbeddingConfigRef.current = embeddingConfig;

      const count = await buildNeuralQueue(seed.kind, seed.refId, embeddingConfig ?? undefined);
      if (count === 0) {
        toast.info(t("neural.reviewMode"), t("queueScroll.noContentToSummarize"));
        return;
      }
      neuralSeedRef.current = seed;
      const entries = await getNeuralQueueResolvedFront(NEURAL_FETCH_BATCH);
      const items = await buildNeuralScrollItems(entries, documentsMap, t("queueScroll.unknownDocument"));
      if (items.length === 0) {
        toast.info(t("neural.reviewMode"), t("queueScroll.noContentToSummarize"));
        return;
      }
      if (getQueueOrderingMode() === "strict_manual") return;
      // Snapshot the reading session for a clean exit.
      setPreNeuralScrollItems(scrollItems);
      setPreNeuralIndex(currentIndex);
      setScrollItems(items);
      setCurrentIndex(0);
      setRenderedIndex(0);
      setIsNeuralMode(true);
      // The neural session is not composition-composed; clear the note so the
      // settings panel does not show a stale optimal-session report.
      setCompositionReport(null);
      setNeuralRemaining(await getNeuralQueueRemaining());
      toast.success(t("neural.reviewMode"));
    } catch (error) {
      toast.error(t("queueScroll.ratingFailed"), error instanceof Error ? error.message : t("queueScroll.pleaseTryAgain"));
    } finally {
      setIsNeuralLoading(false);
    }
  }, [currentItem, documentsMap, scrollItems, currentIndex, toast, t, settings, activeTabQueueData.guidedStageKey]);

  /**
   * Exit neural review: restore the exact reading session (items + position)
   * the user was in before entering neural mode. No backend mutation — the
   * priority queue was never touched (neural mode's contract).
   */
  const handleExitNeural = useCallback(() => {
    if (preNeuralScrollItems !== null) {
      setScrollItems(preNeuralScrollItems);
      setCurrentIndex(preNeuralIndex);
      setRenderedIndex(preNeuralIndex);
    }
    setIsNeuralMode(false);
    setPreNeuralScrollItems(null);
    setPreNeuralIndex(0);
    setNeuralRemaining(null);
    neuralSeedRef.current = null;
    neuralEmbeddingConfigRef.current = null;
  }, [preNeuralScrollItems, preNeuralIndex]);

  // Auto-exit neural review once every queued element has been consumed — the
  // session is complete. Restores the reading session the user came from.
  useEffect(() => {
    if (isNeuralMode && (strictManual || (scrollItems.length === 0 && !isNeuralLoading))) {
      handleExitNeural();
    }
  }, [isNeuralMode, strictManual, scrollItems.length, isNeuralLoading, handleExitNeural]);

  if (isLoadingData) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary mb-4"></div>
          <div className="text-muted-foreground">{t("common.loading")}</div>
        </div>
      </div>
    );
  }

  if (!currentItem) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-background p-4">
        <div className="text-center max-w-md">
          <div className="text-6xl mb-4">📚</div>
          <h2 className="text-2xl font-semibold text-foreground mb-2">{t("queueScroll.nothingToRead")}</h2>
          <p className="text-muted-foreground mb-6">
            {t("queueScroll.nothingToReadDesc")}
          </p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <button
              onClick={() => setShowSettings(true)}
              className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:opacity-90 transition-opacity text-sm font-medium"
            >
              {t("common.settings")}
            </button>
            <button
              onClick={() => {
                updateSettingsCategory("scrollQueue", {
                  composition: { documents: 50, flashcards: 35, extracts: 15 },
                });
              }}
              className="px-4 py-2 bg-muted text-foreground border border-border rounded-lg hover:bg-accent transition-colors text-sm font-medium"
            >
              {translateRecentFeature("i18nAudit.ui.reset-filters.4d4f5e0b")}</button>
            <button
              onClick={handleExit}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity text-sm font-medium"
            >
              {t("queueScroll.backToQueue")}
            </button>
          </div>
        </div>
        <ScrollQueueSettings
          isOpen={showSettings}
          onClose={() => setShowSettings(false)}
          composition={settings.scrollQueue.composition}
          autoProceed={settings.scrollQueue.autoProceed}
          ratingOrbsPosition={settings.scrollQueue.ratingOrbsPosition}
          readingControlsPosition={settings.scrollQueue.readingControlsPosition}
          recentReadingDecision={recentReadingStop?.title}
          onUndoReadingDecision={recentReadingStop ? undoRecentReadingStop : undefined}
          undoReadingDecisionPending={undoingReadingStop !== null}
          onUpdateSetting={(key, value) => updateSettingsCategory("scrollQueue", { [key]: value })}
          onUpdateComposition={(composition) => updateSettingsCategory("scrollQueue", { composition })}
          compositionReport={compositionReport}
        />
      </div>
    );
  }

  const extractPlaybackControls = renderedItem?.type === "extract" && renderedItem.extract && (
    <ReaderTTSControls
      text={stripHtmlToText(renderedItem.extract.content || "")}
      documentId={renderedItem.extract.document_id}
      onComplete={() => {
        void handleRating(3);
      }}
      className={isMobile ? undefined : "absolute z-40 bottom-3 left-1/2 -translate-x-1/2"}
    />
  );

  return (
    <div
      ref={containerRef}
      className="h-full w-full overflow-hidden bg-background relative"
    >
      {/* Content Viewer - Document, Flashcard, or RSS Article */}
      <div
        className="flex h-full min-h-0 w-full overflow-hidden"
      >
        {!isMobile && canFitAssistant && isAssistantVisible && renderedItem && renderedItem.type !== "flashcard" && assistantPosition === "left" && (
          <>
            {/* Model Chooser - Above Assistant */}
            <div className="flex-shrink-0 flex flex-col items-center gap-2 p-2 border-r border-border bg-card z-10">
              {providers.map((provider) => (
                <button
                  key={provider.id}
                  onClick={() => setSelectedProvider(provider.id as any)}
                  className={`p-2 rounded-lg transition-all ${selectedProvider === provider.id
                    ? "bg-muted ring-2 ring-primary"
                    : "hover:bg-muted"
                    }`}
                  title={provider.name}
                >
                  <provider.icon className={`w-5 h-5 ${provider.color}`} />
                </button>
              ))}
            </div>
            <div className="flex-shrink-0 h-full min-h-0 z-10">
              <AssistantPanel
                conversationKey={queueItemConversationKey}
                conversationId={queueItemConversationKey}
                onClearSelection={clearAssistantSelection}
                context={liveVideoContext ? { ...assistantContext, type: "video" as const, documentId: (renderedItem ?? currentItem)?.documentId,
                  content: liveVideoContext.transcript, status: liveVideoContext.transcript?.trim() ? "ready" : liveVideoContext.transcriptStatus === "loading" ? "loading" : "unavailable",
                  transcriptStatus: liveVideoContext.transcriptStatus ?? (liveVideoContext.transcript?.trim() ? "ready-full" : undefined),
                  coverage: liveVideoContext.transcript?.trim() ? ("full" as const) : undefined,
                  selection, position: { currentTime: liveVideoContext.currentTime }, metadata: liveVideoContext,
                  resolveForPrompt: resolveContextForPrompt, retryTranscript: () => window.dispatchEvent(new CustomEvent("plethora:retry-transcript", { detail: { documentId: (renderedItem ?? currentItem)?.documentId } })),
                } : assistantContext}
                className="assistant-panel h-full"
                onInputHoverChange={setAssistantInputActive}
                appendContextMessages={false}
                position={assistantPosition}
                onPositionChange={(newPosition) => {
                  setAssistantPosition(newPosition);
                  localStorage.setItem("assistant-panel-position", newPosition);
                }}
                onWidthChange={(width) => {
                  assistantPanelWidthRef.current = width;
                }}
                selectedProvider={selectedProvider}
                onProviderChange={setSelectedProvider}
              />
            </div>
          </>
        )}
        <div
          data-queue-stage-item-type={renderedItem?.type ?? "empty"}
          className={cn(
            "h-full min-h-0 flex-1 min-w-0 overflow-hidden transition-opacity duration-300 relative",
            isTransitioning ? "opacity-0" : "opacity-100"
          )}
          style={{
            minWidth: `min(100%, ${READER_MIN_WIDTH}px)`,
            ["--queue-chrome-top" as any]: "68px",
            ["--queue-chrome-bottom" as any]: "92px",
          }}
        >
          {renderedItem?.type === "video-extract" && renderedItem.videoExtract ? (
            <div className="relative h-full min-h-0">
              <DocumentViewer
                key={`video-extract-${renderedItem.videoExtract.id}`}
                documentId={renderedItem.videoExtract.documentId}
                focusedVideoExtractId={renderedItem.videoExtract.id}
                openedFrom="queue"
                embedded={true}
                hideRatingOrbs={true}
                onVideoContextChange={setLiveVideoContext}
                clearSelectionRef={readerClearSelectionRef}
                onSelectionChange={setSelection}
                onScrollPositionChange={setScrollState}
                contextPageWindow={2}
                onEnded={() => {
                  if (settings.scrollQueue.autoProceed) goToNext();
                }}
                onPriorityShortcut={openCurrentItemPriority}
                onArchive={() => goToNext()}
              />
              {queueLanguageLearningEnabled && queueActiveLanguageProfile && (
                <button
                  type="button"
                  className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-md border border-border bg-background/95 px-2.5 py-1.5 text-xs font-medium text-foreground shadow-sm hover:bg-muted"
                  onClick={() => {
                    const request = queueVideoExtractTutorRequest({
                      extractId: renderedItem.videoExtract!.id,
                      documentId: renderedItem.videoExtract!.documentId,
                      title: renderedItem.videoExtract!.title,
                      startTime: renderedItem.videoExtract!.startTime,
                      endTime: renderedItem.videoExtract!.endTime,
                      languageTag: queueActiveLanguageProfile.targetLanguage,
                      profileId: queueActiveLanguageProfile.id,
                    });
                    if (request) dispatchLanguageHostAction(request);
                  }}
                >
                  <ChatCircle className="h-3.5 w-3.5" aria-hidden="true" /> {t("languageLearning.tutor.queueAsk")}
                </button>
              )}
            </div>
          ) : renderedItem?.type === "document" && scrollViewMode !== "document" ? (
            scrollViewMode === "extracts" ? (
              <QueueExtractsView documentId={renderedItem.documentId!} />
            ) : (
              <LearningCardsList documentId={renderedItem.documentId!} />
            )
          ) : renderedItem?.type === "document" ? (() => {
            const doc = documents.find(d => d.id === renderedItem.documentId);
            const isAudioEdition = Boolean(renderedItem.hasAudioEdition);
            const shouldAutoPlayEdition =
              !activeTabQueueData.guidedStageKey && isAudioEdition && (!GLOBAL_AUDIO_PLAYBACK_ENABLED || useAudioPlaybackStore.getState().snapshot === null);
            return (
              <DocumentViewer
                key={renderedItem.documentId}
                documentId={renderedItem.documentId!}
                onReadingControlsDock={setReadingDock}
                readingStopUnavailable={readingStopHost.failed}
                readingStopSession={readingStopHost.session ? {
                  ...readingStopHost.session,
                  offerReason: offerReasonMapRef.current.get(renderedItem.documentId!),
                  onCommitted: onReadingStop,
                } : null}
                onReadableSource={(source) => {
                  void commitForegroundReadingSlot(source);
                }}
                onLoadFailure={(id, message) => {
                  failedReadingDocIdsRef.current.add(id);
                  setReadingLoadError({ id, message });
                }}
                initialJump={readingStopHost.session?.initialJump}
                openedFrom="queue"
                listenToEdition={isAudioEdition}
                autoPlay={shouldAutoPlayEdition}
                embedded={true}
                hideRatingOrbs={true}
                onVideoContextChange={setLiveVideoContext}
                clearSelectionRef={readerClearSelectionRef}
                onSelectionChange={setSelection}
                onScrollPositionChange={setScrollState}
                onPdfContextTextChange={(text, window) => {
                  if (window) pdfTextWindowRef.current = window;
                  setPdfContextText(text);
                }}
                onPdfOcrContextTextChange={setPdfOcrContextText}
                contextPageWindow={2}
                extractPostCreateBehavior="stay-in-reader"
                onExtractCreated={(extract, sourceContext) => {
                  const effectiveContext = sourceContext ?? buildQueueExtractSourceContext({
                    documentId: renderedItem.documentId!,
                    title: renderedItem.documentTitle,
                    sourceKind: doc?.fileType === "html" || doc?.metadata?.source === "browser_extension" ? "article" : "book",
                  });
                  toast.success(t("queueScroll.extractCreated"), t("queueScroll.savedInScrollMode"), {
                    action: {
                      label: translateRecentFeature("i18nAudit.ui.view-extract.f40d27bd"),
                      onClick: () => openExtractInDocumentTab({
                        documentId: renderedItem.documentId!,
                        documentTitle: renderedItem.documentTitle,
                        extract,
                        sourceContext: effectiveContext,
                      }),
                    },
                  });
                }}
                onEnded={() => {
                  if (settings.scrollQueue.autoProceed) {
                    goToNext();
                  }
                }}
                onPriorityShortcut={openCurrentItemPriority}
                onArchive={() => {
                  goToNext();
                }}
              />
            );
          })() : renderedItem?.type === "flashcard" && renderedItem.learningItem ? (
            <FlashcardScrollItem
              key={renderedItem.learningItem.id}
              learningItem={renderedItem.learningItem}
              onRate={handleRating}
              onRevealChange={handleFlashcardReveal}
              onEdit={() => {
                const card = renderedItem.learningItem!;
                const canonical = card.id.startsWith("flashcard-")
                  ? { ...card, id: card.id.replace(/^flashcard-/, "") }
                  : card;
                setEditingLearningItem(canonical);
              }}
              onDelete={() => {
                void handleFlashcardDelete(renderedItem.id, renderedItem.learningItem!.id);
              }}
              onCreateFlashcard={(excerpt, extractId, documentId) => setFlashcardStudioSeed({
                key: `scroll-${extractId || renderedItem.learningItem!.id}-${Date.now()}`,
                excerpt,
                draftCardType: "qa",
                resetDraftCards: true,
                autoEditDraft: false,
                extractId,
                documentId,
              })}
              onCreateCloze={(text, range) => {
                if (renderedItem.learningItem?.extract_id) {
                  setActiveExtractForCloze({
                    id: renderedItem.learningItem.extract_id,
                    text,
                    extractContent: renderedItem.learningItem.question,
                    range
                  });
                }
              }}
              onCreateQA={() => {
                if (renderedItem.learningItem?.extract_id) {
                  setActiveExtractForQA(renderedItem.learningItem.extract_id);
                }
              }}
            />
          ) : renderedItem?.type === "rss" ? (
            <div key={renderedItem.id} className="h-full w-full overflow-y-auto">
              <div ref={rssContentRef} data-rss-content="true" className="max-w-3xl mx-auto px-8 py-12 reading-surface">
                {/* RSS Article Header */}
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-6">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3 reading-meta">
                      <span className="px-2 py-1 bg-orange-500/10 text-orange-500 rounded-md text-xs font-medium">
                        {t("queueScroll.rss")}
                      </span>
                      <span>{renderedItem.rssFeed?.title}</span>
                    </div>
                    <h1 className="text-3xl font-bold text-foreground mb-3 reading-title flex items-center gap-2">
                      {renderedItem.rssItem?.title}
                      <RelevanceIndicator
                        score={renderedItem.relevanceScore}
                        reason={
                          renderedItem.semanticReason?.driver_exemplar_title
                            ? renderedItem.semanticReason
                            : undefined
                        }
                        className="mt-1.5"
                      />
                    </h1>
                    <div className="flex items-center flex-wrap gap-4 text-sm text-muted-foreground reading-meta">
                      {renderedItem.rssItem?.pubDate && (
                        <span>{new Date(renderedItem.rssItem.pubDate).toLocaleDateString()}</span>
                      )}
                      {renderedItem.rssItem?.author && <span>• {renderedItem.rssItem.author}</span>}
                      <a
                        href={renderedItem.rssItem?.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 hover:text-foreground transition-colors mobile-density-tap"
                      >
                        <ArrowSquareOut className="w-3 h-3" />
                        {t("queueScroll.openOriginal")}
                      </a>
                      {renderedItem.rssItem?.thumbnail && (
                        <button
                          onClick={() => setIsImageExpanded(!isImageExpanded)}
                          className="flex items-center gap-1 px-2 py-1 bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border/40 rounded-lg text-xs transition-colors mobile-density-tap"
                        >
                          {isImageExpanded ? <EyeSlash className="w-3.5 h-3.5 mr-0.5" /> : <Eye className="w-3.5 h-3.5 mr-0.5" />}
                          {isImageExpanded ? translateRecentFeature("i18nAudit.ui.hide-cover-image.a01ebb5d") : translateRecentFeature("i18nAudit.ui.show-cover-image.1e03ec54")}
                        </button>
                      )}
                      <button
                        onClick={() => setShowFullContent(!showFullContent)}
                        className={cn(
                          "flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs transition-all duration-300 font-bold shadow-md cursor-pointer mobile-density-tap",
                          showFullContent
                            ? "bg-blue-600 border-blue-500 text-white shadow-blue-500/20 hover:bg-blue-700"
                            : "bg-blue-500/10 border-blue-500/40 text-blue-400 hover:bg-blue-500/20 hover:text-blue-300 hover:border-blue-400"
                        )}
                        title={showFullContent ? translateRecentFeature("i18nAudit.ui.show-rss-content.b3a04aa4") : translateRecentFeature("i18nAudit.ui.view-full-content.ef50931e")}
                      >
                        <TextT className="w-3.5 h-3.5 mr-0.5" />
                        {showFullContent ? translateRecentFeature("i18nAudit.ui.show-rss-content.b3a04aa4") : translateRecentFeature("i18nAudit.ui.view-full-content.ef50931e")}
                      </button>
                    </div>
                  </div>

                  {!isImageExpanded && renderedItem.rssItem?.thumbnail && (
                    <div
                      onClick={() => setIsImageExpanded(true)}
                      className="w-20 h-20 md:w-28 md:h-28 rounded-xl overflow-hidden border border-border/60 bg-muted/30 flex-shrink-0 cursor-pointer hover:scale-105 active:scale-95 transition-all duration-300 shadow-sm"
                      title={translateRecentFeature("i18nAudit.ui.click-to-expand-cover-image.a4bf4184")}
                    >
                      <img
                        src={renderedItem.rssItem.thumbnail}
                        alt={translateRecentFeature("i18nAudit.ui.cover-thumbnail.78056f34")}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  )}
                </div>

                {isImageExpanded && renderedItem.rssItem?.thumbnail && (
                  <div className="mb-8 overflow-hidden rounded-2xl border border-border/60 bg-muted/30 relative group">
                    <img
                      src={renderedItem.rssItem.thumbnail}
                      alt=""
                      className="h-auto max-h-[32rem] w-full object-cover"
                      loading="lazy"
                    />
                    <button
                      onClick={() => setIsImageExpanded(false)}
                      className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black/80 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"
                      title={translateRecentFeature("i18nAudit.ui.collapse-image.7d9f8fb3")}
                    >
                      <EyeSlash className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* RSS Article Content */}
                {showFullContent && loadingFullContent.has(renderedItem.rssItem.id) ? (
                  <div className="flex flex-col items-center justify-center py-20 space-y-4">
                    <CircleNotch className="w-8 h-8 animate-spin text-blue-500" />
                    <p className="text-sm text-muted-foreground animate-pulse">{translateRecentFeature("i18nAudit.ui.fetching-full-article-conten.983f0b7e")}</p>
                  </div>
                ) : showFullContent && fullContentErrors.has(renderedItem.rssItem.id) ? (
                  <div className="flex flex-col items-center justify-center py-16 space-y-4 px-6 text-center">
                    <WarningCircle className="w-10 h-10 text-red-500 animate-bounce" />
                    <div>
                      <p className="text-sm font-semibold text-foreground mb-1">
                        {translateRecentFeature("i18nAudit.ui.failed-to-load-full-content.1d697bca")}</p>
                      <p className="text-xs text-muted-foreground max-w-md">{fullContentErrors.get(renderedItem.rssItem.id)}</p>
                    </div>
                    <div className="flex gap-2 justify-center">
                      <button
                        onClick={() => {
                          const itemId = renderedItem.rssItem!.id;
                          setFullContentErrors((prev) => {
                            const next = new Map(prev);
                            next.delete(itemId);
                            return next;
                          });
                          setFullContentMap((prev) => {
                            const next = new Map(prev);
                            next.delete(itemId);
                            return next;
                          });
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors text-xs font-semibold shadow-md shadow-blue-500/10"
                      >
                        <ArrowsClockwise className="w-3.5 h-3.5" />
                        {translateRecentFeature("assistant.actions.retry")}</button>
                      <button
                        onClick={() => {
                          if (renderedItem.rssItem?.link) {
                            window.open(renderedItem.rssItem.link, "_blank", "noopener,noreferrer");
                          }
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 bg-muted hover:bg-muted/80 text-foreground border border-border rounded-lg transition-colors text-xs font-semibold"
                      >
                        <ArrowSquareOut className="w-3.5 h-3.5" />
                        {translateRecentFeature("i18nAudit.ui.open-original.da5bb73a")}</button>
                    </div>
                  </div>
                ) : (renderedItem.rssItem?.content || renderedItem.rssItem?.description || (showFullContent && fullContentMap.get(renderedItem.rssItem.id))) ? (
                  <div
                    ref={setRssSpeechRoot}
                    className="prose prose-lg max-w-none text-foreground reading-prose"
                    dangerouslySetInnerHTML={{ __html: rssHtml }}
                  />
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <p>{t("queueScroll.noArticleContent")}</p>
                    <a
                      href={renderedItem.rssItem?.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-4 text-primary hover:underline"
                    >
                      <ArrowSquareOut className="w-4 h-4" />
                      {t("queueScroll.readOnOriginalSite")}
                    </a>
                  </div>
                )}
              </div>
            </div>
          ) : renderedItem?.type === "podcast" && renderedItem.podcastEpisode ? (
            <div className="flex h-full min-h-0 flex-col">
            <div className="min-h-0 flex-1">
            <AudiobookViewer
              key={renderedItem.podcastEpisode.id}
              document={{
                // Prefer the real Document.id (resolved via importPodcastEpisodeAsDocument)
                // so extracts taken from the transcript persist to a genuine document row.
                id: renderedReadingDocId ?? renderedItem.podcastEpisode.id,
                title: renderedItem.podcastEpisode.title,
                filePath: "",
                fileType: "audio",
                coverImageUrl: renderedItem.podcastEpisode.imageUrl || undefined,
                content: "",
                metadata: {},
                createdAt: renderedItem.podcastEpisode.publishedDate
                  ? new Date(renderedItem.podcastEpisode.publishedDate).toISOString()
                  : new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              } as any}
              remoteAudioUrl={renderedItem.podcastEpisode.audioUrl}
              episodeId={renderedItem.podcastEpisode.id}
              episodeTitle={renderedItem.podcastEpisode.title}
              initialSeekTime={readingStopHost.session?.priorPosition?.type === "time"
                ? readingStopHost.session.priorPosition.seconds : undefined}
              onTimeUpdate={(seconds) => {
                if (renderedReadingDocId) podcastReadingSample.current = { documentId: renderedReadingDocId, seconds };
              }}
              onEpisodeEnded={() => {
                // Mark as played and remove from queue
                if (renderedItem.podcastEpisode) {
                  void markEpisodePlayed(renderedItem.podcastEpisode.id, true);
                }
                setItemsReviewedThisSession(prev => prev + 1);
                advanceAfterRemoval(renderedItem.id);
              }}
              onBack={handleExit}
              hideTitleHeader={true}
            />
            </div>
            {renderedReadingDocId && (readingStopHost.session || readingStopHost.failed) && (
              <div data-reading-controls-dock data-edge="bottom" ref={setReadingDock}
                className={isMobile
                  ? "contents"
                  : "max-h-[45%] shrink-0 overflow-auto overscroll-contain border-t border-border bg-background px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] text-sm"}>
                {readingStopHost.session
                  ? <ReadingStopActions key={renderedReadingDocId} {...readingStopHost.session}
                    compact={isMobile}
                    onCommitted={onReadingStop}
                    onOpenPriority={openCurrentItemPriority}
                    commit={(request, action) => readingStopHost.session!.commit(request, action, () => {
                      if (!currentReadingHost.current.active || currentReadingHost.current.item !== renderedItem.id)
                        return null;
                      return videoReadingCheckpoint(renderedReadingDocId, podcastReadingSample.current, undefined,
                        readingStopHost.session?.priorPosition);
                    })} />
                  : <ReadingStopUnavailable onRetry={readingStopHost.refresh} />}
              </div>
            )}
            </div>
          ) : renderedItem?.type === "extract" && renderedItem.extract ? (
            <ExtractScrollItem
              key={renderedItem.extract.id}
              extract={renderedItem.extract}
              documentTitle={renderedItem.documentTitle}
              onRate={handleRating}
              isRating={isRating}
              mobileRatingFooterRef={setMobileExtractRatingFooter}
              mobilePlaybackControls={isMobile ? extractPlaybackControls : undefined}
              onCreateCloze={(text, range) => setActiveExtractForCloze({ id: renderedItem.extract!.id, text, extractContent: renderedItem.extract!.content, range })}
              onCreateQA={() => setActiveExtractForQA(renderedItem.extract!.id)}
              onCreateFlashcard={(_selectedText) => setFlashcardStudioSeed({
                key: `scroll-${renderedItem.extract!.id}-${Date.now()}`,
                excerpt: renderedItem.extract!.content,
                draftCardType: "qa",
                resetDraftCards: true,
                autoEditDraft: false,
                extractId: renderedItem.extract!.id,
              })}
              onUpdate={(updates) => handleExtractUpdate(renderedItem.extract!.id, updates)}
            />
          ) : (
            // Fallback for no item
            <div className="h-full flex items-center justify-center">
              <div className="text-muted-foreground">{t("common.loading")}</div>
            </div>
          )}

          {renderedItem?.type === "rss" && (
            <ReaderTTSControls
              text={rssSpeechSections[0]?.text ?? ""}
              sections={rssSpeechSections}
              highlightContainer={rssSpeechRoot}
              onComplete={() => {
                void handleRating(1);
              }}
              className={cn(
                "absolute z-40 bottom-3 left-3 right-3",
                !isMobile && "left-1/2 right-auto -translate-x-1/2"
              )}
            />
          )}

          {!isMobile && extractPlaybackControls}
        </div>
        {!isMobile && canFitAssistant && isAssistantVisible && renderedItem && renderedItem.type !== "flashcard" && assistantPosition === "right" && (
          <>
            <div className="flex-shrink-0 h-full min-h-0 z-10">
              <AssistantPanel
                conversationKey={queueItemConversationKey}
                conversationId={queueItemConversationKey}
                onClearSelection={clearAssistantSelection}
                context={liveVideoContext ? { ...assistantContext, type: "video" as const, documentId: (renderedItem ?? currentItem)?.documentId,
                  content: liveVideoContext.transcript, status: liveVideoContext.transcript?.trim() ? "ready" : liveVideoContext.transcriptStatus === "loading" ? "loading" : "unavailable",
                  transcriptStatus: liveVideoContext.transcriptStatus ?? (liveVideoContext.transcript?.trim() ? "ready-full" : undefined),
                  coverage: liveVideoContext.transcript?.trim() ? ("full" as const) : undefined,
                  selection, position: { currentTime: liveVideoContext.currentTime }, metadata: liveVideoContext,
                  resolveForPrompt: resolveContextForPrompt, retryTranscript: () => window.dispatchEvent(new CustomEvent("plethora:retry-transcript", { detail: { documentId: (renderedItem ?? currentItem)?.documentId } })),
                } : assistantContext}
                className="assistant-panel h-full"
                onInputHoverChange={setAssistantInputActive}
                appendContextMessages={false}
                position={assistantPosition}
                onPositionChange={(newPosition) => {
                  setAssistantPosition(newPosition);
                  localStorage.setItem("assistant-panel-position", newPosition);
                }}
                onWidthChange={(width) => {
                  assistantPanelWidthRef.current = width;
                }}
                selectedProvider={selectedProvider}
                onProviderChange={setSelectedProvider}
              />
            </div>
            {/* Model Chooser - Above Assistant */}
            <div className="flex-shrink-0 flex flex-col items-center gap-2 p-2 border-l border-border bg-card z-10">
              {providers.map((provider) => (
                <button
                  key={provider.id}
                  onClick={() => setSelectedProvider(provider.id as any)}
                  className={`p-2 rounded-lg transition-all ${selectedProvider === provider.id
                    ? "bg-muted ring-2 ring-primary"
                    : "hover:bg-muted"
                    }`}
                  title={provider.name}
                >
                  <provider.icon className={`w-5 h-5 ${provider.color}`} />
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Popups */}
      <TriageCompostSweepModal
        isOpen={isCompostSweepOpen}
        candidates={compostCandidates}
        onKeepAndBoost={async (candidate, nextSlider) => {
          await dispatchPriorityCommit({ kind: "extract", id: candidate.id }, nextSlider);
        }}
        onDemoteToVault={async (candidate) => {
          await postponeItem(candidate.id, 90, "extract");
          await dispatchPriorityCommit({ kind: "extract", id: candidate.id }, 90);
        }}
        onSummarizeAndDrop={async (candidate, summaryText) => {
          await updateExtract({ id: candidate.id, note: summaryText });
          await postponeItem(candidate.id, 365, "extract");
        }}
        onArchiveOrDelete={async (candidate) => {
          await deleteExtract(candidate.id);
          advanceAfterRemoval(`extract-${candidate.id}`);
        }}
        onClose={() => {
          setIsCompostSweepOpen(false);
          void loadQueue();
        }}
      />

      {activeExtractForCloze && (
        <ClozeCreatorPopup
          extractId={activeExtractForCloze.id}
          selectedText={activeExtractForCloze.text}
          extractContent={activeExtractForCloze.extractContent}
          selectionRange={activeExtractForCloze.range}
          mode="docked"
          onGrabSelection={() => window.getSelection()?.toString().trim() || null}
          onCreated={(item) => {
            setActiveExtractForCloze(null);
            setDueFlashcards(prev => [item, ...prev]);
          }}
          onCancel={() => setActiveExtractForCloze(null)}
        />
      )}

      {activeExtractForQA && (
        <QACreatorPopup
          extractId={activeExtractForQA}
          mode="docked"
          onGrabSelection={() => window.getSelection()?.toString().trim() || null}
          onCreated={(item) => {
            setActiveExtractForQA(null);
            setDueFlashcards(prev => [item, ...prev]);
          }}
          onCancel={() => setActiveExtractForQA(null)}
        />
      )}

      {/* Create Extract Dialog for document items in scroll mode */}
      {renderedItem?.type === "document" && renderedItem.documentId && (
        <CreateExtractDialog
          documentId={renderedItem.documentId}
          isOpen={isExtractDialogOpen}
          onClose={() => setIsExtractDialogOpen(false)}
          onCreate={(extract) => {
            setIsExtractDialogOpen(false);
            const sourceContext = buildQueueExtractSourceContext({
              documentId: renderedItem.documentId!,
              title: renderedItem.documentTitle,
              sourceKind: "book",
            });
            toast.success(t("queueScroll.extractCreated"), t("queueScroll.savedInScrollMode"), {
              action: {
                label: translateRecentFeature("i18nAudit.ui.view-extract.f40d27bd"),
                onClick: () => openExtractInDocumentTab({
                  documentId: renderedItem.documentId!,
                  documentTitle: renderedItem.documentTitle,
                  extract,
                  sourceContext,
                }),
              },
            });
          }}
        />
      )}

      {/* Flashcard Studio Modal from right-click context menu */}
      <FlashcardStudioModal
        isOpen={!!flashcardStudioSeed}
        onClose={() => setFlashcardStudioSeed(null)}
        seed={flashcardStudioSeed}
      />

      {/* Inline card editor modal */}
      {editingLearningItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("reviewSession.editCardTitle")}
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/50 p-4"
        >
          <button
            type="button"
            aria-label={t("common.close")}
            className="absolute inset-0 cursor-default"
            onClick={() => setEditingLearningItem(null)}
          />
          <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                {t("reviewSession.editCardTitle")}
              </h2>
              <button
                type="button"
                onClick={() => setEditingLearningItem(null)}
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label={t("common.close")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[75dvh] overflow-y-auto">
              <InlineCardEditor
                card={
                  editingLearningItem
                    ? editingLearningItem.id.startsWith("flashcard-")
                      ? { ...editingLearningItem, id: editingLearningItem.id.replace(/^flashcard-/, "") }
                      : editingLearningItem
                    : null
                }
                surface="queue"
                onClose={() => setEditingLearningItem(null)}
                onSave={(updated) => {
                  const canonicalUpdated = updated.id.startsWith("flashcard-")
                    ? { ...updated, id: updated.id.replace(/^flashcard-/, "") }
                    : updated;
                  setEditingLearningItem(canonicalUpdated);
                  setScrollItems((prev) =>
                    prev.map((item) => {
                      if (item.type !== "flashcard") return item;
                      const itemCardId = item.learningItem?.id.replace(/^flashcard-/, "");
                      const matches =
                        itemCardId === canonicalUpdated.id ||
                        item.id === `flashcard-${canonicalUpdated.id}` ||
                        item.id === canonicalUpdated.id;
                      if (!matches) return item;
                      return {
                        ...item,
                        learningItem: canonicalUpdated,
                        documentTitle:
                          canonicalUpdated.question.substring(0, 50) +
                          (canonicalUpdated.question.length > 50 ? "..." : ""),
                      };
                    })
                  );
                }}
                onSaved={() => setEditingLearningItem(null)}
                onEditInStudio={handleEditInStudio}
              />
            </div>
          </div>
        </div>
      )}

      {/* AI Summary panel for the current document / RSS item (Optimal Queue). */}
      {renderedItem && (renderedItem.type === "document" || renderedItem.type === "rss") && (
        <ModernSummaryPanel
          isOpen={showSummary}
          content={summaryText}
          mode={modernSummaryMode}
          length={modernSummaryLength}
          focus={modernSummaryFocus}
          position={assistantPosition}
          width={summaryPanelWidth}
          isLoading={isSummarizing}
          loadingProgress={loadingProgress}
          loadingStage={SUMMARY_LOADING_STAGES[loadingStage].label}
          onClose={closeSummary}
          onModeChange={(mode) => {
            setModernSummaryMode(mode);
            localStorage.setItem("queue-summary-display-mode", mode);
          }}
          onLengthChange={(length) => {
            setModernSummaryLength(length);
            localStorage.setItem("queue-summary-length", length);
            if (summaryText && !isSummarizing) {
              void handleSummarize({ length, focus: modernSummaryFocus });
            }
          }}
          onFocusChange={(focus) => {
            setModernSummaryFocus(focus);
            localStorage.setItem("queue-summary-focus", focus);
            if (summaryText && !isSummarizing) {
              void handleSummarize({ length: modernSummaryLength, focus });
            }
          }}
          onPositionToggle={() => {
            const newPosition = assistantPosition === "left" ? "right" : "left";
            setAssistantPosition(newPosition);
            localStorage.setItem("assistant-panel-position", newPosition);
          }}
          onWidthChange={(width) => {
            setSummaryPanelWidth(width);
            localStorage.setItem("queue-summary-width", String(width));
          }}
          onRegenerate={() => { void handleSummarize(); }}
        />
      )}

      {/* Premium Floating Selection Drawer for RSS Items */}
      {renderedItem?.type === "rss" && activeRssSelection && (
        <div
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-[70] pointer-events-auto animate-in slide-in-from-bottom-4 duration-200"
          data-extract-button="true"
        >
          <div className="flex items-center gap-2 rounded-2xl border border-border/70 bg-background/92 p-2 shadow-2xl backdrop-blur-md">
            <button
              onClick={() => void handleCreateRssExtract()}
              className="group flex items-center gap-3 rounded-xl bg-primary px-4 py-3 text-primary-foreground shadow-lg ring-1 ring-primary/20 transition-all min-h-[52px] text-sm font-semibold hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 active:translate-y-0"
              title={t("viewer.createExtractFromSelection")}
              aria-label={translateRecentFeature("i18nAudit.ui.create-extract-from-selected.5edcdc28", {var0: activeRssSelection.length})}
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
                {activeRssSelection.length}
              </span>
            </button>
            <button
              onClick={handleRssDictionaryLookup}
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

      {/* Dictionary result popup for RSS items */}
      {renderedItem?.type === "rss" && dictionaryResult && (
        <div 
          className="fixed bottom-[7.5rem] md:bottom-24 right-4 md:right-6 z-[72] w-[min(420px,calc(100vw-2rem))] rounded-lg border border-border bg-card p-3 shadow-2xl"
          data-dictionary-popup="true"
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
        </div>
      )}

      {/* Mobile: bottom sheet of actions for the current article selection. */}
      {/* V2: anchored selection bar for settled RSS selections (task 6.2). */}
      <SelectionActionBar
        placement={
          selectionV2 && selectionController.phase === "ready"
            ? selectionController.placement
            : null
        }
        onAction={handleSelectionBarAction}
        onOverflow={() => setSelectionBarOverflowOpen(true)}
        onDismiss={() => selectionController.dismiss({ suppressCurrentText: true })}
        onMeasure={selectionController.registerBarSize}
      />

      {/* Mobile AskSheet (mobile-ask-sheet-library-qa follow-up): bottom-sheet
          composer + docked answer cards. Mobile-gated inside AskSheet; the
          flag gates the entry point above. */}
      <AskSheet
        open={askSheetOpen}
        onClose={() => {
          setAskSheetOpen(false);
          setAskSheetRequest(null);
        }}
        request={askSheetRequest}
      />

      <SelectionActionsSheet
        open={
          selectionV2
            ? selectionBarOverflowOpen ||
              selectionController.phase === "actionRunning" ||
              selectionController.phase === "resultVisible"
            : Boolean(isMobile && renderedItem?.type === "rss" && mobileRssSelection.showButton)
        }
        text={pendingAiAction?.text || (selectionV2 ? selectionController.readySelection?.text : "") || mobileRssSelection.text}
        passage={pendingAiAction?.passage || (selectionV2 ? selectionController.readySelection?.passage : "") || mobileRssSelection.passage}
        initialAction={pendingAiAction?.action}
        operationId={selectionV2 ? selectionController.capturedAction?.operationId : undefined}
        onSettled={
          selectionV2
            ? (operationId, outcome) => selectionController.notifyActionSettled(operationId, outcome)
            : undefined
        }
        onClose={() => {
          if (selectionV2) {
            setPendingAiAction(null);
            setSelectionBarOverflowOpen(false);
            selectionController.dismiss({ suppressCurrentText: true });
            return;
          }
          setMobileRssSelection(prev => ({ ...prev, showButton: false }));
          clearRssTextSelection();
        }}
        onCreateExtract={() =>
          selectionV2
            ? (() => {
                const snapshot = selectionController.captureForAction();
                if (!snapshot) return Promise.resolve(null);
                setRssSelectedText(snapshot.text);
                return handleCreateRssExtract(snapshot.text);
              })()
            : handleMobileRssExtract()
        }
        onCreateExtractFromResult={(resultText) => handleCreateRssExtract(resultText)}
      />

      {/* Scroll Queue Settings Panel */}
      <ScrollQueueSettings
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        composition={settings.scrollQueue.composition}
        autoProceed={settings.scrollQueue.autoProceed}
        wheelNavigationEnabled={settings.scrollQueue.wheelNavigationEnabled ?? true}
        ratingOrbsPosition={settings.scrollQueue.ratingOrbsPosition}
        readingControlsPosition={settings.scrollQueue.readingControlsPosition}
        recentReadingDecision={recentReadingStop?.title}
        onUndoReadingDecision={recentReadingStop ? undoRecentReadingStop : undefined}
        undoReadingDecisionPending={undoingReadingStop !== null}
        onUpdateSetting={(key, value) => updateSettingsCategory('scrollQueue', { [key]: value })}
        onUpdateComposition={(composition) => updateSettingsCategory('scrollQueue', { composition })}
        compositionReport={compositionReport}
      />

      {/* End-of-Item Micro-Triage Bar above [data-rating-dock] */}
      {showControls && renderedItem && renderedItem.type !== "flashcard" && !isMobile && (
        <div className="fixed bottom-[88px] left-1/2 -translate-x-1/2 z-20 pointer-events-auto"
          style={readingDockLift > 0 ? { bottom: readingDockLift + 120 } : undefined}>
          <EndOfItemTriageBar
            enableSpaceKey={renderedItem.type === "extract"}
            onNext={goToNext}
            onExtract={() => {
              if (renderedItem.type === "extract" && renderedItem.extract) {
                const selectedText = window.getSelection()?.toString().trim() || renderedItem.extract.content;
                setActiveExtractForCloze({
                  id: renderedItem.extract.id,
                  text: selectedText,
                  extractContent: renderedItem.extract.content,
                  range: [0, 0],
                });
              } else if (renderedItem.type === "document" && renderedItem.documentId) {
                setIsExtractDialogOpen(true);
              }
            }}
            onCreateQA={() => {
              if (renderedItem.type === "extract" && renderedItem.extract) {
                setActiveExtractForQA(renderedItem.extract.id);
              } else if (renderedItem.type === "document" && renderedItem.documentId) {
                setFlashcardStudioSeed({
                  key: `scroll-doc-${renderedItem.documentId}-${Date.now()}`,
                  excerpt: window.getSelection()?.toString().trim() || renderedItem.documentTitle || "",
                  draftCardType: "qa",
                  resetDraftCards: true,
                  autoEditDraft: false,
                  documentId: renderedItem.documentId,
                });
              }
            }}
            onArchive={() => void handleDismiss()}
            onOpenPriority={typeof currentPrioritySlider === "number" ? openCurrentItemPriority : undefined}
          />
        </div>
      )}

      {/* Overlay Controls */}
      {readingActivationError && pendingActivationRef.current && (
        <div role="alert" className="absolute inset-x-2 top-14 z-30 mx-auto flex max-w-md items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-card p-2 text-sm shadow-md">
          <span>{t(readingActivationError)}</span>
          <button
            type="button"
            className="min-h-11 rounded bg-primary px-3 font-medium text-primary-foreground"
            onClick={() => {
              const p = pendingActivationRef.current;
              if (p) void commitForegroundReadingSlot({ id: p.document, revision: p.contentRevision });
            }}
          >
            {t("common.retry")}
          </button>
        </div>
      )}
      {readingLoadError && (
        <div role="alert" className="absolute inset-x-2 top-14 z-30 mx-auto flex max-w-md items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-card p-2 text-sm shadow-md">
          <span>{t("queueScroll.readingLoadFailed", { error: readingLoadError.message })}</span>
          <button
            type="button"
            className="min-h-11 rounded bg-primary px-3 font-medium text-primary-foreground"
            onClick={() => {
              failedReadingDocIdsRef.current.delete(readingLoadError.id);
              setReadingLoadError(null);
            }}
          >
            {t("common.retry")}
          </button>
        </div>
      )}
      {isActiveTab && recentReadingStop && recentReadingStop.request === readingNoticeRequest && (
        <div
          className="absolute inset-x-2 top-[max(3.5rem,env(safe-area-inset-top))] z-30 mx-auto flex max-w-md flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-2 text-sm shadow-md"
          onMouseEnter={() => setReadingNoticeHovered(true)}
          onMouseLeave={() => setReadingNoticeHovered(false)}
          onFocus={() => setReadingNoticeFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setReadingNoticeFocused(false);
          }}
        >
          <span role="status" className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {t("queueScroll.readingDecisionSaved")} {recentReadingStop.title}
          </span>
          <button type="button" className="min-h-11 px-3 font-medium disabled:opacity-50"
            disabled={undoingReadingStop !== null}
            onClick={undoRecentReadingStop}>
            {t("queue.undo")}
          </button>
          <button type="button" className="min-h-11 px-2" onClick={() => setReadingNoticeRequest(null)}>
            {t("common.dismiss")}
          </button>
        </div>
      )}

      <ScrollOverlayControls
        readingDockLift={readingDockLift}
        showControls={showControls}
        showRatingControls={allowsNumericReadingRating && (!isMobile || (showRatingControls && currentItem?.type !== "extract"))}
        isMobile={isMobile}
        mobileRatingFooter={isMobile ? mobileExtractRatingFooter : null}
        ratingOrbsPosition={settings.scrollQueue.ratingOrbsPosition}
        onUpdateRatingOrbsPosition={(pos) => updateSettingsCategory('scrollQueue', { ratingOrbsPosition: pos })}
        isEpub={(() => {
          if (currentItem?.type !== "document") return false;
          const doc = documents.find(d => d.id === currentItem.documentId);
          const fileType = (doc?.fileType || doc?.filePath?.split('.').pop())?.toLowerCase();
          return fileType === "epub";
        })()}
        currentIndex={currentIndex}
        totalItems={scrollItems.length}
        sessionOffset={itemsReviewedThisSession}
        itemType={currentItem?.type ?? "document"}
        itemTitle={currentItem?.documentTitle ?? ""}
        itemDocumentId={currentItem?.documentId}
        itemId={currentItem?.id}
        isNewDocument={isNewDocument}
        isRating={
          isRating ||
          (currentItem?.type === "video-extract" && currentItem.videoExtract
            ? videoReview.isRating(currentItem.videoExtract.id)
            : false)
        }
        scrollViewMode={scrollViewMode}
        helpText={readingStopHost.session ? t("queueScroll.helpTextReadingControls") : currentItem?.type === "document" ? (() => {
          const doc = documents.find(d => d.id === currentItem?.documentId);
          const fileType = doc?.fileType || doc?.filePath?.split('.').pop()?.toLowerCase();
          return fileType === "epub" || fileType === "pdf" || fileType === "audio"
            ? t("queueScroll.helpTextDocFile")
            : t("queueScroll.helpTextDocScroll");
        })() : currentItem?.type === "podcast" ? t("queueScroll.helpTextDocFile") : currentItem ? t("queueScroll.helpTextNonDoc") : undefined}
        onExit={handleExit}
        onShowSettings={() => setShowSettings(true)}
        onShowRssSettings={() => setShowRssSettings(true)}
        onSetScrollViewMode={setScrollViewMode}
        onOpenExtractDialog={() => setIsExtractDialogOpen(true)}
        onOpenEpubToc={() => window.dispatchEvent(new CustomEvent("plethora-epub-open-toc"))}
        onOpenEpubSettings={() => window.dispatchEvent(new CustomEvent("plethora-epub-open-settings"))}
        onEpubPreviousPage={() => window.dispatchEvent(new CustomEvent("plethora-epub-previous-page"))}
        onEpubNextPage={() => window.dispatchEvent(new CustomEvent("plethora-epub-next-page"))}
        onRate={handleRating}
        onDismiss={handleDismiss}
        prioritySlider={currentPrioritySlider}
        onPriorityChange={currentPrioritySlider !== undefined ? handlePriorityChange : undefined}
        provenanceInfo={currentProvenanceInfo}
        onSnooze={currentProvenanceInfo ? handleProvenanceSnooze : undefined}
        onOrderingModeChange={() => {
          useQueueStore.getState().invalidateQueueGeneration();
          void loadQueue();
        }}
        timeboxRingSlot={
          <div className="flex items-center gap-1.5">
            {activeTimeboxPreset && (
              <TimeboxCompletionRing
                completedCount={currentIndex}
                totalCount={scrollItems.length}
              />
            )}
            <TimeboxSessionLauncher
              activePreset={activeTimeboxPreset}
              onSelectPreset={handleSelectTimeboxPreset}
              onClearPreset={handleClearTimeboxPreset}
            />
            {compostCandidates.length > 0 && (
              <button
                type="button"
                onClick={() => setIsCompostSweepOpen(true)}
                className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/30 transition-colors"
              >
                Compost ({compostCandidates.length})
              </button>
            )}
          </div>
        }
        onGoToNext={goToNext}
        onGoToPrevious={goToPrevious}
        isAssistantVisible={isAssistantVisible}
        onToggleAssistant={toggleAssistantVisibility}
        isSummaryActive={showSummary}
        onToggleSummary={() => {
          if (showSummary) {
            closeSummary();
          } else {
            void handleSummarize();
          }
        }}
        isNeuralMode={isNeuralMode}
        neuralRemaining={neuralRemaining}
        isNeuralLoading={isNeuralLoading}
        canGoNeural={!activeTabQueueData.guidedStageKey && !strictManual && !!currentItem && (currentItem.type === "document" || currentItem.type === "flashcard" || currentItem.type === "extract")}
        onGoNeural={handleGoNeural}
        onExitNeural={handleExitNeural}
        detailsButton={detailsTarget ? (
          <ItemDetailsPopover
            target={detailsTarget}
            onDismissStateChange={(dismissed) => {
              if (!dismissed) return;
              if (
                detailsTarget.type === "document" &&
                currentItem?.type === "document" &&
                currentItem.documentId === detailsTarget.id
              ) {
                advanceAfterRemoval(currentItem.id);
              }
              void loadQueue();
            }}
            onPostpone={detailsQueueItem ? handleDetailsPostpone : undefined}
            onDelete={handleDetailsDelete}
            onNavigateToTaggedItem={handleNavigateToTaggedItem}
            renderTrigger={({ onClick, isOpen }) => (
              <button
                onClick={onClick}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 rounded-lg bg-black/40 backdrop-blur-sm text-white text-sm transition-colors hover:bg-black/60",
                  isMobile && "min-h-11 min-w-11 justify-center",
                  isOpen && "bg-black/60"
                )}
                title={t("queueScroll.itemDetails")}
                aria-label={t("queueScroll.itemDetails")}
                aria-expanded={isOpen}
              >
                <Info className="w-4 h-4" />
                {!isMobile && t("queueScroll.details")}
              </button>
            )}
          />
        ) : undefined}
        labels={{
          exit: t("queueScroll.exitScrollMode"),
          settings: t("common.settings"),
          rss: t("queueScroll.rss"),
          viewDocument: t("viewer.viewDocument"),
          viewExtracts: t("viewer.viewExtracts"),
          viewLearningCards: t("viewer.viewLearningCards"),
          createExtract: t("viewer.createExtract"),
          again: t("queueScroll.again"),
          againTitle: t("queueScroll.againTitle"),
          hard: t("queueScroll.hard"),
          hardTitle: t("queueScroll.hardTitle"),
          good: t("queueScroll.good"),
          goodTitle: t("queueScroll.goodTitle"),
          easy: t("queueScroll.easy"),
          easyTitle: t("queueScroll.easyTitle"),
          dismissLabel: currentItem?.type === "video-extract" ? t("queue.removeFromQueue") : t("queueScroll.dismissLabel"),
          dismissTitle: currentItem?.type === "video-extract"
            ? t("videoExtract.removedFromQueueDesc")
            : t("queueScroll.dismissTitle"),
          markAsRead: t("queueScroll.markAsRead"),
          markAsReadGood: t("queueScroll.markAsReadGood"),
          previousDocument: t("queueScroll.previousDocument"),
          nextDocument: t("queueScroll.nextDocument"),
          docShort: t("queueScroll.docShort"),
          cardShort: t("queueScroll.cardShort"),
          rssShort: t("queueScroll.rssShort"),
          extractShort: t("queueScroll.extractShort"),
          showAssistant: t("queueScroll.showAssistant"),
          hideAssistant: t("queueScroll.hideAssistant"),
          summarize: t("queueScroll.summarize"),
          closeSummary: t("queueScroll.closeSummary"),
          priority: t("priority.readingPriority"),
          priorityLowest: t("priority.lowest"),
          priorityLow: t("priority.low"),
          priorityNormal: t("priority.normal"),
          priorityHigh: t("priority.high"),
          priorityHighest: t("priority.highest"),
          priorityFineTune: t("priority.fineTune"),
          prioritySaving: t("priority.saving"),
          prioritySaveFailed: t("priority.saveFailed"),
          close: t("common.close"),
          goNeural: t("neural.goNeural"),
          goNeuralTooltip: t("neural.goNeuralTooltip"),
          exitNeural: t("neural.exitNeural"),
          reviewMode: t("neural.reviewMode"),
          refilled: t("neural.refilled"),
        }}
      />

      {/* RSS Queue Settings Modal */}
      <RSSQueueSettingsModal
        isOpen={showRssSettings}
        onClose={() => setShowRssSettings(false)}
      />
    </div>
  );
}
