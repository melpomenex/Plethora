## Tasks

- [x] 8.1 Implement dev/test-gated fault reproduction harness (`src-tauri/src/diagnostics/fault_harness.rs` and frontend helper) exercising real JS hang, Tokio executor stall, slow IPC, DB contention, media stall, writer failure, and abrupt session termination.
- [x] 8.2 Implement Rust & frontend integration tests for hang detection/recovery, slow IPC, DB contention, background jobs, media stalls, session recovery, and bundle export/cancellation using isolated temp directories.
- [x] 8.3 Implement adversarial privacy regression tests inspecting persisted JSONL logs, incident JSON, `summary.md`, and exported ZIP entries for canary secret/content leakage.
- [x] 8.4 Implement failure-resilience tests (read-only dir, corrupted metadata, high event volume, rotation failure) and add diagnostics overhead benchmark (`src/lib/diagnostics/diagnostics.bench.ts` + `scripts/perf-baselines.json`).
- [x] 8.5 Write `docs/diagnostics-user-guide.md` and `docs/diagnostics-developer-guide.md` (including video playback freeze troubleshooting and platform limitations).
- [x] 8.6 Run full verification suite (`cargo test`, `vitest`, `npm run bench:check`, `openspec validate --strict`) and reconcile OpenSpec task statuses.
