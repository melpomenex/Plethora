## Tasks

- [x] 4.1 Create `src/lib/diagnostics/mediaDiagnostics.ts` and instrument `YouTubeViewer.tsx`, `LocalVideoPlayer.tsx`, `AudiobookViewer.tsx`, `HtmlAudioEngine.ts`, and `src-tauri/src/media_server.rs` for lifecycle, buffering, stall classification, and cleanup.
- [x] 4.2 Bridge `src/lib/audiobookDiagnostics.ts` and `src/lib/ai/diagnostics.ts` into the unified diagnostics client while preserving existing exports and tests.
- [x] 4.3 Create `src/lib/diagnostics/learningDiagnostics.ts` and instrument reader errors, review/queue operations, Study Plans, RAG/embeddings, and transcription/TTS boundaries with sanitized counts and timings.
- [x] 4.4 Implement sanitized AI and network diagnostic helpers (`src-tauri/src/diagnostics/network.rs` and `src/lib/diagnostics/aiNetworkDiagnostics.ts`) stripping auth headers, signed URLs, API keys, and prompt/response bodies.
- [x] 4.5 Add unit tests for media stall classification, URL/header sanitization, and learning/AI content exclusion.
