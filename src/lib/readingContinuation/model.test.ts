import { Projection } from "./projection";
import { writeFileSync, appendFileSync } from "node:fs";
import { it, expect } from "vitest";
import vectors from "../../../openspec/changes/replace-document-ratings-with-reading-continuation/vectors.json";
import { Calendar, legacyInstant, type Zone } from "./calendar";
import {
  compensate,
  type Flag,
  decide,
  initial,
  preview,
  legacyPriority,
  compareKey,
  type Key,
  type Phase,
  type Offer,
  type Action,
} from "./model";
import { seededRandom } from "../../test/bench-support";

type Row = [string, number, number, number | null, number | null, number | null, number | null];
type Cases = {
  version: 2;
  zones: Zone[];
  legacy: [string, number | null][];
  actions: {
    now: number;
    zone: number;
    action: Action;
    gate: number | null;
    expected: number | null;
    skip: number | null;
    demoted: number | null;
    invalid?: boolean;
    blocked?: boolean;
  }[];
  selection: {
    now: number;
    phase?: Phase;
    rows: Row[];
    seen?: string[];
    consumed?: string[];
    limit?: number;
    expected: string[];
  }[];
};
function load(raw: unknown) {
  const v = raw as Cases;
  if (
    v.version !== 2 ||
    !v.actions.length ||
    !v.selection.length ||
    Object.keys(v).some((k) => !["version", "actions", "selection", "legacy", "zones"].includes(k))
  )
    throw Error("Invalid schema");
  for (const d of v.actions) {
    const a = d.action;
    if (
      !v.zones[d.zone] ||
      !Number.isSafeInteger(d.now) ||
      !(
        a === "Continue" ||
        a === "Skip" ||
        (a &&
          typeof a === "object" &&
          Object.keys(a).length === 1 &&
          (("Pick" in a && typeof a.Pick === "string") ||
            ("Priority" in a && Number.isInteger(a.Priority)) ||
            ("Flag" in a &&
              a.Flag.length === 2 &&
              typeof a.Flag[1] === "boolean" &&
              ["done", "archived", "suspended", "dismissed", "removed"].includes(a.Flag[0]))))
      )
    )
      throw Error("Invalid decision");
  }
  for (const s of v.selection) {
    if (
      !["R", "F", "P"].includes(s.phase ?? "R") ||
      !Number.isSafeInteger(s.now) ||
      s.rows.some(
        (r) =>
          r.length !== 7 ||
          typeof r[0] !== "string" ||
          !r[0] ||
          !Number.isInteger(r[1]) ||
          r[1] < 0 ||
          r[1] > 100 ||
          !Number.isSafeInteger(r[2]) ||
          r[2] < 0 ||
          (r[3] != null && r[4] == null) ||
          r.slice(3).some((n) => n !== null && !Number.isSafeInteger(n))
      )
    )
      throw Error("Invalid selection");
  }
  return v;
}
const cases = load(vectors);
const key = (n: number): Key => [String(n), "actor", String(n)];
const gate = (at: number | null) => (at == null ? null : { at, day: "1970-01-01", zone: "UTC" });
const offer = ([id, priority, t, token, g, skip, demoted]: Row): Offer => ({
  ...initial(),
  id,
  priority,
  ticket: key(t),
  consumed: false,
  live: true,
  allowed: true,
  matches: true,
  repair: false,
  intent: { gate: gate(g), source: null, resume: token == null ? null : key(token), skip, demoted },
});
it("rejects wrong versions and unsupported actions", () => {
  expect(() => load({ ...vectors, version: 3 })).toThrow();
  expect(() => load({ ...vectors, extraField: true })).toThrow();
  expect(() => load({ ...vectors, actions: [] })).toThrow();
  expect(() => load({ ...vectors, selection: [] })).toThrow();
  expect(() =>
    load({ ...vectors, actions: [{ ...vectors.actions[0], action: "Rate" }] })
  ).toThrow();
  expect(() =>
    load({ ...vectors, actions: [{ ...vectors.actions[0], zone: 999 }] })
  ).toThrow();
  expect(() =>
    load({
      ...vectors,
      selection: [{ ...vectors.selection[0], rows: [["a", 101, 1, null, null, null, null]] }],
    })
  ).toThrow();
  expect(() =>
    load({
      ...vectors,
      selection: [{ ...vectors.selection[0], rows: [["a", -1, 1, null, null, null, null]] }],
    })
  ).toThrow();
  expect(() =>
    load({
      ...vectors,
      selection: [{ ...vectors.selection[0], rows: [["", 50, 1, null, null, null, null]] }],
    })
  ).toThrow();
  expect(() =>
    load({
      ...vectors,
      selection: [{ ...vectors.selection[0], rows: [["a", 50, 1, 1, null, null, null]] }],
    })
  ).toThrow();
});
it("rounds legacy comparisons up without interpreting local time", () => {
  for (const [s, ms] of cases.legacy)
    if (ms === null) expect(() => legacyInstant(s)).toThrow();
    else expect(legacyInstant(s)).toBe(ms);
});
it("applies shared decision vectors", () => {
  for (const d of cases.actions) {
    const c = new Calendar(d.now, cases.zones[d.zone]);
    const s = initial(),
      a = d.action;
    s.done = !!d.blocked;
    if (typeof a === "object" && "Flag" in a) s[a.Flag[0]] = !!d.blocked;
    s.intent.gate = gate(d.gate);
    if (s.intent.gate) s.intent.source = "Manual";
    const run = () => decide(s, a, c, key(1));
    if (d.invalid) {
      expect(run).toThrow();
      continue;
    }
    const out = run();
    expect(out.intent.gate?.at ?? null).toBe(d.expected);
    expect([out.intent.skip, out.intent.demoted]).toEqual([d.skip, d.demoted]);
    if (typeof a === "object" && "Flag" in a) expect(out).toEqual({ ...s, [a.Flag[0]]: a.Flag[1] });
    else if (typeof a === "object" && "Priority" in a)
      expect(out).toEqual({ ...s, priority: a.Priority });
    else {
      expect(out.intent.resume).toEqual(a === "Skip" ? null : key(1));
      expect(out.done).toBe(s.done);
    }
  }
});
it("preserves the projection while previewing shared selections", () => {
  for (const s of cases.selection) {
    const rows = s.rows.map(offer);
    for (const r of rows) r.consumed = !!s.consumed?.includes(r.id);
    const snapshot = structuredClone(rows);
    expect(preview(rows, s.phase ?? "R", s.now, new Set(s.seen), s.limit)).toEqual(s.expected);
    expect(rows).toEqual(snapshot);
  }
});
it("retains explicit zero and compares unsigned counters beyond Number precision", () => {
  expect(legacyPriority(true, 0, 5)).toBe(0);
  expect(legacyPriority(false, 0, 4.5)).toBe(90);
  expect(compareKey(["9007199254740993", "a", "0"], ["9007199254740992", "b", "0"])).toBe(1);
  expect(() => compareKey(["18446744073709551616", "a", "0"], key(0))).toThrow();
});
it("matches independent sorted pools as filters, time, phase and membership change", () => {
  const rnd = seededRandom(12345);
  for (let n = 0; n < 1000; n++) {
    const rows = Array.from({ length: 16 }, (_, i) =>
      offer([
        String(i),
        Math.floor(rnd() * 3),
        i,
        rnd() < 0.5 ? i : null,
        Math.floor(rnd() * 4),
        rnd() < 0.3 ? 2 : null,
        rnd() < 0.5 ? 3 : null,
      ])
    );
    rows[n % 16].matches = false;
    rows[(n + 1) % 16].done = true;
    rows[(n + 2) % 16].repair = true;
    const now = n % 5,
      start = n % 3;
    let f = rows.filter(
      (r) =>
        r.matches && !r.done && !r.repair && r.intent.gate!.at <= now && (r.intent.skip ?? 0) <= now
    );
    const expected: string[] = [];
    for (let k = start; f.length && expected.length < 10; k++) {
      const p = f.filter((r) => (r.intent.demoted ?? 0) <= now);
      const r = p.filter((r) => r.intent.resume);
      const ticket = (a: Offer, b: Offer) => Number(a.id) - Number(b.id);
      const winner =
        k % 3 === 0 && r.length
          ? r.sort((a, b) => a.intent.gate!.at - b.intent.gate!.at || ticket(a, b))[0]
          : k % 3 !== 1 && p.length
            ? p.sort((a, b) => b.priority - a.priority || ticket(a, b))[0]
            : f.sort(ticket)[0];
      expected.push(winner.id);
      f = f.filter((x) => x !== winner);
    }
    expect(preview(rows, (["R", "F", "P"] as const)[start], now)).toEqual(expected);
  }
});

