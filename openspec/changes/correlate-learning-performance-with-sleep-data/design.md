# Technical Design: Correlate Learning Performance with Sleep Data

## Health Vault Boundary Preservation

- Sleep episodes remain strictly in `src-tauri/src/health/db.rs` (Health Vault).
- The correlation query runs in Rust (`src-tauri/src/commands/health.rs` / `health::reconciliation`), reading aggregated daily learning metrics (recall rate, review response time, session completion rate) from the main repo and joining them in-memory by local calendar date with overnight sleep episodes.
- Zero health fields ever enter `learning_events`, `analytics_daily_aggregates`, or AI report payloads unless the user grants separate explicit permission.

## Statistical & Timezone Handling

- Overnight sleep episodes are attributed to the wake-up local calendar date (`wake_local_date`) and paired with that day's learning metrics.
- Requires $\ge 10$ paired days with both sleep data and $\ge 5$ learning events before surfacing correlations; otherwise reports `insufficient_evidence`.
- All UI copy explicitly states that wearable/manual sleep estimates are observational and correlational, not medical or causal.
