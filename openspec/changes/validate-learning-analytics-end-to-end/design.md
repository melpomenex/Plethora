# Technical Design: Validate Learning Analytics End-to-End

## Test Strategy

1. **Deterministic Fixtures**: All tests use isolated in-memory or temporary SQLite databases and deterministic seeded fixtures (`seededRandom` for benchmarks), never touching production user data.
2. **30-Minute Observed Session Fixture**: Verifies exact second-level accounting (`514s + 771s + 515s = 1800s`, 6 cards reviewed, `activity_time` and `session_time` completion reasons) from creation through checkpointing, completion, summary dismissal, restart, Analytics aggregation, and Session Detail drill-down.
3. **Performance Gate**: Any new `src/**/*.bench.ts` benchmarks are measured with `npm run bench:check` and baselines updated in `scripts/perf-baselines.json` if needed.
