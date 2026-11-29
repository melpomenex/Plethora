## Purpose

Run an active-time clock and recoverable transitions within the existing learning session.

## ADDED Requirements

### Requirement: Active time and timing policies
The controller SHALL calculate elapsed and remaining time from a monotonic clock, with separate session and block budgets. It SHALL credit only the active surface, excluding inactivity, breaks, paused time, and unavailable time. Flexible timing is advisory, Guided timing offers a choice at the boundary, and Strict timing stops the block safely. Strict total expiration takes precedence over stage progression.

#### Scenario: Strict total budget expires
- **GIVEN** an active Strict session with another stage pending
- **WHEN** the session reaches its total active budget
- **THEN** the current block is checkpointed as partial, the pending stage remains unstarted, and the session ends.

#### Scenario: Flexible exceeds an estimate
- **WHEN** a Flexible session passes an allocation
- **THEN** active time can continue without forced navigation or expiration prompts.

### Requirement: Serialized transitions and safe recovery
The runtime SHALL guard asynchronous work by current session and activity identity, checkpoint at meaningful boundaries, and restore interrupted sessions paused. Legacy sessions SHALL recover with safe timing defaults. An existing active session SHALL prevent accidental replacement. Examination deadlines and isolation remain authoritative.

#### Scenario: Restart during an activity
- **GIVEN** a persisted session with committed work
- **WHEN** the application reopens
- **THEN** the session is offered for explicit resume without crediting offline time or replaying completed work.
