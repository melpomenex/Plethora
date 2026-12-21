//! The second ranking pass: the only path that contacts a decision model.
//!
//! Split from `rank_queue` on purpose. That command is synchronous and budgeted at
//! 150 ms for the top ten, and a network round trip cannot live inside that budget —
//! so the two are different commands and the queue never waits on a provider.
//!
//! What this pass is allowed to change is **order only**. It re-ranks the same pool
//! with model judgements folded in and publishes a new snapshot; it cannot add or
//! remove an item, because "the model thought this was more relevant" is not a reason
//! to change what a session contains. That guarantee is what lets the queue reorder
//! under the user without the list they are reading changing shape.
//!
//! It evaluates only the top `DEFAULT_ENRICHED_CANDIDATES` from the first pass: the
//! region where a judgement can plausibly change what the user sees next, and small
//! enough that one bounded round of calls stays inside the provider's timeout rather
//! than scaling with pool size.

use std::collections::HashMap;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::algorithms::daqe::decision_model::http_provider::{
    is_loopback_endpoint, HttpDecisionProvider, RankingEvidence,
};
use crate::algorithms::daqe::decision_model::{
    DecisionModelProvider, DecisionRequest, GoalContext, ProviderFailure, ProviderRegistry,
};
use crate::algorithms::daqe::ranker::rank_with_top_n;
use crate::algorithms::daqe::{ItemSignals, RankContext, RecentItem};
use crate::commands::ai_key_store::AIKeyStore;
use crate::commands::daqe_probe::{
    key_slot, resolve_provider_url, DecisionConfig, DecisionProvider,
};
use crate::database::daqe_model_cache_repository::{content_hash_for, DaqeModelCacheRepository};
use crate::database::repository::Repository;
use crate::error::{PlethoraError, Result};
use crate::models::daqe::{DaqeKnobs, QueueSnapshot};

/// How many top-ranked candidates the second pass asks the model about.
///
/// Deliberately small. Twenty is roughly two screens of "what comes next", which is
/// where a relevance judgement changes what the user actually sees; beyond that it
/// would be paying per token to re-order material nobody has reached yet.
pub const DEFAULT_ENRICHED_CANDIDATES: usize = 20;

