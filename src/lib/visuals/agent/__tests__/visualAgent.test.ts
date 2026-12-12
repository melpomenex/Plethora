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
