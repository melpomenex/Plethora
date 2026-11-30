## ADDED Requirements

### Requirement: Extended Theme v2 schema with backward compatibility
The system SHALL extend `Theme` with optional `schemaVersion`, `category`, `materials`, `reader`, `soundscape`, `dynamicModifiers`, `performance`, and `accessibility` fields, and SHALL normalize legacy v1 themes without data loss.

#### Scenario: Legacy custom theme loads unchanged
- **WHEN** a user has a v1 custom theme stored in `localStorage` without `schemaVersion` or `materials`
- **THEN** the theme engine normalizes it with safe defaults and applies all existing colors, typography, spacing, radius, shadows, and `customCSS`

### Requirement: Semantic surface material and typography CSS variables
The theme engine SHALL emit CSS custom properties for heading font, reader font, panel opacity, backdrop blur, accent glow, and surface texture, using cross-platform hex/rgb/px values compatible with WebKitGTK, WebView2, WKWebView, and Android WebView.

#### Scenario: Theme with heading and reader fonts applies distinct typography
- **WHEN** a theme specifies `typography.headingFontFamily` and `typography.readerFontFamily`
- **THEN** `--theme-heading-font` and `--theme-reader-font` are set on `:root` and inherited by headings and reader surfaces

### Requirement: Contrast-aware token verification
The theme engine SHALL provide deterministic WCAG AA contrast verification and correction for foreground/background, surface/onSurface, and reader text pairs.

#### Scenario: Low-contrast foreground is detected and corrected
- **WHEN** `ensureThemeContrast` evaluates a theme with a foreground/background contrast ratio below 4.5:1
- **THEN** it reports the contrast deficit and can adjust the foreground lightness in OKLCH space until ratio >= 4.5:1 is achieved
