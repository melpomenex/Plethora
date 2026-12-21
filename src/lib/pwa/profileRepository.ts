/**
 * Scoped ProfileRepository, v13 IDB stores, v12->v13 shadow migration,
 * guest archive export/reimport, temporary memory-only sessions, and logout fencing.
 *
 * Implements docs/pwa-production/architecture.md (Workstream 03).
 */

import { CHUNK_SIZE_BYTES, computeBlobSha256, readBlobAsArrayBuffer } from "../browser-file-store";
import { createPwaCommandError } from "./errors";

export const PWA_PROFILE_STORES = {
  control: "pwa_control",
  profiles: "pwa_profiles",
  rows: "pwa_rows",
  objects: "pwa_objects",
  chunks: "pwa_chunks",
  receipts: "pwa_receipts",
  outbox: "pwa_outbox",
  inbox: "pwa_inbox",
  packs: "pwa_packs",
  intents: "pwa_intents",
  migration: "pwa_migration",
  lease: "pwa_lease",
} as const;

export type ProfileMode = "guest" | "temporary";

export interface ProfileControlState {
  key: "origin-control";
  activePersistentProfile: string | null;
  generation: number;
  schemaMinWriter: number;
  sessionBarrier: number;
  offlineNoRefreshBarrier: boolean;
  migrationState: "none" | "in_progress" | "completed" | "quarantined";
  migrationTargetProfile?: string;
}

export interface ProfileRecord {
  id: string;
  mode: ProfileMode;
  environment: string;
  libraryId: string | null;
  migrationGeneration: number;
  lastCheckpoint: number;
  offlinePermitted: boolean;
}

export interface ScopedRow<T = Record<string, unknown>> {
  key: string; // `${profile}\u001f${generationOfData}\u001f${kind}\u001f${id}`
  profile: string;
  generationOfData: number;
  kind: string;
  id: string;
  revision: number;
  body: T;
  deleted: boolean;
  sourceClock: number;
}

export interface StagedObjectRecord {
  key: string; // `${profile}\u001f${objectUUID}`
  profile: string;
  objectUUID: string;
  filename: string;
  size: number;
  sha256: string;
  mime: string;
  state: "staged" | "committed" | "quarantined";
  chunkCount: number;
  refs: number;
  createdAt: number;
}

export interface ObjectChunkRecord {
  key: string; // `${profile}\u001f${objectUUID}\u001f${index}`
  profile: string;
  objectUUID: string;
  index: number;
  blob: Blob;
  digest: string;
}

export interface CommitReceipt {
  key: string; // `${profile}\u001f${opId}`
  profile: string;
  opId: string;
  resultId: string;
  inputDigest: string;
  committedAt: number;
}

export interface RowPatch {
  kind: string;
  id: string;
  body: Record<string, unknown>;
  deleted?: boolean;
  objectRefIncrement?: string;
  objectRefDecrement?: string;
}

export interface GuestExportArchive {
  schemaVersion: 1;
  exportedAt: string;
  profileId: string;
  rows: ScopedRow[];
  objects: Array<{
    objectUUID: string;
    filename: string;
    mime: string;
    size: number;
    sha256: string;
    base64Data: string;
  }>;
  manifestSha256: string;
}

export function makeRowKey(profile: string, generationOfData: number, kind: string, id: string): string {
  return `${profile}\u001f${generationOfData}\u001f${kind}\u001f${id}`;
}

export function makeObjectKey(profile: string, objectUUID: string): string {
  return `${profile}\u001f${objectUUID}`;
}

export function makeChunkKey(profile: string, objectUUID: string, index: number): string {
  return `${profile}\u001f${objectUUID}\u001f${index}`;
}

export function makeReceiptKey(profile: string, opId: string): string {
  return `${profile}\u001f${opId}`;
}

