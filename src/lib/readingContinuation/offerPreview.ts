import { instant } from "./calendar";
import { compareKey, eligible, type Key, type Offer, type Phase, type State } from "./model";
import { Projection, type OfferLane } from "./projection";

export interface QueueScopeSnapshot {
  owner: string;
  scope: string;
  /** Existing run ID when recovering a foreground session. */
  run?: string;
  /** Real host must compute these IDs using hard filters before applying a limit. */
  members: ReadonlySet<string>;
  seen: ReadonlySet<string>;
  failed: ReadonlySet<string>;
}

interface ProjectedRow {
  document: string;
  state: State;
  ticket: Key;
  deleted: boolean;
  allowed: boolean;
  repair: boolean;
  consumedTokens?: Key[];
}
interface LocalCursor {
  phase: Phase;
  run?: string;
  seen?: string[];
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export interface OfferCandidate {
  document: string;
  generation: string;
  contentRevision: string;
  intentHeads: Key[];
  reason: OfferLane;
}

export interface OfferPreviewDetails {
  owner: string;
  phase: Phase;
  revision: string;
  ids: string[];
  reasons: OfferLane[];
  ready: number;
  waiting: number;
  needsReview: number;
  activeDocument: string | null;
  seen: string[];
  topCandidate: OfferCandidate | null;
}

interface ProjectedRowWithGeneration extends ProjectedRow {
  generation?: string;
  heads?: Record<string, Key[]>;
}

/** Preview never advances the durable cursor. Unlike the one-time migration
 * scan, it reads only projected metadata and does not open the documents store. */
export async function readOfferPreview(
  db: IDBDatabase,
  snapshot: QueueScopeSnapshot,
  now: number,
  limit: number
) {
  const details = await readOfferPreviewInternal(db, snapshot, now, limit, false);
  if (!details) return null;
  return {
    phase: details.phase,
    revision: details.revision,
    ids: details.ids,
    ready: details.ready,
    waiting: details.waiting,
    needsReview: details.needsReview,
  };
}

export async function readOfferPreviewDetails(
  db: IDBDatabase,
  snapshot: QueueScopeSnapshot,
  now: number,
  limit: number
): Promise<OfferPreviewDetails | null> {
  return readOfferPreviewInternal(db, snapshot, now, limit, true);
}

async function readOfferPreviewInternal(
  db: IDBDatabase,
  snapshot: QueueScopeSnapshot,
  now: number,
  limit: number,
  includeTopCandidate: boolean
): Promise<OfferPreviewDetails | null> {
  instant(now);
  if (!snapshot.owner || !snapshot.scope) throw Error("Missing reading scope");
  const stores = includeTopCandidate
    ? ["reading_owners", "reading_scopes", "reading_projection", "documents"]
    : ["reading_owners", "reading_scopes", "reading_projection"];
  const tx = db.transaction(stores, "readonly");
  const [owner, cursor] = await Promise.all([
    result<{ epoch: number; writable: boolean; clock: string } | undefined>(
      tx.objectStore("reading_owners").get(snapshot.owner)
    ),
    result<(LocalCursor & { active?: string }) | undefined>(
      tx.objectStore("reading_scopes").get(JSON.stringify([snapshot.owner, snapshot.scope]))
    ),
  ]);
  if (owner?.epoch !== 2 || !owner.writable) return null;
  const phase = cursor?.phase ?? "R";
  const seen = new Set(snapshot.seen);
  let activeDocument: string | null = null;
  let runSeen: string[] = [];
  if (snapshot.run && cursor?.run === snapshot.run) {
    activeDocument = cursor.active || null;
    runSeen = [...(cursor.seen ?? [])];
    for (const id of runSeen) seen.add(id);
  }
  const staged = await result<ProjectedRowWithGeneration[]>(
    tx.objectStore("reading_projection").index("by_owner").getAll(snapshot.owner)
  );
  const rows: Offer[] = [];
  const byDoc = new Map<string, ProjectedRowWithGeneration>();
  let ready = 0;
  let waiting = 0;
  let needsReview = 0;
  for (const row of staged) {
    if (row.deleted || !snapshot.members.has(row.document)) continue;
    byDoc.set(row.document, row);
    const invite = row.state.intent.resume;
    const repair = row.repair !== false;
    const offer: Offer = {
      ...row.state,
      id: row.document,
      ticket: row.ticket,
      consumed:
        invite !== null && (row.consumedTokens ?? []).some((key) => compareKey(key, invite) === 0),
      live: true,
      allowed: row.allowed === true,
      matches: true,
      repair,
    };
    if (repair) needsReview++;
    if (eligible(offer, now)) ready++;
    else if (eligible(offer, Infinity)) waiting++;
    if (!seen.has(offer.id) && !snapshot.failed.has(offer.id)) rows.push(offer);
  }
  const pairs = new Projection(rows, now).previewWithLanes(phase, limit);
  const ids = pairs.map((p) => p.id);
  const reasons = pairs.map((p) => p.lane);
  let topCandidate: OfferCandidate | null = null;
  if (includeTopCandidate && pairs.length > 0) {
    const top = pairs[0];
    const row = byDoc.get(top.id);
    const source = await result<
      { _deleted?: boolean; content_hash?: string; content_updated_at?: string } | undefined
    >(tx.objectStore("documents").get(top.id));
    const contentRevision = source?.content_hash || source?.content_updated_at;
    if (row?.generation && source && !source._deleted && contentRevision) {
      topCandidate = {
        document: top.id,
        generation: row.generation,
        contentRevision,
        intentHeads: row.heads?.intent ?? [],
        reason: top.lane,
      };
    }
  }
  return {
    owner: snapshot.owner,
    phase,
    revision: owner.clock,
    ids,
    reasons,
    ready,
    waiting,
    needsReview,
    activeDocument,
    seen: runSeen,
    topCandidate,
  };
}

/** Eligibility overlay for the existing Queue listing. Migrated rows are
 * decided by projection, never by the legacy date or recency heuristic.
 * Deliberately read-only: rendering a list must not spend an automatic turn. */
export async function readQueueEligibility(db: IDBDatabase, now: number) {
  instant(now);
  const tx = db.transaction(["reading_owners", "reading_projection"], "readonly");
  const owners = await result<Array<{ key: string; epoch: number; writable: boolean }>>(
    tx.objectStore("reading_owners").getAll()
  );
  const index = tx.objectStore("reading_projection").index("by_owner");
  const active = await Promise.all(
    owners.filter(({ epoch }) => epoch === 2).map(async ({ key, writable }) =>
      ({ writable, rows: await result<ProjectedRow[]>(index.getAll(key)) })
    )
  );
  const readings = new Map<string, { ready: boolean; release: number | null }>();
  for (const { writable, rows } of active) {
    for (const row of rows) {
      if (row.deleted) continue;
      if (readings.has(row.document)) {
        readings.set(row.document, { ready: false, release: null });
        continue;
      }
      const offer: Offer = {
        ...row.state,
        id: row.document, ticket: row.ticket, live: true, matches: true,
        allowed: row.allowed === true, repair: row.repair !== false, consumed: false,
      };
      const boundaries = [offer.intent.gate?.at, offer.intent.skip].filter((at): at is number => typeof at === "number");
      readings.set(row.document, {
        ready: writable && eligible(offer, now),
        release: boundaries.length ? Math.max(...boundaries) : null,
      });
    }
  }
  return readings;
}
