import { describe, expect, it } from "vitest";
import { kokoroAdapter } from "../providers/kokoro";
import { getAdapter, listAdapters } from "../registry";
import {
  createDefaultTTSSettings,
  defaultVoiceIdForProvider,
  getVoicesForProvider,
  validateTTSConfiguration,
  sanitizeTTSSettings,
} from "../../../utils/ttsSettings";

describe("kokoro provider adapter and settings", () => {
  it("is registered as a local offline provider with no auth required", () => {
    expect(getAdapter("kokoro").id).toBe("kokoro");
    expect(listAdapters().some((a) => a.id === "kokoro")).toBe(true);
    expect(kokoroAdapter.kind).toBe("local");
    expect(kokoroAdapter.auth.mode).toBe("none");
    expect(kokoroAdapter.capabilities.supportsSpeed).toBe(true);
  });

  it("exposes all 54 verified voices in listVoices and default settings", async () => {
    const settings = createDefaultTTSSettings();
    const models = await kokoroAdapter.listModels({} as never);
    expect(models).toHaveLength(1);
    expect(models[0].id).toBe("kokoro-int8-multi-lang-v1_0");
    expect(models[0].supportedVoices).toHaveLength(54);

    const voices = await kokoroAdapter.listVoices({} as never, models[0].id);
    expect(voices).toHaveLength(54);
    expect(voices.some((v) => v.id === "af_heart")).toBe(true);
    expect(voices.some((v) => v.id === "af_bella")).toBe(true);
    expect(voices.some((v) => v.id === "am_michael")).toBe(true);
    expect(voices.some((v) => v.id === "em_santa")).toBe(true);

    const settingProfiles = getVoicesForProvider(settings, "kokoro");
    expect(settingProfiles).toHaveLength(54);
    expect(defaultVoiceIdForProvider("kokoro")).toBe("kokoro-builtin-af_heart");
  });

  it.each(["kokoro-builtin-am_michael", "am_michael"])("repairs a saved Michael selection (%s) over stale Heart", (defaultVoiceId) => {
    const saved = sanitizeTTSSettings({ ...createDefaultTTSSettings(), provider: "kokoro", defaultVoiceId });
    expect(saved.defaultVoiceId).toBe("kokoro-builtin-am_michael");
    expect(saved.providers.kokoro.voiceId).toBe("am_michael");
  });

  it("validates cleanly offline without any API key", () => {
    const settings = createDefaultTTSSettings();
    settings.enabled = true;
    settings.provider = "kokoro";
    expect(validateTTSConfiguration(settings)).toEqual({ valid: true });
  });
});
