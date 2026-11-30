## Why

Plethora runs across desktop (Linux WebKitGTK, Windows WebView2, macOS WKWebView) and mobile (Android WebView, iOS WebKit) devices with widely varying GPU, memory, and battery profiles. Users need explicit **Performance Governor** quality presets (`off`, `battery-saver`, `low`, `balanced`, `high`, `ultra`, `auto`), configurable FPS/scale/particle limits, reduced backdrop-blur controls, and optional non-intrusive ambient soundscapes that never interfere with TTS, audiobooks, or podcasts.

## What Changes

- Extend `qualityPolicy.ts` and `settingsStore.ts` with Performance Governor settings:
  - `themeQualityPreset`: `"off" | "battery-saver" | "low" | "balanced" | "high" | "ultra" | "auto"`
  - `themeMaxFps`: `15 | 24 | 30 | 60` (or auto)
  - `themeRenderScale`: `0.5 | 0.75 | 1.0` (or auto)
  - `themeBackdropBlurEnabled`: boolean (with WebKitGTK/mobile capability check)
- Expose Performance Governor controls in Appearance settings (`ThemePicker.tsx` / `SettingsPage.tsx`) and register all new settings in `settingsSearchCatalog.ts` and `settingsSearchCoverage.ts`.
- Add optional modular **Ambient Soundscape Engine** (`src/themes/soundscapes/`) using local Web Audio procedural synthesis (rain, fireplace, underwater, cosmic drone, forest wind, terminal hum), disabled by default, with independent volume control and automatic ducking/pausing when TTS, audiobooks, podcasts, or video playback are active.

## Capabilities

### New Capabilities
- `theme-performance-governor` covers the 7 quality modes, capability detection, adaptive frame-time degradation, backdrop-blur gating, and modular ambient soundscape ducking.

### Modified Capabilities
- `gpu-theme-rendering` integrates the Performance Governor preset and FPS/scale overrides into `resolveQuality`.

## Impact

- **Application**: `src/components/common/ambient/renderer/qualityPolicy.ts`, `src/stores/settingsStore.ts`, `src/components/settings/SettingsPage.tsx`, `src/components/settings/search/settingsSearchCatalog.ts`, `src/components/settings/search/settingsSearchCoverage.ts`, `src/themes/soundscapes/`.
