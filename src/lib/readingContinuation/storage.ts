import type { DocumentPosition } from "../../types/position";
import { Calendar, type Zone } from "./calendar";
import { Projection } from "./projection";
import {
  successor,
  type Phase,
  compensate,
  decide,
  type Action,
  type Flag,
  type State,
  type Key,
  type Offer,
} from "./model";

// Keep the generation and owner in every durable identity. Never infer an
// enabled owner from store presence or from a legacy document row.
const stores = [
  "reading_owners",
  "reading_projection",
  "reading_operations",
  "reading_receipts",
  "reading_scopes",
  "reading_evidence",
  "reading_snapshots",
  "reading_migration_runs",
  "reading_migration_rows",
  "reading_checkpoints",
] as const;
export function installReadingStores(database: IDBDatabase) {
  for (const name of stores) {
    if (database.objectStoreNames.contains(name)) continue;
    const store = database.createObjectStore(name, { keyPath: "key" });
    store.createIndex("by_owner", "owner");
    if (name === "reading_migration_rows") {
      store.createIndex("by_document", ["owner", "generation", "document"], { unique: true });
    }
    if (name === "reading_projection") {
      store.createIndex("by_release", ["owner", "releaseMs"]);
      store.createIndex("by_live_document", ["owner", "liveDocument"], { unique: true });
    }
    if (name === "reading_operations") {
      store.createIndex("by_history", ["owner", "document", "generation", "pending"]);
      store.createIndex("by_outbox", ["owner", "queued"]);
    }
    if (name === "reading_receipts")
      store.createIndex("by_activation", ["owner", "activation"], { unique: true });
    if (name === "reading_evidence")
      store.createIndex("by_revision", ["owner", "document", "generation", "revision"]);
  }
}

export interface Command {
  version: 2;
  owner: string;
  document: string;
  generation: string;
  request: string;
  now: number;
  zone: Zone;
  expected: Key[];
  mutation: { Decide: Action } | { Undo: string };
  checkpoint?: { revision: string; expectedRequest: string | null; position: DocumentPosition };
}

interface Activation extends Omit<Command, "mutation" | "checkpoint"> {
  mutation: { Activate: {
    scope: string;
    run: string;
    phase: Phase;
    revision: string;
    contentRevision: string;
    /** Full pre-limit membership and this run's unreadable sources. */
    members: string[];
    failed: string[];
  } };
  checkpoint?: never;
}
interface Scope {
  key: string;
  owner: string;
  phase: Phase;
  run: string;
  seen: string[];
  active: string;
}
interface ActivationReceipt {
  command: Activation;
  result: Committed;
}
interface Committed {
  key: Key;
  before: State;
  after: State;
}
interface Saved {
  command: Command;
  result: Committed;
}
interface Owner {
  key: string;
  actor: string;
  epoch: number;
  writable: boolean;
  clock: string;
  sequence: string;
}
interface Current {
  key: string;
  document: string;
  owner: string;
  generation: string;
  state: State;
  heads: Record<string, Key[]>;
  deleted: boolean;
  private: boolean;
  ticket: Key;
  allowed: boolean;
  repair: boolean;
  consumedTokens?: Key[];
}
function register(a: Action) {
  if (typeof a === "string") return "intent";
  if ("Flag" in a) return a.Flag[0];
  return "Priority" in a ? "priority" : "intent";
}

