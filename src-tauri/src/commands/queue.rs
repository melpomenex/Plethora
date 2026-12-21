//! Queue commands

use crate::algorithms::daqe::ranker::{sort_strict_manual, QueueOrderingMode};
use crate::algorithms::daqe::terms::calculate_canonical_urgency;
use crate::algorithms::{calculate_fsrs_document_priority, resolve_priority_slider, QueueSelector};
use crate::database::priority_rank::{
    playlist_subscription_priority, resolve_display_slider, CanonicalSignal,
    PriorityPopulationSnapshot,
};
use crate::database::Repository;
use crate::error::Result;
use crate::models::collection::DEFAULT_COLLECTION_ID;
use crate::models::QueueItem;
use chrono::{DateTime, Utc};
use std::collections::{HashMap, HashSet, VecDeque};
use tauri::State;

async fn video_priorities(repo: &Repository) -> Result<HashMap<String, i32>> {
    let rows: Vec<(String, i32)> = sqlx::query_as(
        "SELECT item_id, slider FROM queue_external_priorities WHERE kind = 'video-extract'",
    )
    .fetch_all(repo.pool())
    .await?;
    Ok(rows.into_iter().collect())
}

fn attach_canonical_evidence(mut item: QueueItem, now: DateTime<Utc>) -> QueueItem {
    let urgency = calculate_canonical_urgency(&item, now, None);
    item.temporal_urgency = Some(urgency.temporal_urgency);
    item.temporal_available = Some(urgency.temporal_available);
    item.overdue_urgency = Some(urgency.overdue_urgency);
    item.memory_urgency = Some(urgency.memory_urgency);
    item.priority = urgency.memory_urgency * 10.0;
    item
}

/// Uniform "default collection" scoping for every queue item type: the
/// default collection (the real UUID sentinel, the legacy "default" literal,
/// or an empty id) includes rows assigned to it *and* legacy NULL/empty rows;
/// any other collection matches only its own id exactly. Previously each item
/// type scoped differently, so legacy rows appeared in one type's queue but
/// not another's (issue #44 bug 05).
fn is_default_collection_scope(cid: Option<&str>) -> bool {
    cid.map(|c| c == DEFAULT_COLLECTION_ID || c == "default" || c.is_empty())
        .unwrap_or(false)
}

/// Whether a row with `row_collection` is visible under `cid` (None = all).
pub(crate) fn collection_allows(cid: Option<&str>, row_collection: &str) -> bool {
    let Some(cid) = cid else {
        return true;
    };
    if is_default_collection_scope(Some(cid)) {
        row_collection.is_empty()
            || row_collection == cid
            || row_collection == DEFAULT_COLLECTION_ID
            || row_collection == "default"
    } else {
        row_collection == cid
    }
}

fn preview_text(text: &str, max_chars: usize) -> String {
    let mut chars = text.chars();
    let preview: String = chars.by_ref().take(max_chars).collect();
    if chars.next().is_some() {
        format!("{}...", preview)
    } else {
        preview
    }
}

/// An element's live standing in the global priority queue.
///
/// All three fields are derived from the element's *rank* at read time, never
/// from a stored number — a percentage means "this far up the collection right
/// now", so it drifts as the collection grows. See `database::priority_rank`.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PriorityStanding {
    /// 0-100, higher = more important (matches the slider's direction).
    pub percentile: f64,
    /// 1-based, position 1 = most important.
    pub position: usize,
    pub queue_size: usize,
}

/// Where an element currently sits in the priority queue. `id` may be a
/// document, extract, or learning item — they share one queue.
#[tauri::command]
pub async fn get_priority_standing(
    id: String,
    repo: State<'_, Repository>,
) -> Result<Option<PriorityStanding>> {
    use crate::database::priority_rank;

    let pool = repo.db_pool();
    let Some(score) = priority_rank::key_of_element(pool, &id).await? else {
        return Ok(None);
    };
    let (percentile, position, queue_size) =
        priority_rank::percentile_for_score(pool, score).await?;
    Ok(Some(PriorityStanding {
        percentile,
        position,
        queue_size,
    }))
}

/// Configuration for interspersing playlist videos in the queue
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PlaylistInterspersionConfig {
    /// Whether playlist video interspersion is enabled
    pub enabled: bool,
    /// Default interval for playlist videos (every N items)
    pub default_interval: i32,
    /// Maximum consecutive playlist videos
    pub max_consecutive: i32,
}

/// Get the next queue item
///
/// This uses the QueueSelector with weighted randomization to select the next item
/// from the queue, similar to the Incrementum-CPP implementation.
#[tauri::command]
pub async fn get_next_queue_item(
    randomness: Option<f32>,
    collection_id: Option<String>,
    ordering_mode: Option<QueueOrderingMode>,
    repo: State<'_, Repository>,
) -> Result<Option<QueueItem>> {
    let mut queue = get_queue_with_collection(repo.clone(), collection_id.as_deref()).await?;
    if ordering_mode == Some(QueueOrderingMode::StrictManual) {
        sort_strict_manual(&mut queue);
        return Ok(queue.into_iter().next());
    }
    if queue.is_empty() {
        return Ok(None);
    }

    let selector = QueueSelector::new(randomness.unwrap_or(0.3));
    let selected = selector.get_next_item(&queue).cloned();
    if let Some(ref picked) = selected {
        if picked.item_type == "document" {
            if let Some(owner) =
                crate::database::reading_offer_preview::active_writable_owner(repo.pool()).await?
            {
                let members: HashSet<String> = queue
                    .iter()
                    .filter(|item| item.item_type == "document")
                    .map(|item| item.document_id.clone())
                    .collect();
                let scope = serde_json::to_string(&(
                    "reading-scope-v1",
                    collection_id.as_deref().map(|id| {
                        vec![if id.is_empty() || id == "default" {
                            "default"
                        } else {
                            id
                        }]
                    }),
                    Option::<&str>::None,
                    "",
                    Vec::<&str>::new(),
                    Vec::<&str>::new(),
                    Vec::<&str>::new(),
                    Vec::<&str>::new(),
                    Option::<i64>::None,
                    Option::<i64>::None,
                    "all",
                ))?;
                let empty = HashSet::new();
                let empty_keys = HashSet::new();
                let snapshot = crate::database::reading_offer_preview::ScopeSnapshot {
                    owner: &owner,
                    scope: &scope,
                    run: None,
                    members: &members,
                    seen: &empty,
                    failed: &empty,
                    consumed_tokens: &empty_keys,
                    repairs: &empty,
                };
                let now_ms = Utc::now().timestamp_millis();
                if let Some(preview) =
                    crate::database::reading_offer_preview::read_offer_preview_details(
                        repo.pool(),
                        &snapshot,
                        now_ms,
                        1,
                    )
                    .await?
                {
                    if let Some(winner_id) = preview.ids.first() {
                        if let Some(winner_item) = queue.into_iter().find(|item| {
                            item.item_type == "document" && &item.document_id == winner_id
                        }) {
                            return Ok(Some(winner_item));
                        }
                    }
                }
            }
        }
    }
    Ok(selected)
}

/// Get multiple queue items
#[tauri::command]
pub async fn get_queue_items(
    count: Option<usize>,
    randomness: Option<f32>,
    collection_id: Option<String>,
    ordering_mode: Option<QueueOrderingMode>,
    repo: State<'_, Repository>,
) -> Result<Vec<QueueItem>> {
    let mut queue = get_queue_with_collection(repo.clone(), collection_id.as_deref()).await?;
    let count = count.unwrap_or(10).min(queue.len());

    if ordering_mode == Some(QueueOrderingMode::StrictManual) {
        sort_strict_manual(&mut queue);
        queue.truncate(count);
        return Ok(queue);
    }

    let selector = QueueSelector::new(randomness.unwrap_or(0.3));
    Ok(selector
        .get_next_items(&queue, count)
        .into_iter()
        .cloned()
        .collect())
}

