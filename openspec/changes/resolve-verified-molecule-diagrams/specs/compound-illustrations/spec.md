## ADDED Requirements

### Requirement: Source-backed compound illustrations
Chat and lesson diagram surfaces SHALL accept a bounded exact compound name rather than executable markup or a model-supplied structure. Existing built-in structures SHALL still render offline. For other names, the app SHALL resolve approved lookups through PubChem and draw a local SVG from source-verified structural data with its source record. If the structure is outside the renderer’s supported envelope, the app SHALL use only a labeled provider reference depiction, never infer missing atoms or bonds.

#### Scenario: Lookup from a natural question
- **WHEN** a model response requests a diagram for aspirin and the learner chooses Look up structure
- **THEN** the app sends the displayed compound name to PubChem, draws the matched compound, and identifies its source record
- **AND** it sends no conversation, document excerpts, or provider credentials to PubChem

#### Scenario: No automatic external transfer
- **WHEN** a chat containing an unfamiliar compound request is opened, replayed, or expanded without a lookup click
- **THEN** the app makes no additional external request

#### Scenario: Multiple exact-name matches
- **WHEN** PubChem returns several records for the name
- **THEN** the app presents record titles, formulas, and identifiers without drawing any until the learner picks one

#### Scenario: Compound drawing unavailable
- **WHEN** a name has no match, is too broad, or the provider cannot return a usable structure
- **THEN** the app explains what happened, preserves the answer text, and does not substitute a guessed structure
