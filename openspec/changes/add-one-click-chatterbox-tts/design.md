## Context

See [proposal.md](./proposal.md) for motivation. The existing codebase already includes:
- `src-tauri/src/tts/chatterbox.rs`: a Tauri supervisor (`ChatterboxSupervisor`) and voice profile SQLite CRUD commands, but `chatterbox_download_model` is a mock loop that writes `MOCK_CHATTERBOX_WEIGHTS_VALIDATED`, and `start()` invokes system `python3` directly.
- `src-tauri/daemon/plethora_tts_daemon.py`: an HTTP server implementing `/health`, `/v1/models`, `/v1/audio/voices`, and `/v1/audio/speech`, but both speech generation and voice cloning are stubs (sine-wave tone and mock 512-dim vector).
- `src/components/settings/ChatterboxModelManager.tsx`: currently mounted only inside the `openai-compatible` branch of `TTSSettings.tsx`.
- `src/utils/chatterboxAudio.ts` and `CreateAudioEditionDialog.tsx`: chunking (500-char cap), WAV concatenation, and health check helpers targeting `openai-compatible`.
- `src/components/settings/PocketTtsStatusPanel.tsx` and `src-tauri/src/pocket_tts.rs`: an established Plethora pattern for detached Rust-side runtime installation with structured state enums, progress/finished Tauri events, cancellation, and disk-space preflight errors.

## Goals / Non-Goals

**Goals:**
- Provide a real, working, zero-terminal one-click install and enable path for local Chatterbox TTS on desktop (Linux, macOS, Windows).
- Reuse Plethora's proven detached-installer + event-stream pattern from Pocket TTS so the UI never fakes progress or parses error substrings.
- Keep `chatterbox` decoupled from `openai-compatible` so external/self-hosted servers continue working untouched.
- Ensure the daemon stays responsive on startup by reporting `model_loaded: false` / loading state during cold load and running real inference lazily.

**Non-Goals:**
- Bundling PyTorch or ~1+ GB model weights inside the default Plethora installer binary.
- Supporting local Python daemon execution on Web, PWA, iOS, or Android (those continue to use external `openai-compatible` URLs or native/cloud providers).
- Changing existing Pocket TTS or Kokoro-82M runtime behavior.
- Removing or breaking the `openai-compatible` provider for power users with self-hosted Chatterbox servers.

## Decisions

1. **Dedicated `"chatterbox"` provider ID and adapter (`src/api/tts/providers/chatterbox.ts`)**
   - *Rationale:* Today users must select `OpenAI-compatible`, start the daemon, copy an ephemeral port into `Base URL`, and type a model ID. A first-class `"chatterbox"` adapter automatically resolves the live port via `chatterbox_status` / `chatterbox_start` (with auto-start when enabled) and delegates HTTP calls to the same OpenAI-compatible wire format.
   - *Alternative considered:* Auto-writing the ephemeral port into `providers["openai-compatible"].baseUrl`. Rejected because it clobbers a user's external server URL and breaks separation of concerns.

2. **Detached Rust runtime provisioner using `uv` / Python venv into `app_data_dir()/chatterbox-runtime/`**
   - *Rationale:* Matching `pocket_tts`, installing `chatterbox-tts` and the right PyTorch wheel into an isolated app-managed venv avoids polluting system Python and prevents AppImage `PYTHONHOME`/`PYTHONPATH` conflicts (already sanitized via `crate::utils::python_env::sanitize_python_env`). `uv` is preferred when available for fast, reliable installs, with standard `python3 -m venv` + `pip` fallback if needed.
   - *Alternative considered:* Bundling a frozen PyInstaller binary. Rejected because PyTorch + CUDA/MPS/ROCm wheels are multiple gigabytes and platform-specific.

