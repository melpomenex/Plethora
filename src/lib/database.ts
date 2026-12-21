/**
 * IndexedDB wrapper for browser-based storage
 * Mirrors the Rust Repository pattern for data consistency
 */

import { installReadingStores } from './readingContinuation/storage';
import { legacyFenceStores, rejectStaleDocumentMutation } from './readingContinuation/legacyFence';
import { v4 as uuidv4 } from 'uuid';
import type { PdfSelectionContext } from '../types/selection';
import { patchPdfAnnotation, type PdfAnnotationPatch } from './pdf/annotationModel';
import type { VideoExtract } from '../api/video-extracts';
import { isMarketingCaptureNamespace } from './marketingCapture/namespace';
import { DEFAULT_COLLECTION_ID } from '../types/collection';
import { installPwaProfileStores } from "./pwa/profileRepository";

// Database version - increment when schema changes
const DB_VERSION = 13;
const DEFAULT_DB_NAME = 'plethora';
// Legacy database name written by Incrementum releases. The one-shot
// migration below copies its contents into the new database on first run;
// the legacy database itself is NEVER deleted (rollback path).
const LEGACY_DB_NAME = 'plethora';
const DB_MIGRATION_FLAG = 'plethora.idb-library-migrated';

// Store names
const STORES = {
    documents: 'documents',
    extracts: 'extracts',
    learningItems: 'learning_items',
    files: 'files',
    syncState: 'sync_state',
    imageAssets: 'image_assets',
    podcastFeeds: 'podcast_feeds',
    podcastEpisodes: 'podcast_episodes',
    audioPlayback: 'audio_playback',
    videoExtracts: 'video_extracts',
    videoExtractReviewEvents: 'video_extract_review_events',
    queueExternalPriorities: 'queue_external_priorities',
} as const;

// Avoid storing extremely large document content in IndexedDB values.
const MAX_DOCUMENT_CONTENT_CHARS = 2_000_000;

let db: IDBDatabase | null = null;
const corruptedDocumentIds = new Set<string>();

// Singleton guard so concurrent first calls run the migration once.
let migrationPromise: Promise<void> | null = null;

/**
 * One-shot Incrementum → Plethora IndexedDB library migration (rebrand task
 * 3.3). Copies every record from the legacy `plethora` database into the
 * new `plethora` database before the app opens it.
 *
 * Safety rules (data-loss review):
 * - The legacy database is only READ; it is never modified or deleted.
 * - Records are copied only into EMPTY stores, so a partially-used Plethora
 *   database is never overwritten.
 * - The completion flag is written only after the copy finishes (or the
 *   legacy database is confirmed absent); failures leave the flag unset so
 *   the next boot retries.
 */
function configuredDatabaseName(): string {
    const requested = (globalThis as typeof globalThis & {
        __PLETHORA_CAPTURE_DATABASE__?: unknown;
    }).__PLETHORA_CAPTURE_DATABASE__;
    return isMarketingCaptureNamespace(requested) ? requested : DEFAULT_DB_NAME;
}

export function getActiveDatabaseName(): string {
    return configuredDatabaseName();
}

async function migrateLegacyLibraryDatabase(targetDatabaseName: string): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    try {
        if (localStorage.getItem(DB_MIGRATION_FLAG) === '1') return;
    } catch {
        return;
    }

    const enumerate = (indexedDB as unknown as {
        databases?: () => Promise<Array<{ name?: string }>>;
    }).databases;
    if (typeof enumerate === 'function') {
        try {
            const dbs = await enumerate();
            const names = new Set(dbs.map((d) => d.name));
            if (!names.has(LEGACY_DB_NAME)) {
                try { localStorage.setItem(DB_MIGRATION_FLAG, '1'); } catch { /* blocked */ }
                return;
            }
            if (names.has(targetDatabaseName)) {
                // A Plethora database already exists — never merge over it.
                try { localStorage.setItem(DB_MIGRATION_FLAG, '1'); } catch { /* blocked */ }
                return;
            }
        } catch {
            // Enumeration failed — fall through and try the copy; the
            // empty-store guard below keeps it safe either way.
        }
    }

    const openExisting = (name: string) =>
        new Promise<IDBDatabase | null>((resolve) => {
            const request = indexedDB.open(name);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => resolve(null); // absent (Firefox) or blocked
            request.onupgradeneeded = () => {
                // Chromium creates a v1 database when the name is absent;
                // that empty shell is useless — drop it again.
                const created = request.result;
                created.close();
                resolve(null);
                try { indexedDB.deleteDatabase(name); } catch { /* ignore */ }
            };
        });

    const legacy = await openExisting(LEGACY_DB_NAME);
    if (!legacy) {
        try { localStorage.setItem(DB_MIGRATION_FLAG, '1'); } catch { /* blocked */ }
        return;
    }

    try {
        // The schema at the legacy database's version defines which stores
        // exist; copy exactly those (all current stores use out-of-line
        // auto-increment-free keys, so getAll/getAllKeys round-trips).
        const storeNames = Array.from(legacy.objectStoreNames);
        for (const storeName of storeNames) {
            const readTx = legacy.transaction(storeName, 'readonly');
            const store = readTx.objectStore(storeName);
            const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
                const req = store.getAllKeys();
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            if (keys.length === 0) continue;
            const values = await new Promise<unknown[]>((resolve, reject) => {
                const req = store.getAll();
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });

            const writeTx = db!.transaction(storeName, 'readwrite');
            const target = writeTx.objectStore(storeName);
            const existing = await new Promise<number>((resolve, reject) => {
                const req = target.count();
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            if (existing > 0) {
                // Never overwrite existing Plethora data.
                continue;
            }
            await new Promise<void>((resolve, reject) => {
                // All current stores use in-line keys (keyPath 'id'/'key'),
                // so the value carries its own key.
                values.forEach((value) => target.put(value));
                writeTx.oncomplete = () => resolve();
                writeTx.onerror = () => reject(writeTx.error);
                writeTx.onabort = () => reject(writeTx.error);
            });
            console.info(
                `[brand-migration] copied ${keys.length} record(s) from legacy IndexedDB store "${storeName}"`
            );
        }
    } catch (err) {
        console.warn('[brand-migration] legacy IndexedDB copy incomplete; will retry next boot', err);
        legacy.close();
        return; // flag stays unset → retry next boot
    }
    legacy.close();
    try { localStorage.setItem(DB_MIGRATION_FLAG, '1'); } catch { /* blocked */ }
}

/**
 * One-time normalization for video extracts added in DB v9: infer explicit
 * queue membership from the legacy date signal and copy collection ownership
 * from the parent document. Existing values are never overwritten.
 */
function normalizeVideoExtractRowsForUpgrade(transaction: IDBTransaction | null): void {
    if (!transaction) return;
    const storeNames = transaction.objectStoreNames as unknown as { contains?: (name: string) => boolean };
    if (typeof storeNames.contains !== "function") return;
    if (!storeNames.contains(STORES.videoExtracts)) return;
    if (!storeNames.contains(STORES.documents)) return;
    const videos = transaction.objectStore(STORES.videoExtracts);
    const documents = transaction.objectStore(STORES.documents);
    const cursorRequest = videos.openCursor();
    cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        const value = cursor.value as Record<string, unknown>;
        const parentRequest = documents.get(String(value.document_id));
        parentRequest.onsuccess = () => {
            const parent = parentRequest.result as { collection_id?: string } | undefined;
            let changed = false;
            if (value.queue_status == null) {
                value.queue_status = value.next_review_date ? 'queued' : 'not_queued';
                changed = true;
            }
            if (!value.collection_id) {
                value.collection_id = parent?.collection_id || DEFAULT_COLLECTION_ID;
                changed = true;
            }
            if (changed) cursor.update(value);
            cursor.continue();
        };
        parentRequest.onerror = () => cursor.continue();
    };
}

/**
 * Open the IndexedDB database.
 * If the cached connection was closed by the browser (tab backgrounding,
 * memory pressure, versionchange), it transparently reconnects.
 */
