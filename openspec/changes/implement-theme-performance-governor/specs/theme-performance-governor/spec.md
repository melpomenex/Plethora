## ADDED Requirements

### Requirement: Configurable Performance Governor with seven quality modes
The system SHALL provide a Performance Governor supporting `off`, `battery-saver`, `low`, `balanced`, `high`, `ultra`, and `auto` modes, configurable FPS/scale/blur limits, and graceful degradation when WebGL2 or backdrop-filter is unsupported.

#### Scenario: Off and Battery Saver modes stop decorative animation loops
- **WHEN** the user selects `off` or `battery-saver` in Appearance settings
- **THEN** `resolveQuality` returns `fps: 0` (static) and `ThemeBackdrop` schedules zero RAF frames

### Requirement: Optional local ambient soundscapes with media ducking
The system SHALL keep ambient soundscapes disabled by default, synthesize audio locally without network requests, and automatically pause or duck when TTS, audiobooks, podcasts, or video playback are active.

#### Scenario: Soundscape ducks during TTS or media playback
- **WHEN** ambient soundscape is enabled by the user and TTS or an audiobook begins playing
- **THEN** the soundscape gain ducks or pauses without interrupting primary audio
