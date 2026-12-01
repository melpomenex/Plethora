## 1. Global Filters & Analytics Store
- [ ] 1.1 Extend `src/stores/analyticsStore.ts` with `AnalyticsFilterState` (date preset/custom range, `comparePrevious`, `modeScope`, `modality`, `category`, `studyPlanId`, `presetId`, `section`) and parallel/cached loading.
- [ ] 1.2 Build `AnalyticsFilterBar.tsx` and `MetricInfoTooltip.tsx` backed by `METRIC_REGISTRY`.

## 2. Section Views & Visualizations
- [ ] 2.1 Refactor `src/components/tabs/AnalyticsTab.tsx` into the 7-section layout with progressive disclosure and section visibility toggles.
- [ ] 2.2 Implement/extend visualizations: `StackedActivityChart`, `ModalityBreakdownChart`, `TimeOfDayHeatmap`, `RatingDistributionChart`, `RetentionTrendChart`, `SessionDurationChart`, `PlannedVsActualChart`, `ExamPerformanceChart`, and `EmptyAnalyticsState`.
- [ ] 2.3 Write UI tests for filtering, mode switching, empty/loading/error states, metric explanations, and responsive rendering.
