# Design: Knowledge Universe Theme

## Data Mapping (`universeMapper.ts`)
Pure function `buildUniverseModel(input: UniverseDataInput): UniverseModel`:
- Accepts real documents, collections/tags, study plans, and review counts from local stores/queries (no fabricated data).
- Uses deterministic FNV-1a spatial hashing on entity IDs so stars/galaxies remain in stable positions across sessions.
- Applies Level-of-Detail (LOD) clustering: caps rendered foreground stars/nodes (e.g., max 180 active nodes in ambient backdrop, clustered into nebulae/galaxies for large libraries) and performs viewport culling.
- Never dims or penalizes nodes for inactivity; recent activity adds a gentle warm halo without claiming mastery validity.

## Dual Representation
1. **Ambient Backdrop**: Lightweight Canvas2D/layered renderer showing the user's constellations, galaxies, and gentle starlight drift.
2. **Interactive Explorer**: Optional modal/view accessible from the Theme/Universe badge where users can hover celestial objects to see the real document/study plan title and click to open it.
