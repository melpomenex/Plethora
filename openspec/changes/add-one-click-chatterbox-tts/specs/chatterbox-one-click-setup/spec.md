## Purpose

Enables Plethora Desktop users to install, verify, start, repair, and remove a local Chatterbox TTS runtime and model weights in a single click without manual terminal commands or endpoint configuration.

## ADDED Requirements

### Requirement: Selectable Chatterbox model variants including Nano
The system SHALL support selecting between **Chatterbox Nano** (`chatterbox-nano`, lightweight 110M parameter variant optimized for CPU and low-VRAM hosts) and **Chatterbox Turbo** (`chatterbox-turbo`, larger GPU-oriented variant) within the same managed Chatterbox provider. The system SHALL recommend Chatterbox Nano by default when no compatible GPU accelerator is detected or when free VRAM/RAM is below 4 GB, and SHALL allow installing, switching, and removing variant weights independently without reinstalling the shared Python runtime.

#### Scenario: CPU or low-VRAM host recommends Chatterbox Nano
- **WHEN** a desktop user opens Chatterbox setup on a machine with CPU-only execution or less than 4 GB of free VRAM/RAM
- **THEN** the UI pre-selects or highlights **Chatterbox Nano** as the recommended option with lower disk and memory requirements

#### Scenario: Switching variants reuses the shared runtime
- **WHEN** a user has one Chatterbox variant installed and selects the other variant
- **THEN** the system reuses the existing managed Python runtime, downloads only the newly selected variant's model weights, and reloads the daemon with that variant once ready

#### Scenario: Deleting one variant preserves the other
- **WHEN** a user removes model weights for one installed Chatterbox variant
- **THEN** only that variant's model directory is deleted while the shared runtime and any other installed variant remain usable

### Requirement: One-click setup orchestration
The system SHALL provide a single primary action in Settings → Text To Speech that checks host prerequisites, provisions an isolated local Chatterbox runtime environment, downloads and verifies the selected model variant's weights, starts the local daemon, confirms readiness via health check, and activates Chatterbox as the selected TTS provider.

#### Scenario: First-time one-click install and enable
- **WHEN** a desktop user selects Chatterbox when it is not yet installed and clicks the primary setup action
- **THEN** the system runs preflight checks, provisions the runtime and model weights with live progress updates, starts the daemon, verifies `/health` responds healthy, and sets the active TTS provider to `chatterbox` without requiring manual Base URL or model ID entry

#### Scenario: One-click activation when already installed
- **WHEN** the runtime and verified model weights are already present on disk and the daemon is stopped
- **THEN** the user can start and enable Chatterbox with one click without re-downloading packages or weights

#### Scenario: Non-desktop platform behavior
- **WHEN** a user views the Chatterbox setup surface on Web, PWA, or mobile builds where local sidecar execution is unavailable
- **THEN** the UI does not offer a broken local install button and directs the user to either an external OpenAI-compatible server URL or another available TTS provider

### Requirement: Preflight validation and hardware advisory
Before installing runtime packages or downloading model weights, the system SHALL run preflight checks for Python/`uv` availability, sufficient free disk space in the app data directory, and host accelerator capability (CUDA, MPS, ROCm, or CPU fallback). Failures SHALL return structured reason codes and actionable guidance rather than opaque subprocess errors.

#### Scenario: Insufficient disk space
- **WHEN** free disk space in the app data directory is below the required threshold for the runtime and model weights
- **THEN** the installer refuses to start and surfaces a structured disk-space error showing required and available space

#### Scenario: Missing Python or package manager
- **WHEN** neither a supported Python runtime nor `uv` can be located for environment creation
- **THEN** the installer refuses to start and displays an actionable error explaining how to install the missing prerequisite

#### Scenario: Low VRAM or RAM advisory
- **WHEN** preflight detects less than 4 GB of free VRAM or system memory
- **THEN** setup proceeds with a non-blocking advisory warning about potential latency constraints on CPU or constrained GPUs

### Requirement: Live progress, cancellation, repair, and removal
The detached installer SHALL emit structured progress events across discrete phases (preflight, runtime creation, package install, model download, verification, startup) and a terminal completion event. Users SHALL be able to cancel an in-flight installation cleanly, repair a broken installation, and uninstall both the runtime environment and cached model weights to reclaim disk space.

#### Scenario: Live phase and download progress reporting
- **WHEN** an installation is running
- **THEN** the UI displays the active phase, downloaded bytes/total bytes when known, and progress percentage derived strictly from backend events (never fabricated placeholders)

#### Scenario: Clean cancellation of in-flight setup
- **WHEN** the user clicks Cancel during runtime provisioning or model download
- **THEN** the installer terminates active child work, removes partial temporary files, clears the active progress state, and leaves the previous configuration usable without reporting a crash

#### Scenario: Uninstall removes runtime and weights
- **WHEN** the user confirms removal of the local Chatterbox runtime and model weights
- **THEN** the system stops any running daemon, deletes the app-managed runtime and model directories, preserves cloned voice profiles only if requested or clearly communicates their fate, and updates status to not installed
