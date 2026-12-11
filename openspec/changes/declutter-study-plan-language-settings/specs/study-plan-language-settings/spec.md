## ADDED Requirements

### Requirement: Language settings do not occupy ordinary plan space
Study Plan language controls SHALL follow the existing Language Learning setting and start collapsed when available.

#### Scenario: Language Learning is turned off
- **WHEN** opening or creating a Study Plan while Language Learning is off
- **THEN** no language disclosure or fields appear
- **AND** existing profile links and learning progress are not changed

#### Scenario: Language Learning is turned on
- **WHEN** opening or creating a Study Plan while Language Learning is on
- **THEN** one collapsed disclosure offers to link or manage a language profile
- **AND** opening it exposes the existing optional controls

#### Scenario: Unlinking a plan
- **WHEN** a user selects None and saves the plan language settings
- **THEN** the plan link, proficiency, and focus are cleared
- **AND** the language-learning profile is retained
