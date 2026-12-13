## MODIFIED Requirements

### Requirement: Grade-Differentiated Tactile Signatures
Whole documents SHALL emit no grade feedback. The system SHALL retain existing signatures for independently graded entities.

#### Scenario: Rating Again triggers warning resistance sensation
- **WHEN** the user presses 1 on a document
- **THEN** no Again grade or warning is emitted

#### Scenario: Rating Hard triggers firm resistance snap
- **WHEN** the user presses 2 on a document
- **THEN** no Hard grade or resistance is emitted

#### Scenario: Rating Good triggers crisp success pulse
- **WHEN** the user presses 3 on a document
- **THEN** no Good grade or success is emitted

#### Scenario: Rating Easy triggers celebratory double-pulse
- **WHEN** the user presses 4 on a document
- **THEN** no Easy grade or celebration is emitted

#### Scenario: Dismissing a document triggers sharp clip
- **WHEN** a document is dismissed
- **THEN** use only existing enabled non-grade dismissal feedback

### Requirement: Queue Rating Milestone Celebrations
Document actions SHALL neither increment graded milestones nor trigger grade celebrations.

#### Scenario: Reaching a review streak milestone in Queue
- **WHEN** a document decision crosses a count threshold
- **THEN** leave the review streak and grade feedback unchanged

#### Scenario: Queue session completion
- **WHEN** the last document is deferred
- **THEN** announce session end without a grade celebration

### Requirement: Tactile Settings and Hardware Gating
Tactile feedback for Queue actions MUST strictly respect user haptics enablement and intensity settings, and MUST fail silently on unsupported hardware or when disabled.

#### Scenario: Haptics disabled in settings
- **WHEN** `settings.haptics.enabled` is false
- **THEN** no tactile feedback SHALL be emitted on orb press, drag, dock, or reading action

#### Scenario: Intensity scaling
- **WHEN** `settings.haptics.intensity` is set to "subtle", "standard", or "strong"
- **THEN** native motor output amplitude and duration SHALL scale in accordance with the configured intensity
