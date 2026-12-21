import { ReviewQueueView } from "../review/ReviewQueueView";
import { MobileQueueView } from "../mobile/MobileQueueView";
import { useReviewStore, useTabsStore } from "../../stores";
import type { QueueItem } from "../../types/queue";
import { ReviewTab, ExtractReader } from "./TabRegistry";
import { openDocumentAtLocation } from "../../utils/openDocumentAtLocation";
import { QueueScrollPage } from "../../pages/QueueScrollPage";
import { usePaneId } from "../common/Tabs";
import { useMobileShell } from "../../hooks/useMobileShell";
import type { SessionItemTypes } from "../../utils/reviewUx";
import { Brain, Headphones, Stack, TextT } from "@phosphor-icons/react";

export function QueueTab() {
  const addTab = useTabsStore((state) => state.addTab);
  const paneId = usePaneId();
  const isMobile = useMobileShell();

  const handleStartReview = (itemId?: string, queueItemIds?: string[]) => {
    const reviewStore = useReviewStore.getState();
    if (queueItemIds?.length) {
      void reviewStore.startReviewWithQueue(queueItemIds);
    } else if (itemId) {
      void reviewStore.startReviewAtItem(itemId);
    }
    addTab({
      title: "Review",
      icon: <Brain className="w-4 h-4" />,
      type: "review",
      content: ReviewTab,
      closable: true,
    }, paneId);
  };

  const handleOpenDocument = (item: QueueItem) => {
    if (item.itemType === "video-extract") {
      void openDocumentAtLocation(
        item.documentId,
        {
          paneId,
          openedFrom: "queue",
          titleOverride: item.entityTitle ?? item.documentTitle,
          focusedVideoExtractId: item.entityId ?? item.id,
          hideRatingOrbs: true,
        },
        addTab
      );
      return;
    }

    // Extracts are readable as items in their own right: route the queue's
    // primary action to the extract reader. "Open source document" remains
    // available from inside the reader.
    if (item.itemType === "extract" && item.extractId) {
      addTab({
        title: item.documentTitle,
        icon: <TextT className="w-4 h-4 text-muted-foreground" />,
        type: "extract-reader",
        content: ExtractReader,
        closable: true,
        data: {
          extractId: item.extractId,
          documentId: item.documentId,
          documentTitle: item.documentTitle,
        },
      }, paneId);
      return;
    }
    void openDocumentAtLocation(
      item.documentId,
      {
        paneId,
        openedFrom: "queue",
        titleOverride: item.documentTitle,
        iconOverride: item.hasAudioEdition ? (
          <Headphones className="w-4 h-4 text-primary" />
        ) : undefined,
        listenToEdition: Boolean(item.hasAudioEdition),
        autoPlay: Boolean(item.hasAudioEdition),
        focusedExtractId: item.extractId,
      },
      addTab
    );
  };

  const handleOpenScrollMode = (options?: {
    items?: QueueItem[];
    mode?: "queue-list" | "optimal";
    itemTypes?: SessionItemTypes;
  }) => {
    const nextData = {
      customQueueItems: options?.items,
      queueScrollMode: options?.mode ?? "queue-list",
      itemTypes: options?.itemTypes,
    };
    const existingScrollTab = useTabsStore.getState().tabs?.find((t) => t.type === "queue-scroll");
    if (existingScrollTab) {
      useTabsStore.getState().updateTab?.(existingScrollTab.id, {
        data: { ...nextData, currentIndex: 0, renderedIndex: 0 },
      });
    }
    addTab({
      title: "Scroll Mode",
      icon: <Stack className="w-4 h-4" />,
      type: "queue-scroll",
      content: QueueScrollPage,
      closable: true,
      data: nextData,
    }, paneId);
  };

  // Use mobile-optimized view on mobile devices
  if (isMobile) {
    return (
      <MobileQueueView
        onStartReview={handleStartReview}
        onOpenDocument={handleOpenDocument}
        onOpenScrollMode={handleOpenScrollMode}
      />
    );
  }

  return (
    <ReviewQueueView
      onStartReview={handleStartReview}
      onOpenDocument={handleOpenDocument}
      onOpenScrollMode={handleOpenScrollMode}
    />
  );
}
