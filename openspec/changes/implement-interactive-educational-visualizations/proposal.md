## Why

Many STEM concepts (mathematical functions, physics forces/pendulums/waves, probability distributions, and multi-stage algorithms or biological cycles) are far clearer when learners can manipulate parameters or step through stages interactively — without ever executing untrusted model-generated JavaScript.

## What Changes

- Implement a safe recursive-descent mathematical expression parser (`src/lib/visuals/interactive/expression.ts`) with zero `eval` or `new Function`.
- Implement declarative `InteractiveVisualSpec` (`types.ts`), static SVG fallback compiler (`compiler.ts`), and lazy-loaded `InteractiveVisualWidget.tsx` supporting `function-plot`, `physics-sandbox`, `distribution`, and `step-walkthrough`.

## Capabilities

### New Capabilities
- `interactive-educational-visualizations`: Safe declarative interactive math, physics, distribution, and step-walkthrough visualizations with static SVG fallbacks.

### Modified Capabilities

## Impact

- Affected code: `src/lib/visuals/interactive/*`, `src/components/visuals/InteractiveVisualWidget.tsx`.
