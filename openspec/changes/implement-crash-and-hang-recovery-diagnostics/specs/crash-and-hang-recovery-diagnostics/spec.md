## ADDED Requirements

### Requirement: Session lifecycle tracking and unclean exit classification
The diagnostics system SHALL persist a `SessionRecord` on startup and update it on clean shutdown, distinguishing `clean_shutdown`, `unexpected_termination`, `recorded_panic`, `frontend_fatal_error`, `recorded_hang`, and `unknown_termination` without mislabeling every unclean exit as a crash.

#### Scenario: Previous session ended unexpectedly
- **WHEN** Plethora launches and finds a prior active session without a clean shutdown marker
- **THEN** it classifies the prior session as `unexpected_termination` (or `recorded_hang`/`recorded_panic` if recorded) and surfaces a dismissible recovery notification

### Requirement: Incident recording with pre-incident chronological timeline
Upon detecting a hang, panic, fatal error, or severe degradation, the backend SHALL persist an `IncidentRecord` containing up to 120 seconds of preceding bounded events, active tasks, pending IPC, metrics, and explicit uncertainty metadata.

#### Scenario: Incident captures 120s pre-incident timeline
- **WHEN** a sustained hang is detected after 120 seconds of media and database events
- **THEN** the persisted incident contains a chronological timeline of those preceding sanitized events

### Requirement: Non-repeating previous-session notification
The application SHALL show a dismissible notification on launch when an unacknowledged previous-session incident exists, offering `View incident`, `Export diagnostics`, and `Dismiss`, and SHALL NOT show it again after dismissal.

#### Scenario: User dismisses previous-session notice
- **WHEN** the user clicks `Dismiss` on the previous-session notification
- **THEN** the incident is marked acknowledged and the notification does not reappear on subsequent launches