function next(value: string) {
  if (
    typeof value !== "string" ||
    !/^(0|[1-9]\d{0,19})$/.test(value) ||
    BigInt(value) >= 18446744073709551615n
  )
    throw Error("Invalid or exhausted counter. Export and repair before continuing.");
  return String(BigInt(value) + 1n);
}
function canonical(v: unknown): string {
  return JSON.stringify(v, (_, o) =>
    o && typeof o === "object" && !Array.isArray(o)
      ? Object.fromEntries(
          Object.keys(o)
            .sort()
            .map((k) => [k, o[k]])
        )
      : o
  );
}
function read<T>(store: IDBObjectStore | IDBIndex, key: IDBValidKey) {
  return new Promise<T | undefined>((resolve, reject) => {
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function validPosition(position: DocumentPosition): boolean {
  const within = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;
  const offset = (n?: number) => n === undefined || within(n, 0, 1);
  const text = (s: string, limit: number) => typeof s === "string" && s.length > 0 && new TextEncoder().encode(s).length <= limit;
  if (!position || typeof position !== "object") return false;
  switch (position.type) {
    case "page": return Number.isInteger(position.page) && within(position.page, 1, 4294967295) && offset(position.offset);
    case "scroll": return within(position.percent, 0, 100) && (position.element_id === undefined || text(position.element_id, 4096));
    case "cfi": return text(position.cfi, 8192) && offset(position.offset);
    case "time": return Number.isInteger(position.seconds) && within(position.seconds, 0, 4294967295) &&
      (position.total_duration === undefined || (Number.isInteger(position.total_duration) &&
        within(position.total_duration, Math.max(1, position.seconds), 4294967295)));
    default: return false;
  }
}

// All reads are IDB requests on the same transaction. Awaiting a timer, network
// request or renderer here would allow the browser to auto-commit prematurely.
export function submit(db: IDBDatabase, owner: string, input: Command): Promise<Committed> {
  return transact(db, owner, input);
}

// The caller prepares content before entering this lease. Only the owner of
// the foreground renderer can verify the current filter and reveal the winner.
// The callback is synchronous so no write can interleave with validation.
export function activate(
  db: IDBDatabase,
  owner: string,
  proposal: Activation,
  revealIfCurrent: (document: string, phase: Phase, now: number) => boolean,
  signal?: AbortSignal
): Promise<Committed> {
  const frozen = structuredClone(proposal);
  return navigator.locks.request(
    "plethora-reading:" + owner,
    { mode: "exclusive", signal },
    async () => {
      return transact(
        db,
        owner,
        frozen,
        (id, p, now) => !signal?.aborted && revealIfCurrent(id, p, now)
      );
    }
  );
}
async function transact(
  db: IDBDatabase,
  owner: string,
  input: Command | Activation,
  reveal?: (id: string, p: Phase, now: number) => boolean
): Promise<Committed> {
  const cmd = structuredClone(input);
  if (
    cmd.version !== 2 ||
    cmd.owner !== owner ||
    [owner, cmd.document, cmd.generation, cmd.request].some((s) => typeof s !== "string" || !s)
  )
    throw Error("Invalid command identity");
  if (cmd.checkpoint) {
    const action = "Decide" in cmd.mutation ? cmd.mutation.Decide : null;
    if (!(action === "Continue" || action === "Skip" ||
      (action && typeof action === "object" && ("Pick" in action || ("Flag" in action && action.Flag[0] === "done" && action.Flag[1]))))) {
      throw Error("This action cannot change the reading position");
    }
  }
  const tx = db.transaction(
    [
      "reading_owners",
      "reading_projection",
      "reading_operations",
      "reading_receipts",
      "reading_scopes",
      "reading_checkpoints",
      "documents",
    ],
    "readwrite"
  );
  const finished = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? Error("Reading transaction aborted"));
  });
  const receipts = tx.objectStore("reading_receipts");
  const owners = tx.objectStore("reading_owners");
  const projection = tx.objectStore("reading_projection");
  const id = JSON.stringify([owner, cmd.document, cmd.generation]);
  const request = JSON.stringify([owner, cmd.request]);
  let result: Committed;
  try {
    const saved = await read<Saved | ActivationReceipt>(receipts, request);
    if (saved) {
      if (canonical(cmd) !== canonical(saved.command)) throw Error("Request ID already used");
      await finished;
      return saved.result;
    }
    const account = await read<Owner>(owners, owner);
    const row = await read<Current>(projection, id);
    if (
      !account ||
      account.epoch !== 2 ||
      account.writable !== true ||
      !row ||
      row.deleted ||
      row.owner !== owner ||
      row.generation !== cmd.generation ||
      row.document !== cmd.document
    )
      throw Error("Inactive generation or reading upgrade required");
    const source = await read<{ _deleted?: boolean; is_local_only?: boolean; content_hash?: string; content_updated_at?: string }>(
      tx.objectStore("documents"),
      cmd.document
    );
    if (!source || source._deleted) throw Error("Deleted source");
    const key: Key = [next(account.clock), account.actor, next(account.sequence)];
    const before = row.state;
    const calendar = new Calendar(cmd.now, cmd.zone);
    let after: State, action: Action;
    const activation = "Activate" in cmd.mutation ? cmd.mutation.Activate : null;
    if (activation) {
      const { scope, run, phase, revision, contentRevision } = activation;
      const scopes = tx.objectStore("reading_scopes");
      const scopeKey = JSON.stringify([owner, scope]);
      const cursor = await read<Scope>(scopes, scopeKey);
      const seen = cursor?.run === run ? cursor.seen : [];
      if (
        !scope ||
        !run ||
        !Object.hasOwn(successor, phase) ||
        !row.ticket ||
        account.clock !== revision ||
        (cursor?.phase ?? "R") !== phase ||
        !contentRevision ||
        (source.content_hash || source.content_updated_at) !== contentRevision ||
        canonical(row.heads.intent ?? []) !== canonical(cmd.expected)
      )
        throw Error("Stale or unreadable activation");

      const members = new Set(activation.members);
      const excluded = new Set([...seen, ...activation.failed]);
      const rows = await new Promise<Current[]>((resolve, reject) => {
        const request = projection.index("by_owner").getAll(owner);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const candidates: Offer[] = [];
      for (const candidate of rows) {
        if (candidate.deleted || !members.has(candidate.document) || excluded.has(candidate.document)) continue;
        const invite = candidate.state.intent.resume;
        candidates.push({
          ...candidate.state,
          id: candidate.document,
          live: true,
          matches: true,
          allowed: candidate.allowed === true,
          repair: candidate.repair !== false,
          ticket: candidate.ticket,
          consumed: !!invite && (candidate.consumedTokens ?? []).some((t) => canonical(t) === canonical(invite)),
        });
      }
      const winner = new Projection(candidates, cmd.now).peek(phase);
      if (winner?.id !== cmd.document || reveal?.(cmd.document, phase, cmd.now) !== true)
        throw Error("Stale or unreadable activation");
      const token = before.intent.resume;
      const consumedTokens = row.consumedTokens ?? [];
      result = { key, before, after: before };
      scopes.put({
        key: scopeKey,
        owner,
        run,
        phase: successor[phase],
        active: cmd.document,
        seen: [...seen, cmd.document],
      });
      projection.put({
        ...row,
        ticket: key,
        consumedTokens: token && !winner.consumed ? [...consumedTokens, token] : consumedTokens,
      });
    } else {
      if ("Activate" in cmd.mutation) throw Error("Invalid activation");
      if ("Decide" in cmd.mutation) {
        action = cmd.mutation.Decide;
        after = decide(before, action, calendar, key);
      } else {
        const original = await read<Saved>(receipts, JSON.stringify([owner, cmd.mutation.Undo]));
        if (
          !original ||
          original.command.owner !== owner ||
          original.command.document !== cmd.document ||
          !("Decide" in original.command.mutation)
        )
          throw Error("Invalid undo target");
        action = original.command.mutation.Decide;
        after = compensate(
          before,
          { ...original.result, action, generation: original.command.generation },
          cmd.generation,
          cmd.expected
        );
      }
      const field = register(action);
      if (canonical(row.heads[field] ?? []) !== canonical(cmd.expected))
        throw Error("Stale reading decision");
      result = { before, after, key };
      const releaseMs = Math.max(
        after.intent.gate?.at ?? -Infinity,
        after.intent.skip ?? -Infinity
      );
      projection.put({ ...row, state: after, heads: { ...row.heads, [field]: [key] }, releaseMs });
    }
    if (cmd.checkpoint) {
      const { revision, expectedRequest, position } = cmd.checkpoint;
      if (!revision || (source.content_hash || source.content_updated_at) !== revision)
        throw Error("Reading source changed before saving the position");
      if (!validPosition(position)) throw Error("Invalid reading position");
      const checkpoints = tx.objectStore("reading_checkpoints");
      const previous = await read<{ request: string }>(checkpoints, id);
      if ((previous?.request ?? null) !== expectedRequest) throw Error("Reading position changed before saving");
      checkpoints.put({ key: id, owner, document: cmd.document, generation: cmd.generation,
        request: cmd.request, revision, position });
    }
    const { checkpoint: _localCheckpoint, ...wireCommand } = cmd;
    owners.put({ ...account, clock: key[0], sequence: key[2] });
    tx.objectStore("reading_operations").add({
      key: JSON.stringify([owner, key[1], key[2]]),
      owner,
      document: cmd.document,
      generation: cmd.generation,
      payload: activation
        ? { key, token: before.intent.resume }
        : { command: wireCommand, receipt: result, observed: row.heads },
      pending: 0,
      queued: row.private === false && !source.is_local_only ? 1 : 0,
    });
    receipts.add({
      key: request,
      owner,
      command: cmd,
      result,
      activation: activation ? cmd.request : undefined,
    });
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* Already aborted by IndexedDB. */
    }
    await finished.catch(() => {});
    throw error;
  }
  await finished;
  // Notifications contain no private source data. Delivery failure must never
  // convert a successful commit into an apparent failed write.
  try {
    const channel = new BroadcastChannel("plethora-reading-local");
    channel.postMessage("invalidate");
    channel.close();
  } catch {
    /* Reload projections on foreground in browsers without channels. */
  }
  return result;
}

export interface ReaderContext {
  owner: string;
  generation: string;
  revision: string;
  currentRequest: string | null;
  position: DocumentPosition | null;
  state: State;
  heads: Record<string, Key[]>;
}

export async function readerContext(db: IDBDatabase, document: string): Promise<ReaderContext | null> {
  const tx = db.transaction(["reading_owners", "reading_projection", "reading_checkpoints", "documents"], "readonly");
  const owners = await new Promise<Owner[]>((resolve, reject) => {
    const request = tx.objectStore("reading_owners").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const projections = tx.objectStore("reading_projection").index("by_live_document");
  const candidates = await Promise.all(owners.filter(({ epoch }) => epoch === 2).map(async (account) => ({
    account, row: await read<Current>(projections, [account.key, document]),
  })));
  const live = candidates.filter(({ row }) => Boolean(row && !row.deleted));
  if (!live.length) {
    if (owners.some(({ epoch }) => epoch !== 1)) throw Error("Reading schedule is unavailable");
    return null;
  }
  if (live.length !== 1) throw Error("Conflicting reading generations");
  const { account, row } = live[0];
  const owner = account.key;
  if (!account.writable) throw Error("Reading schedule is paused");
  if (!row || row.repair || row.owner !== owner || row.document !== document)
    throw Error("Reading schedule needs repair");
  const source = await read<{ _deleted?: boolean; content_hash?: string; content_updated_at?: string }>(
    tx.objectStore("documents"), document);
  const revision = source?.content_hash || source?.content_updated_at;
  if (!source || source._deleted || !revision) throw Error("Reading source revision is unavailable");
  const cp = await read<{ request: string; revision: string; position: DocumentPosition }>(
    tx.objectStore("reading_checkpoints"), row.key);
  return {
    owner, generation: row.generation, revision, currentRequest: cp?.request ?? null,
    position: cp?.revision === revision ? cp.position : null, state: row.state, heads: row.heads,
  };
}

export async function activeWritableOwner(db: IDBDatabase): Promise<string | null> {
  const tx = db.transaction(["reading_owners"], "readonly");
  const owners = await new Promise<Owner[]>((resolve, reject) => {
    const req = tx.objectStore("reading_owners").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return owners.find((o) => o.epoch === 2 && o.writable === true)?.key ?? null;
}

export async function clearReadingRun(
  db: IDBDatabase,
  owner: string,
  scope: string,
  run: string
): Promise<void> {
  if (!owner || !scope || !run) throw Error("Invalid reading run");
  const tx = db.transaction(["reading_owners", "reading_scopes"], "readwrite");
  const finished = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? Error("Reading transaction aborted"));
  });
  const account = await read<Owner>(tx.objectStore("reading_owners"), owner);
  if (!account || account.epoch !== 2 || account.writable !== true) {
    throw Error("Reading owner is not writable");
  }
  const key = JSON.stringify([owner, scope]);
  const existing = await read<Scope>(tx.objectStore("reading_scopes"), key);
  tx.objectStore("reading_scopes").put({
    key,
    owner,
    phase: existing?.phase ?? "R",
    run,
    seen: [],
    active: "",
  });
  await finished;
}

export interface UndoableReadingReceipt {
  requestId: string;
  owner: string;
  documentId: string;
  documentTitle: string;
  generation: string;
  field: string;
  heads: Key[];
  action: Action;
}

export async function listRecentReadingReceipts(
  db: IDBDatabase,
  limit = 10
): Promise<UndoableReadingReceipt[]> {
  const tx = db.transaction(
    ["reading_owners", "reading_receipts", "reading_projection", "documents"],
    "readonly"
  );
  const owners = await new Promise<Owner[]>((resolve, reject) => {
    const req = tx.objectStore("reading_owners").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const writableOwners = new Set(
    owners.filter((o) => o.epoch === 2 && o.writable === true).map((o) => o.key)
  );
  if (writableOwners.size === 0) return [];
  const allReceipts = await new Promise<Array<Saved & { key: string; owner: string; activation?: string }>>(
    (resolve, reject) => {
      const req = tx.objectStore("reading_receipts").getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }
  );
  const undone = new Set<string>();
  for (const rec of allReceipts) {
    if (!writableOwners.has(rec.owner) || rec.activation) continue;
    if ("Undo" in rec.command.mutation) {
      undone.add(JSON.stringify([rec.owner, rec.command.mutation.Undo]));
    }
  }
  const results: UndoableReadingReceipt[] = [];
  for (let i = allReceipts.length - 1; i >= 0 && results.length < limit; i--) {
    const rec = allReceipts[i];
    if (!writableOwners.has(rec.owner) || rec.activation) continue;
    if (!("Decide" in rec.command.mutation)) continue;
    if (undone.has(JSON.stringify([rec.owner, rec.command.request]))) continue;
    const action = rec.command.mutation.Decide;
    const field = register(action);
    const proj = await read<Current>(
      tx.objectStore("reading_projection"),
      JSON.stringify([rec.owner, rec.command.document, rec.command.generation])
    );
    if (!proj || proj.deleted) continue;
    const doc = await read<{ title?: string }>(tx.objectStore("documents"), rec.command.document);
    results.push({
      requestId: rec.command.request,
      owner: rec.owner,
      documentId: rec.command.document,
      documentTitle: doc?.title ?? "",
      generation: rec.command.generation,
      field,
      heads: proj.heads[field] ?? [],
      action,
    });
  }
  return results;
}

/** Apply a lifecycle flag through the reading-continuation journal when the
 * document is managed by an epoch-2 owner. Returns `null` for unactivated
 * legacy libraries so callers can fall back to updating `documents` directly. */
export async function submitFlagIfManaged(
  db: IDBDatabase,
  document: string,
  flag: Flag,
  value: boolean
): Promise<Committed | null> {
  const tx = db.transaction(["reading_owners", "reading_projection"], "readonly");
  const owners = await new Promise<Owner[]>((resolve, reject) => {
    const req = tx.objectStore("reading_owners").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const projections = tx.objectStore("reading_projection").index("by_live_document");
  const candidates = await Promise.all(
    owners
      .filter(({ epoch }) => epoch === 2)
      .map(async (account) => ({
        account,
        row: await read<Current>(projections, [account.key, document]),
      }))
  );
  const live = candidates.filter(({ row }) => Boolean(row && !row.deleted));
  if (!live.length) {
    if (owners.some(({ epoch }) => epoch !== 1)) {
      throw new Error("Reading schedule is unavailable");
    }
    return null;
  }
  if (live.length !== 1) throw new Error("Conflicting reading generations");
  const { account, row } = live[0];
  if (!account.writable) throw new Error("Reading schedule is paused");
  if (!row || row.repair || row.owner !== account.key || row.document !== document) {
    throw new Error("Reading schedule needs repair");
  }
  const action: Action = { Flag: [flag, value] };
  const field = register(action);
  const now = Date.now();
  const cmd: Command = {
    version: 2,
    owner: account.key,
    document,
    generation: row.generation,
    request:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `flag-${now}-${Math.random().toString(36).slice(2)}`,
    expected: row.heads[field] ?? [],
    now,
    zone: {
      name: "UTC",
      version: "flag",
      from: now - 86_400_000,
      until: now + 86_400_000,
      offsets: [[now - 86_400_000, 0]],
    },
    mutation: { Decide: action },
  };
  return submit(db, account.key, cmd);
}