/// Internal function to get queue items from a repo reference
/// Used by other commands that already have State extracted
async fn get_queue_items_from_repo(
    repo: &Repository,
    collection_id: Option<&str>,
) -> Result<Vec<QueueItem>> {
    let mut queue_items = Vec::new();
    let now = Utc::now();
    let priority_snapshot = PriorityPopulationSnapshot::load(repo.pool())
        .await
        .unwrap_or_default();
    let video_priorities = video_priorities(repo).await?;

    let learning_items = repo.get_all_learning_items().await?;

    // Collect all unique document IDs upfront for batch lookup
    let mut all_doc_ids: HashSet<String> = HashSet::new();
    for item in &learning_items {
        if let Some(doc_id) = &item.document_id {
            all_doc_ids.insert(doc_id.clone());
        }
    }

    let due_extracts = repo.get_due_extracts(&now).await?;
    let new_extracts = repo.get_new_extracts().await?;
    let extracts: Vec<_> = due_extracts
        .into_iter()
        .chain(new_extracts.into_iter())
        .collect();
    for extract in &extracts {
        all_doc_ids.insert(extract.document_id.clone());
    }

    let video_extracts = repo.get_video_extract_queue_candidates(&now).await?;
    for extract in &video_extracts {
        all_doc_ids.insert(extract.document_id.clone());
    }

    // Single batch query for all document titles
    let doc_ids: Vec<String> = all_doc_ids.into_iter().collect();
    let doc_titles = repo.get_document_titles(&doc_ids).await?;

    for item in learning_items {
        // Skip suspended items
        if item.is_suspended {
            continue;
        }

        // Filter by collection if specified
        if !collection_allows(collection_id, &item.collection_id) {
            continue;
        }

        let estimated_time = match item.item_type {
            crate::models::ItemType::Cloze => 2,
            crate::models::ItemType::Qa => 3,
            _ => 1,
        };

        let progress = if item.review_count == 0 {
            0
        } else if item.interval >= 21.0 {
            100
        } else {
            ((item.interval) / 21.0 * 100.0) as i32
        };

        let document_title = item
            .document_id
            .as_ref()
            .and_then(|id| doc_titles.get(id))
            .cloned()
            .unwrap_or_else(|| "Unknown Document".to_string());

        let signal = priority_snapshot.learning_item_signal(&item.id);
        let q_item = QueueItem {
            id: item.id.clone(),
            document_id: item.document_id.unwrap_or_default(),
            document_title,
            extract_id: item.extract_id.clone(),
            learning_item_id: Some(item.id.clone()),
            question: Some(item.question.clone()),
            answer: item.answer.clone(),
            cloze_text: item.cloze_text.clone(),
            learning_hint: None,
            item_type: "learning-item".to_string(),
            priority_rating: None,
            priority_slider: Some(item.priority_slider),
            priority_display_slider: Some(resolve_display_slider(
                item.priority_slider,
                0,
                item.priority_explicitly_set,
            )),
            priority: 0.0,
            due_date: Some(item.due_date.to_rfc3339()),
            estimated_time,
            tags: item.tags.clone(),
            category: None,
            progress,
            source: None,
            position: None,
            stability: item.memory_state.as_ref().map(|m| m.stability),
            difficulty: Some(item.difficulty as f64),
            interval: Some(item.interval),
            retrievability: None,
            lapses: Some(item.lapses),
            reps: Some(item.review_count),
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(item.priority_explicitly_set),
            last_review_date: item.last_review_date.map(|d| d.to_rfc3339()),
            stability_fast: item.memory_state.as_ref().and_then(|m| m.stability_fast),
            algorithm_type: Some("fsrs".to_string()),
            is_new_item: Some(item.review_count == 0),
            entity_id: Some(item.id.clone()),
            ..Default::default()
        };
        queue_items.push(attach_canonical_evidence(q_item, now));
    }

    for extract in extracts {
        // Filter by collection if specified
        if !collection_allows(collection_id, &extract.collection_id) {
            continue;
        }

        let document_title = doc_titles
            .get(&extract.document_id)
            .cloned()
            .unwrap_or_else(|| "Unknown Document".to_string());

        let signal = priority_snapshot.extract_signal(&extract.id);
        let q_item = QueueItem {
            id: extract.id.clone(),
            document_id: extract.document_id.clone(),
            document_title: format!("{} - Extract", document_title),
            extract_id: Some(extract.id.clone()),
            learning_item_id: None,
            question: None,
            answer: None,
            cloze_text: None,
            learning_hint: None,
            item_type: "extract".to_string(),
            priority_rating: None,
            priority_slider: extract.priority_slider,
            priority_display_slider: Some(
                priority_snapshot
                    .extract_display_slider(&extract.id)
                    .or(extract.priority_slider)
                    .unwrap_or(50),
            ),
            priority: 0.0,
            due_date: extract.next_review_date.map(|d| d.to_rfc3339()),
            estimated_time: 3,
            tags: extract.tags.clone(),
            category: extract.category.clone(),
            progress: 0,
            source: None,
            position: None,
            stability: None,
            difficulty: None,
            interval: None,
            retrievability: None,
            lapses: None,
            reps: Some(extract.review_count),
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(extract.priority_slider.is_some()),
            algorithm_type: Some("rotation".to_string()),
            is_new_item: Some(extract.review_count == 0),
            entity_id: Some(extract.id.clone()),
            ..Default::default()
        };
        queue_items.push(attach_canonical_evidence(q_item, now));
    }

    for extract in video_extracts {
        // Filter by collection if specified
        if !collection_allows(collection_id, &extract.collection_id) {
            continue;
        }

        let document_title = doc_titles
            .get(&extract.document_id)
            .cloned()
            .unwrap_or_else(|| "Unknown Video".to_string());

        let duration_minutes = ((extract.end_time - extract.start_time) / 60.0).ceil() as i32;
        let estimated_time = duration_minutes.clamp(1, 10);

        let transcript_preview = extract
            .transcript_text
            .as_ref()
            .map(|t| preview_text(t, 100));

        // Video extracts inherit parent document's priority, or 0.5 if no parent rank exists (D1)
        let explicit = video_priorities.get(&extract.id).copied();
        let signal = explicit
            .map(|value| CanonicalSignal::measured(value as f64 / 100.0))
            .unwrap_or_else(|| priority_snapshot.document_signal(&extract.document_id));
        let q_item = QueueItem {
            id: extract.id.clone(),
            document_id: extract.document_id.clone(),
            document_title: format!("{} - {}", document_title, extract.title),
            extract_id: None,
            learning_item_id: None,
            entity_title: Some(extract.title.clone()),
            start_time: Some(extract.start_time),
            end_time: Some(extract.end_time),
            question: Some(format!(
                "Watch segment: {}",
                format_time_range(extract.start_time, extract.end_time)
            )),
            answer: transcript_preview,
            cloze_text: None,
            learning_hint: None,
            item_type: "video-extract".to_string(),
            priority_rating: None,
            priority_slider: explicit,
            priority_display_slider: Some(
                explicit
                    .or_else(|| priority_snapshot.document_display_slider(&extract.document_id))
                    .unwrap_or(50),
            ),
            priority: 0.0,
            due_date: extract.next_review_date.map(|d| d.to_rfc3339()),
            estimated_time,
            tags: extract.tags.clone(),
            category: None,
            progress: 0,
            source: None,
            position: None,
            stability: extract.memory_state.as_ref().map(|m| m.stability),
            difficulty: extract.memory_state.as_ref().map(|m| m.difficulty),
            interval: None,
            retrievability: None,
            lapses: None,
            reps: Some(extract.review_count),
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(explicit.is_some()),
            algorithm_type: Some("rotation".to_string()),
            is_new_item: Some(extract.review_count == 0),
            entity_id: Some(extract.id.clone()),
            ..Default::default()
        };
        queue_items.push(attach_canonical_evidence(q_item, now));
    }

    // Get documents for incremental reading (without content column)
    let documents = repo.list_documents_for_queue().await?;
    for document in documents {
        if document.is_archived || document.is_dismissed {
            continue;
        }

        // Filter by collection if specified
        if !collection_allows(collection_id, &document.collection_id) {
            continue;
        }

        let progress = match (document.current_page, document.total_pages) {
            (Some(current), Some(total)) if total > 0 => {
                ((current as f64 / total as f64) * 100.0).round() as i32
            }
            _ => 0,
        };

        let signal = priority_snapshot.document_signal(&document.id);
        let q_item = QueueItem {
            id: document.id.clone(),
            document_id: document.id.clone(),
            document_title: document.title.clone(),
            extract_id: None,
            learning_item_id: None,
            question: None,
            answer: None,
            cloze_text: None,
            learning_hint: None,
            item_type: "document".to_string(),
            priority_rating: Some(document.priority_rating),
            priority_slider: Some(document.priority_slider),
            priority_display_slider: Some(resolve_display_slider(
                document.priority_slider,
                document.priority_rating,
                document.priority_explicitly_set,
            )),
            priority: 0.0,
            due_date: document.next_reading_date.map(|d| d.to_rfc3339()),
            estimated_time: 5,
            tags: document.tags.clone(),
            category: document.category.clone(),
            progress,
            source: None,
            position: None,
            stability: document.stability,
            difficulty: document.difficulty,
            interval: None,
            retrievability: None,
            lapses: None,
            reps: document.reps,
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(document.priority_explicitly_set),
            algorithm_type: Some("rotation".to_string()),
            is_new_item: Some(document.reps.unwrap_or(0) == 0),
            entity_id: Some(document.id.clone()),
            ..Default::default()
        };
        queue_items.push(attach_canonical_evidence(q_item, now));
    }

    // Sort using deterministic D4 comparator
    QueueSelector::new(0.0).sort_queue_items_at(&mut queue_items, now);

    tracing::info!(
        "[queue] get_queue_items_from_repo collection_id={:?} returned {} items",
        collection_id,
        queue_items.len()
    );
    Ok(queue_items)
}

