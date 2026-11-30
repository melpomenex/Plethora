## Why

Extended reading and flashcard review sessions require distraction-free, high-legibility, low-energy themes. Plethora needs a dedicated seven-theme productivity collection—E-Ink (with sepia variant), Manuscript (aged parchment & light variants), OLED Midnight (true black, battery-conscious), Nordic (light & dark), Blueprint (technical grid), Rosé Pine (dark/moon/dawn), and Solarized (light & dark)—prioritizing reading comfort, zero unnecessary GPU work, and semantic clarity.

## What Changes

- Implement all 7 productivity themes (plus their specified light/dark/sepia variants) in `src/themes/collections/productivity.ts` and register them in `src/themes/builtin.ts`.
- Ensure predominantly static rendering with zero unnecessary animations or GPU activity (especially E-Ink and OLED Midnight).
- Provide subtle paper/grid textures for Manuscript and Blueprint, monochrome chart/graph styling hints for E-Ink, and proper upstream attribution for Rosé Pine (MIT) and Solarized (MIT).

## Capabilities

### New Capabilities
- `productivity-theme-collection` defines the 7 productivity themes, variants, static-first rendering, and reading ergonomics.

## Impact

- **Application**: `src/themes/collections/productivity.ts`, `src/themes/builtin.ts`, `docs/THEME_LICENSES.md`.
- **Performance**: Zero background RAF loops by default; OLED Midnight uses `#000000` primary surfaces.
