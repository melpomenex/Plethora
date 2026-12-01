## 1. Opt-In Sleep Correlation Engine
- [ ] 1.1 Extend `src-tauri/src/commands/health.rs` to include guided session completion rate and review response time alongside recall performance in `get_learning_insights`, gated by explicit user opt-in and $\ge 10$ paired days.
- [ ] 1.2 Add opt-in toggle and non-causal/non-clinical correlation summary card in `AnalyticsTab.tsx` (Habits & Goals) linking to `LearningInsightsTab.tsx`, preserving Health Vault isolation.
- [ ] 1.3 Write unit and boundary tests verifying Health Vault isolation, local-date overnight pairing, insufficient-sample suppression, and zero cloud AI leakage.
