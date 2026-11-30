import type {
  DynamicModifierKind,
  Theme,
  ThemeDynamicModifierConfig,
  ThemeVariant,
} from "../../types/theme";
import { correctThemeContrast } from "../themeSchema";

export type CircadianPhase = "morning" | "midday" | "evening" | "night";
export type SeasonKind = "spring" | "summer" | "autumn" | "winter";
export type WeatherCondition = "clear" | "cloudy" | "rain" | "snow" | "fog" | "storm";

export interface CircadianScheduleConfig {
  morningHour?: number;
  middayHour?: number;
  eveningHour?: number;
  nightHour?: number;
  manualPhase?: CircadianPhase | "auto";
}

export interface AdaptivePaletteSnapshot {
  sourceId: string;
  primary: string;
  secondary: string;
  background?: string;
  surface?: string;
  locked?: boolean;
}

export interface DynamicThemeContext {
  now: Date;
  systemVariant: ThemeVariant;
  hemisphere: "north" | "south";
  manualSeason?: SeasonKind | "auto";
  circadian?: CircadianScheduleConfig;
  weatherCondition?: WeatherCondition;
  activeDocumentPalette?: AdaptivePaletteSnapshot | null;
  activeMediaPalette?: AdaptivePaletteSnapshot | null;
  focusSessionActive?: boolean;
  deepFocusActive?: boolean;
  audioEnergy?: number;
  activeView?: string;
  viewThemeOverrides?: Record<string, string>;
  manualOverrideThemeId?: string | null;
  autoSwitchingEnabled?: boolean;
}

export function resolveCircadianPhase(
  now: Date,
  config?: CircadianScheduleConfig
): CircadianPhase {
  if (config?.manualPhase && config.manualPhase !== "auto") {
    return config.manualPhase;
  }
  const h = now.getHours();
  const morning = config?.morningHour ?? 6;
  const midday = config?.middayHour ?? 11;
  const evening = config?.eveningHour ?? 17;
  const night = config?.nightHour ?? 21;
  if (h >= morning && h < midday) return "morning";
  if (h >= midday && h < evening) return "midday";
  if (h >= evening && h < night) return "evening";
  return "night";
}

export function resolveSeason(
  now: Date,
  hemisphere: "north" | "south",
  manual?: SeasonKind | "auto"
): SeasonKind {
  if (manual && manual !== "auto") return manual;
  const m = now.getMonth(); // 0..11
  let north: SeasonKind;
  if (m >= 2 && m <= 4) north = "spring";
  else if (m >= 5 && m <= 7) north = "summer";
  else if (m >= 8 && m <= 10) north = "autumn";
  else north = "winter";

  if (hemisphere === "north") return north;
  const flip: Record<SeasonKind, SeasonKind> = {
    spring: "autumn",
    summer: "winter",
    autumn: "spring",
    winter: "summer",
  };
  return flip[north];
}

const CIRCADIAN_PALETTES: Record<
  CircadianPhase,
  { variant: ThemeVariant; background: string; surface: string; primary: string; text: string }
> = {
  morning: {
    variant: "light",
    background: "#FBF8F1",
    surface: "#FFFFFF",
    primary: "#D97736",
    text: "#24201A",
  },
  midday: {
    variant: "light",
    background: "#F7F9FC",
    surface: "#FFFFFF",
    primary: "#2563EB",
    text: "#0F172A",
  },
  evening: {
    variant: "dark",
    background: "#1E1916",
    surface: "#29221D",
    primary: "#E09F5A",
    text: "#F3E8D8",
  },
  night: {
    variant: "dark",
    background: "#0B0E14",
    surface: "#121722",
    primary: "#7AA2F7",
    text: "#E2E8F0",
  },
};

const SEASON_ACCENTS: Record<SeasonKind, { primary: string; secondary: string; bgDark: string }> = {
  spring: { primary: "#6EC49B", secondary: "#F2A7C3", bgDark: "#13221C" },
  summer: { primary: "#F5B841", secondary: "#38BDF8", bgDark: "#171C24" },
  autumn: { primary: "#D97736", secondary: "#B85D3B", bgDark: "#211612" },
  winter: { primary: "#88C0D0", secondary: "#B4C6E7", bgDark: "#131B26" },
};

const WEATHER_EFFECTS: Record<WeatherCondition, { animation?: string; primary: string }> = {
  clear: { animation: "sunbeams", primary: "#F5B841" },
  cloudy: { animation: undefined, primary: "#94A3B8" },
  rain: { animation: "rain", primary: "#60A5FA" },
  snow: { animation: "snowfall", primary: "#BAE6FD" },
  fog: { animation: "zen-garden-mist", primary: "#CBD5E1" },
  storm: { animation: "rain", primary: "#818CF8" },
};

/**
 * Pure modifier application: transforms a base theme according to a dynamic
 * modifier kind and context, guaranteeing WCAG AA contrast on the result.
 */
