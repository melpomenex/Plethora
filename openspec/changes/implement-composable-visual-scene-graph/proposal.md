## Why

Writing raw pixel coordinates in SVG is error-prone for inexpensive text-only models. A declarative, composable scene graph with relative positioning, constraints, automatic layered layout, connector routing, and FigTree-style recursive subfigures lets models focus on structure while Plethora handles geometry.

## What Changes

- Implement `SceneGraphSpec` (`src/lib/visuals/scene/types.ts`), deterministic layout & constraint solver (`layout.ts`), FigTree-style recursive subfigure composer with named ports (`composer.ts`), and SVG compiler + batched patch operations (`compiler.ts`).
- Include a safe `svgFragment` escape hatch and `specialized` embedding so arbitrary custom paths and verified chemistry/math components compose seamlessly.

## Capabilities

### New Capabilities
- `composable-visual-scene-graph`: Declarative scene graph, relative/constraint positioning, DAG layout, orthogonal/curved routing, recursive subfigures, and batched edits.

### Modified Capabilities

## Impact

- Affected code: `src/lib/visuals/scene/types.ts`, `src/lib/visuals/scene/layout.ts`, `src/lib/visuals/scene/composer.ts`, `src/lib/visuals/scene/compiler.ts`.
