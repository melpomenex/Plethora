import { useAppliedAppearance } from '../themes/useAppliedAppearance';
import { legalPadTheme } from '../themes/legalPad';
import { ResolvedAppearanceContext } from '../themes/appearanceContext';
import { normalizeThemeMaterial } from '../themes/materials';
/**
 * Theme Provider Context
 * Manages theme state and CSS variable injection
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Theme, ThemeContextValue, ThemeId } from "../types/theme";
import type { ThemeAnimatedImagePreview } from "../types/theme";
// Only import the default fallback themes eagerly, from the dedicated fallback
// module. Importing them from "../themes/builtin" here would statically link
// the full catalog (builtin.ts + legacyIndex.ts) into the entry chunk and
// defeat the lazy import("../themes/builtin") below — Rollup merges a module
// that is both statically and dynamically imported into the static importer's
// chunk. The full catalog is lazy-loaded on mount (see the effect below).
import { biolumeAbyssTheme, superGameBroTheme, milkyMatchaTheme, plethoraLaunchTheme, obsidianNoirTheme } from "../themes/fallback";
import { makeOpaque, parseColor } from "../themes/color";
import { deleteBackdropImage } from "../themes/imageStorage";
import {
  commitAnimatedImageTheme,
  commitImportedTheme,
  recoverImageThemeMutationJournal,
  removeAnimatedImageTheme,
  selectAnimatedImageTheme,
  updateAnimatedImageTheme,
} from "../themes/animatedImage/themeMutations";
import {
  AnimatedImagePreparationError,
  type PreparedAnimatedImage,
} from "../themes/animatedImage/contracts";
import { deriveMaterialRoles } from "../themes/materialRoles";
import { resolveModeAccent } from "../themes/modeAccent";
import { resolveRatingColors } from "../themes/ratingColors";
import { loadGoogleFont } from "../utils/fonts";
import { migratedGetItem } from "../lib/brandMigration";
import { invokeCommand } from "../lib/tauri";
import {
  importThemePackage,
  isAnimatedImageTheme as isAnimatedMediaTheme,
  serializeThemeForExport,
} from "../themes/themePortability";

function mergePersistedCustomThemes(
  current: Theme[],
  custom: Theme[],
  builtinIds: Set<string>
): Theme[] {
  return [
    ...current.filter((theme) => builtinIds.has(theme.id)),
    ...custom.filter((theme) => !builtinIds.has(theme.id)),
  ];
}

/**
 * Maps font family name to CSS font-family value
 */
function getFontFamilyCSS(fontFamily: string): string {
  const systemFonts: Record<string, string> = {
    "system-ui": 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    "sans-serif": 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    monospace:
      '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  };

  if (systemFonts[fontFamily]) {
    return systemFonts[fontFamily];
  }

  // Use the configured family name with local/system fallbacks.
  return `"${fontFamily}", system-ui, sans-serif`;
}

/**
 * Load saved font family from localStorage (persisted by settingsStore)
 */
function loadSavedFontFamily(): string | null {
  try {
    const stored = migratedGetItem("plethora-settings");
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed?.state?.settings?.appearance?.fontFamily || null;
    }
  } catch (error) {
    console.error("Failed to load font family from settings:", error);
  }
  return null;
}

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: ThemeId;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

/**
 * Apply theme CSS variables to document root
 */
