/**
 * Tauri API wrapper for document commands
 */

import { invokeCommand, isTauri, isNativeMobile, openFilePicker as tauriOpenFilePicker, openFolderPicker as tauriOpenFolderPicker } from "../lib/tauri";
import { browserInvoke } from "../lib/browser-backend";
import { serializeViewState } from "../lib/readerPosition";
import { Document } from "../types/document";
import type { BulkOperationResult } from "./extract-bulk";
import type { ViewState } from "../types/readerPosition";
import { extractYouTubeVideoId } from "../utils/youtubeEmbed";
import { normalizeDocumentPrivacy } from "../lib/documentPrivacy";
import { READING_LIBRARY_CHANGED } from "../lib/readingContinuation/events";

/** Thin alias so the dedupe intent reads clearly at the call site. */
const extractYouTubeVideoIdFromUrl = extractYouTubeVideoId;

/**
 * Check if running in web mode (not Tauri)
 */
function isWebMode(): boolean {
  // Tauri v2 does not reliably define `window.__TAURI__` in all contexts.
  return !isTauri();
}

/**
 * Type guard for the persisted normalized X thread model (`structuredContent`
 * on X thread documents). The Rust side stores the full `TwitterThread` JSON
 * in `structured_content`; `mapDocument` restores it into `metadata.xThread`
 * so the native viewer and post-boundary AI context survive restarts.
 */
export function isTwitterThreadShape(value: unknown): value is import("../types/document").TwitterThread {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.rootId === "string" &&
    typeof v.rootUrl === "string" &&
    Array.isArray(v.posts) &&
    typeof v.author === "object" &&
    v.author !== null &&
    typeof (v.author as Record<string, unknown>).screenName === "string"
  );
}

export function mapDocument(doc: Document | null): Document | null {
  if (!doc) return null;
  const metadata = doc.metadata ? { ...doc.metadata } : undefined;
  // Restore the normalized thread model from persisted structured content so
  // `metadata.xThread` (viewer + AI context) survives app restarts.
  if (metadata && !metadata.xThread && isTwitterThreadShape(metadata.structuredContent)) {
    metadata.xThread = metadata.structuredContent;
  }
  return normalizeDocumentPrivacy({
    ...doc,
    fileId: doc.metadata?.fileId || doc.fileId,
    metadata,
  });
}

export function mapDocuments(docs: Document[]): Document[] {
  if (!docs || !Array.isArray(docs)) return [];
  return docs.map((d) => mapDocument(d)).filter((d): d is Document => d !== null);
}

export async function getDocuments(collectionId?: string, captureSource?: "browser-extension" | "share-target"): Promise<Document[]> {
  const args = { collectionId: collectionId ?? null, ...(captureSource ? { captureSource } : {}) };
  const result = isWebMode()
    ? await browserInvoke<Document[]>("get_documents", args)
    : await invokeCommand<Document[]>("get_documents", args);
  return mapDocuments(result);
}

/** Merge a small metadata patch without replacing document content or stale fields. */
export async function mergeDocumentMetadata(
  id: string,
  updates: Partial<NonNullable<Document["metadata"]>>,
): Promise<void> {
  if (isWebMode()) {
    await browserInvoke<void>("merge_document_metadata", { id, updates });
  } else {
    await invokeCommand<void>("merge_document_metadata", { id, updates });
  }
}

export async function getDocument(id: string): Promise<Document | null> {
  const result = isWebMode()
    ? await browserInvoke<Document | null>("get_document", { id })
    : await invokeCommand<Document | null>("get_document", { id });
  return mapDocument(result);
}

export async function resolveDocumentCover(id: string): Promise<Document | null> {
  const result = isWebMode()
    ? await browserInvoke<Document | null>("resolve_document_cover", { id })
    : await invokeCommand<Document | null>("resolve_document_cover", { id });
  return mapDocument(result);
}

/**
 * Persist a rendered PDF cover (a JPEG data URL) for a document. Used by the
 * frontend PDF-cover renderer after it rasterizes page 1 via `pdfjs-dist`:
 * the result is cached in `cover_image_url` with `cover_image_source =
 * "rendered"` so it is not re-rendered on later grid loads.
 *
 * Tauri-only — the render path uses the native range transport, so it is not
 * available in browser/PWA mode.
 */
export async function setDocumentCover(
  id: string,
  coverImageUrl: string | null,
): Promise<Document | null> {
  const result = await invokeCommand<Document | null>("set_document_cover", {
    id,
    coverImageUrl,
  });
  return mapDocument(result);
}

export async function createDocument(
  title: string,
  filePath: string,
  fileType: string,
  collectionId?: string
): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("create_document", {
        title,
        filePath,
        fileType,
        collectionId: collectionId ?? null,
      })
    : await invokeCommand<Document>("create_document", {
        title,
        filePath,
        fileType,
        collectionId: collectionId ?? null,
      });
  return mapDocument(result) as Document;
}

