## Why

A diagnostics system that fails under real hangs, leaks secrets, degrades playback performance, or crashes when disk is full is worse than no diagnostics. End-to-end verification, a controlled dev-only hang reproduction harness, privacy regression suites, performance benchmarks, and user/developer documentation are required to prove production readiness.

## What Changes

- Add a development/test-only hang & fault reproduction harness (`src-tauri/src/diagnostics/fault_harness.rs` + frontend dev trigger) capable of simulating blocked JS main thread, delayed heartbeat, slow IPC, blocked Tokio executor, DB contention, long-running task, media stall, writer failure, and abrupt termination—strictly gated out of ordinary production UI.
- Add comprehensive integration tests exercising real heartbeat interruption/recovery, slow IPC, DB contention, background tasks, media stalls, unexpected termination recovery, live log streaming, and ZIP bundle export/cancellation.
- Add adversarial privacy regression tests verifying fake API keys, bearer tokens, passwords, signed URLs, private document/flashcard/transcript/AI content never appear in logs, UI buffers, incidents, metrics, summaries, or ZIP archives.
- Add Vitest/Rust performance benchmarks verifying Standard mode overhead against `scripts/perf-baselines.json` and bounded memory/queue behavior.
- Add failure-resilience tests (unwritable directory, disk full simulation, corrupted metadata, interrupted export, high event volume).
- Create user-facing diagnostics guide (`docs/diagnostics-user-guide.md`) and developer observability guide (`docs/diagnostics-developer-guide.md`, including video freeze troubleshooting).

## Capabilities

### New Capabilities
- `diagnostics-end-to-end-verification`: Controlled fault-reproduction harness, privacy/resilience/performance regression suites, and user/developer diagnostics documentation.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: All 7 preceding diagnostics OpenSpec changes.
- **Downstream**: None (terminal validation & documentation change).

## Performance & Privacy Constraints

- Fault harness commands are disabled/gated unless in debug/dev mode or explicit developer-mode test flag.
- All privacy regression tests inspect actual persisted files and ZIP archive contents.
- Tests use temporary directories and isolated databases; never touch the developer's real Plethora library.

## Acceptance Criteria

- All unit, integration, fault-reproduction, privacy, and resilience tests pass.
- Performance benchmarks pass `npm run bench:check` (or updated `scripts/perf-baselines.json` if new benchmarks are added).
- User and developer documentation accurately reflects implemented paths, defaults, CLI flags, and platform limitations.
