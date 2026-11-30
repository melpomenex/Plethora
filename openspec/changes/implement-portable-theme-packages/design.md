# Design: Portable Theme Packages & Theme Gallery

## Package Format (`schemaVersion: 2`)
```json
{
  "schemaVersion": 2,
  "format": "plethora-theme-package",
  "theme": { "...": "Theme v2 object" },
  "assets": [
    { "id": "poster", "mime": "image/webp|image/png|image/svg+xml", "dataUrl": "...", "bytes": 12345 }
  ]
}
```
Legacy v1 JSON exports (`Theme` object directly) continue to be accepted and migrated automatically.

## Security Boundaries
- Max package JSON size: 4 MB; max single asset: 2 MB; max asset count: 8.
- Path/ID validation: rejects `..`, `/`, `\`, null bytes, and external schemes (`http:`, `https:`, `file:`, `//`, `javascript:`, `vbscript:`).
- `customCSS` sanitization: strips/rejects `@import`, `expression(`, `javascript:`, `behavior:`, `-moz-binding`, and external `url(...)`.
- SVG asset sanitization: strips `<script>`, event handlers (`on*`), `<foreignObject>`, and external `href`/`xlink:href`.
- Animation effects: only allowlisted `EFFECT_REGISTRY` IDs or declarative layered presets are permitted.

## Theme Gallery Collections
- Tabs/pills: `All`, `Immersive`, `Animated`, `Productivity`, `Minimal`, `Dynamic`, `Adaptive`, `Custom`, `Imported`, `Favorites`.
- Favorites & recently used persisted in `localStorage` (`plethora-theme-favorites`, `plethora-theme-recent`).
- Animated card previews only run on hover/focus of that single card, never all cards at once.
