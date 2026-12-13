import { expect, it } from "vitest";
import { Calendar } from "./calendar";
import { decide, initial, type Key } from "./model";
import { projectGeneration } from "./merge";
import {
  cloneForBackupRestore,
  exportExchange,
  importAsCopy,
  importExchange,
  rehearseIsolatedRollback,
} from "./exchange";

const cal = new Calendar(0, {
  name: "UTC",
  version: "test",
  from: -86400000,
  until: 864000000,
  offsets: [[-86400000, 0]],
});

it("strips private documents, local paths and local cursors on shared export and rejects leaks", () => {
  const k1: Key = ["1", "actorA", "1"];
  const exported = exportExchange({
    kind: "collection_archive",
    owner: "user-1",
    epoch: 2,
    actor: "actorA",
    shared: true,
    localPhase: "F",
    localScopes: { all: "R" },
    transientUi: { open: true },
    documents: [
      { id: "pub-1", generation: "g1", seed: initial(), initialTicket: ["0", "s", "1"], filePath: "https://example.com/a.pdf" },
      { id: "priv-1", generation: "g1", seed: initial(), initialTicket: ["0", "s", "2"], private: true, filePath: "/Users/alice/secret.pdf" },
      { id: "pub-local-path", generation: "g1", seed: initial(), initialTicket: ["0", "s", "3"], filePath: "/home/alice/book.epub" },
    ],
    writes: [
      { key: k1, field: "intent", observed: [], compensation: false, after: decide(initial(), "Continue", cal, k1), document: "pub-1", generation: "g1" },
      { key: ["2", "actorA", "2"], field: "intent", observed: [], compensation: false, after: initial(), document: "priv-1", generation: "g1" },
    ],
    displays: [],
    positions: [],
    evidence: [],
    tombstones: [],
    receipts: [],
  });

  expect(exported.documents.map((d) => d.id)).toEqual(["pub-1", "pub-local-path"]);
  expect(exported.documents[0].filePath).toBe("https://example.com/a.pdf");
  expect(exported.documents[1].filePath).toBeUndefined();
  expect(exported.writes.map((w) => w.document)).toEqual(["pub-1"]);
  expect(exported.localPhase).toBeUndefined();

  const roundTripped = importExchange(exported);
  expect(roundTripped.documents).toHaveLength(2);

  expect(() =>
    importExchange({ ...exported, localPhase: "P" })
  ).toThrow(/forbidden local state/);
  expect(() =>
    importExchange({
      ...exported,
      documents: [{ ...exported.documents[0], filePath: "/Users/bob/book.pdf" }],
    })
  ).toThrow(/machine-specific path/);
});

it("rotates actor on backup clone, isolates copy imports and round-trips offline deltas", () => {
  const k1: Key = ["1", "actorA", "1"];
  const k2: Key = ["2", "actorB", "1"];
  const snap = exportExchange({
    kind: "snapshot",
    owner: "user-1",
    epoch: 2,
    actor: "actorA",
    shared: true,
    documents: [{ id: "doc-1", generation: "g1", seed: initial(), initialTicket: ["0", "s", "1"] }],
    writes: [
      { key: k1, field: "intent", observed: [], compensation: false, after: decide(initial(), "Continue", cal, k1), document: "doc-1", generation: "g1" },
    ],
    displays: [],
    positions: [],
    evidence: [],
    tombstones: [],
    receipts: [],
  });

  const delta = exportExchange({
    kind: "delta",
    owner: "user-1",
    epoch: 2,
    actor: "actorB",
    shared: true,
    documents: [],
    writes: [
      { key: k2, field: "intent", observed: [k1], compensation: false, after: decide(initial(), { Pick: "1970-01-05" }, cal, k2), document: "doc-1", generation: "g1" },
    ],
    displays: [],
    positions: [],
    evidence: [],
    tombstones: [],
    receipts: [],
  });

  const merged = projectGeneration({
    document: "doc-1",
    generation: "g1",
    seed: initial(),
    initialTicket: ["0", "s", "1"],
    writes: [...snap.writes, ...delta.writes],
  });
  expect(merged.state.intent.gate?.day).toBe("1970-01-05");

  expect(() => cloneForBackupRestore(snap, "actorA")).toThrow(/fresh actor/);
  const cloned = cloneForBackupRestore(snap, "actorA-restored");
  expect(cloned.actor).toBe("actorA-restored");

  const copy = importAsCopy(snap, "actorC", "copy1");
  expect(copy.documents[0].id).toBe("doc-1::copy1");
  expect(copy.documents[0].generation).toBe("g1::copy1");

  const rollback = rehearseIsolatedRollback("legacy-json", "chk-1", snap.writes, () => "chk-1");
  expect(rollback).toEqual({
    writable: false,
    preservedEpoch: 2,
    exportedOperationCount: 1,
    legacyChecksumMatches: true,
    liveRejoinBlocked: true,
  });
});
