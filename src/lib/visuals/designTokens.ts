export type VisualThemeMode = "light" | "dark";

export interface VisualDesignTokens {
  mode: VisualThemeMode;
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  accentPrimary: string;
  accentSecondary: string;
  accentTertiary: string;
  success: string;
  warning: string;
  danger: string;
  fontSans: string;
  fontMono: string;
  strokeWidthBase: number;
  strokeWidthBold: number;
  cornerRadius: number;
  padding: number;
}

export const LIGHT_VISUAL_TOKENS: VisualDesignTokens = {
  mode: "light",
  background: "#ffffff",
  surface: "#f8fafc",
  surfaceElevated: "#f1f5f9",
  border: "#cbd5e1",
  textPrimary: "#0f172a",
  textSecondary: "#475569",
  accentPrimary: "#2563eb",
  accentSecondary: "#0d9488",
  accentTertiary: "#d97706",
  success: "#16a34a",
  warning: "#d97706",
  danger: "#dc2626",
  fontSans: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  strokeWidthBase: 1.75,
  strokeWidthBold: 2.5,
  cornerRadius: 8,
  padding: 24,
};

export const DARK_VISUAL_TOKENS: VisualDesignTokens = {
  mode: "dark",
  background: "#0f172a",
  surface: "#1e293b",
  surfaceElevated: "#334155",
  border: "#475569",
  textPrimary: "#f8fafc",
  textSecondary: "#cbd5e1",
  accentPrimary: "#60a5fa",
  accentSecondary: "#2dd4bf",
  accentTertiary: "#fbbf24",
  success: "#4ade80",
  warning: "#fbbf24",
  danger: "#f87171",
  fontSans: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  strokeWidthBase: 1.75,
  strokeWidthBold: 2.5,
  cornerRadius: 8,
  padding: 24,
};

export const SEMANTIC_COLOR_PALETTE = [
  { name: "blue", fill: "#dbeafe", stroke: "#2563eb", text: "#1e3a8a" },
  { name: "teal", fill: "#ccfbf1", stroke: "#0d9488", text: "#134e4a" },
  { name: "amber", fill: "#fef3c7", stroke: "#d97706", text: "#78350f" },
  { name: "rose", fill: "#ffe4e6", stroke: "#e11d48", text: "#881337" },
  { name: "violet", fill: "#ede9fe", stroke: "#7c3aed", text: "#4c1d95" },
  { name: "emerald", fill: "#d1fae5", stroke: "#059669", text: "#064e3b" },
] as const;

export function getVisualDesignTokens(mode: VisualThemeMode = "light"): VisualDesignTokens {
  return mode === "dark" ? DARK_VISUAL_TOKENS : LIGHT_VISUAL_TOKENS;
}

export function detectDocumentVisualTheme(): VisualThemeMode {
  if (typeof document === "undefined") return "light";
  const root = document.documentElement;
  if (
    root.classList.contains("dark") ||
    root.dataset.theme === "dark" ||
    root.getAttribute("data-color-scheme") === "dark"
  ) {
    return "dark";
  }
  return "light";
}