3. **Real per-variant model download into `app_data_dir()/chatterbox-models/<variant>/` via Hugging Face Hub / resumable download**
   - *Rationale:* Replaces the stub loop writing `MOCK_CHATTERBOX_WEIGHTS_VALIDATED`. Supporting both `chatterbox-nano` (`ResembleAI/chatterbox-nano`, 110M lightweight variant ideal for CPU/low-VRAM machines) and `chatterbox-turbo` in separate variant subdirectories lets users install, switch, and delete weights independently while sharing the Python runtime. Store a manifest/completion marker (`.complete.json`) atomically per variant only after files exist, pass size/integrity checks, and are verified. Emit real phase/byte progress events (`chatterbox://install-progress`, `chatterbox://install-finished`, keeping backward-compatible status fields).

4. **Structural status state machine in `ChatterboxStatus`**
   - Extend `ChatterboxStatus` with an explicit `state` enum (`notInstalled`, `preflightFailed`, `installing`, `downloading`, `ready`, `starting`, `running`, `loadingModel`, `error`), `installReason` (structured error code like `missing_python`, `insufficient_disk`, `network_error`, `integrity_failed`), `selectedVariant` (`chatterbox-nano` | `chatterbox-turbo`), `recommendedVariant`, `installedVariants` (per-variant readiness & disk usage), `diskUsageBytes`, `runtimeReady`, `modelsReady`, `modelLoaded`, and `lowMemoryAdvisory`.
   - *Rationale:* The UI branches on structural fields instead of guessing from error strings (mirroring `PocketTtsStatusPanel`).

5. **Real Chatterbox inference in `plethora_tts_daemon.py` with lazy warm-up and safe chunking**
   - Replace `generate_pcm_speech_stream` sine-wave stub with real Chatterbox model loading driven by `--model-dir`, `--model-variant` (`chatterbox-nano` | `chatterbox-turbo`), and `--device` flags passed by `ChatterboxSupervisor`.
   - Keep `GET /health` immediately responsive returning `model_loaded`, `loading`, and `model_variant`; return HTTP 503 with `Retry-After` if `/v1/audio/speech` arrives before weights finish loading.
   - Reject inputs exceeding 500 characters with HTTP 400 (matching `CHATTERBOX_MAX_CHARS_PER_REQUEST` in `chatterboxAudio.ts`).
   - Replace mock 512-dim sine embedding in `register_voice` with real speaker conditioning / reference prompt caching stored in `voices_dir`.

6. **Settings search coverage compliance**
   - Add stable target IDs and catalog entries in `src/components/settings/search/settingsSearchCatalog.ts` and coverage rows in `settingsSearchCoverage.ts` for the new `chatterbox` provider card, one-click setup button, auto-start toggle, and remove/repair controls, as required by `AGENTS.md`.

## Risks / Trade-offs

- **[Risk] Large download size (PyTorch + Chatterbox weights can exceed 2–4 GB on CUDA)** → Show estimated download size before starting, enforce disk-space preflight check, stream real progress, and allow clean cancellation + full uninstall.
- **[Risk] Cold model load can exceed the current 10s daemon startup timeout** → Decouple HTTP server readiness (`PLETHORA_TTS_DAEMON_READY`) from model weight loading so the supervisor gets the port quickly, then report `loadingModel` → `running` (`model_loaded: true`) via `/health`.
- **[Risk] Upstream `chatterbox-tts` dependency version churn** → Pin compatible version ranges in the provisioner and add a smoke-test import check (`python -c "import chatterbox"`) at the end of installation before marking `runtimeReady: true`.
- **[Risk] Existing tests assume `chatterbox` is routed through `openai-compatible`** → Keep `openai-compatible` and `chatterboxAudio.ts` helpers working for external servers, and update `CreateAudioEditionDialog` so it offers both managed `Chatterbox (Local)` and `OpenAI-compatible`.
- **[Risk] Slow CPU-only inference** → Surface detected hardware backend badge and low-memory/CPU advisory before install and inside Settings.