export async function openDatabase(): Promise<IDBDatabase> {
    const databaseName = configuredDatabaseName();
    if (db) {
        // Probe the connection — if the browser closed it externally,
        // objectStoreNames will throw or be empty.
        try {
            if (db.name === databaseName && db.objectStoreNames.length > 0) return db;
            db.close();
        } catch {
            // dead
        }
        db = null;
    }

    // The migration needs the (schema-created) target database open, so it
    // runs between the schema open below and any caller access. It is gated
    // by `db != null` internally.
    const opened = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, DB_VERSION);

        let blocked = false;
        request.onblocked = () => {
            blocked = true;
            reject(new Error('Close other Plethora tabs to update local storage.'));
        };

        request.onerror = () => {
            const err = request.error;
            if (err?.message?.includes('backing store') || err?.name === 'UnknownError') {
                console.error('[IndexedDB] Backing store error — site storage may be corrupted. Try clearing site data (Settings → Site Settings → Clear data).');
            }
            reject(err);
        };
        request.onsuccess = () => {
            // A blocked open remains pending after its caller has been told
            // to retry. Never publish a late connection before migration.
            if (blocked) {
                request.result.close();
                return;
            }
            db = request.result;
            const connection = db;
            connection.onversionchange = () => {
                connection.close();
                if (db === connection) db = null;
            };
            resolve(db);
        };

        request.onupgradeneeded = (event) => {
            const target = event.target as IDBOpenDBRequest;
            const database = target.result;
            installReadingStores(database);
            installPwaProfileStores(database);

            if (!database.objectStoreNames.contains(STORES.documents)) {
                const docStore = database.createObjectStore(STORES.documents, { keyPath: 'id' });
                docStore.createIndex('by_date_added', 'date_added', { unique: false });
                docStore.createIndex('by_sync_version', 'sync_version', { unique: false });
            }

            if (!database.objectStoreNames.contains(STORES.extracts)) {
                const extStore = database.createObjectStore(STORES.extracts, { keyPath: 'id' });
                extStore.createIndex('by_document', 'document_id', { unique: false });
                extStore.createIndex('by_next_review', 'next_review_date', { unique: false });
                extStore.createIndex('by_sync_version', 'sync_version', { unique: false });
            }

            if (!database.objectStoreNames.contains(STORES.learningItems)) {
                const itemStore = database.createObjectStore(STORES.learningItems, { keyPath: 'id' });
                itemStore.createIndex('by_document', 'document_id', { unique: false });
                itemStore.createIndex('by_extract', 'extract_id', { unique: false });
                itemStore.createIndex('by_due_date', 'due_date', { unique: false });
                itemStore.createIndex('by_sync_version', 'sync_version', { unique: false });
            }

            if (target.transaction) {
                const items = target.transaction.objectStore(STORES.learningItems);
                // Non-unique on upgrade: preserve any historical duplicates;
                // serialized transactions prevent new duplicate acceptances.
                if (!items.indexNames.contains('by_acceptance_proposal')) {
                    items.createIndex('by_acceptance_proposal', ['acceptance_id', 'proposal_id']);
                }
            }

            // Files store (for document blobs)
            if (!database.objectStoreNames.contains(STORES.files)) {
                const fileStore = database.createObjectStore(STORES.files, { keyPath: 'id' });
                fileStore.createIndex('by_filename', 'filename', { unique: false });
            } else if (target.transaction) {
                const fileStore = target.transaction.objectStore(STORES.files);
                if (!fileStore.indexNames.contains('by_filename')) {
                    fileStore.createIndex('by_filename', 'filename', { unique: false });
                }
            }

            if (!database.objectStoreNames.contains(STORES.videoExtracts)) {
                const videoStore = database.createObjectStore(STORES.videoExtracts, { keyPath: 'id' });
                videoStore.createIndex('by_document', 'document_id', { unique: false });
            }
            if (!database.objectStoreNames.contains(STORES.videoExtractReviewEvents)) {
                database.createObjectStore(STORES.videoExtractReviewEvents, { keyPath: 'operation_id' });
            }
            if (!database.objectStoreNames.contains(STORES.queueExternalPriorities)) {
                database.createObjectStore(STORES.queueExternalPriorities, { keyPath: 'key' });
            }

            // Sync state store
            if (!database.objectStoreNames.contains(STORES.syncState)) {
                database.createObjectStore(STORES.syncState, { keyPath: 'key' });
            }

            // Image assets store (for image-occlusion flashcards)
            if (!database.objectStoreNames.contains(STORES.imageAssets)) {
                const imageStore = database.createObjectStore(STORES.imageAssets, { keyPath: 'id' });
                imageStore.createIndex('by_sha256', 'sha256', { unique: false });
            }

            // Podcast feeds store (browser-mode podcast subscriptions)
            if (!database.objectStoreNames.contains(STORES.podcastFeeds)) {
                const feedStore = database.createObjectStore(STORES.podcastFeeds, { keyPath: 'id' });
                feedStore.createIndex('by_feed_url', 'feed_url', { unique: false });
            }

            // Podcast episodes store
            if (!database.objectStoreNames.contains(STORES.audioPlayback)) {
                database.createObjectStore(STORES.audioPlayback, { keyPath: 'key' });
            }

            if (!database.objectStoreNames.contains(STORES.podcastEpisodes)) {
                const epStore = database.createObjectStore(STORES.podcastEpisodes, { keyPath: 'id' });
                epStore.createIndex('by_feed_id', 'feed_id', { unique: false });
                epStore.createIndex('by_guid', 'guid', { unique: false });
                epStore.createIndex('by_played', 'played', { unique: false });
            }

            normalizeVideoExtractRowsForUpgrade(target.transaction);
        };
    });

    // Run the one-shot legacy library migration now that the target schema
    // exists (the migration writes only into empty stores).
    if (!isMarketingCaptureNamespace(databaseName)) {
        if (!migrationPromise) {
            migrationPromise = migrateLegacyLibraryDatabase(databaseName).catch((err) => {
                console.warn('[brand-migration] library database migration failed', err);
            });
        }
        await migrationPromise;
    }

    // The migration may have been interrupted by the browser closing the
    // connection; re-probe before handing the database to callers.
    if (!db || db.objectStoreNames.length === 0) {
        return openDatabase();
    }
    return db;
}

/**
 * Close the database connection
 */
export function closeDatabase(): void {
    if (db) {
        db.close();
        db = null;
    }
}

/**
 * Wrap an IDB operation so it retries once on InvalidStateError
 * ("database connection is closing"). The browser can silently close
 * our cached IDBDatabase between the openDatabase() check and the
 * transaction() call (especially under memory pressure or rapid navigation).
 */
async function withRetry<T>(fn: (database: IDBDatabase) => Promise<T>): Promise<T> {
    try {
        const database = await openDatabase();
        return await fn(database);
    } catch (error: any) {
        const msg = error?.message ?? '';
        const isDeadConnection =
            (error?.name === 'InvalidStateError' &&
                (msg.includes('closing') || msg.includes('closed'))) ||
            (error?.name === 'AbortError' &&
                msg.includes('aborted'));
        if (isDeadConnection) {
            db = null; // force reconnect
            console.warn('[IndexedDB] Connection lost, retrying…');
            const database = await openDatabase();
            return await fn(database);
        }
        throw error;
    }
}

/**
 * Generic get by ID
 */
async function getById<T>(storeName: string, id: string): Promise<T | null> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.get(id);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
    }));
}

/**
 * Generic get all
 */
async function getAll<T>(storeName: string): Promise<T[]> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    }));
}

async function getAllKeys(storeName: string): Promise<IDBValidKey[]> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAllKeys();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    }));
}

/**
 * Generic get by index
 */
async function getByIndex<T>(storeName: string, indexName: string, value: IDBValidKey): Promise<T[]> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const index = store.index(indexName);
        const request = index.getAll(value);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    }));
}

/**
 * Generic put (insert or update)
 */
async function put<T>(storeName: string, item: T): Promise<T> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.put(item);
        request.onsuccess = () => resolve(item);
        request.onerror = () => reject(request.error);
    }));
}

/**
 * Generic delete
 */
async function deleteById(storeName: string, id: string): Promise<void> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    }));
}

export interface Document {
    id: string;
    /**
     * Browser mode has no collection table; documents either carry the id of
     * the single default collection or nothing at all. Declared so callers
     * that read or assign it do not have to cast.
     */
    collection_id?: string;
    title: string;
    file_path: string;
    file_type: string;
    content?: string;
    content_hash?: string;
    total_pages?: number;
    current_page: number;
    current_scroll_percent?: number;
    current_cfi?: string;
    position_json?: string;
    progress_percent?: number;
    category?: string;
    tags: string[];
    date_added: string;
    date_modified: string;
    date_last_reviewed?: string;
    extract_count: number;
    learning_item_count: number;
    priority_rating: number;
    priority_slider: number;
    priority_score: number;
    priority_explicitly_set?: boolean | number;
    is_archived: boolean;
    is_dismissed?: boolean;
    is_local_only?: boolean;
    is_ai_excluded?: boolean;
    privacy_version?: number;
    is_favorite: boolean;
    metadata?: Record<string, unknown>;
    cover_image_url?: string;
    cover_image_source?: string;
    next_reading_date?: string;
    reading_count?: number;
    stability?: number;
    difficulty?: number;
    reps?: number;
    total_time_spent?: number;
    sync_version?: number;
    _deleted?: boolean;
}

