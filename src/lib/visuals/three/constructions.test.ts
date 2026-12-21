import { expect, it } from "vitest";
import { buildUniversalVisualInstruction } from "../agent/protocol";
import { compileInteractiveFallbackSvg } from "../interactive/compiler";
import { refineScene } from "./refinement";
import { compile, patch, template } from "./core";
import { decodeInline, spatialAnswer } from "./answer";
import { matchDemo } from "./generationIntent";
import { spatialInstruction, spatialOpportunity } from "./inlineCatalog";
import { examplesFor } from "./planning";
import { verifyScene } from "./verification";

const input = {
  title: "Two-source interference",
  duration: 2,
  derived: { sum: "left+right", left: "sin(phase)", right: "sin(phase+offset)", phase: "pi*t" },
  controls: [
    { key: "offset", label: "Phase offset", min: 0, max: Math.PI, step: 0.01, initial: 0 },
  ],
  objects: [{ id: "probe", kind: "sphere", at: [0, "sum", 0] }],
};
const scene = decodeInline(JSON.stringify({ scene: input }));
it("recomputes dependent geometry and readouts through playback, edits and history", async () => {
  const peak = compile(scene, 0.5);
  expect(peak.values.sum).toBeCloseTo(2);
  expect(peak.parts[0].at).toEqual([0, 2, 0]);
  const cancelled = patch(scene, { param: "offset", value: Math.PI });
  expect(compile(cancelled, 0.5).parts[0].at![1]).toBeCloseTo(0);
  const answer = await spatialAnswer("Explanation", {
    question: "Show interference in 3D",
    build: async () => JSON.stringify({ scene: input }),
  });
  expect(decodeInline(answer.split("\n").at(-2)!).derived).toEqual(input.derived);
});
it.each([
  [{ left: "right", right: "left" }, "REFERENCE"],
  [{ left: "1/0" }, "DOMAIN"],
  [{ sum: "abs(missing)" }, "EXPRESSION"],
  [{ sum: "window.alert(1)" }, "EXPRESSION"],
  [Object.fromEntries(Array.from({ length: 13 }, (_, i) => ["key" + i, "1"])), "SCHEMA"],
])("rejects invalid formulas %j", (derived, code) => {
  const result = verifyScene({ ...scene, derived });
  expect(result.scene).toBeUndefined();
  expect(result.diagnostics[0].code).toBe(code);
});
it("guards piecewise singularities and normalizes exact provider envelopes", () => {
  const wrapped = {
    "plethora-3d": { scene: { ...input, duration: "2", derived: { sum: "iflt(t,0.1,0,1/t)" } } },
  };
  const resolved = decodeInline(JSON.stringify(wrapped));
  expect(compile(resolved).values.sum).toBe(0);
  expect(compile(resolved, 0.5).values.sum).toBe(2);
  expect(() => decodeInline(JSON.stringify({ ...wrapped, extra: 1 }))).toThrow();
});
it("rejects the wrong molecular geometry and avoids unrelated reference demos", () => {
  const question = "Explain trigonal bipyramidal molecular geometry";
  const example = examplesFor(question);
  expect(
    compile(decodeInline(example, question)).parts.filter((p) => p.kind === "cylinder")
  ).toHaveLength(5);
  expect(() =>
    decodeInline(example.replaceAll("trigonalBipyramidal", "tetrahedral"), question)
  ).toThrow(/arrangement/);
  expect(matchDemo({ prompt: "Explain the bond angle of a tetrahedral silicate" })).toBeUndefined();
  expect(spatialOpportunity(question)).toBe(true);
  expect(spatialOpportunity("When was the telescope invented?")).toBe(false);
  expect(spatialInstruction(question)).not.toContain("pendulum");
  expect(buildUniversalVisualInstruction({ question: "Explain a network architecture" })).toContain(
    "connections"
  );
  expect(buildUniversalVisualInstruction({ question: "Text only, explain vectors" })).not.toContain(
    "plethora-"
  );
});
it.each([5, 30, 45, 60, 75])("preserves a %d degree ramp and normal force ratio", (angle) => {
  const { svg } = compileInteractiveFallbackSvg(
    { kind: "physics-sandbox", title: "Ramp", physicsModel: "incline" },
    { angle }
  );
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const [a, , b] = doc
    .querySelector("polygon")!
    .getAttribute("points")!
    .split(" ")
    .map((p) => p.split(",").map(Number));
  const slope = (a[1] - b[1]) / (b[0] - a[0]);
  expect((Math.atan(slope) * 180) / Math.PI).toBeCloseTo(angle, 1);
  const normal = doc.querySelector('line[marker-end="url(#force-normal)"]')!;
  const [x, y, u, v] = ["x1", "y1", "x2", "y2"].map((k) => Number(normal.getAttribute(k)));
  expect(Math.hypot(x - u, y - v) / 65).toBeCloseTo(Math.cos((angle * Math.PI) / 180), 2);
  expect(Math.abs(x - u - slope * (y - v))).toBeLessThan(0.5);
});
it("breaks the SVG path at an off-grid step", () => {
  const { svg } = compileInteractiveFallbackSvg({
    kind: "function-plot",
    title: "Step",
    domain: [-1, 1],
    range: [-1, 2],
    series: [{ id: "s", label: "step", expression: "iflt(x,0.001,0,1)" }],
  });
  expect(svg.match(/data-series-id="s" d="([^"]+)/)?.[1].match(/M/g)).toHaveLength(2);
});
it.each([6, 16, 22])("attaches all %d pairs to sampled helix vertices", (pairs) => {
  const { parts } = compile(template("dna", { pairs, open: 63 }));
  for (const base of parts.filter((p) => p.id.startsWith("base"))) {
    expect(
      parts
        .filter((p) => p.kind === "tube")
        .some((p) => p.points!.some((q) => Math.hypot(...q.map((v, i) => v - base.at![i])) < 1e-9))
    ).toBe(true);
  }
});
it("constructs ideal coordination locally without swallowing additional constraints", async () => {
  const question = "Show an ideal trigonal bipyramidal molecule with identical ligands in 3D";
  const answer = await spatialAnswer("Explanation", { question, infer: true });
  expect(answer).toContain('"arrangement":"trigonalBipyramidal"');
  expect(
    await spatialAnswer("Explanation", {
      question: question + " and a rotating cutting plane",
      infer: true,
    })
  ).toBe("Explanation");
});
it("uses deterministic slider findings even when the visual critic misses them", async () => {
  const initial = decodeInline(JSON.stringify({ scene: { ...input, derived: { sum: "t" } } }));
  const result = await refineScene(initial, {
    question: "Use the phase slider",
    rounds: 1,
    capture: () => "data:image/png;base64,AAAA",
    critic: async () =>
      JSON.stringify({
        verdict: "accept",
        scores: {
          science: 96,
          spatial: 96,
          readability: 96,
          composition: 96,
          interaction: 96,
          education: 96,
        },
        issues: [],
      }),
    repair: async (prompt) => {
      expect(prompt).toContain("No sampled response to offset");
      return JSON.stringify({
        operations: [{ replace: { id: "probe", kind: "sphere", at: [0, "t+offset", 0] } }],
      });
    },
  });
  expect(result.history.map((h) => h.staticControls)).toEqual([1, 0]);
  expect(result.stop).toBe("Accepted");
});

it("keeps parallel cross-product operands and a zero readout without rendering a zero-length normal", () => {
  const scene = decodeInline(JSON.stringify({scene:{
    title:"Antisymmetric cross product",
    controls:[{key:"theta",label:"Angle",min:0,max:Math.PI,step:.01,initial:Math.PI/2}],
    objects:[{id:"a",kind:"arrow",end:[2,0,0]},{id:"b",kind:"arrow",end:["2*cos(theta)","2*sin(theta)",0]},
      {id:"ab",kind:"cross",refs:["a","b"]},{id:"ba",kind:"cross",refs:["b","a"]}]
  }}));
  expect(verifyScene(scene).scene).toBeDefined();
  expect(compile(scene).values["|ab|"]).toBeCloseTo(4);
  const parallel = compile(patch(scene,{param:"theta",value:0}));
  expect(parallel.parts.map(p=>p.id)).toEqual(["a","b"]);
  expect(parallel.values["|ab|"]).toBe(0);
  expect(parallel.values["|ba|"]).toBe(0);
});
