## Context

`src/lib/audiobookDiagnostics.ts` already redacts file paths for audiobook playback, and `src/lib/ai/diagnostics.ts` maintains a 50-entry in-memory ring for AI feature diagnostics. `YouTubeViewer.tsx`, `LocalVideoPlayer.tsx`, and `HtmlAudioEngine` lack unified stall detection and structured lifecycle events.

## Goals / Non-Goals

- **Goals**:
  - Unified `mediaDiagnostics.ts` helper emitting structured `media` subsystem events + stall detection timer (e.g. `waiting` without `playing`/`timeupdate` progress for >3s while not paused).
  - Unify `audiobookDiagnostics.ts` and `src/lib/ai/diagnostics.ts` with the unified diagnostics client so events appear in the live log viewer and incident timelines.
  - Sanitized learning & network helpers (`learningDiagnostics.ts`, `networkDiagnostics.ts`) using strict field allowlists.
- **Non-Goals**:
  - Full HTTP packet capture or recording raw AI prompts/responses.
  - Changing FSRS scheduling math or media playback codecs.

## Platform Considerations

- Linux: Report `GST_DEBUG` / WebKitGTK media env status; any change to `GST_DEBUG` requires app restart because GStreamer reads it before initialization.