export async function updateDocument(
  id: string,
  updates: Document
): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("update_document", { id, updates })
    : await invokeCommand<Document>("update_document", { id, updates });
  return mapDocument(result) as Document;
}

/** Explicit privacy changes require the last durable version, even in web mode. */
export async function setDocumentPrivacy(
  id: string,
  policy: { isLocalOnly: boolean; isAiExcluded: boolean; expectedVersion: number },
): Promise<Document> {
  const args = { id, ...policy };
  const result = isWebMode()
    ? await browserInvoke<Document>("set_document_privacy", args)
    : await invokeCommand<Document>("set_document_privacy", args);
  return mapDocument(result) as Document;
}

/** Explicitly clear a document's category (empty string in updateDocument means "not provided"). */
export async function clearDocumentCategory(id: string): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("clear_document_category", { id })
    : await invokeCommand<Document>("clear_document_category", { id });
  return mapDocument(result) as Document;
}

export async function updateDocumentContent(
  id: string,
  content: string
): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("update_document_content", { id, content })
    : await invokeCommand<Document>("update_document_content", { id, content });
  return mapDocument(result) as Document;
}

export async function updateDocumentPriority(
  id: string,
  rating: number,
  slider: number
): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("update_document_priority", { id, rating, slider })
    : await invokeCommand<Document>("update_document_priority", { id, rating, slider });
  return mapDocument(result) as Document;
}

/**
 * Set the same continuous 0-100 priority on multiple documents. The backend
 * derives the rating and score from the slider via the canonical formula, so a
 * bulk set is consistent with a single-doc `updateDocumentPriority`.
 *
 * Only `slider` is taken as input: it is the authoritative priority value.
 * `rating` is accepted by the single-doc command purely for legacy callers and
 * is otherwise derived server-side.
 */
export async function bulkSetDocumentPriority(
  documentIds: string[],
  slider: number
): Promise<BulkOperationResult> {
  if (isWebMode()) {
    return browserInvoke<BulkOperationResult>("bulk_set_document_priority", {
      documentIds,
      slider,
    });
  }
  return invokeCommand<BulkOperationResult>("bulk_set_document_priority", {
    documentIds,
    slider,
  });
}

export async function dismissDocument(
  id: string,
  dismissed: boolean
): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("dismiss_document", { id, dismissed })
    : await invokeCommand<Document>("dismiss_document", { id, dismissed });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(READING_LIBRARY_CHANGED));
  }
  return mapDocument(result) as Document;
}

/**
 * Archive / unarchive a document.
 *
 * Deliberately not `updateDocument`: the `update_document` command
 * deserializes `updates` into a whole `Document`, so a single-flag payload
 * like `{ isArchived: true }` is rejected with
 * `invalid args 'updates' ... missing field 'id'` before the command runs.
 */
export async function archiveDocument(
  id: string,
  archived: boolean
): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("archive_document", { id, archived })
    : await invokeCommand<Document>("archive_document", { id, archived });
  return mapDocument(result) as Document;
}

export async function deleteDocument(id: string): Promise<void> {
  const { notifyAudioSourceDeleting } = await import("../services/audio/audioDeletionHook");
  await notifyAudioSourceDeleting((key, item) => key.sourceId === id || item?.documentId === id);
  if (isWebMode()) {
    await browserInvoke("delete_document", { id });
  } else {
    await invokeCommand("delete_document", { id });
  }
}

/**
 * Delete multiple documents in a single batched call.
 * Returns succeeded/failed/errors so partial failures can be surfaced.
 */
export async function bulkDeleteDocuments(documentIds: string[]): Promise<BulkOperationResult> {
  if (documentIds.length > 0) {
    const idSet = new Set(documentIds);
    const { notifyAudioSourceDeleting } = await import("../services/audio/audioDeletionHook");
    await notifyAudioSourceDeleting(
      (key, item) => idSet.has(key.sourceId) || (item?.documentId ? idSet.has(item.documentId) : false),
    );
  }
  if (isWebMode()) {
    return await browserInvoke<BulkOperationResult>("bulk_delete_documents", { documentIds });
  }
  return await invokeCommand<BulkOperationResult>("bulk_delete_documents", { documentIds });
}

/**
 * Reassign documents to a collection.
 *
 * `updateDocument` cannot do this: the backend's UPDATE deliberately omits
 * `collection_id` so partial updates can't move a document by accident.
 * Returns succeeded/failed/errors so partial failures can be surfaced.
 */
