## Why

Plethora's knowledge graph, documents, collections, flashcards, and study plans represent a rich personal learning ecosystem. The flagship **Knowledge Universe** theme transforms this real local learning data into a living, deterministic astronomical backdrop and optional interactive universe explorer—without fabricating mastery scores or punishing inactivity.

## What Changes

- Implement `knowledge-universe` theme in `src/themes/collections/dynamic.ts` and its data-driven projection module `src/themes/knowledgeUniverse/universeMapper.ts`.
- Map real local Plethora entities (collections/subjects -> galaxies/star systems, documents -> stars/planets, concepts/tags -> celestial objects, relationships -> constellation lines, completed study plans -> developed constellations, recent learning activity -> subtle illumination).
- Render a lightweight ambient backdrop in `EFFECT_REGISTRY` (`knowledge-universe`) with deterministic spatial hashing, LOD clustering, and viewport culling for large libraries, plus an optional interactive universe modal/explorer allowing click-to-navigate to associated learning material.

## Capabilities

### New Capabilities
- `knowledge-universe-theme` defines the deterministic mapping from local Plethora learning data to astronomical structures, LOD/culling constraints, interactive navigation, and ambient backdrop rendering.

## Impact

- **Application**: `src/themes/knowledgeUniverse/`, `src/components/common/ambient/renderer/layered/knowledgeUniverseScene.ts`, `src/components/themes/KnowledgeUniverseExplorer.tsx`.
- **Privacy & Integrity**: 100% local-first; never fabricates relationships or mastery claims; non-punitive for inactivity.
