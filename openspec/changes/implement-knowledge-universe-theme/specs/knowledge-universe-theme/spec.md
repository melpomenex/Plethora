## ADDED Requirements

### Requirement: Deterministic local-first knowledge-to-cosmos mapping
The system SHALL map real local Plethora documents, collections, relationships, and study plans into a deterministic `UniverseModel` with bounded node counts, LOD clustering, and zero fabricated metrics.

#### Scenario: Empty or large library renders safely
- **WHEN** the library has 0 items or 5,000+ items
- **THEN** `buildUniverseModel` produces a valid, bounded render list (<= 180 foreground nodes with galaxy clusters) using deterministic spatial coordinates

#### Scenario: Interactive universe navigates to real learning material
- **WHEN** the user selects a star/planet node in the Knowledge Universe explorer
- **THEN** the application navigates to the corresponding local document or study plan