export async function createDocument(doc: Partial<Document>): Promise<Document> {
    const now = new Date().toISOString();
    const content = doc.content && doc.content.length > MAX_DOCUMENT_CONTENT_CHARS
        ? undefined
        : doc.content;
    if (doc.content && doc.content.length > MAX_DOCUMENT_CONTENT_CHARS) {
        console.warn('[IndexedDB] Skipping oversized document content');
    }
    const document: Document = {
        id: doc.id || uuidv4(),
        title: doc.title || 'Untitled',
        file_path: doc.file_path || '',
        file_type: doc.file_type || 'pdf',
        content,
        content_hash: doc.content_hash,
        total_pages: doc.total_pages,
        current_page: doc.current_page || 1,
        current_scroll_percent: doc.current_scroll_percent,
        current_cfi: doc.current_cfi,
        category: doc.category,
        tags: doc.tags || [],
        date_added: doc.date_added || now,
        date_modified: now,
        date_last_reviewed: doc.date_last_reviewed,
        extract_count: doc.extract_count || 0,
        learning_item_count: doc.learning_item_count || 0,
        priority_rating: doc.priority_rating ?? 3,
        priority_slider: doc.priority_slider ?? 50,
        priority_score: doc.priority_score ?? 50,
        is_archived: doc.is_archived || false,
        is_dismissed: doc.is_dismissed ?? false,
        is_favorite: doc.is_favorite || false,
        is_local_only: doc.is_local_only === true || doc.metadata?.isLocalOnly === true,
        is_ai_excluded: doc.is_ai_excluded === true || doc.metadata?.isAiExcluded === true,
        privacy_version: 1,
        metadata: doc.metadata,
        cover_image_url: doc.cover_image_url,
        cover_image_source: doc.cover_image_source,
        sync_version: 0, // Will be set during sync
        // FSRS scheduling fields
        next_reading_date: doc.next_reading_date,
        reading_count: doc.reading_count || 0,
        stability: doc.stability || 0,
        difficulty: doc.difficulty || 0,
        reps: doc.reps || 0,
        total_time_spent: doc.total_time_spent || 0,
    };
    return put(STORES.documents, document);
}

export async function getDocument(id: string): Promise<Document | null> {
    try {
        return await getById<Document>(STORES.documents, id);
    } catch (error) {
        console.error('[IndexedDB] Failed to read document', id, error);
        corruptedDocumentIds.add(id);
        return null;
    }
}

export async function getDocuments(): Promise<Document[]> {
    try {
        const docs = await getAll<Document>(STORES.documents);
        return docs.filter(d => !d._deleted).sort((a, b) =>
            new Date(b.date_added).getTime() - new Date(a.date_added).getTime()
        );
    } catch (error) {
        console.warn('[IndexedDB] Falling back to safe document scan:', error);
        const ids = await getAllKeys(STORES.documents);
        const docs: Document[] = [];
        for (const id of ids) {
            if (typeof id !== 'string') continue;
            if (corruptedDocumentIds.has(id)) continue;
            const doc = await getDocument(id);
            if (doc && !doc._deleted) {
                docs.push(doc);
            }
        }
        return docs.sort((a, b) =>
            new Date(b.date_added).getTime() - new Date(a.date_added).getTime()
        );
    }
}

export async function getDocumentsWithProgress(limit: number): Promise<Document[]> {
    try {
        const docs = await getAll<Document>(STORES.documents);
        return docs
            .filter(d => !d._deleted && !d.is_archived && (d.progress_percent === undefined || d.progress_percent < 100))
            .sort((a, b) => new Date(b.date_modified).getTime() - new Date(a.date_modified).getTime())
            .slice(0, limit);
    } catch (error) {
        console.warn('[IndexedDB] Error getting documents with progress:', error);
        return [];
    }
}

/** Keep read/modify/write atomic with intentional privacy changes. */
function mutateDocument(id: string, mutate: (existing: Document) => Document): Promise<Document> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction([STORES.documents, ...legacyFenceStores], 'readwrite');
        const store = tx.objectStore(STORES.documents);
        let result: Document;
        let failure: unknown;
        const read = store.get(id);
        read.onsuccess = async () => {
            try {
                if (!read.result) throw new Error(`Document ${id} not found`);
                result = mutate(read.result);
                await rejectStaleDocumentMutation(tx, id, read.result, result);
                store.put(result);
            } catch (error) { failure = error; try { tx.abort(); } catch { /* already aborted */ } }
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(failure ?? tx.error);
        tx.onerror = () => reject(tx.error);
    }));
}

export async function updateDocument(id: string, updates: Partial<Document>): Promise<Document> {
    if (updates.content && updates.content.length > MAX_DOCUMENT_CONTENT_CHARS) {
        console.warn('[IndexedDB] Skipping oversized document content update');
        updates = { ...updates, content: undefined };
    }
    return mutateDocument(id, (existing) => {
        const localOnly = existing.is_local_only === true || updates.is_local_only === true
            || existing.metadata?.isLocalOnly === true || updates.metadata?.isLocalOnly === true;
        const excluded = existing.is_ai_excluded === true || updates.is_ai_excluded === true
            || existing.metadata?.isAiExcluded === true || updates.metadata?.isAiExcluded === true;
        const changed = localOnly !== (existing.is_local_only === true) || excluded !== (existing.is_ai_excluded === true);
        return {
            ...existing, ...updates, id,
            is_local_only: localOnly, is_ai_excluded: excluded,
            privacy_version: (existing.privacy_version ?? 1) + (changed ? 1 : 0),
            date_modified: new Date().toISOString(),
        };
    });
}

export async function setDocumentPrivacy(id: string, localOnly: boolean, excluded: boolean, expectedVersion: number): Promise<Document> {
    return mutateDocument(id, (existing) => {
        if ((existing.privacy_version ?? 1) !== expectedVersion) {
            throw new Error('Document privacy changed; reload before changing restrictions');
        }
        const metadata = { ...existing.metadata };
        delete metadata.isLocalOnly;
        delete metadata.isAiExcluded;
        const changed = localOnly !== (existing.is_local_only === true) || excluded !== (existing.is_ai_excluded === true);
        return {
            ...existing, metadata,
            is_local_only: localOnly, is_ai_excluded: excluded,
            privacy_version: expectedVersion + (changed ? 1 : 0),
            date_modified: new Date().toISOString(),
        };
    });
}

export async function deleteDocument(id: string): Promise<void> {
    // Soft delete for sync
    if (!await getDocument(id)) return;
    await mutateDocument(id, (doc) => ({ ...doc, _deleted: true, date_modified: new Date().toISOString() }));
}

export interface MemoryState {
    stability: number;
    difficulty: number;
    stability_fast?: number;
}

export interface Extract {
    id: string;
    collection_id?: string;
    document_id: string;
    /** Plain text content for search and AI processing */
    content: string;
    /** Rich HTML content with inline styles for 1:1 visual fidelity */
    html_content?: string;
    /** Source URL for web extracts */
    source_url?: string;
    page_title?: string;
    page_number?: number;
    selection_context?: PdfSelectionContext | Record<string, unknown>;
    highlight_color?: string;
    notes?: string;
    progressive_disclosure_level: number;
    max_disclosure_level: number;
    date_created: string;
    date_modified: string;
    tags: string[];
    category?: string;
    memory_state?: MemoryState;
    next_review_date?: string;
    last_review_date?: string;
    review_count: number;
    reps: number;
    sync_version?: number;
    priority_score?: number;
    priority_slider?: number | null;
    is_dismissed?: boolean;
    _deleted?: boolean;
}

export async function createExtract(ext: Partial<Extract>): Promise<Extract> {
    const now = new Date().toISOString();
    const extract: Extract = {
        id: ext.id || uuidv4(),
        document_id: ext.document_id!,
        content: ext.content || '',
        html_content: ext.html_content,
        source_url: ext.source_url,
        page_title: ext.page_title,
        page_number: ext.page_number,
        selection_context: ext.selection_context,
        highlight_color: ext.highlight_color,
        notes: ext.notes,
        progressive_disclosure_level: ext.progressive_disclosure_level || 0,
        // Progressive disclosure is opt-in; an explicit 0 must survive (using
        // `|| 3` would silently re-enable it for every browser-backend extract).
        max_disclosure_level: ext.max_disclosure_level ?? 0,
        date_created: ext.date_created || now,
        date_modified: now,
        tags: ext.tags || [],
        category: ext.category,
        memory_state: ext.memory_state,
        next_review_date: ext.next_review_date,
        last_review_date: ext.last_review_date,
        review_count: ext.review_count || 0,
        reps: ext.reps || 0,
        priority_score: ext.priority_score,
        priority_slider: ext.priority_slider,
        sync_version: 0,
    };

    const doc = await getDocument(ext.document_id!);
    if (doc) {
        if (extract.priority_score == null) extract.priority_score = doc.priority_score;
        await updateDocument(doc.id, { extract_count: doc.extract_count + 1 });
    }

    return put(STORES.extracts, extract);
}

export async function getExtract(id: string): Promise<Extract | null> {
    return getById<Extract>(STORES.extracts, id);
}

export async function getExtractsByDocument(documentId: string): Promise<Extract[]> {
    const extracts = await getByIndex<Extract>(STORES.extracts, 'by_document', documentId);
    return extracts.filter(e => !e._deleted).sort((a, b) => (a.page_number || 0) - (b.page_number || 0));
}

export async function getAllExtracts(): Promise<Extract[]> {
    const extracts = await getAll<Extract>(STORES.extracts);
    return extracts.filter(e => !e._deleted);
}