it("restores null and preserves unrelated writes only with a sole matching head", () => {
  const before = initial();
  const receipt = { generation: "g", before, action: "Continue" as const, key: key(1) };
  const current = {
    ...decide(before, receipt.action, new Calendar(0, cases.zones[0]), key(1)),
    priority: 0,
  };
  expect(compensate(current, receipt, "g", [key(1)])).toEqual({ ...before, priority: 0 });
  for (const heads of [[], [key(1), key(2)], [key(2)]])
    expect(() => compensate(current, receipt, "g", heads)).toThrow();
  expect(() => compensate(current, receipt, "other", [key(1)])).toThrow();
});
it("replays 10,000 deterministic decision sequences", () => {
  const c = new Calendar(0, cases.zones[0]);
  let seed = 0xc0ffee;
  const out = process.env.READING_TRACES;
  let buffer = "";
  if (out) writeFileSync(out + "/web", "");
  for (let i = 0; i < 10000; i++) {
    let s = initial();
    for (let step = 1; step <= 30; step++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const n = (seed >>> 16) % 16;
      const a: Action =
        n === 0
          ? "Continue"
          : n === 1
            ? "Skip"
            : n === 2
              ? { Pick: "1970-01-01" }
              : n === 3
                ? { Pick: "1970-01-05" }
                : n < 6
                  ? { Priority: n === 4 ? seed % 101 : 0 }
                  : {
                      Flag: [
                        (["done", "removed", "suspended", "archived", "dismissed"] as Flag[])[
                          (n - 6) >> 1
                        ],
                        n % 2 === 0,
                      ],
                    };
      let next;
      try {
        next = decide(s, a, c, key(step));
      } catch (e) {
        if (
          !(e instanceof Error) ||
          e.message !== "Inactive document" ||
          !(s.done || s.archived || s.removed || s.suspended || s.dismissed)
        )
          throw e;
      }
      if (out) buffer += JSON.stringify(next ?? null) + "\n";
      if (next) {
        if (a === "Skip" && next.intent.gate !== s.intent.gate) throw Error("Skip changed gate");
        s = next;
      }
    }
    if (out && i % 100 === 99) {
      appendFileSync(out + "/web", buffer);
      buffer = "";
    }
  }
}, 20000);

it("maintains indexed offers through edits, releases, clock reversal and deletion", () => {
  const rows = Array.from({ length: 120 }, (_, i) =>
    offer([String(i), i % 100, i, i % 2 ? i : null, i % 5, i % 3, i % 7])
  );
  const index = new Projection(rows, 0);
  for (let n = 0; n < 300; n++) {
    const now = n % 8;
    const i = n % rows.length;
    if (n % 9 === 0) {
      index.remove(rows[i].id);
      rows.splice(i, 1);
    } else {
      rows[i] = { ...rows[i], priority: n % 101, matches: n % 3 !== 0, consumed: n % 2 === 0 };
      index.update(rows[i]);
    }
    index.advance(now);
    for (const p of ["R", "F", "P"] as const) {
      const ids = preview(rows, p, now);
      expect(index.preview(p)).toEqual(ids);
      expect(index.peek(p)?.id).toBe(ids[0]);
    }
  }
});
