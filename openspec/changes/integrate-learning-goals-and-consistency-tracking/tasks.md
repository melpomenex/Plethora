## 1. Versioned Goal Persistence
- [ ] 1.1 Add `learning_goal_target_versions` table in migration `175` and repository methods for versioned target updates and historical attainment queries.
- [ ] 1.2 Expose Tauri commands and `src/api/analytics.ts` functions for goal targets, historical attainment, and streak/consistency preferences.

## 2. Habits & Goals UI Integration
- [ ] 2.1 Build `HabitsAndGoalsSection.tsx` in Analytics showing learning days, optional streaks, time-of-day/day-of-week patterns, and goal adherence history.
- [ ] 2.2 Ensure goals and streaks are completely optional and can be disabled without affecting core learning or analytics.
- [ ] 2.3 Write unit and DB tests verifying historical goal attainment uses the target active during that past period.
