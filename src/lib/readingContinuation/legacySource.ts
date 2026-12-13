import type { Calendar } from "./calendar";
import { compareId } from "./model";
import { stageLegacyDocuments, type LegacyDocument, type Seed } from "./migration";

interface Captured {
  legacy: LegacyDocument;
  rawSnapshot: string;
  beforeEligible: boolean;
}

const rawKeys = {
  id: "id",
  fileType: "file_type",
  collection: "collection_id",
  rawDate: "next_reading_date",
  archived: "is_archived",
  dismissed: "is_dismissed",
  explicitPriority: "priority_explicitly_set",
  prioritySlider: "priority_slider",
  priorityRating: "priority_rating",
  priorityScore: "priority_score",
  intervalModifier: "interval_modifier",
  stability: "stability",
  difficulty: "difficulty",
  readingCount: "reading_count",
  reps: "reps",
  streak: "consecutive_count",
  timeSpent: "total_time_spent",
  reviewed: "date_last_reviewed",
  firstReviewed: "first_reviewed_at",
  contentHash: "content_hash",
  contentUpdatedAt: "content_updated_at",
  localOnly: "is_local_only",
  aiExcluded: "is_ai_excluded",
  privacyVersion: "privacy_version",
  removed: "_deleted",
} as const;

const validFlag = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === false ||
  value === true ||
  value === 0 ||
  value === 1;
const positive = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0;
const numberOrNull = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function capture(record: Record<string, unknown>, legacyNow: string): Captured {
  if (typeof record.id !== "string" || !record.id) throw Error("Invalid legacy document identity");
  const rawDate = record.next_reading_date;
  const date =
    rawDate == null ? null : typeof rawDate === "string" ? rawDate : "Malformed legacy date";
  const archived = Boolean(record.is_archived);
  const dismissed = Boolean(record.is_dismissed);
  const removed = Boolean(record._deleted);
  const lifecycleKnown =
    validFlag(record.is_archived) && validFlag(record.is_dismissed) && validFlag(record._deleted);
  // Legacy browser due queue checks the raw text lexically and treats an empty
  // date as absent. Preserve that baseline when reporting the eligibility diff.
  const beforeEligible =
    !archived && !dismissed && !removed && (!rawDate || String(rawDate) <= legacyNow);
  const rawSnapshot = JSON.stringify(
    Object.fromEntries(Object.entries(rawKeys).map(([name, key]) => [name, record[key] ?? null]))
  );
  return {
    legacy: {
      id: record.id,
      date,
      previouslyScheduled:
        positive(record.reading_count) ||
        positive(record.reps) ||
        record.first_reviewed_at != null ||
        record.date_last_reviewed != null,
      explicitPriority:
        record.priority_explicitly_set === true || record.priority_explicitly_set === 1,
      prioritySlider: numberOrNull(record.priority_slider),
      priorityRating: numberOrNull(record.priority_rating),
      done: false,
      archived,
      dismissed,
      suspended: false,
      removed,
      allowed: !removed,
      lifecycleKnown,
    },
    beforeEligible,
    rawSnapshot,
  };
}

/** Legacy IndexedDB has no covering index for schedule columns. Its cursor
 * deserializes one document at a time during this one-off preview. Only
 * whitelisted metadata survives the iteration, and the offer path never
 * runs this scan. No source records are written. */
async function scan(tx: IDBTransaction, now: number): Promise<Captured[]> {
  return new Promise((resolve, reject) => {
    const captured: Captured[] = [];
    const legacyNow = new Date(now).toISOString();
    const request = tx.objectStore("documents").openCursor();
    let failure: unknown;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(captured);
        return;
      }
      try {
        captured.push(capture(cursor.value, legacyNow));
        cursor.continue();
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.addEventListener("abort", () =>
      reject(failure ?? tx.error ?? Error("Legacy snapshot interrupted"))
    );
    request.onerror = () => reject(request.error);
  });
}

export interface LegacySchedulePreview {
  manifest: string;
  rows: Array<{ seed: Seed; rawSnapshot: string }>;
  beforeEligibleIds: string[];
  unexplainedReleaseIds: string[];
}

