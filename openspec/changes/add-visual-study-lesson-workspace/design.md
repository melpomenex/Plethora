## Context

Study Plans already has a durable lesson and a source-authorized tutor. The local Diagram Lab proved the incline exercise at 1366×768. Production should look like that one-column flow, using app theme tokens, not a permanent wide chat.

## Goals / Non-Goals

- Keep question, visual, reply and inline feedback in order.
- Preserve current Study Plan data and permissions.
- Exclude execution of model-provided markup, styles, scripts, URLs or expressions. The first generated visuals use bounded flow and numeric plot data; no automatic chemistry, graph-library migration, or medical illustrations.

## Decisions

- Curated sample is separate from a learner's plan progress; objective checking uses an answer key, hints progressively reveal forces and transfer hides hints. The optional reasoning is not scored.
- Real lessons keep the existing answer draft and checkpoint APIs. A single newest valid diagram is rendered as inert app-owned SVG. A missing/invalid diagram never blocks text.
- Source previews show current excerpts only, respect stale scope, support Escape and focus return, and don't invoke a model. Wide layout is gated on available container width.
- Package a local AppImage only. Test in isolated data directories before an atomic swap, with the previous executable retained.

## Risks / Trade-offs

Diagrams are not proof of semantic correctness; model visuals are labeled illustrations. Existing lesson providers may omit structured visuals. A text-only result remains usable. Layout and native packaging checks are separate gates.
