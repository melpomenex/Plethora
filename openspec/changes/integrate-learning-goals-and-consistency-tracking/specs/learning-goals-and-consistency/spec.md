## ADDED Requirements

### Requirement: Historical goal attainment uses period-active targets
Plethora SHALL evaluate historical daily and weekly goal attainment using the goal target configuration active during that historical period rather than retroactively applying the user's newest target.

#### Scenario: Updating daily goal preserves past attainment
- **WHEN** a user had a 20-minute daily goal last week (achieving 25 minutes/day) and raises the goal to 45 minutes today
- **THEN** last week's historical goal attainment continues to show as met (125% of 20 minutes)

### Requirement: Optional goals and streaks
Plethora SHALL allow users to ignore goals entirely and to disable streaks and gamification without degrading learning workflows or analytics.

#### Scenario: Disabling streaks hides streak indicators
- **WHEN** a user disables streaks in preferences
- **THEN** streak counters and gamified badges are hidden from the Dashboard and Analytics views
