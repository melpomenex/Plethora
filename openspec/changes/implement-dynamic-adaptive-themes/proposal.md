## Why

Plethora should adapt to the user's reading, media, schedule, environment, and focus sessions without forcing manual theme switching. Implementing dynamic themes as both standalone selectable themes and composable theme modifiers allows users to combine dynamic behaviors (Circadian, Seasons, Ambient Weather, Adaptive Reader, Adaptive Media, Flow State, Deep Focus, Ambient Audio) with any base theme, with predictable precedence and zero flickering.

## What Changes

- Implement the 9 dynamic/adaptive themes (`circadian`, `seasons`, `living-forest`, `ambient-weather`, `adaptive-reader`, `adaptive-media`, `flow-state`, `deep-focus`, `ambient-audio`; `knowledge-universe` is specified in its own coordinated change).
- Build a composable **Dynamic Theme Modifier & Precedence Engine** (`src/themes/dynamic/`) supporting:
  - **Circadian**: Morning/Midday/Evening/Night schedules, configurable times, system light/dark, offline solar/schedule calculation, manual override.
  - **Seasons**: Spring/Summer/Autumn/Winter with hemisphere selection and manual override.
  - **Living Forest**: Animated forest scene (vegetation sway, mist, leaves, rain, sunbeams, night fireflies synced with time of day).
  - **Ambient Weather**: Explicit opt-in, manual location, Open-Meteo (free, no-key, disclosed) with caching and offline fallback, no intense lightning flashes.
  - **Adaptive Reader**: Reuses `imageThemeExtractor.ts` on opened book/document covers with palette lock, caching, and contrast correction.
  - **Adaptive Media**: Extracts palette from audiobook/podcast/video artwork without continuous video frame sampling.
  - **Flow State & Deep Focus**: Explicit focus-session integration that reduces peripheral distractions and restores on exit.
  - **Ambient Audio**: Local Web Audio `AnalyserNode` on Plethora media playback only (no mic, no system audio capture, no beat flashing, static fallback).
- Add contextual scheduling & view-based overrides with deterministic precedence (explicit user override > active focus session > view/media/reader override > schedule > base theme).

## Capabilities

### New Capabilities
- `dynamic-adaptive-themes` covers the dynamic modifier pipeline, contextual scheduling, precedence rules, and the nine dynamic/adaptive themes.

## Impact

- **Application**: `src/themes/dynamic/`, `src/themes/collections/dynamic.ts`, `src/contexts/ThemeContext.tsx`, `src/stores/settingsStore.ts`.
- **Privacy**: No mandatory geolocation, no mic capture, no external image uploads, explicit opt-in and provider disclosure for weather.
