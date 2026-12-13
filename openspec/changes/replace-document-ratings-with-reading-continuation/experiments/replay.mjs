// From the repository root, run this script with a directory populated by
// READING_REPLAY=/tmp/... python3 compare.py > /tmp/.../results.csv
import { build } from "esbuild";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
const read = (name) => readFileSync(join(dir, name), "utf8");
const expected = readFileSync(new URL("./results.csv", import.meta.url), "utf8");
const { outputFiles } = await build({
  stdin: {
    contents: `
 export * from "./src/lib/readingContinuation/calendar";
 export * from "./src/lib/readingContinuation/model";
 export * from "./src/lib/readingContinuation/projection";`,
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  format: "esm",
});
const { Calendar, initial, Projection, decide, successor } = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64")
);
const dayMs = 86400000;
const zone = {
  name: "UTC",
  version: "test",
  from: -dayMs,
  until: 200 * dayMs,
  offsets: [[-dayMs, 0]],
};
const key = (n) => [String(n), "actor", String(n)];
const date = (d) => new Date(d * dayMs).toISOString().slice(0, 10);
function row(i, priority, t, day) {
  const state = initial();
  state.intent.gate = { day: date(day), zone: "UTC", at: day * dayMs };
  return {
    ...state,
    priority,
    id: String(i),
    ticket: key(t),
    allowed: true,
    matches: true,
    repair: false,
    live: true,
    consumed: false,
  };
}
function replay(name) {
  const lines = read(name + ".jsonl")
    .trim()
    .split("\n");
  const [, cap, priorities] = JSON.parse(lines.shift());
  const rows = priorities.map((p, i) => row(i, p, i, 0));
  const index = new Projection(rows, 0);
  const phases = ["R", "R"];
  let clock = rows.length,
    day,
    device,
    calendar,
    count = 0,
    slot = 0;
  for (const line of lines) {
    const [event, i, g, s, resume, q, done] = JSON.parse(line);
    switch (event) {
      case "import":
        for (const p of g) {
          const item = row(rows.length, p, ++clock, i);
          rows.push(item);
          index.update(item);
        }
        break;
      case "day":
        day = i;
        slot = 0;
        device = name === "devices" ? day % 2 : 0;
        calendar = new Calendar(day * dayMs, zone);
        index.advance(calendar.now);
        break;
      case "ahead": {
        const chosen = decide(rows[0], { Pick: date(i) }, calendar, key(clock));
        rows[0] = { ...chosen, done: g };
        index.update(rows[0]);
        break;
      }
      case "offer": {
        const winner = index.peek(phases[device]);
        assert.equal(winner?.id, String(i), name + " day " + day + " slot " + slot);
        if (name === "devices" && !slot && day % 5 === 0)
          phases[1 - device] = successor[phases[1 - device]];
        phases[device] = successor[phases[device]];
        slot++;
        count++;
        const displayed = { ...winner, ticket: key(++clock), consumed: true };
        const action = done ? { Flag: ["done", true] } : s === day + 1 ? "Skip" : "Continue";
        const updated = decide(displayed, action, calendar, key(clock));
        updated.consumed = done;
        assert.equal(updated.intent.gate.at, g * dayMs);
        // The reference retains expired S and Q, so compare effective boundaries.
        assert.equal(Math.max(day * dayMs, updated.intent.skip ?? 0), Math.max(day, s) * dayMs);
        assert.equal(Math.max(day * dayMs, updated.intent.demoted ?? 0), Math.max(day, q) * dayMs);
        assert.deepEqual(
          updated.consumed ? null : updated.intent.resume,
          resume === null ? null : key(resume)
        );
        rows[i] = updated;
        index.update(updated);
        break;
      }
      case "end":
        assert.equal(slot, i);
        if (i < cap) assert.equal(index.peek(phases[device]), undefined);
        break;
      default:
        throw Error("Unknown event");
    }
  }
  return count;
}
assert.equal(read("results.csv"), expected);
for (const line of expected.trim().split("\n").slice(1)) {
  const [name, policy, , offers] = line.split(",");
  if (policy !== "E") continue;
  const matched = replay(name);
  assert.equal(matched, Number(offers));
  console.log(name, matched, "matched");
}
