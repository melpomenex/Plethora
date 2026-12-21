import { describe, it, expect } from "vitest";
import { validate, patch, compile, template } from "./core.ts";
import { schema } from "./schema.ts";
import saved from "../../../../experiments/visual-3d/scene.schema.json";
import type { Scene, Item } from "./types.ts";
const base: Scene = {
  version: 1,
  id: "test",
  title: "Vector sum",
  revision: 0,
  objects: [
    { id: "c", kind: "cross", refs: ["a", "b"] },
    { id: "a", kind: "arrow", end: ["len", 0, 0] },
    { id: "b", kind: "arrow", end: [0, 2, 0] },
  ],
  controls: [{ key: "len", label: "Length", min: 0, max: 5, step: 0.1, unit: "m", initial: 1 }],
  params: {},
};
describe("untrusted boundaries", () => {
  it("publishes the runtime schema", () => expect(saved).toEqual(schema));
  it.each([
    { version: 2 },
    { params: { len: NaN } },
    { params: { len: Infinity } },
    { params: { len: -1 } },
    { params: { angle: 2 } },
    { template: "fake" },
    { src: "file:///usr" },
    { title: "x".repeat(65537) },
    { hidden: ["absent"] },
    { controls: [{ ...base.controls![0], unit: 3 }] },
  ])("rejects %j", (x) => expect(() => validate({ ...base, ...x })).toThrow());
  it.each([
    { kind: "shader" },
    { kind: "box", texture: "http://evil" },
    { kind: "cross", refs: ["c", "a"] },
    { kind: "add", refs: ["a", "x"] },
    { kind: "sphere", radius: "window.alert(1)" },
    { kind: "sphere", radius: "1/0" },
    { kind: "sphere", repeat: 65 },
    { kind: "sphere", radius: -1 },
    { kind: "surface", point: ["u", "v", 0], repeat: 40 },
    { kind: "surface", point: [0, 0, 0] },
    { kind: "sphere", color: "url(x)" },
    { kind: "arrow", end: [1, 0, 0], id: "a" },
  ])("rejects malicious geometry %j", (obj) =>
    expect(() =>
      validate({ ...base, objects: [{ id: "c", ...obj }, ...base.objects.slice(1)] })
    ).toThrow()
  );
  it("guards nesting, bytes, prototypes, cancellation and patch boundaries", () => {
    for (const x of [
      '{"__proto__":{}}',
      '{"constructor":1}',
      "[".repeat(200) + "0" + "]".repeat(200),
      " ".repeat(70000) + "{}",
      '{"version":',
    ])
      expect(() => validate(x)).toThrow();
    const s = validate(base);
    for (const op of [
      { param: "__proto__", value: 1 },
      { remove: "a" },
      { remove: "x" },
      { toggle: "bad" },
      { param: "len", value: 9 },
      { value: 4 },
      {},
    ])
      expect(() => patch(s, op)).toThrow();
    expect(() => compile(s, 0, AbortSignal.abort())).toThrow();
    expect(() => compile(s, Infinity)).toThrow();
  });
  it("replays derived geometry, revisions and migration", () => {
    const before = validate(base),
      after = patch(before, { param: "len", value: 2 });
    expect(compile(after).parts.find((p) => p.id === "c")?.end).toEqual([0, 0, 4]);
    expect(before.params.len).toBe(1);
    expect(validate(JSON.stringify(after))).toEqual(after);
    expect(validate({ version: 0, template: "cross", params: {} }).params).toEqual(
      template("cross").params
    );
  });
  it.each(["curve", "tube", "surface", "revolve", "extrude"])(
    "samples %s with bounded time",
    (kind) => {
      const s = validate({
        ...base,
        objects: [{ id: "p", kind: kind as Item["kind"], point: ["1+u", "u^2+t", "v"] }],
      });
      expect(compile(s, 1).parts[0].points![0][1]).toBe(1);
    }
  );
});
