## Context

`sysinfo = "0.33"` is already a dependency in `src-tauri/Cargo.toml`, and `src-tauri/src/graphics.rs` already resolves Linux WebKitGTK/NVIDIA/Wayland/X11 startup decisions. `src/lib/tauri.ts` (`invokeCommand`) is the centralized IPC wrapper for 268+ frontend files.

## Goals / Non-Goals

- **Goals**:
  - Single bounded `MetricsRing` storing time-series samples (e.g. 1s/5s/15s buckets up to 3600 samples).
  - Cross-platform `GraphicsProbe` trait/adapter: Linux (`/sys/class/drm`, `graphics::init_with_diagnostics` state, optional `nvidia-smi` / sysfs busy_percent if present without hard dependency), macOS, Windows, and mobile `unavailable` markers.
  - `BackgroundTaskRegistry` with RAII guard (`TaskGuard`) so jobs automatically transition on drop/cancel/finish.
  - Lightweight IPC and SQLite timing wrappers.
- **Non-Goals**:
  - Requiring `libnvidia-ml` or elevated privileges.
  - Rewriting every SQL query site; instrumenting `Database` pool helpers and repository boundaries.

## Platform Considerations

- Linux: Read `/proc/self/statm`, `/proc/<child>/stat` via `sysinfo`, `/sys/class/drm/card*/device/gpu_busy_percent` (AMD/Intel) where readable, and `graphics.rs` startup decision.
- Android/iOS: Mark child WebView process count, GPU utilization, and VRAM as `unavailable` with reason `"platform_unsupported"`.
