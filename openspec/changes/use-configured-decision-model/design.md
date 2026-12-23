## Context

See `proposal.md` for motivation. The codebase already has a unified decision-model contract for Queue ranking (`DecisionConfig` + `daqe_probe.rs` + `HttpDecisionProvider` + `queueDecisionConfig()` in `src/lib/daqe/queueDecisionContext.ts`) and three managed local runtimes in `src-tauri/src/laya_runtime*`:

- **Laya Classic** (`http://127.0.0.1:8000/v1/systemone`, unauthenticated, `model: "typed-decisions"`, supports `/v1/systemone/batch`).
- **Laya Vega** (`http://127.0.0.1:8001/v1/systemone`, ephemeral bearer key via `laya_runtime::vega::managed_key`, `model: "vega"`).
- **Qwen3-Reranker-0.6B** (`http://127.0.0.1:8002/v1/rerank`, ephemeral bearer key inside `laya_runtime::qwen::rerank`, bounded candidate limit: 20 GPU / 8 CPU, returns calibrated `[0.0, 1.0]` scores).

Smart Feeds is the only consumer that bypassed this layer: `src/api/rss-smart-feeds.ts` only sends `layaConfig` for `laya` / `local-decision-engine`, `src-tauri/src/rss_smart_feeds/worker.rs` hardcodes `LayaSystemOneLlm` on port 8000, and `src-tauri/src/commands/rss_smart_feeds.rs` does not pass `AIKeyStore` to evaluation commands.

## Goals / Non-Goals

**Goals:**
- Reuse `DecisionConfig` and the existing `daqe_probe` / `laya_runtime` helpers so Smart Feeds supports every configured decision model (`laya`, `laya-vega`, `qwen-rerank`, `local-decision-engine`, `jev`, `clef`, `openrouter-decisions`, `openai-decisions`, `gemini-decisions`).
- Keep privacy guarantees intact: no silent cloud calls from `intelligent_local`, no secrets in settings/frontend, strict enforcement of `allow_remote`, `strict_local_only`, and per-feed `cloud_consent_granted`.
- Provide clean, model-accurate error messages, evidence tags, diagnostics, capabilities, and UI start/stop controls for whichever model is selected.
- Generalize cleanly so adding another decision provider to `daqe_probe` automatically works in Smart Feeds too.

**Non-Goals:**
- Changing the DAQE Queue ranking algorithm or its existing privacy opt-in UX.
- Allowing Qwen's `/v1/rerank` worker to accept arbitrary text from the WebView (`daqe_decision_request` intentionally keeps that blocked).
- Redesigning the Smart Feeds DB schema beyond what is needed for decision-model cache invalidation.
- Adding new decision model providers beyond those already supported by Plethora.

## Decisions

### 1. Pass canonical `DecisionConfig` (not `SmartFeedLayaConfig`) from frontend to Smart Feeds commands
- **Choice:** Reuse `queueDecisionConfig(settings.daqe)` from `src/lib/daqe/queueDecisionContext.ts` in `src/api/rss-smart-feeds.ts` and accept `decision_config: Option<DecisionConfig>` on Smart Feed Tauri commands (`create_rss_smart_feed`, `update_rss_smart_feed`, `evaluate_rss_smart_feed`, `submit_rss_smart_feed_feedback`, `get_rss_smart_feed_capabilities`). Keep `laya_config` optional/ignored-when-`decision_config`-is-present only if backwards compatibility with any caller matters, and store `decision_config` in `SmartFeedRuntimeConfig` for background RSS ingestion evaluation.
- **Why:** Eliminates drift between Queue ranking and Smart Feeds. Adding a provider to `queueDecisionConfig` + `daqe_probe` makes it available everywhere.
- **Alternative considered:** Expanding `SmartFeedLayaConfig` with `cloudflareAccountId`, `allowRemote`, etc. Rejected because it creates a second copy of `DecisionConfig` that will drift.

### 2. Shared Rust resolution helper over `DecisionConfig`
- **Choice:** Keep URL assembly (`resolve_provider_url`), body model normalization (`body_model_for`), keychain slot lookup (`key_slot`), and envelope unwrapping (`unwrap_envelope`) in `daqe_probe.rs`, and add a small `resolve_auth_key(provider, url, key_store)` helper shared by `queue_daqe_decision.rs` and `rss_smart_feeds/worker.rs` (checking `laya_runtime::vega::managed_key(url)` first, then `key_slot` -> `AIKeyStore`).
- **Why:** One place handles Vega's ephemeral key, local unauthenticated servers, and remote OS keychain tokens.

