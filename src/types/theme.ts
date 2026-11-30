import type { PaperMaterial } from '../themes/materials';
import type { PreparedAnimatedImage } from '../themes/animatedImage/contracts';
/**
 * Theme System Types
 * Based on Incrementum-CPP QSS themes
 */

export type ThemeVariant = 'light' | 'dark';

export interface ThemeColors {
  // Base colors (Material Design 3 inspired)
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  outline: string;
  outlineVariant: string;

  // Functional colors
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  success: string;
  warning: string;

  // Component-specific colors
  toolbar: string;
  sidebar: string;
  card: string;
  input: string;
  border: string;
  text: string;
  textSecondary: string;
  link: string;
  /** Optional explicit accent for special-mode controls. When absent, a
   *  deterministic palette-derived accent is computed at theme-apply time. */
  modeAccent?: string;

  // Extended Material 3 roles. All optional: when absent, values are derived
  // at theme-apply time by themes/materialRoles.ts (container ramps, tertiary
  // family, inverse roles, …). Providing a key pins it explicitly.
  onSurfaceVariant?: string;
  secondaryContainer?: string;
  onSecondaryContainer?: string;
  tertiary?: string;
  onTertiary?: string;
  tertiaryContainer?: string;
  onTertiaryContainer?: string;
  surfaceDim?: string;
  surfaceBright?: string;
  surfaceContainerLowest?: string;
  surfaceContainerLow?: string;
  surfaceContainer?: string;
  surfaceContainerHigh?: string;
  surfaceContainerHighest?: string;
  inverseSurface?: string;
  onInverseSurface?: string;
  inversePrimary?: string;
  scrim?: string;
}

export type ThemeCategory =
  | 'immersive'
  | 'productivity'
  | 'dynamic'
  | 'adaptive'
  | 'minimal'
  | 'custom'
  | 'imported';

export type ThemeSurfaceTexture =
  | 'none'
  | 'parchment'
  | 'marble'
  | 'paper'
  | 'scanline'
  | 'grid'
  | 'botanical'
  | 'brushed-metal'
  | 'glass';

export type ThemeBorderStyle = 'solid' | 'ornate' | 'technical' | 'glow' | 'minimal';

export interface ThemeMaterials {
  texture?: ThemeSurfaceTexture;
  /** Panel opacity in [0.35, 1.0]. */
  panelOpacity?: number;
  /** Backdrop blur radius in px [0, 32]. */
  backdropBlur?: number;
  borderStyle?: ThemeBorderStyle;
  /** CSS box-shadow / border glow color or rule. */
  accentGlow?: string;
}

export interface ThemeReaderOverrides {
  background?: string;
  text?: string;
  mutedText?: string;
  fontFamily?: string;
  selectionBackground?: string;
  annotationAccent?: string;
}

export interface ThemeSoundscape {
  id: string;
  defaultVolume?: number;
}

export type DynamicModifierKind =
  | 'circadian'
  | 'seasons'
  | 'living-forest'
  | 'ambient-weather'
  | 'adaptive-reader'
  | 'adaptive-media'
  | 'knowledge-universe'
  | 'flow-state'
  | 'deep-focus'
  | 'ambient-audio';

export interface ThemeDynamicModifierConfig {
  kind: DynamicModifierKind;
  enabled: boolean;
  intensity?: number;
  options?: Record<string, unknown>;
}

export interface ThemePerformanceHints {
  resourceIntensity?: 'minimal' | 'low' | 'moderate' | 'high';
  supportsStaticFallback?: boolean;
  recommendedFps?: number;
}

export interface ThemeAccessibilityInfo {
  wcagTarget?: 'AA' | 'AAA';
  monochromeCharts?: boolean;
  reducedMotionSafe?: boolean;
}

export interface ThemeTypography {
  fontFamily: string;
  headingFontFamily?: string;
  readerFontFamily?: string;
  fontSize: {
    xs: string;
    sm: string;
    md: string;
    lg: string;
    xl: string;
    '2xl': string;
    '3xl': string;
  };
  fontWeight: {
    normal: number;
    medium: number;
    semibold: number;
    bold: number;
  };
  lineHeight: {
    tight: number;
    normal: number;
    relaxed: number;
  };
}

export interface ThemeSpacing {
  xs: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
  '2xl': string;
  '3xl': string;
}

export interface ThemeRadius {
  none: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
  '2xl': string;
  full: string;
}

export interface ThemeShadows {
  sm: string;
  md: string;
  lg: string;
  xl: string;
}