export async function bulkMoveDocumentsToCollection(
  documentIds: string[],
  collectionId: string,
): Promise<BulkOperationResult> {
  const args = { documentIds, collectionId };
  if (isWebMode()) {
    return await browserInvoke<BulkOperationResult>("bulk_move_documents_to_collection", args);
  }
  return await invokeCommand<BulkOperationResult>("bulk_move_documents_to_collection", args);
}

export async function importDocument(filePath: string, collectionId?: string): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("import_document", { filePath, collectionId: collectionId ?? null })
    : await invokeCommand<Document>("import_document", { filePath, collectionId: collectionId ?? null });
  return mapDocument(result) as Document;
}

export async function importDocuments(filePaths: string[], collectionId?: string): Promise<Document[]> {
  const result = isWebMode()
    ? await browserInvoke<Document[]>("import_documents", { filePaths, collectionId: collectionId ?? null })
    : await invokeCommand<Document[]>("import_documents", { filePaths, collectionId: collectionId ?? null });
  return mapDocuments(result);
}

/**
 * Import a file as one or more documents. The only current multi-document
 * source is a Kindle `My Clippings.txt`, which yields one Document per book.
 * For non-Kindle files this returns a single-element array (delegating to the
 * standard `import_document` path on the backend).
 *
 * Used by code paths that need the full per-book document set after a Kindle
 * import (the dialog itself uses the dedicated `import_kindle_clippings_file`
 * command which has a richer result struct).
 */
export async function importDocumentMulti(
  filePath: string,
  collectionId?: string,
): Promise<Document[]> {
  const result = isWebMode()
    ? await browserInvoke<Document[]>("import_document_multi", {
        filePath,
        collectionId: collectionId ?? null,
      })
    : await invokeCommand<Document[]>("import_document_multi", {
        filePath,
        collectionId: collectionId ?? null,
      });
  return mapDocuments(result);
}

export async function importPdfHighlightsAsExtracts(documentId: string): Promise<number> {
  return await invokeCommand<number>("import_pdf_highlights_as_extracts", {
    documentId,
    document_id: documentId,
  });
}

/**
 * Import a document from raw file bytes (mobile path). On Android/iOS the
 * WebView file picker yields content:// URIs unreadable as filesystem paths,
 * so the frontend reads the File's bytes and sends them here. The Rust command
 * stages the bytes to disk and reuses the normal extraction pipeline, so the
 * document lands in the same SQLite store as desktop imports.
 */
export async function importDocumentFromBytes(
  fileName: string,
  fileBytes: Uint8Array,
  collectionId?: string
): Promise<Document> {
  // Tauri IPC deserializes Vec<u8> from a JSON array of numbers. Pass a plain
  // array (not a Uint8Array/Buffer) so it round-trips cleanly.
  const result = await invokeCommand<Document>("import_document_from_bytes", {
    fileName,
    fileBytes: Array.from(fileBytes),
    collectionId: collectionId ?? null,
  });
  return mapDocument(result) as Document;
}

/**
 * Import a File (e.g. from the WebView <input type=file> on mobile) by streaming
 * it to the app's private storage in modest chunks, then importing the staged
 * path. This is the mobile-safe path for LARGE files (audiobooks can be hundreds
 * of MB): the Tauri IPC on Android is JSON-only, so passing the whole file as a
 * `Vec<u8>` (Array.from) hangs/OOMs on big files. Chunking keeps each JSON
 * payload small and bounded.
 *
 * `onProgress` receives the fraction complete (0–1) as bytes stream across.
 */
export async function importDocumentFromFileStreamed(
  file: File,
  collectionId?: string,
  onProgress?: (fraction: number) => void,
): Promise<Document> {
  const CHUNK_SIZE = 256 * 1024; // 256 KB per JSON IPC payload — fast & bounded.
  const stagedPath = await invokeCommand<string>("stage_import_file_start", {
    fileName: file.name,
  });

  const total = file.size;
  let written = 0;
  for (let offset = 0; offset < total; offset += CHUNK_SIZE) {
    const slice = file.slice(offset, Math.min(offset + CHUNK_SIZE, total));
    const buf = new Uint8Array(await slice.arrayBuffer());
    // Vec<u8> args cross IPC as a JSON number array (Tauri/serde requirement).
    // Each chunk is small enough that this is cheap.
    written = await invokeCommand<number>("append_import_file_chunk", {
      stagedPath,
      chunk: Array.from(buf),
    });
    if (onProgress && total > 0) onProgress(written / total);
  }

  // Now import the fully-staged file by path (the normal, non-bytes pipeline).
  const result = await invokeCommand<Document>("import_document", {
    filePath: stagedPath,
    collectionId: collectionId ?? null,
  });
  return mapDocument(result) as Document;
}

export interface PodcastImportResult {
  document: Document;
  transcript_segments: number;
}

