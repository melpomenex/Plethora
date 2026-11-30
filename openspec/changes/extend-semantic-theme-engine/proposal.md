## Why

Plethora's existing `Theme` schema (`src/types/theme.ts`) models Material 3 colors, basic typography, spacing, radius, shadows, `PaperMaterial`, and `effects` (`backgroundAnimation`, `ambientPaletteId`, `backgroundImage`, `imageAnimation`), but lacks first-class declarative fields for surface materials (panel opacity, backdrop blur, surface texture, border styling, accent glows), extended typography (heading font, reader font, line-height/measure), layered scene definitions, dynamic modifiers, theme category/collection metadata, and WCAG AA contrast-correction guarantees. Extending the existing schema and DOM injection pipeline preserves all 175+ built-in and user-created themes without introducing a parallel engine.

## What Changes

- Extend `Theme` in `src/types/theme.ts` with optional backward-compatible fields: `schemaVersion`, `category`, `materials` (surface texture, panelOpacity, backdropBlur, borderStyle, accentGlow), `typography` extensions (`headingFontFamily`, `readerFontFamily`), `reader` appearance overrides, `scene` (declarative layered scene spec), `dynamicModifiers`, `soundscape`, `performance` hints, and `accessibility` metadata.
- Enhance `resolveThemeAppearance.ts` and `ThemeContext.tsx` (`applyThemeToDOM`) to emit CSS custom properties for surface opacity, backdrop blur (with WebKitGTK/mobile fallbacks), heading/reader fonts, accent glow, and border styling, while preserving existing `--color-*` and Material 3 role derivation.
- Add automatic WCAG AA contrast verification and correction helpers for foreground/surface/reader pairs, plus schema migration for legacy custom themes (`schemaVersion: 1` -> `2`).
- Preserve all existing user-created themes in `localStorage` (`plethora-custom-themes`) and `plethora-last-theme`.

## Capabilities

### New Capabilities
- `semantic-theme-engine` covers the extended `Theme` v2 schema, CSS variable injection, material/typography/reader token resolution, contrast-aware token correction, and legacy theme migration.

## Impact

- **Application**: `src/types/theme.ts`, `src/themes/resolveThemeAppearance.ts`, `src/themes/useAppliedAppearance.ts`, `src/contexts/ThemeContext.tsx`, `src/themes/color.ts`, `src/index.css`.
- **Compatibility**: Cross-platform WebView CSS fallbacks (WebKitGTK, WebView2, WKWebView, Android WebView) when `backdrop-filter` or advanced CSS features are unavailable or disabled.
- **Migration**: Existing custom themes without `schemaVersion` or new optional fields continue to load and render identically.