export async function previewLegacySchedule(
  db: IDBDatabase,
  calendar: Calendar,
  seedActor: string
): Promise<LegacySchedulePreview> {
  const captured = await scan(db.transaction("documents", "readonly"), calendar.now);
  return buildPreview(captured, calendar, seedActor);
}

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  );
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function buildPreview(
  captured: Captured[],
  calendar: Calendar,
  seedActor: string
): Promise<LegacySchedulePreview> {
  captured.sort((a, b) => compareId(a.legacy.id, b.legacy.id));
  const seeds = stageLegacyDocuments(
    captured.map((row) => row.legacy),
    calendar,
    seedActor
  );
  const before = new Set(captured.filter((row) => row.beforeEligible).map((row) => row.legacy.id));
  const raw = captured.map((row) => row.rawSnapshot);
  const input = JSON.stringify([
    "plethora:reading-legacy-indexeddb:v1",
    calendar.now,
    seedActor,
    calendar.zone,
    raw,
  ]);
  return {
    manifest: await sha256(input),
    rows: seeds.map((seed, index) => ({ seed, rawSnapshot: raw[index] })),
    beforeEligibleIds: [...before],
    unexplainedReleaseIds: seeds
      .filter((seed) => seed.eligible && !before.has(seed.id))
      .map((seed) => seed.id),
  };
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const canonical = (value: unknown) =>
  JSON.stringify(value, (_, object) =>
    object && typeof object === "object" && !Array.isArray(object)
      ? Object.fromEntries(
          Object.keys(object)
            .sort()
            .map((key) => [key, object[key]])
        )
      : object
  );

interface StagedRecord {
  owner: string;
  generation: string;
  ordinal: number;
  document: string;
  rawSnapshot: string;
  rawSha256: string;
  seed: string;
}

/** Read all three stores in the same readonly snapshot. Web Crypto runs
 * afterwards so no asynchronous digest holds open an IndexedDB transaction. */
export async function verifyStagedRehearsal(
  db: IDBDatabase,
  owner: string,
  generation: string,
  calendar: Calendar,
  seedActor: string
): Promise<{ total: number; repairIds: string[]; unexplainedReleaseIds: string[] }> {
  const tx = db.transaction(
    ["documents", "reading_migration_runs", "reading_migration_rows"],
    "readonly"
  );
  const [source, header, staged] = await Promise.all([
    scan(tx, calendar.now),
    requestResult<{ cursor: number; manifest: string } | undefined>(
      tx.objectStore("reading_migration_runs").get(JSON.stringify([owner, generation]))
    ),
    requestResult<StagedRecord[]>(
      tx.objectStore("reading_migration_rows").index("by_owner").getAll(owner)
    ),
  ]);
  const current = await buildPreview(source, calendar, seedActor);
  if (!header || header.manifest !== current.manifest || header.cursor !== current.rows.length)
    throw Error("Migration source or cursor changed");
  const rows = staged
    .filter((row) => row.generation === generation)
    .sort((a, b) => a.ordinal - b.ordinal);
  if (rows.length !== current.rows.length) throw Error("Migration row count changed");
  for (let offset = 0; offset < rows.length; offset += 256) {
    await Promise.all(
      rows.slice(offset, offset + 256).map(async (row, index) => {
        const expected = current.rows[offset + index];
        if (
          row.ordinal !== offset + index + 1 ||
          row.document !== expected.seed.id ||
          row.rawSnapshot !== expected.rawSnapshot ||
          row.seed !== canonical(expected.seed) ||
          row.rawSha256 !== (await sha256(row.rawSnapshot))
        )
          throw Error("Migration row changed or needs repair");
      })
    );
  }
  return {
    total: rows.length,
    repairIds: current.rows.filter((row) => row.seed.repair !== null).map((row) => row.seed.id),
    unexplainedReleaseIds: current.unexplainedReleaseIds,
  };
}

export interface LegacyMigrationReport {
  total: number;
  readyBefore: number;
  readyAfter: number;
  unexplainedReleases: number;
  repairRows: Array<{ id: string; reason: NonNullable<Seed["repair"]> }>;
}

/** No raw date, metadata, bodies, or staging identity cross the app bridge. */
export function reportLegacyMigration(preview: LegacySchedulePreview): LegacyMigrationReport {
  return {
    total: preview.rows.length,
    readyBefore: preview.beforeEligibleIds.length,
    readyAfter: preview.rows.filter(({ seed }) => seed.eligible).length,
    unexplainedReleases: preview.unexplainedReleaseIds.length,
    repairRows: preview.rows.flatMap(({ seed }) =>
      seed.repair ? [{ id: seed.id, reason: seed.repair }] : []
    ),
  };
}