export async function importPodcastAudioFile(
  filePath: string,
  title?: string,
  language?: string,
  modelId?: string,
  autoTranscribe?: boolean
): Promise<PodcastImportResult> {
  const result = await invokeCommand<PodcastImportResult>("import_podcast_audio_file", {
    filePath,
    title,
    language,
    modelId,
    autoTranscribe,
  });
  if (result && result.document) {
    result.document = mapDocument(result.document) as Document;
  }
  return result;
}

/**
 * Dev-only integrity trace for raw-byte IPC responses: length plus a head/tail
 * sample, cheap enough to leave on in dev builds. Used while QA-ing the
 * base64→ArrayBuffer IPC migration (optimize-performance-hotspots, task 4.5).
 */
function traceBinaryIpc(label: string, bytes: Uint8Array): Uint8Array {
  if (import.meta.env.DEV) {
    const head = Array.from(bytes.slice(0, 4));
    const tail = Array.from(bytes.slice(-4));
    console.debug(`[binary-ipc] ${label}: ${bytes.byteLength} bytes, head=[${head}], tail=[${tail}]`);
  }
  return bytes;
}

/**
 * Read document file contents as raw bytes.
 * Used for loading PDFs, EPUBs, etc. in the viewer.
 *
 * The Tauri command returns a binary IPC response (ArrayBuffer) — NOT base64.
 * Callers that need text should decode with TextDecoder; callers that need a
 * Blob can wrap the bytes directly.
 */
export async function readDocumentFile(filePath: string): Promise<Uint8Array> {
  if (isWebMode()) {
    return await browserInvoke<Uint8Array>("read_document_file", { filePath });
  }
  const buffer = await invokeCommand<ArrayBuffer>("read_document_file", { filePath });
  return traceBinaryIpc("read_document_file", new Uint8Array(buffer));
}

/**
 * Resolve a loopback HTTP URL that streams a `.epub` file with full byte-range
 * support, so epubjs/JSZip can fetch only the central directory and the spine
 * entries they need instead of materializing the whole file in webview memory.
 *
 * Replaces the previous whole-file `readDocumentFile` + `ePub(bytes.slice().buffer)`
 * path for EPUB display, which OOMed the webview for files above ~20–30 MB.
 * Design reference: openspec/changes/stream-epub-resources/design.md.
 *
 * The returned URL is only valid in the current app session and is scoped to
 * `app_data_dir` / `app_cache_dir` on the backend.
 */
export async function getEpubStreamUrl(filePath: string): Promise<string> {
  if (isWebMode()) {
    // Web builds have no backend media server; callers should fall back to
    // reading bytes directly. This wrapper is a no-op there.
    throw new Error("getEpubStreamUrl is not available in web mode");
  }
  return await invokeCommand<string>("get_epub_stream_url", { filePath });
}

export interface PdfDocumentSourceInfo {
  documentId: string;
  size: number;
  identity: string;
  fingerprint: string;
  maxChunkSize: number;
}

/** Resolve an imported PDF to an authorized, immutable native byte source. */
export async function getPdfDocumentSourceInfo(documentId: string): Promise<PdfDocumentSourceInfo> {
  return await invokeCommand<PdfDocumentSourceInfo>("get_pdf_document_source_info", { documentId });
}

/**
 * Read one bounded range from an authorized imported PDF.
 *
 * Returns the raw bytes of the range (binary IPC response). The old JSON
 * envelope (`{ offset, bytes: number[], identity, eof }`) is gone: `offset`
 * echoes the request, EOF is derivable (`result.byteLength < length` — total
 * size is known from `getPdfDocumentSourceInfo`), and an identity mismatch
 * rejects with the `pdf_source_changed` error instead of echoing identity.
 */
export async function readPdfDocumentRange(
  documentId: string,
  offset: number,
  length: number,
  expectedIdentity: string
): Promise<Uint8Array> {
  const buffer = await invokeCommand<ArrayBuffer>("read_pdf_document_range", {
    documentId,
    offset,
    length,
    expectedIdentity,
  });
  return traceBinaryIpc("read_pdf_document_range", new Uint8Array(buffer));
}

export async function getPdfReflowCachePage<T>(options: {
  documentId: string;
  sourceIdentity: string;
  schemaVersion: number;
  engineVersion: string;
  pageNumber: number;
}): Promise<T | null> {
  return await invokeCommand<T | null>("get_pdf_reflow_cache_page", options);
}

export async function putPdfReflowCachePage<T>(options: {
  documentId: string;
  sourceIdentity: string;
  schemaVersion: number;
  engineVersion: string;
  pageNumber: number;
  page: T;
}): Promise<void> {
  return await invokeCommand<void>("put_pdf_reflow_cache_page", options as Record<string, unknown>);
}

