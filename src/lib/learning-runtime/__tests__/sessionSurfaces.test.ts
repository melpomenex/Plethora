import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LearningActivity } from "../../../types/learningActivity";
import type { QueueItem } from "../../../types/queue";
import { useQueueStore } from "../../../stores/queueStore";
import { useTabsStore } from "../../../stores/tabsStore";
import { openSessionSurface, type SessionSurfaceContext } from "../sessionSurfaces";

const mockGetDocument = vi.fn();

vi.mock("../../../api/documents", () => ({
  getDocument: (...args: unknown[]) => mockGetDocument(...args),
}));

function makeReadingActivity(documentId: string): LearningActivity {
  return {
    id: `act_doc-${documentId}`,
    block: { kind: "reading", allocatedSeconds: 600 },
    activityType: "source_reading",
    title: "Continue reading doc",
    status: "pending",
    dedupeKey: `document:${documentId}`,
    sourceReferences: [{ entityKind: "document", entityId: documentId, documentId }],
    conceptReferences: [],
    goalReferences: [],
    estimatedMinutes: 10,
    priorityMetadata: { score: 0.7 },
    prerequisiteRequirements: [],
    recommendationReason: "Continue reading",
    capabilityRequirements: { required: [], optional: [] },
    resumeState: null,
    completionPolicy: { mode: "explicit" },
    isLocalOnly: false,
    isAiExcluded: false,
    examIsolated: false,
  };
}

function makeContext(key = "session-1/act"): SessionSurfaceContext {
  return {
    key,
    isCurrent: () => true,
    reviewedCardIds: [],
    canInteract: () => true,
    canPresentNext: () => true,
    onRating: vi.fn(),
  };
}

function makeQueueDoc(id: string, title: string): QueueItem {
  return {
    id: `q-${id}`,
    documentId: id,
    documentTitle: title,
    documentFileType: "html",
    itemType: "document",
    priority: 50,
    estimatedTime: 5,
    tags: [],
    progress: 0,
  };
}

describe("openSessionSurface", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTabsStore.setState({ tabs: [], activeTabHistory: [] });
    useQueueStore.setState({
      hasCompletedFirstLoad: true,
      filteredItems: [
        makeQueueDoc("doc-other", "Other Queue Doc"),
        makeQueueDoc("doc-target", "Target Resumable Doc"),
      ],
    });
  });

  it("opens reading activities with a documentId in Scroll Mode and places the target document first", async () => {
    const result = await openSessionSurface(makeReadingActivity("doc-target"), makeContext());
    expect(result.status).toBe("opened");
    if (result.status !== "opened") return;

    const tab = useTabsStore.getState().tabs.find(t => t.id === result.surface.tabId);
    expect(tab?.type).toBe("queue-scroll");
    expect(tab?.data?.queueScrollMode).toBe("queue-list");
    expect((tab?.data?.customQueueItems as QueueItem[]).map(i => i.documentId)).toEqual([
      "doc-target",
      "doc-other",
    ]);
  });

  it("prepends a non-queued reading document to Scroll Mode so the user can rate and advance", async () => {
    mockGetDocument.mockResolvedValueOnce({
      id: "doc-missing",
      title: "Pancreatic cancer halted by virus injection",
      fileType: "html",
      tags: ["science"],
      isArchived: false,
      isDismissed: false,
    });

    const result = await openSessionSurface(makeReadingActivity("doc-missing"), makeContext());
    expect(result.status).toBe("opened");
    if (result.status !== "opened") return;

    const tab = useTabsStore.getState().tabs.find(t => t.id === result.surface.tabId);
    expect(tab?.type).toBe("queue-scroll");
    expect((tab?.data?.customQueueItems as QueueItem[]).map(i => i.documentId)).toEqual([
      "doc-missing",
      "doc-other",
      "doc-target",
    ]);
  });

  it("still opens media activities with a documentId in document-viewer", async () => {
    mockGetDocument.mockResolvedValueOnce({
      id: "doc-audio",
      title: "Lecture Audio",
      fileType: "audio",
      isArchived: false,
      isDismissed: false,
    });

    const mediaActivity: LearningActivity = {
      ...makeReadingActivity("doc-audio"),
      block: { kind: "media", allocatedSeconds: 600 },
      activityType: "media_consumption",
    };

    const result = await openSessionSurface(mediaActivity, makeContext());
    expect(result.status).toBe("opened");
    if (result.status !== "opened") return;

    const tab = useTabsStore.getState().tabs.find(t => t.id === result.surface.tabId);
    expect(tab?.type).toBe("document-viewer");
    expect(tab?.data?.documentId).toBe("doc-audio");
  });
});
