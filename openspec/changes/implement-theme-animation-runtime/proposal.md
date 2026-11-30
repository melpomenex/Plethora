## Why

Plethora's existing `ambient/renderer` supports single-layer WebGL2 fragment shaders and Canvas2D particle loops, but flagship immersive themes (Retro Futurism with perspective-aligned animated CRT screens, Abyss with multi-depth swimming jellyfish/caustics/marine particles, Dark Academia with candle flicker and dust motes, Neural Terminal with flowing network signals and telemetry, Event Horizon with layered stars/nebulae, Living Forest with drifting mist/leaves/fireflies) require a composable layered scene runtime with independent layers, masked regions, deterministic seeded rendering, and strict lifecycle/power hygiene.

## What Changes

- Extend `ambient/renderer` with a **Layered Scene Runtime** (`LayeredSceneRenderer`) supporting independent layers: static base artwork, distant environmental effects, intermediate animated objects, foreground atmospheric particles, and lighting overlays.
- Add perspective/quad-masked viewport regions (`MaskedViewportLayer`) for embedding live procedural CRT animations (oscilloscope, radar sweep, terminal log, wireframe polyhedron, scientific telemetry) aligned to Retro Futurism's artwork.
- Add WebGL2 shaders and Canvas2D procedural scenes for all new immersive and dynamic themes, with deterministic seeded PRNG (`t` parameter / seed) for visual regression testing and static single-frame rendering under reduced motion.
- Enforce full lifecycle hygiene: pause on hidden/minimized/unfocused/suspended, zero duplicate loops, clean resource disposal on theme switch, and WebGL context-loss recovery.

## Capabilities

### Modified Capabilities
- `gpu-theme-rendering` extends the renderer abstraction to support layered scene composition, masked procedural viewports, and deterministic time/seed inputs for testing.

## Impact

- **Application**: `src/components/common/ambient/renderer/`, `src/components/common/ThemeBackdrop.tsx`.
- **Performance**: Compositor-friendly layers, capped FPS/resolution/particles via `qualityPolicy.ts`, zero React re-renders per frame.
- **Accessibility**: Immediate static single-frame fallback for `prefers-reduced-motion` and `animationsEnabled === false`, with photosensitive flash guards.
