## Tasks

- [x] 3.1 Implement `RuntimeMetricsCollector` and bounded `MetricsRing` (`src-tauri/src/diagnostics/metrics.rs`) using `sysinfo` for process CPU, WebView child processes, RSS, memory delta, thread count, and system CPU/memory.
- [x] 3.2 Implement platform-adaptive `GraphicsProbe` (`src-tauri/src/diagnostics/graphics_probe.rs`) integrating `graphics.rs` startup diagnostics and marking unsupported metrics as `unavailable`.
- [x] 3.3 Implement `BackgroundTaskRegistry` (`src-tauri/src/diagnostics/task_registry.rs`) with all 9 task states, queue/execution timings, progress, and RAII handle.
- [x] 3.4 Instrument `src/lib/tauri.ts` (`invokeCommand`) and backend IPC tracking (`src-tauri/src/diagnostics/ipc.rs`) for outstanding request tracking and slow-IPC thresholds.
- [x] 3.5 Instrument `src-tauri/src/database/connection.rs` for pool pressure, query/acquire/transaction timing, busy/locked/timeout errors, and DB/WAL file sizes.
- [x] 3.6 Add unit tests for metric ring eviction, unavailable metric representation, task registry state transitions, IPC slow-threshold tracking, and DB instrumentation.