function applyThemeToDOM(theme: Theme, fontFamilyOverride?: string | null): void {
  const root = document.documentElement;

  // Apply colors
  Object.entries(theme.colors).forEach(([key, value]) => {
    root.style.setProperty(`--color-${key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())}`, value);
  });

  // Extended Material 3 roles (container hierarchy, tertiary family, inverse
  // roles, scrim). Explicit theme keys were set by the loop above; the
  // derivation only fills the gaps, so theme-author intent always wins.
  const materialRoles = deriveMaterialRoles(theme.colors, theme.variant);
  Object.entries(materialRoles).forEach(([key, value]) => {
    root.style.setProperty(`--color-${key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())}`, value);
  });
  Object.entries(resolveRatingColors(theme.colors, theme.variant, materialRoles)).forEach(([key, value]) => {
    root.style.setProperty(`--color-${key}`, value);
  });

  const defaultOpaque = theme.variant === "dark" ? "#121426" : "#ffffff";
  const popoverColor = makeOpaque(theme.colors.card || theme.colors.surface, defaultOpaque);

  root.style.setProperty("--color-foreground", theme.colors.onBackground || theme.colors.text);
  root.style.setProperty("--color-muted", theme.colors.surfaceVariant || theme.colors.surface);
  root.style.setProperty(
    "--color-muted-foreground",
    theme.colors.textSecondary || theme.colors.onSurface || theme.colors.onBackground
  );
  root.style.setProperty("--color-card", theme.colors.card || theme.colors.surface);
  root.style.setProperty("--color-card-foreground", theme.colors.onSurface || theme.colors.text);
  root.style.setProperty("--color-popover", popoverColor);
  root.style.setProperty("--color-popover-foreground", theme.colors.onSurface || theme.colors.text);
  root.style.setProperty("--color-border", theme.colors.border || theme.colors.outline);
  root.style.setProperty(
    "--color-input",
    theme.colors.input || theme.colors.surfaceVariant || theme.colors.surface
  );
  root.style.setProperty("--color-destructive", theme.colors.error);
  root.style.setProperty(
    "--color-destructive-foreground",
    theme.colors.onError || theme.colors.onBackground
  );
  root.style.setProperty("--color-primary-foreground", theme.colors.onPrimary);
  root.style.setProperty(
    "--color-secondary-foreground",
    theme.colors.onSecondary || theme.colors.onPrimary
  );

  // Semantic mode accent (special-mode controls, e.g. the Scroll Mode
  // launcher). Resolved from the theme on every apply so preview, commit, and
  // restart paths all refresh the tokens.
  const modeAccent = resolveModeAccent(theme);
  root.style.setProperty("--color-mode-accent", modeAccent.accent);
  root.style.setProperty("--color-mode-accent-foreground", modeAccent.foreground);

  // Apply typography - use font family override from settings if available
  const fontFamily = fontFamilyOverride || theme.typography.fontFamily;
  const fontFamilyCSS = getFontFamilyCSS(fontFamily);
  const headingFontCSS = theme.typography.headingFontFamily
    ? getFontFamilyCSS(theme.typography.headingFontFamily)
    : fontFamilyCSS;
  const readerFontCSS = theme.reader?.fontFamily
    ? getFontFamilyCSS(theme.reader.fontFamily)
    : theme.typography.readerFontFamily
      ? getFontFamilyCSS(theme.typography.readerFontFamily)
      : fontFamilyCSS;
  root.style.setProperty("--font-family", fontFamilyCSS);
  root.style.setProperty("--font-family-sans", fontFamilyCSS);
  root.style.setProperty("--theme-heading-font", headingFontCSS);
  root.style.setProperty("--theme-reader-font", readerFontCSS);

  // Surface materials & geometry enhancements (v2 schema, safe defaults for v1)
  const panelOpacity = theme.materials?.panelOpacity ?? 1;
  const backdropBlur = theme.materials?.backdropBlur ?? 0;
  root.style.setProperty("--theme-panel-opacity", String(panelOpacity));
  root.style.setProperty("--theme-backdrop-blur", `${backdropBlur}px`);
  root.style.setProperty("--theme-accent-glow", theme.materials?.accentGlow || "none");
  root.style.setProperty("--theme-surface-texture", theme.materials?.texture || "none");
  root.style.setProperty("--theme-border-style", theme.materials?.borderStyle || "solid");
  root.style.setProperty(
    "--theme-chart-monochrome",
    theme.accessibility?.monochromeCharts ? "1" : "0"
  );
  if (theme.materials?.texture && theme.materials.texture !== "none") {
    root.setAttribute("data-theme-texture", theme.materials.texture);
  } else {
    root.removeAttribute("data-theme-texture");
  }
  if (theme.accessibility?.monochromeCharts) {
    root.setAttribute("data-theme-monochrome-charts", "true");
  } else {
    root.removeAttribute("data-theme-monochrome-charts");
  }
  Object.entries(theme.typography.fontSize).forEach(([key, value]) => {
    root.style.setProperty(`--font-size-${key}`, value);
  });
  Object.entries(theme.typography.fontWeight).forEach(([key, value]) => {
    root.style.setProperty(`--font-weight-${key}`, value.toString());
  });

  root.style.setProperty("--color-foreground", theme.colors.onBackground || theme.colors.text);
  root.style.setProperty("--color-muted", theme.colors.surfaceVariant || theme.colors.surface);
  root.style.setProperty(
    "--color-muted-foreground",
    theme.colors.textSecondary || theme.colors.onSurface || theme.colors.onBackground
  );
  root.style.setProperty("--color-card", theme.colors.card || theme.colors.surface);
  root.style.setProperty("--color-card-foreground", theme.colors.onSurface || theme.colors.text);
  root.style.setProperty("--color-popover", popoverColor);
  root.style.setProperty("--color-popover-foreground", theme.colors.onSurface || theme.colors.text);
  root.style.setProperty("--color-border", theme.colors.border || theme.colors.outline);
  root.style.setProperty(
    "--color-input",
    theme.colors.input || theme.colors.surfaceVariant || theme.colors.surface
  );
  root.style.setProperty("--color-destructive", theme.colors.error);
  root.style.setProperty(
    "--color-destructive-foreground",
    theme.colors.onError || theme.colors.onBackground
  );
  root.style.setProperty("--color-primary-foreground", theme.colors.onPrimary);
  root.style.setProperty(
    "--color-secondary-foreground",
    theme.colors.onSecondary || theme.colors.onPrimary
  );

  // Re-apply typography tokens after shared UI colors without clobbering the normalized font stack.
  root.style.setProperty("--font-family", fontFamilyCSS);
  root.style.setProperty("--font-family-sans", fontFamilyCSS);
  Object.entries(theme.typography.fontSize).forEach(([key, value]) => {
    root.style.setProperty(`--font-size-${key}`, value);
  });
  Object.entries(theme.typography.fontWeight).forEach(([key, value]) => {
    root.style.setProperty(`--font-weight-${key}`, value.toString());
  });

  // Apply spacing
  Object.entries(theme.spacing).forEach(([key, value]) => {
    root.style.setProperty(`--spacing-${key}`, value);
  });

  // Apply radius
  Object.entries(theme.radius).forEach(([key, value]) => {
    root.style.setProperty(`--radius-${key}`, value);
  });

  // Apply shadows
  Object.entries(theme.shadows).forEach(([key, value]) => {
    root.style.setProperty(`--shadow-${key}`, value);
  });

  // Set theme variant on data attribute
  root.setAttribute("data-theme", theme.variant);
  root.setAttribute("data-theme-id", theme.id);
  if (theme.effects?.backgroundAnimation) {
    root.setAttribute("data-theme-animation", theme.effects.backgroundAnimation);
  } else {
    root.removeAttribute("data-theme-animation");
  }
  const bgImg = theme.effects?.backgroundImage;
  if (bgImg?.imageId) {
    root.setAttribute("data-theme-image-backdrop", "true");
    if (bgImg.protectedSurfaces !== false) root.setAttribute("data-theme-image-protected", "true");
    else root.removeAttribute("data-theme-image-protected");
    root.style.setProperty("--theme-surface-opacity", String(bgImg.surfaceOpacity ?? 0.78));
    const toRgbTuple = (color: string | undefined, fallback: string): string => {
      const parsed = parseColor(color) ?? parseColor(fallback) ?? { r: 20, g: 22, b: 36 };
      return `${Math.round(parsed.r)}, ${Math.round(parsed.g)}, ${Math.round(parsed.b)}`;
    };
    const fallback = theme.variant === "dark" ? "#141624" : "#f8fafc";
    root.style.setProperty("--theme-card-rgb", toRgbTuple(theme.colors.card || theme.colors.surface, fallback));
    root.style.setProperty("--theme-surface-rgb", toRgbTuple(theme.colors.surface, fallback));
    root.style.setProperty("--theme-sidebar-rgb", toRgbTuple(theme.colors.sidebar || theme.colors.surface, fallback));
    root.style.setProperty("--theme-toolbar-rgb", toRgbTuple(theme.colors.toolbar || theme.colors.surface, fallback));
  } else {
    root.removeAttribute("data-theme-image-backdrop");
    root.removeAttribute("data-theme-image-protected");
    root.style.removeProperty("--theme-surface-opacity");
    root.style.removeProperty("--theme-card-rgb");
    root.style.removeProperty("--theme-surface-rgb");
    root.style.removeProperty("--theme-sidebar-rgb");
    root.style.removeProperty("--theme-toolbar-rgb");
  }
  // Enable Tailwind dark: utilities and native form theming.
  const isDark = theme.variant === "dark";
  root.classList.toggle("dark", isDark);
  root.style.colorScheme = isDark ? "dark" : "light";

  // Apply per-theme custom CSS (if provided)
  const customStyleId = "plethora-theme-custom-css";
  let customStyle = document.getElementById(customStyleId) as HTMLStyleElement | null;
  if (theme.customCSS && theme.customCSS.trim().length > 0) {
    if (!customStyle) {
      customStyle = document.createElement("style");
      customStyle.id = customStyleId;
      document.head.appendChild(customStyle);
    }
    customStyle.textContent = theme.customCSS;
  } else if (customStyle) {
    customStyle.remove();
  }
}

