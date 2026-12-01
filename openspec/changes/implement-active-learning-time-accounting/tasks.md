## 1. Interval Persistence & Overlap Union Engine
- [ ] 1.1 Add `learning_activity_intervals` table and indexes in migration `175`.
- [ ] 1.2 Implement `src-tauri/src/database/time_accounting_repository.rs` with idempotent interval insertion, midnight-boundary clipping, and interval-union calculation for total active learning time.
- [ ] 1.3 Expose Tauri commands for recording/flushing intervals and querying time breakdowns.

## 2. Frontend Modality-Aware Time Tracker
- [ ] 2.1 Implement `src/lib/learning-runtime/activeTimeTracker.ts` supporting reading/review inactivity thresholds, video playback speed + content coverage, background podcast/audiobook listening, and sleep/clock-jump rejection.
- [ ] 2.2 Integrate `activeTimeTracker` with `guidedSessionController.ts` so guided session blocks and independent learning share the same accurate accounting without double-counting.
- [ ] 2.3 Write unit and Rust tests covering idle time, 2x video playback, background audio, overlapping activities, midnight boundaries, and system sleep.
