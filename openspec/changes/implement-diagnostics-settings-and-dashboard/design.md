## Context

`SettingsPage.tsx` lazy-loads section components and uses `SettingsSection`, `SettingsRow`, `SettingsSearchTarget`, and `settingsSections.ts`. Recharts is already bundled and used in 6 analytics/health components.

## Goals / Non-Goals

- **Goals**:
  - Progressive disclosure: top-level health summary + simple Mode selector + "Start Investigation" + "Export Diagnostic Bundle", with expandable/modal tools for Live Logs, Performance Dashboard, Subsystem Levels, Incidents, and Storage.
  - Batched log streaming via Tauri events or 250ms polling of `diagnostics_query_events` (paginated cursor) so opening the log viewer never freezes the UI.
  - Non-color health indicators (icon + text status badge: `Healthy`, `Degraded`, `Unresponsive`, `Unavailable`).
- **Non-Goals**:
  - Replacing `AIDiagnosticsModal.tsx` (link to or complement it cleanly).

## Platform Considerations

- Responsive layout works on desktop and mobile viewports; desktop-only actions ("Open log directory") degrade gracefully on mobile.
