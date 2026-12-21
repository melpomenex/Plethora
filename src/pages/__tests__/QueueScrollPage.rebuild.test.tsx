/**
 * Component-level regression net for session rebuild stability
 * (fix-optimal-session-rebuild-skip, design D5 layer 3).
 *
 * Renders the real QueueScrollPage with its boundaries mocked — stores,
 * src/api/*, and the heavy viewer surfaces — and drives the exact regression
 * sequence end-to-end: optimal session [epub, flashcard, epub] → stop reading the
 * epub → the rating lock releases → a documents store reload (new array
 * identity, the sync engine's debounced `loadDocuments`) lands → the
 * flashcard must still be the current, rendered, unrated item. Whatever
 * trigger causes the rebuild in the future, this test fails if the rebuild
 * displaces the item in view.
 *
 * Mocking rule: never mock page internals — only stores, API modules, and
 * the leaf viewer components (pattern: ReviewQueueView.test.tsx).
 */
import { registerOverlayDismissal } from "../../lib/overlayStack";
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { ModalProvider, useModalStore } from "../../components/common/Modal";
import { getShortcutCombo, useShortcutStore } from "../../components/common/KeyboardShortcuts";

const mocks = vi.hoisted(() => {
  const queueState: Record<string, any> = {
    filteredItems: [],
    items: [],
    loadQueue: vi.fn(async () => {}),
    customSubset: null,
    hasCompletedFirstLoad: true,
    reloadForCurrentMode: vi.fn(async () => {}),
    invalidateQueueGeneration: vi.fn(),
    postponeItemSmart: vi.fn(async () => {}),
  };
  const tabsState: Record<string, any> = {
    rootPane: { type: "tabs", id: "pane-1", activeTabId: "tab-1" },
    navigationPaneId: "pane-1",
    tabs: [],
    closeTab: vi.fn(),
    updateTab: vi.fn(),
    addTab: vi.fn(),
    findPaneContainingTab: vi.fn(() => ({ id: "pane-1", activeTabId: "tab-1" })),
  };
  const settingsState: Record<string, any> = {
    settings: null, // filled in the module factory from real defaultSettings
    updateSettingsCategory: vi.fn(),
  };
  return { queueState, tabsState, settingsState };
});

// ── Stores ───────────────────────────────────────────────────────────────────

vi.mock("../../stores/queueStore", () => ({
  // DAQE's derived ranking cache. Absent means "no ranking yet", which
  // is the faithful empty value for a Map the components only read.
  rankBreakdowns: new Map<string, unknown>(),
  rankBreakdownKnobs: null,
  useQueueStore: Object.assign(
    (selector?: (s: any) => unknown) => (selector ? selector(mocks.queueState) : mocks.queueState),
    { getState: () => mocks.queueState },
  ),
}));

// The documents store must notify subscribers (the reload IS the trigger
// under test), so it is a real zustand store rather than a bare mock object.
vi.mock("../../stores/documentStore", async () => {
  const { create } = await import("zustand");
  const useDocumentStore = create(() => ({
    documents: [] as any[],
    loadDocuments: vi.fn(async () => {}),
    addDocument: vi.fn(),
    updateDocument: vi.fn(),
  }));
  return { useDocumentStore };
});

vi.mock("../../stores/settingsStore", async () => {
  const actual = await vi.importActual<any>("../../stores/settingsStore");
  const settings = JSON.parse(JSON.stringify(actual.defaultSettings));
  // Composition 60/15/25 (the default): 2 new docs + 1 due card compose to a
  // 3-item session [epub, card, epub]. Feed sources off so the optimal build
  // has no awaits and completes synchronously.
  settings.scrollQueue.composition = { documents: 60, extracts: 15, flashcards: 25 };
  settings.rssQueue.includeInQueue = false;
  settings.podcastQueue.includeInQueue = false;
  mocks.settingsState.settings = settings;
  return {
    ...actual,
    useSettingsStore: Object.assign(
      (selector?: (s: any) => unknown) =>
        selector ? selector(mocks.settingsState) : mocks.settingsState,
      { getState: () => mocks.settingsState },
    ),
  };
});

vi.mock("../../stores/tabsStore", () => ({
  useTabsStore: Object.assign(
    (selector?: (s: any) => unknown) => (selector ? selector(mocks.tabsState) : mocks.tabsState),
    { getState: () => mocks.tabsState },
  ),
}));

// Stable singletons: a bare selector like `(s) => s.providers` compares by
// Object.is, so returning a fresh array per call would re-render subscribers
// (e.g. useAiAvailability inside SelectionActionsSheet) in an infinite loop.
const classifierState = { classifiers: [] as any[] };
vi.mock("../../stores/classifiersStore", () => ({
  useClassifiersStore: Object.assign(
    (selector?: (s: any) => unknown) => (selector ? selector(classifierState) : classifierState),
    { getState: () => classifierState },
  ),
}));

const llmProvidersState = {
  providers: [] as any[],
  getEnabledProviders: () => [] as any[],
};
vi.mock("../../stores/llmProvidersStore", () => ({
  useLLMProvidersStore: Object.assign(
    (selector?: (s: any) => unknown) => (selector ? selector(llmProvidersState) : llmProvidersState),
    { getState: () => llmProvidersState },
  ),
}));

vi.mock("../../components/assistant/ragConfig", () => ({
  resolveEmbeddingConfigForRag: vi.fn(async () => null),
}));

// ── API boundary ─────────────────────────────────────────────────────────────

