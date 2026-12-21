/**
 * Shared "open a document tab at a location" helper.
 *
 * Both the command palette (`CommandCenter.openDocumentInTab`) and the
 * Document Q&A sources footer build the same `document-viewer` tab payload
 * (`documentId` / `highlightQuery` / `initialJump` / `jumpRequestId` /
 * `autoPlay`, plus a fileType-driven icon). Keeping that construction in one
 * place guarantees the two callers cannot drift apart.
 *
 * Behavior preserved from the original `CommandCenter` implementation:
 * - a fresh `jumpRequestId` per navigation, so activating a second source for
 *   the same document re-triggers the jump/highlight in `DocumentViewer`;
 * - `autoPlay` set for time-based (youtube/audio) jumps;
 * - when the document is not in the cache yet (e.g. just imported), fetch that
 *   document directly by ID without replacing a collection list.
 */

import { createElement, type ReactNode } from "react";
import { getDocument } from "../api/documents";
import { BookOpen, ImageSquare, TextT, YoutubeLogo } from "@phosphor-icons/react";
import { useDocumentStore } from "../stores/documentStore";
import { useTabsStore, type TabsState } from "../stores/tabsStore";
import { DocumentViewer } from "../components/tabs/TabRegistry";
import { recordRecentOpen } from "../commandPalette/recentOpens";
import type { Document } from "../types/document";
import type { ExactSearchHitLocation } from "../types/searchHit";

export interface OpenDocumentAtLocationOptions {
  highlightQuery?: string;
  initialJump?: ExactSearchHitLocation;
  /** Capture previews can outlive a deleted persisted record, including a cached one. */
  ensureExists?: boolean;
  /** A caller that already checked the live document can reuse that lookup. */
  resolvedDocument?: Document;
  signal?: AbortSignal;
  onOpened?: (tabId: string) => void;
  paneId?: string;
  openedFrom?: string;
  listenToEdition?: boolean;
  autoPlay?: boolean;
  focusedExtractId?: string;
  focusedVideoExtractId?: string;
  hideRatingOrbs?: boolean;
  titleOverride?: string;
  iconOverride?: ReactNode;
}

/**
 * Set on jumps that originate from flashcard review: the reader shows a
 * "back to flashcard" return affordance and the origin review tab is shielded
 * from resident-cap eviction for the duration of the round trip.
 */
export interface ReviewReturnContext {
  reviewReturn: boolean;
  originTabId?: string;
}

/** Fresh id per navigation — repeated jumps to the same document re-trigger. */
function makeJumpRequestId(hasJump: boolean): string | undefined {
  if (!hasJump) return undefined;
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** FileType-driven tab icon, matching the command palette's choices. */
function fileTypeIcon(fileType: Document["fileType"]) {
  switch (fileType) {
    case "pdf":
      return createElement(TextT, { className: "w-4 h-4 text-red-500" });
    case "epub":
      return createElement(BookOpen, { className: "w-4 h-4 text-blue-500" });
    case "youtube":
      return createElement(YoutubeLogo, { className: "w-4 h-4 text-red-600" });
    case "image":
      return createElement(ImageSquare, { className: "w-4 h-4 text-rose-500" });
    default:
      return createElement(TextT, { className: "w-4 h-4 text-muted-foreground" });
  }
}

function buildTabPayload(
  doc: Document,
  options: OpenDocumentAtLocationOptions,
  jumpRequestId: string | undefined,
  returnContext?: ReviewReturnContext
) {
  return {
    title: options.titleOverride ?? doc.title,
    icon: options.iconOverride ?? fileTypeIcon(doc.fileType),
    type: "document-viewer" as const,
    content: DocumentViewer,
    closable: true,
    data: {
      documentId: doc.id,
      highlightQuery: options.highlightQuery,
      initialJump: options.initialJump,
      jumpRequestId,
      autoPlay:
        options.autoPlay ??
        (options.initialJump?.kind === "youtube" ||
          options.initialJump?.kind === "audio" ||
          options.initialJump?.kind === "video"),
      ...(options.openedFrom ? { openedFrom: options.openedFrom } : {}),
      ...(options.listenToEdition ? { listenToEdition: true } : {}),
      ...(options.focusedExtractId ? { focusedExtractId: options.focusedExtractId } : {}),
      ...(options.focusedVideoExtractId ? { focusedVideoExtractId: options.focusedVideoExtractId } : {}),
      ...(options.hideRatingOrbs ? { hideRatingOrbs: true } : {}),
      ...(returnContext?.reviewReturn ? { reviewReturn: true, originTabId: returnContext.originTabId } : {}),
    },
  };
}

/**
 * Open (or reuse) a `document-viewer` tab for `documentId`, optionally jumping
 * to `options.initialJump` with `options.highlightQuery` applied.
 *
 * Reuse-and-retarget: when a tab for the same document already exists, it is
 * re-targeted (fresh `jumpRequestId` re-triggers the jump/highlight via the
 * tab-data memo) and focused instead of duplicating the document across tabs.
 * `returnContext` marks jumps that originated from flashcard review so the
 * reader can offer the way back.
 */
export async function openDocumentAtLocation(
  documentId: string,
  options: OpenDocumentAtLocationOptions,
  addTab: TabsState["addTab"],
  returnContext?: ReviewReturnContext
): Promise<boolean> {
  let doc = options.resolvedDocument?.id === documentId
    ? options.resolvedDocument
    : useDocumentStore.getState().documents.find((d) => d.id === documentId);
  if (!doc || (options.ensureExists && doc !== options.resolvedDocument)) {
    try { doc = (await getDocument(documentId)) ?? undefined; } catch { return false; }
  }
  if (!doc || options.signal?.aborted) return false;
  // Record the opening for the palette's "Open recent document" (collection
  // keyed). This is the canonical document-open boundary; mere palette
  // previews never call this helper, so a preview cannot fake reading history.
  recordRecentOpen(doc.id, {
    collectionId: doc.collectionId,
    title: doc.title,
    fileType: doc.fileType,
  });
  const jumpRequestId = makeJumpRequestId(Boolean(options.initialJump));

  // Prefer re-targeting an existing tab for this document over stacking a
  // duplicate (e.g. repeated jumps to a book already open behind review).
  const workspace = useTabsStore.getState().getWorkspaceTabs();
  const existing = workspace.find(
    (entry) => entry.tab.type === "document-viewer" && entry.tab.data?.documentId === documentId
  );
  if (existing) {
    useTabsStore
      .getState()
      .updateTab(existing.tab.id, {
        data: buildTabPayload(doc, options, jumpRequestId, returnContext).data,
      });
    if (existing.paneId) {
      useTabsStore.getState().setActiveTab(existing.paneId, existing.tab.id);
    }
    options.onOpened?.(existing.tab.id);
    return true;
  }
  const tabId = addTab(buildTabPayload(doc, options, jumpRequestId, returnContext), options.paneId);
  options.onOpened?.(tabId);
  return true;
}
