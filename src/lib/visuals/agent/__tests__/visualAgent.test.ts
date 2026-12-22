import { describe, expect, it, vi } from "vitest";
import { resolveModelVisualCapabilities } from "../capabilities";
import {
  buildUniversalVisualInstruction,
  splitInlineVisualsV2,
} from "../protocol";
import { applyLocalVisualRepairs, runBoundedVisualRevision } from "../repair";
import { executeVisualTool, type VisualToolContext } from "../tools";
import {
  buildVisualArtifactFromPayload,
  orchestrateVisualGeneration,
} from "../orchestrator";
import type { VisualArtifactV2 } from "../../types";

describe("resolveModelVisualCapabilities", () => {
  it("resolves capabilities across DeepSeek, MiniMax, Qwen, Inception Mercury, OpenRouter, OpenAI, Anthropic, Gemini, and Ollama", () => {
    const deepseekR1 = resolveModelVisualCapabilities({
      provider: "deepseek",
      modelId: "deepseek-reasoner",
    });
    expect(deepseekR1.provider).toBe("deepseek");
    expect(deepseekR1.reasoning).toBe(true);
    expect(deepseekR1.vision).toBe(false);
    expect(deepseekR1.preferredTier).toBe(4);

    const minimax = resolveModelVisualCapabilities({
      provider: "minimax",
      modelId: "MiniMax-M1",
    });
    expect(minimax.provider).toBe("minimax");
    expect(minimax.reasoning).toBe(true);
    expect(minimax.nativeToolCalling).toBe(true);

    const qwenVl = resolveModelVisualCapabilities({
      provider: "qwen",
      modelId: "qwen2.5-vl-72b-instruct",
    });
    expect(qwenVl.vision).toBe(true);
    expect(qwenVl.preferredTier).toBe(3);

    const mercury = resolveModelVisualCapabilities({
      provider: "openai",
      modelId: "mercury-coder",
      config: { baseUrl: "https://api.inceptionlabs.ai/v1" },
    });
    expect(mercury.modelId).toBe("mercury-coder");
    expect(mercury.nativeToolCalling).toBe(true);

    const gemini = resolveModelVisualCapabilities({
      provider: "gemini",
      modelId: "gemini-2.5-flash",
    });
    expect(gemini.vision).toBe(true);
    expect(gemini.reasoning).toBe(true);
    expect(gemini.maxContextTokens).toBe(1_000_000);

    const anthropic = resolveModelVisualCapabilities({
      provider: "anthropic",
      modelId: "claude-3-7-sonnet-20250219",
    });
    expect(anthropic.vision).toBe(true);
    expect(anthropic.reasoning).toBe(true);

    const ollamaSmall = resolveModelVisualCapabilities({
      provider: "ollama",
      modelId: "llama3.2",
      config: { contextWindowTokens: 4096 },
    });
    expect(ollamaSmall.provider).toBe("ollama");
    expect(ollamaSmall.maxContextTokens).toBe(4096);
    expect(ollamaSmall.preferredTier).toBe(1);
  });
});