const api = vi.hoisted(() => ({
  getSmartStartPosition: vi.fn(),
  rateDocumentEngaging: vi.fn(),
  getDueItems: vi.fn(),
  getLearningItem: vi.fn(),
  updateLearningItemPriority: vi.fn(),
  getDueExtracts: vi.fn(),
  submitReview: vi.fn(),
  submitExtractReview: vi.fn(),
  getExtract: vi.fn(),
  getEpisodeQueue: vi.fn(),
  markEpisodePlayed: vi.fn(),
  importPodcastEpisodeAsDocument: vi.fn(),
  getUnreadItemsAuto: vi.fn(),
  getSubscribedFeedsAuto: vi.fn(),
  getSubscribedFeeds: vi.fn(),
  markItemReadAuto: vi.fn(),
  toggleItemFavoriteAuto: vi.fn(),
  getArticleFullContent: vi.fn(),
  fetchArticleFullContent: vi.fn(),
  createDocument: vi.fn(),
  updateDocumentContent: vi.fn(),
  updateDocumentPriority: vi.fn(),
  dismissDocument: vi.fn(),
  getDocument: vi.fn(),
  extractDocumentText: vi.fn(),
  bulkSuspendItems: vi.fn(),
  bulkUpdateTypedItemPriorities: vi.fn(),
  getQueueExternalPriorities: vi.fn(),
  chatWithLLM: vi.fn(),
  getAIConfig: vi.fn(),
  fetchYouTubeTranscript: vi.fn(),
  createExtract: vi.fn(),
  deleteExtract: vi.fn(),
  setExtractPriority: vi.fn(),
  buildNeuralQueue: vi.fn(),
  getNeuralQueueResolvedFront: vi.fn(),
  consumeNeuralQueueElement: vi.fn(),
  refillNeuralQueueIfDepleted: vi.fn(),
  getNeuralQueueRemaining: vi.fn(),
  rateVideoExtract: vi.fn(),
  deleteVideoExtract: vi.fn(),
  getVideoExtract: vi.fn(),
  setVideoExtractQueueMembership: vi.fn(),
}));

vi.mock("../../api/algorithm", () => ({
  getSmartStartPosition: api.getSmartStartPosition,
  rateDocumentEngaging: api.rateDocumentEngaging,
}));
vi.mock("../../api/learning-items", () => ({
  getDueItems: api.getDueItems,
  getLearningItem: api.getLearningItem,
  updateLearningItemPriority: api.updateLearningItemPriority,
}));
vi.mock("../../api/extract-review", () => ({
  getDueExtracts: api.getDueExtracts,
  submitExtractReview: api.submitExtractReview,
}));
vi.mock("../../api/extracts", () => ({
  getExtract: api.getExtract,
  createExtract: api.createExtract,
  deleteExtract: api.deleteExtract,
  setExtractPriority: api.setExtractPriority,
}));
vi.mock("../../api/review", () => ({ submitReview: api.submitReview }));
vi.mock("../../api/rss", () => ({
  getUnreadItemsAuto: api.getUnreadItemsAuto,
  getSubscribedFeedsAuto: api.getSubscribedFeedsAuto,
  markItemReadAuto: api.markItemReadAuto,
  toggleItemFavoriteAuto: api.toggleItemFavoriteAuto,
  getArticleFullContent: api.getArticleFullContent,
  fetchArticleFullContent: api.fetchArticleFullContent,
  // RSSQueueSettingsModal reads the feed list at mount even while closed.
  getSubscribedFeeds: api.getSubscribedFeeds,
}));
vi.mock("../../api/podcast", () => ({
  getEpisodeQueue: api.getEpisodeQueue,
  markEpisodePlayed: api.markEpisodePlayed,
  importPodcastEpisodeAsDocument: api.importPodcastEpisodeAsDocument,
}));
vi.mock("../../api/documents", () => ({
  createDocument: api.createDocument,
  updateDocumentContent: api.updateDocumentContent,
  updateDocumentPriority: api.updateDocumentPriority,
  dismissDocument: api.dismissDocument,
  getDocument: api.getDocument,
  extractDocumentText: api.extractDocumentText,
}));
vi.mock("../../api/queue", () => ({
  bulkSuspendItems: api.bulkSuspendItems,
  bulkUpdateTypedItemPriorities: api.bulkUpdateTypedItemPriorities,
  getQueueExternalPriorities: api.getQueueExternalPriorities,
}));
vi.mock("../../api/llm", () => ({ chatWithLLM: api.chatWithLLM }));
vi.mock("../../api/ai", () => ({ getAIConfig: api.getAIConfig }));
vi.mock("../../api/youtube", () => ({ fetchYouTubeTranscript: api.fetchYouTubeTranscript }));
vi.mock("../../api/video-extracts", () => ({
  rateVideoExtract: api.rateVideoExtract,
  deleteVideoExtract: api.deleteVideoExtract,
  getVideoExtract: api.getVideoExtract,
  setVideoExtractQueueMembership: api.setVideoExtractQueueMembership,
}));
vi.mock("../../api/neural-queue", () => ({
  buildNeuralQueue: api.buildNeuralQueue,
  getNeuralQueueResolvedFront: api.getNeuralQueueResolvedFront,
  consumeNeuralQueueElement: api.consumeNeuralQueueElement,
  refillNeuralQueueIfDepleted: api.refillNeuralQueueIfDepleted,
  getNeuralQueueRemaining: api.getNeuralQueueRemaining,
}));
vi.mock("../../api/undoable", () => ({
  useUndoableOperations: () => ({
    deleteDocument: vi.fn(),
    deleteExtract: vi.fn(),
    deleteLearningItem: vi.fn(),
  }),
}));

// ── Leaf component boundary ──────────────────────────────────────────────────