export function applyDynamicModifier(
  baseTheme: Theme,
  kind: DynamicModifierKind,
  ctx: DynamicThemeContext
): Theme {
  if (kind === "circadian") {
    const phase = resolveCircadianPhase(ctx.now, ctx.circadian);
    const p = CIRCADIAN_PALETTES[phase];
    return correctThemeContrast({
      ...baseTheme,
      variant: p.variant,
      colors: {
        ...baseTheme.colors,
        background: p.background,
        surface: p.surface,
        card: p.surface,
        onBackground: p.text,
        onSurface: p.text,
        text: p.text,
        primary: p.primary,
      },
    });
  }

  if (kind === "seasons") {
    const season = resolveSeason(ctx.now, ctx.hemisphere, ctx.manualSeason);
    const s = SEASON_ACCENTS[season];
    return correctThemeContrast({
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: s.primary,
        secondary: s.secondary,
        background: baseTheme.variant === "dark" ? s.bgDark : baseTheme.colors.background,
      },
    });
  }

  if (kind === "ambient-weather") {
    const cond = ctx.weatherCondition ?? "clear";
    const w = WEATHER_EFFECTS[cond];
    return correctThemeContrast({
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: w.primary,
      },
      effects: {
        ...baseTheme.effects,
        backgroundAnimation: w.animation,
      },
    });
  }

  if (kind === "adaptive-reader" && ctx.activeDocumentPalette) {
    const pal = ctx.activeDocumentPalette;
    return correctThemeContrast({
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: pal.primary,
        secondary: pal.secondary,
        modeAccent: pal.primary,
      },
    });
  }

  if (kind === "adaptive-media" && ctx.activeMediaPalette) {
    const pal = ctx.activeMediaPalette;
    return correctThemeContrast({
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: pal.primary,
        secondary: pal.secondary,
        modeAccent: pal.secondary,
      },
    });
  }

  if (kind === "flow-state" || kind === "deep-focus") {
    const isDeep = kind === "deep-focus" || ctx.deepFocusActive;
    return correctThemeContrast({
      ...baseTheme,
      effects: {
        ...baseTheme.effects,
        backgroundAnimation: undefined,
      },
      materials: {
        ...baseTheme.materials,
        panelOpacity: 1,
        backdropBlur: 0,
        accentGlow: "none",
      },
      colors: isDeep
        ? {
            ...baseTheme.colors,
            secondary: baseTheme.colors.textSecondary,
          }
        : baseTheme.colors,
    });
  }

  if (kind === "ambient-audio") {
    const energy = Math.max(0, Math.min(1, ctx.audioEnergy ?? 0));
    const glowPx = Math.round(6 + energy * 14);
    return {
      ...baseTheme,
      materials: {
        ...baseTheme.materials,
        accentGlow: `0 0 ${glowPx}px rgba(96, 165, 250, ${(0.12 + energy * 0.22).toFixed(2)})`,
      },
    };
  }

  return baseTheme;
}

export interface ThemeResolutionResult {
  theme: Theme;
  source: "manual" | "focus" | "context" | "schedule" | "base";
  reason: string;
}

/**
 * Resolve the effective theme using deterministic precedence:
 * 1. Explicit manual override
 * 2. Active Deep Focus / Flow State session
 * 3. Contextual view / reader / media override
 * 4. Theme's built-in dynamicModifiers (Circadian, Seasons, Weather, Audio)
 * 5. Base theme
 */
export function resolveThemeWithPrecedence(
  baseTheme: Theme,
  allThemes: Theme[],
  ctx: DynamicThemeContext
): ThemeResolutionResult {
  if (ctx.manualOverrideThemeId) {
    const found = allThemes.find((t) => t.id === ctx.manualOverrideThemeId);
    if (found) {
      return { theme: found, source: "manual", reason: `Manual override (${found.name})` };
    }
  }

  if (ctx.deepFocusActive) {
    return {
      theme: applyDynamicModifier(baseTheme, "deep-focus", ctx),
      source: "focus",
      reason: "Deep Focus active",
    };
  }

  if (ctx.focusSessionActive) {
    return {
      theme: applyDynamicModifier(baseTheme, "flow-state", ctx),
      source: "focus",
      reason: "Focus session active",
    };
  }

  if (ctx.autoSwitchingEnabled !== false && ctx.activeView && ctx.viewThemeOverrides?.[ctx.activeView]) {
    const viewThemeId = ctx.viewThemeOverrides[ctx.activeView];
    const found = allThemes.find((t) => t.id === viewThemeId);
    if (found) {
      return { theme: found, source: "context", reason: `View rule (${ctx.activeView})` };
    }
  }

  let current = baseTheme;
  let appliedSchedule = false;
  const modifiers: ThemeDynamicModifierConfig[] = baseTheme.dynamicModifiers ?? [];
  for (const mod of modifiers) {
    if (!mod.enabled) continue;
    current = applyDynamicModifier(current, mod.kind, ctx);
    appliedSchedule = true;
  }

  if (appliedSchedule) {
    return {
      theme: current,
      source: "schedule",
      reason: `Dynamic modifier (${modifiers.filter((m) => m.enabled).map((m) => m.kind).join(", ")})`,
    };
  }

  return { theme: current, source: "base", reason: "Active theme" };
}
