// @vitest-environment jsdom
import { beforeEach as beforeProviderTest } from "vitest";
import { setCloudAiDisclosurePresenter } from "../../privacy/cloudAiDisclosure";

// Exercise the mocked provider after an explicit consent decision.
beforeProviderTest(() => setCloudAiDisclosurePresenter(async () => true));

import { describe, expect, it, vi } from "vitest";
import { antigravityError, drawWithAntigravity, listAntigravityDiagramModels, normalizeAntigravitySvg, readAntigravityDiagramModel, saveAntigravityDiagramModel } from "../antigravityDiagrams";
import { invokeCommand } from "../../tauri";

vi.mock("../../tauri", () => ({ invokeCommand: vi.fn(), isTauri: vi.fn(), isNativeMobile: vi.fn() }));

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 10 L50 80 L90 10 Z" fill="none" stroke="#000"/></svg>';

describe("Antigravity diagrams", () => {
  it("passes only the vetted diagram to the inline renderer", () => {
    const result = normalizeAntigravitySvg("intro\n```svg\n" + svg + "\n```\nuntrusted prose");
    expect(result).toContain("```plethora-svg");
    expect(result).toContain("<path");
    expect(result).not.toMatch(/intro|untrusted prose/);
  });

  it("rejects missing diagrams and strips or rejects active markup", () => {
    expect(() => normalizeAntigravitySvg("No diagram")).toThrow("empty");
    const malicious = svg.replace("</svg>", '<script>alert(1)</script><image href="https://example.com/external.png"/></svg>');
    try {
      const checked = normalizeAntigravitySvg(malicious);
      expect(checked).not.toMatch(/<script|external\.png/);
    } catch (e) {
      expect(e).toEqual(new Error("empty"));
    }
  });

  it("uses a read-only catalog call and forwards only the chosen device-local model", async () => {
    const invoke = vi.mocked(invokeCommand);
    const model = { id: "gemini-4-hydrogen-medium", label: "Gemini 4 Hydrogen (Medium)" };
    const catalog = { models: [model], defaultModel: model.id, weeklyRemaining: 42, shortWindowRemaining: 90 };
    invoke.mockReset().mockResolvedValueOnce(catalog).mockResolvedValueOnce(svg);
    expect(await listAntigravityDiagramModels()).toEqual(catalog);
    expect(invoke).toHaveBeenNthCalledWith(1, "antigravity_diagram_models");
    try {
      saveAntigravityDiagramModel(model.id);
      expect(readAntigravityDiagramModel()).toBe(model.id);
      await drawWithAntigravity("Show a triangle", "r2", new AbortController().signal);
      expect(invoke).toHaveBeenNthCalledWith(2, "antigravity_draw", {
        requestId: "r2", model: model.id, prompt: expect.stringContaining("Show a triangle"),
      });
    } finally {
      saveAntigravityDiagramModel("");
    }
    expect(readAntigravityDiagramModel()).toBe("");
  });

  it("calls only the official CLI command and does not fall back on a quota error", async () => {
    const invoke = vi.mocked(invokeCommand);
    invoke.mockReset().mockRejectedValueOnce("quota");
    await expect(drawWithAntigravity("Draw a triangle", "r1", new AbortController().signal)).rejects.toBe("quota");
    expect(invoke).toHaveBeenCalledOnce();
    expect(invoke).toHaveBeenCalledWith("antigravity_draw", { requestId: "r1", prompt: expect.stringContaining("Draw a triangle") });
    expect(antigravityError("quota")).toContain("No fallback");
  });
});
