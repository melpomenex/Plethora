## ADDED Requirements

### Requirement: Modality-aware active learning time accounting
Plethora SHALL distinguish active learning time, paused time, inactive time, background media listening time, and wall-clock elapsed time using monotonic clocks for durations and UTC timestamps for durable records, accounting for playback speed and unique content coverage in media and legitimate background listening for podcasts and audiobooks.

#### Scenario: Video watched at 2x speed
- **WHEN** a user watches 10 minutes of video continuously at 2.0x playback speed
- **THEN** active viewing time is recorded as approximately 5 minutes and content duration covered is recorded as approximately 10 minutes

#### Scenario: Background audiobook listening continues when unfocused
- **WHEN** an audiobook is actively playing while the application window is unfocused
- **THEN** the playback interval continues to be counted as background audio learning time

### Requirement: Overlap-safe total learning time attribution
Plethora SHALL merge overlapping activity intervals when computing total active learning time so concurrent activities do not artificially inflate total learning time, while preserving per-modality durations.

#### Scenario: Concurrent audiobook listening and flashcard review
- **WHEN** a user listens to an audiobook from 10:00 to 10:15 while reviewing flashcards from 10:05 to 10:15
- **THEN** total active learning time for that window is 15 minutes, while audiobook time is 15 minutes and flashcard review time is 10 minutes
