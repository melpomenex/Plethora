import { describe, expect, it } from "vitest";
import {
  applyDynamicModifier,
  resolveCircadianPhase,
  resolveSeason,
  resolveThemeWithPrecedence,
  type DynamicThemeContext,
} from "../dynamic/engine";
import { fetchAmbientWeather, mapWmoCodeToCondition } from "../dynamic/weatherClient";
import { circadianTheme, deepFocusTheme } from "../collections/dynamic";
import { oledMidnightTheme } from "../collections/productivity";
import { verifyThemeContrast } from "../themeSchema";

const baseCtx: DynamicThemeContext = {
  now: new Date(2026, 6, 15, 14, 0), // July midday
  systemVariant: "dark",
  hemisphere: "north",
};

describe("Dynamic Theme Engine", () => {
  it("resolves circadian phases across morning, midday, evening, and night", () => {
    expect(resolveCircadianPhase(new Date(2026, 0, 1, 7, 0))).toBe("morning");
    expect(resolveCircadianPhase(new Date(2026, 0, 1, 13, 0))).toBe("midday");
    expect(resolveCircadianPhase(new Date(2026, 0, 1, 18, 30))).toBe("evening");
    expect(resolveCircadianPhase(new Date(2026, 0, 1, 23, 0))).toBe("night");
    expect(resolveCircadianPhase(new Date(2026, 0, 1, 23, 0), { manualPhase: "morning" })).toBe("morning");
  });

  it("resolves seasons respecting hemisphere and manual overrides", () => {
    const july = new Date(2026, 6, 15);
    expect(resolveSeason(july, "north")).toBe("summer");
    expect(resolveSeason(july, "south")).toBe("winter");
    expect(resolveSeason(july, "south", "spring")).toBe("spring");
  });

  it("enforces deterministic precedence: manual > focus > context > schedule > base", () => {
    const all = [circadianTheme, deepFocusTheme, oledMidnightTheme];
    const manualRes = resolveThemeWithPrecedence(circadianTheme, all, {
      ...baseCtx,
      deepFocusActive: true,
      manualOverrideThemeId: "oled-midnight",
    });
    expect(manualRes.source).toBe("manual");
    expect(manualRes.theme.id).toBe("oled-midnight");

    const focusRes = resolveThemeWithPrecedence(circadianTheme, all, {
      ...baseCtx,
      deepFocusActive: true,
    });
    expect(focusRes.source).toBe("focus");
    expect(focusRes.theme.materials?.backdropBlur).toBe(0);

    const viewRes = resolveThemeWithPrecedence(circadianTheme, all, {
      ...baseCtx,
      activeView: "review",
      viewThemeOverrides: { review: "oled-midnight" },
    });
    expect(viewRes.source).toBe("context");
    expect(viewRes.theme.id).toBe("oled-midnight");
  });

  it("preserves WCAG AA contrast after adaptive-reader and circadian transforms", () => {
    const readerModified = applyDynamicModifier(circadianTheme, "adaptive-reader", {
      ...baseCtx,
      activeDocumentPalette: {
        sourceId: "doc-1",
        primary: "#F59E0B",
        secondary: "#10B981",
      },
    });
    expect(verifyThemeContrast(readerModified).passesAA).toBe(true);
    expect(readerModified.colors.primary).toBe("#F59E0B");
  });

  it("does not make network requests when Ambient Weather opt-in is disabled", async () => {
    let called = false;
    const res = await fetchAmbientWeather(
      { enabled: false, latitude: 37.77, longitude: -122.41, locationLabel: "SF" },
      async () => {
        called = true;
        throw new Error("should not fetch");
      }
    );
    expect(called).toBe(false);
    expect(res.condition).toBe("clear");
    expect(mapWmoCodeToCondition(63)).toBe("rain");
    expect(mapWmoCodeToCondition(73)).toBe("snow");
  });
});
