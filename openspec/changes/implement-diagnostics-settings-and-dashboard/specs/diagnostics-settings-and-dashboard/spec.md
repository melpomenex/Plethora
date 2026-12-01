## ADDED Requirements

### Requirement: Native Diagnostics settings page with progressive disclosure
Plethora SHALL expose a Diagnostics section in Settings (`SettingsTab.Diagnostics`) registered in `settingsSearchCatalog.ts` and `settingsSearchCoverage.ts`, presenting health status with non-color indicators, logging mode/level controls, investigation presets, storage management, and bundle export.

#### Scenario: Settings search locates Diagnostics controls
- **WHEN** a user searches Settings for "diagnostics", "investigation", or "export bundle"
- **THEN** the settings search results resolve to the corresponding `SettingsSearchTarget` in Diagnostics

### Requirement: Virtualized paginated live log viewer
The live log viewer SHALL support search, severity/subsystem/time/session/correlation-ID filtering, pause/resume, jump-to-latest, metadata expansion, copy, and filtered export using batched updates and paginated backend queries without loading multi-megabyte logs into memory.

#### Scenario: High event volume does not freeze the log viewer
- **WHEN** hundreds of diagnostic events arrive while the live log viewer is open
- **THEN** updates are batched and virtualized without per-event React re-renders

### Requirement: Performance dashboard with time ranges and pause-when-hidden
The performance dashboard SHALL display CPU, RAM, GPU/VRAM (or `unavailable`), frontend/backend responsiveness, IPC/DB latency, active tasks, warnings/errors, and incidents across 1m, 5m, 15m, and session ranges, pausing chart updates when hidden.

#### Scenario: Dashboard hidden pauses rendering overhead
- **WHEN** the performance dashboard modal is closed or hidden
- **THEN** periodic UI polling and chart re-renders stop immediately
