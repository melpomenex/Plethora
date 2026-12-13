## MODIFIED Requirements

### Requirement: Document postponement uses topic parameters
The system SHALL bypass topic calculations for whole documents and accept explicit date plans only.

#### Scenario: Document postponed with topic parameters
- **WHEN** a document has topicIncrease 40 and priority 70
- **THEN** request a date or fixed shift and calculate no weighted increase

#### Scenario: Document with interval modifier postponed
- **WHEN** a document has modifier 0.5 and a confirmed twelve-day shift
- **THEN** apply all twelve calendar days

### Requirement: Topic eligibility gates filter documents
Automatic and smart engines SHALL exclude all whole documents regardless of legacy thresholds.

#### Scenario: Recently reviewed topic is skipped
- **WHEN** a topic has priority 80 and fifteen repetitions
- **THEN** exclude it as a document, with the same outcome at zero priority and zero repetitions

### Requirement: Simple postpone mode uses linear interpolation
When simple mode is enabled, the system SHALL compute interval increases using direct linear interpolation: for items `increase = round((itemMax - itemMin) * priority / 100)` and `newInterval = itemBase + increase`. Whole documents SHALL be excluded before this calculation. No eligibility checks SHALL be applied in simple mode to remaining supported items.

#### Scenario: Simple postpone with medium priority
- **WHEN** simple mode is enabled, an item has priority 50, itemMin=1, itemMax=100, itemBase=1
- **THEN** increase is `round(99 * 50 / 100) = 50` and new interval is 51
