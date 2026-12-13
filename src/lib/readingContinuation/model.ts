import { Calendar, instant, type Gate } from "./calendar";

export type Key = readonly [string, string, string];
export type Phase = "R" | "F" | "P";
export type Flag = "done" | "archived" | "dismissed" | "suspended" | "removed";
export interface Intent {
  gate: Gate | null;
  source: "Manual" | "Continue" | "Legacy" | null;
  resume: Key | null;
  skip: number | null;
  demoted: number | null;
}
export interface State extends Record<Flag, boolean> {
  version: 2;
  priority: number;
  intent: Intent;
}
export type Action =
  | "Continue"
  | "Skip"
  | { Pick: string }
  | { Priority: number }
  | { Flag: [Flag, boolean] };
export function initial(): State {
  return {
    version: 2,
    priority: 50,
    done: false,
    archived: false,
    dismissed: false,
    suspended: false,
    removed: false,
    intent: { gate: null, source: null, resume: null, skip: null, demoted: null },
  };
}
export function legacyPriority(explicit: boolean, slider?: number, rating?: number) {
  if (Number.isFinite(slider) && (explicit || Math.round(slider!) > 0))
    return Math.max(0, Math.min(100, Math.round(slider!)));
  const r = Math.round(rating!);
  return r >= 1 && r <= 5 ? 20 * r - 10 : 50;
}
function counter(s: string) {
  if (typeof s !== "string" || !/^(0|[1-9]\d{0,19})$/.test(s) || BigInt(s) > 18446744073709551615n)
    throw new RangeError("Invalid operation counter");
  return BigInt(s);
}
function checkKey(key: Key) {
  if (!Array.isArray(key) || key.length !== 3 || typeof key[1] !== "string" || !key[1])
    throw new RangeError("Invalid key");
  counter(key[0]);
  counter(key[2]);
}
function active(s: State) {
  return !s.done && !s.archived && !s.suspended && !s.dismissed && !s.removed;
}
export function decide(s: State, a: Action, c: Calendar, key: Key): State {
  checkKey(key);
  if (s.version !== 2) throw new Error("Unknown schema");
  if (typeof a === "object" && "Priority" in a) {
    if (!Number.isInteger(a.Priority) || a.Priority < 0 || a.Priority > 100)
      throw new RangeError("Invalid priority");
    return { ...s, priority: a.Priority };
  }
  if (typeof a === "object" && "Flag" in a) {
    const [flag, value] = a.Flag;
    if (
      !["done", "archived", "dismissed", "suspended", "removed"].includes(flag) ||
      typeof value !== "boolean"
    )
      throw new Error("Invalid exclusion");
    return { ...s, [flag]: value };
  }
  if (typeof a === "string" && !active(s)) throw new Error("Inactive document");
  if (a === "Skip")
    return {
      ...s,
      intent: { ...s.intent, resume: null, skip: c.shift(1).at, demoted: c.shift(7).at },
    };
  const old = s.intent.gate;
  const preserve = a === "Continue" && old && instant(old.at) > c.now;
  const gate = a === "Continue" ? (preserve ? old : c.shift(1)) : c.pick(a.Pick);
  return {
    ...s,
    intent: {
      gate,
      source: a !== "Continue" ? "Manual" : preserve ? s.intent.source : "Continue",
      resume: key,
      skip: null,
      demoted: null,
    },
  };
}

// Metadata after projection of the winning intent and its token-specific receipt.
export interface Offer extends State {
  id: string;
  ticket: Key;
  consumed: boolean;
  live: boolean;
  allowed: boolean;
  matches: boolean;
  repair: boolean;
}
export const successor: Record<Phase, Phase> = { R: "F", F: "P", P: "R" };
const cmp = <T>(a: T, b: T) => (a < b ? -1 : a > b ? 1 : 0);
// Unicode scalar order equals unsigned UTF-8 order for normalized valid strings.
// JS relational operators use UTF-16, which misorders supplementary planes.
export function compareId(a: string, b: string) {
  if (a === b) return 0;
  let i = 0;
  while (i < a.length && i < b.length) {
    const x = a.codePointAt(i)!,
      y = b.codePointAt(i)!;
    if (x !== y) return cmp(x, y);
    i += x > 65535 ? 2 : 1;
  }
  return cmp(a.length, b.length);
}
export function compareKey(a: Key, b: Key) {
  return (
    cmp(counter(a[0]), counter(b[0])) || compareId(a[1], b[1]) || cmp(counter(a[2]), counter(b[2]))
  );
}
export function eligible(r: Offer, now: number) {
  return (
    r.version === 2 &&
    active(r) &&
    r.live &&
    r.allowed &&
    r.matches &&
    !r.repair &&
    (r.intent.gate?.at ?? -Infinity) <= now &&
    (r.intent.skip ?? -Infinity) <= now
  );
}
export function lane(r: Offer, p: Phase, now: number) {
  if (p === "F" || (r.intent.demoted ?? -Infinity) > now) return 2;
  return p === "R" && r.intent.resume && !r.consumed ? 0 : 1;
}
export function compareOffer(a: Offer, b: Offer, p: Phase, now: number) {
  const x = lane(a, p, now),
    y = lane(b, p, now);
  if (x !== y) return x - y;
  if (x === 0)
    return (
      cmp(a.intent.gate!.at, b.intent.gate!.at) ||
      compareKey(a.intent.resume!, b.intent.resume!) ||
      compareId(a.id, b.id)
    );
  return (
    (x === 1 ? b.priority - a.priority : 0) ||
    compareKey(a.ticket, b.ticket) ||
    compareId(a.id, b.id)
  );
}
export function preview(
  rows: readonly Offer[],
  phase: Phase,
  now: number,
  seen: ReadonlySet<string> = new Set(),
  limit = 10
) {
  instant(now);
  if (!Number.isInteger(limit) || limit < 0 || !Object.hasOwn(successor, phase))
    throw new RangeError("Invalid session");
  const ids: string[] = [];
  for (const row of rows) {
    checkKey(row.ticket);
    if (row.intent.resume && !row.intent.gate) throw new Error("Invitation without a gate");
    if (row.intent.resume) checkKey(row.intent.resume);
  }
  while (ids.length < Math.min(limit, 10)) {
    let best: Offer | undefined;
    for (const row of rows) {
      if (!eligible(row, now) || seen.has(row.id) || ids.includes(row.id)) continue;
      if (!best || compareOffer(row, best, phase, now) < 0) best = row;
    }
    if (!best) break;
    ids.push(best.id);
    phase = successor[phase];
  }
  return ids;
}

// Apply only the field protected by the receipt. The transaction supplies the
// current generation and all maximal heads for that field, including conflicts.
export interface Receipt {
  generation: string;
  key: Key;
  before: State;
  action: Action;
}

export function compensate(
  current: State,
  receipt: Receipt,
  generation: string,
  heads: readonly Key[]
): State {
  const { before, action } = receipt;
  if (
    !generation ||
    receipt.generation !== generation ||
    heads.length !== 1 ||
    compareKey(receipt.key, heads[0]) !== 0 ||
    before.version !== 2 ||
    current.version !== 2
  )
    throw new Error("Stale undo");
  if (typeof action === "object" && "Flag" in action) {
    const [flag] = action.Flag;
    return { ...current, [flag]: before[flag] };
  }
  if (typeof action === "object" && "Priority" in action)
    return { ...current, priority: before.priority };
  return { ...current, intent: before.intent };
}
