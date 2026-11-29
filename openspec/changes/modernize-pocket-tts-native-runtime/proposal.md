## Why

Replace first-run Python provisioning with the verified Kyutai desktop executable while preserving working legacy installs.

## What Changes

- Verify official release identity, artifacts and legacy behavior against the working tree.
- Pin and safely provision the official executable with disk checks, cancellation and a real synthesis probe.
- Integrate native selection, legacy migration, health reporting and owned-file cleanup.
- Remove build-time Pocket Python provisioning and verify unrelated sidecar behavior.
- Verify install, failure recovery, offline operation, upgrade and rollback through actual desktop execution.

## Capabilities

### New Capabilities

- `pocket-tts-native-runtime`

### Modified Capabilities

- `pocket-tts-availability`: Runtime status and legacy recovery behavior.

## Impact

src-tauri Pocket TTS commands, desktop packaging, and runtime status.
