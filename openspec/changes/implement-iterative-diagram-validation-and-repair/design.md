## Context

See `proposal.md` — Why. Inspired by LearnHarness's render-inspect-revise loop, adapted to work first-class with text-only models as well as vision-capable models.

## Goals / Non-Goals

**Goals:**
- Detect structural, visual, security, and domain-specific issues deterministically.
- Fix mechanical issues locally in Tier 2 (zero LLM calls).
- Provide concise diagnostics for Tier 3 revision (text geometry summary or raster PNG when vision is enabled).

**Non-Goals:**
- Claiming universal semantic verification for arbitrary illustrations where no deterministic domain oracle exists.

## Decisions

- **Distinguish validation axes**: `structuralValid`, `visualQualityScore`, `scientificallyChecked`, and `issues[].category` are tracked separately so rendering success is never conflated with scientific truth.
- **Failure Behavior**: Bounded retries (`maxRevisions: 2` default), `AbortSignal` propagation, and clean fallback preserving text.

## Verification Requirements

- Unit tests cover label overlap detection, intentional Venn overlap allowance, out-of-bounds viewBox expansion, text-only revision loop, vision-assisted revision loop, physics prose contradiction, and budget exhaustion.
