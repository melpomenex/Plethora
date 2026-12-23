## Why

Plethora already contains scaffolding for local Chatterbox TTS (`src-tauri/src/tts/chatterbox.rs`, `src-tauri/daemon/plethora_tts_daemon.py`, `ChatterboxModelManager.tsx`, and `chatterboxAudio.ts`), but it is not a working one-click experience today:
- `chatterbox_download_model` is a stub that writes mock placeholder bytes instead of installing a runnable Chatterbox environment or real model weights.
- `plethora_tts_daemon.py` synthesizes a prosody-modulated sine wave and mock speaker embedding instead of real Chatterbox neural inference.
- Chatterbox is buried inside the generic `OpenAI-compatible` provider card in Settings → Text To Speech, requiring users to manually manage a daemon, copy an ephemeral `http://127.0.0.1:<port>/v1` Base URL, and type a model ID.

Users need a single-click way inside Plethora Desktop to install, configure, start, and activate local Chatterbox TTS with zero manual terminal commands, while keeping the existing manual `OpenAI-compatible` server option intact for self-hosted/external servers.

## What Changes

- **First-class Chatterbox (Local) provider card** in Settings → Text To Speech alongside `Pocket TTS` and `Kokoro-82M (Local)`, backed by a dedicated `"chatterbox"` provider ID and adapter (`src/api/tts/providers/chatterbox.ts`) that automatically targets the supervised local daemon URL without manual Base URL or model ID entry.
- **One-click runtime & model provisioner** in Rust (`src-tauri/src/tts/chatterbox.rs`) replacing the mock downloader with a real, resumable/cancellable detached installer modeled after the Pocket TTS provisioner:
  - Preflight checks (disk space, Python/`uv` availability, hardware backend detection, low-RAM/VRAM advisory).
  - Selectable model variants: **Chatterbox Nano** (`ResembleAI/chatterbox-nano`, ~110M lightweight variant for CPU / low-VRAM hosts) and **Chatterbox Turbo / Standard** (higher-fidelity GPU-oriented variant).
  - Isolated per-app Python environment under `app_data_dir()/chatterbox-runtime/` with `chatterbox-tts` (and hardware-appropriate PyTorch build: CUDA, MPS, ROCm, or CPU fallback).
  - Real per-variant model weight download & integrity verification into `app_data_dir()/chatterbox-models/<variant>/` with byte/phase progress events and atomic completion markers.
  - Clear structural error codes and one-click retry/repair/uninstall.
- **Real neural inference & voice conditioning in the daemon** (`src-tauri/daemon/plethora_tts_daemon.py`):
  - Replace the sine-wave stub with real Chatterbox model loading (lazy load + warm-up status in `/health`, supporting both `chatterbox-nano` and `chatterbox-turbo` / standard variants with dynamic switching and unloading).
  - Enforce the safe per-request character cap (`<= 500` chars) and sequential synthesis on constrained VRAM.
  - Support real reference-audio speaker conditioning for `POST /v1/audio/voices` and real 24 kHz mono WAV/PCM streaming on `POST /v1/audio/speech` with prompt cancellation.
  - Keep a lightweight diagnostic/health endpoint ready immediately while reporting `model_loaded: false` / loading state during cold load.
- **Single-click Setup & Activate UX** (`ChatterboxModelManager` / Settings → Text To Speech / `CreateAudioEditionDialog`):
  - Offer a clear model variant selector (**Chatterbox Nano** vs. **Chatterbox Turbo**), recommending Nano automatically on CPU or `< 4 GB` VRAM hosts, and letting users switch or delete individual variant weights without reinstalling the Python runtime.
  - When the chosen Chatterbox variant is not yet installed, clicking the primary **"One-Click Install & Enable"** button runs preflight → runtime install (if needed) → variant model download → daemon start → health check → provider activation in one flow with live phase/progress bar and cancel button.
  - Add an explicit **"Auto-start when needed"** toggle and clean lifecycle actions (Start/Stop/Restart, Repair, Remove Runtime & Weights) with disk usage display.
  - On non-desktop builds (Web/PWA/mobile), show a clear unavailable state pointing users to an external `OpenAI-compatible` endpoint or another local/cloud provider.
  - Keep `openai-compatible` working unchanged for users pointing at their own external/systemd Chatterbox server.
- **Settings search coverage**: Register the new Chatterbox provider card, one-click setup control, and runtime management target IDs in `settingsSearchCatalog.ts` and `settingsSearchCoverage.ts`.

## Capabilities

### New Capabilities
- `chatterbox-one-click-setup`: End-to-end one-click installation, preflight validation, isolated runtime provisioning, progress/cancellation reporting, repair, and uninstall for local Chatterbox TTS on desktop.

### Modified Capabilities
- `chatterbox-sidecar-daemon`: Replace stubbed model download and mock sine-wave daemon synthesis with real isolated runtime execution, real Chatterbox model loading/inference, dynamic ephemeral port binding synced to the client adapter, and structured lifecycle status reporting.
- `tts-settings-management`: Expose `chatterbox` as a first-class local TTS provider card in Settings → Text To Speech with one-click setup/activation and settings search catalog coverage.

## Impact

- **Rust backend**: `src-tauri/src/tts/chatterbox.rs`, Tauri command registration & capabilities/permissions (`src-tauri/permissions/autogenerated/chatterbox_*.toml`).
- **Python daemon**: `src-tauri/daemon/plethora_tts_daemon.py` and runtime resolution wrapper.
- **Frontend API & settings state**: `src/utils/ttsSettings.ts`, `src/api/tts/types.ts`, `src/api/tts/registry.ts`, new `src/api/tts/providers/chatterbox.ts`, `src/utils/chatterboxAudio.ts`.
- **UI**: `src/components/settings/ChatterboxModelManager.tsx`, `src/components/settings/TTSSettings.tsx`, `src/components/audio/CreateAudioEditionDialog.tsx`, `src/components/settings/search/settingsSearchCatalog.ts`, `src/components/settings/search/settingsSearchCoverage.ts`.
- **Dependencies**: No mandatory build-time bloat in the app binary; `chatterbox-tts` and PyTorch are provisioned on demand into the app data directory via `uv`/Python after explicit user click.
