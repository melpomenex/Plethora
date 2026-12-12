# Plethora Universal AI Diagram Generation & Visual Reasoning Engine — Architecture & ADR

## 1. Architecture Decision Record (ADR)

### Prior Art & Dependency Licensing Evaluation

| Project / Library | License | Decision | Rationale |
|---|---|---|---|
| **LearnHarness** (`amosblomqvist/learnharness`) | Open-source reference | **Adapted (Architecture)** | Adopted its dedicated visual-maker role, deterministic SVG pre-flight repairs (missing `xmlns`, HTML entity normalization), and bounded render-inspect-revise loop without copying proprietary code. |
| **Glyphic** (`MS-Teja/Glyphic`) | `@glyphicjs/core`: **FSL-1.1-ALv2** (source-available, non-compete); `@glyphicjs/schema`: MIT | **Rejected as dependency; Adapted conceptually** | `@glyphicjs/core` is Node-only, bundles native rasterizers unsuitable for mobile WebViews, and carries FSL-1.1-ALv2 restrictions. We implement our own MIT-compatible TypeScript scene graph + Rust `resvg` runtime. |
| **resvg / usvg / tiny-skia** (`linebender/resvg`) | **Apache-2.0 OR MIT** | **Adopted (Rust Tauri backend)** | Pure Rust with zero C++ dependencies; cross-compiles cleanly to Linux, Windows, macOS, Android, and iOS; deterministic SVG-to-PNG rasterization without Chromium or Node.js. |
| **FigTree** (`yepengliu/FigTree`) | Academic open-source reference | **Adapted (Algorithm)** | Adopted recursive decomposition of complex figures into independently validated `subfigure` nodes with local coordinate spaces and named `ports` for parent assembly. |
| **Penrose** (`penrose/penrose`) | MIT | **Adapted conceptually; Rejected as bundle dependency** | Adopted declarative spatial constraints (`align`, `distribute`, `rightOf`, `sameSize`, `inside`) in pure TS rather than bundling Penrose's heavy browser optimization/MathJax runtime. |
| **ELK.js** (`kieler/elkjs`) | **EPL-2.0 OR GPL-3.0-or-later** | **Rejected** | ~2.1 MB minified (~450 KB gzip) exceeds Plethora's entry/dist bundle budget and introduces EPL/GPL copyleft obligations; replaced with a lightweight pure-TS Sugiyama-style layered DAG layout (~15 KB). |
| **Mermaid** (`mermaid-js/mermaid`) | MIT | **Rejected** | ~1.5 MB minified, heavy parser/runtime footprint, and brittle text DSL for inexpensive LLMs. |
| **D2** (`terrastruct/d2`) | MPL-2.0 | **Rejected** | Go binary / heavy Wasm payload unsuitable for mobile/Tauri offline bundling. |
| **RDKit.js** (`rdkit/rdkit-js`) | BSD-3-Clause | **Deferred / Not bundled** | Multi-MB Wasm payload; Plethora already uses `smiles-drawer` (2.4.2) + consented `src/lib/chemistry/pubchem.ts` lookup cleanly within bundle budgets. |
| **Mafs (0.21.0) & JSXGraph (1.14.4)** | MIT / LGPL-3.0 | **Preserved** | Existing lazy-loaded mathematical plotters in `InteractiveMathPlot.tsx` remain intact. |

---

## 2. Conceptual Pipeline & Progressive Execution Tiers

```text
User Question / Document Passage
        │
        ▼
Plethora Conversational Pipeline (Assistant, Doc Q&A, Ask Library, Study Plans, Tutor, etc.)
        │
        ▼
Visual Intent & Protocol Extraction (plethora-visual | plethora-diagram | plethora-svg)
        │
        ├──► Tier 1: Direct Deterministic Render (0 extra LLM calls)
        │      ├── Specialized (sequence, graph, incline, molecule, quadratic)
        │      ├── Composable Scene Graph (layout + ports + routing → SVG)
        │      ├── Arbitrary SVG (allowlist sanitizer + geometry check)
        │      └── Declarative Interactive Widget (safe expression AST + static SVG fallback)
        │
        ├──► Tier 2: Zero-Inference Local Auto-Repair (0 extra LLM calls)
        │      └── Fix xmlns, entities, viewBox expansion, minor label nudging, markers
        │
        ├──► Tier 3: Bounded Model-Assisted Revision (≤ maxRevisions, privacy/budget gated)
        │      ├── Text-only models: structured ValidationReport + GeometrySummary
        │      └── Vision-capable models (when permitted): rasterized PNG + diagnostics
        │
        └──► Tier 4: Recursive Subfigure Composition (FigTree-style)
               └── Independent subfigure layout/validation + named port assembly
        │
        ▼
Validated VisualArtifactV2 (schemaVersion: 2)
        │
        ├──► Inline Presentation (UniversalDiagramCard + ExpandedDiagramDialog)
        └──► Durable Persistence (SQLite visual_diagram_artifacts / IndexedDB)
```

