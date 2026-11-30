import type { ThemeRadius, ThemeShadows, ThemeSpacing, ThemeTypography } from "../../types/theme";

export function makeTypography(
  fontFamily: string,
  headingFontFamily?: string,
  readerFontFamily?: string
): ThemeTypography {
  return {
    fontFamily,
    headingFontFamily,
    readerFontFamily,
    fontSize: {
      xs: "0.75rem",
      sm: "0.875rem",
      md: "1rem",
      lg: "1.125rem",
      xl: "1.25rem",
      "2xl": "1.5rem",
      "3xl": "1.875rem",
    },
    fontWeight: {
      normal: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
    lineHeight: {
      tight: 1.25,
      normal: 1.5,
      relaxed: 1.75,
    },
  };
}

export const STANDARD_SPACING: ThemeSpacing = {
  xs: "0.25rem",
  sm: "0.5rem",
  md: "1rem",
  lg: "1.5rem",
  xl: "2rem",
  "2xl": "3rem",
  "3xl": "4rem",
};

export const STANDARD_RADIUS: ThemeRadius = {
  none: "0",
  sm: "0.125rem",
  md: "0.375rem",
  lg: "0.5rem",
  xl: "0.75rem",
  "2xl": "1rem",
  full: "9999px",
};

export const STANDARD_SHADOWS: ThemeShadows = {
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.08)",
  md: "0 4px 10px -2px rgb(0 0 0 / 0.16)",
  lg: "0 10px 20px -4px rgb(0 0 0 / 0.22)",
  xl: "0 20px 32px -6px rgb(0 0 0 / 0.28)",
};

export const FLAT_SHADOWS: ThemeShadows = {
  sm: "none",
  md: "none",
  lg: "none",
  xl: "none",
};

/**
 * Shared translucent shell CSS so layered/animated backdrops show through
 * chrome while keeping reading and popover surfaces legible.
 */
export function buildLayeredShellCSS(opts: {
  shellBg: string;
  panelBg: string;
  readerBg: string;
  borderColor: string;
  accentGlow?: string;
}): string {
  return `
    .app-shell {
      background: ${opts.shellBg} !important;
    }
    .main-content, .bg-background:not(.app-shell), .bg-cream {
      background: ${opts.shellBg} !important;
    }
    .card, [data-surface="panel"] {
      background-color: ${opts.panelBg};
      border-color: ${opts.borderColor};
      ${opts.accentGlow ? `box-shadow: ${opts.accentGlow};` : ""}
    }
    [data-reader-surface], .reader-surface, [role="dialog"] {
      background-color: ${opts.readerBg} !important;
    }
  `.trim();
}
