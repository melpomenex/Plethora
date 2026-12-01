## ADDED Requirements

### Requirement: Durable guided learning session persistence
Plethora SHALL durably persist dashboard-configured guided learning sessions and all individual session activities in SQLite, including the configuration snapshot active when the session was created, planned and actual durations, pause and inactivity accounting, lifecycle states (`planned`, `in_progress`, `paused`, `completed`, `ended_early`, `interrupted`, `abandoned`), completion reasons, and activity-specific outcomes.

#### Scenario: Completed session survives restart and summary dismissal
- **WHEN** a user completes a 30-minute guided learning session (8m34s first activity, 12m51s flashcard review with 6 cards reviewed, 8m35s final activity) and clicks "Done" on the completion summary
- **THEN** the session and all three activities remain persisted in SQLite with their exact durations, card count, completion reasons, and configuration snapshot across application restarts

#### Scenario: Historical session configuration is immutable
- **WHEN** a user modifies their guided session preset or time limits after completing a session
- **THEN** previously persisted sessions retain the configuration snapshot that was active when they were created

### Requirement: Crash-safe checkpointing and interrupted session recovery
Plethora SHALL persist periodic checkpoints during ongoing guided sessions and distinguish intentional early termination (`ended_early` / `abandoned`) from unexpected application closure (`interrupted`), allowing recovery without double-counting previously recorded activity.

#### Scenario: Unexpected closure marks session interrupted for safe recovery
- **WHEN** the application terminates unexpectedly while a guided session is `in_progress` with 10 minutes already checkpointed
- **THEN** on next startup the session is recoverable from its last checkpoint without double-counting the 10 minutes or previously completed activities
