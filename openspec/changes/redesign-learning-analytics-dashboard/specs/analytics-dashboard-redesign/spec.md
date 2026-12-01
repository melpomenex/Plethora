## ADDED Requirements

### Requirement: Unified multi-section Analytics dashboard with global filters
Plethora SHALL integrate Overview, Learning Sessions, Memory & Reviews, Reading & Media, Study Plans, Habits & Goals, and Learning Insights into the existing Analytics page, governed by consistent global date-range, previous-period comparison, learning-mode (`all`, `guided`, `independent`), and entity filters.

#### Scenario: Switching learning mode filter updates metrics and charts
- **WHEN** a user selects "Guided sessions only" in the Analytics filter bar
- **THEN** KPIs, charts, and session metrics update to reflect only guided-session activity while preserving "Unavailable" states for unsupported combinations

### Requirement: Transparent metric definitions and accessible visualizations
Every displayed metric and chart SHALL expose its definition, unit, and epistemic kind (`measured`, `estimated`, `inferred`), and provide accessible labels and meaningful empty states.

#### Scenario: Empty dataset displays informative empty state
- **WHEN** a user selects a date range with no recorded learning activity
- **THEN** charts and sections display clear empty states rather than broken axes or fabricated zeros
