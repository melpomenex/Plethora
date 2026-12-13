import { expect, it } from "vitest";
import { Calendar } from "./calendar";
import { initial, decide, type Key, type Action } from "./model";
import { projectGeneration, projectReplica, type Write } from "./merge";
const c = new Calendar(0, {
  name: "UTC",
  version: "test",
  from: -86400000,
  until: 864000000,
  offsets: [[-86400000, 0]],
});
const seed: Key = ["0", "bootstrap", "1"];
const write = (n: number, a: Action, observed: Key[] = []): Write => {
  const key: Key = [String(n), "device" + n, "1"];
  return {
    key,
    observed,
    compensation: false,
    field: typeof a === "object" && "Flag" in a ? a.Flag[0] : "intent",
    after: decide(initial(), a, c, key),
  };
};
function* permutations<T>(rows: T[]): Generator<T[]> {
  if (rows.length < 2) {
    yield rows;
    return;
  }
  for (const [i, row] of rows.entries()) {
    for (const rest of permutations(rows.filter((_, j) => i !== j))) yield [row, ...rest];
  }
}
const manual = write(1, { Pick: "1970-01-05" }),
  automatic = write(3, "Continue");
it("keeps losing concurrent maxima until a causal successor replaces them", () => {
  const replacement = write(2, "Continue", [manual.key]);
  for (const order of permutations([manual, automatic, replacement, replacement])) {
    const merged = projectReplica(initial(), seed, order, []);
    expect(merged.state.intent.resume).toEqual(automatic.key);
    expect(merged.heads.get("intent")?.map((w) => w.key)).toEqual([replacement.key, automatic.key]);
    expect(merged.conflicts.has("intent")).toBe(true);
  }
  expect(projectReplica(initial(), seed, [replacement], []).pending.size).toBe(1);
});
it("preserves manual precedence, concurrent exclusion and temporary suppression", () => {
  const done = write(4, { Flag: ["done", true] }),
    restore = write(5, { Flag: ["done", false] }),
    skip = write(6, "Skip");
  for (const order of permutations([manual, automatic, skip, done, restore])) {
    const merged = projectReplica(initial(), seed, order, []);
    expect(merged.state.done).toBe(true);
    expect(merged.state.intent).toEqual({
      ...manual.after.intent,
      resume: null,
      skip: 86400000,
      demoted: 604800000,
    });
    expect(merged.conflicts).toEqual(new Set(["done", "intent"]));
    const resolved = write(7, { Pick: "1970-01-01" }, [manual.key, automatic.key, skip.key]);
    expect(projectReplica(initial(), seed, [resolved, ...order], []).state.intent).toEqual(
      resolved.after.intent
    );
  }
});
it("consumes only the observed token, preserves a real concurrent choice and rejects ID reuse", () => {
  const undo = { ...write(8, "Continue", [manual.key]), compensation: true, after: initial() };
  const display = { key: ["9", "reader", "2"] as Key, token: manual.key };
  const out = projectReplica(initial(), seed, [undo, manual, automatic], [display, display]);
  expect(out.ticket).toEqual(display.key);
  expect(out.state.intent.resume).toEqual(automatic.key);
  expect(out.consumed).toBe(false);
  expect(projectReplica(initial(), seed, [manual], [display]).consumed).toBe(true);
  expect(() =>
    projectReplica(initial(), seed, [manual, { ...manual, after: initial() }], [])
  ).toThrow(/identity/);
});

it("resolves aliases, pending parents, generation tombstones, positions and evidence unions", () => {
  const aliases = { "doc-alias": "doc-1", "parent-alias": "parent-ok" };
  const knownParents = new Set(["parent-ok"]);
  const w1 = {
    ...write(1, { Pick: "1970-01-05" }),
    document: "doc-alias",
    generation: "g1",
    parentId: "parent-alias",
  };
  const wPending = {
    ...write(2, "Continue"),
    document: "doc-1",
    generation: "g1",
    parentId: "parent-missing",
  };
  const pos1 = {
    key: ["1", "d1", "1"] as Key,
    document: "doc-alias",
    generation: "g1",
    revision: "rev1",
    anchor: "page:10",
    observed: [],
  };
  const pos2 = {
    key: ["2", "d2", "1"] as Key,
    document: "doc-1",
    generation: "g1",
    revision: "rev1",
    anchor: "page:2",
    observed: [],
  };
  const ev1 = {
    id: "ev-1",
    document: "doc-alias",
    generation: "g1",
    revision: "rev1",
    part: "main",
    ranges: [
      [0, 10],
      [20, 30],
    ] as const,
  };
  const ev2 = {
    id: "ev-2",
    document: "doc-1",
    generation: "g1",
    revision: "rev1",
    part: "main",
    ranges: [[5, 25]] as const,
  };

  for (const evOrder of permutations([ev1, ev2, ev1])) {
    const merged = projectGeneration({
      document: "doc-1",
      generation: "g1",
      seed: initial(),
      initialTicket: seed,
      aliases,
      knownParents,
      writes: [w1, wPending],
      positions: [pos1, pos2],
      evidence: evOrder,
    });
    expect(merged.tombstoned).toBe(false);
    expect(merged.pendingParents.size).toBe(1);
    expect(merged.position.get("rev1")?.anchor).toBe("page:2");
    expect(merged.alternativePositions.get("rev1")?.length).toBe(2);
    expect(merged.evidence.get(JSON.stringify(["rev1", "main"]))).toEqual([[0, 30]]);
  }

  const tomb = { document: "doc-alias", generation: "g1", key: ["9", "d1", "9"] as Key };
  const fenced = projectGeneration({
    document: "doc-1",
    generation: "g1",
    seed: initial(),
    initialTicket: seed,
    aliases,
    knownParents,
    tombstones: [tomb],
    writes: [w1],
    positions: [pos1],
    evidence: [ev1],
  });
  expect(fenced.tombstoned).toBe(true);
  expect(fenced.position.size).toBe(0);
  expect(fenced.evidence.size).toBe(0);

  const reimported = projectGeneration({
    document: "doc-1",
    generation: "g2",
    seed: initial(),
    initialTicket: seed,
    aliases,
    knownParents,
    tombstones: [tomb],
    writes: [{ ...w1, generation: "g2" }],
  });
  expect(reimported.tombstoned).toBe(false);
  expect(reimported.state.intent.gate?.at).toBe(w1.after.intent.gate?.at);
});
