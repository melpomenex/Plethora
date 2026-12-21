import { beforeEach, describe, expect, it, vi } from "vitest";
import { completeChatGptPlan } from "../../ai/chatgptPlan";
import { isCloudAiDisclosed } from "../../privacy/cloudAiDisclosure";
import { isNativeMobile, isTauri } from "../../tauri";
import type { LLMProviderConfig } from "../../../stores/llmProvidersStore";
import {
  clampFigureCrop, explainPdfFigure, figureChatGptDisclosure, figureDestination, figureModelBlock,
  isFigurePlanLimit, parseFigureExplanation,
} from "../figureTutoring";

const config: LLMProviderConfig = {
  id: "test", name: "Vision", provider: "openrouter", model: "openai/gpt-4o",
  apiKey: "test", enabled: true, temperature: 0.3, maxTokens: 7000,
};
const crop = { imageUrl: "data:image/png;base64,YQ==", width: 40, height: 25 };
const mark = { x: 0.23, y: 0.48, label: "Vertical axis", evidence: "Axis title", explanation: "Measures temperature." };
const valid = { summary: "The chart plots temperature.", callouts: [mark] };

describe("original PDF figure tutoring", () => {
  it("intersects the selection with source dimensions and rounds inside the selection", () => {
    expect(clampFigureCrop(100, 60, { x: -5, y: 2.2, width: 201, height: 80 })).toEqual({ x: 0, y: 3, width: 100, height: 57 });
    expect(clampFigureCrop(100, 60, { x: 92.5, y: 0, width: 16, height: 25 })).toBeNull();
    expect(clampFigureCrop(100, 60, { x: Number.NaN, y: 0, width: 20, height: 20 })).toBeNull();
  });

  it("validates points, grounded cue text, and content bounds; never treats text as markup", () => {
    expect(parseFigureExplanation(JSON.stringify(valid))).toEqual(valid);
    expect(parseFigureExplanation(JSON.stringify({ ...valid, callouts: [] }))).toEqual({ ...valid, callouts: [] });
    for (const callouts of [
      [{ ...mark, x: 1.1 }],
      [{ ...mark, y: "0.5" }],
      [{ ...mark, evidence: "" }],
      [{ ...mark, explanation: "x".repeat(301) }],
      Array.from({ length: 7 }, () => mark),
    ]) {
      const result = parseFigureExplanation(JSON.stringify({ ...valid, callouts }));
      expect(result?.summary).toBe(valid.summary);
      expect(result?.callouts).toEqual(callouts.length === 7 ? [mark] : []);
    }
    const json = JSON.stringify({ ...valid, callouts: [{ ...mark, x: 2 }, mark] });
    expect(parseFigureExplanation("Here is the explanation:\n```json\n" + json + "\n```\n")).toEqual(valid);
    expect(parseFigureExplanation(JSON.stringify({ summary: valid.summary }))).toEqual({ ...valid, callouts: [] });
    expect(parseFigureExplanation(JSON.stringify({ ...valid, summary: "a".repeat(801) }))).toBeNull();
    expect(parseFigureExplanation("<svg onload=x />")).toBeNull();
  });

  it("recognizes on-device endpoints without trusting a remote Ollama hostname or insecure scheme", () => {
    const local = { ...config, provider: "ollama" as const, model: "llava", apiKey: "" };
    expect(figureDestination(local)).toMatchObject({ local: true });
    expect(figureModelBlock({ isLocalOnly: true }, false, local)).toBeNull();
    expect(figureModelBlock({}, true, { ...local, baseUrl: "https://ollama.net" })).toMatch(/Local-Only/);
    expect(figureDestination({ ...local, baseUrl: "https://host.docker.internal" })).toMatchObject({ local: false });
    expect(figureDestination({ ...local, baseUrl: "http://192.168.1.100:11434" })).toBeNull();
    expect(figureDestination({ ...local, baseUrl: "https://localhost.evil.test" })).toMatchObject({ local: false });
  });

  it.each([
    "qwen/qwen3.8-flash",
    "meta/muse-ember-1.1:free",
    "nvidia/nemotron-3.5-super-vl:free",
  ])("recognizes the verified OpenRouter image model %s without relaxing policy", (model) => {
    const vision = { ...config, model };
    expect(figureModelBlock({}, false, vision)).toBeNull();
    expect(figureModelBlock({}, false, { ...vision, enabled: false })).toMatch(/enable/i);
    expect(figureModelBlock({}, false, { ...vision, apiKey: "" })).toMatch(/enable/i);
    expect(figureModelBlock({}, true, vision)).toMatch(/Local-Only/);
    expect(figureModelBlock({ isAiExcluded: true }, false, vision)).toMatch(/excluded/);
  });

  it.each(["meta/muse-text-model", "qwen/qwen3-coder", "qwen/qwen3.8-flash-unknown"])(
    "does not classify %s as image-capable based on neighboring slugs", (model) => {
      expect(figureModelBlock({}, false, { ...config, model })).toMatch(/image-capable/);
    },
  );

  it.each([
    [{ content: "{", finishReason: "length" }, /output limit/],
    [{ content: "", responseKind: "reasoning-only" as const }, /without a final explanation/],
    [{ content: JSON.stringify(valid), responseKind: "refusal" as const }, /declined/],
  ] as const)("reports the provider outcome without resending the crop", async (reply, message) => {
    const send = vi.fn(async () => reply);
    await expect(explainPdfFigure({ config, crop, document: {}, strictLocalOnly: false, remoteTransferApproved: true }, send)).rejects.toThrow(message);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("never sends without explicit cloud approval or when blocked, and sends one pinned crop when permitted", async () => {
    const send = vi.fn(async () => ({ content: JSON.stringify(valid) }));
    const request = { config, crop, document: {}, strictLocalOnly: false, remoteTransferApproved: true };
    await expect(explainPdfFigure({ ...request, remoteTransferApproved: false }, send)).rejects.toThrow(/approve/i);
    await expect(explainPdfFigure({ ...request, strictLocalOnly: true }, send)).rejects.toThrow(/Local-Only/);
    await expect(explainPdfFigure({ ...request, document: { isAiExcluded: true } }, send)).rejects.toThrow(/excluded/);
    await expect(explainPdfFigure({ ...request, document: { isLocalOnly: true } }, send)).rejects.toThrow(/Local-Only/);
    await expect(explainPdfFigure({ ...request, config: { ...config, model: "deepseek/deepseek-r1" } }, send)).rejects.toThrow(/image-capable/);
    await expect(explainPdfFigure({ ...request, crop: { ...crop, imageUrl: "https://example.test/file.png" } }, send)).rejects.toThrow(/could not be read/);
    expect(send).not.toHaveBeenCalled();
    await expect(explainPdfFigure(request, send)).resolves.toEqual(valid);
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      maxTokens: 3000, pinEndpoint: true, taskManagedRecovery: true,
      messages: [
        { role: "system", content: expect.stringContaining("Omit uncertain targets") },
        { role: "user", content: [{ type: "text", text: "Explain the visible figure." }, { type: "image_url", imageUrl: crop.imageUrl }] },
      ],
    }));
  });
});


