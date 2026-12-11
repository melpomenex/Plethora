## 1. Scope
- [x] 1.1 Specify the reader and Study Plans feature, not the canned prototype.
- [x] 1.2 Validate the change strictly before implementation.

## 2. Build
- [x] 2.1 Implement and verify a scoped visual tutoring task, bounds, source matching and consent.
- [x] 2.2 Implement guided and independent lesson state, source context and existing checkpoint integration.
- [x] 2.3 Connect reader selection and Study Plans routes; verify real workflow without sample dependence.
- [ ] 2.4 Verify intended diagram engines and safe fallbacks, including physics, chemistry and figure anchors.

- [x] 2.5 Enable optional inline visuals in the shared chat and grounded-answer pipeline.

## 3. Verify and deliver
- [x] 3.1 Test real-input workflows with provider fixtures, denial, stale scope, retry, independent transfer and viewport fit.
- [x] 3.2 Compile, exercise the native AppImage, back up and replace the existing launch target.

### Verification notes

- The shared renderer uses bounded JSON for sequence and relationship diagrams, a physics incline template, Mafs/JSXGraph plots, and a small SmilesDrawer catalog. It does not execute generated SVG, markup, or expressions.
- Figure pixel anchors and a production Glyphic layout adapter are still open. The reviewed Glyphic core is Node-only and brings a native rasterizer; it is not bundled into the webview.
- Source-linked lessons verify literal quote membership and respect the model's source/cost preflight. Grounded model fixtures verify the guided flow and text fallback. A live model quality review remains separate.
- Focused Vitest: 43 passed. Browser: 5 passed, including both math renderers, responsive layouts, expansion, and molecule/force drawings. TypeScript passed.
- Wider earlier Study Plans and schema sweep: 734 passed, 29 failed identically on untouched HEAD (12 affected test files). Those failures were not changed here.