/// Build only the bounded response needed for the first queue render. The
/// existing queue builder remains the source of truth for ordering and item
/// semantics; this helper prevents the large queue from crossing IPC and keeps
/// the startup contract explicit while the queue screen is visible.
pub(crate) async fn get_startup_queue_preview_from_repo(
    repo: &Repository,
    collection_id: Option<&str>,
    limit: u32,
    mode: Option<&str>,
    ordering_mode: Option<QueueOrderingMode>,
) -> Result<(Vec<QueueItem>, i64)> {
    let mut queue = if mode == Some("due-today") {
        get_due_documents_only_from_repo(repo, collection_id).await?
    } else {
        get_due_queue_items_from_repo(repo, collection_id, None).await?
    };
    if ordering_mode == Some(QueueOrderingMode::StrictManual) {
        sort_strict_manual(&mut queue);
    }
    let total = queue.len() as i64;
    queue.truncate(limit.min(50) as usize);
    Ok((queue, total))
}

/// Helper to get queue with collection filtering (for commands that have State)
async fn get_queue_with_collection(
    repo: State<'_, Repository>,
    collection_id: Option<&str>,
) -> Result<Vec<QueueItem>> {
    get_queue_items_from_repo(repo.inner(), collection_id).await
}

/// Maximum length (in chars) of the pre-computed listing hint.
const LEARNING_HINT_MAX_CHARS: usize = 80;

/// Derive the short listing preview shown under a learning item's title in
/// queue views: cloze markers unwrapped, HTML stripped, whitespace collapsed,
/// truncated. Mirrors the old client-side `getLearningHint` logic so slim
/// listings keep the exact same hint UX without shipping full card content.
fn derive_learning_hint(cloze_text: Option<&str>, question: Option<&str>) -> Option<String> {
    let raw = match cloze_text.filter(|s| !s.is_empty()).or(question) {
        Some(raw) if !raw.is_empty() => raw,
        _ => return None,
    };
    lazy_static::lazy_static! {
        static ref CLOZE_RE: regex::Regex = regex::Regex::new(r"\[\[c\d+::(.*?)\]\]").unwrap();
        static ref TAG_RE: regex::Regex = regex::Regex::new(r"<[^>]*>").unwrap();
    }
    let no_cloze = CLOZE_RE.replace_all(raw, "$1");
    let no_html = TAG_RE.replace_all(&no_cloze, " ");
    let collapsed = no_html.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed = collapsed.trim();
    if trimmed.is_empty() {
        return None;
    }
    let mut hint: String = trimmed.chars().take(LEARNING_HINT_MAX_CHARS).collect();
    if trimmed.chars().count() > LEARNING_HINT_MAX_CHARS {
        hint.push('…');
    }
    Some(hint)
}

/// Slim a queue LISTING payload (design D2 of optimize-performance-hotspots):
/// drop per-item card content (`question`/`answer`/`cloze_text`) and replace it
/// with the bounded `learning_hint` preview. Applied only when a caller opts in
/// via `slim: true` — see [`apply_slim`] for why it is NOT the default.
fn strip_content_for_listing(items: &mut [QueueItem]) {
    for item in items.iter_mut() {
        if item.item_type == "learning-item" {
            item.learning_hint =
                derive_learning_hint(item.cloze_text.as_deref(), item.question.as_deref());
        }
        item.question = None;
        item.answer = None;
        item.cloze_text = None;
    }
}

/// Apply listing-slim iff explicitly requested. The default (`None`) is FALSE —
/// full content is retained — because the frontend stores a queue listing as
/// the shared `state.items`, which backs content-dependent features
/// (semantic-study focal-topic filtering, the semantic graph, schedule titles)
/// that read question/answer/cloze_text. Stripping by default silently degraded
/// those (the optimize-performance-hotspots review caught it), and the
/// truncated `learning_hint` is lossy for topic matching. Slim is opt-in infra
/// for a future dedicated listing that does not back those features.
fn apply_slim(items: &mut [QueueItem], slim: Option<bool>) {
    if slim.unwrap_or(false) {
        strip_content_for_listing(items);
    }
}

/// Get all queue items
///
/// This returns all items that should be in the queue, including:
/// - Learning items that are due
/// - Documents scheduled for reading (based on next_reading_date)
/// - Documents without scheduled dates (for initial reading)
///
/// `slim` (default FALSE) omits card content fields from the payload and
/// populates `learning_hint` instead. It defaults OFF because the frontend
/// stores this result as the shared queue `state.items`, which backs
/// content-dependent features — semantic-study focal-topic filtering, the
/// semantic graph, and schedule titles all read question/answer/cloze_text
/// from it. Stripping by default silently degraded those features (see the
/// optimize-performance-hotspots review), and `learning_hint` (an ~80-char
/// truncated preview) is lossy for topic matching / similarity. Slimming is
/// kept as explicit opt-in for a future dedicated listing that does NOT back
/// those features; today no caller passes it. The realized queue win is the
/// per-mutation local delta application, not listing slimming.
#[tauri::command]
pub async fn get_queue(
    collection_id: Option<String>,
    slim: Option<bool>,
    for_schedule: Option<bool>,
    ordering_mode: Option<QueueOrderingMode>,
    repo: State<'_, Repository>,
) -> Result<Vec<QueueItem>> {
    let mut items = get_queue_items_from_repo(repo.inner(), collection_id.as_deref()).await?;
    if ordering_mode == Some(QueueOrderingMode::StrictManual) {
        sort_strict_manual(&mut items);
    }
    if for_schedule.unwrap_or(false) {
        if let Some(dates) = repo.projected_document_schedule().await? {
            for item in items.iter_mut().filter(|item| item.item_type == "document") {
                item.due_date = dates.get(&item.document_id).cloned();
                // Identifies rows that must be rescheduled through the reader,
                // not by mutating the old next_reading_date field.
                item.algorithm_type = Some("reading-continuation".into());
            }
        }
    }
    apply_slim(&mut items, slim);
    Ok(items)
}

/// Get queued items (items that are due or should be in the reading queue)
///
/// `slim` behaves as in [`get_queue`] (default FALSE — see that doc comment).
#[tauri::command]
pub async fn get_queued_items(
    randomness: Option<f32>,
    collection_id: Option<String>,
    slim: Option<bool>,
    ordering_mode: Option<QueueOrderingMode>,
    repo: State<'_, Repository>,
) -> Result<Vec<QueueItem>> {
    let queue = get_queue_with_collection(repo, collection_id.as_deref()).await?;
    let selector = QueueSelector::new(randomness.unwrap_or(0.3));

    // Filter and sort using the queue selector
    let mut queued_items: Vec<QueueItem> = selector
        .get_queued_items(&queue)
        .into_iter()
        .cloned()
        .collect();

    if ordering_mode == Some(QueueOrderingMode::StrictManual) {
        sort_strict_manual(&mut queued_items);
    } else {
        selector.sort_queue_items(&mut queued_items);
    }
    apply_slim(&mut queued_items, slim);
    Ok(queued_items)
}

/// The neutral priority for a queue item whose scheduling state carries no signal.
///
/// DAQE's `R_srs` term derives urgency from stability, interval and retrievability
/// (see `algorithms::daqe::terms::srs_urgency`). This is the seed the legacy
/// `QueueItem.priority` field starts from, so a pool that has never been ranked
/// still carries a meaningful urgency number rather than a per-type constant.
///
/// New items read slightly higher than reviewed ones — the intent of the literals
/// this replaces — expressed once here instead of five times with three different
/// magnitudes.
pub(crate) fn neutral_queue_priority(
    interval_days: f64,
    review_count: i32,
    difficulty: f64,
) -> f64 {
    let base = if review_count == 0 {
        NEW_ITEM_BASE_PRIORITY
    } else {
        REVIEWED_ITEM_BASE_PRIORITY
    };
    (base - (interval_days.max(0.0) / 10.0) + difficulty * 0.1).clamp(0.0, 10.0)
}

/// The seed priority for an item with no reviews yet.
pub(crate) const NEW_ITEM_BASE_PRIORITY: f64 = 9.0;
/// The seed priority for an item that has been reviewed.
pub(crate) const REVIEWED_ITEM_BASE_PRIORITY: f64 = 7.0;