### 3. Split Smart Feed decision execution into two clean adapters behind `SmartFeedDecisionLlm`
- **Choice:**
  1. **`DecisionModelHttpLlm` (generalizing `LayaSystemOneLlm`):** Speaks the typed-decision HTTP protocol (`POST` to `resolve_provider_url(&config)`) for `laya`, `laya-vega`, `local-decision-engine`, `jev`, `clef`, `openrouter-decisions`, `openai-decisions`, and `gemini-decisions`.
     - Uses `body_model_for(provider, config.model.as_deref())`.
     - Shapes `state` JSON for System One / Workers AI / OpenAI and string `input` for Gemini.
     - Sends `x-goog-api-key` for Gemini, `Authorization: Bearer` when an auth key is present (Vega, Jev, Clef, OpenRouter, OpenAI), and no auth header for unauthenticated local servers.
     - Uses `LayaTokenizer` token-budgeting + `/v1/systemone/batch` when talking to local Laya Classic (`typed-decisions`) and omits Laya-only fields (`max_len`, `head_max_len`) when talking to remote providers or Vega unless supported.
     - Carries a human-readable `display_label` (e.g. `"Laya"`, `"Laya Vega"`, `"Jev"`, `"Clef"`, `"OpenRouter Decisions"`, `"OpenAI Decisions"`, `"Gemini Decisions"`) and `model_id` for reasons, evidence, diagnostics, and errors.
     - Applies loopback-only `no_proxy()` + `Policy::none()` redirects for managed Vega and local loopback URLs.
  2. **`QwenRerankLlm`:** Uses `laya_runtime::qwen::rerank(&goal, &documents)` directly inside Rust (never exposes the ephemeral bearer key to callers).
     - Builds `goal` from Smart Feed name, description, inclusion criteria, and exclusion note.
     - Builds each document string from sanitized title, feed title, categories, and best text/summary (truncated conservatively to stay well within Qwen's context budget).
     - Batches escalated articles up to `laya_runtime::qwen::candidate_limit()` (and falls back gracefully / skips overlap if Qwen's `try_lock` reports busy rather than failing the whole feed).
     - Maps each calibrated `[0.0, 1.0]` score to `INCLUDE` / `UNCERTAIN` / `EXCLUDE` using `thresholds_for(feed.curation_strictness, true, feed.minimum_relevance)` (with a clear `qwen` decision reason and evidence tags).
- **Why:** Qwen's wire protocol is `/v1/rerank` (scores only, no `choice`/`noul` questions), whereas every other decision model speaks the typed-decision questions protocol. Two small adapters behind the existing `SmartFeedDecisionLlm` trait avoid forcing Qwen into a fake `/v1/systemone` shim.

### 4. Smart Feed `ClassificationMode` routing matrix
- `fast_local`: Never calls any decision model or LLM.
- `intelligent_local`:
  - If `decision_config` is a local/on-device route (`laya`, `laya-vega`, `qwen-rerank`, or loopback `local-decision-engine`): use that configured decision model. **Do not** silently fall back to port 8000 if the user explicitly configured a different model.
  - If `decision_config` is `none`/`spine`: fall back to managed Laya Classic if running, else local loopback Ollama.
  - If `decision_config` is a **remote** provider (`jev`, `clef`, `openrouter-decisions`, `openai-decisions`, `gemini-decisions`): never contact it from `intelligent_local`; fall back to local Ollama if available, otherwise return a clear non-destructive message that a local decision model is required for `intelligent_local` (or switch the feed to `hybrid`/`cloud`).
- `hybrid` / `cloud`:
  - If `decision_config` is a remote provider **and** `allow_remote == true` **and** `!strict_local_only` **and** `feed.cloud_consent_granted == true`: use the configured remote decision model (via `DecisionModelHttpLlm` with keychain token).
  - If `decision_config` is a local/on-device model (`qwen-rerank`, `laya-vega`, `laya`, `local-decision-engine`) and the feed is `hybrid`: allow escalating to that configured local model as well (no cloud consent needed for loopback), while `cloud` continues to support the configured remote decision model or AI provider.
  - Otherwise fall back to the existing `AIProvider` path (respecting `validate_llm_policy_for_feed`).

### 5. Decision model identity in Smart Feed match cache
- **Choice:** Include a lightweight decision-model signature (e.g., `provider:model` stored in `diagnostics.model_id` or a new nullable column/hash suffix on `classifier_version`) when validating non-override cache hits in `worker.rs`. Comparing against the active decision model key in `worker.rs` means switching from `laya` to `qwen-rerank` or `jev` invalidates stale non-override matches automatically without deleting user overrides.
- **Alternative considered:** Requiring users to click "Force re-evaluate" after switching models. Rejected because users expect switching their decision model to immediately take effect on the next evaluation.

### 6. Variant-aware `SmartFeedsDecisionModelControl` and `SmartFeedDialog`
- Pass the selected managed variant (`"classic" | "vega" | "qwen"`) to `useLayaServerStatus` in `SmartFeedsDecisionModelControl` so status dots and Start/Stop buttons reflect the exact local runtime the user chose.
- Show the configured decision model label badge on `cloud` and `hybrid` modes in `SmartFeedDialog` when a remote decision model is selected, and on `intelligent_local` when a local decision model is selected.

## Risks / Trade-offs

- **[Risk] Qwen's single-flight lock (`try_lock`) in `laya_runtime::qwen::rerank` returns `None` if a Queue rerank runs concurrently with Smart Feeds.** → Mitigation: For Smart Feeds, wait briefly or retry with a small bounded backoff (e.g. a few retries inside the batch timeout) or defer the batch cleanly without marking articles as `EXCLUDE`.
- **[Risk] Remote decision model latency/rate limits on large Smart Feeds.** → Mitigation: Reuse the existing bounded concurrency (`MAX_LLM_CONCURRENCY`), per-call timeout (`decision_config.timeout_ms`), and non-destructive error handling (`EvaluationStatus::Error` or fallback, never `EXCLUDE`). Also skip Laya-specific multi-passage batching when calling remote providers that lack `/v1/systemone/batch`.
- **[Risk] Gemini/OpenAI/Clef response schema nuances.** → Mitigation: Reuse `daqe_probe::unwrap_envelope` and handle missing optional `centrality`/`noul`/`probabilities` fields gracefully, falling back cleanly when a question isn't answered.
- **[Risk] Changing `classifier_version` format could invalidate all fast-local caches on upgrade.** → Mitigation: Keep fast-local matches using `CLASSIFIER_VERSION`, and only check the decision-model identity when the feed mode uses a decision model.