/// Re-rank with the decision model's judgements folded in.
///
/// Returns `Ok(None)` — not an error — when there is nothing to ask: no provider
/// configured, a remote provider the user has not opted into, or a pool too small to
/// be worth a round trip. Every one of those leaves the first pass's snapshot standing,
/// which is a valid ranking.
#[tauri::command]
pub async fn rank_queue_with_decision(
    collection_id: Option<String>,
    goal: Option<String>,
    focus_tags: Option<Vec<String>>,
    knobs: DaqeKnobs,
    decision: Option<DecisionConfig>,
    candidates: Option<usize>,
    ordering_mode: Option<crate::algorithms::daqe::QueueOrderingMode>,
    allow_document_context: Option<bool>,
    repo: State<'_, Repository>,
    key_store: State<'_, AIKeyStore>,
) -> Result<Option<QueueSnapshot>> {
    if ordering_mode == Some(crate::algorithms::daqe::QueueOrderingMode::StrictManual) {
        return Ok(None);
    }
    let knobs = knobs.validated().map_err(PlethoraError::InvalidInput)?;
    let Some(decision) = decision else {
        return Ok(None);
    };
    let limit = candidates
        .unwrap_or(DEFAULT_ENRICHED_CANDIDATES)
        .clamp(1, 100);

    // The opt-in is checked here, before the provider is even constructed, so the
    // remote code path is unreachable rather than merely skipped. Running a probe is
    // not consent to ranking-time requests.
    let is_local = matches!(decision.provider, Some(DecisionProvider::SystemOne));
    if !is_local && !decision.allow_remote {
        return Ok(None);
    }

    let provider_id = decision
        .provider
        .as_ref()
        .ok_or_else(|| PlethoraError::InvalidInput("No decision provider is configured".into()))?;
    let url = resolve_provider_url(&decision)?;
    let managed_qwen = crate::laya_runtime::qwen::is_managed_route(&url);
    if managed_qwen
        && (*provider_id != DecisionProvider::SystemOne
            || decision.model.as_deref() != Some("qwen")
            || allow_document_context != Some(true)
            || goal.as_deref().is_none_or(|g| g.trim().is_empty())
            || crate::laya_runtime::qwen::candidate_limit().is_none())
    {
        return Ok(None);
    }
    let endpoint = reqwest::Url::parse(&url).ok();
    let on_device = endpoint.as_ref().is_some_and(is_loopback_endpoint);
    let evidence_allowed = allow_document_context == Some(true)
        && endpoint.as_ref().is_some_and(|url| {
            url.username().is_empty()
                && url.password().is_none()
                && (on_device && matches!(url.scheme(), "http" | "https")
                    || decision.allow_remote && url.scheme() == "https")
        });
    let timeout_ms = decision
        .timeout_ms
        .unwrap_or(ProviderRegistry::DEFAULT_TIMEOUT_MS);

    // The credential comes from the OS keychain here, at the start of the pass, and
    // is never read from settings — which hold only `decisionApiKeySet`.
    let api_key = if let Some(key) = crate::laya_runtime::vega::managed_key(&url)? {
        Some(key)
    } else {
        match key_slot(*provider_id) {
            Some(slot) => key_store.get_key(slot).await.ok().flatten(),
            None => None,
        }
    };
    let provider = HttpDecisionProvider::new(
        *provider_id,
        url,
        decision.model.clone(),
        api_key,
        timeout_ms,
    )
    .map_err(|failure| PlethoraError::Internal(format!("{failure:?}")))?;

    let goal_statement = goal.as_deref();
    let focus: Vec<String> = focus_tags.unwrap_or_default();
    let goal_context = goal_statement.map(|statement| GoalContext {
        statement,
        focus_tags: &focus,
    });

    // The pool and its signals are rebuilt exactly as the first pass builds them, so
    // the only difference between the two snapshots is the model judgements.
    let pool =
        crate::commands::queue::due_candidate_pool(repo.inner(), collection_id.as_deref()).await?;
    if pool.is_empty() {
        return Ok(None);
    }
    let mut signals = crate::commands::queue_daqe::collect_signals_for_pool(
        repo.inner(),
        &pool,
        goal_statement,
        None,
    )
    .await?;
    let recent: Vec<RecentItem> = repo.daqe_recent_history().await.unwrap_or_default();

    // Which candidates are worth asking about: the first pass's own answer.
    let baseline = {
        let ctx = RankContext {
            now: chrono::Utc::now(),
            recent: &recent,
            goal: goal_statement,
            focus_tags: &focus,
            signals: &signals,
            energy_downshift: None,
            recent_window: crate::algorithms::daqe::DEFAULT_RECENT_WINDOW,
        };
        rank_with_top_n(&pool, &knobs, &ctx)
    };
    let target_ids: Vec<String> = baseline
        .0
        .iter()
        .take(limit)
        .map(|entry| entry.item.id.clone())
        .collect();

    let by_id: HashMap<&str, &crate::models::queue::QueueItem> =
        pool.iter().map(|item| (item.id.as_str(), item)).collect();

    if managed_qwen {
        let goal = goal_statement.unwrap_or("").trim();
        let goal: String = goal.chars().take(1024).collect();
        let cap = crate::laya_runtime::qwen::candidate_limit().unwrap_or(0);
        let mut ready = Vec::new();
        for id in target_ids.iter().take(20) {
            let Some(item) = by_id
                .get(id.as_str())
                .filter(|item| item.item_type == "document")
            else {
                continue;
            };
            // Only the same allowed title + selected excerpts as the other
            // context-aware Queue models. No IDs, notes, or user data beyond the
            // opted-in goal and bounded evidence enter the worker.
            if let Some(evidence) =
                document_evidence(repo.inner(), &item.document_id, &goal, true).await
            {
                let excerpt_text = evidence.excerpts.join("\n\n");
                let lexical = crate::algorithms::daqe::local_goal_alignment(
                    &goal,
                    Some(&evidence.title),
                    &[],
                    Some(&excerpt_text),
                )
                .unwrap_or(0.0);
                let input = format!("{}\n\n{excerpt_text}", evidence.title);
                ready.push((
                    id.as_str(),
                    input.chars().take(4096).collect::<String>(),
                    lexical,
                ));
            }
        }
        if ready.len() > cap {
            // CPU has a smaller inference budget. Use the local, content-aware
            // score to shortlist, keeping existing Queue order for tied scores.
            ready.sort_by(|a, b| b.2.total_cmp(&a.2));
        }
        let (item_ids, inputs): (Vec<_>, Vec<_>) = ready
            .into_iter()
            .take(cap)
            .map(|(id, text, _)| (id, text))
            .unzip();
        let Some(scores) = crate::laya_runtime::qwen::rerank(&goal, &inputs).await else {
            return Ok(None);
        };
        let by_id: HashMap<_, _> = item_ids.into_iter().zip(scores).collect();
        for signal in &mut signals {
            if let Some(score) = by_id.get(signal.item_id.as_str()) {
                signal.goal_alignment = Some(*score);
            }
        }
        let ctx = RankContext {
            now: chrono::Utc::now(),
            recent: &recent,
            goal: goal_statement,
            focus_tags: &focus,
            signals: &signals,
            energy_downshift: None,
            recent_window: crate::algorithms::daqe::DEFAULT_RECENT_WINDOW,
        };
        let (ranked, top10) = rank_with_top_n(&pool, &knobs, &ctx);
        return Ok(Some(QueueSnapshot {
            id: uuid::Uuid::new_v4().to_string(),
            collection_id,
            profile: "decision:qwen".into(),
            knobs,
            ranked,
            top10,
            computed_at: chrono::Utc::now(),
            rubric_version: crate::models::daqe::RANKER_RUBRIC_VERSION,
        }));
    }

    // Content-derived judgements are cached across sessions; goal alignment is not,
    // because it depends on the session rather than on the item. That asymmetry is
    // the whole reason the cache is keyed on content alone.
    let cache = DaqeModelCacheRepository::new(repo.pool().clone());

    // One bounded pass over the shortlist. A provider that fails is marked failed by
    // `evaluate_item`, so a single timeout ends the pass instead of costing one
    // timeout per candidate.
    let mut asked = 0usize;
    let mut evaluated = 0usize;
    let deadline = tokio::time::Instant::now() + std::time::Duration::from_secs(20);
    for signal in signals.iter_mut() {
        if !target_ids.iter().any(|id| id == &signal.item_id) {
            continue;
        }
        let Some(item) = by_id.get(signal.item_id.as_str()) else {
            continue;
        };
        if deadline <= tokio::time::Instant::now() {
            break;
        }
        let mut evidence = if evidence_allowed && item.item_type == "document" {
            if let Some(goal) = goal_statement.filter(|goal| !goal.trim().is_empty()) {
                document_evidence(repo.inner(), &item.document_id, goal, on_device).await
            } else {
                None
            }
        } else {
            None
        };
        // The classic typed-decisions checkpoint has a much smaller input
        // budget. Give it the strongest goal match rather than truncating
        // away all of the relevant text behind an oversized introduction.
        if *provider_id == DecisionProvider::SystemOne && decision.model.as_deref() != Some("vega")
        {
            if let Some(evidence) = evidence.as_mut() {
                let passage = evidence.excerpts.get(1).unwrap_or(&evidence.excerpts[0]);
                evidence.excerpts = vec![passage.chars().take(500).collect()];
            }
        }
        // When rich evaluation was requested for a document, don't ask the model
        // to guess its topical relevance or reading difficulty without evidence.
        if evidence_allowed
            && goal_context.is_some()
            && item.item_type == "document"
            && evidence.is_none()
        {
            continue;
        }
        asked += 1;
        let request = DecisionRequest {
            item_id: item.id.clone(),
            item_type: item.item_type.clone(),
            length_chars: estimate_length(item),
            outline: None,
            rubric_version: RANKER_RUBRIC_VERSION,
        };

        if let Some(evidence) = evidence.as_ref() {
            match tokio::time::timeout_at(
                deadline,
                provider.evaluate_with_evidence(&request, goal_context.as_ref(), evidence),
            )
            .await
            {
                Ok(Ok(judgement)) => {
                    signal.goal_alignment = judgement.goal_alignment;
                    signal.complexity = judgement.tier.map(|tier| tier.complexity());
                    if signal.goal_alignment.is_some() || signal.complexity.is_some() {
                        evaluated += 1;
                    }
                }
                _ => break,
            }
            continue;
        }

        // Content-derived first: a hit costs no inference at all when there is
        // no session goal. When a goal is active, `goal_alignment` still needs
        // a fresh judgement because it is never cached.
        let content_hash = content_hash_for(&item.item_type, &[], estimate_length(item));
        let cached = cache
            .get(&content_hash, RANKER_RUBRIC_VERSION)
            .await
            .ok()
            .flatten();
        if let Some(hit) = &cached {
            signal.complexity = hit
                .tier
                .as_ref()
                .map(|tier| tier.complexity())
                .or(signal.complexity);
        }
        if cached
            .as_ref()
            .is_some_and(|hit| hit.tier.is_some() && hit.gate.is_some())
        {
            evaluated += 1;
            continue;
        }

        // No source evidence means no model-based relevance and no reason to
        // send the goal. Keep the lexical score from the first pass.
        match tokio::time::timeout_at(deadline, provider.evaluate_item(&request, None)).await {
            Ok(Ok(decision_for_item)) => {
                evaluated += 1;
                signal.complexity = decision_for_item
                    .tier
                    .map(|tier| tier.complexity())
                    .or(signal.complexity);
                // Best-effort: a cache that cannot be written must not fail a ranking.
                let _ = cache
                    .put(
                        &content_hash,
                        RANKER_RUBRIC_VERSION,
                        // The `score` column is deliberately not the goal alignment.
                        None,
                        decision_for_item.tier,
                        decision_for_item.gate,
                    )
                    .await;
            }
            _ => break,
        }
    }
    if asked == 0 || evaluated == 0 {
        return Ok(None);
    }

    let ctx = RankContext {
        now: chrono::Utc::now(),
        recent: &recent,
        goal: goal_statement,
        focus_tags: &focus,
        signals: &signals,
        energy_downshift: None,
        recent_window: crate::algorithms::daqe::DEFAULT_RECENT_WINDOW,
    };
    let (ranked, top10) = rank_with_top_n(&pool, &knobs, &ctx);

    Ok(Some(QueueSnapshot {
        id: uuid::Uuid::new_v4().to_string(),
        collection_id: collection_id.clone(),
        profile: format!("decision:{}", provider_id.id()),
        knobs,
        ranked,
        top10,
        computed_at: chrono::Utc::now(),
        rubric_version: crate::models::daqe::RANKER_RUBRIC_VERSION,
    }))
}

