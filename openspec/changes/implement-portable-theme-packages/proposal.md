## Why

Users need to browse Plethora's expanded theme ecosystem in a rich local **Theme Gallery** (organized into Immersive, Animated, Productivity, Minimal, Dynamic, Adaptive, Custom, Imported, and Favorites) and safely export, share, preview, and import complete **Portable Theme Packages** (`.plethora-theme.json` / `.plethora-theme.zip`) with bundled local assets and strict security validation against untrusted input.

## What Changes

- Upgrade `ThemeGallery.tsx` with collections, search, filtering, sorting, favorites, recently used, resource-intensity indicators, animation indicators, preview/apply/duplicate/favorite actions, and viewport-aware preview rendering (never running 20 animations simultaneously).
- Extend `src/themes/themePortability.ts` with a versioned Portable Theme Package format (`schemaVersion: 2`), export/import of complete packages (including safe embedded local assets up to bounded limits), schema migration, missing-asset recovery, and preview-before-apply.
- Enforce strict security validation on imported packages: allowlisted declarative animation IDs, CSS injection sanitization (blocking `@import`, `url(http...)`, `expression()`, `javascript:`, `<script>`), SVG sanitization (blocking `<script>`, `onload=`, `foreignObject`, external `<use href>`), path-traversal rejection, and size/asset-count limits.

## Capabilities

### New Capabilities
- `portable-theme-packages` covers the versioned theme package schema, import/export, security validation, and local Theme Gallery collections.

## Impact

- **Application**: `src/themes/themePortability.ts`, `src/components/settings/ThemeGallery.tsx`, `src/contexts/ThemeContext.tsx`.
- **Security**: Rejects arbitrary JS, unsafe CSS, malicious SVGs, remote URLs, path traversal, and oversized payloads.
