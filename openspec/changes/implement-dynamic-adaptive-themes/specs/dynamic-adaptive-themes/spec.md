## ADDED Requirements

### Requirement: Composable dynamic modifiers and deterministic precedence
The system SHALL evaluate dynamic theme modifiers (`circadian`, `seasons`, `ambient-weather`, `adaptive-reader`, `adaptive-media`, `flow-state`, `deep-focus`, `ambient-audio`) via a pure modifier pipeline with deterministic precedence where explicit user overrides take highest priority.

#### Scenario: Explicit override takes precedence over circadian schedule
- **WHEN** Circadian scheduling is active and the user manually pins a theme or enters Deep Focus
- **THEN** the explicit override or Deep Focus appearance takes precedence without flickering

#### Scenario: Ambient Weather requires explicit opt-in and works offline
- **WHEN** `ambientWeather.enabled` is false (default) or the device is offline
- **THEN** zero external weather network requests are made and the theme falls back cleanly

#### Scenario: Adaptive Reader reuses OKLCH palette extraction with locking
- **WHEN** a document with cover artwork opens while `adaptive-reader` is active
- **THEN** `imageThemeExtractor` derives a contrast-corrected palette, caches it by document id, and respects palette lock
