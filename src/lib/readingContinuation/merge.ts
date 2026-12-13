import { union, type Span } from "./evidence";
import { compareKey, type Key, type Intent, type State, type Flag } from "./model";

// Input is an already authenticated, generation-scoped operation set. Keep
// every maximal write: discarding a losing concurrent write makes a later
// replacement of the winner depend on delivery order.
export type Field = Flag | "intent" | "priority";
export type Write = {
  key: Key;
  field: Field;
  observed: readonly Key[];
  compensation: boolean;
  after: State;
};
export interface Display {
  key: Key;
  token: Key | null;
}
const identity = (key: Key) => JSON.stringify([key[1], key[2]]);
const at = (n: number | null | undefined) => n ?? -Infinity;
const compare = (a: number, b: number) => (a < b ? -1 : a > b ? 1 : 0);
function rank(i: Intent) {
  if (i.skip !== null) return 1;
  return i.source === "Manual" ? 2 : 0;
}
function order(a: Write, b: Write) {
  const field = a.field;
  if (field === "intent") {
    const x = a.after.intent,
      y = b.after.intent;
    return (
      rank(x) - rank(y) ||
      compare(at(x.gate?.at), at(y.gate?.at)) ||
      compare(at(x.skip), at(y.skip)) ||
      compareKey(a.key, b.key)
    );
  }
  if (field !== "priority" && a.after[field] !== b.after[field]) return a.after[field] ? 1 : -1;
  return compareKey(a.key, b.key);
}
function combineIntent(winner: Intent, heads: Write[]) {
  const result = { ...winner };
  for (const {
    after: { intent },
  } of heads) {
    if (intent.skip === null) continue;
    result.skip = Math.max(at(result.skip), intent.skip);
    if (intent.demoted !== null) result.demoted = Math.max(at(result.demoted), intent.demoted);
    result.resume = null;
  }
  return result;
}

export function projectReplica(
  seed: State,
  initialTicket: Key,
  writes: readonly Write[],
  displays: readonly Display[]
) {
  const state = { ...seed };
  const all = new Map<string, Write>();
  const bytes = new Map<string, string>();
  function remember(event: Write | Display) {
    const id = identity(event.key);
    const encoded = JSON.stringify(event);
    if (bytes.has(id) && bytes.get(id) !== encoded) throw Error("Conflicting operation identity");
    bytes.set(id, encoded);
    return id;
  }
  for (const event of writes) all.set(remember(event), event);
  const pending = new Set<string>();
  const superseded = new Set<string>();
  // Causal predecessors must have a smaller Lamport clock. This also gives
  // a topological order for propagating unresolved dependencies.
  for (const w of [...all.values()].sort((a, b) => compareKey(a.key, b.key))) {
    for (const key of w.observed) {
      const id = identity(key);
      const parent = all.get(id);
      if (!parent || pending.has(id)) {
        pending.add(identity(w.key));
        continue;
      }
      if (compareKey(parent.key, key) !== 0 || BigInt(key[0]) >= BigInt(w.key[0]))
        throw Error("Invalid causal context");
    }
    if (!pending.has(identity(w.key)))
      for (const key of w.observed) {
        const id = identity(key);
        if (all.get(id)?.field === w.field) superseded.add(id);
      }
  }
  const heads = new Map<Field, Write[]>();
  for (const [id, w] of all) {
    if (pending.has(id) || superseded.has(id)) continue;
    const group = heads.get(w.field) ?? [];
    group.push(w);
    heads.set(w.field, group);
  }
  const conflicts = new Set<Field>();
  for (const [field, group] of heads) {
    group.sort((a, b) => compareKey(a.key, b.key));
    const real = group.filter((w) => !w.compensation);
    const candidates = real.length ? real : group;
    if (
      group.length > 1 &&
      (real.length || new Set(group.map((w) => JSON.stringify(w.after[field]))).size > 1)
    )
      conflicts.add(field);
    const winner = candidates.reduce((a, b) => (order(a, b) > 0 ? a : b));
    if (field === "intent") state.intent = combineIntent(winner.after.intent, candidates);
    else if (field === "priority") state.priority = winner.after.priority;
    else state[field] = winner.after[field];
  }
  let ticket = initialTicket,
    consumed = false;
  for (const display of displays) {
    remember(display);
    if (compareKey(display.key, ticket) > 0) ticket = display.key;
    if (display.token && state.intent.resume && !compareKey(display.token, state.intent.resume))
      consumed = true;
  }
  return { state, ticket, consumed, heads, conflicts, pending };
}

export interface ScopedWrite extends Write {
  document: string;
  generation: string;
  parentId?: string;
}

export interface ScopedDisplay extends Display {
  document: string;
  generation: string;
}

export interface PositionWrite {
  key: Key;
  document: string;
  generation: string;
  revision: string;
  anchor: string;
  observed: readonly Key[];
}

