import {
  contrastRatio,
  ensureOklchContrast,
  flattenOverBase,
  parseColor,
  rgbToHex,
  rgbToOklch,
  type Rgb,
} from "./color";
import type { Theme, ThemeColors } from "../types/theme";

export interface ContrastCheckIssue {
  pair: string;
  foregroundKey: keyof ThemeColors;
  backgroundKey: keyof ThemeColors;
  ratio: number;
  required: number;
}

export interface ContrastAuditResult {
  passesAA: boolean;
  issues: ContrastCheckIssue[];
}

const DEFAULT_FONT_SIZE = {
  xs: "0.75rem",
  sm: "0.875rem",
  md: "1rem",
  lg: "1.125rem",
  xl: "1.25rem",
  "2xl": "1.5rem",
  "3xl": "1.875rem",
};

const DEFAULT_FONT_WEIGHT = {
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
};

const DEFAULT_LINE_HEIGHT = {
  tight: 1.25,
  normal: 1.5,
  relaxed: 1.75,
};

const DEFAULT_SPACING = {
  xs: "0.25rem",
  sm: "0.5rem",
  md: "1rem",
  lg: "1.5rem",
  xl: "2rem",
  "2xl": "3rem",
  "3xl": "4rem",
};

const DEFAULT_RADIUS = {
  none: "0",
  sm: "0.125rem",
  md: "0.375rem",
  lg: "0.5rem",
  xl: "0.75rem",
  "2xl": "1rem",
  full: "9999px",
};

const DEFAULT_SHADOWS = {
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
  md: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
  lg: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
  xl: "0 20px 25px -5px rgb(0 0 0 / 0.1)",
};

/**
 * Normalize a legacy v1 or partial theme object into a valid Theme v2 shape
 * without mutating or dropping user-authored custom properties.
 */
export function normalizeThemeSchema(theme: Theme): Theme {
  const variant = theme.variant === "light" ? "light" : "dark";
  const typography = theme.typography ?? {
    fontFamily: "system-ui",
    fontSize: DEFAULT_FONT_SIZE,
    fontWeight: DEFAULT_FONT_WEIGHT,
    lineHeight: DEFAULT_LINE_HEIGHT,
  };
  return {
    ...theme,
    schemaVersion: theme.schemaVersion ?? 2,
    variant,
    typography: {
      ...typography,
      fontFamily: typography.fontFamily || "system-ui",
      fontSize: { ...DEFAULT_FONT_SIZE, ...(typography.fontSize ?? {}) },
      fontWeight: { ...DEFAULT_FONT_WEIGHT, ...(typography.fontWeight ?? {}) },
      lineHeight: { ...DEFAULT_LINE_HEIGHT, ...(typography.lineHeight ?? {}) },
    },
    spacing: { ...DEFAULT_SPACING, ...(theme.spacing ?? {}) },
    radius: { ...DEFAULT_RADIUS, ...(theme.radius ?? {}) },
    shadows: { ...DEFAULT_SHADOWS, ...(theme.shadows ?? {}) },
    materials: theme.materials
      ? {
          ...theme.materials,
          panelOpacity:
            typeof theme.materials.panelOpacity === "number"
              ? Math.min(1, Math.max(0.35, theme.materials.panelOpacity))
              : undefined,
          backdropBlur:
            typeof theme.materials.backdropBlur === "number"
              ? Math.min(32, Math.max(0, theme.materials.backdropBlur))
              : undefined,
        }
      : undefined,
  };
}

function resolveOpaque(color: string | undefined, base: Rgb): Rgb | null {
  if (!color || color.trim().toLowerCase() === "transparent") return null;
  const parsed = parseColor(color);
  return parsed ? flattenOverBase(parsed, base) : null;
}

/**
 * Audit primary semantic foreground/background pairs against WCAG AA (4.5:1).
 */
export function verifyThemeContrast(theme: Theme): ContrastAuditResult {
  const fallbackBase: Rgb = theme.variant === "light" ? { r: 248, g: 250, b: 252 } : { r: 12, g: 14, b: 22 };
  const bg = resolveOpaque(theme.colors.background, fallbackBase) ?? fallbackBase;
  const surface = resolveOpaque(theme.colors.surface, bg) ?? bg;
  const primary = resolveOpaque(theme.colors.primary, surface) ?? surface;

  const pairs: Array<{
    pair: string;
    fgKey: keyof ThemeColors;
    bgKey: keyof ThemeColors;
    bgRgb: Rgb;
    required: number;
  }> = [
    { pair: "onBackground / background", fgKey: "onBackground", bgKey: "background", bgRgb: bg, required: 4.5 },
    { pair: "onSurface / surface", fgKey: "onSurface", bgKey: "surface", bgRgb: surface, required: 4.5 },
    { pair: "text / surface", fgKey: "text", bgKey: "surface", bgRgb: surface, required: 4.5 },
    { pair: "onPrimary / primary", fgKey: "onPrimary", bgKey: "primary", bgRgb: primary, required: 4.5 },
  ];

  const issues: ContrastCheckIssue[] = [];
  for (const item of pairs) {
    const fg = resolveOpaque(theme.colors[item.fgKey], item.bgRgb);
    if (!fg) continue;
    const ratio = contrastRatio(fg, item.bgRgb);
    if (ratio < item.required) {
      issues.push({
        pair: item.pair,
        foregroundKey: item.fgKey,
        backgroundKey: item.bgKey,
        ratio: Number(ratio.toFixed(2)),
        required: item.required,
      });
    }
  }

  return {
    passesAA: issues.length === 0,
    issues,
  };
}

/**
 * Return a copy of `theme` whose failing foreground/surface/primary pairs are
 * adjusted in OKLCH space to satisfy WCAG AA (4.5:1).
 */
export function correctThemeContrast(theme: Theme): Theme {
  const audit = verifyThemeContrast(theme);
  if (audit.passesAA) return theme;

  const fallbackBase: Rgb = theme.variant === "light" ? { r: 248, g: 250, b: 252 } : { r: 12, g: 14, b: 22 };
  const bg = resolveOpaque(theme.colors.background, fallbackBase) ?? fallbackBase;
  const surface = resolveOpaque(theme.colors.surface, bg) ?? bg;
  const primary = resolveOpaque(theme.colors.primary, surface) ?? surface;
  const bgMap: Record<string, Rgb> = { background: bg, surface, primary };

  const nextColors: ThemeColors = { ...theme.colors };
  for (const issue of audit.issues) {
    const targetBg = bgMap[issue.backgroundKey] ?? surface;
    const currentFg = resolveOpaque(nextColors[issue.foregroundKey], targetBg);
    if (!currentFg) continue;
    const oklch = rgbToOklch(currentFg);
    const preferLighter = theme.variant === "dark";
    const fixed = ensureOklchContrast(oklch, targetBg, issue.required, preferLighter);
    nextColors[issue.foregroundKey] = rgbToHex(fixed);
  }

  return {
    ...theme,
    colors: nextColors,
  };
}
