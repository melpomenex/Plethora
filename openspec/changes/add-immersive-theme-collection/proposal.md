## Why

Plethora needs a flagship collection of twelve deeply crafted, visually immersive themes—Dark Academia, Neural Terminal, Liquid Glass, Zen Garden, Infinite Architecture, Event Horizon, Retro Futurism, Obsidian, Vaporwave, Abyss, Art Nouveau, and Fractal Consciousness—that transform the application into a personalized learning environment with original artwork, typography, surface materials, and layered animations, while remaining readable and WCAG AA accessible.

## What Changes

- Implement all 12 immersive themes in `src/themes/collections/immersive.ts` and register them in `src/themes/builtin.ts`.
- Create original bundled SVG/procedural artwork and static fallback posters in `public/theme-assets/immersive/` (zero external hotlinks, zero watermarks, compact SVG/procedural footprint).
- Wire each theme to its dedicated layered animation or WebGL2/Canvas2D effect in `EFFECT_REGISTRY`, including perspective-aligned animated CRT screens for Retro Futurism and multi-layer swimming jellyfish/caustics for Abyss.
- Upgrade `liquid-glass` to align with the iridescent glass specification (`#17172C`, `#454773`, `#8389D9`, `#CDA5E9`, `#A9E4F5`) with controlled backdrop blur and an opaque fallback.

## Capabilities

### New Capabilities
- `immersive-theme-collection` defines the 12 immersive themes, their semantic palettes, typography, surface materials, bundled artwork, and animated/static rendering contracts.

## Impact

- **Application**: `src/themes/collections/immersive.ts`, `src/themes/builtin.ts`, `public/theme-assets/immersive/`, `src/components/common/ambient/renderer/`.
- **Accessibility**: All 12 themes pass WCAG AA contrast checks for foreground, surface, and reader tokens, and provide static fallbacks when reduced motion is enabled.
