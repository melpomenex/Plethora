## Why

Media playback (especially YouTube and local video on Linux WebKitGTK/GStreamer) and core learning workflows (readers, FSRS review, AI assistant, RAG, transcription, TTS) currently emit ad-hoc console logs or nothing at all. When a freeze or failure occurs, developers lack correlated lifecycle events across media, transcript sync, AI, network, and learning subsystems.

## What Changes

- Instrument media playback lifecycles (`YouTubeViewer.tsx`, `LocalVideoPlayer.tsx`, `AudiobookViewer.tsx`, `GlobalAudioController`, `HtmlAudioEngine`, `media_server.rs`) using a unified media diagnostic emitter (`src/lib/diagnostics/mediaDiagnostics.ts` + Rust `media` subsystem events) capturing init, source resolution, backend, codec, play/pause/resume/seek, buffering start/end, playback stalls, decoder/player errors, transcript sync, progress persistence, and cleanup.
- Distinguish media stall while UI is responsive vs. UI freeze while audio continues vs. combined stall/freeze, and capture Linux GStreamer/WebKitGTK environment diagnostics (including restart-gated native GStreamer debug mode).
- Instrument learning subsystems (PDF/EPUB reader errors, extraction, flashcard generation/review, queue loading, scheduling, Study Plan, Reading Trail, RAG, embeddings, transcription, TTS) with timing, result classifications, and sanitized counts—never document/flashcard/transcript/prompt content.
- Instrument AI and network operations (provider, model, operation category, duration, TTFT, token counts, streaming interruption, rate limits, retries, domain-only network timing) while stripping API keys, auth headers, signed URLs, and prompts/responses.

## Capabilities

### New Capabilities
- `media-and-learning-diagnostics`: Privacy-safe structured instrumentation for media playback, learning workflows, AI inference, and network operations.

### Modified Capabilities
- `ai-task-architecture`: Bridge `src/lib/ai/diagnostics.ts` observations into the unified diagnostics service when enabled.

## Dependencies

- **Upstream**: `establish-unified-diagnostics-infrastructure`, `implement-runtime-performance-monitoring`
- **Downstream**: `implement-crash-and-hang-recovery-diagnostics`, `implement-diagnostic-bundle-export`, `validate-diagnostics-and-observability-end-to-end`

## Performance & Privacy Constraints

- Never record book/PDF/note/flashcard/transcript content, AI prompts/responses, API keys, auth headers, or signed URLs.
- Never disable hardware acceleration as a general diagnostic measure.
- Media time-update instrumentation must be throttled/event-driven (never per-frame logging).

## Acceptance Criteria

- Media lifecycle events (source resolution, buffering, stall, error, cleanup) flow into the unified diagnostics service with correlation IDs.
- Learning, AI, and network events record timings and sanitized counts without leaking content or secrets.
- Restart-based native GStreamer/WebKitGTK investigation mode is clearly labeled when pre-init env vars are required.
