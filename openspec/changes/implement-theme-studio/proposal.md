## Why

Plethora's existing `ThemeCustomizer.tsx` only edits raw hex colors without typography, materials, geometry, animation, reader overrides, dynamic modifiers, undo/redo, contrast warnings, or multi-view live preview. A full **Theme Studio** integrated into Appearance settings enables users to visually design, customize, preview across real Plethora surfaces, duplicate, and save themes without editing JSON.

## What Changes

- Replace/upgrade `ThemeCustomizer.tsx` with a lazy-loaded **Theme Studio** (`src/components/settings/ThemeStudio.tsx` + `src/components/settings/studio/`) supporting:
  - Controls for Colors, Materials (texture, opacity, blur), Typography (UI, heading, reader, size/line-height), Geometry (radius, shadows), Background (image, animated image, procedural scene), Animation (toggle, speed, intensity, quality), Effects (glow, parallax), Layout appearance, Reader overrides, and Dynamic behavior modifiers.
  - Undo/redo stack, reset all, reset individual property, duplicate built-in/custom theme, custom name/description, light/dark variant toggle, palette extraction from artwork, thumbnail generation, live WCAG contrast warnings, searchable studio controls, and advanced controls collapsed by default.
  - Live multi-surface preview tabs (Dashboard, Library, EPUB Reader, PDF Reader, Flashcard Review, Scroll Mode, Study Mode, Study Plans, Knowledge Graph, Smart Feeds, Media Player) without committing globally until Apply / Save as New Theme.
  - Full keyboard accessibility and screen-reader labels.

## Capabilities

### New Capabilities
- `theme-studio` defines the Theme Studio editing state, undo/redo, contrast warnings, multi-view live preview, and non-destructive preview/apply/save lifecycle.

## Impact

- **Application**: `src/components/settings/ThemeStudio.tsx`, `src/components/settings/studio/`, `src/components/settings/ThemePicker.tsx`.
- **Bundle**: Lazy-loaded via `React.lazy` so entry chunk size is unaffected.
