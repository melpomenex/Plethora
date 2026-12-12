## Context

See `proposal.md` — Why.

## Goals / Non-Goals

**Goals:**
- 200+ distinct tasks across Math, Physics, Chemistry, Biology, CS, Engineering, Economics, Geography, Philosophy, History/Linguistics/Conceptual.
- Measure structural validity, security pass rate (100% target), layout quality, repair effectiveness, latency, and token/cost estimates.
- Honest reporting of live-model availability.

**Non-Goals:**
- Fabricating or mocking live-model benchmark scores.

## Decisions

- **ESM Node script (`run-benchmark.mjs`)**: Runs directly with Node 26 without requiring extra build steps; outputs inspectable HTML + JSON.

## Verification Requirements

- `node scripts/visual-benchmark/run-benchmark.mjs --mode=deterministic` exits 0 with 200+ tasks evaluated and 100% security fixture pass rate.