const reading = vi.hoisted(() => ({ context: vi.fn(), submit: vi.fn() }));
vi.mock("../../lib/readingContinuation/commands", () => ({
  getReadingStopContext: reading.context,
  submitReadingStopCommand: reading.submit,
  previewReadingOffers: vi.fn(async () => null),
  commitReadingForegroundActivation: vi.fn(async () => ({})),
  listRecentReadingReceipts: vi.fn(async () => []),
  clearReadingRun: vi.fn(async () => {}),
}));
vi.mock("../../components/viewer/DocumentViewer", async () => {
  const { ReadingStopActions } = await import("../../components/viewer/ReadingStopActions");
  type Props = import("react").ComponentProps<typeof import("../../components/viewer/DocumentViewer").DocumentViewer>;
  return {
    DocumentViewer: ({ documentId, readingStopSession }: Props) => (
      <div data-testid="document-viewer" data-document-id={documentId}>
        Viewer for {documentId}
        {readingStopSession && <ReadingStopActions {...readingStopSession}
          commit={(id, action) => readingStopSession.commit(id, action, () => ({ type: "page", page: 3 }))}
        />}
      </div>
    ),
  };
});
vi.mock("../../components/tabs/TabRegistry", () => ({
  DocumentViewer: () => <div data-testid="tab-registry-viewer" />,
}));
vi.mock("../../components/viewer/AudiobookViewer", () => ({
  AudiobookViewer: () => null,
}));
vi.mock("../../components/assistant/AssistantPanel", () => ({
  AssistantPanel: () => null,
  ASSISTANT_MIN_WIDTH: 300,
  ASSISTANT_MAX_WIDTH: 800,
  READER_MIN_WIDTH: 320,
}));
vi.mock("../../components/media/summary", () => ({
  ModernSummaryPanel: () => null,
}));
vi.mock("../../components/common/ReaderTTSControls", () => ({
  ReaderTTSControls: () => null,
}));
vi.mock("../../components/common/Tabs/TabContent", () => ({
  useTabId: () => "tab-1",
  usePaneId: () => "pane-1",
  useIsActiveTab: () => true,
}));
vi.mock("../../utils/rssSummary", () => ({
  useSummaryCache: () => ({
    getCachedSummary: vi.fn(async () => null),
    cacheSummary: vi.fn(async () => {}),
  }),
}));
// The queue's download-horizon prefetch dynamically imports the sync engine,
// whose scheduler re-arms zero-delay timers against an IndexedDB jsdom does
// not have — saturating the event loop after the first advance. The prefetch
// is fire-and-forget and irrelevant to session stability.
vi.mock("../../lib/autoFileSyncDownload", () => ({
  prefetchQueuedDocuments: vi.fn(async () => {}),
}));

import { QueueScrollPage } from "../QueueScrollPage";
import { initial } from "../../lib/readingContinuation/model";
import { useDocumentStore } from "../../stores/documentStore";
import { IFRAME_POINTER_ACTIVITY_EVENT } from "../../utils/iframePointerActivity";

// ── Fixtures ─────────────────────────────────────────────────────────────────
//
// Engagement totals are fully deterministic (priority + 2 recency + stable
// random + FNV jitter, all hashed from stable ids): with priorities
// 11 / 10 the combined-criterion interleave produces exactly
// [doc-1, card-1, doc-2] — doc-1 wins position 1 (11.33 vs the card's 9.02
// and doc-2's 10.44), the proportion bias (+~11.4 for items at position 2)
// puts the card second (20.4 vs 10.44), doc-2 last. After doc-1 is rated the
// pools are {doc-2, card} and the rebuilt head-to-head (no bias at position
// 1) flips to [doc-2, card-1] — index 0 would then address doc-2, which is
// exactly the unreviewed-card skip this change fixes.

const makeDocument = (id: string, title: string) =>
  ({
    id,
    title,
    fileType: "epub",
    category: "books",
    isArchived: false,
    isDismissed: false,
    dateLastReviewed: null,
    date_added: "2026-01-01T00:00:00Z",
    date_modified: "2026-01-01T00:00:00Z",
    reps: 0,
    readingCount: 0,
    priorityScore: 50,
  }) as any;

const makeDocRow = (id: string, title: string, priority: number) =>
  ({
    id: `q-${id}`,
    documentId: id,
    documentTitle: title,
    itemType: "document",
    priority,
    estimatedTime: 10,
    tags: ["books"],
    progress: 0,
  }) as any;

const makeCard = (id: string, question: string) =>
  ({
    id,
    document_id: "doc-1",
    item_type: "Basic",
    question,
    answer: "42",
    difficulty: 5,
    interval: 0,
    ease_factor: 2.5,
    due_date: "2026-01-01T00:00:00Z",
    date_created: "2026-01-01T00:00:00Z",
    date_modified: "2026-01-01T00:00:00Z",
    review_count: 0,
    lapses: 0,
    state: "New",
    is_suspended: false,
    tags: ["books"],
  }) as any;

const CARD_QUESTION = "What is the capital of France?";

const doc1 = makeDocument("doc-1", "First Epub");
const doc2 = makeDocument("doc-2", "Second Epub");
const doc3 = makeDocument("doc-3", "Third Epub");
const card1 = makeCard("card-1", CARD_QUESTION);

// queryBy*/queryAllBy*: the assertions check both presence and absence across
// the rating/reload sequence (getBy* would throw on the absence checks), and
// the card's question legitimately appears twice — in the card and truncated
// in the overlay's title bar.
const flashcardInView = () => screen.queryAllByText(CARD_QUESTION).length > 0;
const documentInView = () => screen.queryByTestId("document-viewer");

