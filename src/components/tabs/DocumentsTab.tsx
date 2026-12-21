import { DocumentsView } from "../documents/DocumentsView";
import { useTabsStore } from "../../stores";
import { DocumentExtractsTab } from "./TabRegistry";
import { openDocumentAtLocation } from "../../utils/openDocumentAtLocation";
import type { Document } from "../../types/document";
import type { CaptureListingSource } from "../../api/capture-activity";
import { BookOpen } from "@phosphor-icons/react";
import { AudiobookEpubSyncView } from "../viewer/AudiobookEpubSyncView";

export interface DocumentsTabProps {
  initialCaptureSource?: CaptureListingSource;
  libraryScope?: "all";
  captureViewRequest?: number;
}

export function DocumentsTab({ initialCaptureSource, libraryScope, captureViewRequest }: DocumentsTabProps = {}) {
  const { addTab } = useTabsStore();

  const handleOpenDocument = (doc: Document) => {
    void openDocumentAtLocation(
      doc.id,
      {
        resolvedDocument: doc,
        openedFrom: "documents",
      },
      addTab
    );
  };

  const handleViewExtracts = (doc: Document) => {
    addTab({
      title: doc.title,
      icon: <BookOpen className="w-4 h-4 text-muted-foreground" />,
      type: "document-extracts",
      content: DocumentExtractsTab,
      closable: true,
      data: { documentId: doc.id, documentTitle: doc.title },
    });
  };

  const handleReadAlong = (audioDoc: Document, epubDoc: Document) => {
    addTab({
      title: `${audioDoc.title} — Read Along`,
      icon: "🎧",
      type: "audiobook-epub-sync",
      content: AudiobookEpubSyncView,
      closable: true,
      data: { audioDocumentId: audioDoc.id, epubDocumentId: epubDoc.id },
    });
  };

  return (
    <DocumentsView
      onOpenDocument={handleOpenDocument}
      onViewExtracts={handleViewExtracts}
      onReadAlong={handleReadAlong}
      enableYouTubeImport
      initialCaptureSource={initialCaptureSource}
      allLibraryScope={libraryScope === "all"}
      captureViewRequest={captureViewRequest}
    />
  );
}
