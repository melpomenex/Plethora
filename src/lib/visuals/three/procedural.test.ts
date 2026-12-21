import { it, expect } from "vitest";
import { compile, validate, template } from "./core.ts";
import { demos } from "./demos.ts";
import { verifyScene } from "./verification.ts";
import { rotation, angles } from "./procedural.ts";
import { length, sub, add, dot } from "./science.ts";
import type { Item, V } from "./types.ts";

const scene = (...objects: Item[]) => ({
  version: 1,
  revision: 0,
  id: "scene",
  title: "Geometry",
  params: {},
  objects,
});
const frame = (...objects: Item[]) => compile(validate(scene(...objects)));
it("verifies all published parameter domains and animation samples", () => {
  for (const d of demos) {
    const report = verifyScene(template(d.id));
    expect(report.diagnostics, d.id).toEqual([]);
    expect(report.samples).toBeGreaterThanOrEqual(1 + 2 * d.controls.length + (d.duration ? 4 : 0));
  }
});
it("composes nested rotating frames, anchors and replicated sites", () => {
  const f = frame(
    { kind: "distance", id: "measure", refs: ["a", "b"] },
    { kind: "bond", id: "link", refs: ["a", "b"] },
    { kind: "sphere", id: "a", parent: "arm", at: [1, 0, 0] },
    { kind: "group", id: "arm", parent: "wheel", at: [1, 0, 0] },
    { kind: "group", id: "wheel", rotate: [0, "pi/2", 0] },
    { kind: "sphere", id: "b" },
    { kind: "box", id: "cell", grid: [2, 2, 2], step: [1, 2, 3] }
  );
  expect(f.values["measure distance"]).toBeCloseTo(2);
  expect(f.parts.find((p) => p.id === "link")?.at?.[2]).toBeCloseTo(-2);
  expect(f.parts.at(-1)?.at).toEqual([1, 2, 3]);
});
it("preserves Euler composition at singular angles", () => {
  for (let i = -50; i <= 50; i++) {
    const turn = rotation([i * 0.11, (i * Math.PI) / 100, 1.32]);
    const p: V = [1, 2, 3];
    expect(length(sub(turn(p), rotation(angles(turn))(p)))).toBeLessThan(1e-7);
  }
});
it("constructs matrix transformed vectors, endpoint measurements and square angle marks", () => {
  const f = frame(
    { id: "a", kind: "arrow", end: [1, 0, 0] },
    {
      id: "b",
      kind: "transform",
      end: [1, 0, 0],
      matrix: [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
    },
    { id: "ang", kind: "angle", refs: ["a", "b"] }
  );
  expect(f.values["ang degrees"]).toBe(90);
  expect(f.parts.at(-1)?.kind).toBe("line");
});
it("samples a sphere and its central planar section without bridging components", () => {
  const field = "u^2+v^2+w^2-1";
  const [sphere, circle] = frame(
    { id: "a", kind: "implicit", field },
    { id: "b", kind: "contour", field }
  ).parts;
  expect(sphere.points!.length).toBeGreaterThan(100);
  expect(sphere.points!.every((p) => Math.abs(length(p) - 1) < 0.07)).toBe(true);
  expect(circle.points!.every((p) => p[1] === 0 && Math.abs(length(p) - 1) < 0.03)).toBe(true);
});
it("computes gradients and tangent planes, and integrates field directions", () => {
  const field = "v-u^2-w^2";
  const [n, t, s] = frame(
    { id: "a", kind: "normal", field },
    { id: "b", kind: "tangent", field },
    { id: "line", kind: "streamline", at: [1, 0, 0], point: ["-w", 0, "u"] }
  ).parts;
  expect(n.end).toEqual([0, 1, 0]);
  expect(t.points!.every((p) => p[1] === 0)).toBe(true);
  expect(s.points!.every((p) => Math.abs(length(add(p, [1, 0, 0])) - 1) < 0.001)).toBe(true);
});
it("checks the ideal field signs and inverse laws", () => {
  const [g, e, b] = frame(
    ...(["gravity", "electric", "wire"] as const).map(
      (kind): Item => ({ id: kind, kind, at: [2, 0, 0], strength: 2 })
    )
  ).parts;
  expect(g.end).toEqual([1.5, 0, 0]);
  expect(e.end).toEqual([2.5, 0, 0]);
  expect(b.end).toEqual([2, 0, -1]);
});
it("catches failures between endpoints and supports cancellation", () => {
  const input = { ...scene({ id: "s", kind: "sphere", radius: "1/(t-1)^2" }), duration: 2 };
  const result = verifyScene(input);
  expect(result.scene).toBeUndefined();
  expect(result.diagnostics[0]).toMatchObject({ actual: "time 1", path: "$.objects[0]" });
  expect(() => verifyScene(input, AbortSignal.abort())).toThrow();
});
it("rejects cycles, invalid fields, malformed polygons and expanded geometry", () => {
  for (const o of [
    { kind: "group", parent: "s" },
    {
      kind: "polygon",
      vertices: [
        [1, 0, 0],
        [1, 1, 0],
        [1, 0, 1],
        [0, 1, 1],
      ],
    },
    { kind: "box", grid: [64, 64, 64], step: [1, 1, 1] },
    { kind: "implicit", field: "alert(1)" },
    { kind: "wire", strength: 1 },
    { kind: "arrow", end: [0, 0, 0] },
    { kind: "implicit", field: "u", repeat: 12 },
  ]) {
    expect(verifyScene(scene({ id: "s", ...o } as Item)).scene).toBeUndefined();
  }
});
it("checks the optical interface, symmetry and total internal reflection threshold", () => {
  const input: Item[] = [
    { id: "beam", kind: "arrow", at: [-0.5, Math.sqrt(0.75), 0], end: [0, 0, 0] },
    { id: "normal", kind: "arrow", end: [0, 1, 0] },
    { id: "image", kind: "mirror", refs: ["beam", "normal"] },
    { id: "reflected", kind: "reflect", refs: ["beam", "normal"] },
  ];
  const transmit: Item = { id: "through", kind: "refract", ratio: 1.5, refs: ["beam", "normal"] };
  const f = frame(...input, transmit);
  expect(f.parts[2].at![1]).toBeCloseTo(-Math.sqrt(0.75));
  expect(f.parts[3].end![1]).toBeCloseTo(Math.sqrt(0.75));
  expect(f.parts[4].end![0]).toBeCloseTo(0.75);
  expect(() => frame(...input, { ...transmit, ratio: 2.1 })).toThrow(/Total internal reflection/);
});
it("tracks replicated particles and conserves work per unit mass", () => {
  const f = compile(
    validate(
      scene({
        id: "body",
        kind: "particle",
        velocity: ["i+1", 2, 0],
        acceleration: [0, -2, 0],
        repeat: 2,
      })
    ),
    2
  );
  expect(f.parts.map((p) => p.at)).toEqual([
    [2, 0, 0],
    [4, 0, 0],
  ]);
  expect(f.checks["body work per mass"]).toBe(true);
});
it("normalizes safe primitive aliases without changing the source", () => {
  const input = { ...scene(), objects: [{ id: "s", kind: "segment", end: [0, 1, 0] }] };
  const result = verifyScene(input);
  expect(result.scene?.objects[0].kind).toBe("line");
  expect(result.diagnostics[0]).toMatchObject({ code: "NORMALIZED_KIND", automatic: true });
  expect(input.objects[0].kind).toBe("segment");
});

it.each([
  [1, 0, 0],
  [-1, 2, 3],
  [0, 1, 0],
  [0, 0, -1],
])("builds an orthogonal frame from one direction (%s,%s,%s)", (x, y, z) => {
  const f = frame(
    { kind: "arrow", id: "a", at: [1, 0, 0], end: [1 + x, y, z] },
    { kind: "perpendicular", id: "b", ref: "a", length: 2 },
    { kind: "cross", id: "c", refs: ["a", "b"] },
    { kind: "parallel", id: "d", ref: "c" }
  );
  const [a, b, c, d] = f.parts.map((p) => sub(p.end!, p.at!));
  expect(f.parts[1].at).toEqual([1, 0, 0]);
  expect(length(b)).toBeCloseTo(2);
  expect(length(d)).toBeCloseTo(1);
  for (const [p, q] of [
    [a, b],
    [a, c],
    [b, c],
    [a, d],
  ])
    expect(dot(p, q)).toBeCloseTo(0);
});

it("updates a segment attachment and guided perpendicular with the controller", () => {
  const s = validate({
    ...scene(
      { id: "a", kind: "sphere", at: [2, 0, 0] },
      { id: "b", kind: "sphere", at: [0, 4, 0] },
      { id: "slide", kind: "between", refs: ["a", "b"], fraction: "x" },
      { id: "axis", kind: "arrow", end: [1, "x", 0] },
      { id: "normal", kind: "perpendicular", ref: "axis", point: [0, 1, 0], length: "1+x" }
    ),
    controls: [{ key: "x", label: "Position", unit: "", min: 0, max: 1, step: 0.1, initial: 0 }],
  });
  for (const x of [0, 0.5, 1]) {
    const parts = compile({ ...s, params: { x } }).parts;
    expect(parts[2].at).toEqual([2 - 2 * x, 4 * x, 0]);
    expect(dot(parts[4].end!, parts[3].end!)).toBeCloseTo(0);
    expect(parts[4].end![1]).toBeGreaterThan(0);
    expect(length(parts[4].end!)).toBeCloseTo(1 + x);
  }
});
it.each([
  ["linear", 2, undefined, [-1]],
  ["bent", 2, 104.5, [Math.cos((104.5 * Math.PI) / 180)]],
  ["trigonalPlanar", 3, undefined, [-0.5]],
  ["trigonalPyramidal", 3, 107, [Math.cos((107 * Math.PI) / 180)]],
  ["tetrahedral", 4, undefined, [-1 / 3]],
  ["trigonalBipyramidal", 5, undefined, [-1, 0, -0.5]],
  ["octahedral", 6, undefined, [-1, 0]],
] as const)(
  "constructs and connects %s sites in a moving frame",
  (arrangement, count, degrees, cosines) => {
    const f = frame(
      { kind: "group", id: "g", rotate: [1, 2, 3] },
      { kind: "sphere", id: "center", at: [1, 2, 3], parent: "g" },
      {
        kind: "coordination",
        id: "sites",
        ref: "center",
        arrangement,
        length: 2,
        ...(degrees ? { degrees } : {}),
      }
    );
    const center = f.parts[0].at!;
    const sites = f.parts.slice(1).filter((p) => p.kind === "sphere");
    expect(sites).toHaveLength(count);
    const observed = new Set<number>();
    for (const [i, p] of sites.entries()) {
      const v = sub(p.at!, center);
      expect(length(v)).toBeCloseTo(2);
      const bond = f.parts.find((q) => q.id === p.id + "-bond");
      expect(bond?.at).toEqual(center);
      expect(bond?.end).toEqual(p.at);
      for (const q of sites.slice(0, i)) {
        const cosine = dot(v, sub(q.at!, center)) / 4;
        const match = cosines.find((c) => Math.abs(c - cosine) < 1e-9);
        expect(match).toBeDefined();
        observed.add(match!);
      }
    }
    expect(observed).toEqual(new Set(cosines));
  }
);
it("rejects contradictory or incomplete constraints", () => {
  const axis: Item = { kind: "arrow", id: "a", end: [1, 0, 0] };
  expect(() => frame(axis, { id: "b", kind: "perpendicular", ref: "a", point: [1, 0, 0] })).toThrow(
    /parallel/
  );
  expect(() => frame(axis, { id: "b", kind: "parallel", ref: "a", end: [0, 1, 0] })).toThrow(/end/);
  expect(() =>
    frame(axis, { id: "b", kind: "coordination", ref: "a", arrangement: "bent" })
  ).toThrow(/degrees/);
  expect(() =>
    frame(axis, {
      id: "b",
      kind: "coordination",
      ref: "a",
      arrangement: "trigonalPyramidal",
      degrees: 125,
    })
  ).toThrow(/degrees/);
  expect(() =>
    frame(axis, {
      id: "b",
      kind: "coordination",
      ref: "a",
      arrangement: "tetrahedral",
      degrees: 90,
    })
  ).toThrow(/degrees/);
});

it("sums unit water bond polarities toward oxygen and cancels in the linear limit", () => {
  const f = compile(template("water"));
  const [o, p, q] = ["oxygen", "left", "right"].map((id) => f.parts.find((p) => p.id === id)!.at!);
  expect((Math.acos(dot(sub(p, o), sub(q, o))) * 180) / Math.PI).toBeCloseTo(104.5);
  const net = f.parts.find((p) => p.id === "polarity")!;
  expect(sub(net.end!, net.at!)).toEqual(add(sub(o, p), sub(o, q)));
  const straight = compile(template("water", { angle: 180 }));
  expect(straight.parts.find((p) => p.id === "polarity")).toBeUndefined();
  expect(straight.values["Net / bond dipole"]).toBe(0);
});

it("keeps a saddle tangent and normal attached as the probe moves", () => {
  const field = "v-u^2+w^2",
    point: Item["point"] = ["x", "x^2-1", 1];
  const s = validate({
    ...scene({ kind: "normal", id: "n", field, point }, { kind: "tangent", id: "p", field, point }),
    controls: [{ key: "x", label: "x", unit: "", min: -2, max: 2, initial: 1, step: 0.1 }],
  });
  for (const x of [-2, 0, 1.5]) {
    const [n, p] = compile({ ...s, params: { x } }).parts;
    expect(n.at).toEqual([x, x * x - 1, 1]);
    expect(p.at).toEqual(n.at);
    const analytical: V = [-2 * x, 1, 2];
    expect(dot(sub(n.end!, n.at!), analytical)).toBeCloseTo(length(analytical));
    for (const offset of p.points!) expect(dot(offset, analytical)).toBeCloseTo(0);
  }
  expect(() => frame({ id: "plane", kind: "tangent", field, point: [1, 1, 1] })).toThrow(
    /zero set/
  );
  expect(() =>
    frame({ id: "plane", kind: "tangent", field: "v-abs(u)", point: [0, 0, 0] })
  ).toThrow(/unstable/);
});