vi.mock("../../ai/chatgptPlan", () => ({ completeChatGptPlan: vi.fn() }));
vi.mock("../../privacy/cloudAiDisclosure", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../privacy/cloudAiDisclosure")>(),
  isCloudAiDisclosed: vi.fn(),
}));
vi.mock("../../tauri", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../tauri")>(),
  isTauri: vi.fn(),
  isNativeMobile: vi.fn(),
}));

describe("ChatGPT plan PDF vision", () => {
  const planConfig: LLMProviderConfig = {
    ...config,
    provider: "chatgpt-plan",
    model: "gpt-test-vision",
    apiKey: "",
  };
  const request = {
    config: planConfig, crop, document: {}, strictLocalOnly: false, remoteTransferApproved: true,
  };
  const plan = vi.mocked(completeChatGptPlan);
  const consent = vi.mocked(isCloudAiDisclosed);

  beforeEach(() => {
    plan.mockReset();
    consent.mockReset().mockReturnValue(true);
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(isNativeMobile).mockReturnValue(false);
  });

  it("sends only the synthetic crop through the selected plan after checking cloud consent", async () => {
    const send = vi.fn();
    const stream = vi.fn();
    const signal = new AbortController().signal;
    plan.mockResolvedValue({ text: JSON.stringify(valid) });
    expect(figureDestination(planConfig)).toEqual({ label: "your ChatGPT plan", local: false });
    await expect(explainPdfFigure({ ...request, signal }, send, stream)).resolves.toEqual(valid);
    expect(consent).toHaveBeenCalledWith(expect.objectContaining(figureChatGptDisclosure));
    expect(plan).toHaveBeenCalledExactlyOnceWith(
      planConfig.model,
      [
        { role: "system", content: expect.stringContaining("Use the crop as visual evidence") },
        { role: "user", content: "Explain the visible figure." },
      ],
      { figureImage: crop.imageUrl, signal },
    );
    expect(send).not.toHaveBeenCalled();
    expect(stream).not.toHaveBeenCalled();
  });

  it("does not send to any model if source privacy or transfer permission blocks the plan", async () => {
    const send = vi.fn();
    const stream = vi.fn();
    await expect(explainPdfFigure({ ...request, remoteTransferApproved: false }, send, stream)).rejects.toThrow(/approve/i);
    await expect(explainPdfFigure({ ...request, strictLocalOnly: true }, send, stream)).rejects.toThrow(/Local-Only/);
    await expect(explainPdfFigure({ ...request, document: { isLocalOnly: true } }, send, stream)).rejects.toThrow(/Local-Only/);
    await expect(explainPdfFigure({ ...request, document: { isAiExcluded: true } }, send, stream)).rejects.toThrow(/excluded/);
    consent.mockReturnValue(false);
    await expect(explainPdfFigure(request, send, stream)).rejects.toThrow(/Allow ChatGPT/i);
    expect(plan).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(stream).not.toHaveBeenCalled();
  });

  it("keeps the typed plan limit intact without retrying or switching providers", async () => {
    const limit = Object.assign(new Error("Plan limit"), { code: "plan_limit", status: 402 });
    const send = vi.fn();
    const stream = vi.fn();
    plan.mockRejectedValue(limit);
    await expect(explainPdfFigure(request, send, stream)).rejects.toBe(limit);
    expect(plan).toHaveBeenCalledTimes(1);
    expect(isFigurePlanLimit(limit)).toBe(true);
    expect(isFigurePlanLimit({ status: 429 })).toBe(true);
    expect(isFigurePlanLimit({ code: "provider_failure", status: 503 })).toBe(false);
    expect(isFigurePlanLimit({ status: 402 })).toBe(false);
    expect(isFigurePlanLimit(new Error("429 plan_limit"))).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(stream).not.toHaveBeenCalled();
  });
});