export function installPwaProfileStores(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(PWA_PROFILE_STORES.control)) {
    db.createObjectStore(PWA_PROFILE_STORES.control, { keyPath: "key" });
  }
  if (!db.objectStoreNames.contains(PWA_PROFILE_STORES.profiles)) {
    db.createObjectStore(PWA_PROFILE_STORES.profiles, { keyPath: "id" });
  }
  if (!db.objectStoreNames.contains(PWA_PROFILE_STORES.rows)) {
    const store = db.createObjectStore(PWA_PROFILE_STORES.rows, { keyPath: "key" });
    store.createIndex("by_owner_kind", ["profile", "generationOfData", "kind"], { unique: false });
  }
  if (!db.objectStoreNames.contains(PWA_PROFILE_STORES.objects)) {
    db.createObjectStore(PWA_PROFILE_STORES.objects, { keyPath: "key" });
  }
  if (!db.objectStoreNames.contains(PWA_PROFILE_STORES.chunks)) {
    db.createObjectStore(PWA_PROFILE_STORES.chunks, { keyPath: "key" });
  }
  if (!db.objectStoreNames.contains(PWA_PROFILE_STORES.receipts)) {
    db.createObjectStore(PWA_PROFILE_STORES.receipts, { keyPath: "key" });
  }
  for (const storeName of [
    PWA_PROFILE_STORES.outbox,
    PWA_PROFILE_STORES.inbox,
    PWA_PROFILE_STORES.packs,
    PWA_PROFILE_STORES.intents,
    PWA_PROFILE_STORES.migration,
    PWA_PROFILE_STORES.lease,
  ]) {
    if (!db.objectStoreNames.contains(storeName)) {
      db.createObjectStore(storeName, { keyPath: "key" });
    }
  }
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IDB request failed"));
  });
}

function safeAbortTx(tx: IDBTransaction): void {
  if (typeof tx.abort === "function") {
    try {
      tx.abort();
    } catch {
      /* already closed */
    }
  }
}

function idbTxDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IDB transaction aborted"));
  });
}

export class ProfileRepository {
  constructor(
    private readonly db: IDBDatabase,
    readonly profileId: string,
    readonly generationOfData: number
  ) {}

  async read<T = Record<string, unknown>>(kind: string, id: string): Promise<ScopedRow<T> | null> {
    const tx = this.db.transaction([PWA_PROFILE_STORES.rows], "readonly");
    const row = await idbReq<ScopedRow<T> | undefined>(
      tx.objectStore(PWA_PROFILE_STORES.rows).get(makeRowKey(this.profileId, this.generationOfData, kind, id))
    );
    await idbTxDone(tx);
    return row && !row.deleted ? row : null;
  }

  async listPage<T = Record<string, unknown>>(
    kind: string,
    options: { offset?: number; limit?: number; includeDeleted?: boolean } = {}
  ): Promise<ScopedRow<T>[]> {
    const tx = this.db.transaction([PWA_PROFILE_STORES.rows], "readonly");
    const store = tx.objectStore(PWA_PROFILE_STORES.rows);
    let all: ScopedRow<T>[];
    if (typeof IDBKeyRange !== "undefined") {
      const idx = store.index("by_owner_kind");
      all = await idbReq<ScopedRow<T>[]>(
        idx.getAll(IDBKeyRange.only([this.profileId, this.generationOfData, kind]))
      );
    } else {
      const raw = await idbReq<ScopedRow<T>[]>(store.getAll());
      all = raw.filter(
        (r) =>
          r.profile === this.profileId &&
          r.generationOfData === this.generationOfData &&
          r.kind === kind
      );
    }
    await idbTxDone(tx);
    const filtered = options.includeDeleted ? all : all.filter((r) => !r.deleted);
    const offset = options.offset ?? 0;
    const limit = options.limit ?? filtered.length;
    return filtered.slice(offset, offset + limit);
  }

  /**
   * Stage an original file/blob in 4 MiB chunks outside the visible namespace,
   * verifying SHA-256 before committing the staged object descriptor.
   */
  async stageOriginal(
    file: File | Blob,
    filename = "file.bin",
    expectedSha256?: string
  ): Promise<StagedObjectRecord> {
    const sha256 = await computeBlobSha256(file);
    if (expectedSha256 && sha256 !== expectedSha256) {
      throw createPwaCommandError({
        code: "invalid",
        command: "stage_original",
        feature: "F12",
        retryable: false,
        messageKey: "pwa.storage.sha256_mismatch",
      });
    }

    const objectUUID =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

    const totalBytes = file.size;
    const chunkCount = Math.max(1, Math.ceil(totalBytes / CHUNK_SIZE_BYTES));
    const chunks: ObjectChunkRecord[] = [];
    for (let i = 0; i < chunkCount; i += 1) {
      const start = i * CHUNK_SIZE_BYTES;
      const end = Math.min(totalBytes, start + CHUNK_SIZE_BYTES);
      const slice = file.slice(start, end);
      const digest = await computeBlobSha256(slice);
      chunks.push({
        key: makeChunkKey(this.profileId, objectUUID, i),
        profile: this.profileId,
        objectUUID,
        index: i,
        blob: slice,
        digest,
      });
    }

    const record: StagedObjectRecord = {
      key: makeObjectKey(this.profileId, objectUUID),
      profile: this.profileId,
      objectUUID,
      filename,
      size: totalBytes,
      sha256,
      mime: file.type || "application/octet-stream",
      state: "staged",
      chunkCount,
      refs: 0,
      createdAt: Date.now(),
    };

    const tx = this.db.transaction([PWA_PROFILE_STORES.objects, PWA_PROFILE_STORES.chunks], "readwrite");
    const objStore = tx.objectStore(PWA_PROFILE_STORES.objects);
    const chunkStore = tx.objectStore(PWA_PROFILE_STORES.chunks);
    await idbReq(objStore.put(record));
    for (const chunk of chunks) {
      await idbReq(chunkStore.put(chunk));
    }
    await idbTxDone(tx);
    return record;
  }

