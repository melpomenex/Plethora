# Design: Theme Performance Governor & Ambient Soundscapes

## Quality Modes (`qualityPolicy.ts`)
- `off`: `fps: 0`, all decorative animations disabled.
- `battery-saver`: `fps: 0` (static poster/frame) or ultra-low 10 fps CSS-only; `backdropBlur: false`.
- `low`: `fps: 15`, `renderScale: 0.5`, `densityScale: 0.4`.
- `balanced`: `fps: 30`, `renderScale: 0.75`, `densityScale: 0.75`.
- `high`: `fps: 60` (desktop AC), `renderScale: 1.0`, `densityScale: 1.0`.
- `ultra`: `fps: 60`, `renderScale: 1.0`, `densityScale: 1.25`.
- `auto`: existing device/battery/mobile capability policy + adaptive step-down on sustained frame overshoot.

## Soundscape Engine (`src/themes/soundscapes/soundscapeEngine.ts`)
- Disabled by default (`soundscapeEnabled: false`, `soundscapeVolume: 0.25`).
- Uses pure local Web Audio API noise/filter synthesis (brown/pink noise, filtered resonances) — zero external streaming, zero large audio binary bloat.
- Subscribes to playback/TTS active state and automatically pauses or ducks when speech/media plays.
