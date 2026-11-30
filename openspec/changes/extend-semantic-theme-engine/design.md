# Design: Extend Semantic Theme Engine

## Architecture
Extend `src/types/theme.ts` in place rather than creating a parallel theme object. All new properties on `Theme` are optional so every existing built-in and user-created theme remains valid without modification.

### Schema Extensions (`Theme` v2)
- `schemaVersion?: number` (defaults to `1` for legacy themes, `2` for extended themes).
- `category?: "immersive" | "productivity" | "dynamic" | "minimal" | "custom" | "imported"`.
- `materials?: ThemeMaterials`:
  - `texture?: "none" | "parchment" | "marble" | "paper" | "scanline" | "grid" | "botanical" | "brushed-metal" | "glass"`
  - `panelOpacity?: number` (0.35–1.0)
  - `backdropBlur?: number` (0–32 px)
  - `borderStyle?: "solid" | "ornate" | "technical" | "glow" | "minimal"`
  - `accentGlow?: string`
- `typography`: add optional `headingFontFamily?: string` and `readerFontFamily?: string`.
- `reader?: ThemeReaderOverrides`: optional `background`, `text`, `fontFamily`, `selectionBackground`, `annotationAccent`.
- `soundscape?: { id: string; defaultVolume?: number }`.

### CSS Custom Properties & Fallback
`applyThemeToDOM` and `resolveThemeAppearance` emit:
- `--theme-heading-font`, `--theme-reader-font`
- `--theme-panel-opacity`, `--theme-backdrop-blur`
- `--theme-accent-glow`, `--theme-surface-texture`
- When `backdrop-filter` is unsupported or disabled by the Performance Governor, `--theme-panel-opacity` clamps to opaque fallback (`>= 0.92`) so text remains legible.

### Accessibility & Contrast
`ensureThemeContrast` in `src/themes/color.ts` verifies primary foreground/background, onSurface/surface, and reader tokens against WCAG AA (4.5:1 normal text, 3:1 large/UI) and provides non-destructive contrast warnings and auto-correction helpers.

### Platform Compatibility
All emitted CSS values remain hex/rgb/rgba/px/rem—no `oklch()` or `color-mix()` in CSS output (per `src/themes/color.ts` WebKitGTK/WebView2/WKWebView policy).
