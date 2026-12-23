## Why

Smart Feeds currently hardcodes local Laya Classic (`http://127.0.0.1:8000/v1/systemone`, `model: "typed-decisions"`) for `intelligent_local` adjudication and ignores every other decision model the user has configured in Settings (`settings.daqe.decisionModelProviderId`), including local **Qwen** (`qwen-rerank`), **Laya Vega** (`laya-vega`), custom System One endpoints (`local-decision-engine`), and cloud providers (**Jev**, **Clef**, **OpenRouter Decisions**, **OpenAI Decisions**, **Gemini Decisions**). When Laya Classic is not running, users who chose Qwen or a cloud decision model see `Laya endpoint unavailable at http://127.0.0.1:8000` badges and cannot benefit from their chosen model.

## What Changes

- **Shared Decision Model Config for Smart Feeds**: Replace the Laya-only `SmartFeedLayaConfig` plumbing with the existing canonical `DecisionConfig` contract (`src-tauri/src/commands/daqe_probe.rs` / `queueDecisionConfig` in `src/lib/daqe/queueDecisionContext.ts`) so Smart Feeds resolves the exact same decision provider, endpoint, model, Cloudflare account ID, timeout, and `allowRemote` opt-in as Queue ranking.
- **Generalized Smart Feed Decision Adapter (Backend)**:
  - Route Smart Feed adjudication through the user's configured decision model instead of hardcoding `http://127.0.0.1:8000` and `"typed-decisions"`.
  - Reuse `daqe_probe::resolve_provider_url`, `daqe_probe::key_slot`, `daqe_probe::body_model_for`, `daqe_probe::unwrap_envelope`, and `laya_runtime::vega::managed_key` so URL assembly, auth headers (`Authorization: Bearer` vs Gemini `x-goog-api-key`), request body shape (`state` vs Gemini `input`), and envelope unwrapping share one implementation across the app.
  - Add a **Qwen** (`qwen-rerank`) adapter for Smart Feeds that calls the managed local `laya_runtime::qwen::rerank` endpoint (`http://127.0.0.1:8002/v1/rerank`) with ephemeral bearer auth and maps calibrated `[0, 1]` relevance scores to `INCLUDE` / `UNCERTAIN` / `EXCLUDE` respecting strictness and `minimum_relevance`.
  - Support remote decision models (**Jev**, **Clef**, **OpenRouter Decisions**, **OpenAI Decisions**, **Gemini Decisions**) in Smart Feeds `cloud` and `hybrid` modes, resolving API keys from `AIKeyStore` (OS keychain) at evaluation time and strictly gating outbound calls on `allow_remote`, `!strict_local_only`, and per-feed `cloud_consent_granted`.
  - Stop silently falling back to an unrelated port-8000 Laya server when the user explicitly configured a different decision model.
  - Replace hardcoded `"Laya"` labels in decision reasons, evidence badges, diagnostics (`model_id`), and error messages with the active decision model's real label (e.g., `Qwen`, `Laya Vega`, `Jev`, `Clef`, `OpenRouter Decisions`, `OpenAI Decisions`, `Gemini Decisions`, `Laya`).
- **Smart Feeds Capabilities & UI**:
  - Update `get_rss_smart_feed_capabilities` to report the user's actual configured local and remote decision models (with availability checks) instead of always reporting `"Laya (typed-decisions)"`.
  - Update `SmartFeedsDecisionModelControl` to display status and start/stop controls for whichever managed local runtime is selected (`laya`, `laya-vega`, `qwen-rerank`), not only Laya Classic.
  - Update `SmartFeedDialog` to show the configured decision model badge on `intelligent_local`, `hybrid`, and `cloud` modes as appropriate.
- **Audit & Align Other Decision Model Callers**:
  - Confirm `rank_queue_with_decision` and `daqe_decision_request` continue using the same canonical `DecisionConfig` and shared helpers, and extract any shared resolution helper where duplication exists.
- **Cache Freshness on Model Switch**:
  - Ensure switching the configured decision model invalidates non-override cached Smart Feed decisions (or exposes the active model/provider in the cache match key) so re-evaluation does not keep serving stale decisions from a previous model.

## Capabilities

### New Capabilities
- `smart-feeds-decision-model`: Smart Feeds adjudication, capabilities reporting, UI status controls, and privacy/consent enforcement using the user's globally configured decision model across local and cloud providers.

### Modified Capabilities
- `queue-decision-model`: Extend the single-source-of-truth contract so endpoint resolution, request-body shaping, auth resolution, and envelope unwrapping are shared across Queue ranking, connection probes, Smart Feeds, and any future decision-model consumers.

## Impact

- **Frontend**: `src/api/rss-smart-feeds.ts`, `src/lib/daqe/queueDecisionContext.ts`, `src/components/media/smartFeeds/SmartFeedsDecisionModelControl.tsx`, `src/components/media/smartFeeds/SmartFeedDialog.tsx`, and related tests/i18n strings.
- **Backend (Rust)**: `src-tauri/src/commands/daqe_probe.rs`, `src-tauri/src/commands/rss_smart_feeds.rs`, `src-tauri/src/rss_smart_feeds/models.rs`, `src-tauri/src/rss_smart_feeds/classifier.rs`, `src-tauri/src/rss_smart_feeds/worker.rs`, `src-tauri/src/rss_smart_feeds/repository.rs` (if cache key column/check is updated), `src-tauri/src/laya_runtime/qwen.rs` (verify/adapt batch or single rerank use), and `src-tauri/src/rss_smart_feeds/tests.rs`.
- **Backwards compatibility**: Tauri commands should accept the existing `layaConfig` payload optionally or migrate cleanly alongside `decisionConfig` during rollout; no user settings migration is required because `settings.daqe.decisionModelProviderId` is already the single source of truth.
- **Privacy & Security**: Remote API keys stay strictly in `AIKeyStore` (OS keychain). Remote decision models are never called when `strict_local_only` is true, when `allow_remote` is false, or when a Smart Feed lacks `cloud_consent_granted`.
