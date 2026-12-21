import { describe, expect, it } from "vitest";
import { compile } from "./core";
import { validateInlineCustomScene } from "./inlineScene";
import { buildUniversalVisualInstruction, splitInlineVisualsV2 } from "../agent/protocol";

const envelope = { scene: {
  title: "Spheres at different depths",
  controls: [{ key: "depth", label: "Depth", unit: "", min: -2, max: 2, initial: 0, step: 1 }],
  objects: [{ id: "marker", kind: "sphere", at: [0, 0, "depth"], radius: 0.4 }],
} };

describe("Inline 3D scenes", () => {
  it("validates the bounded scene and updates geometry from controls", () => {
    const scene = validateInlineCustomScene(JSON.stringify(envelope));
    expect(compile(scene).parts[0].at).toEqual([0, 0, 0]);
    expect(compile({ ...scene, params: { depth: 2 } }).parts[0].at).toEqual([0, 0, 2]);
  });
  it("rejects unsupported keys, empty scenes, and renderer budget violations", () => {
    for (const scene of [
      { ...envelope.scene, source: "unsupported" },
      { ...envelope.scene, objects: [] },
      { ...envelope.scene, duration: 21 },
      { ...envelope.scene, objects: [{ id: "shape", kind: "sphere", color: "invalid-color" }] },
      { ...envelope.scene, objects: Array(33).fill(envelope.scene.objects[0]) },
    ]) expect(() => validateInlineCustomScene(JSON.stringify({ scene }))).toThrow();
    expect(() => validateInlineCustomScene(JSON.stringify({ ...envelope, template: "cross" }))).toThrow();
  });
  it("sanitizes Flash/Nano shape synonyms, opacity bounds, and pre-exploded defaults", () => {
    const scene = validateInlineCustomScene(
      JSON.stringify({
        scene: {
          title: "ATP Synthase Cutaway",
          controls: [
            { key: "explode", label: "Explode", unit: "", min: 0, max: 1, step: 0.05, initial: 0.35 },
          ],
          objects: [
            { id: "cRing", kind: "ring", at: [0, 0, 0], radius: 0.9, thickness: 0.16, color: "#3b82f6", label: "F0 c-ring" },
            { id: "stalk", kind: "stalk", at: [0, 0, 0], end: [0, 2.2, 0], radius: 0.14, color: "#14b8a6", opacity: 1.5, label: "Central stalk" },
            { id: "f1Head", kind: "sphere", at: [0, 2.2, 0], size: [2, 1.4, 2], color: "#f59e0b", opacity: 0.01, label: "F1 catalytic head" },
            { id: "atpOut", kind: "arrow", at: [0.6, 2.1, 0], end: [1.8, 2.6, 0], color: "#22c55e", label: "ATP out" },
            { id: "adpIn", kind: "arrow", at: [-1.8, 2.6, 0], end: [-0.6, 2.1, 0], color: "#ef4444", label: "ADP + Pi in" },
          ],
        },
      })
    );
    expect(scene.params.explode).toBe(0);
    expect(scene.controls?.[0].initial).toBe(0);
    const parts = compile(scene).parts;
    expect(parts.find((p) => p.id === "cRing")?.kind).toBe("torus");
    expect(parts.find((p) => p.id === "stalk")?.kind).toBe("cylinder");
    expect(parts.find((p) => p.id === "stalk")?.opacity).toBe(1);
    expect(parts.find((p) => p.id === "f1Head")?.opacity).toBe(0.04);
  });
  it("keeps incomplete or unsupported fences from producing a renderable disclosure", () => {
    const tagged = (raw: string, closed = true) => "Before.\n```plethora-3d\n" + raw + (closed ? "\n```\nAfter." : "");
    expect(splitInlineVisualsV2(tagged(JSON.stringify(envelope), false))).toEqual([{ type: "text", content: "Before.\n" }]);
    expect(splitInlineVisualsV2(tagged(JSON.stringify(envelope))).map(p => p.type)).toEqual(["text", "spatial-demo", "text"]);
    expect(splitInlineVisualsV2(tagged('{"template":"unknown"}')).map(p => p.type)).toEqual(["text", "text"]);
    expect(buildUniversalVisualInstruction()).toContain("a compact custom scene is allowed");
    expect(buildUniversalVisualInstruction()).toContain("opposing flows");
    expect(buildUniversalVisualInstruction()).toContain("explode=0");
  });
});
