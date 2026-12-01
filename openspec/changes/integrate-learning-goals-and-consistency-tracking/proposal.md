## Why

Plethora has `learning_goals` (migration 170), `reading_goals` (migration 173), and `motivation_preferences` (migration 173), but lacks unified daily/weekly measurable learning goals across all modalities (active minutes, cards reviewed, reading time, Study Plan objectives, sessions), versioned goal history so past attainment is evaluated against the goal active at that time, and user-controllable opt-out of streaks/gamification.

## What Changes

- Extend goal persistence (`learning_goal_targets` / `learning_goal_history` in migration `175`) so daily and weekly targets (minutes, flashcards, reading minutes, Study Plan objectives, sessions) are versioned with `effective_from` / `effective_to` timestamps and `rest_days_mask`.
- Compute historical goal attainment by joining each day/week against the goal configuration active during that period, never retroactively applying today's target to past weeks.
- Integrate with `motivationStore.ts` / `AnalyticsTab` Habits & Goals section, allowing casual learners to ignore goals completely or disable streaks/gamification independently.

## Capabilities

### New Capabilities
- `learning-goals-and-consistency`: Optional, versioned daily/weekly learning goals, rest-day-aware streaks, and historical goal attainment tracking.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `expand-learning-analytics-metrics`.
- **Downstream**: `redesign-learning-analytics-dashboard`, `derive-personalized-learning-insights`.
