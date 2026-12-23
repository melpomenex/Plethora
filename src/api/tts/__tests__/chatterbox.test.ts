import { describe, expect, it, vi, beforeEach } from "vitest";
import { chatterboxAdapter } from "../providers/chatterbox";
import { getAdapter, listAdapters } from "../registry";
import {
  createDefaultTTSSettings,
  defaultVoiceIdForProvider,
  validateTTSConfiguration,
} from "../../../utils/ttsSettings";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

vi.mock("../../../lib/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/tauri")>();
  return { ...actual, isTauri: () => true };
});

describe("chatterbox local provider adapter", () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("is registered as a local no-auth provider supporting Nano and Turbo", async () => {
    expect(getAdapter("chatterbox").id).toBe("chatterbox");
    expect(listAdapters().some((a) => a.id === "chatterbox")).toBe(true);
    expect(chatterboxAdapter.kind).toBe("local");
    expect(chatterboxAdapter.auth.mode).toBe("none");
    expect(chatterboxAdapter.capabilities.supportsCloning).toBe(true);

    const models = await chatterboxAdapter.listModels({} as never);
    expect(models.map((m) => m.id)).toEqual(["chatterbox-nano", "chatterbox-turbo"]);
  });

  it("defaults to chatterbox-nano with autoStart enabled and passes validation without API keys", () => {
    const settings = createDefaultTTSSettings();
    expect(settings.providers.chatterbox.modelId).toBe("chatterbox-nano");
    expect(settings.providers.chatterbox.autoStart).toBe(true);
    expect(defaultVoiceIdForProvider("chatterbox")).toBe("chatterbox-default");
    expect(validateTTSConfiguration({ ...settings, enabled: true, provider: "chatterbox" })).toEqual({
      valid: true,
    });
  });

  it("auto-starts daemon when installed and stopped during synthesize", async () => {
    invokeMock
      .mockResolvedValueOnce({
        state: "ready",
        running: false,
        port: null,
        baseUrl: null,
        backend: "cpu",
        selectedVariant: "chatterbox-nano",
        recommendedVariant: "chatterbox-nano",
        installedVariants: [],
        runtimeReady: true,
        modelsReady: true,
        modelLoaded: false,
        downloadInProgress: false,
        diskUsageBytes: 1024,
        lowMemoryAdvisory: null,
        error: null,
      })
      .mockResolvedValueOnce({
        state: "running",
        running: true,
        port: 43210,
        baseUrl: "http://127.0.0.1:43210",
        backend: "cpu",
        selectedVariant: "chatterbox-nano",
        recommendedVariant: "chatterbox-nano",
        installedVariants: [],
        runtimeReady: true,
        modelsReady: true,
        modelLoaded: true,
        downloadInProgress: false,
        diskUsageBytes: 1024,
        lowMemoryAdvisory: null,
        error: null,
      });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ model_loaded: true, loading: false, load_error: null }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([82, 73, 70, 70]), {
          status: 200,
          headers: { "Content-Type": "audio/wav" },
        }),
      );

    const tts = createDefaultTTSSettings();
    tts.provider = "chatterbox";
    const result = await chatterboxAdapter.synthesize(
      { settings: {} as never, tts, config: tts.providers.chatterbox },
      { text: "Hello Nano", model: "chatterbox-nano", responseFormat: "wav" },
    );

    expect(invokeMock).toHaveBeenCalledWith("chatterbox_status");
    expect(invokeMock).toHaveBeenCalledWith("chatterbox_start");
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://127.0.0.1:43210/v1/audio/speech",
      expect.objectContaining({ method: "POST" }),
    );
    expect(result.mimeType).toBe("audio/wav");
    fetchSpy.mockRestore();
  });

  it("throws actionable error when not yet installed", async () => {
    invokeMock.mockResolvedValueOnce({
      state: "notInstalled",
      running: false,
      port: null,
      baseUrl: null,
      backend: "cpu",
      selectedVariant: "chatterbox-nano",
      recommendedVariant: "chatterbox-nano",
      installedVariants: [],
      runtimeReady: false,
      modelsReady: false,
      modelLoaded: false,
      downloadInProgress: false,
      diskUsageBytes: 0,
      lowMemoryAdvisory: null,
      error: null,
    });

    const tts = createDefaultTTSSettings();
    tts.provider = "chatterbox";
    await expect(
      chatterboxAdapter.synthesize(
        { settings: {} as never, tts, config: tts.providers.chatterbox },
        { text: "Hello", model: "chatterbox-nano", responseFormat: "wav" },
      ),
    ).rejects.toThrow(/Install & Enable/i);
  });
});
