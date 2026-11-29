import type { LearningActivity, SessionStageKind } from "../../types/learningActivity";
import type { QueueItem } from "../../types/queue";
import type { GuidedReviewBatch } from "../../stores/reviewStore";

export interface SessionSurfaceContext extends GuidedReviewBatch {
  isCurrent: () => boolean;
}

export interface OpenedSessionSurface {
  tabId: string;
  stop: (close: boolean) => Promise<void>;
}

export type SurfaceLaunch =
  | { status: "opened"; surface: OpenedSessionSurface }
  | { status: "exhausted" | "unavailable" | "blocked" };

const MEDIA_TYPES = new Set(["youtube", "video", "audio", "audiobook", "podcast", "audio-edition"]);
const QUEUE_FILE_TYPES = new Set<string>(["pdf", "epub", "markdown", "html", "youtube", "video", "audio", "audiobook"]);

export function isSessionMediaFile(fileType?: string): boolean {
  return !!fileType && MEDIA_TYPES.has(fileType.toLowerCase());
}

export function filterSessionQueue(items: readonly QueueItem[], kind: SessionStageKind): QueueItem[] {
  return items.filter(item => {
    if (item.prerequisiteBlocked || (item.interferenceDelayUntil && Date.parse(item.interferenceDelayUntil) > Date.now())) return false;
    if (kind === "mixed") return true;
    const media = item.itemType === "playlist-video" || item.itemType === "video-extract" || isSessionMediaFile(item.documentFileType);
    if (kind === "media") return media;
    if (kind === "incremental") return item.itemType !== "learning-item";
    return item.itemType !== "learning-item" && !media;
  });
}

