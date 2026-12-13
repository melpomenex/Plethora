## Why
Vite and Rust default independently to development. The surface registry knows the OS but cannot distinguish Play from direct APK installation.

## What Changes
- Builds SHALL distinguish development, Linux, Windows, macOS, Android sideload, Play, App Store and web, with explicit matching store profile, OS and native runtime.
- A denied or unknown sensitive capability SHALL remain denied across settings, search, links, tools, remote flags and IPC.
- Local reading, review, search, diagrams, imports and supported offline AI SHALL work without billing or registration. Existing users SHALL retain export and deletion access.
- Public store builds SHALL reject mock purchases, test overrides and activation of unaudited commerce. Future native purchases require verified transactions, restore, pending, expiration, refund, revocation and duplicate handling.

## Capabilities
### New Capabilities
- `distribution-policy` governs release decisions for shared frontend and native builds.

### Modified Capabilities
None.

## Impact
Vite, Cargo, Tauri permissions, platform registry, native bridges and release tooling. No prerequisite. Supplies isolation and release qualification.
