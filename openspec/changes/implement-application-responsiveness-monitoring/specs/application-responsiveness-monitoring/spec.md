## ADDED Requirements

### Requirement: Frontend heartbeat and independent OS-thread watchdog
The frontend SHALL emit lightweight periodic heartbeats containing monotonic timestamp, session ID, active view, document/media type, and main-thread lag, and a dedicated Rust OS thread SHALL monitor heartbeat freshness independently of the WebView and Tokio executor.

#### Scenario: Sustained frontend hang detected without frontend cooperation
- **WHEN** the frontend main thread freezes and stops sending heartbeats for >= 5 seconds while the application is active and not suspended
- **THEN** the watchdog classifies a suspected hang at 5s and a sustained hang at 15s, captures available backend state, and persists an incident without waiting for the frontend

#### Scenario: System sleep or window minimization does not trigger false hang
- **WHEN** the application is suspended, minimized, or experiences a system sleep clock jump
- **THEN** the watchdog suppresses hang classification and records no false hang incident

### Requirement: Backend runtime responsiveness probing
The watchdog SHALL periodically probe the Tokio async executor and track scheduling delay without acquiring application database or UI locks.

#### Scenario: Async executor starvation detected
- **WHEN** the Tokio runtime fails to schedule the watchdog's lightweight probe within the responsiveness threshold
- **THEN** the watchdog records a backend responsiveness degradation event with uncertainty metadata rather than claiming a confirmed deadlock

### Requirement: Feature-detected JavaScript responsiveness monitoring
The frontend SHALL measure event-loop delay, animation-frame jitter, and Long Tasks using feature detection so unsupported WebViews degrade gracefully without errors.

#### Scenario: WebView lacks PerformanceObserver longtask support
- **WHEN** Plethora runs in a WebView that does not support `longtask` entries
- **THEN** the JS responsiveness monitor falls back to timer/RAF lag measurement without throwing exceptions