/**
 * Load custom themes from localStorage
 */
function loadCustomThemes(): Theme[] {
  try {
    const stored = migratedGetItem("plethora-custom-themes");
    if (stored) {
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => item && typeof item === 'object').map((item) => ({
        ...item, material: normalizeThemeMaterial(item.material),
      }));
    }
  } catch (error) {
    console.error("Failed to load custom themes:", error);
  }
  return [];
}

/**
 * Save custom themes to localStorage
 */
function saveCustomThemes(themes: Theme[]): void {
  try {
    localStorage.setItem("plethora-custom-themes", JSON.stringify(themes));
  } catch (error) {
    console.error("Failed to save custom themes:", error);
  }
}

/**
 * Load last selected theme from localStorage
 */
function loadLastThemeId(): ThemeId {
  try {
    const stored = migratedGetItem("plethora-last-theme");
    if (stored) {
      return stored;
    }
  } catch (error) {
    console.error("Failed to load last theme:", error);
  }
  return obsidianNoirTheme.id; // Default theme
}

/**
 * Save last selected theme to localStorage
 */
function saveLastThemeId(themeId: ThemeId): void {
  try {
    localStorage.setItem("plethora-last-theme", themeId);
  } catch (error) {
    console.error("Failed to save last theme:", error);
  }
}