/** The rating → advance chain runs on real 300/500ms timers; under a loaded
 * parallel test run those timers fire late, so a fixed settle() can return
 * before the next item rendered. Poll for the post-advance state instead of
 * asserting immediately after a sleep. */
const awaitFlashcardCurrent = () =>
  waitFor(() => expect(flashcardInView()).toBe(true));
const awaitDocumentCurrent = (id: string) =>
  waitFor(() =>
    expect(documentInView()).toHaveAttribute("data-document-id", id),
  );

/** Fire a documents store reload — same content, new array identity, exactly
 *  what the sync engine's debounced `loadDocuments()` does. */
const reloadDocuments = async (docs: any[]) => {
  await act(async () => {
    useDocumentStore.setState({ documents: [...docs] });
  });
  // Let the (synchronous) optimal build effect commit.
  await act(async () => {});
};

// Real timers: the sync engine's scheduler re-arms zero-delay timers, which
// makes vitest's fake-timer advancing hang. The 300ms advance transition and
// the 300/500ms rating-lock releases are short enough to wait out for real.
const settle = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

const rateCurrentViaKeyboard = async (key = "3") => {
  await act(async () => {
    fireEvent.keyDown(document.body, { key });
  });
  // Past the 300ms transition + the 300/500ms rating-lock releases.
  await settle(700);
};

const revealAndRateFlashcard = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /show answer/i }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Good" }));
  });
  await settle(700);
};

// jsdom lacks scrollTo on elements; the page resets scroll on every advance.
beforeAll(() => {
  Element.prototype.scrollTo = () => {};
  window.scrollTo = () => {};
});

