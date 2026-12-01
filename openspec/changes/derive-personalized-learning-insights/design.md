# Technical Design: Derive Personalized Learning Insights

## Deterministic Insights Engine

Each insight generator is a pure, testable function taking verified `AnalyticsSnapshot` + `SessionHistory` + `GoalProgress` and returning `LearningInsight | null`:
- `id` / `dedupeKey`: stable key (e.g. `habit:shorter_sessions_higher_completion:30d`).
- `category`: `'progress' | 'memory' | 'habit' | 'balance' | 'study_plan' | 'goal'`.
- `evidence`: `{ sampleSize, observationDays, confidence: 'high' | 'moderate' | 'preliminary', supportingMetrics, comparisonPeriod }`.
- `suggestedAction`: optional structured action (`{ label, actionType, payload }`) such as opening a deck, starting adaptive practice, or applying a guided session duration suggestion.

## Statistical Validity Thresholds

- `MIN_SESSIONS_FOR_HABIT = 5` (never infer preferred time or length from 1-2 sessions).
- `MIN_REVIEWS_FOR_RETENTION_INSIGHT = 20` per comparison group.
- `MIN_DAYS_FOR_TREND = 7`.
- Non-causal phrasing enforced in all habit/correlation templates (e.g. "associated with", never "causes").

## Guided Session Feedback Loop & Optional AI Reports

- `SessionRecommendationBanner` reads top actionable session-related insights and offers a one-click **Apply** button that updates the *next* session's draft configuration only when the user explicitly clicks it.
- Optional AI reports pass a serialized `VerifiedAnalyticsDigest` (aggregated numbers only, zero raw document text, zero health/sleep data unless separately permitted, respecting `is_ai_excluded`) to Plethora's existing AI provider layer and cache by `(period, filterHash)` in `localStorage`/SQLite.
