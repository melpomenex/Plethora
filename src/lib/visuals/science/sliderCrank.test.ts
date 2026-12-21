import { expect, it } from "vitest";
import { replacement } from "./candidate";
import { requestFor } from "./request";
import { studyWitness } from "./witness";
import { decodeInline } from "../three/answer";
import { compile } from "../three/core";
import { sliderCrankDimensions } from "./sliderCrank";
const q =
  "Build an animated slider-crank mechanism with a 2-unit crank radius and a 5-unit connecting rod. Allow me to control the crank angle and display piston position. Maintain the connecting rod's length throughout the animation.";
const signal = new AbortController().signal;
it("routes an animated slider crank to the spatial reviewer and measures the whole revolution", () => {
  expect(requestFor(q)).toMatchObject({ medium: "3d", required: true });
  const scene = decodeInline(replacement(q)!.split("\n\n").at(-1)!, q);
  expect(studyWitness(q, "", scene, 0, signal).checks).toEqual([]);
  scene.params.angle = 0;
  for (let i = 0; i <= 360; i++) {
    const f = compile(scene, i / 90);
    const rod = f.parts.find((p) => p.id === "rod")!;
    expect(Math.hypot(...rod.at!)).toBeCloseTo(2);
    expect(Math.hypot(...rod.end!.map((v, j) => v - rod.at![j]))).toBeCloseTo(5);
    expect(f.values.pistonX).toBeCloseTo(rod.end![0]);
  }
  for (const [angle, x] of [
    [0, 7],
    [90, Math.sqrt(21)],
    [180, 3],
    [360, 7],
  ])
    expect(compile({ ...scene, params: { angle } }, 0).values.pistonX).toBeCloseTo(x);
  scene.derived!.pistonX = "pinX+sqrt(16-pinY*pinY)";
  expect(studyWitness(q, "", scene, 0, signal).checks).toContain("LINKAGE");
});
it("respects other dimensions, units, extra constraints and explicit media", () => {
  expect(
    sliderCrankDimensions(
      "Animate a slider crank with crank radius of 1.5 units and connecting rod length of 4 units"
    )
  ).toEqual({ radius: 1.5, length: 4 });
  for (const s of [
    q.replace("5-unit", "1-unit"),
    q.replace("2-unit", "2-cm"),
    q + " Use 30 rpm.",
    q + " Use a flat diagram.",
    q + " Text only.",
  ])
    expect(replacement(s)).toBeUndefined();
});