/** Apply mixed priorities in one IndexedDB transaction. */
export async function setQueuePrioritiesAtomic(
    targets: Array<{ kind: 'document' | 'extract' | 'learning-item' | 'rss-article' | 'podcast-episode' | 'video-extract'; id: string }>,
    value: number,
): Promise<{ succeeded: string[]; failed: string[]; errors: string[] }> {
    if (!Number.isFinite(value)) throw new Error('Invalid priority');
    if (targets.some((target) => !['document', 'extract', 'learning-item', 'rss-article', 'podcast-episode', 'video-extract'].includes(target.kind))) {
        throw new Error('Invalid priority target');
    }
    const slider = Math.max(0, Math.min(100, Math.round(value)));
    const rating = slider >= 81 ? 5 : slider >= 61 ? 4 : slider >= 41 ? 3 : slider >= 21 ? 2 : slider > 0 ? 1 : 0;
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction([STORES.documents, STORES.extracts, STORES.learningItems, STORES.queueExternalPriorities, STORES.podcastEpisodes, STORES.videoExtracts], 'readwrite');
        const result = { succeeded: [] as string[], failed: [] as string[], errors: [] as string[] };
        for (const target of targets) {
            const key = `${target.kind}:${target.id}`;
            if (target.kind === 'rss-article') {
                tx.objectStore(STORES.queueExternalPriorities).put({ key, kind: target.kind, itemId: target.id, slider });
                result.succeeded.push(key);
                continue;
            }
            if (target.kind === 'podcast-episode' || target.kind === 'video-extract') {
                const source = tx.objectStore(target.kind === 'podcast-episode' ? STORES.podcastEpisodes : STORES.videoExtracts);
                const request = source.get(target.id);
                request.onsuccess = () => {
                    if (!request.result || request.result._deleted) {
                        result.failed.push(key);
                        result.errors.push(`${key}: item not found`);
                    } else {
                        tx.objectStore(STORES.queueExternalPriorities).put({ key, kind: target.kind, itemId: target.id, slider });
                        result.succeeded.push(key);
                    }
                };
                continue;
            }
            const storeName = target.kind === 'document' ? STORES.documents : target.kind === 'extract' ? STORES.extracts : STORES.learningItems;
            const store = tx.objectStore(storeName);
            const request = store.get(target.id);
            request.onsuccess = () => {
                const record = request.result;
                if (!record || record._deleted) {
                    result.failed.push(key);
                    result.errors.push(`${key}: item not found`);
                    return;
                }
                record.priority_slider = slider;
                record.priority_score = slider;
                record.date_modified = new Date().toISOString();
                if (target.kind === 'document') record.priority_rating = rating;
                if (target.kind !== 'extract') record.priority_explicitly_set = true;
                store.put(record);
                result.succeeded.push(key);
            };
        }
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error ?? new Error('Priority batch failed'));
        tx.onabort = () => reject(tx.error ?? new Error('Priority batch aborted'));
    }));
}

export async function getQueueExternalPriorities(): Promise<Array<{ kind: string; itemId: string; slider: number }>> {
    return getAll(STORES.queueExternalPriorities);
}

export async function updateExtract(id: string, updates: Partial<Extract>): Promise<Extract> {
    const existing = await getExtract(id);
    if (!existing) throw new Error(`Extract ${id} not found`);

    const updated: Extract = {
        ...existing,
        ...updates,
        id,
        date_modified: new Date().toISOString(),
    };
    return put(STORES.extracts, updated);
}

export async function updatePdfAnnotation(patch: PdfAnnotationPatch): Promise<Extract> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(STORES.extracts, 'readwrite');
        const store = tx.objectStore(STORES.extracts);
        const get = store.get(patch.id);
        let updated: Extract;
        tx.oncomplete = () => resolve(updated);
        tx.onabort = () => reject(tx.error ?? new Error('The annotation update was cancelled.'));
        get.onsuccess = () => {
            try {
                const existing = get.result as Extract | undefined;
                if (!existing || existing._deleted) throw new Error('PDF annotation not found.');
                updated = {
                    ...existing,
                    ...patchPdfAnnotation(existing as Parameters<typeof patchPdfAnnotation>[0], patch),
                    date_modified: new Date(Math.max(Date.now(), Date.parse(existing.date_modified) + 1)).toISOString(),
                };
                store.put(updated);
            } catch (error) {
                reject(error);
                tx.abort();
            }
        };
    }));
}

export async function deleteExtract(id: string): Promise<void> {
    const ext = await getExtract(id);
    if (ext) {
        ext._deleted = true;
        ext.date_modified = new Date().toISOString();
        await put(STORES.extracts, ext);

        const doc = await getDocument(ext.document_id);
        if (doc && doc.extract_count > 0) {
            await updateDocument(doc.id, { extract_count: doc.extract_count - 1 });
        }
    }
}

export async function getDueExtracts(): Promise<Extract[]> {
    const now = new Date().toISOString();

    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(STORES.extracts, 'readonly');
        const store = tx.objectStore(STORES.extracts);
        const index = store.index('by_next_review');
        const range = IDBKeyRange.upperBound(now);
        const request = index.getAll(range);

        request.onsuccess = () => {
            const results = request.result.filter((e: Extract) => !e._deleted && e.next_review_date);
            resolve(results);
        };
        request.onerror = () => reject(request.error);
    }));
}

export interface LearningItem {
    id: string;
    extract_id?: string;
    document_id?: string;
    item_type: string;
    question: string;
    answer?: string;
    cloze_text?: string;
    cloze_ranges?: [number, number][];
    difficulty: number;
    interval: number;
    ease_factor: number;
    due_date?: string;
    date_created: string;
    date_modified: string;
    last_review_date?: string;
    review_count: number;
    lapses: number;
    state: string;
    is_suspended: boolean;
    tags: string[];
    image_asset_ids?: string[];
    interaction_metadata?: Record<string, unknown>;
    memory_state?: MemoryState;
    algorithm_type?: string;
    algorithm_state?: string;
    /** Serialized `CardSourceReference` JSON — provenance for extract-less cards. */
    source_reference?: string;
    /** Retry-safe acceptance identity for agent proposals (optional). */
    acceptance_id?: string;
    proposal_id?: string;
    priority_slider?: number;
    priority_score?: number;
    priority_explicitly_set?: boolean;
    sync_version?: number;
    collection_id?: string;
    _deleted?: boolean;
}

function sameLearningCandidate(a: LearningItem, b: LearningItem): boolean {
    const sortedTags = (tags: string[]) => [...new Set(tags)].sort();
    const cloze = (item: LearningItem) => item.cloze_text?.trim() ? item.cloze_text : item.question;
    const source = (raw?: string) => {
        if (!raw) return null;
        try { const value = JSON.parse(raw); if (value && typeof value === 'object') delete value.captured_at; return value; }
        catch { return raw; }
    };
    const json = (value: unknown) => JSON.stringify(value, (_key, node) =>
        node && typeof node === 'object' && !Array.isArray(node) ? Object.fromEntries(Object.entries(node).sort(([a], [b]) => a.localeCompare(b))) : node);
    return a.item_type.toLowerCase() === b.item_type.toLowerCase() && a.question === b.question
        && (a.answer ?? undefined) === (b.answer ?? undefined) && (a.item_type.toLowerCase() !== 'cloze' || cloze(a) === cloze(b))
        && (a.extract_id ?? undefined) === (b.extract_id ?? undefined) && ((a.document_id ?? undefined) === (b.document_id ?? undefined) || (!b.document_id && Boolean(b.extract_id)))
        && JSON.stringify(sortedTags(a.tags)) === JSON.stringify(sortedTags(b.tags))
        && JSON.stringify(a.image_asset_ids ?? []) === JSON.stringify(b.image_asset_ids ?? [])
        && json(a.interaction_metadata ?? null) === json(b.interaction_metadata ?? null)
        && (Boolean(b.extract_id) || json(source(a.source_reference)) === json(source(b.source_reference)));
}

export interface ExpectedLearningSource {
    documentRevision?: string;
    extractRevision?: string;
}

export async function getLearningItemByAcceptanceKey(acceptanceId: string, proposalId: string): Promise<LearningItem | null> {
    const matches = await getByIndex<LearningItem>(STORES.learningItems, 'by_acceptance_proposal', [acceptanceId, proposalId]);
    return matches[0] ?? null;
}

export async function createLearningItem(item: Partial<LearningItem>, source?: ExpectedLearningSource): Promise<LearningItem> {
    return (await createLearningItemsAtomic([item], [source]))[0];
}