---

## 3. Tool Protocol & Model-Agnostic Invocation

### Consolidated Visual Tool Surface (`src/lib/visuals/agent/tools.ts`)
- `get_visual_capabilities`: Returns active model capabilities (`reasoning`, `nativeToolCalling`, `structuredOutput`, `vision`, `maxContextTokens`) and available renderers.
- `get_diagram_schema`: Returns concise schema documentation on demand for `svg`, `scene`, `interactive`, or `specialized` without bloating every system prompt.
- `create_diagram` / `write_svg` / `edit_svg`: Create or patch arbitrary SVG (`edit_svg` supports targeted ID/attribute/search-replace updates).
- `create_scene` / `patch_scene`: Create or batch-update `SceneGraphSpec` (`add_objects`, `update_objects`, `remove_objects`, `apply_constraints`).
- `render_diagram` / `inspect_diagram` / `validate_diagram` / `publish_diagram`: Rasterize locally via `resvg` (or Canvas2D fallback), run deterministic geometry/scientific checks, and emit a `VisualArtifactV2`.

### Streaming Structured-Text Fallback (`src/lib/visuals/agent/protocol.ts`)
Models without native tool calling emit:
- ```` ```plethora-visual\n{...}\n``` ```` (legacy v1 `LessonVisual`, 100% preserved)
- ```` ```plethora-diagram\n{...}\n``` ```` (v2 envelope: `svg`, `scene`, `interactive`, `specialized`, or `patch`)
- ```` ```plethora-svg\n<svg ...>...</svg>\n``` ```` (direct arbitrary SVG)
- Tagged fallback `<plethora-diagram>...</plethora-diagram>` or bare `plethora-diagram` + balanced JSON.

Ordinary ```` ```svg ```` or ```` ```json ```` code examples are **never** treated as executable or renderable diagrams.

---

## 4. Security Architecture (Defense in Depth)

1. **Untrusted Input Boundary**: Every model-generated SVG, scene `svgFragment`, imported annotation, and persisted payload is sanitized via `sanitizeSvg()` (`src/lib/visuals/svg/sanitizer.ts`) and pre-checked in Rust (`src-tauri/src/visuals/renderer.rs`).
2. **Strict Allowlist**: Only safe graphical SVG elements (`svg`, `g`, `defs`, `symbol`, `use` with local `#id`, `marker`, `clipPath`, `mask`, `linearGradient`, `radialGradient`, `stop`, `pattern`, `title`, `desc`, `path`, `line`, `polyline`, `polygon`, `rect`, `circle`, `ellipse`, `text`, `tspan`) and safe attributes are permitted.
3. **Blocked Vectors**: `<!DOCTYPE`, `<!ENTITY` (XXE), `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<animate*>`, `<set>`, `on*` event handlers, `javascript:`, `data:text/html`, external `http://`/`https://`/`file://` URLs, and CSS `@import`/`expression`/`url(...)`.
4. **Resource Caps**: Max 256 KB SVG input, max 1500 elements, max depth 24, max 4000 path commands, max 2048×2048 rasterization output, `AbortSignal` cancellation.
5. **Safe Interactive Math**: Recursive-descent expression parser (`src/lib/visuals/interactive/expression.ts`) with zero `eval` or `new Function`.
6. **Privacy & Disclosure**: Respects `strictLocalOnly`, `enforceAssistantPrivacyAndConsent`, `ensureCloudAiDisclosure`, and never silently switches local → cloud or cheap → frontier.

---

## 5. Extending the Engine

- **Adding a new specialized renderer**: Add a variant to `VisualArtifactV2['payload']` in `src/lib/visuals/types.ts`, implement its deterministic SVG compiler/validator, and register it in `UniversalDiagramCard.tsx` (or `LessonIllustration.tsx`).
- **Adding a new conversational AI surface**: Render assistant/tutor responses through `<AssistantResponseContent />` (or `<UniversalDiagramCard />`) and include `INLINE_VISUAL_INSTRUCTION` in the surface's prompt builder.
