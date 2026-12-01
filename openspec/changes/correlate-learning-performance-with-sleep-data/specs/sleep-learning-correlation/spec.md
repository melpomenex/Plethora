## ADDED Requirements

### Requirement: Opt-in Health-Vault-isolated sleep and learning correlation
Plethora SHALL allow users who have imported or logged sleep data to opt into observational comparisons with recall performance, session completion, and review response time, while preserving strict Health Vault isolation and minimum sample thresholds.

#### Scenario: Sleep correlation disabled by default and suppressed on sparse data
- **WHEN** a user has not opted into sleep-learning comparisons or has fewer than 10 paired days of sleep and learning data
- **THEN** no sleep-based correlations are displayed in Analytics and no sleep data is written to `learning_events` or transmitted to cloud AI