beforeEach(() => {
  vi.clearAllMocks();
  reading.context.mockReset().mockResolvedValue(null);
  reading.submit.mockReset();
  mocks.settingsState.settings.smartQueue.queueOrderingMode = "adaptive";
  sessionStorage.clear();
  localStorage.clear();

  api.getSmartStartPosition.mockResolvedValue({ position: 0, shouldShowToast: false, lastPosition: 0 });
  api.rateDocumentEngaging.mockResolvedValue({ success: true } as any);
  api.submitReview.mockResolvedValue({ ...card1, due_date: "2099-01-01T00:00:00Z" });
  api.getDueItems.mockResolvedValue([card1]);
  api.getLearningItem.mockResolvedValue(null);
  api.updateLearningItemPriority.mockImplementation(async (_id: string, slider: number) => ({
    ...card1, priority_slider: slider, priority_explicitly_set: true,
  }));
  api.getDueExtracts.mockResolvedValue([]);
  api.getQueueExternalPriorities.mockResolvedValue([]);
  api.bulkUpdateTypedItemPriorities.mockResolvedValue({ succeeded: ["rss-article:r1"], failed: [], errors: [] });
  api.getSubscribedFeeds.mockReturnValue([]);

  mocks.queueState.filteredItems = [makeDocRow("doc-1", "First Epub", 11), makeDocRow("doc-2", "Second Epub", 10)];
  mocks.queueState.items = [...mocks.queueState.filteredItems];
  mocks.queueState.customSubset = null;

  mocks.tabsState.rootPane = { type: "tabs", id: "pane-1", activeTabId: "tab-1" };
  mocks.tabsState.tabs = [
    {
      id: "tab-1",
      title: "Scroll",
      icon: null,
      type: "queue-scroll",
      content: () => null,
      closable: true,
      data: { queueScrollMode: "optimal" },
    },
  ];
  mocks.tabsState.updateTab.mockImplementation((tabId: string, patch: any) => {
    const tab = mocks.tabsState.tabs.find((t: any) => t.id === tabId);
    if (tab && patch?.data) tab.data = { ...tab.data, ...patch.data };
  });

  useDocumentStore.setState({ documents: [doc1, doc2] });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("QueueScrollPage session rebuild stability (optimal path)", () => {
  it("ranks the composed session by stored priority instead of interleaving", async () => {
    mocks.settingsState.settings.smartQueue.queueOrderingMode = "strict_manual";
    api.getDueItems.mockResolvedValue([{ ...card1, priority_slider: 100, priority_explicitly_set: true }]);
    useDocumentStore.setState({
      documents: [
        { ...doc1, prioritySlider: 0, priorityExplicitlySet: true },
        { ...doc2, prioritySlider: 75, priorityExplicitlySet: true },
      ],
    });

    render(<QueueScrollPage />);
    await awaitFlashcardCurrent();
    await revealAndRateFlashcard();
    await awaitDocumentCurrent("doc-2");
    await rateCurrentViaKeyboard("3");
    await awaitDocumentCurrent("doc-1");
  }, 20000);

  it("6.2/6.3: keeps the flashcard across a reading stop and reload, then grades it into the next epub", async () => {
    const source = { owner: "o", generation: "g", revision: "r", currentRequest: null,
      position: null, state: initial(), heads: {} };
    reading.context.mockImplementation(async (doc) => doc === "doc-1" ? source : null);
    reading.submit.mockImplementation(async () => ({
      key: ["1", "actor", "1"], before: source.state,
      after: { ...source.state, intent: { ...source.state.intent, gate: {
        day: "2027-01-15", zone: "UTC", at: Date.parse("2027-01-15"),
      } } },
    }));
    render(<QueueScrollPage />);

    // Initial composition: [doc-1, card-1, doc-2].
    expect(await screen.findByTestId("document-viewer")).toHaveAttribute("data-document-id", "doc-1");
    await screen.findByRole("button", { name: "Continue later" });
    fireEvent.keyDown(window, { key: "1", altKey: true });
    await waitFor(() => expect(reading.submit).toHaveBeenCalledTimes(1));
    expect(api.rateDocumentEngaging).not.toHaveBeenCalled();

    // advanceAfterRemoval revealed the flashcard; it is current and unrated.
    await awaitFlashcardCurrent();
    expect(documentInView()).not.toBeInTheDocument();
    expect(api.submitReview).not.toHaveBeenCalled();

    // The regression trigger: a documents store reload lands while idle
    // (past the lock releases). The recomposed session reorders to
    // [doc-2, card-1] — without re-anchoring, index 0 would now address
    // doc-2 and the card would be skipped, unreviewed.
    await reloadDocuments([doc1, doc2]);

    expect(flashcardInView()).toBe(true);
    expect(documentInView()).not.toBeInTheDocument();
    expect(api.submitReview).not.toHaveBeenCalled();

    // Rate the card (reveal → Good, through the real card component).
    await revealAndRateFlashcard();
    expect(api.submitReview).toHaveBeenCalledWith("card-1", 3, expect.any(Number), undefined, expect.anything());

    // The next epub becomes current — the rebuild neither double-advanced
    // nor resurrected the rated epub.
    await awaitDocumentCurrent("doc-2");
    expect(flashcardInView()).toBe(false);
  }, 20000);

  it("6.5: a current item deleted externally advances off it exactly once", async () => {
    mocks.queueState.filteredItems = [
      makeDocRow("doc-1", "First Epub", 11),
      makeDocRow("doc-2", "Second Epub", 10),
      makeDocRow("doc-3", "Third Epub", 4),
    ];
    mocks.queueState.items = [...mocks.queueState.filteredItems];
    useDocumentStore.setState({ documents: [doc1, doc2, doc3] });

    render(<QueueScrollPage />);
    expect(await screen.findByTestId("document-viewer")).toHaveAttribute("data-document-id", "doc-1");

    // Walk to doc-2: rate doc-1 → card; rate the card → doc-2 current.
    await rateCurrentViaKeyboard("3");
    await awaitFlashcardCurrent();
    await revealAndRateFlashcard();
    await awaitDocumentCurrent("doc-2");

    // doc-2 is deleted elsewhere; the store reload no longer contains it.
    await reloadDocuments([doc1, doc3]);

    // The rebuild advanced off the dead item exactly once: doc-3 is current,
    // the deleted doc-2 is gone, and neither the rated epub nor the rated
    // card resurrected.
    expect(documentInView()).toHaveAttribute("data-document-id", "doc-3");
    expect(screen.queryByTestId("document-viewer")?.getAttribute("data-document-id")).not.toBe("doc-2");
  }, 20000);
});

describe("QueueScrollPage session rebuild stability (queue-list path)", () => {
  beforeEach(() => {
    // Open with explicit items [epub, flashcard, epub] — the list IS the
    // session preview, replayed in order.
    mocks.tabsState.tabs[0].data = {
      queueScrollMode: "queue-list",
      customQueueItems: [
        makeDocRow("doc-1", "First Epub", 11),
        {
          id: "flashcard-card-1",
          itemType: "learning-item",
          learningItemId: "card-1",
          documentId: "doc-1",
          documentTitle: "Card",
          priority: 5,
          estimatedTime: 2,
          tags: ["books"],
          progress: 0,
        },
        makeDocRow("doc-2", "Second Epub", 10),
      ],
    };
  });

  it("advances only after a saved stop and Undo does not rewind to the document", async () => {
    const source = { owner: "o", generation: "g", revision: "r", currentRequest: null,
      position: null, state: initial(), heads: {} };
    reading.context.mockImplementation(async (doc) => doc === "doc-1" ? source : null);
    reading.submit.mockRejectedValueOnce(new Error("write interrupted"))
      .mockImplementation(async (input) => ({
        key: ["1", "actor", "1"],
        before: source.state,
        after: "Undo" in input.mutation ? source.state : {
          ...source.state, intent: { ...source.state.intent, gate: {
            day: "2026-12-13", zone: "UTC", at: Date.parse("2026-12-13"),
          } },
        },
      }));
    render(<QueueScrollPage />);
    const stop = await screen.findByRole("button", { name: "Continue later" });
    fireEvent.click(stop);
    await screen.findByText(/Couldn’t save your reading decision/);
    expect(screen.getByTestId("document-viewer")).toHaveAttribute("data-document-id", "doc-1");

    fireEvent.click(stop);
    await awaitFlashcardCurrent();
    expect(api.rateDocumentEngaging).not.toHaveBeenCalled();
    const [failed, resumed] = reading.submit.mock.calls;
    expect(failed[0].request).toBe(resumed[0].request);
    expect(resumed[0].checkpoint.position).toEqual({ type: "page", page: 3 });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(reading.submit).toHaveBeenCalledTimes(3));
    expect(reading.submit.mock.calls[2][0].mutation).toEqual({ Undo: resumed[0].request });
    expect(flashcardInView()).toBe(true);
    expect(documentInView()).not.toBeInTheDocument();
  }, 20000);

  it("auto-hides the saved notice but keeps Undo available in Queue Settings", async () => {
    const source = { owner: "o", generation: "g", revision: "r", currentRequest: null,
      position: null, state: initial(), heads: {} };
    reading.context.mockImplementation(async (doc) => doc === "doc-1" ? source : null);
    reading.submit.mockImplementation(async () => ({
      key: ["1", "actor", "1"], before: source.state, after: source.state,
    }));
    // Capture only this notification's clock without faking async queue hydration.
    const realSetTimeout = window.setTimeout.bind(window);
    let expire: (() => void) | undefined;
    const timer = vi.spyOn(window, "setTimeout").mockImplementation((handler, delay, ...args) => {
      if (delay === 8000 && typeof handler === "function") {
        expire = () => handler(...args);
        return 0;
      }
      return realSetTimeout(handler, delay, ...args);
    });
    try {
      render(<QueueScrollPage />);
      fireEvent.click(await screen.findByRole("button", { name: "Continue later" }));
      await awaitFlashcardCurrent();
      expect(screen.getByRole("button", { name: "Undo" })).toBeVisible();
      await waitFor(() => expect(expire).toBeDefined());
      act(() => expire?.());
      expect(screen.queryByText(/Reading decision saved/)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^(Queue )?settings$/i }));
      expect(screen.getByText("Last reading decision")).toBeVisible();
      const position = screen.getByRole("combobox", { name: "Reading controls position" });
      expect(position).toHaveValue("bottom");
      fireEvent.change(position, { target: { value: "left" } });
      expect(mocks.settingsState.updateSettingsCategory).toHaveBeenCalledWith("scrollQueue", { readingControlsPosition: "left" });
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      await waitFor(() => expect(reading.submit).toHaveBeenCalledTimes(2));
      expect(reading.submit.mock.calls[1][0].mutation).toEqual({ Undo: reading.submit.mock.calls[0][0].request });
      expect(flashcardInView()).toBe(true);
    } finally {
      timer.mockRestore();
    }
  }, 20000);

  it("ranks a saved subset without topping up from outside it", async () => {
    mocks.settingsState.settings.smartQueue.queueOrderingMode = "strict_manual";
    mocks.tabsState.tabs[0].data.customQueueItems =
      mocks.tabsState.tabs[0].data.customQueueItems.filter((item: { documentId: string }) => item.documentId !== "doc-2");
    api.getDueItems.mockResolvedValue([{ ...card1, priority_slider: 100, priority_explicitly_set: true }]);
    useDocumentStore.setState({
      documents: [
        { ...doc1, prioritySlider: 25, priorityExplicitlySet: true },
        { ...doc2, prioritySlider: 90, priorityExplicitlySet: true },
      ],
    });

    render(<QueueScrollPage />);
    await awaitFlashcardCurrent();
    await revealAndRateFlashcard();
    await awaitDocumentCurrent("doc-1");
  }, 20000);

  it("saves and reopens the current flashcard priority", async () => {
    render(<QueueScrollPage />);
    expect(await screen.findByTestId("document-viewer")).toHaveAttribute("data-document-id", "doc-1");
    await rateCurrentViaKeyboard("3");
    await awaitFlashcardCurrent();

    act(() => window.dispatchEvent(new Event("plethora-queue-long-press")));
    fireEvent.click(screen.getByRole("button", { name: "priority.readingPriority: priority.normal" }));
    fireEvent.click(screen.getByRole("button", { name: "priority.high" }));
    await waitFor(() => expect(api.updateLearningItemPriority).toHaveBeenCalledWith("card-1", 70));
    const indicator = await screen.findByRole("button", { name: "priority.readingPriority: priority.high" });
    fireEvent.click(indicator);
    expect(screen.getByRole("slider", { name: "priority.fineTune" })).toHaveValue("70");
  }, 20000);

  it("honors a remapped priority shortcut and Enter for the active card", async () => {
    useShortcutStore.getState().updateShortcut("doc.priority", { key: "y", ctrl: true });
    try {
      render(<ModalProvider><QueueScrollPage /></ModalProvider>);
      await screen.findByTestId("document-viewer");
      await rateCurrentViaKeyboard("3");
      await awaitFlashcardCurrent();
      fireEvent.keyDown(window, { key: "p", altKey: true });
      expect(screen.queryByRole("textbox", { name: "priority.adjust" })).not.toBeInTheDocument();
      expect(getShortcutCombo("doc.priority")).toEqual({ key: "y", ctrl: true });
      fireEvent.keyDown(window, { key: "y", ctrlKey: true });
      expect(useModalStore.getState().modal.visible).toBe(true);
      const number = await screen.findByRole("textbox", { name: "priority.adjust" });
      fireEvent.change(number, { target: { value: "73" } });
      fireEvent.keyDown(number, { key: "Enter" });
      await waitFor(() => expect(api.updateLearningItemPriority).toHaveBeenCalledWith("card-1", 73));
      await waitFor(() => expect(screen.queryByRole("textbox", { name: "priority.adjust" })).not.toBeInTheDocument());
      act(() => window.dispatchEvent(new Event("plethora-queue-long-press")));
      fireEvent.click(await screen.findByRole("button", { name: "priority.readingPriority: priority.high" }));
      expect(screen.getByRole("slider", { name: "priority.fineTune" })).toHaveValue("73");
    } finally {
      useShortcutStore.getState().resetShortcut("doc.priority");
    }
  }, 20000);

  it("reopens an extract using the saved slider instead of its rank key", async () => {
    const extract = {
      id: "extract-1", document_id: "doc-1", content: "A distinctive excerpt",
      tags: [], category: "books", priority_score: 12.5, priority_slider: 73,
      review_count: 0, reps: 0,
    };
    api.getDueExtracts.mockResolvedValue([extract]);
    api.setExtractPriority.mockResolvedValue(undefined);
    api.getExtract.mockResolvedValue({ ...extract, priority_score: 98.125, priority_slider: 90 });
    mocks.tabsState.tabs[0].data.customQueueItems = [{
      id: "extract-1", itemType: "extract", extractId: "extract-1", documentId: "doc-1",
      documentTitle: "Extract", priority: 5, estimatedTime: 2, tags: [], progress: 0,
    }];
    render(<QueueScrollPage />);
    await screen.findByText("A distinctive excerpt");
    act(() => window.dispatchEvent(new Event("plethora-queue-long-press")));
    fireEvent.click(screen.getByRole("button", { name: "priority.readingPriority: priority.high" }));
    expect(screen.getByRole("slider", { name: "priority.fineTune" })).toHaveValue("73");
    fireEvent.click(screen.getByRole("button", { name: "priority.highest" }));
    await waitFor(() => expect(api.setExtractPriority).toHaveBeenCalledWith("extract-1", 90));
    const indicator = await screen.findByRole("button", { name: "priority.readingPriority: priority.highest" });
    fireEvent.click(indicator);
    expect(screen.getByRole("slider", { name: "priority.fineTune" })).toHaveValue("90");
  }, 20000);

  it("saves and reopens an RSS item's own priority", async () => {
    const rssItem = { id: "r1", title: "Feed story", content: "Feed body", description: "", link: "https://example.com", pubDate: "2026-01-01", categories: [], read: false, favorite: false, feedId: "feed-1" };
    const rssFeed = { id: "feed-1", title: "Feed", items: [rssItem] };
    mocks.tabsState.tabs[0].data.customQueueItems = [{ id: "rss-r1", itemType: "rss-article", documentId: "", documentTitle: "Feed story", priority: 5, estimatedTime: 2, tags: [], progress: 0, rssItem, rssFeed }];
    api.getQueueExternalPriorities.mockResolvedValue([{ kind: "rss-article", itemId: "r1", slider: 73 }]);
    render(<QueueScrollPage />);
    await screen.findByRole("heading", { name: "Feed story" });
    await waitFor(() => expect(api.getQueueExternalPriorities).toHaveBeenCalled());
    act(() => window.dispatchEvent(new Event("plethora-queue-long-press")));
    fireEvent.click(await screen.findByRole("button", { name: "priority.readingPriority: priority.high" }));
    expect(screen.getByRole("slider", { name: "priority.fineTune" })).toHaveValue("73");
    fireEvent.click(screen.getByRole("button", { name: "priority.highest" }));
    await waitFor(() => expect(api.bulkUpdateTypedItemPriorities).toHaveBeenCalledWith([{ kind: "rss-article", id: "r1" }], 90));
    const indicator = await screen.findByRole("button", { name: "priority.readingPriority: priority.highest" });
    fireEvent.click(indicator);
    expect(screen.getByRole("slider", { name: "priority.fineTune" })).toHaveValue("90");
  }, 20000);

  it("edits a video extract without changing its parent document", async () => {
    mocks.tabsState.tabs[0].data.customQueueItems = [{ id: "segment-1", itemType: "video-extract", entityId: "segment-1", documentId: "doc-1", documentTitle: "Segment", entityTitle: "Segment", startTime: 10, endTime: 20, priority: 5, estimatedTime: 2, tags: [], progress: 0 }];
    api.getQueueExternalPriorities.mockResolvedValue([{ kind: "video-extract", itemId: "segment-1", slider: 73 }]);
    api.bulkUpdateTypedItemPriorities.mockResolvedValue({ succeeded: ["video-extract:segment-1"], failed: [], errors: [] });
    render(<QueueScrollPage />);
    await screen.findByTestId("document-viewer");
    act(() => window.dispatchEvent(new Event("plethora-queue-long-press")));
    fireEvent.click(await screen.findByRole("button", { name: "priority.readingPriority: priority.high" }));
    expect(screen.getByRole("slider", { name: "priority.fineTune" })).toHaveValue("73");
    fireEvent.click(screen.getByRole("button", { name: "priority.highest" }));
    await waitFor(() => expect(api.bulkUpdateTypedItemPriorities).toHaveBeenCalledWith([{ kind: "video-extract", id: "segment-1" }], 90));
    expect(api.updateDocumentPriority).not.toHaveBeenCalled();
  }, 20000);

  it("rates a video extract through Scroll Mode without rating its parent document", async () => {
    mocks.tabsState.tabs[0].data.customQueueItems = [{
      id: "segment-1",
      itemType: "video-extract",
      entityId: "segment-1",
      entityTitle: "Segment",
      documentId: "doc-1",
      documentTitle: "Doc One - Segment",
      startTime: 10,
      endTime: 20,
      priority: 5,
      estimatedTime: 2,
      tags: [],
      progress: 0,
      reps: 0,
      dueDate: "2020-01-01T00:00:00Z",
    }];
    api.getQueueExternalPriorities.mockResolvedValue([]);
    api.rateVideoExtract.mockResolvedValue({
      extract: null,
      receipt: { operation_id: "op", extract_id: "segment-1", document_id: "doc-1", rating: 3, reviewed_at: "2026-01-01T00:00:00Z", before: {}, after: {} },
    });
    render(<QueueScrollPage />);
    await screen.findByTestId("document-viewer");
    await rateCurrentViaKeyboard("3");
    await waitFor(() => expect(api.rateVideoExtract).toHaveBeenCalledWith("segment-1", 3, expect.any(String)));
    expect(api.rateDocumentEngaging).not.toHaveBeenCalled();
    expect(api.rateVideoExtract).toHaveBeenCalledTimes(1);
  }, 20000);

  it("loads the full persisted non-due card rather than fabricating a cloze", async () => {
    api.getDueItems.mockResolvedValue([]);
    api.getLearningItem.mockResolvedValue(card1);
    render(<QueueScrollPage />);
    expect(await screen.findByTestId("document-viewer")).toHaveAttribute("data-document-id", "doc-1");
    await rateCurrentViaKeyboard("3");
    await awaitFlashcardCurrent();
    expect(api.getLearningItem).toHaveBeenCalledWith("card-1");
  }, 20000);

  it("6.4: queue-list sessions get the same guarantee across a rating + reload", async () => {
    render(<QueueScrollPage />);
    expect(await screen.findByTestId("document-viewer")).toHaveAttribute("data-document-id", "doc-1");

    // Rate the epub → the flashcard is current and unrated.
    await rateCurrentViaKeyboard("3");
    await awaitFlashcardCurrent();
    expect(api.submitReview).not.toHaveBeenCalled();

    // A documents reload rebuilds the replayed list (static customQueueItems
    // re-derived, rated rows filtered) — the card must stay current.
    await reloadDocuments([doc1, doc2]);
    expect(flashcardInView()).toBe(true);
    expect(documentInView()).not.toBeInTheDocument();
    expect(api.submitReview).not.toHaveBeenCalled();

    // Rating the card advances to the next epub, exactly once.
    await revealAndRateFlashcard();
    await awaitDocumentCurrent("doc-2");
  }, 20000);

  it("prunes rated items from customQueueItems and skips items rescheduled past today on reopen", async () => {
    const futureDate = new Date(Date.now() + 7 * 86_400_000).toISOString();
    api.rateDocumentEngaging.mockResolvedValue({ next_review_date: futureDate } as any);

    const { unmount } = render(<QueueScrollPage />);
    expect(await screen.findByTestId("document-viewer")).toHaveAttribute("data-document-id", "doc-1");

    // Rate doc-1 Easy (key "4"): it should be pruned from persisted tab customQueueItems.
    await rateCurrentViaKeyboard("4");
    await awaitFlashcardCurrent();
    expect(
      mocks.tabsState.tabs[0].data.customQueueItems.some(
        (item: { documentId: string }) => item.documentId === "doc-1",
      ),
    ).toBe(false);

    // Simulate reopening the app with a stale customQueueItems snapshot where doc-1
    // was not yet pruned, but the database has doc-1's updated future nextReadingDate
    // and card-1's updated future due_date. Neither should replay.
    unmount();
    sessionStorage.clear();
    mocks.tabsState.tabs[0].data.customQueueItems = [
      makeDocRow("doc-1", "First Epub", 11),
      {
        id: "flashcard-card-1",
        itemType: "learning-item",
        learningItemId: "card-1",
        documentId: "doc-1",
        documentTitle: "Card",
        priority: 5,
        estimatedTime: 2,
        tags: ["books"],
        progress: 0,
      },
      makeDocRow("doc-2", "Second Epub", 10),
    ];
    useDocumentStore.setState({
      documents: [{ ...doc1, nextReadingDate: futureDate }, doc2],
    });
    api.getDueItems.mockResolvedValue([]);
    api.getLearningItem.mockResolvedValue({ ...card1, due_date: futureDate });

    render(<QueueScrollPage />);
    await awaitDocumentCurrent("doc-2");
    expect(flashcardInView()).toBe(false);
  }, 20000);
});