export interface ThemeBackgroundImage {
  /** Storage key in IndexedDB (`plethora-theme-images`) for the backdrop image. */
  imageId: string;
  /** Tiny data-URL thumbnail for instant swatch/preview rendering. */
  thumbnailDataUrl?: string;
  /** Keep reader and other content surfaces opaque over user imported imagery. */
  protectedSurfaces?: boolean;
  /** Backdrop blur radius in px (0–32). */
  blur?: number;
  /** Theme-matched scrim opacity (0.15–0.92). */
  scrimOpacity?: number;
  /** Glass surface opacity (0.45–0.96). */
  surfaceOpacity?: number;
  /** Image brightness multiplier (0.4–1.3). */
  brightness?: number;
  /** CSS object-position (default "center"). */
  position?: string;
}

/**
 * Local, versioned metadata for an imported animated image rendition.
 *
 * `mediaId` is generated by the app and identifies the matching poster and
 * frame-pack records in the local image database. It is not a URL or portable
 * asset reference. `enabled` records the user's per-theme playback preference;
 * runtime policy may still choose the poster.
 */
export interface ThemeImageAnimation {
  readonly version: 1;
  readonly mediaId: string;
  readonly sourceFormat: "gif";
  enabled: boolean;
}

export interface ThemeEffects {
  backgroundAnimation?: string;
  /** Palette key for shared ambient renderers (e.g. jellyfish family). */
  ambientPaletteId?: string;
  /** Optional static artwork asset URL (relative to public/ or bundled). */
  backdropAssetUrl?: string;
  /** Optional static fallback poster URL for reduced motion / low power. */
  staticPosterUrl?: string;
  /** Custom user-uploaded image backdrop configuration. */
  backgroundImage?: ThemeBackgroundImage;
  /** Optional locally stored animated-image rendition. */
  imageAnimation?: ThemeImageAnimation;
  /** Subtle parallax strength [0, 1]. */
  parallaxStrength?: number;
}

export interface Theme {
  schemaVersion?: number;
  id: string;
  name: string;
  variant: ThemeVariant;
  category?: ThemeCategory;
  tags?: string[];
  description?: string;
  author?: string;
  version?: string;
  license?: string;
  colors: ThemeColors;
  typography: ThemeTypography;
  spacing: ThemeSpacing;
  radius: ThemeRadius;
  shadows: ThemeShadows;
  materials?: ThemeMaterials;
  reader?: ThemeReaderOverrides;
  effects?: ThemeEffects;
  material?: PaperMaterial;
  dynamicModifiers?: ThemeDynamicModifierConfig[];
  soundscape?: ThemeSoundscape;
  performance?: ThemePerformanceHints;
  accessibility?: ThemeAccessibilityInfo;
  customCSS?: string;
}

export type ThemeId = string;

export interface ThemeAnimatedImagePreview {
  readonly token: number;
  readonly prepared: PreparedAnimatedImage;
  readonly theme: Theme;
}

export interface ThemeContextValue {
  theme: Theme;
  /** The actual preview or committed theme currently applied to readers/chrome. */
  appliedTheme: Theme;
  themes: Theme[];
  setTheme: (themeId: ThemeId) => void;
  addCustomTheme: (theme: Theme) => void;
  removeCustomTheme: (themeId: ThemeId) => void;
  exportTheme: (themeId: ThemeId) => string;
  importTheme: (themeJson: string) => Promise<Theme>;
  /**
   * Id of the theme currently being previewed (applied without committing).
   * `null` when no preview is active.
   */
  previewThemeId: ThemeId | null;
  /** Live-apply a theme as a preview; pass `null` to revert to the committed theme. */
  previewTheme: (themeId: ThemeId | null) => void;
  /** Commit the previewed theme (if any) as the active theme. */
  commitPreview: () => void;
  /** Live-apply an unsaved custom Theme object as a preview without persisting it. */
  previewCustomTheme?: (theme: Theme | null) => void;
  /** Update an existing custom theme in place and persist. */
  updateCustomTheme?: (theme: Theme) => void;
  /** Current provider-owned in-memory image draft, if one is being previewed. */
  animatedImagePreview?: ThemeAnimatedImagePreview | null;
  /** Start a new token-scoped local image preview and return its owner token. */
  beginAnimatedImagePreview?: (prepared: PreparedAnimatedImage, theme: Theme) => number;
  /** Apply style edits only while the supplied draft token remains current. */
  updateAnimatedImagePreview?: (token: number, theme: Theme) => boolean;
  /** Clear a draft only when its owner token still matches. */
  cancelAnimatedImagePreview?: (token: number) => void;
  /** Persist the current draft and select it if the owner token still matches. */
  commitAnimatedImagePreview?: (token: number) => Promise<void>;
}

/**
 * Built-in theme IDs
 */