describe("splitInlineVisualsV2", () => {
  it("preserves v1 plethora-visual blocks and aligns incline direction", () => {
    const md = [
      "The ramp rises to the left.",
      "```plethora-visual",
      '{"kind":"incline","angle":30,"forces":"both"}',
      "```",
    ].join("\n");

    const parts = splitInlineVisualsV2(md);
    const visualPart = parts.find((p) => p.type === "visual");
    expect(visualPart).toBeDefined();
    if (visualPart?.type === "visual") {
      expect(visualPart.visual).toEqual({
        kind: "incline",
        angle: 30,
        forces: "both",
        rise: "left",
      });
    }
  });

  it("parses plethora-diagram, plethora-svg, tagged fallback, and bare JSON, while ignoring ordinary code blocks", () => {
    const md = [
      "Example SVG code:",
      "```svg",
      '<svg><circle cx="10" cy="10" r="5"/></svg>',
      "```",
      "Example JSON code:",
      "```json",
      '{"hello": "world"}',
      "```",
      "```plethora-svg",
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="20"/></svg>',
      "```",
      "```plethora-diagram",
      '{"kind":"scene","title":"Flow","objects":[{"id":"a","type":"rect","label":"A"}]}',
      "```",
      '<plethora-diagram>{"op":"patch","targetId":"visual-1","remove_objects":["a"]}</plethora-diagram>',
      "plethora-diagram",
      '{"kind":"sequence","labels":["Step 1","Step 2"]}',
    ].join("\n");

    const parts = splitInlineVisualsV2(md);
    const visuals = parts.filter((p) => p.type === "visual-v2");
    expect(visuals).toHaveLength(4);
    expect(visuals[0]).toMatchObject({
      type: "visual-v2",
      format: "plethora-svg",
      payload: { kind: "svg" },
    });
    expect(visuals[1]).toMatchObject({
      type: "visual-v2",
      format: "plethora-diagram",
      payload: { kind: "scene" },
    });
    expect(visuals[2]).toMatchObject({
      type: "visual-v2",
      format: "plethora-diagram",
      patch: { op: "patch", targetId: "visual-1" },
    });
    expect(visuals[3]).toMatchObject({
      type: "visual-v2",
      format: "plethora-diagram",
      payload: { kind: "specialized", specialized: { kind: "sequence" } },
    });

    const textJoined = parts
      .filter((p) => p.type === "text")
      .map((p) => p.content)
      .join("");
    expect(textJoined).toContain("```svg");
    expect(textJoined).toContain("```json");
  });

  it("emits partial: true during streaming without broken SVG", () => {
    const partialSvg = "Here is a diagram:\n```plethora-svg\n<svg><rect x='0'";
    const parts = splitInlineVisualsV2(partialSvg);
    const v = parts.find((p) => p.type === "visual-v2");
    expect(v).toEqual({
      type: "visual-v2",
      format: "plethora-svg",
      partial: true,
    });
  });

  it("recovers bare plethora-svg blocks with blank lines and tagged <plethora-svg> fallbacks", () => {
    const md = [
      "A simple pendulum trades energy.",
      "",
      "plethora-svg",
      "",
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">',
      "",
      "<!-- Pivot point -->",
      "",
      '<circle cx="320" cy="50" r="5" fill="#333"/>',
      "",
      '<circle cx="320" cy="300" r="20" fill="#CC0000"/>',
      "",
      "</svg>",
      "",
      "Afterward:",
      '<plethora-svg><svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg></plethora-svg>',
      "",
      "```",
      "plethora-svg",
      '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="5"/></svg>',
      "```",
    ].join("\n");

    const parts = splitInlineVisualsV2(md);
    const visuals = parts.filter((p) => p.type === "visual-v2");
    expect(visuals).toHaveLength(3);
    for (const v of visuals) {
      expect(v).toMatchObject({
        type: "visual-v2",
        format: "plethora-svg",
        payload: { kind: "svg" },
        partial: false,
      });
    }
    const textJoined = parts
      .filter((p) => p.type === "text")
      .map((p) => p.content)
      .join("");
    expect(textJoined).not.toContain("<svg");
    expect(textJoined).not.toContain("plethora-svg");
  });

  it("handles bare plethora-svg with nested svg and streaming unclosed svg", () => {
    const streaming = "Explanation.\n\nplethora-svg\n\n<svg viewBox=\"0 0 100 100\">\n<circle cx=\"10\"";
    const streamParts = splitInlineVisualsV2(streaming);
    expect(streamParts.find((p) => p.type === "visual-v2")).toEqual({
      type: "visual-v2",
      format: "plethora-svg",
      partial: true,
    });
    const streamText = streamParts
      .filter((p) => p.type === "text")
      .map((p) => p.content)
      .join("");
    expect(streamText).not.toContain("<svg");

    const nested = 'plethora-svg\n<svg><g><!-- </svg> --><svg><rect/></svg></g></svg>\nAfter.';
    const nestedParts = splitInlineVisualsV2(nested);
    const v = nestedParts.find((p) => p.type === "visual-v2");
    expect(v).toMatchObject({
      type: "visual-v2",
      format: "plethora-svg",
      payload: { kind: "svg", svg: '<svg><g><!-- </svg> --><svg><rect/></svg></g></svg>' },
      partial: false,
    });
    expect(nestedParts.at(-1)).toEqual({ type: "text", content: "\nAfter." });
  });

  it("ignores bare plethora-svg inside ordinary code blocks and without an svg element", () => {
    const md = [
      "```markdown",
      "plethora-svg",
      "<svg><rect/></svg>",
      "```",
      "plethora-svg",
      "just prose here",
    ].join("\n");
    const parts = splitInlineVisualsV2(md);
    expect(parts.filter((p) => p.type === "visual-v2")).toHaveLength(0);
  });

  it("rejects SVG payloads larger than 256 KB", () => {
    const huge = `<svg xmlns="http://www.w3.org/2000/svg">${"a".repeat(260 * 1024)}</svg>`;
    const md = `\`\`\`plethora-svg\n${huge}\n\`\`\``;
    const parts = splitInlineVisualsV2(md);
    expect(parts[0]).toMatchObject({
      type: "visual-v2",
      format: "plethora-svg",
      error: expect.stringContaining("256 KB"),
    });
  });

  it("builds universal visual instruction with active artifacts", () => {
    const instr = buildUniversalVisualInstruction({
      includeFullSchema: true,
      activeArtifacts: [{ id: "v-1", title: "Cell", kind: "scene" }],
    });
    expect(instr).toContain("plethora-svg");
    expect(instr).toContain("plethora-diagram");
    expect(instr).toContain('id="v-1"');
    expect(instr).toContain("Scene schema example");
  });
});

