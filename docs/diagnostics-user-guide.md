# Plethora Diagnostics User Guide

Plethora includes a local-first diagnostics system to help investigate freezes, playback stalls, performance regressions, and unexpected terminations without sending your personal data or learning content anywhere.

## Accessing Diagnostics

Open **Settings → Diagnostics**.

### Diagnostic Modes
- **Standard (default)**: Minimal-overhead logging of errors, warnings, lifecycle events, and responsiveness monitoring.
- **Enhanced**: Captures detailed IPC, database, media, and background job timings.
- **Investigation**: Temporary targeted debug/trace logging with automatic expiration and restoration of your previous settings.

## Starting an Investigation (e.g. Video Playback Freeze)

1. Open **Settings → Diagnostics**.
2. Under **Diagnostic investigation**, select a preset (e.g. **Video playback** or **Application freezes**).
3. Choose a duration (5, 15, 30, or 60 minutes).
4. Click **Start diagnostic investigation**.
5. Reproduce the issue.
6. Return to **Settings → Diagnostics** and click **Export investigation bundle** (or **Stop investigation**).

> **Note (Linux native media/graphics):** Enabling `GST_DEBUG` for low-level GStreamer tracing requires restarting Plethora because GStreamer reads environment variables before initialization.

## Recovering After a Freeze or Unexpected Termination

If Plethora freezes and you must force-quit, the independent Rust watchdog persists the hang incident and pre-incident timeline to disk. On your next launch, a dismissible banner appears:

> *"Plethora detected an unexpected interruption during your previous session. Diagnostic information is available."*

Click **View incident** to inspect the timeline, **Export diagnostics** to save a ZIP archive, or **Dismiss** to acknowledge it.

## Exporting a Diagnostic Bundle

Click **Export diagnostic bundle** under **Support & Bundle Export**. You can preview included categories, estimated size, and exclude categories before saving. Every bundle includes a deterministic `summary.md` designed for both developers and AI coding agents.

## Privacy: What Is Collected vs. Excluded

- **Collected**: UTC/monotonic timestamps, subsystem/component/event names, operation durations, responsiveness lag, graphics/WebView environment, sanitized error codes, and bounded resource metrics.
- **Excluded / Redacted**: API keys, bearer tokens, passwords, signed URL query tokens, full user home paths, book/PDF/note/flashcard contents, transcripts, AI prompts/responses, and raw SQL parameters.
- **Zero automatic upload**: Nothing is ever transmitted over the network automatically.

## CLI & Environment Overrides

Precedence order: **CLI arguments > Environment variables > Active investigation > User preferences > Defaults**.

```bash
plethora --diagnostics
plethora --diagnostics-level debug
plethora --diagnostics-preset video --diagnostics-duration 15m
plethora --diagnostics-export /path/to/bundle.zip
```

Environment variables:
- `PLETHORA_DIAGNOSTICS=1`
- `PLETHORA_LOG_LEVEL=debug`
- `PLETHORA_DIAGNOSTICS_PRESET=video`

## Storage & Clearing Diagnostics

- Default caps: 50 MB logs, 50 MB incidents, 100 MB total, 7-day retention.
- Storage location: `<app_local_data>/diagnostics/` (on Linux: `~/.local/share/com.plethora.app/diagnostics/`, alongside `tauri-plugin-log` files in `~/.local/share/com.plethora.app/logs/`).
- Use **Open log directory** or **Clear diagnostic history** in **Settings → Diagnostics**.

## Platform Limitations

- **Linux**: GPU utilization and VRAM are read from sysfs where exposed (AMD/Intel); proprietary drivers or sandboxed environments may show `Unavailable`.
- **macOS / Windows / Android / iOS**: Platform-unsupported process/GPU counters are reported as `Unavailable` rather than `0`. Mobile OS background suspension is suppressed from hang detection.
