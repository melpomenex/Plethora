## Context

The existing frontend already buffers sequential narration and owns playback focus. Pocket TTS currently returns a completed base64 WAV, ignores speed and drops model and language. Audio Editions persist the returned object URL, which expires. The existing native media resolver can serve durable audio with range requests.

## Decisions

- Pass the resolved model, language, voice profile and inference settings through the existing provider. Use document language metadata, explicit overrides and locally detected language where sufficient evidence is available. Keep model and voice fixed across a narration session unless the user changes them.
- Keep native synthesis rate capability disabled. Apply interactive rate through existing playback controls and use format-aware processing for an explicitly requested Audio Edition rate where supported.
- The tagged CLI emits PCM WAV to stdout while generating. Use the official CLI with stdin text, local validated assets, request-scoped cancellation and bounded concurrency as the completed-file fallback. Integrate incremental playback with the existing owner and epochs, backpressure and stop semantics.
- The tagged `serve` endpoint is unauthenticated and accepts network-capable voice input. Do not expose it directly. Persistent inference requires an app-owned authenticated worker or private IPC bridge built from pinned upstream inference. Limit workers, load on demand, recycle on model switch or pressure, stop on idle and exit, and reconnect after crash.
- Persist app-owned edition audio and immutable generation provenance with the section checkpoint. Preserve source mappings and use the existing native playback range server. Store or rehydrate source text for restart resume and refuse incompatible provenance before appending new audio.
- Depends on `modernize-pocket-tts-native-runtime` and `add-pocket-tts-catalog-and-voices`.

## Risks

Unbounded chunks or stale results can violate focus ownership. Incremental WAV headers may have placeholder sizes, so durable output requires a finalized file. A process may terminate during generation, and partial audio must remain outside committed edition checkpoints.