export async function deletePdfReflowCache(documentId: string): Promise<void> {
  return await invokeCommand<void>("delete_pdf_reflow_cache", { documentId });
}

/**
 * Extract text content from a document (for documents without content)
 * Returns the extracted text and whether it was newly extracted
 */
export async function extractDocumentText(id: string): Promise<{ content: string; extracted: boolean }> {
  if (isWebMode()) {
    return await browserInvoke<{ content: string; extracted: boolean }>("extract_document_text", { id });
  }
  return await invokeCommand<{ content: string; extracted: boolean }>("extract_document_text", { id });
}

/**
 * Open file picker dialog for selecting documents to import
 */
export async function openFilePicker(options?: {
  title?: string;
  multiple?: boolean;
  filters?: Array<{ name: string; extensions: readonly string[] }>;
}): Promise<string[] | null> {
  return await tauriOpenFilePicker({
    ...options,
    filters: options?.filters ?? [
      {
        name: "Supported Documents",
        extensions: [
          "pdf",
          "epub",
          "md",
          "markdown",
          "txt",
          "text",
          "html",
          "htm",
          "docx",
          "pptx",
          "odt",
          "rtf",
          "csv",
          "json",
          "mp3",
          "wav",
          "m4a",
          "m4b",
          "aac",
          "ogg",
          "flac",
          "opus",
          "wma",
          "aiff",
          "mp4",
          "webm",
          "mov",
          "mkv",
          "avi",
          "m4v",
          "png",
          "jpg",
          "jpeg",
          "webp",
          "gif",
          "bmp",
          "svg",
          "avif",
          "heic",
          "heif",
          "tiff",
          "tif",
        ],
      },
      {
        name: "PDF",
        extensions: ["pdf"],
      },
      {
        name: "EPUB",
        extensions: ["epub"],
      },
      {
        name: "Markdown",
        extensions: ["md", "markdown"],
      },
      {
        name: "HTML",
        extensions: ["html", "htm"],
      },
    ],
  });
}

/**
 * Open folder picker dialog for bulk import
 */
export async function openFolderPicker(options?: {
  title?: string;
}): Promise<string | null> {
  return await tauriOpenFolderPicker(options);
}

/**
 * A file staged by the folder-import plugin: a readable copy (real path on
 * desktop, staged into app-private storage on mobile) plus its path relative
 * to the picked folder root.
 */
export interface StagedFolderFile {
  /** Absolute filesystem path to a readable copy of the file. */
  path: string;
  /** Path relative to the picked folder root (e.g. "Sci-Fi/Dune.epub"). */
  relativePath: string;
  /** Bare file name (e.g. "Dune.epub"). */
  fileName: string;
}

/**
 * Pick a folder and return every supported file inside it (recursively,
 * including subdirectories).
 *
 * On desktop this opens a native folder dialog and walks the tree; on Android
 * it uses the Storage Access Framework (ACTION_OPEN_DOCUMENT_TREE) and on iOS a
 * UIDocumentPickerViewController in folder mode. On mobile the chosen files are
 * staged into app-private storage first, so the returned paths are readable by
 * the path-based `importDocument` pipeline.
 *
 * Returns an empty array if the user cancels or the folder has no supported files.
 *
 * Uses the in-repo `plethora-folder-import` Tauri plugin. In browser/PWA
 * mode (no Tauri backend) this is unavailable and resolves to an empty array.
 */
export async function pickFolderDocuments(
  extensions?: readonly string[]
): Promise<StagedFolderFile[]> {
  if (isWebMode()) {
    // Folder import requires the native plugin (SAF / document picker / dialog),
    // which is absent in pure browser/PWA mode.
    return [];
  }
  return await invokeCommand<StagedFolderFile[]>(
    "plugin:plethora-folder-import|pick_folder_documents",
    { extensions: extensions ?? null }
  );
}

/**
 * Pick one or more FILES (mobile only) via the folder-import plugin's native
 * Storage Access Framework picker (ACTION_OPEN_DOCUMENT). Each picked file is
 * copied into app-private storage in native Kotlin — no bytes cross the
 * JSON-only Tauri IPC — so this works instantly for large files (audiobooks,
 * videos) and returns readable filesystem paths ready for the path-based
 * `importDocument` pipeline. This is the mobile equivalent of `openFilePicker`
 * but with the native fast-copy path.
 *
 * Returns an empty array in pure browser/PWA or if the user cancels.
 */
export async function pickFilesMobile(
  options?: { multiple?: boolean; extensions?: readonly string[] }
): Promise<StagedFolderFile[]> {
  if (isWebMode()) {
    return [];
  }
  return await invokeCommand<StagedFolderFile[]>(
    "plugin:plethora-folder-import|pick_files",
    {
      extensions: options?.extensions ?? null,
      multiple: options?.multiple ?? false,
    }
  );
}

