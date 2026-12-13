import { expect, it } from "vitest";
import { Calendar } from "./calendar";
import { decide, initial, type Key } from "./model";
import { projectReplica, type Write } from "./merge";
import {
  applyGuardedCompensation,
  CompensationRejectedError,
  describeReadingConflicts,
  planCompensation,
} from "./conflicts";

const utc = {
  name: "UTC",
  version: "test",
  from: -86400000,
  until: 8640000000,
  offsets: [[-86400000, 0]],
} as const;
const cal = new Calendar(0, { ...utc, offsets: [[-86400000, 0]] });
const seed: Key = ["0", "bootstrap", "1"];

it("restores null gate, preserves unrelated priority and keeps presentation state", () => {
  const before = initial();
  const k1: Key = ["1", "devA", "1"];
  const afterContinue = decide(before, "Continue", cal, k1);
  const current = { ...afterContinue, priority: 15 };
  const head: Write = {
    key: k1,
    field: "intent",
    observed: [],
    compensation: false,
    after: afterContinue,
  };
  const receipt = { generation: "g1", key: k1, before, action: "Continue" as const };
  const presentation = { consumed: true, phase: "F" as const, anchor: "page:4", activeMs: 12000 };

  const res = applyGuardedCompensation(current, receipt, "g1", [head], presentation);
  expect(res.state).toEqual({ ...before, priority: 15 });
  expect(res.state.intent.gate).toBeNull();
  expect(res.plan.preservedToken).toBeNull();
  expect(res.presentation).toEqual(presentation);
});

it("rejects stale, wrong-generation, already-undone and concurrent targets", () => {
  const before = initial();
  const k1: Key = ["1", "devA", "1"];
  const k2: Key = ["2", "devB", "1"];
  const after = decide(before, "Continue", cal, k1);
  const head1: Write = { key: k1, field: "intent", observed: [], compensation: false, after };
  const head2: Write = {
    key: k2,
    field: "intent",
    observed: [],
    compensation: false,
    after: decide(before, { Pick: "1970-01-05" }, cal, k2),
  };
  const receipt = { generation: "g1", key: k1, before, action: "Continue" as const };

  expect(() => planCompensation(after, receipt, "g2", [head1])).toThrow(CompensationRejectedError);
  expect(() => planCompensation(after, receipt, "g1", [head1], true)).toThrow(/already been undone/);
  expect(() => planCompensation(after, receipt, "g1", [head2])).toThrow(/Stale/);
  expect(() => planCompensation(after, receipt, "g1", [head1, head2])).toThrow(/concurrent/);
});

it("coalesces concurrent identical compensations and lets real decisions beat undo", () => {
  const before = initial();
  const k1: Key = ["1", "devA", "1"];
  const after1 = decide(before, { Pick: "1970-01-03" }, cal, k1);
  const w1: Write = { key: k1, field: "intent", observed: [], compensation: false, after: after1 };

  const undoA: Write = {
    key: ["2", "devA", "2"],
    field: "intent",
    observed: [k1],
    compensation: true,
    after: before,
  };
  const undoB: Write = {
    key: ["2", "devB", "1"],
    field: "intent",
    observed: [k1],
    compensation: true,
    after: before,
  };
  const coalesced = projectReplica(before, seed, [w1, undoA, undoB], []);
  expect(coalesced.conflicts.has("intent")).toBe(false);
  expect(coalesced.state.intent).toEqual(before.intent);

  const realConcurrent: Write = {
    key: ["2", "devC", "1"],
    field: "intent",
    observed: [k1],
    compensation: false,
    after: decide(after1, { Pick: "1970-01-06" }, cal, ["2", "devC", "1"]),
  };
  const conflicted = projectReplica(before, seed, [w1, undoA, realConcurrent], []);
  expect(conflicted.conflicts.has("intent")).toBe(true);
  expect(conflicted.state.intent.gate?.day).toBe("1970-01-06");

  const descriptors = describeReadingConflicts(conflicted.heads, conflicted.conflicts);
  expect(descriptors).toHaveLength(1);
  expect(descriptors[0].observedHeads).toEqual([undoA.key, realConcurrent.key]);
  expect(descriptors[0].options.map((o) => o.actor)).toEqual(["devA", "devC"]);
});