const MAX_PASSAGES: usize = 4;
const PASSAGE_CHARS: usize = 900;
const SOURCE_LIMIT: usize = 192_000;

async fn document_evidence(
    repo: &Repository,
    id: &str,
    goal: &str,
    on_device: bool,
) -> Option<RankingEvidence> {
    let doc = repo.get_document(id).await.ok().flatten()?;
    if !allows_evidence(&doc, on_device) {
        return None;
    }
    let raw = bounded_source(doc.content.as_deref().unwrap_or_default());
    // Keep raw markup out of model requests; document imports can include
    // hidden markup, attribute values, or script/style blocks.
    let plain = crate::rss_smart_feeds::normalize::strip_html_preserving_structure(raw);
    let mut excerpts = select_passages(&plain, goal);
    if excerpts.is_empty() {
        // Only index entries for the original document. Exclude extracts, card
        // text, recordings, notes, and any other user's annotations.
        let rows: Vec<String> = sqlx::query_scalar(
            "SELECT substr(text, 1, 3000) FROM semantic_chunks
             WHERE document_id = ?1 AND source_type = 'document'
             ORDER BY ordinal LIMIT 64",
        )
        .bind(id)
        .fetch_all(repo.pool())
        .await
        .ok()?;
        excerpts = select_passages(&rows.join("\n\n"), goal);
        if !allows_evidence(&repo.get_document(id).await.ok().flatten()?, on_device) {
            return None;
        }
    }
    if excerpts.is_empty() {
        return None;
    }
    Some(RankingEvidence {
        title: doc.title.chars().take(200).collect(),
        excerpts,
    })
}

