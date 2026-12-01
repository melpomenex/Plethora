## Why

Raw metrics alone do not tell learners what is working or what to adjust. Plethora needs a local-first, deterministic learning insights engine that works completely offline without an LLM, enforces strict statistical validity thresholds, translates patterns into actionable observations, feeds optional recommendations back into guided sessions, and optionally grounds AI-generated reports in verified local metrics.

## What Changes

- Implement a deterministic **Learning Insights Engine** (`src/lib/analytics/insightsEngine.ts` + Rust/SQLite persistence for dismissals & preferences in `learning_insights_dismissals` / `coach_signal_dismissals`) covering:
  - **Progress insights** (active time change, workload trend, consistency streak, recall rate trend).
  - **Memory insights** (high-lapse deck, difficult topics, growing backlog, recently learned cards needing practice, with direct actions).
  - **Habit insights** (session length vs completion rate, time-of-day recall association, modality completion patterns, preset completion, planned vs available time — explicitly non-causal).
  - **Balance insights** (review vs new-knowledge time, reading backlog, neglected Study Plan objective, unreviewed created cards).
  - **Study Plan insights** (weak assessment evidence, unassessed material, post-practice exam improvement, unresolved knowledge gaps).
  - **Goal insights** (on track for weekly goal, target regularly exceeding actual time, available time shift).
- Enforce **Statistical Validity & Evidence Sufficiency**: minimum sample sizes (e.g., $\ge 5$ sessions for session-length/preset comparisons, $\ge 20$ graded reviews per bucket for recall comparisons, $\ge 7$ days for habit/trend comparisons), suppression on insufficient data, deduplication keys, confidence/sufficiency levels, and dismissal/category opt-out.
- Close the **Feedback Loop** with guided learning sessions: surface evidence-backed suggestions (e.g., adjusting session duration, allocating more review time, revisiting difficult subjects) with explicit user-applied actions (never silently mutating presets or scheduler parameters).
- Support **Optional AI Learning Reports** (daily/weekly/monthly/Study Plan summaries & Q&A) grounded strictly in verified metrics from the local analytics service, respecting cloud consent, privacy redaction (`is_ai_excluded` / `is_local_only`), and caching.

## Capabilities

### New Capabilities
- `deterministic-learning-insights`: Offline statistical insights engine with validity gating, dismissal controls, guided-session feedback suggestions, and optional grounded AI reports.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `expand-learning-analytics-metrics`, `persist-guided-learning-session-history`.
- **Downstream**: `redesign-learning-analytics-dashboard`, `implement-learning-session-history-and-details`.
