## Tasks

- [x] 1.1 Extend `Theme`, `ThemeTypography`, `ThemeEffects`, and add `ThemeMaterials`, `ThemeReaderOverrides`, `ThemeCategory`, and `ThemeSchemaVersion` in `src/types/theme.ts`.
- [x] 1.2 Add theme normalization/migration helper (`normalizeThemeSchema`) and contrast verification/correction helpers in `src/themes/themeSchema.ts` and `src/themes/resolveThemeAppearance.ts`.
- [x] 1.3 Update `applyThemeToDOM` in `src/contexts/ThemeContext.tsx` to emit `--theme-heading-font`, `--theme-reader-font`, `--theme-panel-opacity`, `--theme-backdrop-blur`, `--theme-accent-glow`, `--theme-surface-texture`, and `--theme-chart-monochrome`.
- [x] 1.4 Add unit tests for schema migration, material/typography token resolution, and WCAG AA contrast correction (`src/themes/__tests__/themeSchema.test.ts`).
