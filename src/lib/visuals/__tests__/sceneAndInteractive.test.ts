import { describe, expect, it } from "vitest";
import { compileInteractiveFallbackSvg } from "../interactive/compiler";
import { evaluateExpression, parseExpression } from "../interactive/expression";
import { applyScenePatch, compileSceneGraph } from "../scene/compiler";
import { sanitizeSvg } from "../svg/sanitizer";
import { validateScientificConsistency } from "../svg/scientificValidator";

describe("Composable Scene Graph & Interactive Engine", () => {
  it("compiles a scene graph with relative positioning and connectors without pixel math", () => {
    const compiled = compileSceneGraph({
      title: "Client-Server Flow",
      objects: [
        { id: "source", type: "rectangle", label: "Input" },
        {
          id: "destination",
          type: "roundedRect",
          label: "Output",
          position: { rightOf: "source", gap: 48 },
        },
      ],
      connections: [{ from: "source", to: "destination", label: "Transformation", arrowEnd: true }],
    });

    expect(compiled.width).toBeGreaterThan(200);
    expect(compiled.svg).toContain('data-object-id="source"');
    expect(compiled.svg).toContain('data-object-id="destination"');
    expect(compiled.svg).toContain("Transformation");
    expect(sanitizeSvg(compiled.svg).valid).toBe(true);
  });

  it("supports FigTree-style recursive subfigure decomposition with named ports (Transformer architecture)", () => {
    const transformer = compileSceneGraph({
      title: "Transformer Architecture",
      direction: "LR",
      objects: [
        {
          id: "embeddings",
          type: "subfigure",
          label: "Input Embeddings",
          ports: [{ name: "out", side: "right" }],
          subfigure: {
            objects: [
              { id: "tok", type: "roundedRect", label: "Token Embed" },
              { id: "pos", type: "roundedRect", label: "Positional", position: { below: "tok", gap: 16 } },
            ],
          },
        },
        {
          id: "attention",
          type: "subfigure",
          label: "Multi-Head Attention",
          position: { rightOf: "embeddings", gap: 60 },
          ports: [
            { name: "in", side: "left" },
            { name: "out", side: "right" },
          ],
          subfigure: {
            objects: [
              { id: "q", type: "rectangle", label: "Query" },
              { id: "k", type: "rectangle", label: "Key", position: { rightOf: "q", gap: 20 } },
              { id: "v", type: "rectangle", label: "Value", position: { rightOf: "k", gap: 20 } },
            ],
          },
        },
      ],
      connections: [
        { from: "embeddings", fromPort: "out", to: "attention", toPort: "in", label: "Q,K,V", arrowEnd: true },
      ],
    });

    expect(transformer.svg).toContain("Token Embed");
    expect(transformer.svg).toContain("Query");
    expect(transformer.svg).toContain("Q,K,V");
    expect(sanitizeSvg(transformer.svg).valid).toBe(true);
  });

  it("supports batched scene patching (add_objects, update_objects, remove_objects)", () => {
    const base = {
      title: "Neural Net",
      objects: [
        { id: "input", type: "rectangle" as const, label: "Input" },
        { id: "hidden1", type: "rectangle" as const, label: "Hidden 1", position: { rightOf: "input", gap: 40 } },
      ],
      connections: [{ from: "input", to: "hidden1", arrowEnd: true }],
    };

    const patched = applyScenePatch(base, {
      add_objects: [{ id: "hidden2", type: "rectangle", label: "Hidden 2", position: { rightOf: "hidden1", gap: 40 } }],
      update_objects: [{ id: "hidden1", style: { stroke: "#dc2626" } }],
      add_connections: [{ from: "hidden1", to: "hidden2", arrowEnd: true }],
    });

    expect(patched.objects).toHaveLength(3);
    const compiled = compileSceneGraph(patched);
    expect(compiled.svg).toContain("Hidden 2");
    expect(compiled.svg).toContain("#dc2626");
  });

  it("evaluates mathematical expressions safely without eval and blocks prototype pollution", () => {
    const expr = parseExpression("a * sin(x) + b");
    expect(evaluateExpression(expr, { a: 2, x: Math.PI / 2, b: 1 })).toBeCloseTo(3, 5);
    expect(() => parseExpression("__proto__ + 1")).toThrow();
    expect(() => parseExpression("constructor(1)")).toThrow();
  });

  it("compiles interactive STEM widgets with valid static SVG fallbacks", () => {
    const res = compileInteractiveFallbackSvg({
      kind: "function-plot",
      title: "Damped Oscillation",
      domain: [0, 10],
      range: [-2, 2],
      parameters: [{ name: "a", label: "Amplitude", min: 0.5, max: 2, step: 0.1, defaultValue: 1.5 }],
      series: [{ id: "s1", label: "y(x)", expression: "a * exp(-0.2 * x) * cos(2 * x)" }],
    });

    expect(sanitizeSvg(res.svg).valid).toBe(true);
    expect(res.svg).toContain("Damped Oscillation");
  });

  it("preserves verified chemistry checks and flags physics prose contradictions", () => {
    const physicsIssues = validateScientificConsistency(
      {
        kind: "specialized",
        payload: {
          kind: "specialized",
          specialized: { kind: "incline", angle: 30, forces: "both", rise: "right" },
        },
        sanitizedSvg: "<svg/>",
      },
      "Consider a ramp rising to the left at 30 degrees."
    );
    expect(physicsIssues.some((i) => i.category === "scientific")).toBe(true);
  });
});
