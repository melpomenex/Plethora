# Technical Design: Learning Goals and Consistency Tracking

## Versioned Goal History

When a user creates or updates a daily/weekly target (e.g., changing daily active minutes from 20 to 45), we close the previous `learning_goal_target_versions` row (`effective_to = today_utc`) and insert a new version (`effective_from = today_utc`).
- Evaluating historical attainment for date `D` looks up the version where `effective_from <= D AND (effective_to IS NULL OR D < effective_to)`.
- Rest days (`rest_days_mask` bitmask Mon–Sun) preserve streaks without penalizing planned rest days.
- Users can disable `goals_enabled` or `streaks_enabled` in settings/Habits & Goals, hiding streak badges and goal rings cleanly.