fn allows_evidence(doc: &crate::models::Document, on_device: bool) -> bool {
    !doc.effective_ai_excluded() && (on_device || !doc.effective_local_only())
}

fn bounded_source(source: &str) -> &str {
    let mut end = source.len().min(SOURCE_LIMIT);
    while !source.is_char_boundary(end) {
        end -= 1;
    }
    &source[..end]
}

fn select_passages(source: &str, goal: &str) -> Vec<String> {
    let mut terms: std::collections::HashSet<String> = goal
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| word.chars().count() > 2)
        .map(str::to_lowercase)
        .collect();
    for generic in [
        "the",
        "and",
        "how",
        "what",
        "learn",
        "about",
        "understand",
        "with",
        "for",
    ] {
        terms.remove(generic);
    }
    let mut seen = std::collections::HashSet::new();
    let mut passages: Vec<(usize, String)> = Vec::new();
    for paragraph in bounded_source(source).split('\n') {
        let mut paragraph = paragraph.trim();
        while !paragraph.is_empty() {
            let end = paragraph
                .char_indices()
                .nth(PASSAGE_CHARS)
                .map_or(paragraph.len(), |(i, _)| i);
            let split = if end == paragraph.len() {
                end
            } else {
                paragraph[..end]
                    .rfind(char::is_whitespace)
                    .filter(|&i| i > 0)
                    .unwrap_or(end)
            };
            let piece = paragraph[..split]
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ");
            paragraph = paragraph[split..].trim_start();
            if piece.chars().count() < 32 || !seen.insert(piece.clone()) {
                continue;
            }
            let hits = piece
                .split(|c: char| !c.is_alphanumeric())
                .map(str::to_lowercase)
                .filter(|word| terms.contains(word))
                .collect::<std::collections::HashSet<_>>()
                .len();
            passages.push((hits, piece));
        }
    }
    if passages.is_empty() {
        return Vec::new();
    }
    // Keep one opening excerpt for orientation, then favor goal-matched material.
    let intro = passages.remove(0).1;
    passages.sort_by_key(|(hits, _)| std::cmp::Reverse(*hits));
    std::iter::once(intro)
        .chain(passages.into_iter().map(|(_, text)| text))
        .take(MAX_PASSAGES)
        .collect()
}

