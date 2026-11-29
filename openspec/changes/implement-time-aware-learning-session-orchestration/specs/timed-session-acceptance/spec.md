## Purpose

Verify the timing, evidence, navigation, recovery and platform contracts of guided learning sessions.

## ADDED Requirements

### Requirement: Integrated guided session verification
Automated verification SHALL exercise Strict review to incremental work, Flexible overtime, Guided handoff, early exhaustion, total expiration, owned media and reader checkpoints, pause, recovery, and empty work. Regression verification SHALL cover existing scheduler and queue behavior, exam isolation, and scoped playback. Availability and coverage of platform validation SHALL be recorded.

#### Scenario: Timed workflow regression test
- **WHEN** a deterministic test advances the clock through starting, timing out, transitioning and completing a session
- **THEN** it verifies both state and surface side effects, including exclusion of duplicate transitions and unreviewed cards.