/** Source validation, candidate receipt, card and parent count commit together. */
export async function createLearningItemsAtomic(
    inputs: Partial<LearningItem>[], sources: Array<ExpectedLearningSource | undefined> = [],
): Promise<LearningItem[]> {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = database.transaction([STORES.learningItems, STORES.documents, STORES.extracts], 'readwrite');
        const items = tx.objectStore(STORES.learningItems);
        const documents = tx.objectStore(STORES.documents);
        const extracts = tx.objectStore(STORES.extracts);
        const results: LearningItem[] = [];
        let failure: unknown;
        const fail = (message: string) => { failure = new Error(message); tx.abort(); };
        tx.oncomplete = () => resolve(results);
        tx.onabort = () => reject(failure ?? tx.error ?? new Error('Card creation was not committed'));
        tx.onerror = () => { failure ??= tx.error; };
        const next = (index: number) => {
            if (index >= inputs.length) return;
            for (const value of [inputs[index].document_id, inputs[index].extract_id]) {
                if (value != null && (typeof value !== 'string' || !value.trim())) return fail('Select a valid source before saving');
            }
            const item = buildLearningItemRecord(inputs[index]);
            const expected = sources[index];
            const persist = (parent?: Document) => {
                if (item.source_reference) {
                    try {
                        const source = JSON.parse(item.source_reference);
                        if (!item.document_id || source.document_id !== item.document_id) return fail('The source passage does not match the document');
                    } catch { return fail('Invalid source passage reference'); }
                }
                if (expected && item.item_type.toLowerCase() === 'cloze' && !item.cloze_text?.trim()) item.cloze_text = item.question;
                if (parent) {
                    if (expected?.documentRevision && parent.content_hash !== expected.documentRevision) return fail('The source document changed. Regenerate or reselect it before saving.');
                    if (item.collection_id && parent.collection_id && item.collection_id !== parent.collection_id) return fail('The card and source must belong to the same collection');
                    item.collection_id = parent.collection_id;
                    documents.put({ ...parent, learning_item_count: (parent.learning_item_count ?? 0) + 1,
                        date_modified: new Date().toISOString(), sync_version: (parent.sync_version ?? 0) + 1 });
                }
                const write = items.add(item);
                write.onsuccess = () => { results.push(item); next(index + 1); };
            };
            const readDocument = () => {
                if (!item.document_id) return persist();
                if (item.document_id.startsWith('extract:')) return fail('Resolve the extract source before saving');
                const read = documents.get(item.document_id);
                read.onsuccess = () => {
                    const parent = read.result as Document | undefined;
                    if (!parent || parent._deleted) return fail('The source document is unavailable');
                    persist(parent);
                };
            };
            const validateSource = () => {
                if (!item.extract_id) return readDocument();
                const read = extracts.get(item.extract_id);
                read.onsuccess = () => {
                    const extract = read.result as Extract | undefined;
                    if (!extract || extract._deleted || (item.document_id && item.document_id !== extract.document_id)) return fail('The source extract is unavailable or belongs to another document');
                    if (expected?.extractRevision && Date.parse(extract.date_modified ?? '') !== Date.parse(expected.extractRevision)) return fail('The source extract changed. Regenerate or reselect it before saving.');
                    item.document_id = extract.document_id;
                    item.source_reference = undefined;
                    readDocument();
                };
            };
            if (item.acceptance_id && item.proposal_id) {
                const prior = items.index('by_acceptance_proposal').get([item.acceptance_id, item.proposal_id]);
                prior.onsuccess = () => {
                    if (prior.result) {
                        const saved = prior.result as LearningItem;
                        if (!sameLearningCandidate(saved, item)) return fail('This candidate identity was already saved with different content');
                        results.push(saved); next(index + 1);
                    }
                    else validateSource();
                };
            } else validateSource();
        };
        next(0);
    });
}

/**
 * Build a LearningItem record without writing to IDB.
 * Used by bulk import flows (e.g. Anki APKG) that write via bulkPutLearningItems.
 */
export function createLearningItemRaw(item: Partial<LearningItem>): LearningItem {
    return buildLearningItemRecord(item);
}

function buildLearningItemRecord(item: Partial<LearningItem>): LearningItem {
    const now = new Date().toISOString();
    return {
        id: item.id || uuidv4(),
        collection_id: item.collection_id,
        extract_id: item.extract_id ?? undefined,
        document_id: item.document_id ?? undefined,
        item_type: item.item_type || 'flashcard',
        question: item.question || '',
        answer: item.answer,
        cloze_text: item.cloze_text,
        cloze_ranges: item.cloze_ranges,
        difficulty: item.difficulty || 0.3,
        interval: item.interval || 0,
        ease_factor: item.ease_factor || 2.5,
        due_date: item.due_date || now,
        date_created: item.date_created || now,
        date_modified: now,
        last_review_date: item.last_review_date,
        review_count: item.review_count || 0,
        lapses: item.lapses || 0,
        state: item.state || 'new',
        is_suspended: item.is_suspended || false,
        tags: item.tags || [],
        image_asset_ids: item.image_asset_ids || [],
        interaction_metadata: item.interaction_metadata,
        memory_state: item.memory_state,
        algorithm_type: item.algorithm_type || 'fsrs',
        algorithm_state: item.algorithm_state,
        source_reference: item.source_reference,
        acceptance_id: item.acceptance_id,
        proposal_id: item.proposal_id,
        sync_version: 0,
    };
}

export async function getLearningItem(id: string): Promise<LearningItem | null> {
    return getById<LearningItem>(STORES.learningItems, id);
}

export async function getLearningItemsByDocument(documentId: string): Promise<LearningItem[]> {
    const items = await getByIndex<LearningItem>(STORES.learningItems, 'by_document', documentId);
    return items.filter(i => !i._deleted);
}

export async function getAllLearningItems(): Promise<LearningItem[]> {
    const items = await getAll<LearningItem>(STORES.learningItems);
    return items.filter(i => !i._deleted);
}

// Alias for getAllLearningItems for API consistency
export async function getLearningItems(): Promise<LearningItem[]> {
    return getAllLearningItems();
}

export async function updateLearningItem(id: string, updates: Partial<LearningItem>): Promise<LearningItem> {
    const existing = await getLearningItem(id);
    if (!existing) throw new Error(`Learning item ${id} not found`);

    const updated: LearningItem = {
        ...existing,
        ...updates,
        id,
        date_modified: new Date().toISOString(),
    };
    return put(STORES.learningItems, updated);
}

function inAutoPostponeCollection(record: { collection_id?: string }, collectionId: string): boolean {
    const defaults = ['default', '00000000-0000-0000-0000-000000000001'];
    const recordCollection = record.collection_id || 'default';
    return recordCollection === collectionId ||
        (defaults.includes(collectionId) && defaults.includes(recordCollection));
}

export function getBrowserAutoPostponeVideos(): Promise<VideoExtract[]> {
    return getAll<VideoExtract>(STORES.videoExtracts);
}

export function scopedAutoPostponeVideos(
    collectionId: string,
    documents: Document[],
    videos: VideoExtract[],
): VideoExtract[] {
    const parents = new Set(documents.filter((doc) =>
        !doc._deleted && !doc.is_archived && !doc.is_dismissed && inAutoPostponeCollection(doc, collectionId),
    ).map((doc) => doc.id));
    return videos.filter((video) => parents.has(video.document_id) &&
        video.queue_status !== 'not_queued' && !!video.next_review_date);
}

export function browserAutoPostponeRevision(
    collectionId: string,
    documents: Document[],
    extracts: Extract[],
    cards: LearningItem[],
    videos: VideoExtract[],
): string {
    const scoped = <T extends { id: string; collection_id?: string; _deleted?: boolean }>(rows: T[]) =>
        rows.filter((row) => !row._deleted && inAutoPostponeCollection(row, collectionId))
            .sort((a, b) => a.id === b.id ? 0 : a.id < b.id ? -1 : 1);
    return JSON.stringify([
        scoped(documents).map((doc) => [
            doc.id, doc.next_reading_date, doc.is_archived, doc.is_dismissed,
            doc.priority_slider, doc.priority_explicitly_set, doc.priority_rating, doc.priority_score,
            doc.date_modified,
        ]),
        scoped(extracts).map((extract) => [
            extract.id, extract.document_id, extract.next_review_date, extract.is_dismissed,
            extract.priority_slider, extract.priority_score, extract.date_modified,
        ]),
        scoped(cards).map((card) => [
            card.id, card.document_id, card.due_date, card.is_suspended, card.priority_slider,
            card.priority_explicitly_set, card.date_modified,
        ]),
        scopedAutoPostponeVideos(collectionId, documents, videos)
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((video) => [video.id, video.next_review_date]),
    ]);
}

export interface BrowserAutoPostponePlanItem {
    id: string;
    entityType: "learning-item" | "document" | "extract" | "video-extract";
    expectedDueDate: string;
    targetDueDate: string;
}

/**
 * Apply browser-mode schedule changes with a single IndexedDB transaction.
 * Expected dates and active status are checked inside that transaction so a
 * stale plan cannot overwrite a concurrent review or lifecycle change.
 */