export const BUILTIN_THEMES = {
  LEGAL_PAD: 'legal-pad',
  MODERN_DARK: 'modern-dark',
  MATERIAL_YOU: 'material-you',
  SNOW: 'snow',
  WINDOWS_95: 'windows-95',
  MISTRAL_DARK: 'mistral-dark',
  MISTRAL_LIGHT: 'mistral-light',
  AURORA_LIGHT: 'aurora-light',
  FOREST_LIGHT: 'forest-light',
  ICE_BLUE: 'ice-blue',
  MAPQUEST: 'mapquest',
  MILKY_MATCHA: 'milky-matcha',
  MINECRAFT: 'minecraft',
  BURNT_UMBER: 'burnt-umber',
  NOCTURNE_DARK: 'nocturne-dark',
  OMAR_CHY_BLISS: 'omar-chy-bliss',
  SANDSTONE_LIGHT: 'sandstone-light',
  SUPER_GAME_BRO: 'super-game-bro',
  CARTOGRAPHER: 'cartographer',
  MODERN_POLISHED: 'modern-polished',
  HIGH_CONTRAST_LIGHT: 'high-contrast-light',
  HIGH_CONTRAST_DARK: 'high-contrast-dark',
  LEMON_SLICE: 'lemon-slice',
  FOCUS: 'focus',
  FOCUS_COMPACT: 'focus-compact',
  SOLAR_SANCTUARY: 'solar-sanctuary',
  SERENE_MEADOW: 'serene-meadow',
  RAINY_LIBRARY: 'rainy-library',
  CYBER_DRIVE: 'cyber-drive',
  STARDUST_VOID: 'stardust-void',
  BIOLUME_ABYSS: 'biolume-abyss',
  EUCALYPTUS_MIST: 'eucalyptus-mist',
  MACCHIATO_CREAM: 'macchiato-cream',
  NORDIC_FROST: 'nordic-frost',
  TOKYO_NEON: 'tokyo-neon',
  ESPRESSO_ROAST: 'espresso-roast',
  NORDIC_SLATE: 'nordic-slate',
  COZY_WINDOWPANE: 'cozy-windowpane',
  LIQUID_GLASS: 'liquid-glass',
  AMBER_LIQUID_GLASS: 'amber-liquid-glass',
  ROSE_LIQUID_GLASS: 'rose-liquid-glass',
  OBSIDIAN_NOIR: 'obsidian-noir',
  VELVET_TWILIGHT: 'velvet-twilight',
  NEON_PULSE: 'neon-pulse',
  EMBER_DUSK: 'ember-dusk',
  ABYSSAL_DEPTHS: 'abyssal-depths',
  PEARL_HAZE: 'pearl-haze',
  GOLDEN_HOUR: 'golden-hour',
  SEAFOAM_BREEZE: 'seafoam-breeze',
  ROSE_QUARTZ: 'rose-quartz',
  ALPINE_SNOW: 'alpine-snow',
  DEEP_OCEAN_GLOW: 'deep-ocean-glow',
  BIOLUMINESCENT_FLOW: 'bioluminescent-flow',
  DEEP_SEA_NEON: 'deep-sea-neon',
  ABYSSAL_DREAM: 'abyssal-dream',
  // Immersive Collection (12)
  DARK_ACADEMIA: 'dark-academia',
  NEURAL_TERMINAL: 'neural-terminal',
  ZEN_GARDEN: 'zen-garden',
  INFINITE_ARCHITECTURE: 'infinite-architecture',
  EVENT_HORIZON: 'event-horizon',
  RETRO_FUTURISM: 'retro-futurism',
  OBSIDIAN: 'obsidian',
  VAPORWAVE: 'vaporwave',
  ABYSS: 'abyss',
  ART_NOUVEAU: 'art-nouveau',
  FRACTAL_CONSCIOUSNESS: 'fractal-consciousness',
  // Productivity Collection (7 + variants)
  E_INK: 'e-ink',
  E_INK_SEPIA: 'e-ink-sepia',
  MANUSCRIPT: 'manuscript',
  MANUSCRIPT_LIGHT: 'manuscript-light',
  OLED_MIDNIGHT: 'oled-midnight',
  NORDIC: 'nordic',
  NORDIC_LIGHT: 'nordic-light',
  BLUEPRINT: 'blueprint',
  ROSE_PINE: 'rose-pine',
  ROSE_PINE_DAWN: 'rose-pine-dawn',
  SOLARIZED_DARK: 'solarized-dark',
  SOLARIZED_LIGHT: 'solarized-light',
  // Dynamic & Adaptive Collection (10)
  CIRCADIAN: 'circadian',
  SEASONS: 'seasons',
  LIVING_FOREST: 'living-forest',
  AMBIENT_WEATHER: 'ambient-weather',
  ADAPTIVE_READER: 'adaptive-reader',
  ADAPTIVE_MEDIA: 'adaptive-media',
  KNOWLEDGE_UNIVERSE: 'knowledge-universe',
  FLOW_STATE: 'flow-state',
  DEEP_FOCUS: 'deep-focus',
  AMBIENT_AUDIO: 'ambient-audio',
} as const;

export type BuiltInThemeId = typeof BUILTIN_THEMES[keyof typeof BUILTIN_THEMES];
