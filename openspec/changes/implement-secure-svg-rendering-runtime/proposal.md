## Why

Supporting arbitrary model-authored SVG requires a strict defense-in-depth security boundary and deterministic local rasterization across desktop and mobile without relying on remote rendering services, Node.js, or Chromium sidecars.

## What Changes

- Implement a strict allowlist-based TypeScript SVG sanitizer (`src/lib/visuals/svg/sanitizer.ts`) with LearnHarness-inspired deterministic pre-flight repairs (missing `xmlns`, entity normalization) and hard resource limits.
- Integrate pure-Rust `resvg` (Apache-2.0/MIT) into `src-tauri/` (`src-tauri/src/visuals/renderer.rs`, `src-tauri/src/commands/visuals.rs`) for local, deterministic SVG-to-PNG rasterization in `spawn_blocking` with cancellation and resource caps.
- Implement a unified frontend runtime (`src/lib/visuals/svg/runtime.ts`) using Tauri IPC when available and Canvas2D fallback in browser/PWA mode.

## Capabilities

### New Capabilities
- `secure-svg-rendering-runtime`: Allowlist SVG sanitization, resource-bounded XML parsing, and local `resvg`-backed SVG-to-PNG rasterization.

### Modified Capabilities

## Impact

- Affected code: `src/lib/visuals/svg/sanitizer.ts`, `src/lib/visuals/svg/runtime.ts`, `src-tauri/Cargo.toml`, `src-tauri/src/visuals/`, `src-tauri/src/commands/visuals.rs`, `src-tauri/src/lib.rs`.
- Dependencies: `resvg` Rust crate (Apache-2.0 OR MIT).