export async function applyBrowserAutoPostponePlan(
    plan: BrowserAutoPostponePlanItem[],
    collectionId: string,
    expectedRevision?: string,
): Promise<Array<{ id: string; status: "postponed" | "skipped"; reason?: string }>> {
    if (plan.length === 0) return [];
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(
            expectedRevision === undefined
                ? [STORES.documents, STORES.extracts, STORES.learningItems]
                : [STORES.documents, STORES.extracts, STORES.learningItems, STORES.videoExtracts],
            'readwrite',
        );
        const docs = tx.objectStore(STORES.documents);
        const extracts = tx.objectStore(STORES.extracts);
        const learningItems = tx.objectStore(STORES.learningItems);
        const now = new Date().toISOString();
        const outcomes = new Map<string, { id: string; status: "postponed" | "skipped"; reason?: string }>();

        const skip = (item: BrowserAutoPostponePlanItem, reason: string) => {
            outcomes.set(`${item.entityType}:${item.id}`, { id: item.id, status: "skipped", reason });
        };
        const storeTarget = (item: BrowserAutoPostponePlanItem) => {
            if (item.entityType === "learning-item") return learningItems;
            if (item.entityType === "document") return docs;
            if (item.entityType === "extract") return extracts;
            return null;
        };
        const dueField = (item: BrowserAutoPostponePlanItem) =>
            item.entityType === "document" ? "next_reading_date" :
                item.entityType === "extract" ? "next_review_date" : "due_date";
        const inCollection = (record: { collection_id?: string }) =>
            inAutoPostponeCollection(record, collectionId);

        const applyItems = () => {
            for (const item of plan) {
                const store = storeTarget(item);
                if (!store) {
                    skip(item, "unsupported-entity");
                    continue;
                }
                const request = store.get(item.id);
                request.onerror = () => tx.abort();
                request.onsuccess = () => {
                    const record = request.result as (Document | Extract | LearningItem | undefined);
                    const field = dueField(item);
                    if (!record || record._deleted || !inCollection(record) || record[field as keyof typeof record] !== item.expectedDueDate) {
                        skip(item, "changed-or-missing-before-commit");
                        return;
                    }
                    if (item.entityType === "document") {
                        const doc = record as Document;
                        if (doc.is_archived || doc.is_dismissed) {
                            skip(item, "inactive-before-commit");
                            return;
                        }
                        docs.put({
                            ...doc,
                            next_reading_date: item.targetDueDate,
                            date_modified: now,
                            sync_version: (doc.sync_version ?? 0) + 1,
                        });
                        outcomes.set(`${item.entityType}:${item.id}`, { id: item.id, status: "postponed" });
                    } else if (item.entityType === "learning-item") {
                        const learningItem = record as LearningItem;
                        if (learningItem.is_suspended) {
                            skip(item, "inactive-before-commit");
                            return;
                        }
                        const apply = () => {
                            learningItems.put({
                                ...learningItem,
                                due_date: item.targetDueDate,
                                date_modified: now,
                                sync_version: (learningItem.sync_version ?? 0) + 1,
                            });
                            outcomes.set(`${item.entityType}:${item.id}`, { id: item.id, status: "postponed" });
                        };
                        if (learningItem.document_id) {
                            const parentRequest = docs.get(learningItem.document_id);
                            parentRequest.onerror = () => tx.abort();
                            parentRequest.onsuccess = () => {
                                const parent = parentRequest.result as Document | undefined;
                                if (!parent || parent._deleted || !inCollection(parent) || parent.is_archived || parent.is_dismissed) {
                                    skip(item, "inactive-before-commit");
                                    return;
                                }
                                apply();
                            };
                        } else {
                            apply();
                        }
                    } else {
                        const extract = record as Extract;
                        if (extract.is_dismissed) {
                            skip(item, "inactive-before-commit");
                            return;
                        }
                        const parentRequest = docs.get(extract.document_id);
                        parentRequest.onerror = () => tx.abort();
                        parentRequest.onsuccess = () => {
                            const parent = parentRequest.result as Document | undefined;
                            if (!parent || parent._deleted || !inCollection(parent) || parent.is_archived || parent.is_dismissed) {
                                skip(item, "inactive-before-commit");
                                return;
                            }
                            extracts.put({
                                ...extract,
                                next_review_date: item.targetDueDate,
                                date_modified: now,
                                sync_version: (extract.sync_version ?? 0) + 1,
                            });
                            outcomes.set(`${item.entityType}:${item.id}`, { id: item.id, status: "postponed" });
                        };
                    }
                };
            }
        };

        if (expectedRevision === undefined) {
            applyItems();
        } else {
            const documentRows = docs.getAll();
            const extractRows = extracts.getAll();
            const cardRows = learningItems.getAll();
            const videoRows = tx.objectStore(STORES.videoExtracts).getAll();
            for (const request of [documentRows, extractRows, cardRows, videoRows]) {
                request.onerror = () => tx.abort();
            }
            // Requests execute in issue order inside the same transaction.
            videoRows.onsuccess = () => {
                const actual = browserAutoPostponeRevision(
                    collectionId, documentRows.result, extractRows.result, cardRows.result, videoRows.result,
                );
                if (actual === expectedRevision) applyItems();
                else for (const item of plan) skip(item, "changed-before-commit");
            };
        }

        tx.oncomplete = () => resolve(plan.map((item) => outcomes.get(`${item.entityType}:${item.id}`) ?? {
            id: item.id,
            status: "skipped" as const,
            reason: "transaction-did-not-return-an-outcome",
        }));
        tx.onerror = () => reject(tx.error ?? new Error("Automatic postpone transaction failed"));
        tx.onabort = () => reject(tx.error ?? new Error("Automatic postpone transaction aborted"));
    }));
}

export async function deleteLearningItem(id: string): Promise<void> {
    const item = await getLearningItem(id);
    if (item) {
        item._deleted = true;
        item.date_modified = new Date().toISOString();
        await put(STORES.learningItems, item);

        if (item.document_id) {
            const doc = await getDocument(item.document_id);
            if (doc && doc.learning_item_count > 0) {
                await updateDocument(doc.id, { learning_item_count: doc.learning_item_count - 1 });
            }
        }
    }
}

export async function getDueLearningItems(): Promise<LearningItem[]> {
    const now = new Date().toISOString();

    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(STORES.learningItems, 'readonly');
        const store = tx.objectStore(STORES.learningItems);
        const index = store.index('by_due_date');
        const range = IDBKeyRange.upperBound(now);
        const request = index.getAll(range);

        request.onsuccess = () => {
            const results = request.result.filter((i: LearningItem) => !i._deleted && !i.is_suspended);
            resolve(results);
        };
        request.onerror = () => reject(request.error);
    }));
}

export interface StoredFile {
    id: string;
    filename: string;
    content_type: string;
    blob: Blob;
    created_at: string;
}

export async function storeFile(file: File, filePath?: string): Promise<StoredFile> {
    // Use the filePath as the id if provided (for browser-file:// paths)
    const fileId = filePath || uuidv4();
    const storedFile: StoredFile = {
        id: fileId,
        filename: file.name,
        content_type: file.type,
        blob: file,
        created_at: new Date().toISOString(),
    };
    const result = await put(STORES.files, storedFile);
    return result;
}

export async function getFile(id: string): Promise<StoredFile | null> {
    const result = await getById<StoredFile>(STORES.files, id);
    console.error(`[IndexedDB] File lookup by id result:`, result ? `found (${result.blob?.size} bytes)` : 'not found');
    return result;
}

export async function getFileByName(filename: string): Promise<StoredFile | null> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(STORES.files, 'readonly');
        const store = tx.objectStore(STORES.files);
        if (!store.indexNames.contains('by_filename')) {
            // Fallback for older DBs that haven't upgraded yet.
            const request = store.getAll();
            request.onsuccess = () => {
                const match = request.result.find((f: StoredFile) => f.filename === filename) || null;
                console.error(`[IndexedDB] File lookup by name (fallback) result:`, match ? `found (${match.blob?.size} bytes)` : 'not found');
                resolve(match);
            };
            request.onerror = () => reject(request.error);
            return;
        }
        const index = store.index('by_filename');
        const request = index.get(filename);
        request.onsuccess = () => {
            const result = request.result || null;
            console.error(`[IndexedDB] File lookup by name result:`, result ? `found (${result.blob?.size} bytes)` : 'not found');
            resolve(result);
        };
        request.onerror = () => reject(request.error);
    }));
}

export async function deleteFile(id: string): Promise<void> {
    return deleteById(STORES.files, id);
}

export async function getAllFiles(): Promise<StoredFile[]> {
    return getAll<StoredFile>(STORES.files);
}

export async function bulkPutFiles(files: StoredFile[]): Promise<void> {
    return withRetry((database) => {
        const tx = database.transaction(STORES.files, 'readwrite');
        const store = tx.objectStore(STORES.files);
        for (const file of files) {
            store.put(file);
        }
        return new Promise((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    });
}

export async function clearStore(storeName: string): Promise<void> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.clear();
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    }));
}

export async function getSyncState(key: string): Promise<unknown> {
    const result = await getById<{ key: string; value: unknown }>(STORES.syncState, key);
    return result?.value;
}

export async function setSyncState(key: string, value: unknown): Promise<void> {
    await put(STORES.syncState, { key, value });
}

export async function deleteSyncState(key: string): Promise<void> {
    await deleteById(STORES.syncState, key);
}

/** Atomically persist a normal browser Precision review and its collection learner. */
export async function commitBrowserPrecisionReview(
    item: LearningItem,
    collectionState: unknown,
): Promise<void> {
    await withRetry((database) => new Promise<void>((resolve, reject) => {
        const tx = database.transaction([STORES.learningItems, STORES.syncState], 'readwrite');
        tx.objectStore(STORES.learningItems).put(item);
        tx.objectStore(STORES.syncState).put({ key: 'precision_collection_state', value: collectionState });
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('review transaction aborted'));
        tx.onerror = () => reject(tx.error ?? new Error('review transaction failed'));
    }));
}

