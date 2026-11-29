## Purpose

Give learners session controls without taking space or focus away from their learning material.

## ADDED Requirements

### Requirement: One guided session entry and control path
The Dashboard SHALL present a single primary session experience. The app SHALL expose live block and total time, policy, progress, next work, pause, budget adjustment and exit controls on relevant surfaces. Timing policy SHALL default by profile and be overridable.

#### Scenario: Guided block allocation is reached
- **WHEN** time reaches a Guided boundary
- **THEN** the learner can continue, extend, pause or transition with one persistent and accessible status indication.

### Requirement: Truthful summary
A session summary SHALL distinguish completed material evidence from partial, skipped, postponed and unstarted blocks and report measured active time and committed review progress.

#### Scenario: An unfinished source is checkpointed
- **WHEN** a timed block ends before source completion
- **THEN** the summary records partial progress and the runtime emits no synthetic source completion.