/// Bumped when the questions or their reading change, so cached content-derived
/// judgements from an older rubric are treated as stale.
const RANKER_RUBRIC_VERSION: i32 = 2;

/// Roughly how much text an item asks the user to commit to.
///
/// The count is what reaches the provider — a length, never the text. It is a crude
/// proxy for "how long is this", which is the only content-derived property the
/// sanitization gate allows to leave the device.
fn estimate_length(item: &crate::models::queue::QueueItem) -> usize {
    [
        item.question.as_deref(),
        item.answer.as_deref(),
        item.cloze_text.as_deref(),
    ]
    .into_iter()
    .flatten()
    .map(str::len)
    .sum()
}

/// Whether a provider configuration would produce a request at all.
///
/// Exposed so the frontend can skip the round trip entirely rather than asking the
/// backend to decline it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DecisionAvailability {
    pub available: bool,
    /// Why not, when `available` is false. Diagnostics only.
    pub reason: Option<String>,
}

/// Report whether the second pass would do anything.
///
/// Separate from the pass itself so the UI can decide whether to schedule it, and so
/// "not configured" is distinguishable from "configured but declined".
#[tauri::command]
pub async fn decision_model_availability(
    decision: Option<DecisionConfig>,
) -> Result<DecisionAvailability> {
    let Some(config) = decision else {
        return Ok(DecisionAvailability {
            available: false,
            reason: Some("no provider configured".into()),
        });
    };
    let Some(provider) = config.provider else {
        return Ok(DecisionAvailability {
            available: false,
            reason: Some("no provider configured".into()),
        });
    };
    let local = matches!(provider, DecisionProvider::SystemOne);
    if !local && !config.allow_remote {
        return Ok(DecisionAvailability {
            available: false,
            reason: Some("remote decision model is not opted in".into()),
        });
    }
    match resolve_provider_url(&config).and_then(|url| {
        if crate::laya_runtime::qwen::is_managed_route(&url)
            && (provider != DecisionProvider::SystemOne
                || config.model.as_deref() != Some("qwen")
                || crate::laya_runtime::qwen::candidate_limit().is_none())
        {
            return Err(PlethoraError::Validation(
                "Start managed Qwen in Smart Queues first.".into(),
            ));
        }
        crate::laya_runtime::vega::managed_key(&url)?;
        Ok(url)
    }) {
        Ok(_) => Ok(DecisionAvailability {
            available: true,
            reason: None,
        }),
        Err(error) => Ok(DecisionAvailability {
            available: false,
            reason: Some(error.to_string()),
        }),
    }
}