/** Atomically persist a browser/PWA Arena review and its idempotency record. */
export async function commitBrowserArenaReview(
    item: LearningItem,
    commitKey: string,
    provenance: Record<string, unknown>,
    collectionState: unknown,
    previousCollectionState: unknown,
): Promise<boolean> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction([STORES.learningItems, STORES.syncState], 'readwrite');
        const itemStore = tx.objectStore(STORES.learningItems);
        const syncStore = tx.objectStore(STORES.syncState);
        let committed = false;
        let operationError: Error | null = null;

        const commitRequest = syncStore.get(commitKey);
        commitRequest.onerror = () => {
            operationError = commitRequest.error ?? new Error('Failed to check Arena commit');
            tx.abort();
        };
        commitRequest.onsuccess = () => {
            const existing = commitRequest.result?.value as { item_id?: string } | undefined;
            if (existing) {
                if (existing.item_id && existing.item_id !== item.id) {
                    operationError = new Error('arena_already_committed: commit belongs to another item');
                    tx.abort();
                }
                return;
            }

            const reviewsRequest = syncStore.get('browser_review_results');
            reviewsRequest.onerror = () => {
                operationError = reviewsRequest.error ?? new Error('Failed to read browser review results');
                tx.abort();
            };
            reviewsRequest.onsuccess = () => {
                const reviews = (reviewsRequest.result?.value as unknown[] | undefined) ?? [];
                itemStore.put(item);
                syncStore.put({ key: 'precision_collection_state', value: collectionState });
                syncStore.put({ key: 'browser_review_results', value: [...reviews, provenance] });
                syncStore.put({
                    key: commitKey,
                    value: { item_id: item.id, provenance, previous_collection_state: previousCollectionState },
                });
                committed = true;
            };
        };

        tx.oncomplete = () => resolve(committed);
        tx.onabort = () => reject(operationError ?? tx.error ?? new Error('Arena transaction aborted'));
        tx.onerror = () => {
            operationError ??= tx.error ?? new Error('Arena transaction failed');
        };
    }));
}

/** Atomically restore a browser/PWA item and remove one Arena review event. */
export async function undoBrowserArenaReview(
    item: LearningItem,
    commitKey: string,
    commitId: string,
): Promise<void> {
    return withRetry((database) => new Promise((resolve, reject) => {
        const tx = database.transaction([STORES.learningItems, STORES.syncState], 'readwrite');
        const itemStore = tx.objectStore(STORES.learningItems);
        const syncStore = tx.objectStore(STORES.syncState);
        let operationError: Error | null = null;

        const commitRequest = syncStore.get(commitKey);
        commitRequest.onerror = () => {
            operationError = commitRequest.error ?? new Error('Failed to read Arena collection snapshot');
            tx.abort();
        };
        commitRequest.onsuccess = () => {
            const previousCollectionState = commitRequest.result?.value?.previous_collection_state;
            const reviewsRequest = syncStore.get('browser_review_results');
            reviewsRequest.onerror = () => {
                operationError = reviewsRequest.error ?? new Error('Failed to read browser review results');
                tx.abort();
            };
            reviewsRequest.onsuccess = () => {
                const reviews = (reviewsRequest.result?.value as Array<Record<string, unknown>> | undefined) ?? [];
                itemStore.put(item);
                if (previousCollectionState !== undefined) {
                    syncStore.put({ key: 'precision_collection_state', value: previousCollectionState });
                }
                syncStore.put({
                    key: 'browser_review_results',
                    value: reviews.filter((result) => result.arena_commit_id !== commitId),
                });
                syncStore.delete(commitKey);
            };
        };

        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(operationError ?? tx.error ?? new Error('Arena undo transaction aborted'));
        tx.onerror = () => {
            operationError ??= tx.error ?? new Error('Arena undo transaction failed');
        };
    }));
}

export async function getChangedDocuments(sinceSyncVersion: number): Promise<Document[]> {
    const all = await getAll<Document>(STORES.documents);
    return all.filter(d => (d.sync_version || 0) > sinceSyncVersion && d.is_local_only !== true && d.metadata?.isLocalOnly !== true);
}

export async function getChangedExtracts(sinceSyncVersion: number): Promise<Extract[]> {
    const all = await getAll<Extract>(STORES.extracts);
    return all.filter(e => (e.sync_version || 0) > sinceSyncVersion);
}

export async function getChangedLearningItems(sinceSyncVersion: number): Promise<LearningItem[]> {
    const all = await getAll<LearningItem>(STORES.learningItems);
    return all.filter(i => (i.sync_version || 0) > sinceSyncVersion);
}

export async function bulkPutDocuments(docs: Document[]): Promise<void> {
    return withRetry((database) => {
        const tx = database.transaction([STORES.documents, ...legacyFenceStores], 'readwrite');
        const store = tx.objectStore(STORES.documents);
        let failure: unknown;
        for (const doc of docs) {
            const read = store.get(doc.id);
            read.onsuccess = async () => {
              try {
                const existing = read.result as Document | undefined;
                const localOnly = existing?.is_local_only === true || doc.is_local_only === true
                    || existing?.metadata?.isLocalOnly === true || doc.metadata?.isLocalOnly === true;
                const excluded = existing?.is_ai_excluded === true || doc.is_ai_excluded === true
                    || existing?.metadata?.isAiExcluded === true || doc.metadata?.isAiExcluded === true;
                const changed = existing && (localOnly !== (existing.is_local_only === true) || excluded !== (existing.is_ai_excluded === true));
                const next = { ...doc, is_local_only: localOnly, is_ai_excluded: excluded,
                    privacy_version: existing ? (existing.privacy_version ?? 1) + (changed ? 1 : 0) : 1 };
                await rejectStaleDocumentMutation(tx, doc.id, existing, next);
                store.put(next);
              } catch (error) {
                failure = error;
                try { tx.abort(); } catch { /* already aborted */ }
              }
            };
        }
        return new Promise((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(failure ?? tx.error);
        });
    });
}

