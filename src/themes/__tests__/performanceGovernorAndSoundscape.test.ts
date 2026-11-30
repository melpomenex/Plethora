import { describe, expect, it } from "vitest";
import { resolveQuality, STATIC_TIER } from "../../components/common/ambient/renderer/qualityPolicy";
import { AmbientSoundscapeEngine } from "../soundscapes/soundscapeEngine";

const baseEnv = {
  mobile: false,
  onBattery: false,
  reducedMotion: false,
  animationsEnabled: true,
  visible: true,
};

describe("Performance Governor & Soundscape Engine", () => {
  it("enforces all 7 Performance Governor quality presets", () => {
    expect(resolveQuality({ ...baseEnv, qualityPreset: "off" }, "webgl2")).toEqual(STATIC_TIER);
    expect(resolveQuality({ ...baseEnv, qualityPreset: "battery-saver" }, "webgl2")).toEqual(STATIC_TIER);
    expect(resolveQuality({ ...baseEnv, qualityPreset: "low" }, "webgl2")).toMatchObject({
      fps: 15,
      renderScale: 0.5,
      densityScale: 0.4,
    });
    expect(resolveQuality({ ...baseEnv, qualityPreset: "balanced" }, "webgl2")).toMatchObject({
      fps: 30,
      renderScale: 0.75,
    });
    expect(resolveQuality({ ...baseEnv, qualityPreset: "high" }, "webgl2")).toMatchObject({
      fps: 60,
      renderScale: 1.0,
    });
    expect(resolveQuality({ ...baseEnv, qualityPreset: "ultra" }, "webgl2")).toMatchObject({
      fps: 60,
      densityScale: 1.25,
    });
    expect(resolveQuality({ ...baseEnv, qualityPreset: "high", maxFps: 24 }, "webgl2").fps).toBe(24);
  });

  it("ducks ambient soundscapes when TTS/media playback is active and stops cleanly", () => {
    const engine = new AmbientSoundscapeEngine();
    expect(engine.isPlaying).toBe(false);
    engine.setVolume(0.4);
    engine.setMediaOrTtsActive(true);
    expect(engine.isDucked).toBe(true);
    engine.setMediaOrTtsActive(false);
    expect(engine.isDucked).toBe(false);
    engine.dispose();
  });
});
