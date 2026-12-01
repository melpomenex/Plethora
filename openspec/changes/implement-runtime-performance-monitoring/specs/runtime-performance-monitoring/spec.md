## ADDED Requirements

### Requirement: Bounded runtime and graphics metrics collection
The diagnostics system SHALL collect process, system, and graphics metrics at bounded intervals into fixed-capacity ring buffers and SHALL report unsupported metrics as `unavailable` rather than `0`.

#### Scenario: Unsupported GPU metrics on non-NVIDIA or sandboxed systems
- **WHEN** GPU utilization or VRAM metrics are unavailable on the current platform or driver
- **THEN** the metrics snapshot marks those fields `unavailable` with a reason and never reports `0` as a measured value

### Requirement: Centralized background task observability
The backend SHALL provide a `BackgroundTaskRegistry` tracking substantial jobs across `queued`, `running`, `waiting_network`, `waiting_database`, `waiting_resource`, `cancelling`, `completed`, `failed`, and `timed_out` states with queue and execution durations.

#### Scenario: Background job transitions through lifecycle states
- **WHEN** a transcription or embedding job is queued, starts running, waits on database, and completes
- **THEN** the registry exposes accurate state, queue duration, execution duration, and correlation ID

### Requirement: Centralized IPC and SQLite observability
The frontend `invokeCommand` wrapper and backend database layer SHALL record operation category, correlation ID, duration, and slow-operation threshold breaches without logging raw IPC payloads or SQL parameter values by default.

#### Scenario: Slow IPC or database operation exceeds threshold
- **WHEN** an IPC call or SQLite operation exceeds the configured slow threshold
- **THEN** a sanitized diagnostic event is emitted with command/operation name and duration while raw arguments remain excluded
