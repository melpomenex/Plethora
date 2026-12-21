import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../tauri", () => ({
  isTauri: () => false,
  invokeCommand: vi.fn(),
}));

import { resolveModelVisualCapabilities } from "../agent/capabilities";
import { orchestrateVisualGeneration } from "../agent/orchestrator";
import { splitInlineVisualsV2 } from "../agent/protocol";
import {
  appendArtifactRevision,
  clearInMemoryVisualArtifacts,
  findReferencedArtifact,
  getVisualArtifact,
  saveVisualArtifact,
  upgradeLegacyLessonVisual,
} from "../persistence/repository";

describe("Model-Agnostic Visual Agent & Persistence", () => {
  beforeEach(() => {
    clearInMemoryVisualArtifacts();
  });

  it("resolves capabilities dynamically for inexpensive DeepSeek, MiniMax, Qwen, Mercury, and Ollama models without switching providers", () => {
    const deepseek = resolveModelVisualCapabilities({
      provider: "deepseek",
      modelId: "deepseek-chat",
    });
    expect(deepseek.provider).toBe("deepseek");
    expect(deepseek.vision).toBe(false);
    expect(typeof deepseek.nativeToolCalling).toBe("boolean");

    const minimax = resolveModelVisualCapabilities({
      provider: "openrouter",
      modelId: "minimax/minimax-01",
    });
    expect(minimax.provider).toBe("openrouter");
    expect(minimax.modelId).toBe("minimax/minimax-01");

    const qwenVision = resolveModelVisualCapabilities({
      provider: "openrouter",
      modelId: "qwen/qwen3.8-flash",
    });
    expect(qwenVision.vision).toBe(true);

    const ollama = resolveModelVisualCapabilities({
      provider: "ollama",
      modelId: "llama3.2:latest",
    });
    expect(ollama.provider).toBe("ollama");
    expect(ollama.vision).toBe(false);
  });

  it("parses non-tool-calling tagged fallback protocols while ignoring ordinary code examples", () => {
    const response = [
      "Here is an ordinary SVG code example that should NOT render as a diagram:",
      "```svg",
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>',
      "```",
      "And here is a novel chloroplast illustration:",
      "```plethora-svg",
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><ellipse cx="200" cy="130" rx="160" ry="90" fill="#d1fae5" stroke="#059669"/><text x="200" y="130" text-anchor="middle" font-size="14">Chloroplast Stroma &amp; Thylakoid</text></svg>',
      "```",
      "For a non-visual question, no diagram block is emitted.",
    ].join("\n");

    const parts = splitInlineVisualsV2(response);
    const visuals = parts.filter((p) => p.type !== "text");
    expect(visuals).toHaveLength(1);
    expect(parts[0].type).toBe("text");
    if (parts[0].type === "text") {
      expect(parts[0].content).toContain("```svg");
    }

    const nonVisual = splitInlineVisualsV2("2 + 2 equals 4.");
    expect(nonVisual).toHaveLength(1);
    expect(nonVisual[0].type).toBe("text");
  });

  it("handles malformed JSON/SVG gracefully and allows text-only model to repair layout issues", async () => {
    const malformed = splitInlineVisualsV2("```plethora-diagram\n{bad json\n```");
    const vis = malformed.find((p) => p.type === "visual-v2");
    expect(vis).toBeDefined();
    if (vis && vis.type === "visual-v2") {
      expect(vis.payload).toBeUndefined();
    }

    const caps = resolveModelVisualCapabilities({ provider: "deepseek", modelId: "deepseek-chat" });
    const badSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
      <rect x="10" y="10" width="80" height="40" clip-path="url(#missing_clip)"/>
      <text id="l1" x="20" y="40" font-size="14">Alpha</text>
      <text id="l2" x="22" y="42" font-size="14">Beta</text>
    </svg>`;

    const result = await orchestrateVisualGeneration({
      payload: { kind: "svg", svg: badSvg },
      capabilities: caps,
      reviseWithModel: async (input) => {
        expect(input.imageDataUrl).toBeUndefined();
        expect(input.userPrompt).toContain("UNRESOLVED_REF");
        return {
          svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
            <rect x="10" y="10" width="80" height="40"/>
            <text id="l1" x="20" y="30" font-size="14">Alpha</text>
            <text id="l2" x="20" y="75" font-size="14">Beta</text>
          </svg>`,
        };
      },
    });

    expect(result.revisionsUsed).toBeGreaterThanOrEqual(1);
    expect(result.artifact.validation.structuralValid).toBe(true);
  });

  it("respects AbortSignal cancellation, revision budget exhaustion, and privacy gates", async () => {
    const caps = resolveModelVisualCapabilities({ provider: "deepseek", modelId: "deepseek-chat" });
    const controller = new AbortController();
    controller.abort();

    const canceled = await orchestrateVisualGeneration({
      payload: {
        kind: "svg",
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="10" y="20" font-size="12">A</text><text x="12" y="21" font-size="12">B</text></svg>`,
      },
      capabilities: caps,
      signal: controller.signal,
      reviseWithModel: async () => null,
    });
    expect(canceled.aborted).toBe(true);

    const blocked = await orchestrateVisualGeneration({
      payload: {
        kind: "svg",
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="40" clip-path="url(#missing_clip)"/></svg>`,
      },
      capabilities: caps,
      enforcePrivacy: async () => false,
      reviseWithModel: async () => ({ svg: `<svg/>` }),
    });
    expect(blocked.privacyBlocked).toBe(true);

    const exhausted = await orchestrateVisualGeneration({
      payload: {
        kind: "svg",
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="40" clip-path="url(#missing_clip)"/></svg>`,
      },
      capabilities: caps,
      budget: { maxRevisions: 1 },
      reviseWithModel: async () => ({
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="40" clip-path="url(#still_missing)"/></svg>`,
      }),
    });
    expect(exhausted.revisionsUsed).toBe(1);
    expect(exhausted.artifact.validation.status).not.toBe("valid");
  });

  it("persists artifacts offline, migrates legacy v1 LessonVisual, and resolves conversational follow-up edits", async () => {
    const v1 = upgradeLegacyLessonVisual(
      { kind: "incline", angle: 30, forces: "both", rise: "left" },
      { id: "vis_legacy_1", conversationId: "conv_offline" }
    );
    await saveVisualArtifact(v1);

    const loaded = await getVisualArtifact("vis_legacy_1");
    expect(loaded).not.toBeNull();
    expect(loaded?.sanitizedSvg).toContain("30");

    const target = await findReferencedArtifact("conv_offline", "Make the arrows red on this diagram");
    expect(target?.id).toBe("vis_legacy_1");

    const edited = await appendArtifactRevision(
      "vis_legacy_1",
      {
        kind: "svg",
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"><line x1="20" y1="60" x2="180" y2="60" stroke="#dc2626" stroke-width="3"/></svg>`,
      },
      "Made arrows red",
      "Make the arrows red"
    );
    expect(edited?.revisions).toHaveLength(2);
    expect(edited?.sanitizedSvg).toContain("#dc2626");
  });
});

it("orders overlapping edits and protects revisions from remounts", async () => {
  const { buildVisualArtifactFromPayload } = await import("../agent/orchestrator");
  const raw = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="40" cy="60" r="12" fill="red"/></svg>';
  const first = buildVisualArtifactFromPayload({ kind: "svg", svg: raw });
  await saveVisualArtifact(first);
  await Promise.all(
    ["blue", "green"].map((color) =>
      appendArtifactRevision(first.id, { kind: "svg", svg: raw.replace("red", color) }, color)
    )
  );
  await saveVisualArtifact(first);
  const final = await getVisualArtifact(first.id);
  expect(final?.revisions.slice(-2).map((r) => r.summary)).toEqual(["blue", "green"]);
  expect(final?.sanitizedSvg).toContain("green");
});