export async function bulkPutExtracts(extracts: Extract[]): Promise<void> {
    return withRetry((database) => {
        const tx = database.transaction(STORES.extracts, 'readwrite');
        const store = tx.objectStore(STORES.extracts);
        for (const ext of extracts) {
            store.put(ext);
        }
        return new Promise((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    });
}

export async function bulkPutLearningItems(items: LearningItem[]): Promise<void> {
    return withRetry((database) => {
        const tx = database.transaction(STORES.learningItems, 'readwrite');
        const store = tx.objectStore(STORES.learningItems);
        for (const item of items) {
            store.put(item);
        }
        return new Promise((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    });
}

export interface MarketingCaptureFixtureTransaction {
    documents: Document[];
    extracts: Extract[];
    learningItems: LearningItem[];
    files: StoredFile[];
    metadata: unknown;
    auxiliary: Record<string, unknown>;
}

/**
 * Replace a disposable marketing capture database in one transaction.
 * The namespace guard is deliberately inside the repository boundary so no
 * caller can accidentally repurpose this destructive operation for user data.
 */
export async function replaceMarketingCaptureFixture(
    fixture: MarketingCaptureFixtureTransaction,
): Promise<void> {
    const databaseName = configuredDatabaseName();
    if (!isMarketingCaptureNamespace(databaseName)) {
        throw new Error('Refusing to replace fixture outside a validated marketing capture namespace');
    }

    return withRetry((database) => new Promise<void>((resolve, reject) => {
        if (database.name !== databaseName) {
            reject(new Error('Active IndexedDB connection does not match the capture namespace'));
            return;
        }
        const storeNames = [
            STORES.documents,
            STORES.extracts,
            STORES.learningItems,
            STORES.files,
            STORES.syncState,
        ];
        const tx = database.transaction(storeNames, 'readwrite');
        const documents = tx.objectStore(STORES.documents);
        const extracts = tx.objectStore(STORES.extracts);
        const learningItems = tx.objectStore(STORES.learningItems);
        const files = tx.objectStore(STORES.files);
        const syncState = tx.objectStore(STORES.syncState);

        documents.clear();
        extracts.clear();
        learningItems.clear();
        files.clear();
        syncState.clear();
        fixture.documents.forEach((record) => documents.put(record));
        fixture.extracts.forEach((record) => extracts.put(record));
        fixture.learningItems.forEach((record) => learningItems.put(record));
        fixture.files.forEach((record) => files.put(record));
        syncState.put({ key: 'marketing_fixture_v2:metadata', value: fixture.metadata });
        Object.entries(fixture.auxiliary).forEach(([key, value]) => {
            syncState.put({ key: `marketing_fixture_v2:${key}`, value });
        });

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Marketing fixture transaction failed'));
        tx.onabort = () => reject(tx.error ?? new Error('Marketing fixture transaction aborted'));
    }));
}

export interface ImageAsset {
    id: string;
    mime_type: string;
    file_name?: string;
    byte_size: number;
    sha256: string;
    width?: number;
    height?: number;
    created_at: string;
    /** base64 payload (no data: prefix) */
    base64_data: string;
    reference_count?: number;
    is_referenced?: boolean;
    sync_version?: number;
}

/**
 * Create an image asset record. The caller is responsible for computing the
 * sha256 and deduplication — use findImageAssetBySha256 first.
 */
export async function createImageAsset(asset: Partial<ImageAsset>): Promise<ImageAsset> {
    const now = new Date().toISOString();
    const record: ImageAsset = {
        id: asset.id || uuidv4(),
        mime_type: asset.mime_type || 'application/octet-stream',
        file_name: asset.file_name,
        byte_size: asset.byte_size ?? 0,
        sha256: asset.sha256 || '',
        width: asset.width,
        height: asset.height,
        created_at: asset.created_at || now,
        base64_data: asset.base64_data || '',
        reference_count: asset.reference_count ?? 0,
        is_referenced: asset.is_referenced ?? false,
        sync_version: 0,
    };
    return put(STORES.imageAssets, record);
}

export async function getImageAsset(id: string): Promise<ImageAsset | null> {
    return getById<ImageAsset>(STORES.imageAssets, id);
}

export async function findImageAssetBySha256(sha256: string): Promise<ImageAsset | null> {
    const matches = await getByIndex<ImageAsset>(STORES.imageAssets, 'by_sha256', sha256);
    return matches[0] ?? null;
}

export async function listImageAssets(): Promise<ImageAsset[]> {
    const assets = await getAll<ImageAsset>(STORES.imageAssets);
    return assets.sort((a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
}

export async function updateImageAsset(id: string, updates: Partial<ImageAsset>): Promise<ImageAsset> {
    const existing = await getImageAsset(id);
    if (!existing) throw new Error(`Image asset ${id} not found`);
    const updated: ImageAsset = { ...existing, ...updates, id };
    return put(STORES.imageAssets, updated);
}

export async function deleteImageAsset(id: string): Promise<void> {
    return deleteById(STORES.imageAssets, id);
}

export async function getChangedImageAssets(sinceSyncVersion: number): Promise<ImageAsset[]> {
    const all = await getAll<ImageAsset>(STORES.imageAssets);
    return all.filter((asset) => (asset.sync_version || 0) > sinceSyncVersion);
}

export async function bulkPutImageAssets(assets: ImageAsset[]): Promise<void> {
    return withRetry((database) => {
        const tx = database.transaction(STORES.imageAssets, 'readwrite');
        const store = tx.objectStore(STORES.imageAssets);
        for (const asset of assets) {
            store.put(asset);
        }
        return new Promise((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    });
}

// ---------------------------------------------------------------------------
// Podcast feeds & episodes (browser-mode podcast subscriptions)
//
// Mirrors the Rust podcast tables (`podcast_feeds` / `podcast_episodes`) using
// snake_case field names so values can be normalized with `toCamelCase` by the
// browser backend before reaching the UI. Only metadata + playback state are
// stored here — never audio bytes.
// ---------------------------------------------------------------------------

export interface PodcastFeedRecord {
    id: string;
    title: string;
    description: string | null;
    image_url: string | null;
    author: string | null;
    language: string | null;
    link: string | null;
    feed_url: string;
    last_fetched: string | null;
    subscribed_at: string;
    sort_order: number;
    auto_transcribe: boolean;
    transcribe_language: string | null;
}

export interface PodcastEpisodeRecord {
    id: string;
    feed_id: string;
    guid: string | null;
    title: string;
    description: string | null;
    published_date: string | null;
    duration: number | null; // seconds
    audio_url: string;
    audio_type: string | null;
    file_size: number | null;
    image_url: string | null;
    link: string | null;
    played: boolean;
    playback_position: number; // seconds
    date_added: string;
    transcript_text: string | null;
    transcript_status: string;
    transcript_error: string | null;
    transcribed_at: string | null;
}

export async function subscribePodcastFeed(feed: Partial<PodcastFeedRecord> & { id: string; feed_url: string }): Promise<PodcastFeedRecord> {
    const now = new Date().toISOString();
    // Preserve a previously stored subscription timestamp when re-subscribing
    // (e.g. refresh path upserts the same feed id) so subscribed_at is stable.
    const existing = await getPodcastFeed(feed.id);
    const record: PodcastFeedRecord = {
        id: feed.id,
        title: feed.title ?? 'Untitled Podcast',
        description: feed.description ?? null,
        image_url: feed.image_url ?? null,
        author: feed.author ?? null,
        language: feed.language ?? null,
        link: feed.link ?? null,
        feed_url: feed.feed_url,
        last_fetched: feed.last_fetched ?? now,
        subscribed_at: existing?.subscribed_at ?? feed.subscribed_at ?? now,
        sort_order: existing?.sort_order ?? feed.sort_order ?? 0,
        auto_transcribe: existing?.auto_transcribe ?? feed.auto_transcribe ?? false,
        transcribe_language: existing?.transcribe_language ?? feed.transcribe_language ?? null,
    };
    return put(STORES.podcastFeeds, record);
}

export async function getPodcastFeeds(): Promise<PodcastFeedRecord[]> {
    const feeds = await getAll<PodcastFeedRecord>(STORES.podcastFeeds);
    return feeds.sort((a, b) =>
        new Date(b.subscribed_at).getTime() - new Date(a.subscribed_at).getTime()
    );
}

export async function getPodcastFeed(id: string): Promise<PodcastFeedRecord | null> {
    return getById<PodcastFeedRecord>(STORES.podcastFeeds, id);
}

export async function getPodcastFeedByUrl(url: string): Promise<PodcastFeedRecord | null> {
    const matches = await getByIndex<PodcastFeedRecord>(STORES.podcastFeeds, 'by_feed_url', url);
    return matches[0] ?? null;
}

export async function renamePodcastFeed(id: string, title: string): Promise<void> {
    const existing = await getPodcastFeed(id);
    if (!existing) return;
    await put(STORES.podcastFeeds, { ...existing, title });
}

export async function deletePodcastFeed(id: string): Promise<void> {
    return deleteById(STORES.podcastFeeds, id);
}

/**
 * Upsert episodes for a feed. Existing episodes (matched by `id`, which already
 * encodes guid/audioUrl) keep their `played` / `playback_position` state; only
 * metadata fields are refreshed. New episodes are inserted.
 */
export async function upsertPodcastEpisodes(episodes: PodcastEpisodeRecord[]): Promise<void> {
    if (episodes.length === 0) return;
    const now = new Date().toISOString();
    // Read existing rows first so we preserve playback state without mixing
    // reads into the write transaction.
    const existing = new Map<string, PodcastEpisodeRecord>();
    for (const ep of episodes) {
        const cur = await getById<PodcastEpisodeRecord>(STORES.podcastEpisodes, ep.id);
        if (cur) existing.set(ep.id, cur);
    }
    return withRetry((database) => {
        const tx = database.transaction(STORES.podcastEpisodes, 'readwrite');
        const store = tx.objectStore(STORES.podcastEpisodes);
        for (const ep of episodes) {
            const prev = existing.get(ep.id);
            const record: PodcastEpisodeRecord = {
                ...ep,
                played: prev?.played ?? ep.played ?? false,
                playback_position: prev?.playback_position ?? ep.playback_position ?? 0,
                transcript_text: prev?.transcript_text ?? ep.transcript_text ?? null,
                transcript_status: prev?.transcript_status ?? ep.transcript_status ?? 'none',
                transcript_error: prev?.transcript_error ?? ep.transcript_error ?? null,
                transcribed_at: prev?.transcribed_at ?? ep.transcribed_at ?? null,
                date_added: prev?.date_added ?? ep.date_added ?? now,
            };
            store.put(record);
        }
        return new Promise<void>((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    });
}

export async function getPodcastEpisodes(opts: { feedId?: string | null; includePlayed?: boolean } = {}): Promise<PodcastEpisodeRecord[]> {
    const { feedId = null, includePlayed = true } = opts;
    let episodes: PodcastEpisodeRecord[];
    if (feedId) {
        episodes = await getByIndex<PodcastEpisodeRecord>(STORES.podcastEpisodes, 'by_feed_id', feedId);
    } else {
        episodes = await getAll<PodcastEpisodeRecord>(STORES.podcastEpisodes);
    }
    if (!includePlayed) {
        episodes = episodes.filter((e) => !e.played);
    }
    // Newest first by published date; fall back to date_added.
    return episodes.sort((a, b) => {
        const at = new Date(a.published_date || a.date_added).getTime();
        const bt = new Date(b.published_date || b.date_added).getTime();
        return bt - at;
    });
}

export async function getPodcastEpisode(id: string): Promise<PodcastEpisodeRecord | null> {
    return getById<PodcastEpisodeRecord>(STORES.podcastEpisodes, id);
}

export async function markPodcastEpisodePlayed(id: string, played: boolean): Promise<void> {
    const existing = await getPodcastEpisode(id);
    if (!existing) return;
    await put(STORES.podcastEpisodes, { ...existing, played });
}

export async function updatePodcastEpisodePosition(id: string, position: number): Promise<void> {
    const existing = await getPodcastEpisode(id);
    if (!existing) return;
    await put(STORES.podcastEpisodes, { ...existing, playback_position: position });
}

export async function getPodcastEpisodePosition(id: string): Promise<number> {
    const existing = await getPodcastEpisode(id);
    return existing?.playback_position ?? 0;
}

export async function deleteEpisodesForFeed(feedId: string): Promise<void> {
    const episodes = await getByIndex<PodcastEpisodeRecord>(STORES.podcastEpisodes, 'by_feed_id', feedId);
    return withRetry((database) => {
        const tx = database.transaction(STORES.podcastEpisodes, 'readwrite');
        const store = tx.objectStore(STORES.podcastEpisodes);
        for (const ep of episodes) {
            store.delete(ep.id);
        }
        return new Promise<void>((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    });
}
