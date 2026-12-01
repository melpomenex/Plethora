## Why

Plethora already has a Health Vault (`src-tauri/src/health/`) and `LearningInsightsTab.tsx` for sleep records, strictly isolated from `learning_events`. Users who opt into sleep data comparisons should be able to explore statistical associations between sleep duration/consistency and observed recall, session completion, and review response time — without ever violating the Health Vault boundary, making causal/medical claims, or transmitting health data to cloud AI.

## What Changes

- Extend Health Vault correlation analysis (`src-tauri/src/health/` & `LearningInsightsTab.tsx` + opt-in summary link in `AnalyticsTab.tsx`) to compute:
  - Previous-night sleep duration vs subsequent-day observed recall success rate.
  - Sleep duration vs guided session completion rate.
  - Sleep consistency vs learning consistency.
  - Sleep duration vs review response time.
- Respect local time zones, overnight sleep episodes, missing sleep days, provider semantic differences, minimum sample sizes ($\ge 10$ paired days), and explicit non-causal / non-clinical disclaimers.
- Keep the feature strictly opt-in (`sleepCorrelationOptIn` preference, default off), ensuring zero sleep data enters `learning_events` or cloud AI requests without separate explicit permission.

## Capabilities

### New Capabilities
- `sleep-learning-correlation`: Opt-in, Health-Vault-isolated correlation analysis between sleep records and learning session/recall metrics.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `expand-learning-analytics-metrics`, `persist-guided-learning-session-history`.
- **Downstream**: `validate-learning-analytics-end-to-end`.