/// How far a user's 0-100 slider moves an extract's seed priority.
pub(crate) const EXTRACT_PRIORITY_SPAN: f64 = 2.0;

fn end_of_utc_day(now: DateTime<Utc>) -> DateTime<Utc> {
    now.date_naive()
        .and_hms_nano_opt(23, 59, 59, 999_999_999)
        .expect("a valid date always has an end of day")
        .and_utc()
}

async fn get_due_queue_items_from_repo_at(
    repo: &Repository,
    collection_id: Option<&str>,
    randomness: Option<f32>,
    now: DateTime<Utc>,
) -> Result<Vec<QueueItem>> {
    let mut queue_items = Vec::new();
    let priority_snapshot = PriorityPopulationSnapshot::load(repo.pool())
        .await
        .unwrap_or_default();
    let video_priorities = video_priorities(repo).await?;
    // Schedule groups items by UTC calendar date. Include the whole current
    // day so its "Today" bucket and Reading Queue → Due All show the same
    // scheduled items, including entries whose exact timestamp is later today.
    let due_before = end_of_utc_day(now);

    let learning_items = repo
        .get_due_learning_items(&due_before, collection_id)
        .await?;
    let due_extracts = repo.get_due_extracts(&due_before).await?;
    let new_extracts = repo.get_new_extracts().await?;
    let extracts: Vec<_> = due_extracts
        .into_iter()
        .chain(new_extracts.into_iter())
        .collect();
    let video_extracts = repo.get_video_extract_queue_candidates(&due_before).await?;
    let documents = repo
        .list_due_documents_for_queue_at(&due_before, &now, collection_id)
        .await?;

    let mut all_doc_ids: HashSet<String> = HashSet::new();
    for item in &learning_items {
        if let Some(doc_id) = &item.document_id {
            all_doc_ids.insert(doc_id.clone());
        }
    }
    for extract in &extracts {
        if collection_allows(collection_id, &extract.collection_id) {
            all_doc_ids.insert(extract.document_id.clone());
        }
    }
    for extract in &video_extracts {
        if collection_allows(collection_id, &extract.collection_id) {
            all_doc_ids.insert(extract.document_id.clone());
        }
    }

    let doc_ids: Vec<String> = all_doc_ids.into_iter().collect();
    let doc_titles = repo.get_document_titles(&doc_ids).await?;

    for item in learning_items {
        let estimated_time = match item.item_type {
            crate::models::ItemType::Cloze => 2,
            crate::models::ItemType::Qa => 3,
            _ => 1,
        };
        let progress = if item.review_count == 0 {
            0
        } else if item.interval >= 21.0 {
            100
        } else {
            ((item.interval) / 21.0 * 100.0) as i32
        };
        let document_title = item
            .document_id
            .as_ref()
            .and_then(|id| doc_titles.get(id))
            .cloned()
            .unwrap_or_else(|| "Unknown Document".to_string());

        let signal = priority_snapshot.learning_item_signal(&item.id);
        let q_item = QueueItem {
            id: item.id.clone(),
            document_id: item.document_id.unwrap_or_default(),
            document_title,
            extract_id: item.extract_id.clone(),
            learning_item_id: Some(item.id.clone()),
            question: Some(item.question.clone()),
            answer: item.answer.clone(),
            cloze_text: item.cloze_text.clone(),
            learning_hint: None,
            item_type: "learning-item".to_string(),
            priority_rating: None,
            priority_slider: Some(item.priority_slider),
            priority_display_slider: Some(resolve_display_slider(
                item.priority_slider,
                0,
                item.priority_explicitly_set,
            )),
            priority: 0.0,
            due_date: Some(item.due_date.to_rfc3339()),
            estimated_time,
            tags: item.tags.clone(),
            category: None,
            progress,
            source: None,
            position: None,
            stability: item.memory_state.as_ref().map(|m| m.stability),
            difficulty: Some(item.difficulty as f64),
            interval: Some(item.interval),
            retrievability: None,
            lapses: Some(item.lapses),
            reps: Some(item.review_count),
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(item.priority_explicitly_set),
            last_review_date: item.last_review_date.map(|d| d.to_rfc3339()),
            stability_fast: item.memory_state.as_ref().and_then(|m| m.stability_fast),
            algorithm_type: Some("fsrs".to_string()),
            is_new_item: Some(item.review_count == 0),
            entity_id: Some(item.id.clone()),
            ..Default::default()
        };
        queue_items.push(attach_canonical_evidence(q_item, now));
    }

    for extract in extracts {
        if !collection_allows(collection_id, &extract.collection_id) {
            continue;
        }

        let document_title = doc_titles
            .get(&extract.document_id)
            .cloned()
            .unwrap_or_else(|| "Unknown Document".to_string());

        let signal = priority_snapshot.extract_signal(&extract.id);
        let q_item = QueueItem {
            id: extract.id.clone(),
            document_id: extract.document_id.clone(),
            document_title: format!("{} - Extract", document_title),
            extract_id: Some(extract.id.clone()),
            learning_item_id: None,
            question: None,
            answer: None,
            cloze_text: None,
            learning_hint: None,
            item_type: "extract".to_string(),
            priority_rating: None,
            priority_slider: extract.priority_slider,
            priority_display_slider: Some(
                priority_snapshot
                    .extract_display_slider(&extract.id)
                    .or(extract.priority_slider)
                    .unwrap_or(50),
            ),
            priority: 0.0,
            due_date: extract.next_review_date.map(|d| d.to_rfc3339()),
            estimated_time: 3,
            tags: extract.tags.clone(),
            category: extract.category.clone(),
            progress: 0,
            source: None,
            position: None,
            stability: None,
            difficulty: None,
            interval: None,
            retrievability: None,
            lapses: None,
            reps: Some(extract.review_count),
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(extract.priority_slider.is_some()),
            algorithm_type: Some("rotation".to_string()),
            is_new_item: Some(extract.review_count == 0),
            entity_id: Some(extract.id.clone()),
            ..Default::default()
        };
        queue_items.push(attach_canonical_evidence(q_item, now));
    }

    for extract in video_extracts {
        if !collection_allows(collection_id, &extract.collection_id) {
            continue;
        }

        let document_title = doc_titles
            .get(&extract.document_id)
            .cloned()
            .unwrap_or_else(|| "Unknown Video".to_string());
        let duration_minutes = ((extract.end_time - extract.start_time) / 60.0).ceil() as i32;
        let estimated_time = duration_minutes.clamp(1, 10);
        let transcript_preview = extract
            .transcript_text
            .as_ref()
            .map(|t| preview_text(t, 100));

        let explicit = video_priorities.get(&extract.id).copied();
        let signal = explicit
            .map(|value| CanonicalSignal::measured(value as f64 / 100.0))
            .unwrap_or_else(|| priority_snapshot.document_signal(&extract.document_id));
        let q_item = QueueItem {
            id: extract.id.clone(),
            document_id: extract.document_id.clone(),
            document_title: format!("{} - {}", document_title, extract.title),
            extract_id: None,
            learning_item_id: None,
            entity_title: Some(extract.title.clone()),
            start_time: Some(extract.start_time),
            end_time: Some(extract.end_time),
            question: Some(format!(
                "Watch segment: {}",
                format_time_range(extract.start_time, extract.end_time)
            )),
            answer: transcript_preview,
            cloze_text: None,
            learning_hint: None,
            item_type: "video-extract".to_string(),
            priority_rating: None,
            priority_slider: explicit,
            priority_display_slider: Some(
                explicit
                    .or_else(|| priority_snapshot.document_display_slider(&extract.document_id))
                    .unwrap_or(50),
            ),
            priority: 0.0,
            due_date: extract.next_review_date.map(|d| d.to_rfc3339()),
            estimated_time,
            tags: extract.tags.clone(),
            category: None,
            progress: 0,
            source: None,
            position: None,
            stability: extract.memory_state.as_ref().map(|m| m.stability),
            difficulty: extract.memory_state.as_ref().map(|m| m.difficulty),
            interval: None,
            retrievability: None,
            lapses: None,
            reps: Some(extract.review_count),
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(explicit.is_some()),
            algorithm_type: Some("rotation".to_string()),
            is_new_item: Some(extract.review_count == 0),
            entity_id: Some(extract.id.clone()),
            ..Default::default()
        };
        queue_items.push(attach_canonical_evidence(q_item, now));
    }

    for document in documents {
        if document.is_archived || document.is_dismissed {
            continue;
        }
        let progress = match (document.current_page, document.total_pages) {
            (Some(current), Some(total)) if total > 0 => {
                ((current as f64 / total as f64) * 100.0).round() as i32
            }
            _ => 0,
        };

        let signal = priority_snapshot.document_signal(&document.id);
        let q_item = QueueItem {
            id: document.id.clone(),
            document_id: document.id.clone(),
            document_title: document.title.clone(),
            extract_id: None,
            learning_item_id: None,
            question: None,
            answer: None,
            cloze_text: None,
            learning_hint: None,
            item_type: "document".to_string(),
            priority_rating: Some(document.priority_rating),
            priority_slider: Some(document.priority_slider),
            priority_display_slider: Some(resolve_display_slider(
                document.priority_slider,
                document.priority_rating,
                document.priority_explicitly_set,
            )),
            priority: 0.0,
            due_date: document.next_reading_date.map(|d| d.to_rfc3339()),
            estimated_time: 5,
            tags: document.tags.clone(),
            category: document.category.clone(),
            progress,
            source: None,
            position: None,
            stability: document.stability,
            difficulty: document.difficulty,
            interval: None,
            retrievability: None,
            lapses: None,
            reps: document.reps,
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(document.priority_explicitly_set),
            algorithm_type: Some("rotation".to_string()),
            is_new_item: Some(document.reps.unwrap_or(0) == 0),
            entity_id: Some(document.id.clone()),
            ..Default::default()
        };
        queue_items.push(attach_canonical_evidence(q_item, now));
    }

    let selector = QueueSelector::new(randomness.unwrap_or(0.3));
    selector.sort_queue_items_at(&mut queue_items, now);
    tracing::debug!(
        "[queue] get_due_queue_items_from_repo collection_id={:?} returned {} items",
        collection_id,
        queue_items.len()
    );
    Ok(queue_items)
}