describe("applyLocalVisualRepairs & runBoundedVisualRevision", () => {
  it("repairs missing xmlns, entities, small fonts, missing marker defs, and out-of-bounds viewBox", () => {
    const brokenSvg = `<svg viewBox="0 0 100 100"><line x1="10" y1="10" x2="180" y2="140" stroke="#000" marker-end="url(#arrow)" /><text x="20" y="30" font-size="6">A &amp B &nbsp; C</text></svg>`;
    const first = applyLocalVisualRepairs(brokenSvg, {
      status: "revision_required",
      structuralValid: true,
      visualQualityScore: 60,
      scientificallyChecked: false,
      issues: [],
      geometrySummary: {
        viewBox: { x: 0, y: 0, width: 100, height: 100 },
        elementCount: 2,
        textCount: 1,
        objects: [{ id: "t1", tag: "text", bbox: { x: 20, y: 20, width: 170, height: 130 } }],
        connectors: [{ x1: 10, y1: 10, x2: 180, y2: 140 }],
      },
    });

    expect(first.repaired).toBe(true);
    expect(first.actions).toContain("added_xmlns");
    expect(first.actions).toContain("repaired_entities");
    expect(first.actions).toContain("clamped_small_fonts");
    expect(first.actions).toContain("added_missing_marker_defs");
    expect(first.actions).toContain("expanded_viewbox");
    expect(first.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(first.svg).toContain('<marker id="arrow"');
    expect(first.svg).toContain('font-size="10"');
  });

  it("respects enforcePrivacy and preserves prior SVG when blocked", async () => {
    const caps = resolveModelVisualCapabilities({
      provider: "openai",
      modelId: "gpt-4o",
    });
    const reviseWithModel = vi.fn();
    const res = await runBoundedVisualRevision({
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>',
      report: {
        status: "revision_required",
        structuralValid: true,
        visualQualityScore: 50,
        scientificallyChecked: false,
        issues: [
          {
            code: "EMPTY",
            severity: "warning",
            category: "visual",
            suggestion: "Add content",
          },
        ],
      },
      capabilities: caps,
      enforcePrivacy: async () => false,
      reviseWithModel,
    });

    expect(res.privacyBlocked).toBe(true);
    expect(reviseWithModel).not.toHaveBeenCalled();
  });
});

describe("executeVisualTool & orchestrateVisualGeneration", () => {
  it("executes batched visual tools cleanly", async () => {
    const caps = resolveModelVisualCapabilities({
      provider: "deepseek",
      modelId: "deepseek-chat",
    });
    const ctx: VisualToolContext = {
      capabilities: caps,
      artifacts: new Map<string, VisualArtifactV2>(),
    };

    const capRes = await executeVisualTool(
      { name: "get_visual_capabilities", args: {} },
      ctx
    );
    expect(capRes.ok).toBe(true);

    const createRes = await executeVisualTool(
      {
        name: "create_scene",
        args: {
          id: "diag-1",
          scene: {
            title: "Pipeline",
            direction: "LR",
            objects: [
              { id: "a", type: "roundedRect", label: "Input" },
              { id: "b", type: "roundedRect", label: "Output", position: { rightOf: "a", gap: 40 } },
            ],
            connections: [{ from: "a", to: "b", arrowEnd: true }],
          },
        },
      },
      ctx
    );
    expect(createRes.ok).toBe(true);
    expect(createRes.artifactId).toBe("diag-1");

    const patchRes = await executeVisualTool(
      {
        name: "patch_scene",
        args: {
          id: "diag-1",
          patch: {
            add_objects: [{ id: "c", type: "roundedRect", label: "Done", position: { rightOf: "b", gap: 40 } }],
            add_connections: [{ from: "b", to: "c", arrowEnd: true }],
          },
        },
      },
      ctx
    );
    expect(patchRes.ok).toBe(true);

    const inspectRes = await executeVisualTool(
      { name: "inspect_diagram", args: { id: "diag-1" } },
      ctx
    );
    expect(inspectRes.ok).toBe(true);
    expect(inspectRes.data?.geometrySummary).toBeDefined();

    const pubRes = await executeVisualTool(
      { name: "publish_diagram", args: { id: "diag-1" } },
      ctx
    );
    expect(pubRes.ok).toBe(true);
    expect(pubRes.data?.published).toBe(true);
  });

  it("supports both 1-arg and 2-arg buildVisualArtifactFromPayload and orchestrates generation", async () => {
    const caps = resolveModelVisualCapabilities({
      provider: "anthropic",
      modelId: "claude-3-7-sonnet-20250219",
    });

    const a1 = buildVisualArtifactFromPayload({
      id: "v1",
      payload: {
        kind: "svg",
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect x="10" y="10" width="80" height="40" fill="#2563eb"/></svg>',
      },
    });
    expect(a1.id).toBe("v1");
    expect(a1.validation.structuralValid).toBe(true);

    const a2 = buildVisualArtifactFromPayload(
      { kind: "specialized", specialized: { kind: "sequence", labels: ["Start", "End"] } },
      { id: "v2", title: "Seq" }
    );
    expect(a2.id).toBe("v2");
    expect(a2.title).toBe("Seq");

    const orch = await orchestrateVisualGeneration({
      payload: {
        kind: "svg",
        svg: '<svg viewBox="0 0 200 100"><rect x="10" y="10" width="80" height="40" fill="#2563eb"/></svg>',
      },
      capabilities: caps,
    });
    expect(orch.repairedLocally).toBe(true);
    expect(orch.repairActions).toContain("added_xmlns");
    expect(orch.artifact.validation.structuralValid).toBe(true);
  });
});

it("expands dense links between adjacent layers only and limits the expanded work", () => {
  function parse(layers: string[][]) {
    const text = ["```plethora-diagram", JSON.stringify({kind:"layers",layers}), "```"].join("\n");
    return splitInlineVisualsV2(text).find(part=>part.type==="visual-v2")?.payload;
  }
  const result = parse([["a","b"],["c","d","e"],["f"]]);
  if (result?.kind !== "scene") throw new Error("Expected scene");
  const {objects, connections} = result.scene;
  expect(objects).toHaveLength(6);
  expect(connections).toHaveLength(9);
  const levels = new Map(objects.map(o=>[o.id,o.layer!]));
  for (const edge of connections!) expect(levels.get(edge.to)).toBe(levels.get(edge.from)! + 1);
  expect(new Set(connections!.map(e=>e.from+"->"+e.to)).size).toBe(9);
  expect(parse([Array(12).fill("A"),Array(12).fill("B")])).toBeUndefined();
});

it("stops at a repeated SVG without spending another revision", async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>';
  const reviseWithModel = vi.fn(async()=>({svg}));
  const result = await runBoundedVisualRevision({
    svg, report: {status:"revision_required",structuralValid:true,visualQualityScore:50,
      scientificallyChecked:false,issues:[]},
    capabilities:resolveModelVisualCapabilities({provider:"openai",modelId:"gpt-4o"}),
    reviseWithModel,
  });
  expect(result.svg).toBe(svg);
  expect(reviseWithModel).toHaveBeenCalledTimes(1);
});

it("repairs a revised candidate SVG using its own geometry rather than the previous report", async () => {
  const oldSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="0" y="0" width="200" height="200" fill="#000"/></svg>';
  const newSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="40" fill="#2563eb"/></svg>';
  const oldReport = {
    status: "revision_required" as const,
    structuralValid: true,
    visualQualityScore: 50,
    scientificallyChecked: false,
    issues: [],
    geometrySummary: {
      viewBox: { x: 0, y: 0, width: 100, height: 100 },
      elementCount: 1,
      textCount: 0,
      objects: [{ id: "old", tag: "rect", bbox: { x: 0, y: 0, width: 200, height: 200 } }],
      connectors: [],
      labels: [],
    },
  };
  const result = await runBoundedVisualRevision({
    svg: oldSvg,
    report: oldReport,
    capabilities: resolveModelVisualCapabilities({ provider: "openai", modelId: "gpt-4o" }),
    reviseWithModel: async () => ({ svg: newSvg }),
  });
  expect(result.improved).toBe(true);
  expect(result.svg).toContain('viewBox="0 0 100 100"');
});
