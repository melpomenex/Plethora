## Context

See `proposal.md` — Why.

## Goals / Non-Goals

**Goals:**
- Provide a zero-bloat deterministic layout engine (layered DAG + relative positioning + constraint alignment + connector routing) without bundling 2+ MB `elkjs` or `mermaid` into the entry chunk.
- Support FigTree-style recursive `subfigure` composition with named ports.
- Support batched patch operations (`add_objects`, `update_objects`, `remove_objects`, `apply_constraints`).

**Non-Goals:**
- Replacing `InteractiveMathPlot` or `MoleculeVisual`.

## Decisions

- **Pure TypeScript topological + Sugiyama-style layered layout**: Keeps bundle footprint under ~15 KB instead of ~2.1 MB `elkjs` (which also carries EPL-2.0/GPL-3.0 copyleft).
- **Security**: `svgFragment` inside scenes passes through `sanitizeSvg`.

## Verification Requirements

- Unit tests verify relative positioning, DAG layout, orthogonal/curved routing, recursive subfigure port resolution, and batched patch operations.
