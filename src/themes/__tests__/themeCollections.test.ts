import { describe, expect, it } from "vitest";
import { builtInThemes } from "../builtin";
import { IMMERSIVE_THEMES } from "../collections/immersive";
import { PRODUCTIVITY_THEMES } from "../collections/productivity";
import { DYNAMIC_THEMES } from "../collections/dynamic";
import { verifyThemeContrast } from "../themeSchema";
import { findEffect } from "../../components/common/ambient/renderer/effects";

describe("Theme collections (29+ themes)", () => {
  it("has zero duplicate theme IDs across builtInThemes", () => {
    const ids = builtInThemes.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("registers all 12 immersive themes with valid effects and WCAG AA contrast", () => {
    expect(IMMERSIVE_THEMES.map((t) => t.id)).toEqual([
      "dark-academia",
      "neural-terminal",
      "liquid-glass",
      "zen-garden",
      "infinite-architecture",
      "event-horizon",
      "retro-futurism",
      "obsidian",
      "vaporwave",
      "abyss",
      "art-nouveau",
      "fractal-consciousness",
    ]);
    for (const theme of IMMERSIVE_THEMES) {
      const audit = verifyThemeContrast(theme);
      expect(audit.passesAA, `Contrast failed for ${theme.id}: ${JSON.stringify(audit.issues)}`).toBe(true);
      const anim = theme.effects?.backgroundAnimation;
      expect(anim, `Missing animation for ${theme.id}`).toBeTruthy();
      expect(findEffect(anim!), `Unregistered effect ${anim}`).not.toBeNull();
    }
  });

  it("registers all 7 productivity themes (+ variants) with static-first defaults and WCAG AA", () => {
    const ids = PRODUCTIVITY_THEMES.map((t) => t.id);
    for (const req of ["e-ink", "manuscript", "oled-midnight", "nordic", "blueprint", "rose-pine", "solarized-dark", "solarized-light"]) {
      expect(ids).toContain(req);
    }
    for (const theme of PRODUCTIVITY_THEMES) {
      expect(theme.effects?.backgroundAnimation).toBeUndefined();
      const audit = verifyThemeContrast(theme);
      expect(audit.passesAA, `Contrast failed for ${theme.id}: ${JSON.stringify(audit.issues)}`).toBe(true);
    }
    const oled = PRODUCTIVITY_THEMES.find((t) => t.id === "oled-midnight");
    expect(oled?.colors.background).toBe("#000000");
    const eink = PRODUCTIVITY_THEMES.find((t) => t.id === "e-ink");
    expect(eink?.accessibility?.monochromeCharts).toBe(true);
  });

  it("registers all 10 dynamic themes with WCAG AA contrast", () => {
    expect(DYNAMIC_THEMES.map((t) => t.id)).toEqual([
      "circadian",
      "seasons",
      "living-forest",
      "ambient-weather",
      "adaptive-reader",
      "adaptive-media",
      "knowledge-universe",
      "flow-state",
      "deep-focus",
      "ambient-audio",
    ]);
    for (const theme of DYNAMIC_THEMES) {
      const audit = verifyThemeContrast(theme);
      expect(audit.passesAA, `Contrast failed for ${theme.id}: ${JSON.stringify(audit.issues)}`).toBe(true);
    }
  });
});
