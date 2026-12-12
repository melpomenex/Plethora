## Why
Real model-generated SVGs start off-screen in narrow Plethora conversations because the figure has a viewport-based minimum width.
## What Changes
- Fit inline diagrams to the actual conversation pane.
- Fit the initial expanded diagram to its canvas, including SVGs with only a viewBox.
- Replay the two saved M4 diagrams alongside an offline regression fixture.
## Impact
- Affected specs: universal-ai-surface-diagrams
- Affected code: shared diagram styles and expanded dialog, browser replay tests.