/**
 * Result from fetching URL content
 */
export interface FetchedUrlContent {
  file_path: string;
  file_name: string;
  content_type: string;
  // Article-pipeline fields (overhaul-web-article-import): final redirect-
  // resolved URL, HTTP status, header content type, redirect hop count.
  final_url?: string;
  status?: number;
  header_content_type?: string;
  redirect_hops?: number;
  // Optional properties for rich content previews
  title?: string;
  author?: string;
  text?: string;
  html?: string;
  excerpt?: string;
}

/**
 * Fetch content from a URL and save it to a temporary location
 * Used for Arxiv PDF downloads and URL-based imports
 */
export async function fetchUrlContent(url: string): Promise<FetchedUrlContent> {
  if (isWebMode()) {
    return await browserInvoke<FetchedUrlContent>("fetch_url_content", { url });
  }
  return await invokeCommand<FetchedUrlContent>("fetch_url_content", { url });
}

/**
 * Import a YouTube video as a document.
 *
 * Save a URL and optional title without obtaining audio, video or captions.
 */
export async function importYouTubeVideo(url: string, collectionId?: string): Promise<Document> {
  // Dedupe by video id: re-importing the same YouTube URL used to create a new
  // doc row each time (new id), and every copy synced to other devices —
  // producing the "4 duplicates" explosion on the phone. If a youtube doc with
  // this video id already exists, return it instead of creating a duplicate.
  // Matches the check in useURLMetadata, but enforced at the import source so
  // every entry point is covered.
  const vidId = extractYouTubeVideoIdFromUrl(url);
  if (vidId) {
    try {
      const existing = (await getDocuments()).find(
        (d) => d && d.fileType === "youtube" && typeof d.filePath === "string" && d.filePath.includes(vidId),
      );
      if (existing) return existing;
    } catch {
      // Non-fatal: fall through to normal import if the lookup fails.
    }
  }

  if (isNativeMobile()) {
    // Resolve a title via oEmbed (best-effort; thumbnail comes from the viewer).
    let title = `YouTube: ${url}`;
    try {
      const resp = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
      );
      if (resp.ok) {
        const data = await resp.json();
        if (data?.title) title = data.title;
      }
    } catch {
      // oEmbed is best-effort; keep the URL-based fallback title.
    }
    return await invokeCommand<Document>("create_document", {
      title,
      filePath: url,
      fileType: "youtube",
      collectionId: collectionId ?? null,
    });
  }
  if (isWebMode()) {
    return await browserInvoke<Document>("import_youtube_video", { url, collectionId: collectionId ?? null });
  }
  const doc = await invokeCommand<Document>("import_youtube_video", { url, collectionId: collectionId ?? null });
  return doc;
}

/**
 * Metadata for a Twitter/X post containing a video.
 * Tauri-only: returned by `get_twitter_video_info` / `import_twitter_video`.
 */
export interface TwitterVideoInfo {
  tweetId: string;
  statusUrl: string;
  title: string;
  author: string;
  thumbnailUrl?: string | null;
  durationSecs?: number | null;
  mp4Url: string;
}

export type {
  TwitterAuthor,
  TwitterMedia,
  TwitterQuotedPost,
  TwitterPost,
  TwitterThread,
} from "../types/document";

/**
 * Resolve a Twitter/X video URL to its metadata (no download). Tauri-only.
 */
export async function fetchTwitterVideoInfo(url: string): Promise<TwitterVideoInfo> {
  return await invokeCommand<TwitterVideoInfo>("get_twitter_video_info", { url });
}

/**
 * Resolve an X/Twitter post or thread URL to its parsed thread structure. Tauri-only.
 */
export async function fetchTwitterThread(url: string): Promise<import("../types/document").TwitterThread> {
  return await invokeCommand<import("../types/document").TwitterThread>("get_twitter_thread", { url });
}

/**
 * Enrich a normalized X thread in the background: per-post GraphQL/syndication
 * merge (timestamps, engagement, video URLs, avatars, quoted posts). Tauri-only.
 * Per-post failures are skipped server-side — the thread is never lost.
 */
export async function enrichTwitterThread(
  thread: import("../types/document").TwitterThread
): Promise<import("../types/document").TwitterThread> {
  return await invokeCommand<import("../types/document").TwitterThread>("enrich_twitter_thread", { thread });
}

export interface CachedTwitterVideo {
  localPath: string;
  streamUrl: string;
}

/**
 * Download (if not already cached) an allow-listed `video.twimg.com` MP4
 * into the app's videos directory and return its local path + loopback
 * `media_server` stream URL. Tauri-only.
 */
