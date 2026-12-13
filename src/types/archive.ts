import type { VideoExtractLifecycleArchive } from "../api/video-extracts";

export type CollectionExportScope = "current" | "all";

export interface CollectionArchiveManifest {
  /** `plethora-collection-export` is current; `incrementum-collection-export`
 * is the legacy marker and stays importable forever. */
  archiveType: "plethora-collection-export" | "incrementum-collection-export" | "plethora-collection-export-v2";
  version: "1.0" | "2.0";
  exportedAt: string;
  scope: CollectionExportScope;
  collectionId?: string | null;
  collectionName?: string | null;
}

export interface ArchiveFileEntry {
  documentId: string;
  filename: string;
  contentType?: string;
  zipPath: string;
  size: number;
}

export interface CollectionArchivePayload {
  videoLifecycle?: VideoExtractLifecycleArchive;
  documents: unknown[];
  extracts: unknown[];
  learningItems: unknown[];
  files: ArchiveFileEntry[];
  collections: {
    collections: unknown[];
    activeCollectionId: string | null;
    documentAssignments: Record<string, string>;
  };
  settings: Record<string, unknown> | null;
  localStorage: Record<string, string>;
  reviewSessions?: unknown[];
  reviewResults?: unknown[];
  categories?: unknown[];
  readingContinuationV2?: unknown;
}

export interface ParsedCollectionArchive {
  manifest: CollectionArchiveManifest;
  payload: CollectionArchivePayload;
  files: Array<{
    entry: ArchiveFileEntry;
    blob: Blob;
  }>;
}