  /**
   * Commit scoped row mutations + object ref changes + idempotent receipt in one transaction.
   */
  async commit(
    expectedSessionGeneration: number,
    expectedRevisions: Readonly<Record<string, number>>,
    operationId: string,
    patches: readonly RowPatch[]
  ): Promise<CommitReceipt> {
    const inputDigest = JSON.stringify(patches);
    const tx = this.db.transaction(
      [
        PWA_PROFILE_STORES.control,
        PWA_PROFILE_STORES.rows,
        PWA_PROFILE_STORES.objects,
        PWA_PROFILE_STORES.receipts,
      ],
      "readwrite"
    );

    const controlStore = tx.objectStore(PWA_PROFILE_STORES.control);
    const control = await idbReq<ProfileControlState | undefined>(controlStore.get("origin-control"));
    if (control && control.generation !== expectedSessionGeneration) {
      safeAbortTx(tx);
      throw createPwaCommandError({
        code: "conflict",
        command: "profile_commit",
        feature: "F60",
        retryable: false,
        messageKey: "pwa.storage.stale_session_generation",
      });
    }

    const receiptStore = tx.objectStore(PWA_PROFILE_STORES.receipts);
    const existingReceipt = await idbReq<CommitReceipt | undefined>(
      receiptStore.get(makeReceiptKey(this.profileId, operationId))
    );
    if (existingReceipt) {
      if (existingReceipt.inputDigest !== inputDigest) {
        safeAbortTx(tx);
        throw createPwaCommandError({
          code: "conflict",
          command: "profile_commit",
          feature: "F12",
          retryable: false,
          messageKey: "pwa.storage.idempotency_mismatch",
        });
      }
      await idbTxDone(tx);
      return existingReceipt;
    }

    const rowStore = tx.objectStore(PWA_PROFILE_STORES.rows);
    const objStore = tx.objectStore(PWA_PROFILE_STORES.objects);
    const now = Date.now();

    for (const patch of patches) {
      const rowKey = makeRowKey(this.profileId, this.generationOfData, patch.kind, patch.id);
      const current = await idbReq<ScopedRow | undefined>(rowStore.get(rowKey));
      const expectedRev = expectedRevisions[`${patch.kind}:${patch.id}`];
      const currentRev = current?.revision ?? 0;
      if (expectedRev !== undefined && currentRev !== expectedRev) {
        safeAbortTx(tx);
        throw createPwaCommandError({
          code: "conflict",
          command: "profile_commit",
          feature: "F13",
          retryable: true,
          messageKey: "pwa.storage.revision_conflict",
        });
      }

      if (patch.objectRefIncrement) {
        const objKey = makeObjectKey(this.profileId, patch.objectRefIncrement);
        const obj = await idbReq<StagedObjectRecord | undefined>(objStore.get(objKey));
        if (!obj) {
          safeAbortTx(tx);
          throw createPwaCommandError({
            code: "invalid",
            command: "profile_commit",
            feature: "F02",
            retryable: false,
            messageKey: "pwa.storage.missing_staged_object",
          });
        }
        await idbReq(
          objStore.put({
            ...obj,
            state: "committed",
            refs: obj.refs + 1,
          })
        );
      }

      if (patch.objectRefDecrement) {
        const objKey = makeObjectKey(this.profileId, patch.objectRefDecrement);
        const obj = await idbReq<StagedObjectRecord | undefined>(objStore.get(objKey));
        if (obj) {
          await idbReq(
            objStore.put({
              ...obj,
              refs: Math.max(0, obj.refs - 1),
            })
          );
        }
      }

      await idbReq(
        rowStore.put({
          key: rowKey,
          profile: this.profileId,
          generationOfData: this.generationOfData,
          kind: patch.kind,
          id: patch.id,
          revision: currentRev + 1,
          body: patch.body,
          deleted: Boolean(patch.deleted),
          sourceClock: now,
        } satisfies ScopedRow)
      );
    }

    const receipt: CommitReceipt = {
      key: makeReceiptKey(this.profileId, operationId),
      profile: this.profileId,
      opId: operationId,
      resultId: patches[0]?.id ?? operationId,
      inputDigest,
      committedAt: now,
    };
    await idbReq(receiptStore.put(receipt));
    await idbTxDone(tx);
    return receipt;
  }

