# Design: Theme Studio

## State Management (`useThemeStudioState.ts`)
Pure reducer managing:
- `draft: Theme` (deep-cloned from base or current theme)
- `past: Theme[]`, `future: Theme[]` (bounded undo/redo stack, max 50 entries)
- `initialTheme: Theme` (for per-property reset & full reset)
- `activePreviewSurface: StudioPreviewSurface` (`dashboard` | `library` | `epub` | `pdf` | `flashcard` | `scroll` | `study` | `study-plans` | `knowledge-graph` | `smart-feeds` | `media-player`)

## Non-Destructive Preview
Editing in Theme Studio updates the live preview via `ThemeContext.previewCustomTheme(draft)` (or scoped CSS variables inside the preview stage + optional live backdrop toggle) without mutating `plethora-last-theme` or `plethora-custom-themes` until the user clicks **Apply** or **Save as New Theme**. **Cancel** restores the previous committed theme.