/// Whether a `ProviderFailure` should end the whole pass rather than just this item.
///
/// One place, so the "failed once per pass" rule cannot be re-decided per call site.
pub fn ends_pass(failure: &ProviderFailure) -> bool {
    matches!(
        failure,
        ProviderFailure::NotConfigured
            | ProviderFailure::SkippedAfterFailure
            | ProviderFailure::RemoteNotOptedIn
            | ProviderFailure::Timeout { .. }
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_shortlist_is_bounded() {
        assert!(DEFAULT_ENRICHED_CANDIDATES <= 100);
    }

    #[tokio::test]
    async fn an_unconfigured_provider_is_declined_rather_than_errored() {
        let availability = decision_model_availability(None).await.unwrap();
        assert!(!availability.available);
        assert!(availability.reason.unwrap().contains("no provider"));
    }

    #[tokio::test]
    async fn a_remote_provider_without_the_opt_in_is_declined() {
        let config = DecisionConfig {
            provider: Some(DecisionProvider::Jev),
            allow_remote: false,
            ..Default::default()
        };
        let availability = decision_model_availability(Some(config)).await.unwrap();
        assert!(
            !availability.available,
            "running a probe is not consent to ranking"
        );
        assert!(availability.reason.unwrap().contains("not opted in"));
    }

    #[tokio::test]
    async fn a_local_provider_needs_no_opt_in() {
        let config = DecisionConfig {
            provider: Some(DecisionProvider::SystemOne),
            base_url: Some("http://127.0.0.1:8000".into()),
            allow_remote: false,
            ..Default::default()
        };
        let availability = decision_model_availability(Some(config)).await.unwrap();
        assert!(
            availability.available,
            "a local model sends nothing anywhere"
        );
    }

    #[tokio::test]
    async fn an_opted_in_remote_provider_is_available() {
        let config = DecisionConfig {
            provider: Some(DecisionProvider::Jev),
            allow_remote: true,
            ..Default::default()
        };
        let availability = decision_model_availability(Some(config)).await.unwrap();
        assert!(availability.available);
    }

    #[test]
    fn the_content_hash_ignores_the_goal_so_cached_tiers_survive_a_goal_change() {
        // The cache is keyed on content alone, which is what lets a tier computed for
        // one session be reused under a different goal — and what guarantees goal
        // alignment can never be served from it.
        let first = content_hash_for("document", &[], 4_200);
        let second = content_hash_for("document", &[], 4_200);
        assert_eq!(
            first, second,
            "the same content hashes the same under any goal"
        );
        assert_ne!(first, content_hash_for("document", &[], 4_201));
        assert_ne!(first, content_hash_for("extract", &[], 4_200));
    }

    #[test]
    fn the_cache_key_separates_rubric_versions() {
        // Two rubric versions coexist rather than one overwriting the other, so a
        // mid-pass rubric change never shows the user a half-swapped cache.
        let hash = content_hash_for("document", &[], 100);
        assert_ne!(
            DaqeModelCacheRepository::key(&hash, 1),
            DaqeModelCacheRepository::key(&hash, 2),
        );
    }

    #[test]
    fn a_timeout_and_a_skip_both_end_the_pass() {
        assert!(ends_pass(&ProviderFailure::Timeout { ms: 8000 }));
        assert!(ends_pass(&ProviderFailure::SkippedAfterFailure));
        assert!(ends_pass(&ProviderFailure::NotConfigured));
        assert!(ends_pass(&ProviderFailure::RemoteNotOptedIn));
        // A single item's bad output is that item's problem, not the pass's.
        assert!(!ends_pass(&ProviderFailure::InvalidOutput("x".into())));
    }
}

#[cfg(test)]
mod queue_goal_context_tests {
    use super::*;

    #[test]
    fn bounded_evidence_prioritizes_a_late_goal_match_and_keeps_an_intro() {
        let intro = "This document surveys the tradeoffs between different data structures.";
        let body =
            "Dynamic arrays use amortized analysis: resizing costs are spread across insertions.";
        let source = format!("{intro}\n{}\n{body}", "あ".repeat(2_700));
        let excerpts = select_passages(&source, "Learn dynamic arrays and amortized analysis");
        assert_eq!(excerpts.first().map(String::as_str), Some(intro));
        assert_eq!(excerpts.get(1).map(String::as_str), Some(body));
        assert!(excerpts.len() <= MAX_PASSAGES);
        assert!(excerpts
            .iter()
            .all(|text| text.chars().count() <= PASSAGE_CHARS));
        assert!(select_passages(" ", "amortized").is_empty());
        assert!(bounded_source(&"🦀".repeat(SOURCE_LIMIT)).len() <= SOURCE_LIMIT);
    }

    #[test]
    fn excluded_documents_have_no_evidence_and_local_only_stays_on_device() {
        use crate::models::{Document, FileType};
        let mut doc = Document::new("Test".into(), "fixture.pdf".into(), FileType::Pdf);
        assert!(allows_evidence(&doc, false));
        doc.is_local_only = true;
        assert!(!allows_evidence(&doc, false));
        assert!(allows_evidence(&doc, true));
        doc.is_ai_excluded = true;
        assert!(!allows_evidence(&doc, true));
        assert!(!allows_evidence(&doc, false));
    }
}