  async getObjectBlob(objectUUID: string): Promise<Blob | null> {
    const tx = this.db.transaction([PWA_PROFILE_STORES.objects, PWA_PROFILE_STORES.chunks], "readonly");
    const obj = await idbReq<StagedObjectRecord | undefined>(
      tx.objectStore(PWA_PROFILE_STORES.objects).get(makeObjectKey(this.profileId, objectUUID))
    );
    if (!obj) {
      await idbTxDone(tx);
      return null;
    }
    const parts: Blob[] = [];
    const chunkStore = tx.objectStore(PWA_PROFILE_STORES.chunks);
    for (let i = 0; i < obj.chunkCount; i += 1) {
      const chunk = await idbReq<ObjectChunkRecord | undefined>(
        chunkStore.get(makeChunkKey(this.profileId, objectUUID, i))
      );
      if (!chunk) {
        await idbTxDone(tx);
        return null;
      }
      parts.push(chunk.blob);
    }
    await idbTxDone(tx);
    return new Blob(parts, { type: obj.mime });
  }
}

/**
 * Shadow migration from v12 unscoped stores into a fresh scoped guest profile in v13.
 * Preserves v12 stores intact until verification succeeds; handles QuotaExceededError safely.
 */
export async function migrateV12ToV13(
  db: IDBDatabase,
  options: { targetProfileId?: string; environment?: string } = {}
): Promise<{
  status: "completed" | "already_migrated" | "quota_aborted";
  profileId: string;
  migratedDocuments: number;
  migratedExtracts: number;
  migratedLearningItems: number;
}> {
  const controlTx = db.transaction([PWA_PROFILE_STORES.control], "readonly");
  const existingControl = await idbReq<ProfileControlState | undefined>(
    controlTx.objectStore(PWA_PROFILE_STORES.control).get("origin-control")
  );
  await idbTxDone(controlTx);

  if (existingControl?.migrationState === "completed" && existingControl.activePersistentProfile) {
    return {
      status: "already_migrated",
      profileId: existingControl.activePersistentProfile,
      migratedDocuments: 0,
      migratedExtracts: 0,
      migratedLearningItems: 0,
    };
  }

  const profileId =
    options.targetProfileId ??
    existingControl?.migrationTargetProfile ??
    (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `guest-${Date.now()}`);

  const readLegacyStore = async (storeName: string): Promise<Record<string, unknown>[]> => {
    if (!db.objectStoreNames.contains(storeName)) return [];
    const tx = db.transaction([storeName], "readonly");
    const items = await idbReq<Record<string, unknown>[]>(tx.objectStore(storeName).getAll());
    await idbTxDone(tx);
    return items || [];
  };

  const legacyDocs = await readLegacyStore("documents");
  const legacyExtracts = await readLegacyStore("extracts");
  const legacyItems = await readLegacyStore("learningItems");

  const repo = new ProfileRepository(db, profileId, 1);
  try {
    const patches: RowPatch[] = [
      ...legacyDocs.map((doc) => ({
        kind: "document",
        id: String(doc.id),
        body: doc,
      })),
      ...legacyExtracts.map((ext) => ({
        kind: "extract",
        id: String(ext.id),
        body: ext,
      })),
      ...legacyItems.map((item) => ({
        kind: "learningItem",
        id: String(item.id),
        body: item,
      })),
    ];

    if (patches.length > 0) {
      await repo.commit(0, {}, `v12-shadow-migration-${profileId}`, patches);
    }

    const tx = db.transaction([PWA_PROFILE_STORES.control, PWA_PROFILE_STORES.profiles], "readwrite");
    await idbReq(
      tx.objectStore(PWA_PROFILE_STORES.profiles).put({
        id: profileId,
        mode: "guest",
        environment: options.environment ?? "local",
        libraryId: null,
        migrationGeneration: 1,
        lastCheckpoint: Date.now(),
        offlinePermitted: true,
      } satisfies ProfileRecord)
    );
    await idbReq(
      tx.objectStore(PWA_PROFILE_STORES.control).put({
        key: "origin-control",
        activePersistentProfile: profileId,
        generation: 1,
        schemaMinWriter: 13,
        sessionBarrier: 0,
        offlineNoRefreshBarrier: false,
        migrationState: "completed",
        migrationTargetProfile: profileId,
      } satisfies ProfileControlState)
    );
    await idbTxDone(tx);

    return {
      status: "completed",
      profileId,
      migratedDocuments: legacyDocs.length,
      migratedExtracts: legacyExtracts.length,
      migratedLearningItems: legacyItems.length,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "QuotaExceededError") {
      return {
        status: "quota_aborted",
        profileId,
        migratedDocuments: 0,
        migratedExtracts: 0,
        migratedLearningItems: 0,
      };
    }
    throw err;
  }
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function exportGuestArchive(
  db: IDBDatabase,
  profileId: string,
  generationOfData = 1
): Promise<GuestExportArchive> {
  const repo = new ProfileRepository(db, profileId, generationOfData);
  const kinds = ["document", "extract", "learningItem", "collection", "tag"];
  const rows: ScopedRow[] = [];
  for (const kind of kinds) {
    const kindRows = await repo.listPage(kind);
    rows.push(...kindRows);
  }

  const tx = db.transaction([PWA_PROFILE_STORES.objects], "readonly");
  const allObjects = await idbReq<StagedObjectRecord[]>(tx.objectStore(PWA_PROFILE_STORES.objects).getAll());
  await idbTxDone(tx);

  const profileObjects = allObjects.filter((o) => o.profile === profileId && o.refs > 0);
  const exportedObjects: GuestExportArchive["objects"] = [];
  for (const obj of profileObjects) {
    const blob = await repo.getObjectBlob(obj.objectUUID);
    if (!blob) continue;
    const base64Data = arrayBufferToBase64(await readBlobAsArrayBuffer(blob));
    exportedObjects.push({
      objectUUID: obj.objectUUID,
      filename: obj.filename,
      mime: obj.mime,
      size: obj.size,
      sha256: obj.sha256,
      base64Data,
    });
  }

  const payload = {
    schemaVersion: 1 as const,
    exportedAt: new Date().toISOString(),
    profileId,
    rows,
    objects: exportedObjects,
  };
  const manifestSha256 = await computeBlobSha256(new Blob([JSON.stringify(payload)]));
  return { ...payload, manifestSha256 };
}

export async function importGuestArchive(
  db: IDBDatabase,
  archive: GuestExportArchive,
  targetProfileId: string,
  generationOfData = 1
): Promise<{ importedRows: number; importedObjects: number }> {
  const { manifestSha256, ...rest } = archive;
  const computedManifest = await computeBlobSha256(new Blob([JSON.stringify(rest)]));
  if (computedManifest !== manifestSha256) {
    throw createPwaCommandError({
      code: "invalid",
      command: "import_guest_archive",
      feature: "F12",
      retryable: false,
      messageKey: "pwa.export.manifest_checksum_mismatch",
    });
  }

  const repo = new ProfileRepository(db, targetProfileId, generationOfData);
  const uuidMap = new Map<string, string>();

  for (const obj of archive.objects) {
    const blob = base64ToBlob(obj.base64Data, obj.mime);
    const staged = await repo.stageOriginal(blob, obj.filename, obj.sha256);
    uuidMap.set(obj.objectUUID, staged.objectUUID);
  }

  const patches: RowPatch[] = archive.rows.map((row) => {
    const body = { ...row.body };
    const origUuid = typeof body.objectUUID === "string" ? body.objectUUID : undefined;
    const newUuid = origUuid ? uuidMap.get(origUuid) : undefined;
    if (newUuid) {
      body.objectUUID = newUuid;
    }
    return {
      kind: row.kind,
      id: row.id,
      body,
      deleted: row.deleted,
      objectRefIncrement: newUuid,
    };
  });

  if (patches.length > 0) {
    const ctrlTx = db.transaction([PWA_PROFILE_STORES.control], "readonly");
    const ctrl = await idbReq<ProfileControlState | undefined>(
      ctrlTx.objectStore(PWA_PROFILE_STORES.control).get("origin-control")
    );
    await idbTxDone(ctrlTx);
    await repo.commit(ctrl?.generation ?? 0, {}, `import-archive-${manifestSha256}`, patches);
  }

  return { importedRows: patches.length, importedObjects: uuidMap.size };
}

export const MAX_TEMP_ORIGINAL_BYTES = 32 * 1024 * 1024;
export const TEMP_IDLE_WARN_MS = 4 * 60 * 1000;
export const TEMP_IDLE_LOCK_MS = 5 * 60 * 1000;

/**
 * Pure in-memory repository for shared-computer temporary mode (F60).
 * Writes nothing to IndexedDB, localStorage, cookies, or caches.
 */
export class TemporarySessionRepository {
  private readonly rows = new Map<string, ScopedRow>();
  private readonly blobs = new Map<string, { blob: Blob; sha256: string; filename: string }>();
  private locked = false;
  private pendingChanges = 0;
  private passphraseHash: string | null = null;

  async setPassphrase(passphrase: string): Promise<void> {
    this.passphraseHash = await computeBlobSha256(new Blob([passphrase]));
  }

  isLocked(): boolean {
    return this.locked;
  }

  lock(): void {
    this.locked = true;
  }

  async unlock(passphrase: string): Promise<boolean> {
    if (!this.passphraseHash) return false;
    const hash = await computeBlobSha256(new Blob([passphrase]));
    if (hash === this.passphraseHash) {
      this.locked = false;
      return true;
    }
    return false;
  }

  getPendingCount(): number {
    return this.pendingChanges;
  }

  async stageOriginal(file: File | Blob, filename = "temp.bin"): Promise<string> {
    if (this.locked) {
      throw createPwaCommandError({
        code: "auth",
        command: "temp_stage",
        feature: "F60",
        retryable: false,
        messageKey: "pwa.temporary.session_locked",
      });
    }
    if (file.size > MAX_TEMP_ORIGINAL_BYTES) {
      throw createPwaCommandError({
        code: "invalid",
        command: "temp_stage",
        feature: "F60",
        retryable: false,
        messageKey: "pwa.temporary.file_too_large_32mib",
      });
    }
    const sha256 = await computeBlobSha256(file);
    const id = `temp-${this.blobs.size + 1}-${sha256.slice(0, 8)}`;
    this.blobs.set(id, { blob: file, sha256, filename });
    this.pendingChanges += 1;
    return id;
  }

  putRow(kind: string, id: string, body: Record<string, unknown>): void {
    if (this.locked) {
      throw createPwaCommandError({
        code: "auth",
        command: "temp_put",
        feature: "F60",
        retryable: false,
        messageKey: "pwa.temporary.session_locked",
      });
    }
    this.rows.set(`${kind}:${id}`, {
      key: `${kind}:${id}`,
      profile: "temporary",
      generationOfData: 0,
      kind,
      id,
      revision: 1,
      body,
      deleted: false,
      sourceClock: Date.now(),
    });
    this.pendingChanges += 1;
  }

  listRows(kind: string): ScopedRow[] {
    if (this.locked) return [];
    return Array.from(this.rows.values()).filter((r) => r.kind === kind && !r.deleted);
  }

  discardAndClose(confirmedDiscard: boolean): { closed: boolean; pendingCount: number } {
    if (this.pendingChanges > 0 && !confirmedDiscard) {
      return { closed: false, pendingCount: this.pendingChanges };
    }
    this.rows.clear();
    this.blobs.clear();
    this.pendingChanges = 0;
    this.locked = true;
    return { closed: true, pendingCount: 0 };
  }
}

export async function fencePersistentLogout(
  db: IDBDatabase,
  options: { isOnline: boolean }
): Promise<ProfileControlState> {
  const tx = db.transaction([PWA_PROFILE_STORES.control], "readwrite");
  const store = tx.objectStore(PWA_PROFILE_STORES.control);
  const current = (await idbReq<ProfileControlState | undefined>(store.get("origin-control"))) ?? {
    key: "origin-control" as const,
    activePersistentProfile: null,
    generation: 0,
    schemaMinWriter: 13,
    sessionBarrier: 0,
    offlineNoRefreshBarrier: false,
    migrationState: "none" as const,
  };
  const next: ProfileControlState = {
    ...current,
    activePersistentProfile: null,
    generation: current.generation + 1,
    sessionBarrier: current.sessionBarrier + 1,
    offlineNoRefreshBarrier: !options.isOnline,
  };
  await idbReq(store.put(next));
  await idbTxDone(tx);
  return next;
}