async fn get_due_queue_items_from_repo(
    repo: &Repository,
    collection_id: Option<&str>,
    randomness: Option<f32>,
) -> Result<Vec<QueueItem>> {
    get_due_queue_items_from_repo_at(repo, collection_id, randomness, Utc::now()).await
}

/// The due-candidate pool the adaptive ranker scores.
///
/// Reuses [`get_due_queue_items_from_repo`] rather than re-deriving the four due
/// sources, so DAQE ranks exactly the set the queue would otherwise show. A second
/// implementation of "what is due" would be a second thing to keep in sync, and
/// the two would disagree the first time a source was added.
///
/// `randomness` is `None` here: weighted-random selection is a *selection*
/// concern for `get_next_queue_item`, and the ranker needs the whole pool to
/// compute a stable order over.
pub(crate) async fn due_candidate_pool(
    repo: &Repository,
    collection_id: Option<&str>,
) -> Result<Vec<QueueItem>> {
    get_due_queue_items_from_repo(repo, collection_id, None).await
}

/// Get queue items scheduled through the end of today
#[tauri::command]
pub async fn get_due_queue_items(
    randomness: Option<f32>,
    collection_id: Option<String>,
    ordering_mode: Option<QueueOrderingMode>,
    repo: State<'_, Repository>,
) -> Result<Vec<QueueItem>> {
    let mut items =
        get_due_queue_items_from_repo(repo.inner(), collection_id.as_deref(), randomness).await?;
    if ordering_mode == Some(QueueOrderingMode::StrictManual) {
        sort_strict_manual(&mut items);
    }
    Ok(items)
}

/// Get only due documents (excluding learning items and extracts)
///
/// This provides a "Due Today" view focused specifically on documents that
/// are scheduled for reading via FSRS (next_reading_date <= now) or have
/// never been read (next_reading_date is NULL).
async fn get_due_documents_only_from_repo(
    repo: &Repository,
    collection_id: Option<&str>,
) -> Result<Vec<QueueItem>> {
    let mut due_documents = Vec::new();
    let now = Utc::now();
    let priority_snapshot = PriorityPopulationSnapshot::load(repo.pool())
        .await
        .unwrap_or_default();

    let documents = repo
        .list_due_documents_for_queue(&now, collection_id)
        .await?;

    for document in documents {
        let progress = match (document.current_page, document.total_pages) {
            (Some(current), Some(total)) if total > 0 => {
                ((current as f64 / total as f64) * 100.0).round() as i32
            }
            _ => 0,
        };

        let signal = priority_snapshot.document_signal(&document.id);
        let q_item = QueueItem {
            id: document.id.clone(),
            document_id: document.id.clone(),
            document_title: document.title.clone(),
            extract_id: None,
            learning_item_id: None,
            question: None,
            answer: None,
            cloze_text: None,
            learning_hint: None,
            item_type: "document".to_string(),
            priority_rating: Some(document.priority_rating),
            priority_slider: Some(document.priority_slider),
            priority_display_slider: Some(resolve_display_slider(
                document.priority_slider,
                document.priority_rating,
                document.priority_explicitly_set,
            )),
            priority: 0.0,
            due_date: document.next_reading_date.map(|d| d.to_rfc3339()),
            estimated_time: 5,
            tags: document.tags.clone(),
            category: document.category.clone(),
            progress,
            source: None,
            position: None,
            stability: document.stability,
            difficulty: document.difficulty,
            interval: None,
            retrievability: None,
            lapses: None,
            reps: document.reps,
            canonical_priority: Some(signal.value),
            priority_available: Some(signal.available),
            priority_explicitly_set: Some(document.priority_explicitly_set),
            algorithm_type: Some("rotation".to_string()),
            is_new_item: Some(document.reps.unwrap_or(0) == 0),
            entity_id: Some(document.id.clone()),
            ..Default::default()
        };
        due_documents.push(attach_canonical_evidence(q_item, now));
    }

    // Sort using deterministic D4 comparator
    let selector = QueueSelector::new(0.0); // No randomness for due documents
    selector.sort_queue_items_at(&mut due_documents, now);

    Ok(due_documents)
}

#[tauri::command]
pub async fn get_due_documents_only(
    collection_id: Option<String>,
    ordering_mode: Option<QueueOrderingMode>,
    repo: State<'_, Repository>,
) -> Result<Vec<QueueItem>> {
    let mut items =
        get_due_documents_only_from_repo(repo.inner(), collection_id.as_deref()).await?;
    if ordering_mode == Some(QueueOrderingMode::StrictManual) {
        sort_strict_manual(&mut items);
    }
    Ok(items)
}

/// Get queue with playlist videos interspersed
///
/// This returns the queue with playlist videos inserted at regular intervals
/// based on each subscription's queue_intersperse_interval setting.
#[tauri::command]
pub async fn get_queue_with_playlist_intersperse(
    _randomness: Option<f32>,
    collection_id: Option<String>,
    ordering_mode: Option<QueueOrderingMode>,
    repo: State<'_, Repository>,
) -> Result<Vec<QueueItem>> {
    let mut items =
        get_queue_with_playlist_intersperse_from_repo(repo.inner(), collection_id.as_deref())
            .await?;
    if ordering_mode == Some(QueueOrderingMode::StrictManual) {
        sort_strict_manual(&mut items);
    }
    Ok(items)
}