export async function cacheTwitterVideo(
  mp4Url: string,
  postId: string
): Promise<CachedTwitterVideo> {
  return await invokeCommand<CachedTwitterVideo>("cache_twitter_video", {
    mp4Url,
    postId,
  });
}

/**
 * Import a Twitter/X video: downloads the best MP4 and creates a Video document.
 * Tauri-only — throws when invoked outside the desktop app.
 */
export async function importTwitterVideo(url: string, collectionId?: string): Promise<Document> {
  const doc = await invokeCommand<Document>("import_twitter_video", { url, collectionId: collectionId ?? null });
  return doc;
}

/**
 * Import an X/Twitter post or thread as an HTML document.
 * Tauri-only. When `thread` is provided (already fetched by the caller), the
 * backend reuses it instead of re-running the ThreadReaderApp pipeline, so a
 * single open performs one ping + one page fetch.
 */
export async function importTwitterThread(
  url: string,
  collectionId?: string,
  thread?: import("../types/document").TwitterThread | null
): Promise<Document> {
  const doc = await invokeCommand<Document>("import_twitter_thread", {
    url,
    collectionId: collectionId ?? null,
    thread: thread ?? null,
  });
  return mapDocument(doc) as Document;
}

/**
 * Unified getDocument function that works in both Tauri and web mode
 */
export async function getDocumentAuto(id: string): Promise<any | null> {
  if (isWebMode()) {
    return await browserInvoke<Document | null>("get_document", { id });
  }
  return await invokeCommand<Document | null>("get_document", { id });
}

/**
 * Unified updateDocumentProgress function that works in both Tauri and web mode
 */
export async function updateDocumentProgressAuto(
  id: string,
  currentPage?: number | null,
  currentScrollPercent?: number | null,
  currentCfi?: string | null,
  currentViewState?: ViewState | string | null
): Promise<any> {
  try {
    const viewStatePayload = serializeViewState(currentViewState);

    if (isWebMode()) {
      return await browserInvoke<Document>("update_document_progress", {
        id,
        current_page: currentPage ?? null,
        current_scroll_percent: currentScrollPercent ?? null,
        current_cfi: currentCfi ?? null,
        current_view_state: viewStatePayload,
      });
    }

    // Tauri invoke expects camelCase for snake_case Rust parameters.
    const updated = await invokeCommand<Document>("update_document_progress", {
      id,
      currentPage: currentPage ?? null,
      currentScrollPercent: currentScrollPercent ?? null,
      currentCfi: currentCfi ?? null,
      currentViewState: viewStatePayload,
    });

    return updated;
  } catch (error) {
    // Non-critical — scroll/page position save can fail (e.g. disk I/O on Pi)
    // without affecting the user experience. Log but don't surface.
    console.warn("[Document] updateDocumentProgress failed (non-critical):", error);
  }
}

/**
 * Result from PDF to HTML conversion
 */
export interface PdfToHtmlResult {
  /** The generated HTML content */
  html_content: string;
  /** Path where the HTML file was saved (if save_to_file was true) */
  saved_path: string | null;
  /** The original PDF filename */
  original_filename: string;
}

/**
 * Convert a PDF file to HTML format for better text selection and extraction
 * @param filePath Path to the PDF file
 * @param saveToFile Whether to save the HTML to a file
 * @param outputPath Custom output path (optional, defaults to same directory as PDF)
 */
export async function convertPdfToHtml(
  filePath: string,
  saveToFile?: boolean,
  outputPath?: string
): Promise<PdfToHtmlResult> {
  if (isWebMode()) {
    return await browserInvoke<PdfToHtmlResult>("convert_pdf_to_html", {
      file_path: filePath,
      save_to_file: saveToFile,
      output_path: outputPath,
    });
  }
  return await invokeCommand<PdfToHtmlResult>("convert_pdf_to_html", {
    file_path: filePath,
    save_to_file: saveToFile,
    output_path: outputPath,
  });
}

/**
 * Convert a PDF document by ID to HTML format
 * @param id Document ID
 * @param saveToFile Whether to save the HTML to a file
 * @param outputPath Custom output path (optional)
 */
export async function convertDocumentPdfToHtml(
  id: string,
  saveToFile?: boolean,
  outputPath?: string
): Promise<PdfToHtmlResult> {
  if (isWebMode()) {
    return await browserInvoke<PdfToHtmlResult>("convert_document_pdf_to_html", {
      id,
      save_to_file: saveToFile,
      output_path: outputPath,
    });
  }
  return await invokeCommand<PdfToHtmlResult>("convert_document_pdf_to_html", {
    id,
    save_to_file: saveToFile,
    output_path: outputPath,
  });
}

/**
 * Store a bundle image for a document
 * In Tauri: copies the image to the document's bundle directory
 * In browser: stores in IndexedDB
 */
