## ADDED Requirements

### Requirement: Strict allowlist SVG sanitization
Plethora SHALL treat all model-generated, imported, or persisted SVG as untrusted input and sanitize it against a strict element and attribute allowlist before rendering or rasterization.

#### Scenario: Malicious SVG payloads are neutralized or rejected
- **WHEN** an SVG contains `<script>`, `onload`/`onclick` handlers, `<foreignObject>`, `<!ENTITY>` XXE declarations, `javascript:` URLs, unsafe CSS `url(...)`/`@import`, or external `https://`/`file://` references
- **THEN** the sanitizer strips or rejects the payload with `SECURITY_VIOLATION` and never executes scripts or initiates network/file requests.

#### Scenario: Resource exhaustion payloads are rejected
- **WHEN** an SVG exceeds byte limits (256 KB), element count (1500), nesting depth (24), path command count (4000), or contains non-finite coordinates
- **THEN** the sanitizer rejects it before DOM insertion or rasterization.

### Requirement: Local deterministic rasterization runtime
Plethora SHALL rasterize sanitized SVGs to PNG locally using Rust `resvg` in Tauri builds and Canvas2D fallback in browser/PWA builds, without any external rendering service, Node.js, or Python dependency.

#### Scenario: Native Tauri SVG rasterization succeeds offline
- **WHEN** `render_svg_diagram` is invoked with a valid sanitized SVG and target dimensions
- **THEN** the Rust backend rasterizes it on a blocking worker thread via `resvg` and returns deterministic PNG bytes and dimensions within configured caps (`<= 2048x2048`).
