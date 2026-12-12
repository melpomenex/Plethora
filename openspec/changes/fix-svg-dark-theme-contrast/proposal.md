## Why
Transparent SVG artwork often uses dark labels or strokes that disappear against the conversation in dark mode.

## What Changes
- Give standalone SVGs a neutral light artboard in dark mode, inline and expanded, without changing authored fills or strokes.
- Preserve the existing light-theme rendering, exported SVG, and specialized and interactive renderers.
- Ask models to use an explicit dark background behind light marks.

## Impact
Shared SVG figures on conversational surfaces; no settings or data migration.