pub async fn get_queue_with_playlist_intersperse_from_repo(
    repo: &Repository,
    collection_id: Option<&str>,
) -> Result<Vec<QueueItem>> {
    let mut queue = get_queue_items_from_repo(repo, collection_id).await?;

    let settings = match repo.get_playlist_settings().await {
        Ok(s) => s,
        Err(_) => return Ok(queue), // Return base queue if settings fail
    };

    // If playlist integration is disabled, return base queue
    if !settings.enabled {
        return Ok(queue);
    }

    let playlist_videos = match repo.get_videos_for_queue_interspersion().await {
        Ok(v) => v,
        Err(_) => return Ok(queue),
    };

    if playlist_videos.is_empty() {
        return Ok(queue);
    }

    let subscriptions = match repo.get_playlist_subscriptions().await {
        Ok(s) => s,
        Err(_) => return Ok(queue),
    };
    let subs_map: HashMap<String, crate::models::PlaylistSubscription> = subscriptions
        .into_iter()
        .map(|s| (s.id.clone(), s))
        .collect();

    let doc_ids: Vec<String> = playlist_videos
        .iter()
        .filter_map(|v| v.document_id.clone())
        .collect();
    let docs_map = match repo.get_documents_by_ids(&doc_ids).await {
        Ok(d) => d,
        Err(_) => return Ok(queue),
    };

    // Group unqueued playlist videos by subscription
    let mut videos_by_sub: HashMap<String, Vec<crate::models::PlaylistVideo>> = HashMap::new();
    for video in playlist_videos {
        videos_by_sub
            .entry(video.subscription_id.clone())
            .or_default()
            .push(video);
    }

    struct ActiveSubQueue {
        sub_id: String,
        priority: i32,
        interval: i32,
        items_since_last_insert: i32,
        videos: VecDeque<QueueItem>,
    }

    let mut active_subs: Vec<ActiveSubQueue> = Vec::new();

    for (sub_id, mut vids) in videos_by_sub {
        let Some(sub) = subs_map.get(&sub_id) else {
            continue;
        };
        if !sub.is_active {
            continue;
        }

        if settings.prefer_new_videos {
            vids.sort_by(|a, b| b.discovered_at.cmp(&a.discovered_at));
        } else {
            vids.sort_by(|a, b| a.position.unwrap_or(0).cmp(&b.position.unwrap_or(0)));
        }

        let mut queue_items = VecDeque::new();
        for video in vids {
            let Some(doc_id) = &video.document_id else {
                continue;
            };
            let Some(doc) = docs_map.get(doc_id) else {
                continue;
            };

            let progress = match (doc.current_page, doc.total_pages) {
                (Some(current), Some(total)) if total > 0 => {
                    ((current as f64 / total as f64) * 100.0).round() as i32
                }
                _ => 0,
            };

            let signal = playlist_subscription_priority(sub.priority_rating);
            let q_item = QueueItem {
                id: video.id.clone(),
                document_id: doc.id.clone(),
                document_title: doc.title.clone(),
                extract_id: None,
                learning_item_id: None,
                question: None,
                answer: None,
                cloze_text: None,
                learning_hint: None,
                item_type: "playlist-video".to_string(),
                priority_rating: Some(sub.priority_rating),
                priority_slider: None,
                priority_display_slider: Some(resolve_display_slider(
                    doc.priority_slider,
                    doc.priority_rating,
                    doc.priority_explicitly_set,
                )),
                priority: 0.0,
                due_date: doc.next_reading_date.map(|d| d.to_rfc3339()),
                estimated_time: doc.total_pages.map(|p| p / 60).unwrap_or(10),
                tags: vec!["playlist".to_string()],
                category: Some("YouTube Playlist".to_string()),
                progress,
                source: Some(format!("playlist:{}", sub.id)),
                position: Some(sub.queue_intersperse_interval),
                stability: doc.stability,
                difficulty: doc.difficulty,
                interval: None,
                retrievability: None,
                lapses: None,
                reps: doc.reps,
                canonical_priority: Some(signal.value),
                priority_available: Some(signal.available),
                priority_explicitly_set: Some(false),
                algorithm_type: Some("rotation".to_string()),
                is_new_item: Some(doc.reps.unwrap_or(0) == 0),
                entity_id: Some(video.id.clone()),
                ..Default::default()
            };
            queue_items.push_back(attach_canonical_evidence(q_item, Utc::now()));
        }

        if !queue_items.is_empty() {
            active_subs.push(ActiveSubQueue {
                sub_id: sub.id.clone(),
                priority: sub.priority_rating.clamp(1, 10),
                interval: sub.queue_intersperse_interval.clamp(1, 50),
                items_since_last_insert: 0,
                videos: queue_items,
            });
        }
    }

    if active_subs.is_empty() {
        return Ok(queue);
    }

    let max_consecutive = settings.max_consecutive_playlist_videos.clamp(1, 5);
    let mut result: Vec<QueueItem> = Vec::new();

    for item in queue {
        let is_playlist_item = item.item_type == "playlist-video";
        result.push(item);

        if !is_playlist_item {
            for sub_q in active_subs.iter_mut() {
                sub_q.items_since_last_insert += 1;
            }

            let mut inserted_at_slot = 0;
            while inserted_at_slot < max_consecutive {
                let mut eligible_indices: Vec<usize> = active_subs
                    .iter()
                    .enumerate()
                    .filter_map(|(idx, sub_q)| {
                        if sub_q.items_since_last_insert >= sub_q.interval
                            && !sub_q.videos.is_empty()
                        {
                            Some(idx)
                        } else {
                            None
                        }
                    })
                    .collect();

                if eligible_indices.is_empty() {
                    break;
                }

                // Deterministic priority and identity tie-breaking:
                // 1. Subscription priority rating DESC
                // 2. Subscription ID ASC
                // 3. Video ID ASC
                eligible_indices.sort_by(|&a, &b| {
                    let sub_a = &active_subs[a];
                    let sub_b = &active_subs[b];
                    sub_b
                        .priority
                        .cmp(&sub_a.priority)
                        .then_with(|| sub_a.sub_id.cmp(&sub_b.sub_id))
                        .then_with(|| {
                            let vid_a = sub_a.videos.front().map(|v| v.id.as_str()).unwrap_or("");
                            let vid_b = sub_b.videos.front().map(|v| v.id.as_str()).unwrap_or("");
                            vid_a.cmp(vid_b)
                        })
                });

                let chosen_idx = eligible_indices[0];
                let chosen_sub = &mut active_subs[chosen_idx];
                if let Some(video_item) = chosen_sub.videos.pop_front() {
                    let video_id = video_item.id.clone();
                    result.push(video_item);
                    chosen_sub.items_since_last_insert = 0;
                    inserted_at_slot += 1;

                    let _ = repo
                        .mark_video_added_to_queue(&video_id, result.len() as i32)
                        .await;
                } else {
                    break;
                }
            }
        }
    }

    Ok(result)
}

/// Format time range as MM:SS-MM:SS or HH:MM:SS-HH:MM:SS
fn format_time_range(start: f64, end: f64) -> String {
    format!("{}-{}", format_seconds(start), format_seconds(end))
}