export function ThemeProvider({ children, defaultTheme }: ThemeProviderProps) {
  const captureThemeActive = document.documentElement.dataset.marketingTheme === plethoraLaunchTheme.id;
  const mutationRecoveryAttemptedRef = useRef(false);
  const mutationRecoveryErrorRef = useRef<unknown>(null);
  if (!mutationRecoveryAttemptedRef.current) {
    mutationRecoveryAttemptedRef.current = true;
    try {
      void recoverImageThemeMutationJournal().catch((error) => {
        mutationRecoveryErrorRef.current = error;
        console.error("Saved image-theme recovery is pending:", error);
      });
    } catch (error) {
      mutationRecoveryErrorRef.current = error;
      console.error("Saved image-theme recovery is pending:", error);
    }
  }
  // Start with just the default fallback themes eagerly available. The full
  // built-in catalog is lazy-loaded below (loadBuiltinCatalog) so the large
  // themes/builtin module ships in its own chunk instead of the initial bundle.
  const [themes, setThemes] = useState<Theme[]>(() => {
    const customThemes = loadCustomThemes();
    const initialBuiltins = [obsidianNoirTheme, biolumeAbyssTheme, superGameBroTheme, milkyMatchaTheme, plethoraLaunchTheme, legalPadTheme];
    // De-duplicate in case a custom theme shadows a fallback id.
    const seen = new Set(initialBuiltins.map((t) => t.id));
    const merged = [...initialBuiltins, ...customThemes.filter((t) => !seen.has(t.id))];
    return merged;
  });

  const [currentThemeId, setCurrentThemeId] = useState<ThemeId>(() => {
    return captureThemeActive ? plethoraLaunchTheme.id : (defaultTheme || loadLastThemeId());
  });

  // A theme that is being live-previewed (applied to the DOM but not yet
  // committed). `null` means no preview is active and the committed theme
  // renders. The ThemePicker sets this on hover/keyboard-focus and only calls
  // `commitPreview` (or `setTheme`) on an explicit selection.
  const [previewThemeId, setPreviewThemeId] = useState<ThemeId | null>(null);
  const [livePreviewTheme, setLivePreviewTheme] = useState<Theme | null>(null);
  const [animatedImagePreview, setAnimatedImagePreview] =
    useState<ThemeAnimatedImagePreview | null>(null);
  const animatedImagePreviewRef = useRef<ThemeAnimatedImagePreview | null>(null);
  const animatedImagePreviewTokenRef = useRef(0);
  const pendingImageMutationTokenRef = useRef<number | null>(null);

  // Track the ids of known built-in themes. Used to filter builtins out when
  // persisting custom themes. Pre-seeded with the eagerly-loaded fallback ids;
  // populated with the full set once the catalog loads.
  const builtinThemeIdsRef = useRef<Set<string>>(
    new Set([obsidianNoirTheme.id, biolumeAbyssTheme.id, superGameBroTheme.id, milkyMatchaTheme.id, plethoraLaunchTheme.id, legalPadTheme.id])
  );

  const currentTheme = themes.find((t) => t.id === currentThemeId) || themes[0];
  // While previewing, the DOM reflects the previewed theme; `theme` in the
  // context stays the committed theme so the UI can show the "Previewing"
  // notice against the actual active theme.
  const appliedTheme =
    animatedImagePreview?.theme ||
    livePreviewTheme ||
    (previewThemeId !== null && themes.find((t) => t.id === previewThemeId)) ||
    currentTheme;

  const appearance = useAppliedAppearance(appliedTheme);

  // Lazy-load the full built-in theme catalog on mount. Until it resolves, the
  // app renders with the active/default fallback theme; once loaded, the catalog
  // is merged in (custom themes are preserved and take precedence on id clash).
  useEffect(() => {
    let cancelled = false;
    import("../themes/builtin")
      .then((mod) => {
        if (cancelled) return;
        const catalog: Theme[] = mod.builtInThemes ?? [];
        builtinThemeIdsRef.current = new Set(catalog.map((t) => t.id));
        setThemes((prev) => {
          const existingIds = new Set(prev.map((t) => t.id));
          const additions = catalog.filter((t) => !existingIds.has(t.id));
          return [...prev, ...additions];
        });
      })
      .catch((err) => {
        console.error("Failed to load built-in theme catalog:", err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== "plethora-custom-themes" && event.key !== "plethora-last-theme") return;
      try {
        void recoverImageThemeMutationJournal().then(() => {
          mutationRecoveryErrorRef.current = null;
          const customThemes = loadCustomThemes();
          setThemes((current) =>
            mergePersistedCustomThemes(current, customThemes, builtinThemeIdsRef.current)
          );
          const selectedThemeId = migratedGetItem("plethora-last-theme");
          if (selectedThemeId) setCurrentThemeId(selectedThemeId);
        }).catch((error) => {
          mutationRecoveryErrorRef.current = error;
          console.error("Failed to refresh saved image theme state:", error);
        });
      } catch (error) {
        mutationRecoveryErrorRef.current = error;
        console.error("Failed to refresh saved image theme state:", error);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  // Apply theme to DOM whenever it changes (committed theme or live preview).
  useEffect(() => {
    // Load font family from settings and apply theme with font override
    const savedFontFamily = loadSavedFontFamily();
    applyThemeToDOM(appliedTheme, savedFontFamily);
    if (savedFontFamily) loadGoogleFont(savedFontFamily);
    // Never persist a previewed theme as "last selected".
    if (
      previewThemeId === null &&
      livePreviewTheme === null &&
      animatedImagePreview === null &&
      !captureThemeActive &&
      mutationRecoveryErrorRef.current === null &&
      !isAnimatedMediaTheme(currentTheme)
    ) {
      saveLastThemeId(currentThemeId);
    }

    // Apply native platform vibrancy if supported
    invokeCommand<boolean>("apply_theme_vibrancy", { themeId: appliedTheme.id, colors: appliedTheme.colors })
      .then((success) => {
        const root = document.documentElement;
        if (success) {
          root.setAttribute("data-vibrancy-active", "true");
        } else {
          root.removeAttribute("data-vibrancy-active");
        }
      })
      .catch((err) => {
        console.error("Failed to apply vibrancy:", err);
        document.documentElement.removeAttribute("data-vibrancy-active");
      });
  }, [appliedTheme, previewThemeId, livePreviewTheme, animatedImagePreview, currentTheme, currentThemeId, captureThemeActive]);

  const clearAnimatedImagePreview = useCallback((token?: number): boolean => {
    const active = animatedImagePreviewRef.current;
    if (!active || (token !== undefined && active.token !== token)) return false;
    if (pendingImageMutationTokenRef.current === active.token) return false;
    animatedImagePreviewRef.current = null;
    setAnimatedImagePreview(null);
    return true;
  }, []);

  const beginAnimatedImagePreview = useCallback((
    prepared: PreparedAnimatedImage,
    theme: Theme
  ): number => {
    if (pendingImageMutationTokenRef.current !== null) {
      throw new AnimatedImagePreparationError("storage-write-failed", "The saved theme is being updated.");
    }
    const token = ++animatedImagePreviewTokenRef.current;
    const preview: ThemeAnimatedImagePreview = { token, prepared, theme };
    animatedImagePreviewRef.current = preview;
    setAnimatedImagePreview(preview);
    setLivePreviewTheme(null);
    setPreviewThemeId(null);
    return token;
  }, []);

  const updateAnimatedImagePreview = useCallback((token: number, theme: Theme): boolean => {
    const active = animatedImagePreviewRef.current;
    if (!active || active.token !== token || pendingImageMutationTokenRef.current === token) return false;
    const preview = { ...active, theme };
    animatedImagePreviewRef.current = preview;
    setAnimatedImagePreview(preview);
    return true;
  }, []);

  const cancelAnimatedImagePreview = useCallback((token: number): void => {
    clearAnimatedImagePreview(token);
  }, [clearAnimatedImagePreview]);

  const commitAnimatedImagePreview = useCallback(async (token: number): Promise<void> => {
    if (mutationRecoveryErrorRef.current) {
      throw new AnimatedImagePreparationError(
        "storage-write-failed",
        "An earlier image theme update needs recovery before saving."
      );
    }
    const active = animatedImagePreviewRef.current;
    if (!active || active.token !== token) {
      throw new AnimatedImagePreparationError("cancelled", "This image preview is no longer current.");
    }
    if (pendingImageMutationTokenRef.current !== null) {
      throw new AnimatedImagePreparationError("storage-write-failed", "Another image theme update is in progress.");
    }

    pendingImageMutationTokenRef.current = token;
    try {
      const result = await commitAnimatedImageTheme(active.theme, active.prepared);
      setThemes((current) =>
        mergePersistedCustomThemes(current, result.customThemes, builtinThemeIdsRef.current)
      );
      setCurrentThemeId(result.selectedThemeId);
      setLivePreviewTheme(null);
      setPreviewThemeId(null);
      if (animatedImagePreviewRef.current?.token === token) {
        animatedImagePreviewRef.current = null;
        setAnimatedImagePreview(null);
      }
    } finally {
      if (pendingImageMutationTokenRef.current === token) pendingImageMutationTokenRef.current = null;
    }
  }, []);

  const setTheme = (themeId: ThemeId) => {
    const theme = themes.find((t) => t.id === themeId);
    if (!theme || pendingImageMutationTokenRef.current !== null || mutationRecoveryErrorRef.current) return;
    if (isAnimatedMediaTheme(theme)) {
      void selectAnimatedImageTheme(themeId).then((result) => {
        setThemes((current) =>
          mergePersistedCustomThemes(current, result.customThemes, builtinThemeIdsRef.current)
        );
        clearAnimatedImagePreview();
        setLivePreviewTheme(null);
        setPreviewThemeId(null);
        setCurrentThemeId(result.selectedThemeId);
      }).catch((error) => {
        console.error("Failed to select the saved image theme:", error);
      });
      return;
    }
    clearAnimatedImagePreview();
    setLivePreviewTheme(null);
    setPreviewThemeId(null);
    setCurrentThemeId(themeId);
  };

  const previewTheme = useCallback((themeId: ThemeId | null) => {
    clearAnimatedImagePreview();
    setLivePreviewTheme(null);
    setPreviewThemeId(themeId);
  }, [clearAnimatedImagePreview]);

  const previewCustomTheme = useCallback((theme: Theme | null) => {
    clearAnimatedImagePreview();
    if (theme) setPreviewThemeId(null);
    setLivePreviewTheme(theme);
  }, [clearAnimatedImagePreview]);

  const commitPreview = () => {
    if (previewThemeId !== null && previewThemeId !== currentThemeId) {
      setCurrentThemeId(previewThemeId);
    }
    clearAnimatedImagePreview();
    setPreviewThemeId(null);
  };

  const addCustomTheme = (theme: Theme) => {
    if (mutationRecoveryErrorRef.current || pendingImageMutationTokenRef.current !== null) return;
    if (isAnimatedMediaTheme(theme)) {
      void updateAnimatedImageTheme(theme).then((result) => {
        setThemes((current) =>
          mergePersistedCustomThemes(current, result.customThemes, builtinThemeIdsRef.current)
        );
      }).catch((error) => {
        console.error("Failed to save the image theme metadata:", error);
      });
      return;
    }
    const newThemes = [...themes, theme];
    setThemes(newThemes);
    const builtinIds = builtinThemeIdsRef.current;
    saveCustomThemes(newThemes.filter((t) => !builtinIds.has(t.id)));
  };

  const updateCustomTheme = (theme: Theme) => {
    if (mutationRecoveryErrorRef.current || pendingImageMutationTokenRef.current !== null) return;
    if (builtinThemeIdsRef.current.has(theme.id)) {
      console.warn("Cannot update built-in theme");
      return;
    }
    if (isAnimatedMediaTheme(theme)) {
      void updateAnimatedImageTheme(theme).then((result) => {
        setThemes((current) =>
          mergePersistedCustomThemes(current, result.customThemes, builtinThemeIdsRef.current)
        );
      }).catch((error) => {
        console.error("Failed to update the saved image theme:", error);
      });
      return;
    }
    const exists = themes.some((t) => t.id === theme.id);
    const newThemes = exists ? themes.map((t) => (t.id === theme.id ? theme : t)) : [...themes, theme];
    setThemes(newThemes);
    const builtinIds = builtinThemeIdsRef.current;
    saveCustomThemes(newThemes.filter((t) => !builtinIds.has(t.id)));
  };

  const removeCustomTheme = (themeId: ThemeId) => {
    if (mutationRecoveryErrorRef.current || pendingImageMutationTokenRef.current !== null) return;
    // Prevent removing built-in themes
    if (builtinThemeIdsRef.current.has(themeId)) {
      console.warn("Cannot remove built-in theme");
      return;
    }

    const removed = themes.find((t) => t.id === themeId);
    if (isAnimatedMediaTheme(removed)) {
      const fallbackThemeId = currentThemeId === themeId ? "milky-matcha" : currentThemeId;
      void removeAnimatedImageTheme(themeId, fallbackThemeId).then((result) => {
        setThemes((current) =>
          mergePersistedCustomThemes(current, result.customThemes, builtinThemeIdsRef.current)
        );
        setCurrentThemeId(result.selectedThemeId);
        clearAnimatedImagePreview();
        setLivePreviewTheme(null);
        setPreviewThemeId(null);
      }).catch((error) => {
        console.error("Failed to remove the saved image theme:", error);
      });
      return;
    }
    const newThemes = themes.filter((t) => t.id !== themeId);
    setThemes(newThemes);
    const builtinIds = builtinThemeIdsRef.current;
    saveCustomThemes(newThemes.filter((t) => !builtinIds.has(t.id)));

    if (removed?.effects?.backgroundImage?.imageId) {
      void deleteBackdropImage(removed.effects.backgroundImage.imageId);
    }

    // Switch to default theme if current theme is removed
    if (currentThemeId === themeId) {
      setCurrentThemeId("milky-matcha");
    }
  };

  const exportTheme = (themeId: ThemeId): string => {
    const theme = themes.find((t) => t.id === themeId);
    if (!theme) {
      throw new Error(`Theme ${themeId} not found`);
    }
    return serializeThemeForExport(theme);
  };

  const importTheme = async (themeJson: string): Promise<Theme> => {
    if (mutationRecoveryErrorRef.current) {
      throw new AnimatedImagePreparationError(
        "storage-write-failed",
        "An earlier image theme update needs recovery before importing a theme."
      );
    }
    if (pendingImageMutationTokenRef.current !== null) {
      throw new AnimatedImagePreparationError(
        "storage-write-failed",
        "An image theme update is in progress. Try importing again when it finishes."
      );
    }

    let importedTheme: Theme;
    try {
      const pkg = importThemePackage(themeJson, themes);
      importedTheme = pkg.theme;
      importedTheme.material = normalizeThemeMaterial(importedTheme.material);
    } catch (error) {
      console.error("Failed to import theme:", error);
      throw error instanceof Error ? error : new Error("Invalid theme JSON");
    }

    const result = await commitImportedTheme(importedTheme);
    const committedTheme = result.customThemes.find((theme) => theme.id === result.selectedThemeId) ?? importedTheme;
    setThemes((current) =>
      mergePersistedCustomThemes(current, result.customThemes, builtinThemeIdsRef.current)
    );
    setCurrentThemeId(result.selectedThemeId);
    setLivePreviewTheme(null);
    setPreviewThemeId(null);
    clearAnimatedImagePreview();
    return committedTheme;
  };

  const value: ThemeContextValue = {
    theme: currentTheme,
    appliedTheme,
    themes,
    setTheme,
    addCustomTheme,
    removeCustomTheme,
    exportTheme,
    importTheme,
    previewThemeId,
    previewTheme,
    commitPreview,
    previewCustomTheme,
    updateCustomTheme,
    animatedImagePreview,
    beginAnimatedImagePreview,
    updateAnimatedImagePreview,
    cancelAnimatedImagePreview,
    commitAnimatedImagePreview,
  };

  return <ThemeContext.Provider value={value}><ResolvedAppearanceContext.Provider value={appearance}>{children}</ResolvedAppearanceContext.Provider></ThemeContext.Provider>;
}

/**
 * Hook to use theme context
 */
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}
