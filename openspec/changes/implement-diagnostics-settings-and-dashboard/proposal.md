## Why

Users, developers, and support personnel need a native, accessible, unobtrusive interface inside Plethora Settings to inspect application health, configure diagnostic modes/levels, run guided investigations with presets, view live logs, monitor runtime performance, inspect incident timelines, manage diagnostic storage, and export bundles.

## What Changes

- Add a `Diagnostics` settings tab (`SettingsTab.Diagnostics` in `src/components/settings/settingsSections.ts` and `SettingsPage.tsx`) using progressive disclosure so ordinary learners are not distracted.
- Register all new Diagnostics settings controls and groups in `settingsSearchCatalog.ts` and `settingsSearchCoverage.ts` with search coverage tests.
- Implement the Diagnostics settings panel (`src/components/settings/DiagnosticsSettingsPanel.tsx`) covering:
  - Application health summary (frontend/backend responsiveness, memory usage, active background tasks—never relying exclusively on color).
  - Diagnostic logging controls (Mode: Standard/Enhanced/Investigation, global & per-subsystem levels, explicit restart-required badges where applicable).
  - Investigation workflow with 10 presets (`Application freezes`, `Video playback`, `Audio playback`, `Slow application`, `AI Assistant`, `Study Plans`, `Synchronization`, `Import failures`, `Graphics problems`, `Custom`), duration selector (5/15/30/60 min), countdown, and immediate export on completion.
  - Storage management (usage, retention 24h/7d/14d/30d, max allocation, open log directory, confirmed clear/reset actions).
  - Support actions (preview & export diagnostic bundle with category exclusions, copy system info, copy recent errors).
- Implement:
  - **Performance Dashboard** (`src/components/diagnostics/PerformanceDashboardModal.tsx`) using Recharts with 1m/5m/15m/session ranges, Plethora vs. system distinction, active tasks, recent warnings/errors, incidents, and pause-when-hidden rendering.
  - **Live Log Viewer** (`src/components/diagnostics/LiveLogViewerModal.tsx`) with virtualized/paginated rendering, batched updates, search, severity/subsystem/time/session/correlation-ID filters, pause/resume/jump-to-latest, metadata expansion, copy, and filtered export.
  - **Incident History & Background Tasks & System Info** drawers/modals (`src/components/diagnostics/IncidentHistoryModal.tsx`).

## Capabilities

### New Capabilities
- `diagnostics-settings-and-dashboard`: User-facing Diagnostics settings, investigation workflow, virtualized live log viewer, performance dashboard, and incident timeline viewer.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `establish-unified-diagnostics-infrastructure`, `implement-application-responsiveness-monitoring`, `implement-runtime-performance-monitoring`, `implement-crash-and-hang-recovery-diagnostics`, `implement-diagnostic-bundle-export`
- **Downstream**: `validate-diagnostics-and-observability-end-to-end`

## Performance & Privacy Constraints

- Live log viewer uses batched updates and paginated/virtualized lists; never loads multi-megabyte log files into React state at once.
- Performance dashboard pauses chart updates when hidden/closed.
- Keyboard navigation, ARIA labels, high-contrast theme compatibility, and reduced-motion support are required.

## Acceptance Criteria

- Diagnostics tab renders natively in Settings with full `settingsSearchCatalog.ts` & `settingsSearchCoverage.ts` coverage.
- Investigation presets configure target subsystems, auto-expire, and support export.
- Live log viewer filters and virtualizes events without UI lag.
- Performance dashboard renders CPU/RAM/GPU(or unavailable)/responsiveness/IPC/DB charts and pauses when hidden.