describe("QueueScrollPage overlay controls recovery from the content iframe", () => {
  it("pointer activity forwarded out of the content iframe reveals the hidden controls", async () => {
    render(<QueueScrollPage />);
    await screen.findByTestId("document-viewer");

    // jsdom applies no Tailwind styles, so assert on the overlay root's
    // visibility CLASS rather than computed visibility: ScrollOverlayControls
    // toggles `opacity-0 invisible` ↔ `opacity-100 visible` with showControls.
    // The page also hides the controls on every index change (including
    // mount), so the session starts with them hidden — the exact situation
    // the user hits mid-reading.
    const overlayRootOf = (start: HTMLElement | null): HTMLElement | null => {
      let node = start;
      while (node) {
        if (
          node.classList.contains("fixed") &&
          node.classList.contains("inset-0") &&
          node.classList.contains("z-50")
        ) {
          return node;
        }
        node = node.parentElement;
      }
      return null;
    };
    const controlsHidden = () =>
      overlayRootOf(screen.queryByTitle("Exit Scroll Mode (Esc)"))?.classList.contains("invisible") ?? true;
    expect(screen.getByTitle("Exit Scroll Mode (Esc)")).toBeInTheDocument();
    expect(controlsHidden()).toBe(true);

    // A pointer move inside the content iframe — where the parent window's
    // mousemove listener can't see it — is bridged to the parent. This is
    // the bottom-of-the-screen recovery path: without the bridge the user
    // had to reach the top bar, a side rail, or a screen edge instead.
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent(IFRAME_POINTER_ACTIVITY_EVENT, { detail: { kind: "pointer" } }),
      );
    });
    expect(controlsHidden()).toBe(false);
  }, 15000);
});


describe("QueueScrollPage modal ownership", () => {
  it("keeps queue shortcuts and idle hiding behind the active priority modal", async () => {
    render(<QueueScrollPage />);
    await screen.findByTestId("document-viewer");
    await act(async () => {
      window.dispatchEvent(new CustomEvent(IFRAME_POINTER_ACTIVITY_EVENT, { detail: { kind: "pointer" } }));
    });
    const overlay = document.querySelector("[data-queue-overlay]")!;
    expect(overlay).toHaveClass("visible");
    const unregister = registerOverlayDismissal(() => {}, { priority: 100 });
    try {
      for (const key of ["h", "?", "PageDown", " ", "1", "Escape"]) fireEvent.keyDown(window, { key });
      expect(overlay).toHaveClass("visible");
      expect(mocks.tabsState.closeTab).not.toHaveBeenCalled();
      expect(screen.getByTestId("document-viewer")).toBeInTheDocument();
      // Verify a real idle interval while the modal owns interaction.
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 3200)); });
      expect(overlay).toHaveClass("visible");
    } finally { unregister(); }
  }, 15000);
});
