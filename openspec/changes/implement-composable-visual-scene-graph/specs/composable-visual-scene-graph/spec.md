## ADDED Requirements

### Requirement: Composable scene graph with relative positioning and constraints
Plethora SHALL compile `SceneGraphSpec` JSON containing stable object IDs, shapes, paths, text/math labels, groups, relative positioning (`rightOf`, `leftOf`, `above`, `below`), alignment/distribution constraints, connectors, safe `svgFragment` escape hatches, and `specialized` embeds into sanitized SVG.

#### Scenario: Model specifies relative positioning without pixel math
- **WHEN** a model emits two objects with `position: { rightOf: "source", gap: 48 }` and a connection `{ from: "source", to: "destination", label: "Transformation" }`
- **THEN** the layout engine computes non-overlapping coordinates, routes the connector cleanly, and compiles a valid sanitized SVG with `data-object-id` attributes.

### Requirement: Recursive subfigure decomposition
The scene graph SHALL support FigTree-inspired nested `subfigure` nodes with local coordinate systems and named `ports` that are compiled and validated independently before assembly.

#### Scenario: Complex multi-block architecture uses recursive subfigures
- **WHEN** a `SceneGraphSpec` defines a `Transformer` diagram composed of `subfigure` blocks (`embeddings`, `attention`, `ffn`) connected via named ports
- **THEN** each subfigure is laid out in local coordinates and connected cleanly in the parent coordinate space.
