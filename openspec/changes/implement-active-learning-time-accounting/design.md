# Technical Design: Active Learning Time Accounting

## Interval Model (`learning_activity_intervals`)

Each contiguous study interval is flushed periodically (e.g., every 30s or on pause/blur/unmount/playback-stop) with a deterministic `idempotency_key` so retries never duplicate intervals.

Columns:
- `active_seconds`: Eligible active learning time (excluding idle & paused).
- `paused_seconds`: Explicit user pause duration.
- `inactive_seconds`: Detected idle duration beyond threshold.
- `background_seconds`: Legitimate background audio listening duration (podcasts/audiobooks when app is unfocused/screen off).
- `wall_clock_seconds`: `ended_at - started_at`.
- `content_covered_seconds`: For media, `playback_seconds * playback_rate` (deduplicated/clamped to media duration where applicable); for reading, estimated unique/repeated coverage.

## Overlap Attribution Policy

When computing **Total Active Learning Time** across modalities for any period:
1. Fetch all intervals overlapping `[period_start, period_end]`, clipping each interval to the period boundaries (handling midnight and DST boundaries cleanly in UTC).
2. Sort intervals by `started_at` and merge overlapping intervals (`[start, start + active_or_background_seconds]`) to compute the exact **union duration**. Thus, 10 minutes of audiobook listening concurrent with 10 minutes of flashcard review yields **10 minutes** of total active learning time, not 20.
3. For **Modality Breakdowns**, each modality reports its own measured duration, and the UI/metric definition explicitly notes that modality sums may exceed total active time when activities overlap.

## Sleep, Suspend, and Clock-Change Resilience

- Elapsed deltas are measured with `performance.now()` (monotonic).
- If `monotonicDelta > 60_000ms` or `|wallDelta - monotonicDelta| > 5_000ms` during a tick, the gap is classified as system sleep/suspend/clock-jump and excluded from `active_seconds` (except legitimate background audio verified via media element currentTime progression).
