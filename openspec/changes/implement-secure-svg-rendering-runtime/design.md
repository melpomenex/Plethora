## Context

See `proposal.md` — Why. Plethora runs on Linux, Windows, macOS, Android, and iOS via Tauri, plus PWA in browsers.

## Goals / Non-Goals

**Goals:**
- Strict allowlist SVG sanitization in TypeScript and pre-sanitization in Rust.
- Local SVG-to-PNG rasterization via `resvg` (`usvg` + `tiny-skia` + `fontdb`).
- Non-blocking execution with `AbortSignal` cancellation and LRU caching.

**Non-Goals:**
- Supporting `<foreignObject>`, embedded HTML, `<script>`, or external image/font fetching.

## Decisions

- **`resvg` over headless Chromium / Node**: `resvg` is pure Rust, dual-licensed Apache-2.0/MIT, has zero C++ dependencies, and cross-compiles cleanly to Linux, Windows, macOS, Android, and iOS.
- **Security**: Reject `<!DOCTYPE`, `<!ENTITY`, `<script>`, `<foreignObject>`, `on*`, `javascript:`, `http://`/`https://`/`file://` in both TS and Rust. Enforce 256 KB input cap and 2048×2048 output cap.
- **Failure Behavior**: Return typed sanitization/render errors without crashing the WebView or blocking the main thread.

## Risks / Trade-offs

- [Mobile WebViews or headless test environments may lack system fonts] → Load system fonts via `fontdb` and configure sensible sans-serif fallbacks; handle zero-font test environments gracefully.

## Verification Requirements

- Adversarial security tests covering XSS, XXE, SSRF, `foreignObject`, CSS injection, and billion-laughs/complexity bombs pass 100%.
- `cargo test --manifest-path src-tauri/Cargo.toml visuals` passes native `resvg` rasterization and security rejection tests.
