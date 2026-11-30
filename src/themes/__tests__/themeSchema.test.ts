import { describe, expect, it } from "vitest";
import {
  correctThemeContrast,
  normalizeThemeSchema,
  verifyThemeContrast,
} from "../themeSchema";
import { modernDarkTheme } from "../builtin";
import type { Theme } from "../../types/theme";

describe("themeSchema", () => {
  it("normalizes a legacy v1 theme without dropping custom properties", () => {
    const legacy: Theme = {
      ...modernDarkTheme,
      id: "legacy-custom",
      name: "Legacy Custom",
      customCSS: ".app-shell { opacity: 0.95; }",
    };
    const normalized = normalizeThemeSchema(legacy);
    expect(normalized.schemaVersion).toBe(2);
    expect(normalized.id).toBe("legacy-custom");
    expect(normalized.customCSS).toBe(".app-shell { opacity: 0.95; }");
    expect(normalized.typography.fontSize.md).toBe("1rem");
  });

  it("clamps material panelOpacity and backdropBlur bounds", () => {
    const clamped = normalizeThemeSchema({
      ...modernDarkTheme,
      materials: {
        texture: "glass",
        panelOpacity: 0.1,
        backdropBlur: 99,
      },
    });
    expect(clamped.materials?.panelOpacity).toBe(0.35);
    expect(clamped.materials?.backdropBlur).toBe(32);
  });

  it("detects and corrects low-contrast foreground/background pairs to WCAG AA", () => {
    const broken: Theme = {
      ...modernDarkTheme,
      colors: {
        ...modernDarkTheme.colors,
        background: "#191612",
        onBackground: "#2a231c",
        surface: "#32271F",
        onSurface: "#423328",
        text: "#423328",
      },
    };
    const before = verifyThemeContrast(broken);
    expect(before.passesAA).toBe(false);
    expect(before.issues.length).toBeGreaterThanOrEqual(3);

    const fixed = correctThemeContrast(broken);
    const after = verifyThemeContrast(fixed);
    expect(after.passesAA).toBe(true);
  });
});
