# Design: Theme Animation Runtime

## Layered Scene Architecture
`LayeredSceneRenderer` implements `ThemeRenderer` (`backend: "canvas2d"` or `"webgl2"`), composing:
1. **Base Layer**: Static SVG/procedural backdrop or WebGL2 shader.
2. **Distant Layer**: Slow-moving nebula, mist, distant silhouettes, or starfield.
3. **Intermediate Layer**: Hero animated elements (Abyss swimming jellyfish with bell contractions & trailing tentacles, Retro Futurism perspective-masked CRT screens, Neural Terminal network graph pulses, Living Forest trees/clouds).
4. **Foreground Atmosphere**: Dust motes, falling leaves, marine snow, or subtle caustics.
5. **Lighting Overlay**: Candlelight warmth, subtle scanline overlay, or vignette.

## Masked CRT Viewports (Retro Futurism)
A declarative array of screen quads (`x, y, width, height, skewX, skewY, mode`) renders inside `CanvasRenderingContext2D` save/transform/clip blocks over the static research-lab artwork:
- `oscilloscope`: Dual-trace phosphor sine/Lissajous waveforms.
- `radar`: Sweeping polar reticle with fading blips.
- `terminal`: Slowly scrolling scientific telemetry lines with blinking cursor.
- `wireframe`: Slowly rotating 3D icosahedron/cube projection.

## Deterministic Testing
All procedural layers accept an optional `fixedTimeMs` / `seed` in `RendererInputs` or `drawFrame(timeMs)` so Playwright visual tests and unit tests can sample frames deterministically.