export async function openSessionSurface(activity: LearningActivity, context: SessionSurfaceContext): Promise<SurfaceLaunch> {
  const [{ useTabsStore }, { createCanonicalTab }] = await Promise.all([
    import("../../stores/tabsStore"),
    import("../../components/tabs/TabRegistry"),
  ]);
  if (!context.isCurrent()) return { status: "blocked" };

  if (activity.block?.kind === "review") {
    const { useReviewStore } = await import("../../stores/reviewStore");
    const review = useReviewStore.getState();
    if (!context.isCurrent() || review.isSubmitting || review.pendingArenaReview) return { status: "blocked" };
    if (review.guidedBatch?.key !== context.key) {
      review.resetSession();
      useReviewStore.setState({ guidedBatch: context });
      await useReviewStore.getState().loadQueue(context.key);
    }
    const release = () => {
      if (useReviewStore.getState().guidedBatch?.key !== context.key) return;
      useReviewStore.setState({ guidedBatch: null });
      useReviewStore.getState().resetSession();
    };
    const loaded = useReviewStore.getState();
    if (!context.isCurrent() || loaded.error || !loaded.currentCard) {
      release();
      return { status: !context.isCurrent() || loaded.error ? "unavailable" : "exhausted" };
    }
    const tabId = useTabsStore.getState().addTab(createCanonicalTab("review"));
    return {
      status: "opened",
      surface: {
        tabId,
        stop: async close => {
          if (useReviewStore.getState().isSubmitting) {
            await new Promise<void>(resolve => {
              const unsubscribe = useReviewStore.subscribe(state => {
                if (state.isSubmitting && state.guidedBatch?.key === context.key) return;
                unsubscribe();
                resolve();
              });
            });
          }
          if (close) release();
        },
      },
    };
  }

  const { buildWorkspaceLaunchPlan } = await import("./workspaceLauncher");
  const plan = buildWorkspaceLaunchPlan(activity);
  const tabs = useTabsStore.getState();
  const documentId = activity.dedupeKey.startsWith("exploration:") ? null : plan.documentId;
  if (!context.isCurrent() || plan.examIsolated) return { status: "blocked" };

  if (documentId && activity.block?.kind === "media") {
    const { getDocument } = await import("../../api/documents");
    const document = await getDocument(documentId);
    if (!context.isCurrent()) return { status: "blocked" };
    if (!document || document.isArchived || document.isDismissed) return { status: "unavailable" };
    const currentTabs = useTabsStore.getState();
    const existing = currentTabs.tabs.find(tab => tab.type === "document-viewer" && tab.data?.documentId === documentId);
    const pane = existing && currentTabs.findPaneContainingTab(existing.id);
    const data = { ...existing?.data, documentId, guidedPresentationMode: plan.presentationMode ?? "read" };
    let tabId: string;
    if (existing && pane) {
      tabId = existing.id;
      currentTabs.updateTab(tabId, { data });
      currentTabs.setActiveTab(pane.id, tabId);
    } else {
      tabId = currentTabs.addTab({ ...createCanonicalTab("document-viewer"), title: document.title, data });
    }
    return {
      status: "opened",
      surface: {
        tabId,
        stop: async close => {
          if (!close) return;
          const state = useTabsStore.getState();
          const data = state.tabs.find(tab => tab.id === tabId)?.data;
          if (data) state.updateTab(tabId, { data: { ...data, guidedPresentationMode: undefined } });
        },
      },
    };
  }

  if (activity.block?.kind === "workspace") {
    const { isTauri } = await import("../tauri");
    if (!context.isCurrent()) return { status: "blocked" };
    if (!isTauri()) return { status: "unavailable" };
    const planId = activity.sourceReferences.find(ref => ref.entityKind === "study_plan")?.entityId;
    const tabId = tabs.addTab(createCanonicalTab(plan.tabType));
    if (planId) {
      const { requestDestinationAction } = await import("../../commandPalette/destinationActions");
      if (context.isCurrent()) await requestDestinationAction({ destination: "study-plans", action: "open-plan", planId });
    }
    return { status: "opened", surface: { tabId, stop: async () => {} } };
  }

  const { useQueueStore } = await import("../../stores/queueStore");
  const kind = activity.block?.kind ?? "reading";
  const previous = useTabsStore.getState().tabs.find(tab => tab.data?.guidedStageKey === context.key);
  if (!previous && !useQueueStore.getState().hasCompletedFirstLoad) await useQueueStore.getState().loadQueue();
  if (!context.isCurrent()) return { status: "blocked" };
  let customQueueItems = previous ? undefined : filterSessionQueue(useQueueStore.getState().filteredItems, kind);
  if (!previous && documentId && customQueueItems) {
    const existingIndex = customQueueItems.findIndex(
      item => item.documentId === documentId && item.itemType === "document",
    );
    if (existingIndex > 0) {
      const [target] = customQueueItems.splice(existingIndex, 1);
      customQueueItems.unshift(target);
    } else if (existingIndex === -1) {
      const { getDocument } = await import("../../api/documents");
      const document = await getDocument(documentId);
      if (!context.isCurrent()) return { status: "blocked" };
      if (document && !document.isArchived && !document.isDismissed) {
        customQueueItems.unshift({
          id: `document-${document.id}`,
          documentId: document.id,
          documentTitle: document.title,
          documentFileType: document.fileType && QUEUE_FILE_TYPES.has(document.fileType)
            ? (document.fileType as QueueItem["documentFileType"])
            : undefined,
          itemType: "document",
          priorityRating: document.priorityRating,
          prioritySlider: document.prioritySlider,
          priorityScore: document.priorityScore,
          priority: document.priorityScore ?? 50,
          dueDate: document.nextReadingDate,
          estimatedTime: activity.estimatedMinutes || 10,
          tags: document.tags ?? [],
          category: document.category,
          progress: 0,
        });
      } else if (customQueueItems.length === 0) {
        return { status: "unavailable" };
      }
    }
  }
  const tabId = useTabsStore.getState().addTab({
    ...createCanonicalTab("queue-scroll"),
    data: previous?.data ?? {
      guidedStageKey: context.key,
      guidedStageKind: kind,
      queueScrollMode: "queue-list",
      currentIndex: typeof activity.resumeState?.queueIndex === "number" ? activity.resumeState.queueIndex : 0,
      customQueueItems,
      itemTypes: { documents: true, extracts: true, learningItems: kind === "mixed" },
    },
  });
  return {
    status: "opened",
    surface: {
      tabId,
      stop: async close => {
        if (close) useTabsStore.getState().closeTab(tabId);
      },
    },
  };
}
