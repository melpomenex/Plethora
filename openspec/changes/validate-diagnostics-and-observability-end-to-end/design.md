## Context

Plethora uses `vitest` (`vitest bench` + `scripts/perf-baselines.json` for `npm run bench:check`), `cargo test`, and `node --test` (`npm run test:scripts`).

## Goals / Non-Goals

- **Goals**:
  - Exercise real detection mechanisms (e.g., actually starving the Tokio probe or halting JS heartbeats) rather than fabricating incident records directly.
  - Adversarial canary strings (`sk-plethora-canary-secret-12345`, `Bearer canary-token-xyz`, `?sig=canary-signed-url`, `CANARY_PRIVATE_BOOK_TEXT`) verified absent from every persisted and exported artifact.
  - Isolated `tempfile::TempDir` for all Rust integration tests.
- **Non-Goals**:
  - Claiming verified execution on macOS/Windows/iOS/Android when running on Linux.

## Platform Considerations

- Tests running on Linux verify Linux/WebKitGTK/local-runtime paths and document macOS/Windows/Android/iOS as compile/unit-tested or unexecuted natively on this host.
