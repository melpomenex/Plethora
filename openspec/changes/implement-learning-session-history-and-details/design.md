# Technical Design: Learning Session History and Details

## Session History List & Pagination

`LearningSessionsSection.tsx` queries `list_learning_sessions` with search text, status filter (`all`, `completed`, `ended_early`, `interrupted`, `abandoned`), preset filter, and date range, using cursor/offset pagination (default 25 per page) so large histories remain fast.

## Session Detail Drill-Down

`SessionDetailView.tsx` loads `get_learning_session(sessionId)` (returning session + `items` + `events` + historical baseline comparison).
- Source deep-links check whether the referenced `document_id`, `deck`/`collection`, or `study_plan_id` still exists; if deleted, render a muted `(Source deleted)` badge while preserving all permissible historical stats.
- Never display arbitrary numerical productivity or intelligence scores.

## Dashboard Completion Summary

`GuidedSessionSummary.tsx` keeps the card concise (no duplication of the full Analytics page) and wires:
- `Done` -> `clearCompletedSummary()` (only clears the ephemeral UI banner, never touches SQLite).
- `View session details` -> opens `Analytics` tab directly to `Learning Sessions` with `selectedSessionId`.
- `View analytics` -> opens `Analytics` tab.
- `Start another session` -> opens session launcher.
