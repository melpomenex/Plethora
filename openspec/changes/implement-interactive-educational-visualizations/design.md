## Context

See `proposal.md` — Why.

## Goals / Non-Goals

**Goals:**
- Safe expression evaluation (`+`, `-`, `*`, `/`, `^`, trig, `sqrt`, `abs`, `exp`, `ln`, `log10`, `min`, `max`, constants `pi`, `e`) with bounded AST depth and node count.
- Lazy-loaded interactive UI widget (`InteractiveVisualWidget.tsx`) so entry bundle size stays minimal.
- Static SVG fallback for every interactive spec.

**Non-Goals:**
- Executing arbitrary JavaScript or making interactive widgets a dependency of ordinary static SVG generation.

## Decisions

- **Pure TS recursive-descent parser**: Eliminates XSS/code-execution risk and avoids adding `mathjs` (~600 KB) to the bundle.

## Verification Requirements

- Unit tests verify expression evaluation, injection/prototype-pollution rejection, slider updates, and static SVG fallback generation.