export async function storeBundleImage(
  docId: string,
  imageName: string,
  imageData: string // base64 encoded
): Promise<void> {
  if (isWebMode()) {
    // Convert base64 to blob and store in IndexedDB
    const response = await fetch(`data:application/octet-stream;base64,${imageData}`);
    const blob = await response.blob();
    const { storeImage } = await import("../lib/bundleImageStore");
    await storeImage(docId, imageName, blob);
    return;
  }
  return await invokeCommand<void>("store_bundle_image", {
    docId,
    imageName,
    imageData,
  });
}

/**
 * Get a bundle image for a document
 * Returns base64 encoded image data
 */
export async function getBundleImage(
  docId: string,
  imageName: string
): Promise<string | null> {
  if (isWebMode()) {
    const { getImage } = await import("../lib/bundleImageStore");
    const blob = await getImage(docId, imageName);
    if (!blob) return null;

    // Convert blob to base64
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        const commaIndex = base64.indexOf(",");
        resolve(commaIndex >= 0 ? base64.slice(commaIndex + 1) : base64);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }
  return await invokeCommand<string | null>("get_bundle_image", { docId, imageName });
}

/**
 * Get a bundle image URL for display
 * In Tauri: returns a special protocol URL
 * In browser: creates a blob URL
 */
export async function getBundleImageUrl(
  docId: string,
  imageName: string
): Promise<string | null> {
  if (isWebMode()) {
    const { getImageUrl } = await import("../lib/bundleImageStore");
    return await getImageUrl(docId, imageName);
  }
  // In Tauri, return the API path that will be handled by the backend
  return `/api/documents/${docId}/images/${encodeURIComponent(imageName)}`;
}

/**
 * Delete all bundle images for a document
 */
export async function deleteBundleImages(docId: string): Promise<void> {
  if (isWebMode()) {
    const { deleteBundleImages: deleteImages } = await import("../lib/bundleImageStore");
    await deleteImages(docId);
    return;
  }
  return await invokeCommand<void>("delete_bundle_images", { docId });
}

// ──────────────────────────────────────────────────────────────────────────
// Web Article Import Pipeline backend calls (overhaul-web-article-import)
// ──────────────────────────────────────────────────────────────────────────

/** Raw-source snapshot outcome from `store_source_snapshot`. */
export interface SourceSnapshotResult {
  stored: boolean;
  skippedReason?: string | null;
  path?: string | null;
  sha256?: string | null;
  rawBytes?: number | null;
  gzipBytes?: number | null;
}

/** Gzip the fetched raw HTML (read server-side from the temp file) into
 * `{app_data}/source-snapshots/{id}.html.gz`. Non-Tauri platforms skip. */
export async function storeSourceSnapshot(
  documentId: string,
  sourcePath: string
): Promise<SourceSnapshotResult | null> {
  // Desktop + Android go through the Rust command; browser/PWA has no
  // backend, so snapshots are skipped there (articles persist regardless).
  if (!isTauri()) return null;
  return await invokeCommand<SourceSnapshotResult>("store_source_snapshot", {
    documentId,
    sourcePath,
  });
}

/** Delete snapshots for specific documents (retention off / doc deleted). */
export async function deleteSourceSnapshots(documentIds: string[]): Promise<number> {
  if (!isTauri()) return 0;
  return await invokeCommand<number>("delete_source_snapshots", { documentIds });
}

/** Remove snapshots older than `maxAgeDays` (retention cleanup pass). */
export async function cleanupSourceSnapshots(maxAgeDays: number): Promise<number> {
  if (!isTauri()) return 0;
  return await invokeCommand<number>("cleanup_source_snapshots", { maxAgeDays });
}

/** Persist a pipeline-imported article (content + metadata + source_url +
 * cover) in one backend UPDATE. */
export async function updateWebArticle(
  id: string,
  content: string,
  metadata: Document["metadata"],
  sourceUrl?: string,
  coverImageUrl?: string
): Promise<Document> {
  const result = isWebMode()
    ? await browserInvoke<Document>("update_web_article", {
        id,
        content,
        metadata,
        sourceUrl: sourceUrl ?? null,
        coverImageUrl: coverImageUrl ?? null,
      })
    : await invokeCommand<Document>("update_web_article", {
        id,
        content,
        metadata,
        sourceUrl: sourceUrl ?? null,
        coverImageUrl: coverImageUrl ?? null,
      });
  return result as Document;
}

/** Canonical-URL dedupe lookup: earliest document id with this source_url. */
export async function findDocumentIdBySourceUrl(sourceUrl: string): Promise<string | null> {
  if (!isTauri()) return null;
  return await invokeCommand<string | null>("find_document_id_by_source_url", { sourceUrl });
}
