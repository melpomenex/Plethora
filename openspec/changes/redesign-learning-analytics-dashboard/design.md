# Technical Design: Redesign Learning Analytics Dashboard

## Information Architecture

Extend `AnalyticsTab.tsx` using a clean section tab bar (`Overview`, `Learning Sessions`, `Memory & Reviews`, `Reading & Media`, `Study Plans`, `Habits & Goals`, `Learning Insights`) and a sticky **Global Filter Bar** (`DateRange`, `Compare Previous Period`, `Mode: All | Guided | Independent`, plus collapsible secondary filters for `Category/Subject`, `Modality`, `Study Plan`, `Preset`).

## Progressive Disclosure & Customization

- Casual learners see a focused Overview (6 key KPIs + top 4 charts + recent sessions + top insights) without being overwhelmed.
- Users can toggle/hide sections or advanced metrics via `analyticsPreferences` persisted in `settingsStore` / `localStorage`.
- Every metric card has an info button (`MetricInfoTooltip`) showing the formal `METRIC_REGISTRY` definition, formula, and `measured` / `estimated` / `inferred` badge.

## Charting & Accessibility

- Reuse existing SVG/Tailwind/Recharts patterns in `src/components/analytics/` without adding heavy dependencies.
- Every chart provides `aria-label`, keyboard-accessible data summary/table fallback or tooltip, and explicit empty states when data is insufficient.
