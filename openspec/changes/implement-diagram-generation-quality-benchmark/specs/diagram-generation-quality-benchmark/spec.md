## ADDED Requirements

### Requirement: Reproducible multi-domain visual benchmark
Plethora SHALL include a reproducible benchmark corpus of at least 200 distinct diagram-generation tasks across 10+ subjects, comparing direct SVG, specialized renderers, scene-graph compilation, deterministic repair, and optional vision inspection, without fabricating live-model results when credentials are unavailable.

#### Scenario: Deterministic benchmark executes offline across 200+ tasks
- **WHEN** `node scripts/visual-benchmark/run-benchmark.mjs --mode=deterministic` is executed
- **THEN** all 200+ corpus tasks, security fixtures, and strategy comparisons execute locally and emit a JSON report and HTML gallery under `.bench/visual-benchmark-report/`
- **AND** unconfigured live-model gates are explicitly reported as unverified rather than simulated.
