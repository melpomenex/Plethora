## Context

Plethora currently provisions an unpinned Python and PyTorch runtime, and its release jobs can bundle the same stack. [Kyutai's latest stable release](https://github.com/kyutai-labs/pocket-tts/releases/latest) resolves to v4.0.1. The [tagged native executable](https://github.com/kyutai-labs/pocket-tts/tree/v4.0.1/rust) self-identifies as 3.3.0. The release's five archives have independent SHA-256 digests. Its x86-64 builds require the v3 instruction set. Platform qualification is tracked in `qualify-pocket-tts-platforms`.

## Decisions

- Provision the official executable on demand. Pin the release tag, embedded version, target, byte count, archive and executable digests in a manifest. Only the verified executable is eligible for managed execution. Use a development build through the same runtime resolution path.
- Restrict archive members to the documented release layout and write the regular executable into private staging. Check disk space and report measured bytes. Stage and verify on the same volume, validate a real WAV from installed model assets, then promote an immutable install. Record the current and previous working installations for repair. Model assets are supplied by `add-pocket-tts-catalog-and-voices`.
- Preserve existing managed Python, bundled and system discovery for the default English legacy voice set. Capability checks precede fallback. Managed removal operates only on identified app-owned files. Installation failure retains any usable prior runtime and its generated audio.
- Keep detection and progress compatible with existing Tauri commands and update the status panel with the source and release identity. Replace the build-time Pocket Python sidecar path while preserving unrelated sidecars.
- Keep upstream executable distribution separate from the authenticated persistent worker described by `integrate-pocket-tts-narration`.

## Risks

Version strings are shared across release tags, so matching CLI output alone cannot establish trust. macOS execution policy and older Linux glibc or x86 CPUs can refuse verified assets. Slow or offline asset transfers must leave the previously active install readable. The legacy provisioning delta remains historical until native behavior is verified and reconciled.
