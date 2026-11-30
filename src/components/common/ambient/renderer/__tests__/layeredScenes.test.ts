import { describe, expect, it, vi } from "vitest";
import { EFFECT_REGISTRY, findEffect } from "../effects";
import { LAYERED_SCENES } from "../layered";
import { drawLayeredSceneFrame } from "../layered/layeredSceneTypes";
import { createBackdropRenderer, resetWebGL2ProbeForTests } from "../createThemeRenderer";

function createSpyCtx() {
  const calls: string[] = [];
  const grad = { addColorStop: vi.fn() };
  const ctx = new Proxy(
    {
      save: vi.fn(() => calls.push("save")),
      restore: vi.fn(() => calls.push("restore")),
      clearRect: vi.fn(),
      fillRect: vi.fn((...args: unknown[]) => calls.push(`fillRect:${args.join(",")}`)),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn((x: number, y: number) => calls.push(`moveTo:${x.toFixed(1)},${y.toFixed(1)}`)),
      lineTo: vi.fn((x: number, y: number) => calls.push(`lineTo:${x.toFixed(1)},${y.toFixed(1)}`)),
      arc: vi.fn((x: number, y: number) => calls.push(`arc:${x.toFixed(1)},${y.toFixed(1)}`)),
      ellipse: vi.fn(),
      quadraticCurveTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      roundRect: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      transform: vi.fn(),
      fillText: vi.fn((txt: string) => calls.push(`text:${txt}`)),
      createLinearGradient: vi.fn(() => grad),
      createRadialGradient: vi.fn(() => grad),
      fillStyle: "#000",
      strokeStyle: "#000",
      lineWidth: 1,
      globalAlpha: 1,
      font: "12px monospace",
    },
    {}
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

describe("LayeredSceneRenderer & scenes", () => {
  it("registers all 13 layered scenes in EFFECT_REGISTRY with supportsStatic", () => {
    const ids = [
      "dark-academia-study",
      "neural-terminal-net",
      "liquid-glass-refraction",
      "zen-garden-mist",
      "infinite-architecture-escher",
      "event-horizon-cosmos",
      "retro-futurism-crt",
      "obsidian-marble",
      "vaporwave-horizon",
      "abyss-ocean",
      "art-nouveau-botanical",
      "fractal-consciousness",
      "living-forest-scene",
    ];
    for (const id of ids) {
      const def = findEffect(id);
      expect(def, `Missing effect ${id}`).not.toBeNull();
      expect(def?.supportsStatic).toBe(true);
      expect(EFFECT_REGISTRY[id].layered).toBeDefined();
    }
  });

  it("advances Retro Futurism CRT screens and Abyss jellyfish across time", () => {
    for (const id of ["retro-futurism-crt", "abyss-ocean", "neural-terminal-net"]) {
      const scene = LAYERED_SCENES[id];
      const s0 = createSpyCtx();
      const s1 = createSpyCtx();
      drawLayeredSceneFrame(scene, s0.ctx, 1280, 720, 0.0, 1, false);
      drawLayeredSceneFrame(scene, s1.ctx, 1280, 720, 2.5, 1, false);
      expect(s0.calls).not.toEqual(s1.calls);
    }
  });

  it("draws deterministically in staticOnly mode regardless of timeSec", () => {
    const scene = LAYERED_SCENES["retro-futurism-crt"];
    const s0 = createSpyCtx();
    const s1 = createSpyCtx();
    drawLayeredSceneFrame(scene, s0.ctx, 1280, 720, 0.0, 1, true);
    drawLayeredSceneFrame(scene, s1.ctx, 1280, 720, 19.7, 1, true);
    expect(s0.calls).toEqual(s1.calls);
  });

  it("mounts via createBackdropRenderer and disposes without leaking canvas", () => {
    resetWebGL2ProbeForTests();
    const host = document.createElement("div");
    const controller = createBackdropRenderer({
      host,
      inputs: {
        effectId: "retro-futurism-crt",
        density: 1,
        brightness: 1,
        environment: {
          mobile: false,
          onBattery: false,
          reducedMotion: true,
          animationsEnabled: true,
          visible: true,
        },
      },
    });
    controller.start();
    expect(controller.backend).toBe("canvas2d");
    expect(host.querySelectorAll("canvas").length).toBe(1);
    controller.dispose();
    expect(host.querySelectorAll("canvas").length).toBe(0);
  });
});
