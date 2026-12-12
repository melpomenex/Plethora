## 1. TypeScript SVG Sanitizer & Runtime

- [x] 1.1 Implement `src/lib/visuals/svg/sanitizer.ts` with pre-flight repair, strict allowlist, cycle-checked `use` refs, and resource limits; verify with adversarial unit tests.
- [x] 1.2 Implement `src/lib/visuals/svg/runtime.ts` with Tauri `render_svg_diagram` IPC, browser Canvas2D fallback, `AbortSignal` support, and LRU cache; verify with unit tests.

## 2. Rust `resvg` Native Runtime

- [x] 2.1 Add `resvg` to `src-tauri/Cargo.toml` via `sfw cargo add` and implement `src-tauri/src/visuals/renderer.rs` and `src-tauri/src/commands/visuals.rs`; register `render_svg_diagram` in `src-tauri/src/lib.rs`.
- [x] 2.2 Run `cargo test --manifest-path src-tauri/Cargo.toml visuals` and verify deterministic PNG output, transparent backgrounds, and security rejections pass.
