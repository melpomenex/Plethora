import { expect, it } from "vitest";
import { requestedMirrorPair, verifiedMirrorScene, mirrorPairGeometry } from "./enantiomers";
import { compile, controls } from "../three/core";
import { studyWitness } from "./witness";

const prompt = "Create two mirror-image tetrahedral molecules side by side. Each has a central carbon bonded to hydrogen, fluorine, chlorine and bromine. Maintain approximately 109.47-degree bond angles and correct opposing stereochemistry. The molecules must be non-superimposable through rotation alone.";
const signal = new AbortController().signal;

it("honors the exact reported prompt and measures opposite handedness and bond angles", () => {
  const plan = requestedMirrorPair(prompt)!;
  expect(plan.halogens).toEqual(["F", "Cl", "Br"]);
  const scene = verifiedMirrorScene(plan, signal)!;
  expect(scene).toBeDefined();
  expect(controls(scene)).toHaveLength(6);
  const parts = compile(scene, 0, signal).parts;
  const pair = mirrorPairGeometry(parts, plan)!;
  expect(pair.map(p => p.handedness).sort()).toEqual([-1, 1]);
  expect(pair[0].angleDegrees).toBeCloseTo(109.47, 2);
  expect(studyWitness(prompt, "Chiral molecules.", scene, 0, signal).checks).toEqual([]);
  expect(mirrorPairGeometry(parts.filter(p => p.id !== "LeftBondH"), plan)).toBeUndefined();
  const sameHanded = structuredClone(scene);
  for (const o of sameHanded.objects) {
    if (o.parent === "Right" && typeof o.at?.[0] === "number") o.at[0] *= -1;
  }
  expect(studyWitness(prompt, "", sameHanded, 0, signal).checks).toContain("CHIRALITY_OR_BOND_ANGLE");
});
it("does not substitute a vetted scene for a conflicting angle, other ligand, or flat request", () => {
  for (const q of [prompt.replace("109.47", "90"), prompt + " Use SVG only.", prompt + " Add oxygen.", prompt + " Set bond lengths."])
    expect(requestedMirrorPair(q)).toBeUndefined();
});