export interface EvidenceWrite {
  id: string;
  document: string;
  generation: string;
  revision: string;
  part: string;
  ranges: readonly Span[];
}

export interface GenerationTombstone {
  document: string;
  generation: string;
  key: Key;
}

export interface GenerationMergeInput {
  document: string;
  generation: string;
  seed: State;
  initialTicket: Key;
  aliases?: ReadonlyMap<string, string> | Record<string, string>;
  knownParents?: ReadonlySet<string>;
  tombstones?: readonly GenerationTombstone[];
  writes?: readonly ScopedWrite[];
  displays?: readonly ScopedDisplay[];
  positions?: readonly PositionWrite[];
  evidence?: readonly EvidenceWrite[];
}

export function resolveAlias(
  id: string,
  aliases?: ReadonlyMap<string, string> | Record<string, string>
): string {
  if (!aliases) return id;
  let current = id;
  const seen = new Set<string>();
  while (!seen.has(current)) {
    seen.add(current);
    const next = aliases instanceof Map ? aliases.get(current) : (aliases as Record<string, string>)[current];
    if (!next || next === current) break;
    current = next;
  }
  return current;
}

export function projectGeneration(input: GenerationMergeInput) {
  const canonicalDoc = resolveAlias(input.document, input.aliases);
  const tombstoned = (input.tombstones ?? []).some(
    (t) =>
      resolveAlias(t.document, input.aliases) === canonicalDoc && t.generation === input.generation
  );

  const pendingParents = new Set<string>();
  const activeWrites: Write[] = [];
  for (const w of input.writes ?? []) {
    if (
      resolveAlias(w.document, input.aliases) !== canonicalDoc ||
      w.generation !== input.generation
    )
      continue;
    if (tombstoned) continue;
    if (w.parentId !== undefined && input.knownParents) {
      const canonicalParent = resolveAlias(w.parentId, input.aliases);
      if (!input.knownParents.has(canonicalParent)) {
        pendingParents.add(identity(w.key));
        continue;
      }
    }
    activeWrites.push(w);
  }

  const activeDisplays: Display[] = tombstoned
    ? []
    : (input.displays ?? []).filter(
        (d) =>
          resolveAlias(d.document, input.aliases) === canonicalDoc &&
          d.generation === input.generation
      );

  const replica = projectReplica(input.seed, input.initialTicket, activeWrites, activeDisplays);

  const positionsByRev = new Map<string, PositionWrite[]>();
  const seenPos = new Map<string, string>();
  if (!tombstoned) {
    for (const p of input.positions ?? []) {
      if (
        resolveAlias(p.document, input.aliases) !== canonicalDoc ||
        p.generation !== input.generation
      )
        continue;
      const id = identity(p.key);
      const encoded = JSON.stringify({ ...p, document: canonicalDoc });
      if (seenPos.has(id) && seenPos.get(id) !== encoded)
        throw Error("Conflicting position identity");
      seenPos.set(id, encoded);
      const list = positionsByRev.get(p.revision) ?? [];
      list.push({ ...p, document: canonicalDoc });
      positionsByRev.set(p.revision, list);
    }
  }

  const position = new Map<string, PositionWrite>();
  const alternativePositions = new Map<string, PositionWrite[]>();
  for (const [rev, list] of positionsByRev) {
    const byId = new Map(list.map((p) => [identity(p.key), p]));
    const supersededPos = new Set<string>();
    for (const p of list) {
      for (const obs of p.observed) {
        const oid = identity(obs);
        if (byId.has(oid)) supersededPos.add(oid);
      }
    }
    const maximal = [...byId.entries()]
      .filter(([id]) => !supersededPos.has(id))
      .map(([, p]) => p)
      .sort((a, b) => compareKey(a.key, b.key));
    if (maximal.length) {
      position.set(rev, maximal[maximal.length - 1]);
      if (maximal.length > 1) alternativePositions.set(rev, maximal);
    }
  }

  const evidence = new Map<string, Span[]>();
  const seenEvidence = new Map<string, string>();
  if (!tombstoned) {
    for (const ev of input.evidence ?? []) {
      if (
        resolveAlias(ev.document, input.aliases) !== canonicalDoc ||
        ev.generation !== input.generation
      )
        continue;
      const encoded = JSON.stringify({ ...ev, document: canonicalDoc });
      if (seenEvidence.has(ev.id) && seenEvidence.get(ev.id) !== encoded)
        throw Error("Conflicting evidence identity");
      seenEvidence.set(ev.id, encoded);
      const bucketKey = JSON.stringify([ev.revision, ev.part]);
      evidence.set(bucketKey, union([...(evidence.get(bucketKey) ?? []), ...ev.ranges]));
    }
  }

  return {
    ...replica,
    tombstoned,
    pendingParents,
    position,
    alternativePositions,
    evidence,
  };
}