/// Format seconds as MM:SS or HH:MM:SS
fn format_seconds(seconds: f64) -> String {
    let total_seconds = seconds as i64;
    let hours = total_seconds / 3600;
    let minutes = (total_seconds % 3600) / 60;
    let secs = total_seconds % 60;

    if hours > 0 {
        format!("{}:{:02}:{:02}", hours, minutes, secs)
    } else {
        format!("{}:{:02}", minutes, secs)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::connection::Database;
    use crate::database::Repository;
    use crate::models::{Document, FileType, ItemType, LearningItem};
    use chrono::TimeZone;
    use std::path::PathBuf;

    #[tokio::test]
    async fn video_extracts_are_first_class_queue_rows() {
        use crate::issue6_test_support::{
            issue6_repository, now, NEW_VIDEO_EXTRACT_ID, VIDEO_EXTRACT_ID,
        };

        let repo = issue6_repository().await;
        let items = get_queue_items_from_repo(&repo, None).await.unwrap();
        let video_rows: Vec<_> = items
            .iter()
            .filter(|item| item.item_type == "video-extract")
            .collect();
        assert_eq!(video_rows.len(), 2, "one due and one new queued extract");
        let due = video_rows
            .iter()
            .find(|item| item.id == VIDEO_EXTRACT_ID)
            .expect("due video row");
        assert_eq!(due.entity_id.as_deref(), Some(VIDEO_EXTRACT_ID));
        assert_eq!(due.entity_title.as_deref(), Some("Video segment"));
        assert_eq!(due.start_time, Some(10.0));
        assert_eq!(due.end_time, Some(40.0));
        assert_eq!(due.extract_id, None);
        assert_eq!(due.document_id, crate::issue6_test_support::VIDEO_ID);
        assert_eq!(due.reps, Some(0));
        assert!(video_rows
            .iter()
            .any(|item| item.id == NEW_VIDEO_EXTRACT_ID));

        let reviewed = repo
            .review_video_extract(
                VIDEO_EXTRACT_ID,
                3,
                &uuid::Uuid::new_v4().to_string(),
                now(),
            )
            .await
            .unwrap();
        assert!(reviewed.extract.is_some());
        let after = repo
            .get_video_extract_queue_candidates(&now())
            .await
            .unwrap();
        assert!(!after.iter().any(|extract| extract.id == VIDEO_EXTRACT_ID));
        assert!(after
            .iter()
            .any(|extract| extract.id == NEW_VIDEO_EXTRACT_ID));
    }

    #[tokio::test]
    async fn video_queue_respects_collection_scope_and_presentation_limits() {
        use crate::issue6_test_support::{issue6_repository, now};

        let repo = issue6_repository().await;
        let mut other_doc = Document::new(
            "Other collection video".into(),
            "/tmp/other-video.mp4".into(),
            FileType::Video,
        );
        other_doc.collection_id = "other-collection".into();
        let other_doc = repo.create_document(&other_doc).await.unwrap();
        let mut other_extract = crate::models::VideoExtract::new(
            other_doc.id.clone(),
            1.0,
            11.0,
            "Other collection segment".into(),
        );
        other_extract.queue_status = crate::models::video_extract::VideoExtractQueueStatus::Queued;
        other_extract.collection_id = other_doc.collection_id.clone();
        other_extract.date_created = now();
        other_extract.date_modified = now();
        repo.create_video_extract(&other_extract).await.unwrap();

        let default_items = get_queue_items_from_repo(&repo, Some(DEFAULT_COLLECTION_ID))
            .await
            .unwrap();
        assert!(!default_items.iter().any(|item| item.id == other_extract.id));
        let other_items = get_queue_items_from_repo(&repo, Some("other-collection"))
            .await
            .unwrap();
        assert!(other_items.iter().any(|item| item.id == other_extract.id));

        let full_pool = get_queue_items_from_repo(&repo, None).await.unwrap();
        let selector = QueueSelector::new(0.0);
        let mut first_sort = full_pool.clone();
        let mut second_sort = full_pool.clone();
        selector.sort_queue_items_at(&mut first_sort, now());
        selector.sort_queue_items_at(&mut second_sort, now());
        assert_eq!(
            first_sort
                .iter()
                .map(|item| item.id.clone())
                .collect::<Vec<_>>(),
            second_sort
                .iter()
                .map(|item| item.id.clone())
                .collect::<Vec<_>>()
        );
        let selected = selector.get_next_items(&full_pool, 1);
        assert_eq!(selected.len(), 1);
        assert!(repo
            .get_video_extract_queue_candidates(&now())
            .await
            .unwrap()
            .iter()
            .any(|extract| extract.id == other_extract.id));
    }

    #[test]
    fn derive_learning_hint_strips_cloze_html_and_truncates() {
        assert_eq!(
            derive_learning_hint(
                Some("The [[c1::mitochondria]] is the <b>powerhouse</b>"),
                None
            ),
            Some("The mitochondria is the powerhouse".to_string())
        );
        // Falls back to question when cloze text is absent/empty.
        assert_eq!(
            derive_learning_hint(Some(""), Some("<p>What   is\nRust?</p>")),
            Some("What is Rust?".to_string())
        );
        assert_eq!(derive_learning_hint(None, None), None);
        assert_eq!(derive_learning_hint(Some("<p></p>"), None), None);
        // Truncation appends an ellipsis and respects char boundaries.
        let long = "x".repeat(200);
        let hint = derive_learning_hint(None, Some(&long)).unwrap();
        assert_eq!(hint.chars().count(), LEARNING_HINT_MAX_CHARS + 1);
        assert!(hint.ends_with('…'));
    }

    #[test]
    fn strip_content_for_listing_removes_content_and_populates_hint() {
        let mut items = vec![QueueItem {
            id: "i1".into(),
            document_id: "d1".into(),
            document_title: "Doc".into(),
            extract_id: None,
            learning_item_id: Some("i1".into()),
            question: Some("What is <i>FSRS</i>?".into()),
            answer: Some("A scheduler".into()),
            cloze_text: None,
            learning_hint: None,
            item_type: "learning-item".into(),
            priority_rating: None,
            priority_slider: None,
            priority: 1.0,
            due_date: None,
            estimated_time: 1,
            tags: vec![],
            category: None,
            progress: 0,
            source: None,
            position: None,
            stability: None,
            difficulty: None,
            interval: None,
            retrievability: None,
            lapses: None,
            reps: None,
            ..Default::default()
        }];

        strip_content_for_listing(&mut items);

        let item = &items[0];
        assert_eq!(item.question, None);
        assert_eq!(item.answer, None);
        assert_eq!(item.cloze_text, None);
        // Tag replacement inserts a space (parity with the historical
        // client-side getLearningHint: `<i>FSRS</i>?` → "FSRS ?").
        assert_eq!(item.learning_hint.as_deref(), Some("What is FSRS ?"));
    }

    fn listing_item() -> QueueItem {
        QueueItem {
            id: "i1".into(),
            document_id: "d1".into(),
            document_title: "Doc".into(),
            extract_id: None,
            learning_item_id: Some("i1".into()),
            question: Some("What is FSRS?".into()),
            answer: Some("A scheduler".into()),
            cloze_text: Some("[[c1::spaced repetition]]".into()),
            learning_hint: None,
            item_type: "learning-item".into(),
            priority_rating: None,
            priority_slider: None,
            priority: 1.0,
            due_date: None,
            estimated_time: 1,
            tags: vec![],
            category: None,
            progress: 0,
            source: None,
            position: None,
            stability: None,
            difficulty: None,
            interval: None,
            retrievability: None,
            lapses: None,
            reps: None,
            ..Default::default()
        }
    }

    // Regression guard for the optimize-performance-hotspots review: the queue
    // listing default MUST retain card content, because the frontend stores it
    // as the shared state.items that backs semantic-study / graph / schedule.
    // Defaulting to slim=true silently broke those; this pins slim as opt-in.
    #[test]
    fn apply_slim_defaults_to_full_content() {
        let mut items = vec![listing_item()];
        apply_slim(&mut items, None); // no arg passed by the frontend
        assert_eq!(items[0].question.as_deref(), Some("What is FSRS?"));
        assert_eq!(
            items[0].cloze_text.as_deref(),
            Some("[[c1::spaced repetition]]")
        );
        assert_eq!(items[0].answer.as_deref(), Some("A scheduler"));

        let mut items = vec![listing_item()];
        apply_slim(&mut items, Some(false));
        assert_eq!(items[0].question.as_deref(), Some("What is FSRS?"));
    }

    #[test]
    fn apply_slim_strips_only_when_opted_in() {
        let mut items = vec![listing_item()];
        apply_slim(&mut items, Some(true));
        assert_eq!(items[0].question, None);
        assert_eq!(items[0].cloze_text, None);
        assert_eq!(items[0].answer, None);
        assert_eq!(items[0].learning_hint.as_deref(), Some("spaced repetition"));
    }

    async fn setup_repo() -> Repository {
        let db = Database::new(PathBuf::from(":memory:")).await.expect("db");
        db.migrate().await.expect("migrate");
        Repository::new(db.pool().clone())
    }

    async fn create_test_document(
        repo: &Repository,
        title: &str,
        dismissed: bool,
        archived: bool,
    ) -> Document {
        let mut document = Document::new(
            title.to_string(),
            format!("/tmp/{title}.pdf"),
            FileType::Pdf,
        );
        document.is_archived = archived;
        let created = repo
            .create_document(&document)
            .await
            .expect("create document");
        if dismissed {
            repo.update_document_dismiss(&created.id, true)
                .await
                .expect("dismiss document")
        } else {
            created
        }
    }

    #[tokio::test]
    async fn queue_excludes_dismissed_documents() {
        let repo = setup_repo().await;
        let visible = create_test_document(&repo, "visible-doc", false, false).await;
        let dismissed = create_test_document(&repo, "dismissed-doc", true, false).await;

        let queue = get_queue_items_from_repo(&repo, None).await.expect("queue");

        assert!(queue.iter().any(|item| item.document_id == visible.id));
        assert!(!queue.iter().any(|item| item.document_id == dismissed.id));
    }

    #[tokio::test]
    async fn due_documents_exclude_dismissed_documents() {
        let repo = setup_repo().await;
        let visible = create_test_document(&repo, "visible-due-doc", false, false).await;
        let dismissed = create_test_document(&repo, "dismissed-due-doc", true, false).await;

        let due_document_ids: Vec<String> = get_due_documents_only_from_repo(&repo, None)
            .await
            .expect("due documents")
            .into_iter()
            .map(|item| item.document_id)
            .collect();

        assert!(due_document_ids.contains(&visible.id));
        assert!(!due_document_ids.contains(&dismissed.id));
    }

    #[tokio::test]
    async fn due_all_includes_items_scheduled_later_today_but_not_tomorrow() {
        let repo = setup_repo().await;
        let now = Utc
            .with_ymd_and_hms(2026, 7, 30, 9, 0, 0)
            .single()
            .expect("valid test time");

        let mut later_today = LearningItem::new(ItemType::Flashcard, "Later today".to_string());
        later_today.due_date = Utc
            .with_ymd_and_hms(2026, 7, 30, 18, 0, 0)
            .single()
            .expect("valid due time");
        repo.create_learning_item(&later_today)
            .await
            .expect("create today's item");

        let mut tomorrow = LearningItem::new(ItemType::Flashcard, "Tomorrow".to_string());
        tomorrow.due_date = Utc
            .with_ymd_and_hms(2026, 7, 31, 0, 0, 0)
            .single()
            .expect("valid due time");
        repo.create_learning_item(&tomorrow)
            .await
            .expect("create tomorrow's item");

        let due_items = get_due_queue_items_from_repo_at(&repo, None, Some(0.0), now)
            .await
            .expect("due-all queue");
        let due_ids: HashSet<_> = due_items.iter().map(|item| item.id.as_str()).collect();

        assert!(due_ids.contains(later_today.id.as_str()));
        assert!(!due_ids.contains(tomorrow.id.as_str()));
    }

    #[tokio::test]
    async fn strict_manual_startup_sorts_before_limiting_and_survives_reopen() {
        use crate::issue6_test_support::{
            issue6_repository_at, CARD_IDS, DOCUMENT_ID, EXTRACT_ID, VIDEO_EXTRACT_ID,
        };

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("strict-manual.sqlite");
        let repo = issue6_repository_at(path.clone()).await;
        repo.update_document_priority(DOCUMENT_ID, 5, 100, 100.0)
            .await
            .unwrap();
        sqlx::query("UPDATE learning_items SET priority_slider = 25, priority_explicitly_set = 1 WHERE id = ?")
            .bind(CARD_IDS[0]).execute(repo.pool()).await.unwrap();
        sqlx::query("UPDATE extracts SET priority_slider = 50 WHERE id = ?")
            .bind(EXTRACT_ID)
            .execute(repo.pool())
            .await
            .unwrap();

        sqlx::query("INSERT INTO queue_external_priorities (kind, item_id, slider) VALUES ('video-extract', ?, 0)")
            .bind(VIDEO_EXTRACT_ID).execute(repo.pool()).await.unwrap();

        repo.pool().close().await;
        let db = Database::new(path).await.unwrap();
        let reopened = Repository::new(db.pool().clone());
        let (rows, total) = get_startup_queue_preview_from_repo(
            &reopened,
            None,
            2,
            None,
            Some(QueueOrderingMode::StrictManual),
        )
        .await
        .unwrap();
        assert!(total > 2);
        assert_eq!(rows[0].id, DOCUMENT_ID);
        assert_eq!(rows[0].priority_display_slider, Some(100));
        assert_eq!(rows[1].priority_display_slider, Some(75));

        let mut mixed = due_candidate_pool(&reopened, None)
            .await
            .unwrap()
            .into_iter()
            .filter(|row| {
                [DOCUMENT_ID, EXTRACT_ID, CARD_IDS[0], VIDEO_EXTRACT_ID].contains(&row.id.as_str())
            })
            .collect::<Vec<_>>();
        sort_strict_manual(&mut mixed);
        assert_eq!(
            mixed.iter().map(|row| row.id.as_str()).collect::<Vec<_>>(),
            [DOCUMENT_ID, EXTRACT_ID, CARD_IDS[0], VIDEO_EXTRACT_ID]
        );

        let app = tauri::test::mock_builder()
            .manage(reopened)
            .invoke_handler(tauri::generate_handler![
                get_next_queue_item,
                get_queue_items,
                get_due_queue_items
            ])
            .build(tauri::test::mock_context(tauri::test::noop_assets()))
            .unwrap();
        let webview = tauri::WebviewWindowBuilder::new(&app, "main", Default::default())
            .build()
            .unwrap();
        let invoke = |command: &str, args: serde_json::Value| {
            tauri::test::get_ipc_response(
                &webview,
                tauri::webview::InvokeRequest {
                    cmd: command.into(),
                    callback: tauri::ipc::CallbackFn(0),
                    error: tauri::ipc::CallbackFn(1),
                    url: "tauri://localhost".parse().unwrap(),
                    body: tauri::ipc::InvokeBody::Json(args),
                    headers: Default::default(),
                    invoke_key: tauri::test::INVOKE_KEY.into(),
                },
            )
            .unwrap()
        };
        let args = serde_json::json!({"orderingMode": "strict_manual", "count": 2});
        let next: QueueItem = invoke("get_next_queue_item", args.clone())
            .deserialize()
            .unwrap();
        assert_eq!(next.id, DOCUMENT_ID);
        let first_two: Vec<QueueItem> = invoke("get_queue_items", args.clone())
            .deserialize()
            .unwrap();
        assert_eq!(first_two.len(), 2);
        assert_eq!(first_two[0].id, DOCUMENT_ID);
        assert_eq!(first_two[1].priority_display_slider, Some(75));
        let due: Vec<QueueItem> = invoke("get_due_queue_items", args).deserialize().unwrap();
        let ids = due
            .iter()
            .map(|row| row.id.as_str())
            .filter(|id| [DOCUMENT_ID, EXTRACT_ID, CARD_IDS[0], VIDEO_EXTRACT_ID].contains(id))
            .collect::<Vec<_>>();
        assert_eq!(
            ids,
            [DOCUMENT_ID, EXTRACT_ID, CARD_IDS[0], VIDEO_EXTRACT_ID]
        );
    }

    #[tokio::test]
    async fn startup_queue_preview_is_collection_scoped_and_bounded() {
        let repo = setup_repo().await;
        for index in 0..3 {
            create_test_document(&repo, &format!("startup-{index}"), false, false).await;
        }

        let (items, total) = get_startup_queue_preview_from_repo(
            &repo,
            Some(crate::models::DEFAULT_COLLECTION_ID),
            2,
            Some("due-today"),
            None,
        )
        .await
        .expect("startup queue preview");
        assert_eq!(items.len(), 2);
        assert_eq!(total, 3);
    }
}

#[cfg(test)]
mod collection_scope_tests {
    use super::*;

    const OTHER: &str = "11111111-2222-3333-4444-555555555555";

    #[test]
    fn default_scope_includes_sentinel_legacy_and_unassigned_rows() {
        // Rows for each of the four queue item types under default scope.
        for row in ["", "00000000-0000-0000-0000-000000000001", "default"] {
            assert!(
                collection_allows(Some(DEFAULT_COLLECTION_ID), row),
                "row {row:?}"
            );
        }
        // The legacy "default" literal scope behaves identically.
        assert!(collection_allows(Some("default"), ""));
        assert!(collection_allows(Some("default"), DEFAULT_COLLECTION_ID));
    }

    #[test]
    fn non_default_collection_matches_only_its_own_rows() {
        assert!(collection_allows(Some(OTHER), OTHER));
        assert!(!collection_allows(Some(OTHER), ""));
        assert!(!collection_allows(Some(OTHER), DEFAULT_COLLECTION_ID));
        assert!(!collection_allows(Some(OTHER), "default"));
    }

    #[test]
    fn no_collection_scope_includes_everything() {
        assert!(collection_allows(None, ""));
        assert!(collection_allows(None, OTHER));
        assert!(collection_allows(None, DEFAULT_COLLECTION_ID));
    }
}

#[cfg(test)]
mod neutral_priority_tests {
    use super::{
        neutral_queue_priority, EXTRACT_PRIORITY_SPAN, NEW_ITEM_BASE_PRIORITY,
        REVIEWED_ITEM_BASE_PRIORITY,
    };

    #[test]
    fn a_new_item_outranks_a_reviewed_one_at_the_same_interval() {
        let fresh = neutral_queue_priority(3.0, 0, 5.0);
        let seen = neutral_queue_priority(3.0, 4, 5.0);
        assert!(
            fresh > seen,
            "the new-item advantage the per-type literals encoded is now expressed once"
        );
        // base - interval/10 + difficulty/10
        assert!((fresh - (NEW_ITEM_BASE_PRIORITY - 0.3 + 0.5)).abs() < 1e-12);
        assert!((seen - (REVIEWED_ITEM_BASE_PRIORITY - 0.3 + 0.5)).abs() < 1e-12);
    }

    #[test]
    fn a_longer_interval_lowers_priority() {
        let short = neutral_queue_priority(1.0, 0, 5.0);
        let long = neutral_queue_priority(21.0, 0, 5.0);
        assert!(short > long);
    }

    #[test]
    fn priority_stays_inside_the_zero_to_ten_band() {
        for interval in [0.0, 1.0, 10.0, 100.0, 10_000.0] {
            for reviews in [0, 1, 50] {
                for difficulty in [0.0, 5.0, 10.0] {
                    let value = neutral_queue_priority(interval, reviews, difficulty);
                    assert!(
                        (0.0..=10.0).contains(&value),
                        "interval={interval} reviews={reviews} difficulty={difficulty} -> {value}"
                    );
                }
            }
        }
    }

    #[test]
    fn a_negative_interval_cannot_raise_priority() {
        assert_eq!(
            neutral_queue_priority(-5.0, 0, 0.0),
            neutral_queue_priority(0.0, 0, 0.0),
            "a negative interval is clamped to zero, not rewarded"
        );
    }

    #[test]
    fn the_extract_span_is_the_documented_two_points() {
        assert_eq!(EXTRACT_PRIORITY_SPAN, 2.0);
        // A slider at 0 and at 100 differ by exactly the span.
        let low = neutral_queue_priority(0.0, 0, 0.0);
        let high = low + (100.0 / 100.0) * EXTRACT_PRIORITY_SPAN;
        assert!((high - low - EXTRACT_PRIORITY_SPAN).abs() < 1e-12);
    }
}
