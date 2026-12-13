//! Repository pattern for database operations

use crate::database::{
    find_node_id_in_tx, find_node_id_pool, register_node_in_tx, unlink_node_in_tx,
    DocumentChunkEmbedding, ElementKind, QueueItemEmbedding, ELEMENT_TYPE_ITEM, ELEMENT_TYPE_TOPIC,
};
use crate::error::{PlethoraError, Result};
use crate::models::collection::{Collection, DEFAULT_COLLECTION_ID};
use crate::models::{
    CardVersionEntry, Document, DocumentMetadata, Extract, FileType, ImageAsset,
    ImageAssetWithUsage, ItemState, ItemType, LearningItem, StartupDocumentSummary,
    TranscriptionJobStatus, TranscriptionQueueEntry, TranscriptionQueueEntryWithDoc, VideoExtract,
};
use crate::sync::bootstrap;
use crate::sync::journal::{journal_entity, notify_after_commit};
use crate::sync::outbox::{self, learning_item_revision};
use crate::sync::payload::{self, delete_payload, timestamp_revision};
use crate::sync::settings::is_syncable_setting_key;
use crate::sync::types::{EntityType, SyncOperation};
use chrono::Utc;
use sqlx::{sqlite::SqliteRow, Pool, Row, Sqlite};
use std::collections::HashMap;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DocumentQueueInfo {
    pub title: String,
    pub is_archived: bool,
    pub is_dismissed: bool,
}

/// Daily due-count rows per item type plus the overdue backlog counts, as
/// served by `get_workload_forecast_grouped`. Extracts and video extracts are
/// counted alongside learning items and documents so the forecast covers the
/// same types the Due All queue serves.
#[derive(Debug, Default)]
pub struct WorkloadForecastGrouped {
    pub learning_rows: Vec<(String, i64)>,
    pub document_rows: Vec<(String, i64)>,
    pub extract_rows: Vec<(String, i64)>,
    pub video_extract_rows: Vec<(String, i64)>,
    pub overdue_learning_items: i64,
    pub overdue_documents: i64,
    pub overdue_extracts: i64,
    pub overdue_video_extracts: i64,
}

/// Update `documents.content` from a canonical transcript and update
/// `content_hash` / `content_updated_at` / `date_modified` only when the
/// underlying content actually changed. Marks `'indexed'` AI index rows as
/// `'stale'` when the content changes. Returns `true` if `content` changed.
pub async fn sync_document_transcript_content(
    conn: &mut sqlx::SqliteConnection,
    document_id: &str,
    content: &str,
) -> Result<bool> {
    let existing: Option<(Option<String>, Option<String>)> =
        sqlx::query_as("SELECT content, content_hash FROM documents WHERE id = ?1")
            .bind(document_id)
            .fetch_optional(&mut *conn)
            .await?;
    let Some((existing_content, existing_hash)) = existing else {
        return Ok(false);
    };

    let next_hash = crate::processor::generate_content_hash(content);
    let text_changed = existing_content.as_deref() != Some(content);
    let now = Utc::now();

    if text_changed {
        sqlx::query(
            "UPDATE documents SET content = ?1, content_hash = ?2, content_updated_at = ?3, date_modified = ?3 WHERE id = ?4",
        )
        .bind(content)
        .bind(&next_hash)
        .bind(now)
        .bind(document_id)
        .execute(&mut *conn)
        .await?;

        sqlx::query(
            "UPDATE ai_index_state SET state = 'stale' WHERE document_id = ?1 AND state = 'indexed'",
        )
        .bind(document_id)
        .execute(&mut *conn)
        .await?;

        return Ok(true);
    }

    if existing_hash.as_deref() != Some(next_hash.as_str()) {
        sqlx::query(
            "UPDATE documents SET content_hash = ?1, content_updated_at = COALESCE(content_updated_at, date_added, ?2) WHERE id = ?3",
        )
        .bind(&next_hash)
        .bind(now)
        .bind(document_id)
        .execute(&mut *conn)
        .await?;
    }

    Ok(false)
}

/// Find document IDs representing a promoted podcast episode transcript.
pub async fn find_podcast_episode_document_ids(
    conn: &mut sqlx::SqliteConnection,
    episode_id: &str,
) -> Result<Vec<String>> {
    let expected_source = format!("podcast:{episode_id}");
    let like_pattern = format!("%{expected_source}%");
    let expected_path = format!("podcast://{episode_id}");
    let rows: Vec<(String, String, Option<String>)> = sqlx::query_as(
        "SELECT id, file_path, metadata FROM documents WHERE file_path = ?1 OR metadata LIKE ?2",
    )
    .bind(&expected_path)
    .bind(&like_pattern)
    .fetch_all(&mut *conn)
    .await?;

    let mut matched = Vec::new();
    for (doc_id, file_path, meta_json) in rows {
        let matches_source = meta_json
            .as_deref()
            .and_then(|raw| serde_json::from_str::<serde_json::Value>(raw).ok())
            .and_then(|val| {
                val.get("source")
                    .and_then(|s| s.as_str())
                    .map(|s| s == expected_source)
            })
            .unwrap_or(false);
        if file_path == expected_path || matches_source {
            matched.push(doc_id);
        }
    }
    Ok(matched)
}

#[derive(Debug, Clone)]
pub struct ArenaReviewProvenance<'a> {
    pub schedule_source: &'a str,
    pub schedule_model_id: Option<&'a str>,
    pub arena_commit_id: &'a str,
    pub recommended_interval: f64,
    pub decision_time_ms: u64,
    pub snapshot: &'a str,
}

#[derive(sqlx::FromRow, Debug, Clone)]
struct TranscriptionQueueDbRow {
    id: String,
    document_id: String,
    chapter_id: Option<String>,
    audio_path: String,
    provider: String,
    model_id: String,
    language: String,
    status: String,
    error_message: Option<String>,
    priority: i32,
    created_at: String,
    started_at: Option<String>,
    completed_at: Option<String>,
    retry_count: i32,
    progress: i32,
    #[sqlx(default)]
    processed_duration_ms: i64,
    #[sqlx(default)]
    total_duration_ms: Option<i64>,
    #[sqlx(default)]
    transcription_mode: String,
    #[sqlx(default)]
    session_id: Option<String>,
    #[sqlx(default)]
    asset_id: Option<String>,
    #[sqlx(default)]
    transcript_revision: i64,
    #[sqlx(default)]
    executor: Option<String>,
    #[sqlx(default)]
    plan_json: Option<String>,
    #[sqlx(default)]
    lease_owner: Option<String>,
    #[sqlx(default)]
    lease_expires_at: Option<i64>,
    #[sqlx(default)]
    cancel_epoch: i64,
    #[sqlx(default)]
    blocked_reason: Option<String>,
    #[sqlx(default)]
    authorization_json: Option<String>,
}

impl TranscriptionQueueDbRow {
    fn into_entry(self) -> TranscriptionQueueEntry {
        TranscriptionQueueEntry {
            id: self.id,
            document_id: self.document_id,
            chapter_id: self.chapter_id,
            audio_path: self.audio_path,
            provider: self.provider,
            model_id: self.model_id,
            language: self.language,
            status: Repository::parse_job_status(&self.status),
            error_message: self.error_message,
            priority: self.priority,
            created_at: self.created_at.parse().unwrap_or_else(|_| Utc::now()),
            started_at: self.started_at.and_then(|t| t.parse().ok()),
            completed_at: self.completed_at.and_then(|t| t.parse().ok()),
            retry_count: self.retry_count,
            progress: self.progress,
            processed_duration_ms: self.processed_duration_ms,
            total_duration_ms: self.total_duration_ms,
            transcription_mode: self.transcription_mode,
            session_id: self.session_id,
            asset_id: self.asset_id,
            transcript_revision: self.transcript_revision,
            executor: self.executor,
            plan_json: self.plan_json,
            lease_owner: self.lease_owner,
            lease_expires_at: self.lease_expires_at,
            cancel_epoch: self.cancel_epoch,
            blocked_reason: self.blocked_reason,
            authorization_json: self.authorization_json,
        }
    }
}

#[derive(sqlx::FromRow, Debug, Clone)]
struct FullTranscriptionQueueDbRow {
    id: String,
    document_id: String,
    chapter_id: Option<String>,
    audio_path: String,
    provider: String,
    model_id: String,
    language: String,
    status: String,
    error_message: Option<String>,
    priority: i32,
    created_at: String,
    started_at: Option<String>,
    completed_at: Option<String>,
    retry_count: i32,
    progress: i32,
    #[sqlx(default)]
    processed_duration_ms: i64,
    #[sqlx(default)]
    total_duration_ms: Option<i64>,
    #[sqlx(default)]
    transcription_mode: String,
    #[sqlx(default)]
    session_id: Option<String>,
    #[sqlx(default)]
    asset_id: Option<String>,
    #[sqlx(default)]
    transcript_revision: i64,
    #[sqlx(default)]
    executor: Option<String>,
    #[sqlx(default)]
    plan_json: Option<String>,
    #[sqlx(default)]
    lease_owner: Option<String>,
    #[sqlx(default)]
    lease_expires_at: Option<i64>,
    #[sqlx(default)]
    cancel_epoch: i64,
    #[sqlx(default)]
    blocked_reason: Option<String>,
    #[sqlx(default)]
    authorization_json: Option<String>,
    document_title: String,
}

impl FullTranscriptionQueueDbRow {
    fn into_entry_with_doc(self) -> TranscriptionQueueEntryWithDoc {
        TranscriptionQueueEntryWithDoc {
            entry: TranscriptionQueueEntry {
                id: self.id,
                document_id: self.document_id,
                chapter_id: self.chapter_id,
                audio_path: self.audio_path,
                provider: self.provider,
                model_id: self.model_id,
                language: self.language,
                status: Repository::parse_job_status(&self.status),
                error_message: self.error_message,
                priority: self.priority,
                created_at: self.created_at.parse().unwrap_or_else(|_| Utc::now()),
                started_at: self.started_at.and_then(|t| t.parse().ok()),
                completed_at: self.completed_at.and_then(|t| t.parse().ok()),
                retry_count: self.retry_count,
                progress: self.progress,
                processed_duration_ms: self.processed_duration_ms,
                total_duration_ms: self.total_duration_ms,
                transcription_mode: self.transcription_mode,
                session_id: self.session_id,
                asset_id: self.asset_id,
                transcript_revision: self.transcript_revision,
                executor: self.executor,
                plan_json: self.plan_json,
                lease_owner: self.lease_owner,
                lease_expires_at: self.lease_expires_at,
                cancel_epoch: self.cancel_epoch,
                blocked_reason: self.blocked_reason,
                authorization_json: self.authorization_json,
            },
            document_title: self.document_title,
        }
    }
}

#[derive(Clone)]
pub struct Repository {
    pool: Pool<Sqlite>,
}

/// Resume state for an interrupted on-device (Android STT) transcription job:
/// how far decoding got and how many segments were already persisted.
#[derive(Debug, Clone)]
pub struct TranscriptionCheckpoint {
    pub document_id: String,
    pub model_id: String,
    pub decode_offset_ms: i64,
    pub segment_cursor: i64,
}

/// Decode one `image_assets` row into an `ImageAsset`. Centralized so the four
/// image-asset read methods stay in sync.
fn row_to_image_asset(row: &SqliteRow) -> ImageAsset {
    ImageAsset {
        id: row.try_get("id").unwrap_or_default(),
        mime_type: row
            .try_get("mime_type")
            .unwrap_or_else(|_| "image/png".to_string()),
        file_name: row.try_get("file_name").ok(),
        content: row.try_get("content").unwrap_or_default(),
        byte_size: row.try_get("byte_size").unwrap_or_default(),
        sha256: row.try_get("sha256").unwrap_or_default(),
        width: row.try_get("width").ok(),
        height: row.try_get("height").ok(),
        created_at: row.try_get("created_at").unwrap_or_else(|_| Utc::now()),
        updated_at: row.try_get("updated_at").unwrap_or_else(|_| Utc::now()),
        metadata: row.try_get("metadata").ok(),
    }
}

impl Repository {
    pub fn new(pool: Pool<Sqlite>) -> Self {
        Self { pool }
    }

    /// Get a reference to the connection pool (for raw queries in import modules).
    pub fn db_pool(&self) -> &Pool<Sqlite> {
        &self.pool
    }

    pub fn pool(&self) -> &Pool<Sqlite> {
        &self.pool
    }

    /// Begin an immediate write transaction (`BEGIN IMMEDIATE`) with retry on
    /// `SQLITE_BUSY`. Prefer this over `pool().begin()` for write transactions.
    pub async fn begin_write(
        &self,
    ) -> std::result::Result<crate::database::connection::WriteTransaction, sqlx::Error> {
        crate::database::connection::begin_write(&self.pool).await
    }

    // Helper to parse file type from string
    fn parse_file_type(s: &str) -> FileType {
        match s {
            "pdf" => FileType::Pdf,
            "epub" => FileType::Epub,
            "markdown" => FileType::Markdown,
            "html" => FileType::Html,
            "youtube" => FileType::Youtube,
            "audio" => FileType::Audio,
            "video" => FileType::Video,
            "image" => FileType::Image,
            _ => FileType::Other,
        }
    }

    // Helper to parse item type from string
    fn parse_item_type(s: &str) -> ItemType {
        match s {
            "flashcard" => ItemType::Flashcard,
            "cloze" => ItemType::Cloze,
            "qa" => ItemType::Qa,
            _ => ItemType::Basic,
        }
    }

    // Helper to parse item state from string
    fn parse_item_state(s: &str) -> ItemState {
        match s {
            "new" => ItemState::New,
            "learning" => ItemState::Learning,
            "review" => ItemState::Review,
            _ => ItemState::Relearning,
        }
    }

    // Helper to parse memory state from optional stability and difficulty
    fn parse_memory_state(
        stability: Option<f64>,
        difficulty: Option<f64>,
        stability_fast: Option<f64>,
    ) -> Option<crate::models::MemoryState> {
        match (stability, difficulty) {
            (Some(s), Some(d)) => Some(crate::models::MemoryState {
                stability: s,
                difficulty: d,
                stability_fast,
            }),
            _ => None,
        }
    }

    fn memory_state_columns(
        memory_state: &Option<crate::models::MemoryState>,
    ) -> (Option<f64>, Option<f64>, Option<f64>) {
        memory_state
            .as_ref()
            .map(|s| (Some(s.stability), Some(s.difficulty), s.stability_fast))
            .unwrap_or((None, None, None))
    }

    /// Decode one `learning_items` row into a `LearningItem`. Centralized so the
    /// four read methods stay in sync (and so the `updated_at` sync-clock field
    /// is mapped consistently — it is `None` on legacy rows until next review).
    pub fn row_to_learning_item(row: &SqliteRow) -> Result<LearningItem> {
        let item_type_str: String = row.try_get("item_type")?;
        let state_str: String = row.try_get("state")?;
        let tags_json: String = row.try_get("tags")?;
        let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
        let image_asset_ids_json: String = row
            .try_get("image_asset_ids")
            .unwrap_or_else(|_| "[]".to_string());
        let image_asset_ids: Vec<String> =
            serde_json::from_str(&image_asset_ids_json).unwrap_or_default();
        let interaction_metadata_json: Option<String> = row.try_get("interaction_metadata").ok();
        let interaction_metadata = interaction_metadata_json
            .as_deref()
            .and_then(|value| serde_json::from_str(value).ok());

        let stability: Option<f64> = row.try_get("memory_state_stability").ok();
        let difficulty: Option<f64> = row.try_get("memory_state_difficulty").ok();
        let stability_fast: Option<f64> = row.try_get("memory_state_stability_fast").ok();
        let memory_state = Self::parse_memory_state(stability, difficulty, stability_fast);

        let algorithm_type: String = row
            .try_get("algorithm_type")
            .unwrap_or_else(|_| "fsrs".to_string());
        let algorithm_state: Option<String> = row.try_get("algorithm_state").ok();

        let cloze_ranges_json: Option<String> = row.try_get("cloze_ranges").ok();
        let cloze_ranges: Option<Vec<(usize, usize)>> = cloze_ranges_json
            .as_deref()
            .and_then(|value| serde_json::from_str(value).ok());

        Ok(LearningItem {
            id: row.try_get("id")?,
            collection_id: row
                .try_get("collection_id")
                .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
            extract_id: row.try_get("extract_id")?,
            document_id: row.try_get("document_id")?,
            item_type: Self::parse_item_type(&item_type_str),
            question: row.try_get("question")?,
            answer: row.try_get("answer")?,
            cloze_text: row.try_get("cloze_text")?,
            cloze_ranges,
            difficulty: row.try_get("difficulty")?,
            interval: row.try_get("interval")?,
            ease_factor: row.try_get("ease_factor")?,
            due_date: row.try_get("due_date")?,
            date_created: row.try_get("date_created")?,
            date_modified: row.try_get("date_modified")?,
            last_review_date: row.try_get("last_review_date")?,
            review_count: row.try_get("review_count")?,
            lapses: row.try_get("lapses")?,
            state: Self::parse_item_state(&state_str),
            is_suspended: row.try_get("is_suspended")?,
            tags,
            image_asset_ids,
            interaction_metadata,
            memory_state,
            algorithm_type,
            algorithm_state,
            updated_at: row.try_get("updated_at").ok(),
            first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
            priority_slider: row.try_get("priority_slider").unwrap_or(50),
            priority_score: row.try_get("priority_score").unwrap_or(0.0),
            priority_explicitly_set: row
                .try_get::<i64, _>("priority_explicitly_set")
                .map(|v| v != 0)
                .unwrap_or(false),
            source_reference: row.try_get("source_reference").ok().flatten(),
            acceptance_id: row.try_get("acceptance_id").ok().flatten(),
            proposal_id: row.try_get("proposal_id").ok().flatten(),
        })
    }

    pub(crate) fn row_to_document(row: &SqliteRow) -> Result<Document> {
        let file_type: String = row.try_get("file_type")?;
        let tags_json: String = row.try_get("tags").unwrap_or_else(|_| "[]".to_string());
        let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
        let metadata_json: Option<String> = row.try_get("metadata").ok().flatten();
        let metadata = metadata_json.and_then(|json| serde_json::from_str(&json).ok());

        Ok(Document {
            id: row.try_get("id")?,
            collection_id: row
                .try_get("collection_id")
                .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
            title: row.try_get("title")?,
            file_path: row.try_get("file_path").unwrap_or_default(),
            file_type: Self::parse_file_type(&file_type),
            content: Self::decode_optional_text(row, "content"),
            content_hash: row.try_get("content_hash").ok().flatten(),
            total_pages: row.try_get("total_pages").ok().flatten(),
            current_page: row.try_get("current_page").ok().flatten(),
            current_scroll_percent: row.try_get("current_scroll_percent").ok().flatten(),
            current_cfi: row.try_get("current_cfi").ok().flatten(),
            current_view_state: row.try_get("current_view_state").ok().flatten(),
            position_json: row.try_get("position_json").ok().flatten(),
            progress_percent: row.try_get("progress_percent").ok().flatten(),
            category: row.try_get("category").ok().flatten(),
            tags,
            date_added: row.try_get("date_added")?,
            date_modified: row.try_get("date_modified")?,
            content_updated_at: row.try_get("content_updated_at").ok().flatten(),
            date_last_reviewed: row.try_get("date_last_reviewed").ok().flatten(),
            extract_count: row.try_get("extract_count").unwrap_or(0),
            learning_item_count: row.try_get("learning_item_count").unwrap_or(0),
            priority_rating: row.try_get("priority_rating").unwrap_or(0),
            priority_slider: row.try_get("priority_slider").unwrap_or(0),
            priority_score: row.try_get("priority_score").unwrap_or(0.0),
            priority_explicitly_set: row
                .try_get::<Option<i64>, _>("priority_explicitly_set")
                .ok()
                .flatten()
                .map(|value| value != 0)
                .unwrap_or(false),
            is_archived: row.try_get("is_archived").unwrap_or(false),
            is_favorite: row.try_get("is_favorite").unwrap_or(false),
            is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
            is_local_only: row.try_get("is_local_only")?,
            is_ai_excluded: row.try_get("is_ai_excluded")?,
            privacy_version: row.try_get("privacy_version")?,
            metadata,
            cover_image_url: row.try_get("cover_image_url").ok().flatten(),
            cover_image_source: row.try_get("cover_image_source").ok().flatten(),
            next_reading_date: row.try_get("next_reading_date").ok().flatten(),
            reading_count: row.try_get("reading_count").unwrap_or(0),
            stability: row.try_get("stability").ok().flatten(),
            difficulty: row.try_get("difficulty").ok().flatten(),
            reps: row.try_get("reps").ok().flatten(),
            total_time_spent: row.try_get("total_time_spent").ok().flatten(),
            consecutive_count: row.try_get("consecutive_count").ok().flatten(),
            interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
            first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
        })
    }

    pub(crate) fn row_to_extract(row: &SqliteRow) -> Result<Extract> {
        let tags_json: String = row.try_get("tags").unwrap_or_else(|_| "[]".to_string());
        let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
        let memory_state = Self::parse_memory_state(
            row.try_get("memory_state_stability").ok().flatten(),
            row.try_get("memory_state_difficulty").ok().flatten(),
            None,
        );
        let selection_context = row
            .try_get::<Option<String>, _>("selection_context")
            .ok()
            .flatten()
            .and_then(|json| serde_json::from_str(&json).ok());

        Ok(Extract {
            id: row.try_get("id")?,
            collection_id: row
                .try_get("collection_id")
                .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
            document_id: row.try_get("document_id")?,
            content: row.try_get("content")?,
            html_content: row.try_get("html_content").ok().flatten(),
            source_url: row.try_get("source_url").ok().flatten(),
            page_title: row.try_get("page_title").ok().flatten(),
            page_number: row.try_get("page_number").ok().flatten(),
            selection_context,
            highlight_color: row.try_get("highlight_color").ok().flatten(),
            notes: row.try_get("notes").ok().flatten(),
            progressive_disclosure_level: row.try_get("progressive_disclosure_level").unwrap_or(0),
            max_disclosure_level: row.try_get("max_disclosure_level").unwrap_or(3),
            progressive_summaries: row
                .try_get::<Option<String>, _>("progressive_summaries")
                .ok()
                .flatten()
                .and_then(|json| serde_json::from_str(&json).ok()),
            date_created: row.try_get("date_created")?,
            date_modified: row.try_get("date_modified")?,
            tags,
            category: row.try_get("category").ok().flatten(),
            memory_state,
            next_review_date: row.try_get("next_review_date").ok().flatten(),
            last_review_date: row.try_get("last_review_date").ok().flatten(),
            review_count: row.try_get("review_count").unwrap_or(0),
            reps: row.try_get("reps").unwrap_or(0),
            source_hash: row.try_get("source_hash").ok().flatten(),
            priority_score: row.try_get("priority_score").unwrap_or(0.0),
            priority_slider: row.try_get("priority_slider").ok().flatten(),
            is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
            total_time_spent: row.try_get("total_time_spent").ok().flatten(),
        })
    }

    pub(crate) async fn journal_document_fields(
        tx: &mut sqlx::Transaction<'_, Sqlite>,
        id: &str,
        fields: &[&str],
    ) -> Result<Document> {
        let row = sqlx::query("SELECT * FROM documents WHERE id = ?1")
            .bind(id)
            .fetch_optional(&mut **tx)
            .await?
            .ok_or_else(|| PlethoraError::NotFound(format!("Document {}", id)))?;
        let document = Self::row_to_document(&row)?;
        let payload = payload::document_payload_with_fields(&document, fields)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            tx,
            EntityType::Document,
            id,
            SyncOperation::Update,
            None,
            payload,
        )
        .await?;
        Ok(document)
    }

    async fn journal_extract_fields(
        tx: &mut sqlx::Transaction<'_, Sqlite>,
        id: &str,
        fields: &[&str],
    ) -> Result<Extract> {
        let row = sqlx::query("SELECT * FROM extracts WHERE id = ?1")
            .bind(id)
            .fetch_optional(&mut **tx)
            .await?
            .ok_or_else(|| PlethoraError::NotFound(format!("Extract {}", id)))?;
        let extract = Self::row_to_extract(&row)?;
        let payload = payload::extract_payload_with_fields(&extract, fields)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            tx,
            EntityType::Extract,
            id,
            SyncOperation::Update,
            None,
            payload,
        )
        .await?;
        Ok(extract)
    }

    pub(crate) fn row_to_tag(row: &SqliteRow) -> Result<crate::models::Tag> {
        let prereqs_json: String = row.try_get("prerequisites").unwrap_or_else(|_| "[]".into());
        let prerequisites: Vec<String> = serde_json::from_str(&prereqs_json).unwrap_or_default();
        let centroid_blob: Option<Vec<u8>> = row.try_get("centroid").ok().flatten();
        let centroid = centroid_blob.and_then(|bytes| {
            if bytes.len() % 4 != 0 {
                return None;
            }
            Some(
                bytes
                    .chunks_exact(4)
                    .map(|chunk| f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
                    .collect(),
            )
        });

        Ok(crate::models::Tag {
            id: row.try_get("id")?,
            name: row.try_get("name")?,
            prerequisites,
            maturity_threshold: row.try_get("maturity_threshold").unwrap_or(0.8),
            centroid,
            coherence: row.try_get("coherence").ok().flatten(),
            item_count: row.try_get("item_count").unwrap_or(0),
            avg_stability: row.try_get("avg_stability").ok().flatten(),
            mature_count: row.try_get("mature_count").unwrap_or(0),
            date_created: row.try_get("date_created")?,
            date_modified: row.try_get("date_modified")?,
        })
    }

    // Helper to decode possibly-corrupt UTF-8 text columns without panicking.
    fn decode_optional_text(row: &SqliteRow, column: &str) -> Option<String> {
        match row.try_get::<Option<String>, _>(column) {
            Ok(value) => value,
            Err(_) => match row.try_get::<Option<Vec<u8>>, _>(column) {
                Ok(Some(bytes)) => Some(String::from_utf8_lossy(&bytes).into_owned()),
                Ok(None) => None,
                Err(_) => None,
            },
        }
    }

    // Collection operations

    pub async fn create_collection(
        &self,
        name: &str,
        icon: Option<&str>,
        color: Option<&str>,
    ) -> Result<Collection> {
        let collection = Collection::new(name.to_string());
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "INSERT INTO collections (id, name, icon, color, created_at, modified_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
        )
        .bind(&collection.id)
        .bind(&collection.name)
        .bind(icon)
        .bind(color)
        .bind(now)
        .bind(now)
        .execute(&mut *tx)
        .await?;
        let item_payload = payload::collection_payload(&collection)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Collection,
            &collection.id,
            SyncOperation::Create,
            Some(0),
            item_payload,
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(collection)
    }

    pub async fn get_collections(&self) -> Result<Vec<Collection>> {
        let rows = sqlx::query("SELECT * FROM collections ORDER BY name ASC")
            .fetch_all(&self.pool)
            .await?;
        Ok(rows
            .iter()
            .map(|row| Collection {
                id: row.get("id"),
                name: row.get("name"),
                icon: row.try_get("icon").ok(),
                color: row.try_get("color").ok(),
                is_default: row.try_get("is_default").unwrap_or(false),
                created_at: row.try_get("created_at").unwrap_or_else(|_| Utc::now()),
                updated_at: row
                    .try_get("modified_at")
                    .or_else(|_| row.try_get("updated_at"))
                    .unwrap_or_else(|_| Utc::now()),
            })
            .collect())
    }

    pub async fn get_collection(&self, id: &str) -> Result<Option<Collection>> {
        let row = sqlx::query("SELECT * FROM collections WHERE id = ?")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;
        Ok(row.map(|row| Collection {
            id: row.get("id"),
            name: row.get("name"),
            icon: row.try_get("icon").ok(),
            color: row.try_get("color").ok(),
            is_default: row.try_get("is_default").unwrap_or(false),
            created_at: row.try_get("created_at").unwrap_or_else(|_| Utc::now()),
            updated_at: row
                .try_get("modified_at")
                .or_else(|_| row.try_get("updated_at"))
                .unwrap_or_else(|_| Utc::now()),
        }))
    }

    pub async fn update_collection(
        &self,
        id: &str,
        name: Option<&str>,
        icon: Option<&str>,
        color: Option<&str>,
    ) -> Result<Collection> {
        let existing = self
            .get_collection(id)
            .await?
            .ok_or_else(|| PlethoraError::NotFound(format!("Collection {} not found", id)))?;

        let new_name = name.unwrap_or(&existing.name);
        let new_icon = icon.or(existing.icon.as_deref());
        let new_color = color.or(existing.color.as_deref());
        let now = Utc::now();

        let mut tx = self.pool.begin().await?;
        sqlx::query("UPDATE collections SET name = ?1, icon = ?2, color = ?3, modified_at = ?4 WHERE id = ?5")
            .bind(new_name)
            .bind(new_icon)
            .bind(new_color)
            .bind(now)
            .bind(id)
            .execute(&mut *tx)
            .await?;

        let updated = Collection {
            name: new_name.to_string(),
            icon: new_icon.map(str::to_string),
            color: new_color.map(str::to_string),
            updated_at: now,
            ..existing
        };
        let item_payload = payload::collection_payload(&updated)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Collection,
            id,
            SyncOperation::Update,
            Some(timestamp_revision(existing.updated_at)),
            item_payload,
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();

        self.get_collection(id)
            .await?
            .ok_or_else(|| PlethoraError::NotFound("Collection disappeared".into()))
    }

    pub async fn delete_collection(&self, id: &str) -> Result<()> {
        let collection = self
            .get_collection(id)
            .await?
            .ok_or_else(|| PlethoraError::NotFound(format!("Collection {} not found", id)))?;

        if collection.id == DEFAULT_COLLECTION_ID {
            return Err(PlethoraError::Validation(
                "Cannot delete the default collection".into(),
            ));
        }

        let mut tx = self.pool.begin().await?;
        // Collection deletion has deterministic cascading semantics: children
        // remain in the library and move to Personal on every device.
        for table in [
            "documents",
            "extracts",
            "learning_items",
            "review_sessions",
            "review_results",
            "annotations",
            "categories",
        ] {
            sqlx::query(&format!(
                "UPDATE {} SET collection_id = ?1 WHERE collection_id = ?2",
                table
            ))
            .bind(DEFAULT_COLLECTION_ID)
            .bind(id)
            .execute(&mut *tx)
            .await?;
        }

        let delete_payload = delete_payload("collection", id)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Collection,
            id,
            SyncOperation::Delete,
            Some(timestamp_revision(collection.updated_at)),
            delete_payload,
        )
        .await?;

        sqlx::query("DELETE FROM collections WHERE id = ?1")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn get_collection_due_count(&self, collection_id: &str) -> Result<i64> {
        let now = Utc::now();
        let row = sqlx::query("SELECT COUNT(*) as count FROM learning_items WHERE collection_id = ? AND due_date <= ? AND is_suspended = false")
            .bind(collection_id)
            .bind(now)
            .fetch_one(&self.pool)
            .await?;
        Ok(row.get("count"))
    }

    pub async fn get_default_collection_id(&self) -> Result<String> {
        let row = sqlx::query("SELECT id FROM collections WHERE id = ? LIMIT 1")
            .bind(DEFAULT_COLLECTION_ID)
            .fetch_optional(&self.pool)
            .await?;
        Ok(row
            .map(|r| r.get::<String, _>("id"))
            .unwrap_or_else(|| DEFAULT_COLLECTION_ID.to_string()))
    }

    // Document operations
    pub async fn create_document(&self, document: &Document) -> Result<Document> {
        // Wrap the document INSERT and the element_tree root registration in a
        // single transaction: every document
        // auto-registers as a root Topic node so the tree has a root to build
        // under as the user reads and extracts.
        let mut tx = self.pool.begin().await?;
        Self::create_document_tx(&mut tx, document).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(document.clone())
    }

    /// Transaction-scoped document creation: INSERT + element-tree root
    /// registration + sync journaling, without committing. Lets callers group
    /// additional writes (e.g. a multi-file audiobook's audio edition and
    /// sections) into the same atomic transaction as the document row.
    pub async fn create_document_tx(
        tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
        document: &Document,
    ) -> Result<()> {
        let file_type_str = format!("{:?}", document.file_type).to_lowercase();
        let tags_json = serde_json::to_string(&document.tags)?;
        let metadata_json = document
            .metadata
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;

        sqlx::query(
            r#"
            INSERT INTO documents (
                id, collection_id, title, file_path, file_type, content, content_hash,
                total_pages, current_page, current_scroll_percent, current_cfi, current_view_state, category, tags,
                date_added, date_modified, content_updated_at, date_last_reviewed,
                extract_count, learning_item_count, priority_rating, priority_slider, priority_score,
                is_archived, is_favorite, is_dismissed, metadata, cover_image_url, cover_image_source, is_local_only, is_ai_excluded, privacy_version, next_reading_date
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32, ?33)
            "#,
        )
        .bind(&document.id)
        .bind(&document.collection_id)
        .bind(&document.title)
        .bind(&document.file_path)
        .bind(file_type_str)
        .bind(&document.content)
        .bind(&document.content_hash)
        .bind(document.total_pages)
        .bind(document.current_page)
        .bind(document.current_scroll_percent)
        .bind(&document.current_cfi)
        .bind(&document.current_view_state)
        .bind(&document.category)
        .bind(tags_json)
        .bind(document.date_added)
        .bind(document.date_modified)
        .bind(document.content_updated_at.unwrap_or(document.date_added))
        .bind(document.date_last_reviewed)
        .bind(document.extract_count)
        .bind(document.learning_item_count)
        .bind(document.priority_rating)
        .bind(document.priority_slider)
        .bind(document.priority_score)
        .bind(document.is_archived)
        .bind(document.is_favorite)
        .bind(document.is_dismissed)
        .bind(metadata_json)
        .bind(&document.cover_image_url)
        .bind(&document.cover_image_source)
        .bind(document.effective_local_only())
        .bind(document.effective_ai_excluded())
        .bind(document.privacy_version)
        .bind(document.next_reading_date)
        .execute(&mut **tx)
        .await?;

        let created_at = document.date_added.to_rfc3339();
        register_node_in_tx(
            tx,
            ElementKind::Document,
            &document.id,
            ELEMENT_TYPE_TOPIC,
            None,
            &created_at,
        )
        .await?;

        let item_payload = payload::document_payload(document)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            tx,
            EntityType::Document,
            &document.id,
            SyncOperation::Create,
            Some(0),
            item_payload,
        )
        .await?;

        Ok(())
    }

    pub async fn get_document(&self, id: &str) -> Result<Option<Document>> {
        let row = sqlx::query("SELECT * FROM documents WHERE id = ?")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;
        row.as_ref().map(Self::row_to_document).transpose()
    }

    pub async fn get_document_titles(&self, ids: &[String]) -> Result<HashMap<String, String>> {
        if ids.is_empty() {
            return Ok(HashMap::new());
        }
        let placeholders: Vec<String> = ids
            .iter()
            .enumerate()
            .map(|(i, _)| format!("?{}", i + 1))
            .collect();
        let sql = format!(
            "SELECT id, title FROM documents WHERE id IN ({})",
            placeholders.join(", ")
        );
        let mut query = sqlx::query_as::<_, (String, String)>(&sql);
        for id in ids {
            query = query.bind(id);
        }
        let rows = query.fetch_all(&self.pool).await?;
        Ok(rows.into_iter().collect())
    }

    pub async fn get_document_queue_info(
        &self,
        ids: &[String],
    ) -> Result<HashMap<String, DocumentQueueInfo>> {
        if ids.is_empty() {
            return Ok(HashMap::new());
        }
        let placeholders: Vec<String> = ids
            .iter()
            .enumerate()
            .map(|(i, _)| format!("?{}", i + 1))
            .collect();
        let sql = format!(
            "SELECT id, title, is_archived, is_dismissed FROM documents WHERE id IN ({})",
            placeholders.join(", ")
        );
        let mut query = sqlx::query(&sql);
        for id in ids {
            query = query.bind(id);
        }
        let rows = query.fetch_all(&self.pool).await?;
        let mut result = HashMap::new();
        for row in rows {
            use sqlx::Row;
            let id: String = row.get("id");
            let title: String = row.get("title");
            let is_archived: bool = row.try_get("is_archived").unwrap_or(false);
            let is_dismissed: bool = row.try_get("is_dismissed").unwrap_or(false);
            result.insert(
                id,
                DocumentQueueInfo {
                    title,
                    is_archived,
                    is_dismissed,
                },
            );
        }
        Ok(result)
    }

    /// Return true when a document is registered with exactly this `file_path`.
    /// Used by the media server to authorize streaming files that were
    /// imported in place (outside the app-managed directories).
    pub async fn document_exists_with_file_path(&self, file_path: &str) -> Result<bool> {
        let row: Option<(String,)> =
            sqlx::query_as("SELECT id FROM documents WHERE file_path = ? LIMIT 1")
                .bind(file_path)
                .fetch_optional(&self.pool)
                .await?;
        Ok(row.is_some())
    }

    pub async fn find_document_by_url(&self, url: &str) -> Result<Option<Document>> {
        let row = sqlx::query("SELECT * FROM documents WHERE file_path = ? LIMIT 1")
            .bind(url)
            .fetch_optional(&self.pool)
            .await?;

        match row {
            Some(row) => {
                let file_type: String = row.get("file_type");
                let tags_json: String = row.get("tags");
                let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

                let metadata_json: Option<String> = row.try_get("metadata")?;
                let metadata: Option<crate::models::DocumentMetadata> =
                    metadata_json.and_then(|json| serde_json::from_str(&json).ok());

                Ok(Some(Document {
                    id: row.get("id"),
                    collection_id: row
                        .try_get("collection_id")
                        .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                    title: row.get("title"),
                    file_path: row.get("file_path"),
                    file_type: Self::parse_file_type(&file_type),
                    content: Self::decode_optional_text(&row, "content"),
                    content_hash: row.get("content_hash"),
                    total_pages: row.get("total_pages"),
                    current_page: row.get("current_page"),
                    current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                    current_cfi: row.try_get("current_cfi").ok(),
                    current_view_state: row.try_get("current_view_state").ok(),
                    position_json: row.try_get("position_json").ok(),
                    progress_percent: row.try_get("progress_percent").ok(),
                    category: row.get("category"),
                    tags,
                    date_added: row.get("date_added"),
                    date_modified: row.get("date_modified"),
                    content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                    date_last_reviewed: row.get("date_last_reviewed"),
                    extract_count: row.get("extract_count"),
                    learning_item_count: row.get("learning_item_count"),
                    priority_rating: row.get("priority_rating"),
                    priority_slider: row.get("priority_slider"),
                    priority_score: row.get("priority_score"),
                    priority_explicitly_set: row
                        .try_get::<Option<i64>, _>("priority_explicitly_set")
                        .ok()
                        .flatten()
                        .map(|v| v != 0)
                        .unwrap_or(false),
                    is_archived: row.get("is_archived"),
                    is_favorite: row.get("is_favorite"),
                    is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
                    is_local_only: row.try_get("is_local_only")?,
                    is_ai_excluded: row.try_get("is_ai_excluded")?,
                    privacy_version: row.try_get("privacy_version")?,
                    metadata,
                    cover_image_url: row.try_get("cover_image_url").ok(),
                    cover_image_source: row.try_get("cover_image_source").ok(),
                    // Scheduling fields - use try_get for compatibility with existing databases
                    next_reading_date: row.try_get("next_reading_date").ok(),
                    reading_count: row.try_get("reading_count").unwrap_or(0),
                    stability: row.try_get("stability").ok(),
                    difficulty: row.try_get("difficulty").ok(),
                    reps: row.try_get("reps").ok(),
                    total_time_spent: row.try_get("total_time_spent").ok(),
                    consecutive_count: row.try_get("consecutive_count").ok(),
                    interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                    first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
                }))
            }
            None => Ok(None),
        }
    }

    pub async fn list_documents(&self) -> Result<Vec<Document>> {
        let rows = sqlx::query("SELECT * FROM documents ORDER BY date_added DESC")
            .fetch_all(&self.pool)
            .await?;

        let mut docs = Vec::new();
        for row in rows {
            let file_type: String = row.get("file_type");
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let metadata_json: Option<String> = row.try_get("metadata")?;
            let metadata: Option<crate::models::DocumentMetadata> =
                metadata_json.and_then(|json| serde_json::from_str(&json).ok());

            docs.push(Document {
                id: row.get("id"),
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                title: row.get("title"),
                file_path: row.get("file_path"),
                file_type: Self::parse_file_type(&file_type),
                content: Self::decode_optional_text(&row, "content"),
                content_hash: row.get("content_hash"),
                total_pages: row.get("total_pages"),
                current_page: row.get("current_page"),
                current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                current_cfi: row.try_get("current_cfi").ok(),
                current_view_state: row.try_get("current_view_state").ok(),
                position_json: row.try_get("position_json").ok(),
                progress_percent: row.try_get("progress_percent").ok(),
                category: row.get("category"),
                tags,
                date_added: row.get("date_added"),
                date_modified: row.get("date_modified"),
                content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                date_last_reviewed: row.get("date_last_reviewed"),
                extract_count: row.get("extract_count"),
                learning_item_count: row.get("learning_item_count"),
                priority_rating: row.get("priority_rating"),
                priority_slider: row.get("priority_slider"),
                priority_score: row.get("priority_score"),
                priority_explicitly_set: row
                    .try_get::<Option<i64>, _>("priority_explicitly_set")
                    .ok()
                    .flatten()
                    .map(|v| v != 0)
                    .unwrap_or(false),
                is_archived: row.get("is_archived"),
                is_favorite: row.get("is_favorite"),
                is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
                is_local_only: row.try_get("is_local_only")?,
                is_ai_excluded: row.try_get("is_ai_excluded")?,
                privacy_version: row.try_get("privacy_version")?,
                metadata,
                cover_image_url: row.try_get("cover_image_url").ok(),
                cover_image_source: row.try_get("cover_image_source").ok(),
                // Scheduling fields - use try_get for compatibility with existing databases
                next_reading_date: row.try_get("next_reading_date").ok(),
                reading_count: row.try_get("reading_count").unwrap_or(0),
                stability: row.try_get("stability").ok(),
                difficulty: row.try_get("difficulty").ok(),
                reps: row.try_get("reps").ok(),
                total_time_spent: row.try_get("total_time_spent").ok(),
                consecutive_count: row.try_get("consecutive_count").ok(),
                interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
            });
        }

        Ok(docs)
    }

    pub async fn list_documents_by_collection(&self, collection_id: &str) -> Result<Vec<Document>> {
        let rows =
            sqlx::query("SELECT * FROM documents WHERE collection_id = ? ORDER BY date_added DESC")
                .bind(collection_id)
                .fetch_all(&self.pool)
                .await?;

        let mut docs = Vec::new();
        for row in rows {
            let file_type: String = row.get("file_type");
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let metadata_json: Option<String> = row.try_get("metadata")?;
            let metadata: Option<crate::models::DocumentMetadata> =
                metadata_json.and_then(|json| serde_json::from_str(&json).ok());

            docs.push(Document {
                id: row.get("id"),
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                title: row.get("title"),
                file_path: row.get("file_path"),
                file_type: Self::parse_file_type(&file_type),
                content: Self::decode_optional_text(&row, "content"),
                content_hash: row.get("content_hash"),
                total_pages: row.get("total_pages"),
                current_page: row.get("current_page"),
                current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                current_cfi: row.try_get("current_cfi").ok(),
                current_view_state: row.try_get("current_view_state").ok(),
                position_json: row.try_get("position_json").ok(),
                progress_percent: row.try_get("progress_percent").ok(),
                category: row.get("category"),
                tags,
                date_added: row.get("date_added"),
                date_modified: row.get("date_modified"),
                content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                date_last_reviewed: row.get("date_last_reviewed"),
                extract_count: row.get("extract_count"),
                learning_item_count: row.get("learning_item_count"),
                priority_rating: row.get("priority_rating"),
                priority_slider: row.get("priority_slider"),
                priority_score: row.get("priority_score"),
                priority_explicitly_set: row
                    .try_get::<Option<i64>, _>("priority_explicitly_set")
                    .ok()
                    .flatten()
                    .map(|v| v != 0)
                    .unwrap_or(false),
                is_archived: row.get("is_archived"),
                is_favorite: row.get("is_favorite"),
                is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
                is_local_only: row.try_get("is_local_only")?,
                is_ai_excluded: row.try_get("is_ai_excluded")?,
                privacy_version: row.try_get("privacy_version")?,
                metadata,
                cover_image_url: row.try_get("cover_image_url").ok(),
                cover_image_source: row.try_get("cover_image_source").ok(),
                next_reading_date: row.try_get("next_reading_date").ok(),
                reading_count: row.try_get("reading_count").unwrap_or(0),
                stability: row.try_get("stability").ok(),
                difficulty: row.try_get("difficulty").ok(),
                reps: row.try_get("reps").ok(),
                total_time_spent: row.try_get("total_time_spent").ok(),
                consecutive_count: row.try_get("consecutive_count").ok(),
                interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
            });
        }

        Ok(docs)
    }

    /// Lightweight variant of [`list_documents`](Self::list_documents) for the
    /// library/list UI. The library list only needs metadata (title, progress,
    /// scheduling fields, cover image, etc.) and never renders the document's
    /// full text, so we avoid shipping the large `content`/`content_hash`/
    /// `metadata` columns across IPC by selecting them as NULL. The row-mapping
    /// code is identical to `list_documents` (it already treats these columns
    /// as optional), so callers simply see `content: None`, etc.
    pub async fn list_documents_summary(&self) -> Result<Vec<Document>> {
        // NOTE: content / content_hash are intentionally NULLed out here to keep
        // the IPC payload small; the library list never needs them. metadata IS
        // included (it is small JSON) because the auto-download reconciler
        // matches documents to manifest entries via metadata.fileId — nulling it
        // here made every freshly-synced document invisible to file download.
        let rows = sqlx::query(
            "SELECT id, collection_id, title, file_path, file_type, \
             NULL AS content, NULL AS content_hash, \
             total_pages, current_page, current_scroll_percent, current_cfi, current_view_state, \
             position_json, progress_percent, category, tags, date_added, date_modified, content_updated_at, \
             date_last_reviewed, extract_count, learning_item_count, priority_rating, \
             priority_slider, priority_score, priority_explicitly_set, is_archived, is_favorite, is_dismissed, is_local_only, is_ai_excluded, privacy_version, \
             metadata, cover_image_url, cover_image_source, \
             next_reading_date, reading_count, stability, difficulty, reps, total_time_spent, \
             consecutive_count \
             FROM documents ORDER BY date_added DESC",
        )
        .fetch_all(&self.pool)
        .await?;

        let mut docs = Vec::new();
        for row in rows {
            let file_type: String = row.get("file_type");
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
            let metadata_json: Option<String> = row.try_get("metadata").ok();
            let metadata: Option<crate::models::DocumentMetadata> =
                metadata_json.and_then(|json| serde_json::from_str(&json).ok());

            docs.push(Document {
                id: row.get("id"),
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                title: row.get("title"),
                file_path: row.get("file_path"),
                file_type: Self::parse_file_type(&file_type),
                content: None,
                content_hash: None,
                total_pages: row.get("total_pages"),
                current_page: row.get("current_page"),
                current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                current_cfi: row.try_get("current_cfi").ok(),
                current_view_state: row.try_get("current_view_state").ok(),
                position_json: row.try_get("position_json").ok(),
                progress_percent: row.try_get("progress_percent").ok(),
                category: row.get("category"),
                tags,
                date_added: row.get("date_added"),
                date_modified: row.get("date_modified"),
                content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                date_last_reviewed: row.get("date_last_reviewed"),
                extract_count: row.get("extract_count"),
                learning_item_count: row.get("learning_item_count"),
                priority_rating: row.get("priority_rating"),
                priority_slider: row.get("priority_slider"),
                priority_score: row.get("priority_score"),
                priority_explicitly_set: row
                    .try_get::<Option<i64>, _>("priority_explicitly_set")
                    .ok()
                    .flatten()
                    .map(|v| v != 0)
                    .unwrap_or(false),
                is_archived: row.get("is_archived"),
                is_favorite: row.get("is_favorite"),
                is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
                is_local_only: row.try_get("is_local_only")?,
                is_ai_excluded: row.try_get("is_ai_excluded")?,
                privacy_version: row.try_get("privacy_version")?,
                metadata,
                cover_image_url: row.try_get("cover_image_url").ok(),
                cover_image_source: row.try_get("cover_image_source").ok(),
                // Scheduling fields - use try_get for compatibility with existing databases
                next_reading_date: row.try_get("next_reading_date").ok(),
                reading_count: row.try_get("reading_count").unwrap_or(0),
                stability: row.try_get("stability").ok(),
                difficulty: row.try_get("difficulty").ok(),
                reps: row.try_get("reps").ok(),
                total_time_spent: row.try_get("total_time_spent").ok(),
                consecutive_count: row.try_get("consecutive_count").ok(),
                interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
            });
        }

        Ok(docs)
    }

    /// Collection-scoped variant of [`list_documents_summary`](Self::list_documents_summary).
    /// See that method for why `content`/`content_hash` are NULLed (metadata is included
    /// so the auto-download reconciler can resolve fileId).
    pub async fn list_documents_summary_by_collection(
        &self,
        collection_id: &str,
    ) -> Result<Vec<Document>> {
        // NOTE: content / content_hash are intentionally NULLed out here to keep
        // the IPC payload small. metadata IS included (small JSON) for fileId.
        let rows = sqlx::query(
            "SELECT id, collection_id, title, file_path, file_type, \
             NULL AS content, NULL AS content_hash, \
             total_pages, current_page, current_scroll_percent, current_cfi, current_view_state, \
             position_json, progress_percent, category, tags, date_added, date_modified, content_updated_at, \
             date_last_reviewed, extract_count, learning_item_count, priority_rating, \
             priority_slider, priority_score, priority_explicitly_set, is_archived, is_favorite, is_dismissed, is_local_only, is_ai_excluded, privacy_version, \
             metadata, cover_image_url, cover_image_source, \
             next_reading_date, reading_count, stability, difficulty, reps, total_time_spent, \
             consecutive_count \
             FROM documents WHERE collection_id = ? ORDER BY date_added DESC",
        )
        .bind(collection_id)
        .fetch_all(&self.pool)
        .await?;

        let mut docs = Vec::new();
        for row in rows {
            let file_type: String = row.get("file_type");
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
            let metadata_json: Option<String> = row.try_get("metadata").ok();
            let metadata: Option<crate::models::DocumentMetadata> =
                metadata_json.and_then(|json| serde_json::from_str(&json).ok());

            docs.push(Document {
                id: row.get("id"),
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                title: row.get("title"),
                file_path: row.get("file_path"),
                file_type: Self::parse_file_type(&file_type),
                content: None,
                content_hash: None,
                total_pages: row.get("total_pages"),
                current_page: row.get("current_page"),
                current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                current_cfi: row.try_get("current_cfi").ok(),
                current_view_state: row.try_get("current_view_state").ok(),
                position_json: row.try_get("position_json").ok(),
                progress_percent: row.try_get("progress_percent").ok(),
                category: row.get("category"),
                tags,
                date_added: row.get("date_added"),
                date_modified: row.get("date_modified"),
                content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                date_last_reviewed: row.get("date_last_reviewed"),
                extract_count: row.get("extract_count"),
                learning_item_count: row.get("learning_item_count"),
                priority_rating: row.get("priority_rating"),
                priority_slider: row.get("priority_slider"),
                priority_score: row.get("priority_score"),
                priority_explicitly_set: row
                    .try_get::<Option<i64>, _>("priority_explicitly_set")
                    .ok()
                    .flatten()
                    .map(|v| v != 0)
                    .unwrap_or(false),
                is_archived: row.get("is_archived"),
                is_favorite: row.get("is_favorite"),
                is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
                is_local_only: row.try_get("is_local_only")?,
                is_ai_excluded: row.try_get("is_ai_excluded")?,
                privacy_version: row.try_get("privacy_version")?,
                metadata,
                cover_image_url: row.try_get("cover_image_url").ok(),
                cover_image_source: row.try_get("cover_image_source").ok(),
                // Scheduling fields - use try_get for compatibility with existing databases
                next_reading_date: row.try_get("next_reading_date").ok(),
                reading_count: row.try_get("reading_count").unwrap_or(0),
                stability: row.try_get("stability").ok(),
                difficulty: row.try_get("difficulty").ok(),
                reps: row.try_get("reps").ok(),
                total_time_spent: row.try_get("total_time_spent").ok(),
                consecutive_count: row.try_get("consecutive_count").ok(),
                interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
            });
        }

        Ok(docs)
    }

    /// Return a bounded, content-free document page for the startup snapshot.
    pub async fn list_startup_document_summaries(
        &self,
        collection_id: &str,
        limit: u32,
        offset: u32,
    ) -> Result<(Vec<StartupDocumentSummary>, i64)> {
        let limit = i64::from(limit);
        let offset = i64::from(offset);
        let total: (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM documents WHERE collection_id = ?1")
                .bind(collection_id)
                .fetch_one(&self.pool)
                .await?;

        let rows = sqlx::query(
            "SELECT id, collection_id, title, file_path, file_type, total_pages,
                    current_page, current_scroll_percent, current_cfi, current_view_state,
                    position_json, progress_percent, category, tags, date_added, date_modified,
                    content_updated_at, date_last_reviewed, extract_count, learning_item_count, priority_rating,
                    priority_slider, priority_score, priority_explicitly_set, is_archived, is_favorite, is_dismissed, is_local_only, is_ai_excluded, privacy_version,
                    next_reading_date, reading_count, stability, difficulty, reps,
                    total_time_spent, consecutive_count
             FROM documents
             WHERE collection_id = ?1
             ORDER BY date_added DESC
             LIMIT ?2 OFFSET ?3",
        )
        .bind(collection_id)
        .bind(limit)
        .bind(offset)
        .fetch_all(&self.pool)
        .await?;

        let summaries = rows
            .into_iter()
            .map(|row| {
                let file_type: String = row.get("file_type");
                let tags_json: String = row.get("tags");
                StartupDocumentSummary {
                    id: row.get("id"),
                    collection_id: row
                        .try_get("collection_id")
                        .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                    title: row.get("title"),
                    file_path: row.get("file_path"),
                    file_type: Self::parse_file_type(&file_type),
                    total_pages: row.try_get("total_pages").ok(),
                    current_page: row.try_get("current_page").ok(),
                    current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                    current_cfi: row.try_get("current_cfi").ok(),
                    current_view_state: row.try_get("current_view_state").ok(),
                    position_json: row.try_get("position_json").ok(),
                    progress_percent: row.try_get("progress_percent").ok(),
                    category: row.try_get("category").ok(),
                    tags: serde_json::from_str(&tags_json).unwrap_or_default(),
                    date_added: row.get("date_added"),
                    date_modified: row.get("date_modified"),
                    content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                    date_last_reviewed: row.try_get("date_last_reviewed").ok(),
                    extract_count: row.try_get("extract_count").unwrap_or(0),
                    learning_item_count: row.try_get("learning_item_count").unwrap_or(0),
                    priority_rating: row.try_get("priority_rating").unwrap_or(0),
                    priority_slider: row.try_get("priority_slider").unwrap_or(0),
                    priority_score: row.try_get("priority_score").unwrap_or(0.0),
                    priority_explicitly_set: row
                        .try_get::<Option<i64>, _>("priority_explicitly_set")
                        .ok()
                        .flatten()
                        .map(|v| v != 0)
                        .unwrap_or(false),
                    is_archived: row.try_get("is_archived").unwrap_or(false),
                    is_favorite: row.try_get("is_favorite").unwrap_or(false),
                    is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
                    is_local_only: row.get("is_local_only"),
                    is_ai_excluded: row.get("is_ai_excluded"),
                    privacy_version: row.get("privacy_version"),
                    next_reading_date: row.try_get("next_reading_date").ok(),
                    reading_count: row.try_get("reading_count").unwrap_or(0),
                    stability: row.try_get("stability").ok(),
                    difficulty: row.try_get("difficulty").ok(),
                    reps: row.try_get("reps").ok(),
                    total_time_spent: row.try_get("total_time_spent").ok(),
                    consecutive_count: row.try_get("consecutive_count").ok(),
                    interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                    first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
                }
            })
            .collect();

        Ok((summaries, total.0))
    }

    pub async fn list_documents_for_queue(&self) -> Result<Vec<Document>> {
        let rows = sqlx::query(
            "SELECT id, title, file_path, file_type, content_hash, total_pages, current_page, \
             current_scroll_percent, current_cfi, current_view_state, position_json, \
             progress_percent, category, tags, date_added, date_modified, content_updated_at, date_last_reviewed, \
             extract_count, learning_item_count, priority_rating, priority_slider, priority_score, priority_explicitly_set, \
             is_archived, is_favorite, is_dismissed, is_local_only, is_ai_excluded, privacy_version, metadata, cover_image_url, cover_image_source, \
             next_reading_date, reading_count, stability, difficulty, reps, total_time_spent, consecutive_count, \
             collection_id \
             FROM documents ORDER BY date_added DESC"
        )
        .fetch_all(&self.pool)
        .await?;

        let mut docs = Vec::new();
        for row in rows {
            let file_type: String = row.get("file_type");
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let metadata_json: Option<String> = row.try_get("metadata")?;
            let metadata: Option<DocumentMetadata> =
                metadata_json.and_then(|json| serde_json::from_str(&json).ok());

            docs.push(Document {
                id: row.get("id"),
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                title: row.get("title"),
                file_path: row.get("file_path"),
                file_type: Self::parse_file_type(&file_type),
                content: None,
                content_hash: row.get("content_hash"),
                total_pages: row.get("total_pages"),
                current_page: row.get("current_page"),
                current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                current_cfi: row.try_get("current_cfi").ok(),
                current_view_state: row.try_get("current_view_state").ok(),
                position_json: row.try_get("position_json").ok(),
                progress_percent: row.try_get("progress_percent").ok(),
                category: row.get("category"),
                tags,
                date_added: row.get("date_added"),
                date_modified: row.get("date_modified"),
                content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                date_last_reviewed: row.get("date_last_reviewed"),
                extract_count: row.get("extract_count"),
                learning_item_count: row.get("learning_item_count"),
                priority_rating: row.get("priority_rating"),
                priority_slider: row.get("priority_slider"),
                priority_score: row.get("priority_score"),
                priority_explicitly_set: row
                    .try_get::<Option<i64>, _>("priority_explicitly_set")
                    .ok()
                    .flatten()
                    .map(|v| v != 0)
                    .unwrap_or(false),
                is_archived: row.get("is_archived"),
                is_favorite: row.get("is_favorite"),
                is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
                is_local_only: row.try_get("is_local_only")?,
                is_ai_excluded: row.try_get("is_ai_excluded")?,
                privacy_version: row.try_get("privacy_version")?,
                metadata,
                cover_image_url: row.try_get("cover_image_url").ok(),
                cover_image_source: row.try_get("cover_image_source").ok(),
                next_reading_date: row.try_get("next_reading_date").ok(),
                reading_count: row.try_get("reading_count").unwrap_or(0),
                stability: row.try_get("stability").ok(),
                difficulty: row.try_get("difficulty").ok(),
                reps: row.try_get("reps").ok(),
                total_time_spent: row.try_get("total_time_spent").ok(),
                consecutive_count: row.try_get("consecutive_count").ok(),
                interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
            });
        }

        Ok(docs)
    }

    pub async fn list_due_documents_for_queue(
        &self,
        before: &chrono::DateTime<chrono::Utc>,
        collection_id: Option<&str>,
    ) -> Result<Vec<Document>> {
        self.list_due_documents_for_queue_at(before, before, collection_id).await
    }

    /// Legacy callers may include all of Today; migrated documents use an
    /// exact eligibility instant even when the legacy preview rounds its day.
    pub async fn list_due_documents_for_queue_at(
        &self,
        before: &chrono::DateTime<chrono::Utc>,
        now: &chrono::DateTime<chrono::Utc>,
        collection_id: Option<&str>,
    ) -> Result<Vec<Document>> {
        let columns = "id, title, file_path, file_type, total_pages, current_page, \
             current_scroll_percent, current_cfi, current_view_state, position_json, \
             progress_percent, category, tags, date_added, date_modified, content_updated_at, date_last_reviewed, \
             extract_count, learning_item_count, priority_rating, priority_slider, priority_score, \
             is_archived, is_favorite, is_dismissed, is_local_only, is_ai_excluded, privacy_version, \
             next_reading_date, reading_count, stability, difficulty, reps, total_time_spent, consecutive_count, \
             collection_id";

        let default_scope = collection_id.is_some_and(|cid| {
            cid.is_empty() || cid == "default" || cid == DEFAULT_COLLECTION_ID
        });
        // One SQLite snapshot supplies both legacy and migrated eligibility.
        // Only metadata joins the projection; a paused/conflicting owner must
        // not fall through to the stale legacy date.
        let query = format!(
            r#"WITH projected AS (
               SELECT p.document, COUNT(*) AS copies, MAX(o.writable) AS writable,
                      MAX(p.state) AS state, MAX(p.release_ms) AS release
               FROM reading_projection p JOIN reading_owners o ON o.owner = p.owner
               WHERE o.epoch = 2 AND p.deleted = 0 GROUP BY p.document
            )
            SELECT {columns}, projected.copies AS continuation_copies,
                   projected.release AS continuation_release
            FROM documents d LEFT JOIN projected ON projected.document = d.id
            WHERE (?1 IS NULL OR collection_id = ?1 OR
                   (?2 AND (collection_id IS NULL OR collection_id IN ('', 'default', ?3))))
              AND CASE WHEN projected.copies IS NULL THEN
                    is_archived = 0 AND COALESCE(is_dismissed, 0) = 0
                    AND (next_reading_date IS NULL OR next_reading_date <= ?4)
                  WHEN projected.copies = 1 AND projected.writable = 1 AND json_valid(projected.state) THEN
                    json_extract(projected.state, '$.version') = 2
                    AND json_extract(projected.state, '$.done') = 0
                    AND json_extract(projected.state, '$.archived') = 0
                    AND json_extract(projected.state, '$.dismissed') = 0
                    AND json_extract(projected.state, '$.suspended') = 0
                    AND json_extract(projected.state, '$.removed') = 0
                    AND (projected.release IS NULL OR projected.release <= ?5)
                    AND (json_extract(projected.state, '$.intent.gate.at') IS NULL
                         OR json_extract(projected.state, '$.intent.gate.at') <= ?5)
                    AND (json_extract(projected.state, '$.intent.skip') IS NULL
                         OR json_extract(projected.state, '$.intent.skip') <= ?5)
                  ELSE 0 END
            ORDER BY next_reading_date IS NULL, next_reading_date, date_added DESC"#
        );
        let rows = sqlx::query(&query)
            .bind(collection_id)
            .bind(default_scope)
            .bind(DEFAULT_COLLECTION_ID)
            .bind(before)
            .bind(now.timestamp_millis())
            .fetch_all(&self.pool)
            .await?;

        let mut docs = Vec::new();
        for row in rows {
            let migrated = row.try_get::<Option<i64>, _>("continuation_copies")?.is_some();
            let continuation_release = row.try_get::<Option<i64>, _>("continuation_release")?;
            let file_type: String = row.get("file_type");
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            docs.push(Document {
                id: row.get("id"),
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                title: row.get("title"),
                file_path: row.get("file_path"),
                file_type: Self::parse_file_type(&file_type),
                content: None,
                content_hash: None,
                total_pages: row.get("total_pages"),
                current_page: row.get("current_page"),
                current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                current_cfi: row.try_get("current_cfi").ok(),
                current_view_state: row.try_get("current_view_state").ok(),
                position_json: row.try_get("position_json").ok(),
                progress_percent: row.try_get("progress_percent").ok(),
                category: row.get("category"),
                tags,
                date_added: row.get("date_added"),
                date_modified: row.get("date_modified"),
                content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                date_last_reviewed: row.get("date_last_reviewed"),
                extract_count: row.get("extract_count"),
                learning_item_count: row.get("learning_item_count"),
                priority_rating: row.get("priority_rating"),
                priority_slider: row.get("priority_slider"),
                priority_score: row.get("priority_score"),
                priority_explicitly_set: row
                    .try_get::<Option<i64>, _>("priority_explicitly_set")
                    .ok()
                    .flatten()
                    .map(|v| v != 0)
                    .unwrap_or(false),
                is_archived: !migrated && row.get("is_archived"),
                is_favorite: row.get("is_favorite"),
                is_dismissed: !migrated && row.try_get("is_dismissed").unwrap_or(false),
                is_local_only: row.try_get("is_local_only")?,
                is_ai_excluded: row.try_get("is_ai_excluded")?,
                privacy_version: row.try_get("privacy_version")?,
                metadata: None,
                cover_image_url: None,
                cover_image_source: None,
                next_reading_date: if migrated {
                    continuation_release.and_then(chrono::DateTime::<chrono::Utc>::from_timestamp_millis)
                } else {
                    row.try_get("next_reading_date").ok()
                },
                reading_count: row.try_get("reading_count").unwrap_or(0),
                stability: row.try_get("stability").ok(),
                difficulty: row.try_get("difficulty").ok(),
                reps: row.try_get("reps").ok(),
                total_time_spent: row.try_get("total_time_spent").ok(),
                consecutive_count: row.try_get("consecutive_count").ok(),
                interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
            });
        }

        Ok(docs)
    }

    pub async fn update_document(&self, id: &str, updates: &Document) -> Result<Document> {
        let tags_json = serde_json::to_string(&updates.tags)?;
        let file_path = if updates.file_path.is_empty() {
            None
        } else {
            Some(&updates.file_path)
        };
        let category = updates.category.as_ref().filter(|value| !value.is_empty());

        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                title = ?1,
                file_path = COALESCE(?2, file_path),
                current_page = COALESCE(?3, current_page),
                category = COALESCE(?4, category),
                tags = ?5, date_modified = ?6, priority_rating = ?7,
                priority_slider = ?8, priority_score = ?9,
                is_archived = ?10, is_favorite = ?11,
                total_pages = COALESCE(?12, total_pages),
                is_local_only = MAX(is_local_only, ?14),
                is_ai_excluded = MAX(is_ai_excluded, ?15),
                interval_modifier = ?16
            WHERE id = ?13
            "#,
        )
        .bind(&updates.title)
        .bind(file_path)
        .bind(updates.current_page)
        .bind(category)
        .bind(&tags_json)
        .bind(updates.date_modified)
        .bind(updates.priority_rating)
        .bind(updates.priority_slider)
        .bind(updates.priority_score)
        .bind(updates.is_archived)
        .bind(updates.is_favorite)
        .bind(updates.total_pages)
        .bind(id)
        .bind(updates.effective_local_only())
        .bind(updates.effective_ai_excluded())
        .bind(if updates.interval_modifier.is_finite() && updates.interval_modifier > 0.0 {
            updates.interval_modifier
        } else {
            1.0
        })
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }

        let updated = Self::journal_document_fields(
            &mut tx,
            id,
            &["content", "position", "tags", "priority", "flags", "schedule"],
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    /// Merge a small metadata patch into the latest persisted document state.
    /// This keeps share attribution from replacing imported content or fields
    /// written by another import stage.
    pub async fn merge_document_metadata(
        &self,
        id: &str,
        updates: serde_json::Value,
    ) -> Result<Document> {
        let Some(updates) = updates.as_object() else {
            return Err(PlethoraError::InvalidInput(
                "Document metadata patch must be an object".to_string(),
            ));
        };
        let mut tx = self.pool.begin().await?;
        let row = sqlx::query("SELECT metadata, date_added FROM documents WHERE id = ?1")
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(|| PlethoraError::NotFound(format!("Document {id}")))?;
        let raw: Option<String> = row.try_get("metadata")?;
        let date_added: chrono::DateTime<Utc> = row.try_get("date_added")?;
        let mut metadata = match raw {
            Some(raw) => serde_json::from_str::<serde_json::Value>(&raw).map_err(|e| {
                PlethoraError::InvalidInput(format!(
                    "Cannot merge malformed document metadata: {e}"
                ))
            })?,
            None => serde_json::json!({}),
        };
        let Some(object) = metadata.as_object_mut() else {
            return Err(PlethoraError::InvalidInput(
                "Stored document metadata is not an object".to_string(),
            ));
        };

        if updates.contains_key("shareProvenance") {
            let explicit_source = object
                .get("captureProvenance")
                .and_then(|value| value.get("source"))
                .and_then(serde_json::Value::as_str);
            let has_explicit_capture = object
                .get("captureProvenance")
                .is_some_and(|value| !value.is_null());
            if explicit_source.is_none()
                && !has_explicit_capture
                && object.get("source").and_then(serde_json::Value::as_str)
                    == Some("browser_extension")
            {
                let source_url = [
                    object
                        .get("browserCaptureContext")
                        .and_then(|value| value.get("sourceUrl"))
                        .and_then(serde_json::Value::as_str),
                    object
                        .get("originalUrl")
                        .and_then(serde_json::Value::as_str),
                    object.get("url").and_then(serde_json::Value::as_str),
                ]
                .into_iter()
                .flatten()
                .find(|candidate| {
                    url::Url::parse(candidate.trim()).is_ok_and(|url| {
                        matches!(url.scheme(), "http" | "https") && url.host_str().is_some()
                    })
                });
                let mut browser = serde_json::json!({
                    "source": "browser_extension",
                    "itemType": "page",
                    "capturedAt": object.get("fetchedAt").and_then(serde_json::Value::as_str)
                        .filter(|value| chrono::DateTime::parse_from_rfc3339(value).is_ok())
                        .map(str::to_string)
                        .unwrap_or_else(|| date_added.to_rfc3339()),
                    "schemaVersion": 1,
                });
                if let (Some(source_url), Some(browser)) = (source_url, browser.as_object_mut()) {
                    browser.insert(
                        "sourceUrl".into(),
                        serde_json::Value::String(source_url.to_string()),
                    );
                }
                object.insert("captureProvenance".into(), browser);
            }
        }

        for (key, value) in updates {
            if key == "shareProvenance" {
                if let (Some(existing), Some(incoming)) = (object.get_mut(key), value.as_object()) {
                    if let Some(existing) = existing.as_object_mut() {
                        for (field, value) in incoming {
                            existing.insert(field.clone(), value.clone());
                        }
                        continue;
                    }
                }
            }
            object.insert(key.clone(), value.clone());
        }
        let metadata_json = serde_json::to_string(&metadata)?;
        sqlx::query("UPDATE documents SET metadata = ?1 WHERE id = ?2")
            .bind(metadata_json)
            .bind(id)
            .execute(&mut *tx)
            .await?;
        let updated = Self::journal_document_fields(&mut tx, id, &["metadata"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    pub async fn clear_document_category(&self, id: &str) -> Result<Document> {
        let mut tx = self.pool.begin().await?;
        let rows =
            sqlx::query("UPDATE documents SET category = NULL, date_modified = ?1 WHERE id = ?2")
                .bind(chrono::Utc::now())
                .bind(id)
                .execute(&mut *tx)
                .await?
                .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        let updated = Self::journal_document_fields(&mut tx, id, &["tags"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    /// Reassign a document to a collection.
    ///
    /// Deliberately separate from `update_document`, whose UPDATE omits
    /// `collection_id` so that a partial update spreading a stale document
    /// cannot move it by accident. Returns whether a row was actually matched,
    /// so callers can distinguish "moved" from "no such document".

    pub async fn set_document_collection(&self, id: &str, collection_id: &str) -> Result<bool> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            r#"
            UPDATE documents SET
                collection_id = ?1,
                date_modified = ?2
            WHERE id = ?3
            "#,
        )
        .bind(collection_id)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?;

        if result.rows_affected() == 0 {
            tx.rollback().await?;
            return Ok(false);
        }
        Self::journal_document_fields(&mut tx, id, &["collection"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(true)
    }

    pub async fn update_document_cover(
        &self,
        id: &str,
        cover_image_url: Option<String>,
        cover_image_source: Option<String>,
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                cover_image_url = ?1,
                cover_image_source = ?2,
                date_modified = ?3
            WHERE id = ?4
            "#,
        )
        .bind(cover_image_url)
        .bind(cover_image_source)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        Self::journal_document_fields(&mut tx, id, &["content"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn update_document_content(
        &self,
        id: &str,
        content: &str,
        content_hash: Option<String>,
        total_pages: Option<i32>,
        metadata: Option<DocumentMetadata>,
    ) -> Result<()> {
        let computed_hash = content_hash
            .filter(|h| !h.trim().is_empty())
            .unwrap_or_else(|| crate::processor::generate_content_hash(content));
        let now = Utc::now();
        let metadata_json = metadata.as_ref().map(serde_json::to_string).transpose()?;
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                content = ?1,
                content_updated_at = CASE
                    WHEN COALESCE(content, '') != ?1 THEN ?5
                    ELSE COALESCE(content_updated_at, date_added, ?5)
                END,
                content_hash = ?2,
                total_pages = COALESCE(?3, total_pages),
                metadata = COALESCE(?4, metadata),
                date_modified = ?5
            WHERE id = ?6
            "#,
        )
        .bind(content)
        .bind(computed_hash)
        .bind(total_pages)
        .bind(metadata_json)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        Self::journal_document_fields(&mut tx, id, &["content"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    /// Persist a pipeline-imported web article: sanitized content, metadata
    /// (including the `webArticle` provenance), canonical `source_url`, and
    /// cover image in ONE statement so an import never lands half-written.

    pub async fn update_web_article(
        &self,
        id: &str,
        content: &str,
        metadata: &DocumentMetadata,
        source_url: Option<&str>,
        cover_image_url: Option<&str>,
    ) -> Result<()> {
        let metadata_json = serde_json::to_string(metadata)?;
        let content_hash = crate::processor::generate_content_hash(content);
        let now = Utc::now();
        sqlx::query(
            r#"
            UPDATE documents SET
                content = ?1,
                content_updated_at = CASE
                    WHEN COALESCE(content, '') != ?1 THEN ?6
                    ELSE COALESCE(content_updated_at, date_added, ?6)
                END,
                content_hash = ?5,
                metadata = ?2,
                source_url = COALESCE(?3, source_url),
                cover_image_url = COALESCE(?4, cover_image_url),
                date_modified = ?6
            WHERE id = ?7
            "#,
        )
        .bind(content)
        .bind(metadata_json)
        .bind(source_url)
        .bind(cover_image_url)
        .bind(&content_hash)
        .bind(now)
        .bind(id)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Canonical-URL dedupe lookup for the article import pipeline: the id of
    /// the earliest document whose `source_url` column matches, if any.
    pub async fn find_document_id_by_source_url(&self, source_url: &str) -> Result<Option<String>> {
        let row: Option<(String,)> = sqlx::query_as(
            "SELECT id FROM documents WHERE source_url = ?1 ORDER BY date_added ASC LIMIT 1",
        )
        .bind(source_url)
        .fetch_optional(&self.pool)
        .await?;
        Ok(row.map(|r| r.0))
    }

    /// Apply asynchronous browser-article enrichment only when it is still an
    /// improvement over the exact document version that started the fetch.
    pub async fn guarded_enrich_browser_document(
        &self,
        id: &str,
        expected_date_modified: chrono::DateTime<chrono::Utc>,
        candidate_content: &str,
        metadata: DocumentMetadata,
    ) -> Result<bool> {
        let candidate = candidate_content.trim();
        if candidate.is_empty() {
            return Ok(false);
        }

        let metadata_json = serde_json::to_string(&metadata)?;
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            r#"
            UPDATE documents SET
                content = ?1,
                metadata = ?2,
                date_modified = ?3
            WHERE id = ?4
              AND date_modified = ?5
              AND LENGTH(TRIM(COALESCE(content, ''))) < ?6
            "#,
        )
        .bind(candidate)
        .bind(metadata_json)
        .bind(Utc::now())
        .bind(id)
        .bind(expected_date_modified)
        .bind(candidate.chars().count() as i64)
        .execute(&mut *tx)
        .await?;

        if result.rows_affected() == 0 {
            tx.rollback().await?;
            return Ok(false);
        }
        Self::journal_document_fields(&mut tx, id, &["content"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(true)
    }

    pub async fn update_document_priority(
        &self,
        id: &str,
        priority_rating: i32,
        priority_slider: i32,
        priority_score: f64,
    ) -> Result<Document> {
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                priority_rating = ?1,
                priority_slider = ?2,
                priority_score = ?3,
                priority_explicitly_set = 1,
                date_modified = ?4
            WHERE id = ?5
            "#,
        )
        .bind(priority_rating)
        .bind(priority_slider)
        .bind(priority_score)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        let updated = Self::journal_document_fields(&mut tx, id, &["priority"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    pub async fn update_document_dismiss(&self, id: &str, is_dismissed: bool) -> Result<Document> {
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                is_dismissed = ?1,
                date_modified = ?2
            WHERE id = ?3
            "#,
        )
        .bind(is_dismissed)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        let updated = Self::journal_document_fields(&mut tx, id, &["flags"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    /// Flip a document's archived flag without touching any other column.
    ///
    /// `update_document` deserializes `updates` into a whole `Document`, so a
    /// caller that only wants to archive must round-trip every field — a
    /// partial payload fails to deserialize and a stale full payload silently
    /// clobbers concurrent writes. Same rationale as
    /// `update_document_dismiss` / `update_document_priority`.
    pub async fn update_document_archive(&self, id: &str, is_archived: bool) -> Result<Document> {
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                is_archived = ?1,
                date_modified = ?2
            WHERE id = ?3
            "#,
        )
        .bind(is_archived)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        let updated = Self::journal_document_fields(&mut tx, id, &["flags"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    pub async fn update_document_progress(
        &self,
        id: &str,
        current_page: Option<i32>,
        current_scroll_percent: Option<f64>,
        current_cfi: Option<String>,
        current_view_state: Option<String>,
    ) -> Result<Document> {
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                current_page = COALESCE(?1, current_page),
                current_scroll_percent = COALESCE(?2, current_scroll_percent),
                current_cfi = COALESCE(?3, current_cfi),
                current_view_state = COALESCE(?4, current_view_state),
                date_modified = ?5
            WHERE id = ?6
            "#,
        )
        .bind(current_page)
        .bind(current_scroll_percent)
        .bind(&current_cfi)
        .bind(&current_view_state)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        let updated = Self::journal_document_fields(&mut tx, id, &["position"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    pub async fn update_document_scheduling(
        &self,
        id: &str,
        next_reading_date: Option<chrono::DateTime<Utc>>,
        stability: Option<f64>,
        difficulty: Option<f64>,
        reps: Option<i32>,
        total_time_spent: Option<i32>,
    ) -> Result<()> {
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                next_reading_date = ?1,
                stability = ?2,
                difficulty = ?3,
                reps = ?4,
                total_time_spent = ?5,
                date_last_reviewed = ?6,
                date_modified = ?7
            WHERE id = ?8
            "#,
        )
        .bind(next_reading_date)
        .bind(stability)
        .bind(difficulty)
        .bind(reps)
        .bind(total_time_spent)
        .bind(now)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        Self::journal_document_fields(&mut tx, id, &["schedule", "activity"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]

    pub async fn update_document_scheduling_with_consecutive(
        &self,
        id: &str,
        next_reading_date: Option<chrono::DateTime<Utc>>,
        stability: Option<f64>,
        difficulty: Option<f64>,
        reps: Option<i32>,
        total_time_spent: Option<i32>,
        consecutive_count: Option<i32>,
    ) -> Result<()> {
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                next_reading_date = ?1,
                stability = ?2,
                difficulty = ?3,
                reps = ?4,
                total_time_spent = ?5,
                consecutive_count = ?6,
                date_last_reviewed = ?7,
                date_modified = ?8
            WHERE id = ?9
            "#,
        )
        .bind(next_reading_date)
        .bind(stability)
        .bind(difficulty)
        .bind(reps)
        .bind(total_time_spent)
        .bind(consecutive_count)
        .bind(now)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        Self::journal_document_fields(&mut tx, id, &["schedule", "activity"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]

    pub async fn restore_document_scheduling(
        &self,
        id: &str,
        next_reading_date: Option<chrono::DateTime<Utc>>,
        stability: Option<f64>,
        difficulty: Option<f64>,
        reps: Option<i32>,
        total_time_spent: Option<i32>,
        consecutive_count: Option<i32>,
        date_last_reviewed: Option<chrono::DateTime<Utc>>,
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE documents SET
                next_reading_date = ?1,
                stability = ?2,
                difficulty = ?3,
                reps = ?4,
                total_time_spent = ?5,
                consecutive_count = ?6,
                date_last_reviewed = ?7,
                date_modified = ?8
            WHERE id = ?9
            "#,
        )
        .bind(next_reading_date)
        .bind(stability)
        .bind(difficulty)
        .bind(reps)
        .bind(total_time_spent)
        .bind(consecutive_count)
        .bind(date_last_reviewed)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Document {}", id)));
        }
        Self::journal_document_fields(&mut tx, id, &["schedule", "activity"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn delete_document(&self, id: &str) -> Result<()> {
        // Unlink the document's element_tree node from the topology before the
        // row is removed. The overlay's
        // cascade rules handle child rows; the unlink patches the sibling chain
        // symmetrically. Done in a transaction so a partial failure rolls back.
        let mut tx = self.pool.begin().await?;
        if let Some(node_id) = find_node_id_in_tx(&mut tx, ElementKind::Document, id)
            .await
            .ok()
            .flatten()
        {
            unlink_node_in_tx(&mut tx, node_id).await?;
        }
        // Keep the profile-scoped lexical aggregate usable after source
        // deletion. Occurrences retain their compact identity for sync and
        // retention cleanup, but no longer claim that the source is live.
        let now_ts = Utc::now().timestamp();
        let retention_ts = now_ts + 30 * 24 * 3600;
        sqlx::query(
            "UPDATE language_occurrences
             SET orphan_state = 'orphaned',
                 orphaned_at = ?1,
                 retention_expires_at = COALESCE(retention_expires_at, ?2)
             WHERE document_id = ?3 AND orphan_state = 'live'",
        )
        .bind(now_ts)
        .bind(retention_ts)
        .bind(id)
        .execute(&mut *tx)
        .await?;
        sqlx::query(
            "DELETE FROM language_profile_associations WHERE content_type = 'document' AND content_id = ?1",
        )
        .bind(id)
        .execute(&mut *tx)
        .await?;
        sqlx::query(
            "DELETE FROM language_recommendation_candidates WHERE source_id = ?1",
        )
        .bind(id)
        .execute(&mut *tx)
        .await?;
        sqlx::query(
            "UPDATE language_audio_alignments SET status = 'stale', updated_at = ?1 WHERE source_id = ?2",
        )
        .bind(now_ts)
        .bind(id)
        .execute(&mut *tx)
        .await?;

        let delete_payload = delete_payload("document", id)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Document,
            id,
            SyncOperation::Delete,
            None,
            delete_payload,
        )
        .await?;

        sqlx::query("DELETE FROM documents WHERE id = ?1")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn create_extract(&self, extract: &Extract) -> Result<Extract> {
        let tags_json = serde_json::to_string(&extract.tags)?;
        let (stability, difficulty) = extract
            .memory_state
            .as_ref()
            .map(|s| (Some(s.stability), Some(s.difficulty)))
            .unwrap_or((None, None));
        let selection_context_json = match &extract.selection_context {
            Some(value) => Some(serde_json::to_string(value)?),
            None => None,
        };
        let progressive_summaries_json = extract
            .progressive_summaries
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;

        let mut session_evidence_to_record: Option<(String, Option<String>, String, String)> = None;
        if let Some(ctx_val) = &extract.selection_context {
            let is_session = ctx_val.get("type").and_then(|v| v.as_str())
                == Some("session_transcript")
                || ctx_val.get("sessionId").is_some()
                || ctx_val.get("session_id").is_some();
            if is_session {
                let session_id = ctx_val
                    .get("sessionId")
                    .or_else(|| ctx_val.get("session_id"))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                let evidence_json = if let Some(ev) = ctx_val.get("evidence") {
                    serde_json::to_string(ev)?
                } else {
                    serde_json::to_string(ctx_val)?
                };
                let evidence_hash =
                    crate::database::LearningObjectSourceRepository::compute_evidence_hash(
                        &evidence_json,
                    );
                session_evidence_to_record = Some((
                    extract.document_id.clone(),
                    session_id,
                    evidence_json,
                    evidence_hash,
                ));
            }
        }

        // Deduplication check: repeated save request for exact same evidence creates once
        if let Some((doc_id, _, _, evidence_hash)) = &session_evidence_to_record {
            let existing_extract_id = sqlx::query_scalar::<_, String>(
                "SELECT e.id FROM extracts e
                 JOIN learning_object_sources los ON los.target_id = e.id AND los.target_kind = 'extract'
                 WHERE e.document_id = ?1 AND los.evidence_hash = ?2 LIMIT 1",
            )
            .bind(doc_id)
            .bind(evidence_hash)
            .fetch_optional(&self.pool)
            .await?;

            if let Some(existing_id) = existing_extract_id {
                if let Some(existing) = self.get_extract(&existing_id).await? {
                    return Ok(existing);
                }
            }
        }

        // Insert the extract and bump the owning document's `extract_count` in
        // the same transaction. Persisting the count here (rather than patching
        // it in-memory on the client) is what keeps the Compact View "Has
        // extracts" signal filter and the EXTRACTS column correct across
        // reloads / collection switches — the in-memory patch was previously
        // clobbered by `mergeDocumentSummary` on every loadDocuments() call.
        let mut tx = self.pool.begin().await?;

        sqlx::query(
            r#"
            INSERT INTO extracts (
                id, collection_id, document_id, content, html_content, source_url, page_title, page_number,
                selection_context, highlight_color, notes, progressive_disclosure_level,
                max_disclosure_level, progressive_summaries, date_created, date_modified,
                tags, category, memory_state_stability, memory_state_difficulty,
                next_review_date, last_review_date, review_count, reps, source_hash, priority_score, is_dismissed, priority_slider
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28)
            "#,
        )
        .bind(&extract.id)
        .bind(&extract.collection_id)
        .bind(&extract.document_id)
        .bind(&extract.content)
        .bind(&extract.html_content)
        .bind(&extract.source_url)
        .bind(&extract.page_title)
        .bind(extract.page_number)
        .bind(selection_context_json)
        .bind(&extract.highlight_color)
        .bind(&extract.notes)
        .bind(extract.progressive_disclosure_level)
        .bind(extract.max_disclosure_level)
        .bind(&progressive_summaries_json)
        .bind(extract.date_created)
        .bind(extract.date_modified)
        .bind(&tags_json)
        .bind(&extract.category)
        .bind(stability)
        .bind(difficulty)
        .bind(extract.next_review_date)
        .bind(extract.last_review_date)
        .bind(extract.review_count)
        .bind(extract.reps)
        .bind(&extract.source_hash)
        .bind(extract.priority_score)
        .bind(extract.is_dismissed)
        .bind(extract.priority_slider)
        .execute(&mut *tx)
        .await?;

        // documents.extract_count is maintained by the migration 081 triggers,
        // not here — an increment at each insert site had no matching decrement
        // at the delete sites and drifted upward forever.

        // Knowledge-tree overlay:
        // append this extract as the last child Topic under its document's
        // element_tree node, in the same transaction so a failure rolls both
        // back. Documents register a root node on import (see create_document),
        // so the parent always exists for a real extract.
        let doc_node = find_node_id_in_tx(&mut tx, ElementKind::Document, &extract.document_id)
            .await?;
        if let Some(parent_id) = doc_node {
            let created_at = extract.date_created.to_rfc3339();
            register_node_in_tx(
                &mut tx,
                ElementKind::Extract,
                &extract.id,
                ELEMENT_TYPE_TOPIC,
                Some(parent_id),
                &created_at,
            )
            .await?;
        }

        let item_payload = payload::extract_payload(extract)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Extract,
            &extract.id,
            SyncOperation::Create,
            Some(0),
            item_payload,
        )
        .await?;

        if let Some((doc_id, session_id, evidence_json, evidence_hash)) =
            &session_evidence_to_record
        {
            let los_id = uuid::Uuid::new_v4().to_string();
            let now = chrono::Utc::now().to_rfc3339();
            sqlx::query(
                r#"
                INSERT INTO learning_object_sources (
                    id, target_kind, target_id, session_id, document_id, evidence_json, evidence_hash, created_at
                ) VALUES (?1, 'extract', ?2, ?3, ?4, ?5, ?6, ?7)
                ON CONFLICT(target_kind, target_id, evidence_hash) DO NOTHING
                "#,
            )
            .bind(&los_id)
            .bind(&extract.id)
            .bind(session_id.as_deref())
            .bind(doc_id)
            .bind(evidence_json)
            .bind(evidence_hash)
            .bind(&now)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        notify_after_commit();

        Ok(extract.clone())
    }

    pub async fn get_extract(&self, id: &str) -> Result<Option<Extract>> {
        let row = sqlx::query("SELECT * FROM extracts WHERE id = ?")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;
        row.as_ref().map(Self::row_to_extract).transpose()
    }

    pub async fn list_extracts_by_document(&self, document_id: &str) -> Result<Vec<Extract>> {
        let rows = sqlx::query("SELECT * FROM extracts WHERE document_id = ? ORDER BY page_number")
            .bind(document_id)
            .fetch_all(&self.pool)
            .await?;

        let mut extracts = Vec::new();
        for row in rows {
            let tags_json: String = row.try_get("tags")?;
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let stability: Option<f64> = row.try_get("memory_state_stability").ok();
            let difficulty: Option<f64> = row.try_get("memory_state_difficulty").ok();
            let memory_state = Self::parse_memory_state(stability, difficulty, None);
            let selection_context_json: Option<String> = row.try_get("selection_context").ok();
            let selection_context =
                selection_context_json.and_then(|json| serde_json::from_str(&json).ok());

            extracts.push(Extract {
                id: row.try_get("id")?,
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                document_id: row.try_get("document_id")?,
                content: row.try_get("content")?,
                html_content: row.try_get("html_content").ok(),
                source_url: row.try_get("source_url").ok(),
                page_title: row.try_get("page_title")?,
                page_number: row.try_get("page_number")?,
                selection_context,
                highlight_color: row.try_get("highlight_color")?,
                notes: row.try_get("notes")?,
                progressive_disclosure_level: row.try_get("progressive_disclosure_level")?,
                max_disclosure_level: row.try_get("max_disclosure_level")?,
                date_created: row.try_get("date_created")?,
                date_modified: row.try_get("date_modified")?,
                tags,
                category: row.try_get("category")?,
                memory_state,
                next_review_date: row.try_get("next_review_date").ok(),
                last_review_date: row.try_get("last_review_date").ok(),
                review_count: row.try_get("review_count").unwrap_or(0),
                reps: row.try_get("reps").unwrap_or(0),
                progressive_summaries: row
                    .try_get::<Option<String>, _>("progressive_summaries")
                    .ok()
                    .flatten()
                    .and_then(|s| serde_json::from_str(&s).ok()),
                source_hash: row.try_get("source_hash").ok(),
                priority_score: row.try_get::<f64, _>("priority_score").unwrap_or(0.0),
                priority_slider: row.try_get("priority_slider").ok().flatten(),
                is_dismissed: row.try_get::<bool, _>("is_dismissed").unwrap_or(false),
                total_time_spent: row
                    .try_get::<Option<i64>, _>("total_time_spent")
                    .ok()
                    .flatten(),
            });
        }

        Ok(extracts)
    }

    pub async fn list_all_extracts(&self) -> Result<Vec<Extract>> {
        let rows = sqlx::query("SELECT * FROM extracts ORDER BY date_created DESC")
            .fetch_all(&self.pool)
            .await?;

        let mut extracts = Vec::new();
        for row in rows {
            let tags_json: String = row.try_get("tags")?;
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let stability: Option<f64> = row.try_get("memory_state_stability").ok();
            let difficulty: Option<f64> = row.try_get("memory_state_difficulty").ok();
            let memory_state = Self::parse_memory_state(stability, difficulty, None);
            let selection_context_json: Option<String> = row.try_get("selection_context").ok();
            let selection_context =
                selection_context_json.and_then(|json| serde_json::from_str(&json).ok());

            extracts.push(Extract {
                id: row.try_get("id")?,
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                document_id: row.try_get("document_id")?,
                content: row.try_get("content")?,
                html_content: row.try_get("html_content").ok(),
                source_url: row.try_get("source_url").ok(),
                page_title: row.try_get("page_title")?,
                page_number: row.try_get("page_number")?,
                selection_context,
                highlight_color: row.try_get("highlight_color")?,
                notes: row.try_get("notes")?,
                progressive_disclosure_level: row.try_get("progressive_disclosure_level")?,
                max_disclosure_level: row.try_get("max_disclosure_level")?,
                date_created: row.try_get("date_created")?,
                date_modified: row.try_get("date_modified")?,
                tags,
                category: row.try_get("category")?,
                memory_state,
                next_review_date: row.try_get("next_review_date").ok(),
                last_review_date: row.try_get("last_review_date").ok(),
                review_count: row.try_get("review_count").unwrap_or(0),
                reps: row.try_get("reps").unwrap_or(0),
                progressive_summaries: row
                    .try_get::<Option<String>, _>("progressive_summaries")
                    .ok()
                    .flatten()
                    .and_then(|s| serde_json::from_str(&s).ok()),
                source_hash: row.try_get("source_hash").ok(),
                priority_score: row.try_get::<f64, _>("priority_score").unwrap_or(0.0),
                priority_slider: row.try_get("priority_slider").ok().flatten(),
                is_dismissed: row.try_get::<bool, _>("is_dismissed").unwrap_or(false),
                total_time_spent: row
                    .try_get::<Option<i64>, _>("total_time_spent")
                    .ok()
                    .flatten(),
            });
        }

        Ok(extracts)
    }

    pub async fn update_extract(&self, extract: &Extract) -> Result<Extract> {
        let tags_json = serde_json::to_string(&extract.tags)?;
        let (stability, difficulty) = extract
            .memory_state
            .as_ref()
            .map(|state| (Some(state.stability), Some(state.difficulty)))
            .unwrap_or((None, None));
        let progressive_summaries_json = extract
            .progressive_summaries
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;

        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE extracts SET
                content = ?1, html_content = ?2, source_url = ?3,
                notes = ?4, highlight_color = ?5,
                tags = ?6, category = ?7, date_modified = ?8,
                memory_state_stability = ?9, memory_state_difficulty = ?10,
                next_review_date = ?11, last_review_date = ?12,
                review_count = ?13, reps = ?14,
                progressive_disclosure_level = ?15, max_disclosure_level = ?16,
                progressive_summaries = ?17, selection_context = ?18
            WHERE id = ?19
            "#,
        )
        .bind(&extract.content)
        .bind(&extract.html_content)
        .bind(&extract.source_url)
        .bind(&extract.notes)
        .bind(&extract.highlight_color)
        .bind(&tags_json)
        .bind(&extract.category)
        .bind(extract.date_modified)
        .bind(stability)
        .bind(difficulty)
        .bind(extract.next_review_date)
        .bind(extract.last_review_date)
        .bind(extract.review_count)
        .bind(extract.reps)
        .bind(extract.progressive_disclosure_level)
        .bind(extract.max_disclosure_level)
        .bind(&progressive_summaries_json)
        .bind(
            &extract
                .selection_context
                .as_ref()
                .map(serde_json::to_string)
                .transpose()?,
        )
        .bind(&extract.id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Extract {}", extract.id)));
        }

        let updated =
            Self::journal_extract_fields(&mut tx, &extract.id, &["content", "tags", "schedule"])
                .await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    /// Update a PDF sidecar in place, preserving the source geometry and learning links.
    pub async fn update_pdf_annotation(
        &self,
        patch: crate::commands::extract::PdfAnnotationPatch,
    ) -> Result<Extract> {
        let mut tx = self.pool.begin().await?;
        let row = sqlx::query(
            "SELECT selection_context, date_modified FROM extracts WHERE id = ?1 AND document_id = ?2",
        )
        .bind(&patch.id)
        .bind(&patch.document_id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| PlethoraError::NotFound("PDF annotation".into()))?;
        let modified: chrono::DateTime<Utc> = row.try_get("date_modified")?;
        if modified != patch.expected_modified_at {
            return Err(PlethoraError::Validation("The annotation changed. Reopen it and try again.".into()));
        }
        let raw: Option<String> = row.try_get("selection_context")?;
        let context = patch.update_context(raw.as_deref())?;
        sqlx::query(
            "UPDATE extracts SET selection_context = ?1, notes = COALESCE(?2, notes), +             highlight_color = COALESCE(?3, highlight_color), date_modified = ?4 +             WHERE id = ?5 AND document_id = ?6",
        )
        .bind(context)
        .bind(&patch.note)
        .bind(&patch.color)
        .bind(Utc::now())
        .bind(&patch.id)
        .bind(&patch.document_id)
        .execute(&mut *tx)
        .await?;
        let updated = Self::journal_extract_fields(&mut tx, &patch.id, &["content"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    pub async fn update_extract_disclosure_level(&self, id: &str, level: i32) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE extracts SET
                progressive_disclosure_level = ?1,
                date_modified = ?2
            WHERE id = ?3
            "#,
        )
        .bind(level)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Extract {}", id)));
        }
        Self::journal_extract_fields(&mut tx, id, &["content"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn delete_extract(&self, id: &str) -> Result<()> {
        // documents.extract_count is maintained by the migration 081 triggers.
        // This method used to decrement it by hand, which covered only this one
        // delete path — cascades and the raw `DELETE FROM extracts` sites left
        // the count inflated.
        // Also unlink the extract's element_tree node (unified-priority-queue
        // Phase 2), mirroring create_extract's register_node edge.
        let mut tx = self.pool.begin().await?;

        // Unlink the overlay node before the row delete.
        if let Some(node_id) = find_node_id_in_tx(&mut tx, ElementKind::Extract, id)
            .await
            .ok()
            .flatten()
        {
            unlink_node_in_tx(&mut tx, node_id).await?;
        }

        let delete_payload = delete_payload("extract", id)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Extract,
            id,
            SyncOperation::Delete,
            None,
            delete_payload,
        )
        .await?;

        sqlx::query("DELETE FROM extracts WHERE id = ?1")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn get_due_extracts(
        &self,
        before: &chrono::DateTime<chrono::Utc>,
    ) -> Result<Vec<Extract>> {
        let rows = sqlx::query("SELECT * FROM extracts WHERE is_dismissed = 0 AND next_review_date IS NOT NULL AND next_review_date <= ? ORDER BY next_review_date")
            .bind(before)
            .fetch_all(&self.pool)
            .await?;

        let mut extracts = Vec::new();
        for row in rows {
            let tags_json: String = row.try_get("tags")?;
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let stability: Option<f64> = row.try_get("memory_state_stability").ok();
            let difficulty: Option<f64> = row.try_get("memory_state_difficulty").ok();
            let memory_state = Self::parse_memory_state(stability, difficulty, None);
            let selection_context_json: Option<String> = row.try_get("selection_context").ok();
            let selection_context =
                selection_context_json.and_then(|json| serde_json::from_str(&json).ok());

            extracts.push(Extract {
                id: row.try_get("id")?,
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                document_id: row.try_get("document_id")?,
                content: row.try_get("content")?,
                html_content: row.try_get("html_content").ok(),
                source_url: row.try_get("source_url").ok(),
                page_title: row.try_get("page_title")?,
                page_number: row.try_get("page_number")?,
                selection_context,
                highlight_color: row.try_get("highlight_color")?,
                notes: row.try_get("notes")?,
                progressive_disclosure_level: row.try_get("progressive_disclosure_level")?,
                max_disclosure_level: row.try_get("max_disclosure_level")?,
                date_created: row.try_get("date_created")?,
                date_modified: row.try_get("date_modified")?,
                tags,
                category: row.try_get("category")?,
                memory_state,
                next_review_date: row.try_get("next_review_date").ok(),
                last_review_date: row.try_get("last_review_date").ok(),
                review_count: row.try_get("review_count").unwrap_or(0),
                reps: row.try_get("reps").unwrap_or(0),
                progressive_summaries: row
                    .try_get::<Option<String>, _>("progressive_summaries")
                    .ok()
                    .flatten()
                    .and_then(|s| serde_json::from_str(&s).ok()),
                source_hash: row.try_get("source_hash").ok(),
                priority_score: row.try_get::<f64, _>("priority_score").unwrap_or(0.0),
                priority_slider: row.try_get("priority_slider").ok().flatten(),
                is_dismissed: row.try_get::<bool, _>("is_dismissed").unwrap_or(false),
                total_time_spent: row
                    .try_get::<Option<i64>, _>("total_time_spent")
                    .ok()
                    .flatten(),
            });
        }

        Ok(extracts)
    }

    /// Get extracts that have never been reviewed (new extracts without next_review_date)
    pub async fn get_new_extracts(&self) -> Result<Vec<Extract>> {
        let rows = sqlx::query("SELECT * FROM extracts WHERE is_dismissed = 0 AND next_review_date IS NULL ORDER BY date_created DESC")
            .fetch_all(&self.pool)
            .await?;

        let mut extracts = Vec::new();
        for row in rows {
            let tags_json: String = row.try_get("tags")?;
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let stability: Option<f64> = row.try_get("memory_state_stability").ok();
            let difficulty: Option<f64> = row.try_get("memory_state_difficulty").ok();
            let memory_state = Self::parse_memory_state(stability, difficulty, None);
            let selection_context_json: Option<String> = row.try_get("selection_context").ok();
            let selection_context =
                selection_context_json.and_then(|json| serde_json::from_str(&json).ok());

            extracts.push(Extract {
                id: row.try_get("id")?,
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                document_id: row.try_get("document_id")?,
                content: row.try_get("content")?,
                html_content: row.try_get("html_content").ok(),
                source_url: row.try_get("source_url").ok(),
                page_title: row.try_get("page_title")?,
                page_number: row.try_get("page_number")?,
                selection_context,
                highlight_color: row.try_get("highlight_color")?,
                notes: row.try_get("notes")?,
                progressive_disclosure_level: row.try_get("progressive_disclosure_level")?,
                max_disclosure_level: row.try_get("max_disclosure_level")?,
                date_created: row.try_get("date_created")?,
                date_modified: row.try_get("date_modified")?,
                tags,
                category: row.try_get("category")?,
                memory_state,
                next_review_date: row.try_get("next_review_date").ok(),
                last_review_date: row.try_get("last_review_date").ok(),
                review_count: row.try_get("review_count").unwrap_or(0),
                reps: row.try_get("reps").unwrap_or(0),
                progressive_summaries: row
                    .try_get::<Option<String>, _>("progressive_summaries")
                    .ok()
                    .flatten()
                    .and_then(|s| serde_json::from_str(&s).ok()),
                source_hash: row.try_get("source_hash").ok(),
                priority_score: row.try_get::<f64, _>("priority_score").unwrap_or(0.0),
                priority_slider: row.try_get("priority_slider").ok().flatten(),
                is_dismissed: row.try_get::<bool, _>("is_dismissed").unwrap_or(false),
                total_time_spent: row
                    .try_get::<Option<i64>, _>("total_time_spent")
                    .ok()
                    .flatten(),
            });
        }

        Ok(extracts)
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn update_extract_scheduling(
        &self,
        id: &str,
        next_review_date: Option<chrono::DateTime<Utc>>,
        stability: Option<f64>,
        difficulty: Option<f64>,
        review_count: Option<i32>,
        reps: Option<i32>,
        last_review_date: Option<chrono::DateTime<Utc>>,
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE extracts SET
                next_review_date = ?1,
                memory_state_stability = ?2,
                memory_state_difficulty = ?3,
                review_count = ?4,
                reps = ?5,
                last_review_date = ?6,
                date_modified = ?7
            WHERE id = ?8
            "#,
        )
        .bind(next_review_date)
        .bind(stability)
        .bind(difficulty)
        .bind(review_count)
        .bind(reps)
        .bind(last_review_date)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Extract {}", id)));
        }
        Self::journal_extract_fields(&mut tx, id, &["schedule"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn update_extract_priority(
        &self,
        id: &str,
        priority_score: f64,
        priority_slider: i32,
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE extracts
            SET priority_score = ?1, priority_slider = ?2, date_modified = ?3
            WHERE id = ?4
            "#,
        )
        .bind(priority_score)
        .bind(priority_slider)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Extract {}", id)));
        }
        Self::journal_extract_fields(&mut tx, id, &["priority"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn update_extract_dismissed(&self, id: &str, is_dismissed: bool) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE extracts SET
                is_dismissed = ?1,
                date_modified = ?2
            WHERE id = ?3
            "#,
        )
        .bind(is_dismissed)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Extract {}", id)));
        }
        Self::journal_extract_fields(&mut tx, id, &["priority"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn forget_extract(&self, id: &str) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE extracts SET
                memory_state_stability = 0.5,
                memory_state_difficulty = 5.0,
                reps = 0,
                review_count = 0,
                next_review_date = NULL,
                last_review_date = NULL,
                date_modified = ?1
            WHERE id = ?2
            "#,
        )
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Extract {}", id)));
        }
        Self::journal_extract_fields(&mut tx, id, &["schedule"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn graduate_extract(
        &self,
        id: &str,
        far_future: chrono::DateTime<Utc>,
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE extracts SET
                next_review_date = ?1,
                memory_state_stability = 1825.0,
                date_modified = ?2
            WHERE id = ?3
            "#,
        )
        .bind(far_future)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Extract {}", id)));
        }
        Self::journal_extract_fields(&mut tx, id, &["schedule"]).await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    /// Cascade a document's new priority to child extracts that still carry
    /// the document's *previous* score. Extracts whose priority has been
    /// individually overridden (and therefore differs from the previous
    /// document score) are left untouched.

    pub async fn cascade_document_priority(
        &self,
        document_id: &str,
        previous_score: f64,
        new_score: f64,
    ) -> Result<u64> {
        let mut tx = self.pool.begin().await?;
        let ids: Vec<String> = sqlx::query_scalar(
            "SELECT id FROM extracts WHERE document_id = ?1 AND priority_slider IS NULL AND ABS(priority_score - ?2) < 0.001",
        )
        .bind(document_id)
        .bind(previous_score)
        .fetch_all(&mut *tx)
        .await?;

        if ids.is_empty() {
            tx.rollback().await?;
            return Ok(0);
        }

        sqlx::query(
            r#"
            UPDATE extracts SET
                priority_score = ?1,
                date_modified = ?2
            WHERE document_id = ?3 AND priority_slider IS NULL AND ABS(priority_score - ?4) < 0.001
            "#,
        )
        .bind(new_score.clamp(0.0, 100.0))
        .bind(Utc::now())
        .bind(document_id)
        .bind(previous_score)
        .execute(&mut *tx)
        .await?;

        for id in &ids {
            Self::journal_extract_fields(&mut tx, id, &["priority"]).await?;
        }
        tx.commit().await?;
        notify_after_commit();
        Ok(ids.len() as u64)
    }

    // Learning item operations

    pub async fn create_learning_item(&self, item: &LearningItem) -> Result<LearningItem> {
        self.create_learning_item_with_source(item, None).await
    }

    pub async fn create_learning_item_with_source(
        &self,
        item: &LearningItem,
        source: Option<&super::learning_item_source::ExpectedLearningSource>,
    ) -> Result<LearningItem> {
        // Retry once on I/O errors (common on SD cards / low-storage devices)
        match self.create_learning_item_inner(item, source).await {
            Ok(created) => Ok(created),
            Err(e) => {
                let msg = e.to_string();
                if msg.contains("I/O error") || msg.contains("disk") {
                    tracing::warn!(
                        "create_learning_item failed with I/O error, retrying in 500ms: {}",
                        e
                    );
                    tokio::time::sleep(std::time::Duration::from_millis(500)).await;
                    self.create_learning_item_inner(item, source).await
                } else {
                    Err(e)
                }
            }
        }
    }

    async fn create_learning_item_inner(
        &self,
        item: &LearningItem,
        source: Option<&super::learning_item_source::ExpectedLearningSource>,
    ) -> Result<LearningItem> {
        let item_type_str = format!("{:?}", item.item_type).to_lowercase();
        let state_str = format!("{:?}", item.state).to_lowercase();
        let tags_json = serde_json::to_string(&item.tags)?;
        let image_asset_ids_json = serde_json::to_string(&item.image_asset_ids)?;
        let interaction_metadata_json = item
            .interaction_metadata
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;
        let cloze_ranges_json = item
            .cloze_ranges
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;

        let (stability, difficulty) = item
            .memory_state
            .as_ref()
            .map(|s| (Some(s.stability), Some(s.difficulty)))
            .unwrap_or((None, None));

        // Derive the priority score from the user-set slider so the persisted
        // sort key is always consistent with the importance rank (mirrors the
        // document path). The slider is the importance; FSRS urgency still
        // drives scheduling via due_date, not this score.
        let priority_score =
            crate::algorithms::calculate_document_priority_score(None, item.priority_slider);

        // Wrap the INSERT and the element_tree overlay edge in one transaction
        // so they commit atomically. documents.learning_item_count rides along
        // via the migration 081 AFTER INSERT trigger, inside this same
        // transaction.
        let mut tx = self.pool.begin().await?;
        // Reserve the SQLite writer before receipt/lineage reads; zero rows,
        // so no domain trigger or content field changes on a replay.
        sqlx::query("UPDATE learning_items SET id = id WHERE 0")
            .execute(&mut *tx)
            .await?;
        // Receipt lookup and lineage reads share the INSERT transaction.
        if let (Some(acceptance), Some(proposal)) = (&item.acceptance_id, &item.proposal_id) {
            let existing = sqlx::query(
                "SELECT * FROM learning_items WHERE acceptance_id = ? AND proposal_id = ? LIMIT 1",
            )
            .bind(acceptance)
            .bind(proposal)
            .fetch_optional(&mut *tx)
            .await?;
            if let Some(row) = existing {
                let saved = Self::row_to_learning_item(&row)?;
                if !super::learning_item_source::same_learning_candidate(&saved, item) {
                    return Err(PlethoraError::InvalidInput(
                        "This candidate identity was already saved with different content".into(),
                    ));
                }
                return Ok(saved);
            }
        }
        let canonical =
            super::learning_item_source::canonicalize_learning_item_source(&mut tx, item, source)
                .await?;
        let item = &canonical;

        sqlx::query(
            r#"
            INSERT INTO learning_items (
                id, collection_id, extract_id, document_id, item_type, question,
                answer, cloze_text, cloze_ranges, difficulty, interval,
                ease_factor, due_date, date_created, date_modified,
                last_review_date, review_count, lapses, state,
                is_suspended, tags, image_asset_ids, interaction_metadata, memory_state_stability, memory_state_difficulty,
                algorithm_type, algorithm_state, updated_at,
                priority_slider, priority_score, priority_explicitly_set, source_reference,
                acceptance_id, proposal_id
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32, ?33, ?34)
            "#,
        )
        .bind(&item.id)
        .bind(&item.collection_id)
        .bind(&item.extract_id)
        .bind(&item.document_id)
        .bind(item_type_str)
        .bind(&item.question)
        .bind(&item.answer)
        .bind(&item.cloze_text)
        .bind(cloze_ranges_json)
        .bind(item.difficulty)
        .bind(item.interval)
        .bind(item.ease_factor)
        .bind(item.due_date)
        .bind(item.date_created)
        .bind(item.date_modified)
        .bind(item.last_review_date)
        .bind(item.review_count)
        .bind(item.lapses)
        .bind(&state_str)
        .bind(item.is_suspended)
        .bind(&tags_json)
        .bind(&image_asset_ids_json)
        .bind(&interaction_metadata_json)
        .bind(stability)
        .bind(difficulty)
        .bind(&item.algorithm_type)
        .bind(&item.algorithm_state)
        .bind(&item.updated_at)
        .bind(item.priority_slider)
        .bind(priority_score)
        .bind(item.priority_explicitly_set)
        .bind(&item.source_reference)
        .bind(&item.acceptance_id)
        .bind(&item.proposal_id)
        .execute(&mut *tx)
        .await?;

        // documents.learning_item_count is maintained by the migration 081
        // triggers, not here (see create_extract for why).

        // Knowledge-tree overlay:
        // append this card as the last child Item under its extract's node when
        // extract_id is set, else its document's node. Parent must already be
        // registered (extracts register on create; documents on import).
        let parent_node = if let Some(extract_id) = &item.extract_id {
            find_node_id_in_tx(&mut tx, ElementKind::Extract, extract_id)
                .await
                .ok()
                .flatten()
        } else if let Some(doc_id) = &item.document_id {
            find_node_id_in_tx(&mut tx, ElementKind::Document, doc_id)
                .await
                .ok()
                .flatten()
        } else {
            None
        };
        if let Some(parent_id) = parent_node {
            let created_at = item.date_created.to_rfc3339();
            register_node_in_tx(
                &mut tx,
                ElementKind::LearningItem,
                &item.id,
                ELEMENT_TYPE_ITEM,
                Some(parent_id),
                &created_at,
            )
            .await?;
        }

        let item_payload = payload::learning_item_payload_with_fields(item, &["schedule"])
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::LearningItem,
            &item.id,
            SyncOperation::Create,
            Some(0),
            item_payload,
        )
        .await?;

        tx.commit().await?;
        notify_after_commit();

        Ok(item.clone())
    }

    /// Create several learning items in a single transaction: either all are
    /// written or none are. Each item goes through the same INSERT + element
    /// tree edge as `create_learning_item`, inside one shared transaction.
    /// Used by the Image Occlusion Composer's multi-card save. Duplicate
    /// detection is intentionally not applied (callers opt in to this path for
    /// flows that deliberately create many near-identical cards).
    pub async fn create_learning_items_batch(
        &self,
        items: &[LearningItem],
    ) -> Result<Vec<LearningItem>> {
        let mut tx = self.pool.begin().await?;

        let mut canonical_items = Vec::with_capacity(items.len());
        for item in items {
            let canonical =
                super::learning_item_source::canonicalize_learning_item_source(&mut tx, item, None)
                    .await?;
            canonical_items.push(canonical);
            let item = canonical_items.last().unwrap();
            let item_type_str = format!("{:?}", item.item_type).to_lowercase();
            let state_str = format!("{:?}", item.state).to_lowercase();
            let tags_json = serde_json::to_string(&item.tags)?;
            let image_asset_ids_json = serde_json::to_string(&item.image_asset_ids)?;
            let interaction_metadata_json = item
                .interaction_metadata
                .as_ref()
                .map(serde_json::to_string)
                .transpose()?;
            let cloze_ranges_json = item
                .cloze_ranges
                .as_ref()
                .map(serde_json::to_string)
                .transpose()?;

            let (stability, difficulty) = item
                .memory_state
                .as_ref()
                .map(|s| (Some(s.stability), Some(s.difficulty)))
                .unwrap_or((None, None));

            let priority_score =
                crate::algorithms::calculate_document_priority_score(None, item.priority_slider);

            sqlx::query(
                r#"
                INSERT INTO learning_items (
                    id, collection_id, extract_id, document_id, item_type, question,
                    answer, cloze_text, cloze_ranges, difficulty, interval,
                    ease_factor, due_date, date_created, date_modified,
                    last_review_date, review_count, lapses, state,
                    is_suspended, tags, image_asset_ids, interaction_metadata, memory_state_stability, memory_state_difficulty,
                    algorithm_type, algorithm_state, updated_at,
                    priority_slider, priority_score, priority_explicitly_set, source_reference,
                    acceptance_id, proposal_id
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32, ?33, ?34)
                "#,
            )
            .bind(&item.id)
            .bind(&item.collection_id)
            .bind(&item.extract_id)
            .bind(&item.document_id)
            .bind(item_type_str)
            .bind(&item.question)
            .bind(&item.answer)
            .bind(&item.cloze_text)
            .bind(cloze_ranges_json)
            .bind(item.difficulty)
            .bind(item.interval)
            .bind(item.ease_factor)
            .bind(item.due_date)
            .bind(item.date_created)
            .bind(item.date_modified)
            .bind(item.last_review_date)
            .bind(item.review_count)
            .bind(item.lapses)
            .bind(&state_str)
            .bind(item.is_suspended)
            .bind(&tags_json)
            .bind(&image_asset_ids_json)
            .bind(&interaction_metadata_json)
            .bind(stability)
            .bind(difficulty)
            .bind(&item.algorithm_type)
            .bind(&item.algorithm_state)
            .bind(&item.updated_at)
            .bind(item.priority_slider)
            .bind(priority_score)
            .bind(item.priority_explicitly_set)
            .bind(&item.source_reference)
            .bind(&item.acceptance_id)
            .bind(&item.proposal_id)
            .execute(&mut *tx)
            .await?;

            let parent_node = if let Some(extract_id) = &item.extract_id {
                find_node_id_in_tx(&mut tx, ElementKind::Extract, extract_id)
                    .await
                    .ok()
                    .flatten()
            } else if let Some(doc_id) = &item.document_id {
                find_node_id_in_tx(&mut tx, ElementKind::Document, doc_id)
                    .await
                    .ok()
                    .flatten()
            } else {
                None
            };
            if let Some(parent_id) = parent_node {
                let created_at = item.date_created.to_rfc3339();
                register_node_in_tx(
                    &mut tx,
                    ElementKind::LearningItem,
                    &item.id,
                    ELEMENT_TYPE_ITEM,
                    Some(parent_id),
                    &created_at,
                )
                .await?;
            }

            let item_payload = payload::learning_item_payload(item)
                .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
            journal_entity(
                &mut tx,
                EntityType::LearningItem,
                &item.id,
                SyncOperation::Create,
                Some(0),
                item_payload,
            )
            .await?;
        }

        tx.commit().await?;
        notify_after_commit();
        Ok(canonical_items)
    }

    pub async fn get_due_learning_items(
        &self,
        before: &chrono::DateTime<chrono::Utc>,
        collection_id: Option<&str>,
    ) -> Result<Vec<LearningItem>> {
        let rows = if let Some(cid) = collection_id {
            // The default collection includes legacy NULL/empty rows. The
            // guard must cover the real UUID sentinel (what the app sends),
            // not just the legacy "default" literal — the two coexist across
            // schema generations.
            if cid == DEFAULT_COLLECTION_ID || cid == "default" || cid.is_empty() {
                sqlx::query("SELECT * FROM learning_items WHERE due_date <= ? AND is_suspended = false AND (collection_id = ? OR collection_id IS NULL OR collection_id = '' OR collection_id = ?) ORDER BY due_date")
                    .bind(before)
                    .bind(cid)
                    .bind(DEFAULT_COLLECTION_ID)
                    .fetch_all(&self.pool)
                    .await?
            } else {
                sqlx::query("SELECT * FROM learning_items WHERE due_date <= ? AND is_suspended = false AND collection_id = ? ORDER BY due_date")
                    .bind(before)
                    .bind(cid)
                    .fetch_all(&self.pool)
                    .await?
            }
        } else {
            sqlx::query("SELECT * FROM learning_items WHERE due_date <= ? AND is_suspended = false ORDER BY due_date")
                .bind(before)
                .fetch_all(&self.pool)
                .await?
        };

        let mut items = Vec::new();
        for row in rows {
            items.push(Self::row_to_learning_item(&row)?);
        }

        Ok(items)
    }

    pub async fn get_learning_items_by_document(
        &self,
        document_id: &str,
    ) -> Result<Vec<LearningItem>> {
        let rows = sqlx::query(
            "SELECT * FROM learning_items WHERE document_id = ? ORDER BY date_created DESC",
        )
        .bind(document_id)
        .fetch_all(&self.pool)
        .await?;

        let mut items = Vec::new();
        for row in rows {
            items.push(Self::row_to_learning_item(&row)?);
        }

        Ok(items)
    }

    pub async fn get_learning_items_by_extract(
        &self,
        extract_id: &str,
    ) -> Result<Vec<LearningItem>> {
        let rows = sqlx::query(
            "SELECT * FROM learning_items WHERE extract_id = ? ORDER BY date_created DESC",
        )
        .bind(extract_id)
        .fetch_all(&self.pool)
        .await?;

        let mut items = Vec::new();
        for row in rows {
            items.push(Self::row_to_learning_item(&row)?);
        }

        Ok(items)
    }

    pub async fn update_learning_item(&self, item: &LearningItem) -> Result<LearningItem> {
        let _item_type_str = format!("{:?}", item.item_type).to_lowercase();
        let state_str = format!("{:?}", item.state).to_lowercase();
        let tags_json = serde_json::to_string(&item.tags)?;
        let interaction_metadata_json = item
            .interaction_metadata
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;

        let (stability, difficulty, stability_fast) =
            Self::memory_state_columns(&item.memory_state);

        let base_revision = learning_item_revision(item.updated_at.as_deref());
        let item_payload = payload::learning_item_payload(item)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;

        let mut tx = self.pool.begin().await?;

        sqlx::query(
            r#"
            UPDATE learning_items SET
                due_date = ?1, interval = ?2, ease_factor = ?3,
                state = ?4, review_count = ?5, lapses = ?6,
                last_review_date = ?7, date_modified = ?8,
                memory_state_stability = ?9, memory_state_difficulty = ?10,
                memory_state_stability_fast = ?11,
                interaction_metadata = ?12, algorithm_type = ?13, algorithm_state = ?14,
                updated_at = COALESCE(?15, updated_at), tags = ?16, difficulty = ?17,
                first_reviewed_at = COALESCE(first_reviewed_at, ?18)
            WHERE id = ?19
            "#,
        )
        .bind(item.due_date)
        .bind(item.interval)
        .bind(item.ease_factor)
        .bind(&state_str)
        .bind(item.review_count)
        .bind(item.lapses)
        .bind(item.last_review_date)
        .bind(item.date_modified)
        .bind(stability)
        .bind(difficulty)
        .bind(stability_fast)
        .bind(&interaction_metadata_json)
        .bind(&item.algorithm_type)
        .bind(&item.algorithm_state)
        .bind(&item.updated_at)
        .bind(&tags_json)
        .bind(item.difficulty)
        .bind(item.first_reviewed_at)
        .bind(&item.id)
        .execute(&mut *tx)
        .await?;

        journal_entity(
            &mut tx,
            EntityType::LearningItem,
            &item.id,
            SyncOperation::Update,
            base_revision,
            item_payload,
        )
        .await?;

        tx.commit().await?;
        notify_after_commit();

        Ok(item.clone())
    }

    /// Persist a learning item's content columns (question, answer, cloze_text)
    /// through an explicit UPDATE. Unlike `update_learning_item`, this touches
    /// no scheduling/tag/metadata columns, so content edits can never clobber
    /// grading state — and content no longer depends on the yjs sync receive
    /// path upserting the full row.
    ///
    /// `question` is always written. `answer` and `cloze_text` are written only
    /// when supplied (Some); callers that omit them keep the stored columns
    /// unchanged — the same partial-update semantics the browser backend's
    /// IndexedDB path has always had. Returns the refreshed row, or None when
    /// the id does not exist.
    pub async fn update_learning_item_content_and_tags_with_version(
        &self,
        id: &str,
        question: &str,
        answer: Option<&str>,
        cloze_text: Option<&str>,
        cloze_ranges: Option<&[(usize, usize)]>,
        tags: Option<&[String]>,
        reason: Option<&str>,
    ) -> Result<Option<LearningItem>> {
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;

        // 1. Fetch current item state within transaction
        let row_opt = sqlx::query("SELECT * FROM learning_items WHERE id = ?1")
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?;

        let existing = match row_opt {
            Some(row) => Self::row_to_learning_item(&row)?,
            None => {
                tx.rollback().await?;
                return Ok(None);
            }
        };

        // 2. Snapshot prior version into settings inside transaction
        let version_id = uuid::Uuid::new_v4().to_string();
        let timestamp = now.to_rfc3339();
        let version = CardVersionEntry {
            version_id: version_id.clone(),
            item_id: id.to_string(),
            timestamp,
            reason: reason.map(|s| s.to_string()),
            question: existing.question.clone(),
            answer: existing.answer.clone(),
            cloze_text: existing.cloze_text.clone(),
            cloze_ranges: existing.cloze_ranges.clone(),
            tags: Some(existing.tags.clone()),
        };

        sqlx::query("INSERT INTO settings (key, value, date_modified) VALUES (?1, ?2, ?3)")
            .bind(format!("card_version:{}:{}", id, version_id))
            .bind(serde_json::to_string(&version).unwrap_or_else(|_| "{}".to_string()))
            .bind(now)
            .execute(&mut *tx)
            .await?;

        // 3. Prepare final content & tag fields (omitted fields preserve existing stored values)
        let final_answer = match answer {
            Some(a) => Some(a.to_string()),
            None => existing.answer.clone(),
        };
        let final_cloze_text = match cloze_text {
            Some(ct) => Some(ct.to_string()),
            None => existing.cloze_text.clone(),
        };
        let final_cloze_ranges = match cloze_ranges {
            Some(cr) => Some(cr.to_vec()),
            None => existing.cloze_ranges.clone(),
        };
        let final_tags = match tags {
            Some(t) => t.to_vec(),
            None => existing.tags.clone(),
        };

        let cloze_ranges_json = final_cloze_ranges
            .as_ref()
            .map(|r| serde_json::to_string(r))
            .transpose()?;
        let tags_json = serde_json::to_string(&final_tags)?;

        let rows_affected = sqlx::query(
            "UPDATE learning_items SET question = ?1, answer = ?2, cloze_text = ?3, cloze_ranges = ?4, tags = ?5, date_modified = ?6 WHERE id = ?7",
        )
        .bind(question)
        .bind(final_answer.as_deref())
        .bind(final_cloze_text.as_deref())
        .bind(cloze_ranges_json.as_deref())
        .bind(&tags_json)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if rows_affected == 0 {
            tx.rollback().await?;
            return Ok(None);
        }

        // 4. Fetch updated row
        let row = sqlx::query("SELECT * FROM learning_items WHERE id = ?1")
            .bind(id)
            .fetch_one(&mut *tx)
            .await?;
        let updated = Self::row_to_learning_item(&row)?;

        // 5. Write sync journal entry
        let mut sync_fields = vec!["content"];
        if tags.is_some() {
            sync_fields.push("tags");
        }
        let item_payload = payload::learning_item_payload_with_fields(&updated, &sync_fields)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::LearningItem,
            id,
            SyncOperation::Update,
            learning_item_revision(updated.updated_at.as_deref()),
            item_payload,
        )
        .await?;

        // 6. Commit transaction
        tx.commit().await?;
        notify_after_commit();
        Ok(Some(updated))
    }

    pub async fn update_learning_item_content(
        &self,
        id: &str,
        question: &str,
        answer: Option<&str>,
        cloze_text: Option<&str>,
    ) -> Result<Option<LearningItem>> {
        self.update_learning_item_content_and_tags_with_version(
            id, question, answer, cloze_text, None, None, None,
        )
        .await
    }

    pub async fn update_learning_item_tags_and_metadata(
        &self,
        id: &str,
        tags: &[String],
        interaction_metadata: Option<&serde_json::Value>,
    ) -> Result<LearningItem> {
        let now = Utc::now();
        let tags_json = serde_json::to_string(tags)?;
        let metadata_json = interaction_metadata
            .map(serde_json::to_string)
            .transpose()?;
        let mut tx = self.pool.begin().await?;

        let rows = if interaction_metadata.is_some() {
            sqlx::query(
                "UPDATE learning_items SET tags = ?1, interaction_metadata = ?2, date_modified = ?3 WHERE id = ?4",
            )
            .bind(&tags_json)
            .bind(&metadata_json)
            .bind(now)
            .bind(id)
            .execute(&mut *tx)
            .await?
            .rows_affected()
        } else {
            sqlx::query("UPDATE learning_items SET tags = ?1, date_modified = ?2 WHERE id = ?3")
                .bind(&tags_json)
                .bind(now)
                .bind(id)
                .execute(&mut *tx)
                .await?
                .rows_affected()
        };

        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Learning item {}", id)));
        }

        let row = sqlx::query("SELECT * FROM learning_items WHERE id = ?1")
            .bind(id)
            .fetch_one(&mut *tx)
            .await?;
        let updated = Self::row_to_learning_item(&row)?;
        let fields: &[&str] = if interaction_metadata.is_some() {
            &["tags", "media"]
        } else {
            &["tags"]
        };
        let item_payload = payload::learning_item_payload_with_fields(&updated, fields)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::LearningItem,
            id,
            SyncOperation::Update,
            learning_item_revision(updated.updated_at.as_deref()),
            item_payload,
        )
        .await?;

        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    /// Update a learning item's user-set priority.
    /// Mirrors `update_document_priority`: sets the slider, derives
    /// the priority_score, flips `priority_explicitly_set`, and returns the
    /// updated row. The slider is the importance rank; FSRS urgency (which
    /// drives *when* the card is scheduled) is untouched.
    pub async fn update_learning_item_priority(
        &self,
        id: &str,
        priority_slider: i32,
        priority_score: f64,
    ) -> Result<LearningItem> {
        let now = Utc::now();
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            r#"
            UPDATE learning_items SET
                priority_slider = ?1,
                priority_score = ?2,
                priority_explicitly_set = 1,
                date_modified = ?3
            WHERE id = ?4
            "#,
        )
        .bind(priority_slider)
        .bind(priority_score)
        .bind(now)
        .bind(id)
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if rows == 0 {
            tx.rollback().await?;
            return Err(crate::error::PlethoraError::NotFound(format!(
                "Learning item {}",
                id
            )));
        }

        let row = sqlx::query("SELECT * FROM learning_items WHERE id = ?1")
            .bind(id)
            .fetch_one(&mut *tx)
            .await?;
        let updated = Self::row_to_learning_item(&row)?;
        let item_payload = payload::learning_item_payload_with_fields(&updated, &["priority"])
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::LearningItem,
            id,
            SyncOperation::Update,
            learning_item_revision(updated.updated_at.as_deref()),
            item_payload,
        )
        .await?;

        tx.commit().await?;
        notify_after_commit();
        Ok(updated)
    }

    pub async fn get_all_learning_items(&self) -> Result<Vec<LearningItem>> {
        let rows = sqlx::query(
            "SELECT * FROM learning_items WHERE is_suspended = false ORDER BY due_date ASC",
        )
        .fetch_all(&self.pool)
        .await?;

        let mut items = Vec::new();
        for row in rows {
            items.push(Self::row_to_learning_item(&row)?);
        }

        Ok(items)
    }

    /// Fetch a single learning item by its primary key, without scanning the
    /// whole table. Use this instead of `get_all_learning_items().find(...)`
    /// when only one item is needed (e.g. review scheduling). Mirrors the other
    /// `get_*_by_id` accessors and reuses the shared `row_to_learning_item`
    /// mapper so decoding stays consistent. Unlike `get_all_learning_items`,
    /// this does NOT filter out suspended items — a suspended item looked up by
    /// id is still returned.
    pub async fn get_learning_item_by_id(&self, id: &str) -> Result<Option<LearningItem>> {
        let row = sqlx::query("SELECT * FROM learning_items WHERE id = ?1 LIMIT 1")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;

        match row {
            Some(row) => Ok(Some(Self::row_to_learning_item(&row)?)),
            None => Ok(None),
        }
    }

    pub async fn create_or_get_image_asset(
        &self,
        mime_type: &str,
        file_name: Option<&str>,
        content: &[u8],
        sha256: &str,
        width: Option<i32>,
        height: Option<i32>,
    ) -> Result<ImageAsset> {
        if let Some(existing) = self.get_image_asset_by_sha256(sha256).await? {
            return Ok(existing);
        }

        let id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now();
        let byte_size = i64::try_from(content.len()).unwrap_or(i64::MAX);

        let asset = ImageAsset {
            id: id.clone(),
            mime_type: mime_type.to_string(),
            file_name: file_name.map(str::to_string),
            content: content.to_vec(),
            byte_size,
            sha256: sha256.to_string(),
            width,
            height,
            created_at: now,
            updated_at: now,
            metadata: None,
        };
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            r#"
            INSERT INTO image_assets (
                id, mime_type, file_name, content, byte_size, sha256, width, height, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            "#,
        )
        .bind(&id)
        .bind(mime_type)
        .bind(file_name)
        .bind(content)
        .bind(byte_size)
        .bind(sha256)
        .bind(width)
        .bind(height)
        .bind(now)
        .bind(now)
        .execute(&mut *tx)
        .await?;
        let sync_payload = crate::sync::image_sync::local_payload(&asset)?;
        journal_entity(
            &mut tx,
            EntityType::ImageAsset,
            &asset.id,
            SyncOperation::Create,
            Some(0),
            sync_payload,
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();

        Ok(asset)
    }

    pub async fn get_image_asset(&self, id: &str) -> Result<Option<ImageAsset>> {
        let row = sqlx::query("SELECT * FROM image_assets WHERE id = ?1")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;

        Ok(row.map(|row| row_to_image_asset(&row)))
    }

    pub async fn list_image_assets(&self) -> Result<Vec<ImageAsset>> {
        let rows = sqlx::query("SELECT * FROM image_assets ORDER BY created_at DESC")
            .fetch_all(&self.pool)
            .await?;

        Ok(rows
            .into_iter()
            .map(|row| row_to_image_asset(&row))
            .collect())
    }

    pub async fn list_image_assets_with_usage(&self) -> Result<Vec<ImageAssetWithUsage>> {
        let rows = sqlx::query(
            r#"
            SELECT
                ia.*,
                COALESCE(asset_refs.reference_count, 0) AS reference_count
            FROM image_assets ia
            LEFT JOIN (
                SELECT
                    json_each.value AS asset_id,
                    COUNT(DISTINCT li.id) AS reference_count
                FROM learning_items li,
                     json_each(COALESCE(li.image_asset_ids, '[]'))
                GROUP BY json_each.value
            ) asset_refs ON asset_refs.asset_id = ia.id
            ORDER BY ia.created_at DESC
            "#,
        )
        .fetch_all(&self.pool)
        .await?;

        Ok(rows
            .into_iter()
            .map(|r| ImageAssetWithUsage {
                asset: ImageAsset {
                    id: r.try_get("id").unwrap_or_default(),
                    mime_type: r
                        .try_get("mime_type")
                        .unwrap_or_else(|_| "image/png".to_string()),
                    file_name: r.try_get("file_name").ok(),
                    content: r.try_get("content").unwrap_or_default(),
                    byte_size: r.try_get("byte_size").unwrap_or_default(),
                    sha256: r.try_get("sha256").unwrap_or_default(),
                    width: r.try_get("width").ok(),
                    height: r.try_get("height").ok(),
                    created_at: r.try_get("created_at").unwrap_or_else(|_| Utc::now()),
                    updated_at: r.try_get("updated_at").unwrap_or_else(|_| Utc::now()),
                    metadata: r.try_get("metadata").ok(),
                },
                reference_count: r.try_get("reference_count").unwrap_or_default(),
            })
            .collect())
    }

    /// Persist bounded browser metadata (capture context, provenance, smart
    /// organization state) on an image asset. Returns whether a row matched.
    pub async fn update_image_asset_metadata(&self, id: &str, metadata: &str) -> Result<bool> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            r#"
            UPDATE image_assets SET
                metadata = ?1,
                updated_at = ?2
            WHERE id = ?3
            "#,
        )
        .bind(metadata)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?;
        if result.rows_affected() == 0 {
            tx.rollback().await?;
            return Ok(false);
        }
        let row = sqlx::query("SELECT * FROM image_assets WHERE id = ?1")
            .bind(id)
            .fetch_one(&mut *tx)
            .await?;
        let asset = row_to_image_asset(&row);
        let sync_payload = crate::sync::image_sync::local_payload(&asset)?;
        journal_entity(
            &mut tx,
            EntityType::ImageAsset,
            id,
            SyncOperation::Update,
            None,
            sync_payload,
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(true)
    }

    /// Rename an image asset's display name.
    ///
    /// Safe with respect to existing references: extracts and cards point at
    /// `image_assets.id` (see the `image_asset_ids` JSON array on
    /// `learning_items`), so `file_name` is a label only. Returns whether a row
    /// matched.
    pub async fn rename_image_asset(&self, id: &str, file_name: &str) -> Result<bool> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            r#"
            UPDATE image_assets SET
                file_name = ?1,
                updated_at = ?2
            WHERE id = ?3
            "#,
        )
        .bind(file_name)
        .bind(Utc::now())
        .bind(id)
        .execute(&mut *tx)
        .await?;
        if result.rows_affected() == 0 {
            tx.rollback().await?;
            return Ok(false);
        }
        let row = sqlx::query("SELECT * FROM image_assets WHERE id = ?1")
            .bind(id)
            .fetch_one(&mut *tx)
            .await?;
        let asset = row_to_image_asset(&row);
        let sync_payload = crate::sync::image_sync::local_payload(&asset)?;
        journal_entity(
            &mut tx,
            EntityType::ImageAsset,
            id,
            SyncOperation::Update,
            None,
            sync_payload,
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(true)
    }

    pub async fn delete_image_asset_if_unreferenced(&self, id: &str) -> Result<bool> {
        let mut tx = self.pool.begin().await?;
        let count: i64 = sqlx::query_scalar(
            r#"
            SELECT COUNT(*) as count
            FROM learning_items li
            WHERE EXISTS (
                SELECT 1
                FROM json_each(COALESCE(li.image_asset_ids, '[]'))
                WHERE json_each.value = ?1
            )
            "#,
        )
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;

        if count > 0 {
            tx.rollback().await?;
            return Ok(false);
        }

        let exists: Option<i64> = sqlx::query_scalar("SELECT 1 FROM image_assets WHERE id = ?1")
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?;
        if exists.is_none() {
            tx.rollback().await?;
            return Ok(false);
        }
        let result = sqlx::query("DELETE FROM image_assets WHERE id = ?1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        let sync_payload = delete_payload("image_asset", id)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::ImageAsset,
            id,
            SyncOperation::Delete,
            None,
            sync_payload,
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(result.rows_affected() > 0)
    }

    pub async fn get_image_asset_by_sha256(&self, sha256: &str) -> Result<Option<ImageAsset>> {
        let row = sqlx::query("SELECT * FROM image_assets WHERE sha256 = ?1 LIMIT 1")
            .bind(sha256)
            .fetch_optional(&self.pool)
            .await?;

        Ok(row.map(|r| ImageAsset {
            id: r.try_get("id").unwrap_or_default(),
            mime_type: r
                .try_get("mime_type")
                .unwrap_or_else(|_| "image/png".to_string()),
            file_name: r.try_get("file_name").ok(),
            content: r.try_get("content").unwrap_or_default(),
            byte_size: r.try_get("byte_size").unwrap_or_default(),
            sha256: r.try_get("sha256").unwrap_or_default(),
            width: r.try_get("width").ok(),
            height: r.try_get("height").ok(),
            created_at: r.try_get("created_at").unwrap_or_else(|_| Utc::now()),
            updated_at: r.try_get("updated_at").unwrap_or_else(|_| Utc::now()),
            metadata: r.try_get("metadata").ok(),
        }))
    }

    /// Create a new review session
    pub async fn create_review_session(&self, id: &str, collection_id: &str) -> Result<()> {
        let now = Utc::now();
        sqlx::query(
            r#"
            INSERT INTO review_sessions (id, collection_id, start_time, items_reviewed, correct_answers, total_time)
            VALUES (?1, ?2, ?3, 0, 0, 0)
            "#,
        )
        .bind(id)
        .bind(collection_id)
        .bind(now)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Update a review session (increment counters, optionally set end_time)
    pub async fn update_review_session(
        &self,
        id: &str,
        items_reviewed: i32,
        correct_answers: i32,
        total_time: i32,
        end_session: bool,
    ) -> Result<()> {
        let end_time = if end_session { Some(Utc::now()) } else { None };

        if end_session {
            sqlx::query(
                r#"
                UPDATE review_sessions SET
                    items_reviewed = items_reviewed + ?1,
                    correct_answers = correct_answers + ?2,
                    total_time = total_time + ?3,
                    end_time = ?4
                WHERE id = ?5
                "#,
            )
            .bind(items_reviewed)
            .bind(correct_answers)
            .bind(total_time)
            .bind(end_time)
            .bind(id)
            .execute(&self.pool)
            .await?;
        } else {
            sqlx::query(
                r#"
                UPDATE review_sessions SET
                    items_reviewed = items_reviewed + ?1,
                    correct_answers = correct_answers + ?2,
                    total_time = total_time + ?3
                WHERE id = ?4
                "#,
            )
            .bind(items_reviewed)
            .bind(correct_answers)
            .bind(total_time)
            .bind(id)
            .execute(&self.pool)
            .await?;
        }

        Ok(())
    }

    /// Create a review result record for a single card review
    #[allow(clippy::too_many_arguments)]
    pub async fn create_review_result(
        &self,
        id: &str,
        collection_id: &str,
        session_id: Option<&str>,
        item_id: &str,
        rating: i32,
        time_taken: i32,
        new_due_date: &chrono::DateTime<chrono::Utc>,
        new_interval: f64,
        new_ease_factor: f64,
    ) -> Result<()> {
        self.create_review_result_with_arena(
            id,
            collection_id,
            session_id,
            item_id,
            rating,
            time_taken,
            new_due_date,
            new_interval,
            new_ease_factor,
            None,
        )
        .await
    }

    /// Atomically persist a standard (non-Arena) review, scheduling update, and sync journal rows.
    #[allow(clippy::too_many_arguments)]
    pub async fn commit_standard_review(
        &self,
        item: &LearningItem,
        review_result_id: &str,
        session_id: Option<&str>,
        rating: i32,
        time_taken: i32,
        reviewed_at: chrono::DateTime<chrono::Utc>,
    ) -> Result<()> {
        let state_str = format!("{:?}", item.state).to_lowercase();
        let tags_json = serde_json::to_string(&item.tags)?;
        let interaction_metadata_json = item
            .interaction_metadata
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;
        let (stability, difficulty, stability_fast) =
            Self::memory_state_columns(&item.memory_state);
        let reviewed_at_ms = reviewed_at.timestamp_millis();

        let mut tx = self.pool.begin().await?;
        let device_id = crate::sync::device::ensure_device_id(&mut tx).await?;
        let post_item_json = serde_json::to_string(item).map_err(|e| {
            PlethoraError::Internal(format!("Review schedule snapshot encode failed: {e}"))
        })?;

        sqlx::query(
            r#"
            INSERT INTO review_results (
                id, collection_id, session_id, item_id, rating, time_taken,
                new_due_date, new_interval, new_ease_factor, timestamp,
                device_id, reviewed_at_ms, sync_post_item_json
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
            "#,
        )
        .bind(review_result_id)
        .bind(&item.collection_id)
        .bind(session_id)
        .bind(&item.id)
        .bind(rating)
        .bind(time_taken)
        .bind(item.due_date)
        .bind(item.interval)
        .bind(item.ease_factor)
        .bind(reviewed_at)
        .bind(&device_id)
        .bind(reviewed_at_ms)
        .bind(&post_item_json)
        .execute(&mut *tx)
        .await?;

        sqlx::query(
            r#"
            UPDATE learning_items SET
                due_date = ?1, interval = ?2, ease_factor = ?3,
                state = ?4, review_count = ?5, lapses = ?6,
                last_review_date = ?7, date_modified = ?8,
                memory_state_stability = ?9, memory_state_difficulty = ?10,
                memory_state_stability_fast = ?11,
                interaction_metadata = ?12, algorithm_type = ?13, algorithm_state = ?14,
                updated_at = COALESCE(?15, updated_at), tags = ?16, difficulty = ?17,
                first_reviewed_at = COALESCE(first_reviewed_at, ?18)
            WHERE id = ?19
            "#,
        )
        .bind(item.due_date)
        .bind(item.interval)
        .bind(item.ease_factor)
        .bind(&state_str)
        .bind(item.review_count)
        .bind(item.lapses)
        .bind(item.last_review_date)
        .bind(item.date_modified)
        .bind(stability)
        .bind(difficulty)
        .bind(stability_fast)
        .bind(&interaction_metadata_json)
        .bind(&item.algorithm_type)
        .bind(&item.algorithm_state)
        .bind(&item.updated_at)
        .bind(&tags_json)
        .bind(item.difficulty)
        .bind(item.first_reviewed_at)
        .bind(&item.id)
        .execute(&mut *tx)
        .await?;

        let review_payload = payload::review_result_payload_with_item(
            review_result_id,
            &item.id,
            &item.collection_id,
            rating,
            time_taken,
            &item.due_date,
            item.interval,
            item.ease_factor,
            reviewed_at_ms,
            &device_id,
            session_id,
            Some(item),
        )
        .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::ReviewResult,
            review_result_id,
            SyncOperation::AppendEvent,
            None,
            review_payload,
        )
        .await?;

        let review_clock = format!("{reviewed_at_ms}:0");
        crate::sync::full_state::record_field_groups(
            &mut tx,
            "learning_item",
            &item.id,
            &review_clock,
            &device_id,
            &["schedule".to_string()],
        )
        .await?;

        let learning_event_input = crate::models::learning_event::AppendLearningEventInput {
            idempotency_key: format!("review_committed:{}", review_result_id),
            event_type: crate::models::learning_event::LearningEventType::ReviewCommitted,
            actor: Some("user".to_string()),
            surface: "review".to_string(),
            session_id: session_id.map(|s| s.to_string()),
            goal_id: None,
            entity_kind: "learning_item".to_string(),
            entity_id: item.id.clone(),
            document_id: item.document_id.clone(),
            is_local_only: None,
            is_ai_excluded: None,
            payload: serde_json::json!({
                "reviewResultId": review_result_id,
                "rating": rating,
                "timeTaken": time_taken,
                "newDueDate": item.due_date.to_rfc3339(),
                "newInterval": item.interval,
                "newEaseFactor": item.ease_factor,
                "algorithmType": item.algorithm_type,
                "state": state_str,
            }),
            occurred_at: Some(reviewed_at.to_rfc3339()),
            retracts_event_id: None,
        };
        crate::database::LearningEventRepository::append_learning_event_tx(
            &mut tx,
            &learning_event_input,
        )
        .await?;

        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    /// Create a review result with optional Algorithm Arena decision provenance.
    /// Legacy/direct reviews use `None` and remain byte-for-byte compatible.
    #[allow(clippy::too_many_arguments)]
    pub async fn create_review_result_with_arena(
        &self,
        id: &str,
        collection_id: &str,
        session_id: Option<&str>,
        item_id: &str,
        rating: i32,
        time_taken: i32,
        new_due_date: &chrono::DateTime<chrono::Utc>,
        new_interval: f64,
        new_ease_factor: f64,
        arena: Option<&ArenaReviewProvenance<'_>>,
    ) -> Result<()> {
        let now = Utc::now();
        sqlx::query(
            r#"
            INSERT INTO review_results (
                id, collection_id, session_id, item_id, rating, time_taken,
                new_due_date, new_interval, new_ease_factor, timestamp,
                schedule_source, schedule_model_id, arena_commit_id,
                arena_recommended_interval, arena_decision_time_ms, arena_snapshot
            )
            VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
                ?11, ?12, ?13, ?14, ?15, ?16
            )
            "#,
        )
        .bind(id)
        .bind(collection_id)
        .bind(session_id)
        .bind(item_id)
        .bind(rating)
        .bind(time_taken)
        .bind(new_due_date)
        .bind(new_interval)
        .bind(new_ease_factor)
        .bind(now)
        .bind(arena.map(|value| value.schedule_source))
        .bind(arena.and_then(|value| value.schedule_model_id))
        .bind(arena.map(|value| value.arena_commit_id))
        .bind(arena.map(|value| value.recommended_interval))
        .bind(arena.map(|value| value.decision_time_ms as i64))
        .bind(arena.map(|value| value.snapshot))
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    pub async fn get_review_item_by_arena_commit_id(
        &self,
        arena_commit_id: &str,
    ) -> Result<Option<String>> {
        Ok(sqlx::query_scalar::<_, String>(
            "SELECT item_id FROM review_results WHERE arena_commit_id = ?1 LIMIT 1",
        )
        .bind(arena_commit_id)
        .fetch_optional(&self.pool)
        .await?)
    }

    /// Reconcile the append-only event and collection-wide learning side
    /// effects when the user immediately undoes an Arena review.
    /// Reconcile the append-only event and collection-wide learning side
    /// effects when the user immediately undoes an Arena review.
    pub async fn undo_arena_review_by_commit_id(&self, arena_commit_id: &str) -> Result<bool> {
        #[derive(serde::Deserialize)]
        struct UndoCollection {
            m2_optimizer: crate::algorithms::precision::model2::ClassicM2Optimizer,
            m3_matrices: crate::algorithms::precision::model3::M3MatrixState,
            arena: crate::algorithms::precision::arena::ArenaState,
        }
        #[derive(serde::Deserialize)]
        struct UndoSnapshot {
            grade: i32,
            #[serde(default)]
            prior_item_state: String,
            #[serde(default)]
            undo_collection: Option<UndoCollection>,
        }

        let mut tx = self.pool.begin().await?;
        let row = sqlx::query(
            "SELECT arena_snapshot, session_id, timestamp, time_taken
             FROM review_results WHERE arena_commit_id = ?1 LIMIT 1",
        )
        .bind(arena_commit_id)
        .fetch_optional(&mut *tx)
        .await?;
        let Some(row) = row else {
            tx.rollback().await?;
            return Ok(false);
        };

        let snapshot_json: Option<String> = row.try_get("arena_snapshot").ok();
        let snapshot = snapshot_json
            .as_deref()
            .and_then(|json| serde_json::from_str::<UndoSnapshot>(json).ok());
        let session_id: Option<String> = row.try_get("session_id").ok().flatten();
        let timestamp: chrono::DateTime<Utc> = row.try_get("timestamp")?;
        let time_taken: i32 = row.try_get("time_taken")?;

        if let Some(collection) = snapshot
            .as_ref()
            .and_then(|value| value.undo_collection.as_ref())
        {
            let now_text = Utc::now().to_rfc3339();
            sqlx::query(
                "INSERT INTO arena_m2_optimizer (id, optimizer_state, date_modified)
                 VALUES ('global', ?1, ?2)
                 ON CONFLICT(id) DO UPDATE SET optimizer_state = excluded.optimizer_state, date_modified = excluded.date_modified",
            )
            .bind(serde_json::to_vec(&collection.m2_optimizer)?)
            .bind(&now_text)
            .execute(&mut *tx)
            .await?;
            sqlx::query(
                "INSERT INTO arena_m3_matrices
                 (id, outcome_count, outcome_success, smoothing_count, smoothing_value,
                  lapse_observed, lapse_remembered, first_stage_observed, first_stage_remembered, date_modified)
                 VALUES ('global', ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
                 ON CONFLICT(id) DO UPDATE SET
                    outcome_count = excluded.outcome_count,
                    outcome_success = excluded.outcome_success,
                    smoothing_count = excluded.smoothing_count,
                    smoothing_value = excluded.smoothing_value,
                    lapse_observed = excluded.lapse_observed,
                    lapse_remembered = excluded.lapse_remembered,
                    first_stage_observed = excluded.first_stage_observed,
                    first_stage_remembered = excluded.first_stage_remembered,
                    date_modified = excluded.date_modified",
            )
            .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.outcome_count))
            .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.outcome_success))
            .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.smoothing_count))
            .bind(Self::f64_slice_to_bytes(&collection.m3_matrices.smoothing_value))
            .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.lapse_observed))
            .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.lapse_remembered))
            .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.first_stage_observed))
            .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.first_stage_remembered))
            .bind(&now_text)
            .execute(&mut *tx)
            .await?;
            sqlx::query(
                "INSERT INTO arena_state (id, state, date_modified)
                 VALUES ('global', ?1, ?2)
                 ON CONFLICT(id) DO UPDATE SET state = excluded.state, date_modified = excluded.date_modified",
            )
            .bind(serde_json::to_string(&collection.arena)?)
            .bind(&now_text)
            .execute(&mut *tx)
            .await?;
        }

        let grade = snapshot.as_ref().map(|value| value.grade).unwrap_or(0);
        let prior_state = snapshot
            .as_ref()
            .map(|value| value.prior_item_state.as_str())
            .unwrap_or("");
        let (new_cards, learning_cards, review_cards) = match prior_state {
            "new" => (1, 0, 0),
            "learning" | "relearning" => (0, 1, 0),
            "review" => (0, 0, 1),
            _ => (0, 0, 0),
        };
        let statistics_date = timestamp.format("%Y-%m-%d").to_string();
        sqlx::query(
            "UPDATE study_statistics SET
                cards_reviewed = MAX(0, cards_reviewed - 1),
                correct_reviews = MAX(0, correct_reviews - ?1),
                total_study_time = MAX(0, total_study_time - ?2),
                new_cards = MAX(0, new_cards - ?3),
                learning_cards = MAX(0, learning_cards - ?4),
                review_cards = MAX(0, review_cards - ?5)
             WHERE date = ?6",
        )
        .bind(if grade >= 3 { 1 } else { 0 })
        .bind(time_taken)
        .bind(new_cards)
        .bind(learning_cards)
        .bind(review_cards)
        .bind(&statistics_date)
        .execute(&mut *tx)
        .await?;
        if let Some(session_id) = session_id.as_deref() {
            sqlx::query(
                "UPDATE review_sessions SET
                    items_reviewed = MAX(0, items_reviewed - 1),
                    correct_answers = MAX(0, correct_answers - ?1),
                    total_time = MAX(0, total_time - ?2)
                 WHERE id = ?3",
            )
            .bind(if grade >= 3 { 1 } else { 0 })
            .bind(time_taken)
            .bind(session_id)
            .execute(&mut *tx)
            .await?;
        }
        sqlx::query("DELETE FROM review_results WHERE arena_commit_id = ?1")
            .bind(arena_commit_id)
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        Ok(true)
    }

    pub async fn load_precision_collection_in_transaction(
        tx: &mut sqlx::Transaction<'_, Sqlite>,
    ) -> Result<crate::algorithms::precision::PrecisionCollectionState> {
        use crate::algorithms::precision::model3::{LAPSE_CELLS, OUTCOME_CELLS};
        use crate::algorithms::precision::{
            arena::ArenaState, model3::M3MatrixState, PrecisionCollectionState,
        };
        const FIRST_STAGE_DIM: usize = 36;

        let m2_optimizer = sqlx::query_scalar::<_, Vec<u8>>(
            "SELECT optimizer_state FROM arena_m2_optimizer WHERE id = 'global'",
        )
        .fetch_optional(&mut **tx)
        .await?
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_else(crate::algorithms::precision::model2::ClassicM2Optimizer::fresh);

        let m3_row: Option<(
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
        )> = sqlx::query_as(
            "SELECT outcome_count, outcome_success, smoothing_count, smoothing_value,
                    lapse_observed, lapse_remembered, first_stage_observed, first_stage_remembered
             FROM arena_m3_matrices WHERE id = 'global'",
        )
        .fetch_optional(&mut **tx)
        .await?;
        let m3_matrices = m3_row
            .map(|(oc, os, sc, sv, lo, lr, fso, fsr)| M3MatrixState {
                outcome_count: Self::bytes_to_u32_vec(&oc, OUTCOME_CELLS),
                outcome_success: Self::bytes_to_u32_vec(&os, OUTCOME_CELLS),
                smoothing_count: Self::bytes_to_u32_vec(&sc, OUTCOME_CELLS),
                smoothing_value: Self::bytes_to_f64_vec(&sv, OUTCOME_CELLS),
                lapse_observed: Self::bytes_to_u32_vec(&lo, LAPSE_CELLS),
                lapse_remembered: Self::bytes_to_u32_vec(&lr, LAPSE_CELLS),
                first_stage_observed: Self::bytes_to_u32_vec(&fso, FIRST_STAGE_DIM),
                first_stage_remembered: Self::bytes_to_u32_vec(&fsr, FIRST_STAGE_DIM),
            })
            .unwrap_or_default();

        let arena =
            sqlx::query_scalar::<_, String>("SELECT state FROM arena_state WHERE id = 'global'")
                .fetch_optional(&mut **tx)
                .await?
                .and_then(|json| serde_json::from_str::<ArenaState>(&json).ok())
                .unwrap_or_default()
                .sanitized();

        let fsrs_params = sqlx::query_scalar::<_, String>(
            "SELECT params FROM arena_model_params WHERE id = 'fsrs'",
        )
        .fetch_optional(&mut **tx)
        .await?
        .and_then(|json| serde_json::from_str::<Vec<f32>>(&json).ok())
        .filter(|params| !params.is_empty() && params.iter().all(|value| value.is_finite()));
        let m4_params = sqlx::query_scalar::<_, String>(
            "SELECT params FROM arena_model_params WHERE id = 'm4'",
        )
        .fetch_optional(&mut **tx)
        .await?
        .and_then(|json| serde_json::from_str::<Vec<f64>>(&json).ok())
        .filter(|params| params.len() == 35 && params.iter().all(|value| value.is_finite()));

        Ok(PrecisionCollectionState {
            m2_optimizer,
            m3_matrices,
            arena,
            fsrs_params,
            m4_params,
        })
    }

    /// Commit an Algorithm Arena review as one SQLite unit. The review row is
    /// inserted first to acquire SQLite's write reservation; item and Arena
    /// revisions are then rechecked under that reservation before any durable
    /// scheduler state is replaced. Any error rolls every write back.
    #[allow(clippy::too_many_arguments)]
    pub async fn commit_precision_arena_review(
        &self,
        item: &LearningItem,
        collection: &crate::algorithms::precision::PrecisionCollectionState,
        review_result_id: &str,
        session_id: Option<&str>,
        rating: i32,
        time_taken: i32,
        provenance: &ArenaReviewProvenance<'_>,
        expected_item_revision: &str,
        expected_arena_revision: &str,
        statistics_date: &str,
        correct_reviews: i32,
        new_cards: i32,
        learning_cards: i32,
        review_cards: i32,
    ) -> Result<bool> {
        let mut tx = self.pool.begin().await?;
        let device_id = crate::sync::device::ensure_device_id(&mut tx).await?;
        let reviewed_at = Utc::now();
        let reviewed_at_ms = reviewed_at.timestamp_millis();
        let post_item_json = serde_json::to_string(item).map_err(|e| {
            PlethoraError::Internal(format!("Review schedule snapshot encode failed: {e}"))
        })?;

        if let Some(existing_item_id) = sqlx::query_scalar::<_, String>(
            "SELECT item_id FROM review_results WHERE arena_commit_id = ?1 LIMIT 1",
        )
        .bind(provenance.arena_commit_id)
        .fetch_optional(&mut *tx)
        .await?
        {
            tx.rollback().await?;
            if existing_item_id == item.id {
                return Ok(false);
            }
            return Err(PlethoraError::ArenaAlreadyCommitted(
                "commit_id belongs to another learning item".to_string(),
            ));
        }

        let inserted = sqlx::query(
            r#"
            INSERT INTO review_results (
                id, collection_id, session_id, item_id, rating, time_taken,
                new_due_date, new_interval, new_ease_factor, timestamp,
                schedule_source, schedule_model_id, arena_commit_id,
                arena_recommended_interval, arena_decision_time_ms, arena_snapshot,
                device_id, reviewed_at_ms, sync_post_item_json
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
                ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19
            )
            "#,
        )
        .bind(review_result_id)
        .bind(&item.collection_id)
        .bind(session_id)
        .bind(&item.id)
        .bind(rating)
        .bind(time_taken)
        .bind(item.due_date)
        .bind(item.interval)
        .bind(item.ease_factor)
        .bind(reviewed_at)
        .bind(provenance.schedule_source)
        .bind(provenance.schedule_model_id)
        .bind(provenance.arena_commit_id)
        .bind(provenance.recommended_interval)
        .bind(provenance.decision_time_ms as i64)
        .bind(provenance.snapshot)
        .bind(&device_id)
        .bind(reviewed_at_ms)
        .bind(&post_item_json)
        .execute(&mut *tx)
        .await;
        if let Err(error) = inserted {
            let duplicate = error
                .as_database_error()
                .is_some_and(|database_error| database_error.is_unique_violation());
            tx.rollback().await?;
            if duplicate {
                return Ok(false);
            }
            return Err(error.into());
        }

        let current_item_row = sqlx::query("SELECT * FROM learning_items WHERE id = ?1 LIMIT 1")
            .bind(&item.id)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(|| PlethoraError::NotFound(format!("Learning item {}", item.id)))?;
        let current_item = Self::row_to_learning_item(&current_item_row)?;
        let current_item_revision =
            crate::commands::review::precision_item_revision(&current_item)?;
        if current_item_revision != expected_item_revision {
            tx.rollback().await?;
            return Err(PlethoraError::ArenaPreviewStale(
                "the card changed before the Arena decision was committed".to_string(),
            ));
        }

        let current_collection = Self::load_precision_collection_in_transaction(&mut tx).await?;
        let current_arena_revision = crate::commands::review::arena_revision(&current_collection)?;
        if current_arena_revision != expected_arena_revision {
            tx.rollback().await?;
            return Err(PlethoraError::ArenaPreviewStale(
                "the Algorithm Arena changed before the decision was committed".to_string(),
            ));
        }

        let state_str = format!("{:?}", item.state).to_lowercase();
        let tags_json = serde_json::to_string(&item.tags)?;
        let interaction_metadata_json = item
            .interaction_metadata
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;
        let (stability, memory_difficulty, stability_fast) =
            Self::memory_state_columns(&item.memory_state);
        sqlx::query(
            r#"
            UPDATE learning_items SET
                due_date = ?1, interval = ?2, ease_factor = ?3,
                state = ?4, review_count = ?5, lapses = ?6,
                last_review_date = ?7, date_modified = ?8,
                memory_state_stability = ?9, memory_state_difficulty = ?10,
                memory_state_stability_fast = ?11,
                interaction_metadata = ?12, algorithm_type = ?13, algorithm_state = ?14,
                updated_at = COALESCE(?15, updated_at), tags = ?16, difficulty = ?17
            WHERE id = ?18
            "#,
        )
        .bind(item.due_date)
        .bind(item.interval)
        .bind(item.ease_factor)
        .bind(&state_str)
        .bind(item.review_count)
        .bind(item.lapses)
        .bind(item.last_review_date)
        .bind(item.date_modified)
        .bind(stability)
        .bind(memory_difficulty)
        .bind(stability_fast)
        .bind(&interaction_metadata_json)
        .bind(&item.algorithm_type)
        .bind(&item.algorithm_state)
        .bind(&item.updated_at)
        .bind(&tags_json)
        .bind(item.difficulty)
        .bind(&item.id)
        .execute(&mut *tx)
        .await?;

        let now_text = Utc::now().to_rfc3339();
        let m2_bytes = serde_json::to_vec(&collection.m2_optimizer)?;
        sqlx::query(
            "INSERT INTO arena_m2_optimizer (id, optimizer_state, date_modified)
             VALUES ('global', ?1, ?2)
             ON CONFLICT(id) DO UPDATE SET optimizer_state = excluded.optimizer_state, date_modified = excluded.date_modified",
        )
        .bind(m2_bytes)
        .bind(&now_text)
        .execute(&mut *tx)
        .await?;
        sqlx::query(
            "INSERT INTO arena_m3_matrices
             (id, outcome_count, outcome_success, smoothing_count, smoothing_value,
              lapse_observed, lapse_remembered, first_stage_observed, first_stage_remembered, date_modified)
             VALUES ('global', ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET
                outcome_count = excluded.outcome_count,
                outcome_success = excluded.outcome_success,
                smoothing_count = excluded.smoothing_count,
                smoothing_value = excluded.smoothing_value,
                lapse_observed = excluded.lapse_observed,
                lapse_remembered = excluded.lapse_remembered,
                first_stage_observed = excluded.first_stage_observed,
                first_stage_remembered = excluded.first_stage_remembered,
                date_modified = excluded.date_modified",
        )
        .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.outcome_count))
        .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.outcome_success))
        .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.smoothing_count))
        .bind(Self::f64_slice_to_bytes(&collection.m3_matrices.smoothing_value))
        .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.lapse_observed))
        .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.lapse_remembered))
        .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.first_stage_observed))
        .bind(Self::u32_slice_to_bytes(&collection.m3_matrices.first_stage_remembered))
        .bind(&now_text)
        .execute(&mut *tx)
        .await?;
        let arena_json = serde_json::to_string(&collection.arena)?;
        sqlx::query(
            "INSERT INTO arena_state (id, state, date_modified)
             VALUES ('global', ?1, ?2)
             ON CONFLICT(id) DO UPDATE SET state = excluded.state, date_modified = excluded.date_modified",
        )
        .bind(arena_json)
        .bind(&now_text)
        .execute(&mut *tx)
        .await?;

        sqlx::query(
            r#"
            INSERT INTO study_statistics (
                id, date, cards_reviewed, correct_reviews, total_study_time,
                new_cards, learning_cards, review_cards
            ) VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7)
            ON CONFLICT(date) DO UPDATE SET
                cards_reviewed = cards_reviewed + 1,
                correct_reviews = correct_reviews + excluded.correct_reviews,
                total_study_time = total_study_time + excluded.total_study_time,
                new_cards = new_cards + excluded.new_cards,
                learning_cards = learning_cards + excluded.learning_cards,
                review_cards = review_cards + excluded.review_cards
            "#,
        )
        .bind(format!("stat-{}", statistics_date))
        .bind(statistics_date)
        .bind(correct_reviews)
        .bind(time_taken)
        .bind(new_cards)
        .bind(learning_cards)
        .bind(review_cards)
        .execute(&mut *tx)
        .await?;

        if let Some(session_id) = session_id {
            sqlx::query(
                "UPDATE review_sessions SET
                    items_reviewed = items_reviewed + 1,
                    correct_answers = correct_answers + ?1,
                    total_time = total_time + ?2
                 WHERE id = ?3",
            )
            .bind(correct_reviews)
            .bind(time_taken)
            .bind(session_id)
            .execute(&mut *tx)
            .await?;
        }

        let review_payload = payload::review_result_payload_with_item(
            review_result_id,
            &item.id,
            &item.collection_id,
            rating,
            time_taken,
            &item.due_date,
            item.interval,
            item.ease_factor,
            reviewed_at_ms,
            &device_id,
            session_id,
            Some(item),
        )
        .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::ReviewResult,
            review_result_id,
            SyncOperation::AppendEvent,
            None,
            review_payload,
        )
        .await?;

        let review_clock = format!("{reviewed_at_ms}:0");
        crate::sync::full_state::record_field_groups(
            &mut tx,
            "learning_item",
            &item.id,
            &review_clock,
            &device_id,
            &["schedule".to_string()],
        )
        .await?;

        let learning_event_input = crate::models::learning_event::AppendLearningEventInput {
            idempotency_key: format!("review_committed:{}", review_result_id),
            event_type: crate::models::learning_event::LearningEventType::ReviewCommitted,
            actor: Some("user".to_string()),
            surface: "review".to_string(),
            session_id: session_id.map(|s| s.to_string()),
            goal_id: None,
            entity_kind: "learning_item".to_string(),
            entity_id: item.id.clone(),
            document_id: item.document_id.clone(),
            is_local_only: None,
            is_ai_excluded: None,
            payload: serde_json::json!({
                "reviewResultId": review_result_id,
                "rating": rating,
                "timeTaken": time_taken,
                "newDueDate": item.due_date.to_rfc3339(),
                "newInterval": item.interval,
                "newEaseFactor": item.ease_factor,
                "algorithmType": item.algorithm_type,
                "state": state_str,
                "arenaCommitId": provenance.arena_commit_id,
            }),
            occurred_at: Some(reviewed_at.to_rfc3339()),
            retracts_event_id: None,
        };
        crate::database::LearningEventRepository::append_learning_event_tx(
            &mut tx,
            &learning_event_input,
        )
        .await?;

        tx.commit().await?;
        notify_after_commit();
        Ok(true)
    }

    /// Batch-insert review log entries (used for Anki revlog import).
    ///
    /// Inserts all entries in a single transaction using chunked multi-row
    /// `INSERT` statements instead of one round-trip per row. The chunk size
    /// is derived from SQLite's bind limit: each row binds 11 columns, and the
    /// default `SQLITE_MAX_VARIABLE_NUMBER` is 999, so up to `90` rows
    /// (`999 / 11`) fit per statement. We use 90 to stay safely under the limit.
    pub async fn batch_insert_review_log(
        &self,
        entries: &[crate::anki::AnkiRevLogEntry],
        item_id: &str,
    ) -> Result<()> {
        if entries.is_empty() {
            return Ok(());
        }

        // 11 columns per row -> floor(999 / 11) = 90 rows per statement.
        const COLS_PER_ROW: usize = 11;
        const CHUNK_SIZE: usize = 999 / COLS_PER_ROW;

        let mut tx = self.pool().begin().await?;

        for chunk in entries.chunks(CHUNK_SIZE) {
            let mut builder: sqlx::QueryBuilder<Sqlite> = sqlx::QueryBuilder::new(
                r#"INSERT INTO review_log (
                    id, item_id, rating, interval_days, last_interval_days,
                    ease_factor, time_ms, review_type, source, anki_revlog_id, timestamp
                ) "#,
            );
            builder.push_values(chunk.iter(), |mut b, entry| {
                let id = uuid::Uuid::new_v4().to_string();
                // revlog id is a millisecond timestamp
                let timestamp =
                    chrono::DateTime::from_timestamp_millis(entry.id).unwrap_or_else(Utc::now);
                let interval_days = if entry.ivl < 0 {
                    // Negative intervals are in seconds
                    entry.ivl as f64 / 86400.0
                } else {
                    entry.ivl as f64
                };
                let last_interval_days = if entry.last_ivl < 0 {
                    Some(entry.last_ivl as f64 / 86400.0)
                } else {
                    Some(entry.last_ivl as f64)
                };
                let ease_factor = entry.factor as f64 / 1000.0;

                b.push_bind(id)
                    .push_bind(item_id)
                    .push_bind(entry.ease)
                    .push_bind(interval_days)
                    .push_bind(last_interval_days)
                    .push_bind(ease_factor)
                    .push_bind(entry.time_ms)
                    .push_bind(entry.rev_type)
                    .push_bind("anki-import")
                    .push_bind(entry.id)
                    .push_bind(timestamp);
            });
            builder.build().execute(&mut *tx).await?;
        }

        tx.commit().await?;
        Ok(())
    }

    /// Get review log entries for a specific learning item
    pub async fn get_review_log_for_item(
        &self,
        item_id: &str,
    ) -> Result<Vec<crate::anki::ReviewLogRow>> {
        let rows = sqlx::query(
            r#"
            SELECT id, item_id, rating, interval_days, last_interval_days,
                   ease_factor, time_ms, review_type, source, anki_revlog_id, timestamp
            FROM review_log WHERE item_id = ?1 ORDER BY timestamp
            "#,
        )
        .bind(item_id)
        .fetch_all(&self.pool)
        .await?;

        let mut entries = Vec::new();
        for row in rows {
            entries.push(crate::anki::ReviewLogRow {
                id: row.try_get("id")?,
                item_id: row.try_get("item_id")?,
                rating: row.try_get("rating")?,
                interval_days: row.try_get("interval_days")?,
                last_interval_days: row.try_get("last_interval_days")?,
                ease_factor: row.try_get("ease_factor")?,
                time_ms: row.try_get("time_ms")?,
                review_type: row.try_get("review_type")?,
                anki_revlog_id: row.try_get("anki_revlog_id")?,
                timestamp: row.try_get("timestamp")?,
            });
        }
        Ok(entries)
    }

    /// Get review log entries for multiple learning items
    pub async fn get_review_log_for_items(
        &self,
        item_ids: &[String],
    ) -> Result<Vec<crate::anki::ReviewLogRow>> {
        if item_ids.is_empty() {
            return Ok(Vec::new());
        }
        // SQLite has a limit on bind params, so batch in groups of 500
        let mut entries = Vec::new();
        for chunk in item_ids.chunks(500) {
            let placeholders: Vec<String> = chunk
                .iter()
                .enumerate()
                .map(|(i, _)| format!("?{}", i + 1))
                .collect();
            let query = format!(
                r#"
                SELECT id, item_id, rating, interval_days, last_interval_days,
                       ease_factor, time_ms, review_type, source, anki_revlog_id, timestamp
                FROM review_log WHERE item_id IN ({}) ORDER BY timestamp
                "#,
                placeholders.join(",")
            );
            let mut query = sqlx::query(&query);
            for id in chunk {
                query = query.bind(id);
            }
            let rows = query.fetch_all(&self.pool).await?;
            for row in rows {
                entries.push(crate::anki::ReviewLogRow {
                    id: row.try_get("id")?,
                    item_id: row.try_get("item_id")?,
                    rating: row.try_get("rating")?,
                    interval_days: row.try_get("interval_days")?,
                    last_interval_days: row.try_get("last_interval_days")?,
                    ease_factor: row.try_get("ease_factor")?,
                    time_ms: row.try_get("time_ms")?,
                    review_type: row.try_get("review_type")?,
                    anki_revlog_id: row.try_get("anki_revlog_id")?,
                    timestamp: row.try_get("timestamp")?,
                });
            }
        }
        Ok(entries)
    }

    /// Get or create study statistics for a specific date
    pub async fn get_study_statistics(&self, date: &str) -> Result<Option<StudyStatsRow>> {
        let row =
            sqlx::query_as::<_, StudyStatsRow>("SELECT * FROM study_statistics WHERE date = ?1")
                .bind(date)
                .fetch_optional(&self.pool)
                .await?;

        Ok(row)
    }

    /// Create study statistics for a specific date
    pub async fn create_study_statistics(&self, date: &str) -> Result<()> {
        sqlx::query(
            r#"
            INSERT INTO study_statistics (id, date, cards_reviewed, correct_reviews, total_study_time, new_cards, learning_cards, review_cards)
            VALUES (?1, ?2, 0, 0, 0, 0, 0, 0)
            "#,
        )
        .bind(uuid::Uuid::new_v4().to_string())
        .bind(date)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Update study statistics for a specific date
    #[allow(clippy::too_many_arguments)]
    pub async fn update_study_statistics(
        &self,
        date: &str,
        cards_reviewed: i32,
        correct_reviews: i32,
        study_time: i32,
        new_cards: i32,
        learning_cards: i32,
        review_cards: i32,
    ) -> Result<()> {
        // First try to get existing stats
        let existing = self.get_study_statistics(date).await?;

        if existing.is_some() {
            sqlx::query(
                r#"
                UPDATE study_statistics SET
                    cards_reviewed = cards_reviewed + ?1,
                    correct_reviews = correct_reviews + ?2,
                    total_study_time = total_study_time + ?3,
                    new_cards = new_cards + ?4,
                    learning_cards = learning_cards + ?5,
                    review_cards = review_cards + ?6
                WHERE date = ?7
                "#,
            )
            .bind(cards_reviewed)
            .bind(correct_reviews)
            .bind(study_time)
            .bind(new_cards)
            .bind(learning_cards)
            .bind(review_cards)
            .bind(date)
            .execute(&self.pool)
            .await?;
        } else {
            self.create_study_statistics(date).await?;
            sqlx::query(
                r#"
                UPDATE study_statistics SET
                    cards_reviewed = cards_reviewed + ?1,
                    correct_reviews = correct_reviews + ?2,
                    total_study_time = total_study_time + ?3,
                    new_cards = new_cards + ?4,
                    learning_cards = learning_cards + ?5,
                    review_cards = review_cards + ?6
                WHERE date = ?7
                "#,
            )
            .bind(cards_reviewed)
            .bind(correct_reviews)
            .bind(study_time)
            .bind(new_cards)
            .bind(learning_cards)
            .bind(review_cards)
            .bind(date)
            .execute(&self.pool)
            .await?;
        }

        Ok(())
    }

    pub async fn get_youtube_transcript_by_video_id(
        &self,
        video_id: &str,
    ) -> Result<Option<(String, String)>> {
        let row = sqlx::query(
            "SELECT transcript, segments_json FROM youtube_transcripts WHERE video_id = ?1 LIMIT 1",
        )
        .bind(video_id)
        .fetch_optional(&self.pool)
        .await?;

        Ok(row.map(|row| {
            let transcript: String = row.get("transcript");
            let segments_json: String = row.get("segments_json");
            (transcript, segments_json)
        }))
    }

    /// Same as [`Self::get_youtube_transcript_by_video_id`] but also returns the
    /// `word_timings_version` of the cached row so callers can decide whether the
    /// blob predates per-word timings and must be re-fetched.
    pub async fn get_youtube_transcript_by_video_id_with_version(
        &self,
        video_id: &str,
    ) -> Result<Option<(String, String, i32)>> {
        let row = sqlx::query(
            "SELECT transcript, segments_json, word_timings_version FROM youtube_transcripts WHERE video_id = ?1 LIMIT 1",
        )
        .bind(video_id)
        .fetch_optional(&self.pool)
        .await?;

        Ok(row.map(|row| {
            let transcript: String = row.get("transcript");
            let segments_json: String = row.get("segments_json");
            let word_timings_version: i32 = row.get("word_timings_version");
            (transcript, segments_json, word_timings_version)
        }))
    }

    pub async fn get_youtube_transcript_by_document_id(
        &self,
        document_id: &str,
    ) -> Result<Option<(String, String)>> {
        let row = sqlx::query(
            "SELECT transcript, segments_json FROM youtube_transcripts WHERE document_id = ?1 LIMIT 1",
        )
        .bind(document_id)
        .fetch_optional(&self.pool)
        .await?;

        Ok(row.map(|row| {
            let transcript: String = row.get("transcript");
            let segments_json: String = row.get("segments_json");
            (transcript, segments_json)
        }))
    }

    pub async fn upsert_youtube_transcript(
        &self,
        document_id: Option<&str>,
        video_id: &str,
        transcript: &str,
        segments_json: &str,
        word_timings_version: i32,
    ) -> Result<()> {
        let now = Utc::now();
        let id = uuid::Uuid::new_v4().to_string();

        sqlx::query(
            r#"
            INSERT INTO youtube_transcripts (
                id, document_id, video_id, transcript, segments_json, date_created, date_modified,
                word_timings_version
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            ON CONFLICT(video_id) DO UPDATE SET
                document_id = COALESCE(excluded.document_id, youtube_transcripts.document_id),
                transcript = excluded.transcript,
                segments_json = excluded.segments_json,
                date_modified = excluded.date_modified,
                word_timings_version = excluded.word_timings_version
            "#,
        )
        .bind(id)
        .bind(document_id)
        .bind(video_id)
        .bind(transcript)
        .bind(segments_json)
        .bind(now)
        .bind(now)
        .bind(word_timings_version)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    pub async fn upsert_embedding(&self, emb: &QueueItemEmbedding) -> Result<()> {
        let mut bytes = Vec::with_capacity(emb.embedding.len() * 4);
        for &val in &emb.embedding {
            bytes.extend_from_slice(&val.to_le_bytes());
        }

        sqlx::query(
            r#"INSERT OR REPLACE INTO queue_item_embeddings (item_id, embedding, content_hash, provider, model, dimension, created_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"#,
        )
        .bind(&emb.item_id)
        .bind(&bytes)
        .bind(&emb.content_hash)
        .bind(&emb.provider)
        .bind(&emb.model)
        .bind(emb.dimension)
        .bind(emb.created_at)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    pub async fn get_embeddings_for_items(
        &self,
        item_ids: &[String],
    ) -> Result<Vec<QueueItemEmbedding>> {
        if item_ids.is_empty() {
            return Ok(Vec::new());
        }
        let placeholders: Vec<String> = item_ids
            .iter()
            .enumerate()
            .map(|(i, _)| format!("?{}", i + 1))
            .collect();
        let sql = format!(
            "SELECT * FROM queue_item_embeddings WHERE item_id IN ({})",
            placeholders.join(", ")
        );
        let mut query = sqlx::query(&sql);
        for id in item_ids {
            query = query.bind(id);
        }
        let rows = query.fetch_all(&self.pool).await?;

        let mut results = Vec::new();
        for row in rows {
            let item_id: String = row.try_get("item_id")?;
            let blob: Vec<u8> = row.try_get("embedding")?;
            let dimension: i32 = row.try_get("dimension")?;
            let embedding = Self::bytes_to_embedding(&blob, dimension as usize);
            results.push(QueueItemEmbedding {
                item_id,
                embedding,
                content_hash: row.try_get("content_hash")?,
                provider: row.try_get("provider")?,
                model: row.try_get("model")?,
                dimension,
                created_at: row.try_get("created_at")?,
            });
        }
        Ok(results)
    }

    /// Returns item IDs from the given list that have stale or missing embeddings
    /// (content hash mismatch or wrong provider/model).
    pub async fn get_stale_embedding_item_ids(
        &self,
        items: &[(String, String)], // (item_id, current_content_hash)
        provider: &str,
        model: &str,
    ) -> Result<Vec<String>> {
        if items.is_empty() {
            return Ok(Vec::new());
        }
        let ids: Vec<&str> = items.iter().map(|(id, _)| id.as_str()).collect();
        let placeholders: Vec<String> = ids
            .iter()
            .enumerate()
            .map(|(i, _)| format!("?{}", i + 1))
            .collect();
        let sql = format!(
            "SELECT item_id, content_hash FROM queue_item_embeddings WHERE item_id IN ({}) AND provider = ?{} AND model = ?{}",
            placeholders.join(", "),
            ids.len() + 1,
            ids.len() + 2
        );
        let mut query = sqlx::query(&sql);
        for id in &ids {
            query = query.bind(*id);
        }
        query = query.bind(provider).bind(model);
        let rows = query.fetch_all(&self.pool).await?;

        let valid_ids: std::collections::HashSet<String> = rows
            .iter()
            .filter_map(|row| {
                let item_id: String = row.try_get("item_id").ok()?;
                let stored_hash: String = row.try_get("content_hash").ok()?;
                let expected_hash = items.iter().find(|(id, _)| id == &item_id)?.1.clone();
                if stored_hash == expected_hash {
                    Some(item_id)
                } else {
                    None
                }
            })
            .collect();

        let stale: Vec<String> = items
            .iter()
            .filter(|(id, _)| !valid_ids.contains(id))
            .map(|(id, _)| id.clone())
            .collect();
        Ok(stale)
    }

    pub async fn count_embeddings(&self) -> Result<i64> {
        let row: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM queue_item_embeddings")
            .fetch_one(&self.pool)
            .await?;
        Ok(row.0)
    }

    // -----------------------------------------------------------------------
    // Algorithm Arena collection-wide state (M2 optimizer + M3 matrices + Arena state + Model params)
    // -----------------------------------------------------------------------

    /// Load the M2 optimizer state (JSON blob). Returns None if not yet initialized.
    pub async fn get_arena_m2_optimizer(&self) -> Result<Option<Vec<u8>>> {
        let row: Option<(Vec<u8>,)> =
            sqlx::query_as("SELECT optimizer_state FROM arena_m2_optimizer WHERE id = 'global'")
                .fetch_optional(&self.pool)
                .await?;
        Ok(row.map(|(state,)| state))
    }

    /// Save the M2 optimizer state (JSON blob).
    pub async fn save_arena_m2_optimizer(&self, state: &[u8]) -> Result<()> {
        let now = chrono::Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO arena_m2_optimizer (id, optimizer_state, date_modified)
             VALUES ('global', ?, ?)
             ON CONFLICT(id) DO UPDATE SET optimizer_state = excluded.optimizer_state, date_modified = excluded.date_modified",
        )
        .bind(state)
        .bind(&now)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Load the M3 matrix state. Returns None if not yet initialized.
    pub async fn get_arena_m3_matrices(
        &self,
    ) -> Result<Option<crate::algorithms::precision::model3::M3MatrixState>> {
        use crate::algorithms::precision::model3::{M3MatrixState, LAPSE_CELLS, OUTCOME_CELLS};
        const FIRST_STAGE_DIM: usize = 36;

        let row: Option<(
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
            Vec<u8>,
        )> = sqlx::query_as(
            "SELECT outcome_count, outcome_success, smoothing_count, smoothing_value,
                    lapse_observed, lapse_remembered, first_stage_observed, first_stage_remembered
             FROM arena_m3_matrices WHERE id = 'global'",
        )
        .fetch_optional(&self.pool)
        .await?;

        if let Some((oc, os_, sc, sv, lo, lr, fso, fsr)) = row {
            let outcome_count = Self::bytes_to_u32_vec(&oc, OUTCOME_CELLS);
            let outcome_success = Self::bytes_to_u32_vec(&os_, OUTCOME_CELLS);
            let smoothing_count = Self::bytes_to_u32_vec(&sc, OUTCOME_CELLS);
            let smoothing_value = Self::bytes_to_f64_vec(&sv, OUTCOME_CELLS);
            let lapse_observed = Self::bytes_to_u32_vec(&lo, LAPSE_CELLS);
            let lapse_remembered = Self::bytes_to_u32_vec(&lr, LAPSE_CELLS);
            let first_stage_observed = Self::bytes_to_u32_vec(&fso, FIRST_STAGE_DIM);
            let first_stage_remembered = Self::bytes_to_u32_vec(&fsr, FIRST_STAGE_DIM);

            Ok(Some(M3MatrixState {
                outcome_count,
                outcome_success,
                smoothing_count,
                smoothing_value,
                lapse_observed,
                lapse_remembered,
                first_stage_observed,
                first_stage_remembered,
            }))
        } else {
            Ok(None)
        }
    }

    /// Save the M3 matrix state.
    pub async fn save_arena_m3_matrices(
        &self,
        state: &crate::algorithms::precision::model3::M3MatrixState,
    ) -> Result<()> {
        let now = chrono::Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO arena_m3_matrices
             (id, outcome_count, outcome_success, smoothing_count, smoothing_value,
              lapse_observed, lapse_remembered, first_stage_observed, first_stage_remembered, date_modified)
             VALUES ('global', ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
                outcome_count = excluded.outcome_count,
                outcome_success = excluded.outcome_success,
                smoothing_count = excluded.smoothing_count,
                smoothing_value = excluded.smoothing_value,
                lapse_observed = excluded.lapse_observed,
                lapse_remembered = excluded.lapse_remembered,
                first_stage_observed = excluded.first_stage_observed,
                first_stage_remembered = excluded.first_stage_remembered,
                date_modified = excluded.date_modified",
        )
        .bind(Self::u32_slice_to_bytes(&state.outcome_count))
        .bind(Self::u32_slice_to_bytes(&state.outcome_success))
        .bind(Self::u32_slice_to_bytes(&state.smoothing_count))
        .bind(Self::f64_slice_to_bytes(&state.smoothing_value))
        .bind(Self::u32_slice_to_bytes(&state.lapse_observed))
        .bind(Self::u32_slice_to_bytes(&state.lapse_remembered))
        .bind(Self::u32_slice_to_bytes(&state.first_stage_observed))
        .bind(Self::u32_slice_to_bytes(&state.first_stage_remembered))
        .bind(&now)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Load the Algorithm Arena state (JSON `ArenaState`).
    pub async fn get_arena_state(&self) -> Result<Option<String>> {
        let row: Option<(String,)> =
            sqlx::query_as("SELECT state FROM arena_state WHERE id = 'global'")
                .fetch_optional(&self.pool)
                .await?;
        Ok(row.map(|(s,)| s))
    }

    /// Save the Algorithm Arena state (JSON `ArenaState`).
    pub async fn save_arena_state(&self, state_json: &str) -> Result<()> {
        let now = chrono::Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO arena_state (id, state, date_modified)
             VALUES ('global', ?, ?)
             ON CONFLICT(id) DO UPDATE SET state = excluded.state, date_modified = excluded.date_modified",
        )
        .bind(state_json)
        .bind(&now)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Load per-user optimized model parameters (`id` = 'fsrs' or 'm4').
    /// Returns the params JSON string.
    pub async fn get_arena_model_params(&self, id: &str) -> Result<Option<String>> {
        let row: Option<(String,)> =
            sqlx::query_as("SELECT params FROM arena_model_params WHERE id = ?")
                .bind(id)
                .fetch_optional(&self.pool)
                .await?;
        Ok(row.map(|(s,)| s))
    }

    /// Save per-user optimized model parameters (`id` = 'fsrs' or 'm4').
    pub async fn save_arena_model_params(
        &self,
        id: &str,
        params_json: &str,
        meta_json: Option<&str>,
    ) -> Result<()> {
        let now = chrono::Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO arena_model_params (id, params, meta, date_modified)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET params = excluded.params, meta = excluded.meta, date_modified = excluded.date_modified",
        )
        .bind(id)
        .bind(params_json)
        .bind(meta_json)
        .bind(&now)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Fetch the full review log for optimizer training:
    /// `(item_id, rating, timestamp)` ordered by item then time.
    pub async fn get_revlog_for_training(&self) -> Result<Vec<(String, i32, String)>> {
        let rows: Vec<(String, i32, String)> = sqlx::query_as(
            "SELECT item_id, rating, timestamp FROM review_results ORDER BY item_id, timestamp",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    fn bytes_to_u32_vec(bytes: &[u8], expected_len: usize) -> Vec<u32> {
        bytes
            .chunks_exact(4)
            .take(expected_len)
            .map(|c| u32::from_le_bytes([c[0], c[1], c[2], c[3]]))
            .collect()
    }

    fn bytes_to_f64_vec(bytes: &[u8], expected_len: usize) -> Vec<f64> {
        bytes
            .chunks_exact(8)
            .take(expected_len)
            .map(|c| f64::from_le_bytes([c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]]))
            .collect()
    }

    fn u32_slice_to_bytes(slice: &[u32]) -> Vec<u8> {
        let mut bytes = Vec::with_capacity(slice.len() * 4);
        for &val in slice {
            bytes.extend_from_slice(&val.to_le_bytes());
        }
        bytes
    }

    fn f64_slice_to_bytes(slice: &[f64]) -> Vec<u8> {
        let mut bytes = Vec::with_capacity(slice.len() * 8);
        for &val in slice {
            bytes.extend_from_slice(&val.to_le_bytes());
        }
        bytes
    }

    fn bytes_to_embedding(bytes: &[u8], dimension: usize) -> Vec<f32> {
        let mut result = Vec::with_capacity(dimension);
        for chunk in bytes.chunks_exact(4).take(dimension) {
            result.push(f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
        }
        result
    }

    // -----------------------------------------------------------------------
    // RSS semantic preferences (OpenSpec: rss-semantic-preference-learning)
    // -----------------------------------------------------------------------

    /// Title lookup for exemplar metadata (empty string when missing).
    pub async fn get_rss_article_title(&self, article_id: &str) -> Result<String> {
        let row = sqlx::query("SELECT title FROM rss_articles WHERE id = ?1")
            .bind(article_id)
            .fetch_optional(&self.pool)
            .await?;
        Ok(row
            .and_then(|r| r.try_get::<String, _>("title").ok())
            .unwrap_or_default())
    }

    pub async fn upsert_rss_article_feedback(
        &self,
        article_id: &str,
        sentiment: &str,
        now: chrono::DateTime<chrono::Utc>,
    ) -> Result<()> {
        let ts = now.timestamp_millis();
        sqlx::query(
            r#"INSERT INTO rss_article_feedback (article_id, sentiment, feedback_source, created_at, updated_at)
               VALUES (?1, ?2, 'thumbs', ?3, ?3)
               ON CONFLICT(article_id) DO UPDATE SET sentiment = ?2, updated_at = ?3"#,
        )
        .bind(article_id)
        .bind(sentiment)
        .bind(ts)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn delete_rss_article_feedback(&self, article_id: &str) -> Result<()> {
        sqlx::query("DELETE FROM rss_article_feedback WHERE article_id = ?1")
            .bind(article_id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// All feedback ordered chronologically: (article_id, sentiment, created_at_ms, title).
    pub async fn get_all_rss_article_feedback(&self) -> Result<Vec<(String, String, i64, String)>> {
        let rows = sqlx::query(
            r#"SELECT f.article_id, f.sentiment, f.created_at, COALESCE(a.title, '') AS title
               FROM rss_article_feedback f
               LEFT JOIN rss_articles a ON a.id = f.article_id
               ORDER BY f.created_at ASC"#,
        )
        .fetch_all(&self.pool)
        .await?;
        rows.into_iter()
            .map(|row| {
                Ok((
                    row.try_get::<String, _>("article_id")?,
                    row.try_get::<String, _>("sentiment")?,
                    row.try_get::<i64, _>("created_at")?,
                    row.try_get::<String, _>("title")?,
                ))
            })
            .collect()
    }

    pub async fn get_rss_preference_clusters(
        &self,
        sentiment: Option<&str>,
    ) -> Result<Vec<crate::rss_preferences::PreferenceCluster>> {
        let rows = match sentiment {
            Some(s) => {
                sqlx::query("SELECT * FROM rss_preference_clusters WHERE sentiment = ?1")
                    .bind(s)
                    .fetch_all(&self.pool)
                    .await?
            }
            None => {
                sqlx::query("SELECT * FROM rss_preference_clusters")
                    .fetch_all(&self.pool)
                    .await?
            }
        };
        rows.into_iter()
            .map(|row| -> Result<crate::rss_preferences::PreferenceCluster> {
                let blob: Vec<u8> = row.try_get("centroid_sum")?;
                let sum: Vec<f32> = blob
                    .chunks_exact(4)
                    .map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]]))
                    .collect();
                Ok(crate::rss_preferences::PreferenceCluster {
                    id: row.try_get("id")?,
                    sentiment: row.try_get("sentiment")?,
                    sum,
                    weight: row.try_get("weight")?,
                    last_updated: row.try_get("last_updated")?,
                    exemplar_article_id: row.try_get("exemplar_article_id")?,
                    exemplar_title: row.try_get("exemplar_title")?,
                    dim: row.try_get("dim")?,
                    model: row.try_get("model")?,
                })
            })
            .collect()
    }

    /// Replace all clusters for one sentiment (clusters are derived state).
    pub async fn replace_rss_preference_clusters(
        &self,
        sentiment: &str,
        clusters: &[crate::rss_preferences::PreferenceCluster],
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        sqlx::query("DELETE FROM rss_preference_clusters WHERE sentiment = ?1")
            .bind(sentiment)
            .execute(&mut *tx)
            .await?;
        for cluster in clusters.iter().filter(|c| c.sentiment == sentiment) {
            let mut bytes = Vec::with_capacity(cluster.sum.len() * 4);
            for &val in &cluster.sum {
                bytes.extend_from_slice(&val.to_le_bytes());
            }
            sqlx::query(
                r#"INSERT INTO rss_preference_clusters
                   (sentiment, centroid_sum, weight, last_updated, exemplar_article_id, exemplar_title, dim, model)
                   VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
            )
            .bind(sentiment)
            .bind(&bytes)
            .bind(cluster.weight)
            .bind(cluster.last_updated)
            .bind(&cluster.exemplar_article_id)
            .bind(&cluster.exemplar_title)
            .bind(cluster.dim)
            .bind(&cluster.model)
            .execute(&mut *tx)
            .await?;
        }
        tx.commit().await?;
        Ok(())
    }

    // -----------------------------------------------------------------------
    // Document chunk embeddings (whole-library RAG)
    // -----------------------------------------------------------------------

    /// Upsert a document chunk embedding. The `id` is `{document_id}:{chunk_index}`.
    pub async fn upsert_chunk_embedding(&self, emb: &DocumentChunkEmbedding) -> Result<()> {
        let mut bytes = Vec::with_capacity(emb.embedding.len() * 4);
        for &val in &emb.embedding {
            bytes.extend_from_slice(&val.to_le_bytes());
        }

        sqlx::query(
            r#"INSERT OR REPLACE INTO document_chunk_embeddings
               (id, document_id, chunk_index, chunk_text, embedding, content_hash, provider, model, dimension, created_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
        )
        .bind(&emb.id)
        .bind(&emb.document_id)
        .bind(emb.chunk_index)
        .bind(&emb.chunk_text)
        .bind(&bytes)
        .bind(&emb.content_hash)
        .bind(&emb.provider)
        .bind(&emb.model)
        .bind(emb.dimension)
        .bind(emb.created_at)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Return chunk embeddings for a given provider+model, optionally filtered
    /// to a set of document_ids. Used by rag_search for top-k cosine.
    pub async fn get_chunk_embeddings(
        &self,
        document_ids: Option<&[String]>,
        provider: &str,
        model: &str,
    ) -> Result<Vec<DocumentChunkEmbedding>> {
        let rows = if let Some(ids) = document_ids {
            if ids.is_empty() {
                return Ok(Vec::new());
            }
            let placeholders: Vec<String> = (0..ids.len()).map(|i| format!("?{}", i + 3)).collect();
            let sql = format!(
                "SELECT id, document_id, chunk_index, chunk_text, embedding, content_hash, provider, model, dimension, created_at
                 FROM document_chunk_embeddings
                 WHERE provider = ?1 AND model = ?2 AND document_id IN ({})",
                placeholders.join(", ")
            );
            let mut q = sqlx::query(&sql).bind(provider).bind(model);
            for id in ids {
                q = q.bind(id);
            }
            q.fetch_all(&self.pool).await?
        } else {
            sqlx::query(
                "SELECT id, document_id, chunk_index, chunk_text, embedding, content_hash, provider, model, dimension, created_at
                 FROM document_chunk_embeddings
                 WHERE provider = ?1 AND model = ?2",
            )
            .bind(provider)
            .bind(model)
            .fetch_all(&self.pool)
            .await?
        };

        let mut out = Vec::with_capacity(rows.len());
        for row in rows {
            let dim: i32 = row.try_get("dimension")?;
            let bytes: Vec<u8> = row.try_get("embedding")?;
            out.push(DocumentChunkEmbedding {
                id: row.try_get("id")?,
                document_id: row.try_get("document_id")?,
                chunk_index: row.try_get("chunk_index")?,
                chunk_text: row.try_get("chunk_text")?,
                embedding: Self::bytes_to_embedding(&bytes, dim as usize),
                content_hash: row.try_get("content_hash")?,
                provider: row.try_get("provider")?,
                model: row.try_get("model")?,
                dimension: dim,
                created_at: row.try_get("created_at")?,
            });
        }
        Ok(out)
    }

    /// Compute the content hashes for a document's chunks that are already
    /// stored for this provider+model, so we can skip re-embedding unchanged
    /// chunks. Returns a set of stored hashes keyed by chunk_index.
    pub async fn get_stored_chunk_hashes(
        &self,
        document_id: &str,
        provider: &str,
        model: &str,
    ) -> Result<std::collections::HashMap<i32, String>> {
        let rows = sqlx::query(
            "SELECT chunk_index, content_hash FROM document_chunk_embeddings
             WHERE document_id = ?1 AND provider = ?2 AND model = ?3",
        )
        .bind(document_id)
        .bind(provider)
        .bind(model)
        .fetch_all(&self.pool)
        .await?;

        let mut map = std::collections::HashMap::with_capacity(rows.len());
        for row in rows {
            let idx: i32 = row.try_get("chunk_index")?;
            let hash: String = row.try_get("content_hash")?;
            map.insert(idx, hash);
        }
        Ok(map)
    }

    /// Delete all chunk embeddings for a document (e.g. when chunks shrink).
    pub async fn delete_document_chunk_embeddings(&self, document_id: &str) -> Result<()> {
        sqlx::query("DELETE FROM document_chunk_embeddings WHERE document_id = ?1")
            .bind(document_id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Delete chunk-embedding rows whose id matches `{document_id}:{chunk_index}`
    /// or `{document_id}:{chunk_index}:N` (split sub-chunks). Used to clear
    /// stale rows before re-inserting split pieces for a changed segment.
    pub async fn delete_chunk_embeddings_for_index(
        &self,
        document_id: &str,
        chunk_index: i32,
    ) -> Result<()> {
        // Match both "doc:idx" and "doc:idx:N" forms via a LIKE prefix.
        let prefix = format!("{}:{}%", document_id, chunk_index);
        sqlx::query("DELETE FROM document_chunk_embeddings WHERE id LIKE ?1")
            .bind(&prefix)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Count distinct documents that have at least one chunk embedding for the
    /// given provider+model.
    pub async fn count_indexed_documents(&self, provider: &str, model: &str) -> Result<i64> {
        let row: (i64,) = sqlx::query_as(
            "SELECT COUNT(DISTINCT document_id) FROM document_chunk_embeddings
             WHERE provider = ?1 AND model = ?2",
        )
        .bind(provider)
        .bind(model)
        .fetch_one(&self.pool)
        .await?;
        Ok(row.0)
    }

    /// Count total chunk embeddings for the given provider+model.
    pub async fn count_chunk_embeddings(&self, provider: &str, model: &str) -> Result<i64> {
        let row: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM document_chunk_embeddings WHERE provider = ?1 AND model = ?2",
        )
        .bind(provider)
        .bind(model)
        .fetch_one(&self.pool)
        .await?;
        Ok(row.0)
    }

    /// Count chunk embeddings grouped by `(provider, model)`. Used to tell a
    /// never-indexed library apart from one indexed under a different
    /// embedding model, which is otherwise invisible (chunk rows are keyed by
    /// provider+model, so switching models hides the whole index).
    pub async fn count_chunk_embeddings_by_model(&self) -> Result<Vec<(String, String, i64)>> {
        let rows: Vec<(String, String, i64)> = sqlx::query_as(
            "SELECT provider, model, COUNT(*) FROM document_chunk_embeddings
             GROUP BY provider, model ORDER BY COUNT(*) DESC",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    /// Get the count of unread articles for a specific RSS feed
    pub async fn get_rss_feed_unread_count(&self, feed_id: &str) -> Result<i32> {
        let row = sqlx::query(
            "SELECT COUNT(*) as count FROM rss_articles WHERE feed_id = ?1 AND is_read = 0",
        )
        .bind(feed_id)
        .fetch_one(&self.pool)
        .await?;

        Ok(row.get("count"))
    }

    /// Get RSS user preferences for a specific feed or user
    pub async fn get_rss_user_preferences(
        &self,
        feed_id: Option<&str>,
        user_id: Option<&str>,
    ) -> Result<Option<crate::commands::rss::RssUserPreference>> {
        let row = sqlx::query(
            "SELECT * FROM rss_user_preferences WHERE feed_id IS ?1 AND user_id IS ?2 LIMIT 1",
        )
        .bind(feed_id)
        .bind(user_id)
        .fetch_optional(&self.pool)
        .await?;

        Ok(row.map(|r| self.row_to_rss_user_preference(r)))
    }

    /// Set or update RSS user preferences
    pub async fn set_rss_user_preferences(
        &self,
        feed_id: Option<&str>,
        user_id: Option<&str>,
        prefs: crate::commands::rss::RssUserPreferenceUpdate,
    ) -> Result<crate::commands::rss::RssUserPreference> {
        prefs.validate().map_err(PlethoraError::InvalidInput)?;
        let now = Utc::now().to_rfc3339();

        let existing = self.get_rss_user_preferences(feed_id, user_id).await?;
        let id = existing
            .as_ref()
            .map(|p| p.id.clone())
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
        let mut tx = self.pool.begin().await?;
        if existing.is_none() {
            sqlx::query("INSERT INTO rss_user_preferences (id, user_id, feed_id, date_created, date_modified) VALUES (?1, ?2, ?3, ?4, ?4)")
                .bind(&id).bind(user_id).bind(feed_id).bind(&now).execute(&mut *tx).await?;
            // Historical schema defaults must not turn a partial feed patch into full overrides.
            sqlx::query("UPDATE rss_user_preferences SET keyword_include = NULL, keyword_exclude = NULL, author_whitelist = NULL, author_blacklist = NULL, category_filter = NULL, view_mode = NULL, theme_mode = NULL, density = NULL, column_count = NULL, show_thumbnails = NULL, excerpt_length = NULL, show_author = NULL, show_date = NULL, show_feed_icon = NULL, sort_by = NULL, sort_order = NULL, font_family = NULL, font_size = NULL, line_height = NULL, content_width = NULL, text_align = NULL, thumbnail_size = NULL, card_height = NULL WHERE id = ?1")
                .bind(&id).execute(&mut *tx).await?;
        }
        let mut query = sqlx::QueryBuilder::<sqlx::Sqlite>::new(
            "UPDATE rss_user_preferences SET date_modified = ",
        );
        query.push_bind(&now);
        // Keys come exclusively from the typed request model, never arbitrary input.
        let patch =
            serde_json::to_value(&prefs).map_err(|e| PlethoraError::Internal(e.to_string()))?;
        if let Some(fields) = patch.as_object() {
            for (column, value) in fields {
                query
                    .push(", ")
                    .push(column)
                    .push(" = json_extract(")
                    .push_bind(value.to_string())
                    .push(", '$')");
            }
        }
        query.push(" WHERE id = ").push_bind(&id);
        query.build().execute(&mut *tx).await?;
        tx.commit().await?;
        self.get_rss_user_preferences_by_id(&id)
            .await?
            .ok_or_else(|| PlethoraError::Internal("Failed to read RSS preferences".into()))
    }

    /// Get RSS user preferences by ID
    async fn get_rss_user_preferences_by_id(
        &self,
        id: &str,
    ) -> Result<Option<crate::commands::rss::RssUserPreference>> {
        let row = sqlx::query("SELECT * FROM rss_user_preferences WHERE id = ?1")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;

        Ok(row.map(|r| self.row_to_rss_user_preference(r)))
    }

    /// Get all RSS user preferences for a user
    pub async fn get_all_rss_user_preferences(
        &self,
        user_id: &str,
    ) -> Result<Vec<crate::commands::rss::RssUserPreference>> {
        let rows = sqlx::query("SELECT * FROM rss_user_preferences WHERE user_id = ?1")
            .bind(user_id)
            .fetch_all(&self.pool)
            .await?;

        Ok(rows
            .into_iter()
            .map(|r| self.row_to_rss_user_preference(r))
            .collect())
    }

    /// Helper to convert database row to RssUserPreference
    fn row_to_rss_user_preference(
        &self,
        row: sqlx::sqlite::SqliteRow,
    ) -> crate::commands::rss::RssUserPreference {
        crate::commands::rss::RssUserPreference {
            id: row.get("id"),
            user_id: row.try_get::<Option<String>, _>("user_id").ok().flatten(),
            feed_id: row.try_get::<Option<String>, _>("feed_id").ok().flatten(),
            keyword_include: row
                .try_get::<Option<String>, _>("keyword_include")
                .ok()
                .flatten(),
            keyword_exclude: row
                .try_get::<Option<String>, _>("keyword_exclude")
                .ok()
                .flatten(),
            author_whitelist: row
                .try_get::<Option<String>, _>("author_whitelist")
                .ok()
                .flatten(),
            author_blacklist: row
                .try_get::<Option<String>, _>("author_blacklist")
                .ok()
                .flatten(),
            category_filter: row
                .try_get::<Option<String>, _>("category_filter")
                .ok()
                .flatten(),
            view_mode: row.try_get::<Option<String>, _>("view_mode").ok().flatten(),
            theme_mode: row
                .try_get::<Option<String>, _>("theme_mode")
                .ok()
                .flatten(),
            density: row.try_get::<Option<String>, _>("density").ok().flatten(),
            column_count: row.try_get::<Option<i32>, _>("column_count").ok().flatten(),
            show_thumbnails: row
                .try_get::<Option<bool>, _>("show_thumbnails")
                .ok()
                .flatten(),
            excerpt_length: row
                .try_get::<Option<i32>, _>("excerpt_length")
                .ok()
                .flatten(),
            show_author: row.try_get::<Option<bool>, _>("show_author").ok().flatten(),
            show_date: row.try_get::<Option<bool>, _>("show_date").ok().flatten(),
            show_feed_icon: row
                .try_get::<Option<bool>, _>("show_feed_icon")
                .ok()
                .flatten(),
            sort_by: row.try_get::<Option<String>, _>("sort_by").ok().flatten(),
            sort_order: row
                .try_get::<Option<String>, _>("sort_order")
                .ok()
                .flatten(),
            font_family: row
                .try_get::<Option<String>, _>("font_family")
                .ok()
                .flatten(),
            font_size: row.try_get::<Option<i32>, _>("font_size").ok().flatten(),
            line_height: row.try_get::<Option<f64>, _>("line_height").ok().flatten(),
            content_width: row
                .try_get::<Option<i32>, _>("content_width")
                .ok()
                .flatten(),
            text_align: row
                .try_get::<Option<String>, _>("text_align")
                .ok()
                .flatten(),
            thumbnail_size: row
                .try_get::<Option<String>, _>("thumbnail_size")
                .ok()
                .flatten(),
            card_height: row
                .try_get::<Option<String>, _>("card_height")
                .ok()
                .flatten(),
            date_created: row.get("date_created"),
            date_modified: row.get("date_modified"),
        }
    }

    /// Create a video bookmark
    pub async fn create_video_bookmark(
        &self,
        id: &str,
        document_id: &str,
        title: &str,
        time: f64,
        thumbnail: Option<&str>,
    ) -> Result<()> {
        let now = Utc::now();
        sqlx::query(
            r#"
            INSERT INTO video_bookmarks (id, document_id, title, time, thumbnail, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            "#,
        )
        .bind(id)
        .bind(document_id)
        .bind(title)
        .bind(time)
        .bind(thumbnail)
        .bind(now)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Get all bookmarks for a video document
    pub async fn get_video_bookmarks(
        &self,
        document_id: &str,
    ) -> Result<Vec<crate::commands::video::VideoBookmark>> {
        let rows =
            sqlx::query("SELECT * FROM video_bookmarks WHERE document_id = ?1 ORDER BY time")
                .bind(document_id)
                .fetch_all(&self.pool)
                .await?;

        let bookmarks = rows
            .into_iter()
            .map(|row| crate::commands::video::VideoBookmark {
                id: row.get("id"),
                document_id: row.get("document_id"),
                title: row.get("title"),
                time: row.get("time"),
                thumbnail_url: row.try_get("thumbnail").ok(),
                created_at: row.get("created_at"),
            })
            .collect();

        Ok(bookmarks)
    }

    /// Delete a video bookmark
    pub async fn delete_video_bookmark(&self, bookmark_id: &str) -> Result<()> {
        sqlx::query("DELETE FROM video_bookmarks WHERE id = ?1")
            .bind(bookmark_id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Create a video chapter
    pub async fn create_video_chapter(
        &self,
        id: &str,
        document_id: &str,
        title: &str,
        start_time: f64,
        end_time: f64,
        order_index: i32,
    ) -> Result<()> {
        sqlx::query(
            r#"
            INSERT INTO video_chapters (id, document_id, title, start_time, end_time, order_index)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            "#,
        )
        .bind(id)
        .bind(document_id)
        .bind(title)
        .bind(start_time)
        .bind(end_time)
        .bind(order_index)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Get all chapters for a video document
    pub async fn get_video_chapters(
        &self,
        document_id: &str,
    ) -> Result<Vec<crate::commands::video::VideoChapter>> {
        let rows =
            sqlx::query("SELECT * FROM video_chapters WHERE document_id = ?1 ORDER BY order_index")
                .bind(document_id)
                .fetch_all(&self.pool)
                .await?;

        let chapters = rows
            .into_iter()
            .map(|row| crate::commands::video::VideoChapter {
                id: row.get("id"),
                document_id: row.get("document_id"),
                title: row.get("title"),
                start_time: row.get("start_time"),
                end_time: row.get("end_time"),
                order: row.get("order_index"),
            })
            .collect();

        Ok(chapters)
    }

    /// Set chapters for a video document (replaces all existing chapters)
    pub async fn set_video_chapters(
        &self,
        document_id: &str,
        chapters: &[crate::commands::video::VideoChapter],
    ) -> Result<()> {
        sqlx::query("DELETE FROM video_chapters WHERE document_id = ?1")
            .bind(document_id)
            .execute(&self.pool)
            .await?;

        // Insert new chapters
        for chapter in chapters {
            sqlx::query(
                r#"
                INSERT INTO video_chapters (id, document_id, title, start_time, end_time, order_index)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                "#,
            )
            .bind(&chapter.id)
            .bind(document_id)
            .bind(&chapter.title)
            .bind(chapter.start_time)
            .bind(chapter.end_time)
            .bind(chapter.order)
            .execute(&self.pool)
            .await?;
        }

        Ok(())
    }

    /// Set transcript for a video document
    pub async fn set_video_transcript(
        &self,
        document_id: &str,
        transcript: &str,
        segments_json: &str,
    ) -> Result<()> {
        let now = Utc::now();

        let existing = sqlx::query("SELECT id FROM video_transcripts WHERE document_id = ?1")
            .bind(document_id)
            .fetch_optional(&self.pool)
            .await?;

        if existing.is_some() {
            sqlx::query(
                r#"
                UPDATE video_transcripts
                SET transcript = ?1, segments_json = ?2, updated_at = ?3
                WHERE document_id = ?4
                "#,
            )
            .bind(transcript)
            .bind(segments_json)
            .bind(now)
            .bind(document_id)
            .execute(&self.pool)
            .await?;
        } else {
            // Insert new
            let id = uuid::Uuid::new_v4().to_string();
            sqlx::query(
                r#"
                INSERT INTO video_transcripts (id, document_id, transcript, segments_json, created_at, updated_at)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                "#,
            )
            .bind(id)
            .bind(document_id)
            .bind(transcript)
            .bind(segments_json)
            .bind(now)
            .bind(now)
            .execute(&self.pool)
            .await?;
        }

        if !transcript.trim().is_empty() {
            let mut conn = self.pool.acquire().await?;
            sync_document_transcript_content(&mut conn, document_id, transcript).await?;
        }

        Ok(())
    }

    /// Get transcript for a video document
    pub async fn get_video_transcript(
        &self,
        document_id: &str,
    ) -> Result<Option<(String, String)>> {
        let row = sqlx::query(
            "SELECT transcript, segments_json FROM video_transcripts WHERE document_id = ?1 LIMIT 1"
        )
        .bind(document_id)
        .fetch_optional(&self.pool)
        .await?;

        Ok(row.map(|row| {
            let transcript: String = row.get("transcript");
            let segments_json: String = row.get("segments_json");
            (transcript, segments_json)
        }))
    }

    /// Create a new playlist subscription
    #[allow(clippy::too_many_arguments)]
    pub async fn create_playlist_subscription(
        &self,
        id: &str,
        playlist_id: &str,
        playlist_url: &str,
        title: Option<&str>,
        channel_name: Option<&str>,
        channel_id: Option<&str>,
        description: Option<&str>,
        thumbnail_url: Option<&str>,
        total_videos: Option<i32>,
    ) -> Result<()> {
        let now = chrono::Utc::now().to_rfc3339();
        let settings =
            self.get_playlist_settings()
                .await
                .unwrap_or(crate::models::PlaylistSettings {
                    id: "global".to_string(),
                    enabled: true,
                    default_intersperse_interval: 5,
                    default_priority: 5,
                    max_consecutive_playlist_videos: 1,
                    prefer_new_videos: true,
                    created_at: now.clone(),
                    modified_at: now.clone(),
                });
        let interval = settings.default_intersperse_interval.clamp(1, 50);
        let priority = settings.default_priority.clamp(1, 10);

        sqlx::query(
            r#"
            INSERT INTO youtube_playlist_subscriptions (
                id, playlist_id, playlist_url, title, channel_name, channel_id,
                description, thumbnail_url, total_videos,
                is_active, auto_import_new, queue_intersperse_interval, priority_rating,
                last_refreshed_at, refresh_interval_hours, created_at, modified_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, 1, ?10, ?11, NULL, 24, ?12, ?12)
            "#,
        )
        .bind(id)
        .bind(playlist_id)
        .bind(playlist_url)
        .bind(title)
        .bind(channel_name)
        .bind(channel_id)
        .bind(description)
        .bind(thumbnail_url)
        .bind(total_videos)
        .bind(interval)
        .bind(priority)
        .bind(&now)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Get all playlist subscriptions
    pub async fn get_playlist_subscriptions(
        &self,
    ) -> Result<Vec<crate::models::PlaylistSubscription>> {
        let rows =
            sqlx::query("SELECT * FROM youtube_playlist_subscriptions ORDER BY created_at DESC")
                .fetch_all(&self.pool)
                .await?;

        Ok(rows
            .into_iter()
            .map(|row| crate::models::PlaylistSubscription {
                id: row.get("id"),
                playlist_id: row.get("playlist_id"),
                playlist_url: row.get("playlist_url"),
                title: row.get("title"),
                channel_name: row.get("channel_name"),
                channel_id: row.get("channel_id"),
                description: row.get("description"),
                thumbnail_url: row.get("thumbnail_url"),
                total_videos: row.get("total_videos"),
                is_active: row.get::<i32, _>("is_active") != 0,
                auto_import_new: row.get::<i32, _>("auto_import_new") != 0,
                queue_intersperse_interval: row.get("queue_intersperse_interval"),
                priority_rating: row.get("priority_rating"),
                last_refreshed_at: row.get("last_refreshed_at"),
                refresh_interval_hours: row.get("refresh_interval_hours"),
                created_at: row.get("created_at"),
                modified_at: row.get("modified_at"),
            })
            .collect())
    }

    /// Get a single playlist subscription by ID
    pub async fn get_playlist_subscription(
        &self,
        id: &str,
    ) -> Result<Option<crate::models::PlaylistSubscription>> {
        let row = sqlx::query("SELECT * FROM youtube_playlist_subscriptions WHERE id = ?1")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;

        Ok(row.map(|row| crate::models::PlaylistSubscription {
            id: row.get("id"),
            playlist_id: row.get("playlist_id"),
            playlist_url: row.get("playlist_url"),
            title: row.get("title"),
            channel_name: row.get("channel_name"),
            channel_id: row.get("channel_id"),
            description: row.get("description"),
            thumbnail_url: row.get("thumbnail_url"),
            total_videos: row.get("total_videos"),
            is_active: row.get::<i32, _>("is_active") != 0,
            auto_import_new: row.get::<i32, _>("auto_import_new") != 0,
            queue_intersperse_interval: row.get("queue_intersperse_interval"),
            priority_rating: row.get("priority_rating"),
            last_refreshed_at: row.get("last_refreshed_at"),
            refresh_interval_hours: row.get("refresh_interval_hours"),
            created_at: row.get("created_at"),
            modified_at: row.get("modified_at"),
        }))
    }

    /// Get a playlist subscription by playlist_id
    pub async fn get_playlist_subscription_by_playlist_id(
        &self,
        playlist_id: &str,
    ) -> Result<Option<crate::models::PlaylistSubscription>> {
        let row =
            sqlx::query("SELECT * FROM youtube_playlist_subscriptions WHERE playlist_id = ?1")
                .bind(playlist_id)
                .fetch_optional(&self.pool)
                .await?;

        Ok(row.map(|row| crate::models::PlaylistSubscription {
            id: row.get("id"),
            playlist_id: row.get("playlist_id"),
            playlist_url: row.get("playlist_url"),
            title: row.get("title"),
            channel_name: row.get("channel_name"),
            channel_id: row.get("channel_id"),
            description: row.get("description"),
            thumbnail_url: row.get("thumbnail_url"),
            total_videos: row.get("total_videos"),
            is_active: row.get::<i32, _>("is_active") != 0,
            auto_import_new: row.get::<i32, _>("auto_import_new") != 0,
            queue_intersperse_interval: row.get("queue_intersperse_interval"),
            priority_rating: row.get("priority_rating"),
            last_refreshed_at: row.get("last_refreshed_at"),
            refresh_interval_hours: row.get("refresh_interval_hours"),
            created_at: row.get("created_at"),
            modified_at: row.get("modified_at"),
        }))
    }

    /// Update a playlist subscription
    #[allow(clippy::too_many_arguments)]
    pub async fn update_playlist_subscription(
        &self,
        id: &str,
        title: Option<&str>,
        is_active: Option<bool>,
        auto_import_new: Option<bool>,
        queue_intersperse_interval: Option<i32>,
        priority_rating: Option<i32>,
        refresh_interval_hours: Option<i32>,
    ) -> Result<()> {
        if let Some(interval) = queue_intersperse_interval {
            if !(1..=50).contains(&interval) {
                return Err(crate::error::PlethoraError::Internal(
                    "queue_intersperse_interval must be between 1 and 50".to_string(),
                ));
            }
        }
        if let Some(priority) = priority_rating {
            if !(1..=10).contains(&priority) {
                return Err(crate::error::PlethoraError::Internal(
                    "priority_rating must be between 1 and 10".to_string(),
                ));
            }
        }
        if let Some(hours) = refresh_interval_hours {
            if !(1..=168).contains(&hours) {
                return Err(crate::error::PlethoraError::Internal(
                    "refresh_interval_hours must be between 1 and 168".to_string(),
                ));
            }
        }

        let now = chrono::Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE youtube_playlist_subscriptions SET
                title = COALESCE(?1, title),
                is_active = COALESCE(?2, is_active),
                auto_import_new = COALESCE(?3, auto_import_new),
                queue_intersperse_interval = COALESCE(?4, queue_intersperse_interval),
                priority_rating = COALESCE(?5, priority_rating),
                refresh_interval_hours = COALESCE(?6, refresh_interval_hours),
                modified_at = ?7
            WHERE id = ?8
            "#,
        )
        .bind(title)
        .bind(is_active.map(|v| if v { 1 } else { 0 }))
        .bind(auto_import_new.map(|v| if v { 1 } else { 0 }))
        .bind(queue_intersperse_interval)
        .bind(priority_rating)
        .bind(refresh_interval_hours)
        .bind(&now)
        .bind(id)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Delete a playlist subscription
    pub async fn delete_playlist_subscription(&self, id: &str) -> Result<()> {
        sqlx::query("DELETE FROM youtube_playlist_subscriptions WHERE id = ?1")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Update last refreshed timestamp
    pub async fn update_playlist_last_refreshed(&self, id: &str) -> Result<()> {
        let now = chrono::Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE youtube_playlist_subscriptions SET
                last_refreshed_at = ?1,
                modified_at = ?1
            WHERE id = ?2
            "#,
        )
        .bind(&now)
        .bind(id)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Add a video to a playlist tracking
    #[allow(clippy::too_many_arguments)]
    pub async fn add_playlist_video(
        &self,
        id: &str,
        subscription_id: &str,
        video_id: &str,
        video_title: Option<&str>,
        video_duration: Option<i32>,
        thumbnail_url: Option<&str>,
        position: Option<i32>,
        published_at: Option<&str>,
    ) -> Result<()> {
        let now = chrono::Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            INSERT OR IGNORE INTO youtube_playlist_videos (
                id, subscription_id, video_id, video_title, video_duration,
                thumbnail_url, position, is_imported, document_id, added_to_queue,
                queue_position, published_at, discovered_at, imported_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, NULL, 0, NULL, ?8, ?9, NULL)
            "#,
        )
        .bind(id)
        .bind(subscription_id)
        .bind(video_id)
        .bind(video_title)
        .bind(video_duration)
        .bind(thumbnail_url)
        .bind(position)
        .bind(published_at)
        .bind(&now)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Get videos for a subscription
    pub async fn get_playlist_videos(
        &self,
        subscription_id: &str,
        only_unimported: bool,
    ) -> Result<Vec<crate::models::PlaylistVideo>> {
        let query = if only_unimported {
            "SELECT * FROM youtube_playlist_videos WHERE subscription_id = ?1 AND is_imported = 0 ORDER BY position ASC"
        } else {
            "SELECT * FROM youtube_playlist_videos WHERE subscription_id = ?1 ORDER BY position ASC"
        };

        let rows = sqlx::query(query)
            .bind(subscription_id)
            .fetch_all(&self.pool)
            .await?;

        Ok(rows
            .into_iter()
            .map(|row| crate::models::PlaylistVideo {
                id: row.get("id"),
                subscription_id: row.get("subscription_id"),
                video_id: row.get("video_id"),
                video_title: row.get("video_title"),
                video_duration: row.get("video_duration"),
                thumbnail_url: row.get("thumbnail_url"),
                position: row.get("position"),
                is_imported: row.get::<i32, _>("is_imported") != 0,
                document_id: row.get("document_id"),
                added_to_queue: row.get::<i32, _>("added_to_queue") != 0,
                queue_position: row.get("queue_position"),
                published_at: row.get("published_at"),
                discovered_at: row.get("discovered_at"),
                imported_at: row.get("imported_at"),
            })
            .collect())
    }

    /// Get videos ready for queue interspersion (imported but not yet added to queue)
    pub async fn get_videos_for_queue_interspersion(
        &self,
    ) -> Result<Vec<crate::models::PlaylistVideo>> {
        let rows = sqlx::query(
            r#"
            SELECT pv.* FROM youtube_playlist_videos pv
            JOIN youtube_playlist_subscriptions ps ON pv.subscription_id = ps.id
            WHERE pv.is_imported = 1 
              AND pv.added_to_queue = 0
              AND ps.is_active = 1
            ORDER BY pv.discovered_at ASC
            "#,
        )
        .fetch_all(&self.pool)
        .await?;

        Ok(rows
            .into_iter()
            .map(|row| crate::models::PlaylistVideo {
                id: row.get("id"),
                subscription_id: row.get("subscription_id"),
                video_id: row.get("video_id"),
                video_title: row.get("video_title"),
                video_duration: row.get("video_duration"),
                thumbnail_url: row.get("thumbnail_url"),
                position: row.get("position"),
                is_imported: row.get::<i32, _>("is_imported") != 0,
                document_id: row.get("document_id"),
                added_to_queue: row.get::<i32, _>("added_to_queue") != 0,
                queue_position: row.get("queue_position"),
                published_at: row.get("published_at"),
                discovered_at: row.get("discovered_at"),
                imported_at: row.get("imported_at"),
            })
            .collect())
    }

    /// Mark a video as imported
    pub async fn mark_video_imported(&self, video_id: &str, document_id: &str) -> Result<()> {
        let now = chrono::Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE youtube_playlist_videos SET
                is_imported = 1,
                document_id = ?1,
                imported_at = ?2
            WHERE id = ?3
            "#,
        )
        .bind(document_id)
        .bind(&now)
        .bind(video_id)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Mark a video as added to queue
    pub async fn mark_video_added_to_queue(
        &self,
        video_id: &str,
        queue_position: i32,
    ) -> Result<()> {
        sqlx::query(
            r#"
            UPDATE youtube_playlist_videos SET
                added_to_queue = 1,
                queue_position = ?1
            WHERE id = ?2
            "#,
        )
        .bind(queue_position)
        .bind(video_id)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Get global playlist settings
    pub async fn get_playlist_settings(&self) -> Result<crate::models::PlaylistSettings> {
        let row = sqlx::query("SELECT * FROM youtube_playlist_settings WHERE id = 'global'")
            .fetch_one(&self.pool)
            .await?;

        Ok(crate::models::PlaylistSettings {
            id: row.get("id"),
            enabled: row.get::<i32, _>("enabled") != 0,
            default_intersperse_interval: row.get("default_intersperse_interval"),
            default_priority: row.get("default_priority"),
            max_consecutive_playlist_videos: row.get("max_consecutive_playlist_videos"),
            prefer_new_videos: row.get::<i32, _>("prefer_new_videos") != 0,
            created_at: row.get("created_at"),
            modified_at: row.get("modified_at"),
        })
    }

    /// Update global playlist settings
    pub async fn update_playlist_settings(
        &self,
        enabled: Option<bool>,
        default_intersperse_interval: Option<i32>,
        default_priority: Option<i32>,
        max_consecutive_playlist_videos: Option<i32>,
        prefer_new_videos: Option<bool>,
    ) -> Result<()> {
        if let Some(interval) = default_intersperse_interval {
            if !(1..=50).contains(&interval) {
                return Err(crate::error::PlethoraError::Internal(
                    "default_intersperse_interval must be between 1 and 50".to_string(),
                ));
            }
        }
        if let Some(priority) = default_priority {
            if !(1..=10).contains(&priority) {
                return Err(crate::error::PlethoraError::Internal(
                    "default_priority must be between 1 and 10".to_string(),
                ));
            }
        }
        if let Some(consecutive) = max_consecutive_playlist_videos {
            if !(1..=5).contains(&consecutive) {
                return Err(crate::error::PlethoraError::Internal(
                    "max_consecutive_playlist_videos must be between 1 and 5".to_string(),
                ));
            }
        }

        let now = chrono::Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE youtube_playlist_settings SET
                enabled = COALESCE(?1, enabled),
                default_intersperse_interval = COALESCE(?2, default_intersperse_interval),
                default_priority = COALESCE(?3, default_priority),
                max_consecutive_playlist_videos = COALESCE(?4, max_consecutive_playlist_videos),
                prefer_new_videos = COALESCE(?5, prefer_new_videos),
                modified_at = ?6
            WHERE id = 'global'
            "#,
        )
        .bind(enabled.map(|v| if v { 1 } else { 0 }))
        .bind(default_intersperse_interval)
        .bind(default_priority)
        .bind(max_consecutive_playlist_videos)
        .bind(prefer_new_videos.map(|v| if v { 1 } else { 0 }))
        .bind(&now)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Create a video extract
    pub async fn create_video_extract(
        &self,
        extract: &crate::models::VideoExtract,
    ) -> Result<crate::models::VideoExtract> {
        let mut tx = self.pool.begin().await?;
        super::video_extract_repository::insert_video_extract(&mut tx, extract).await?;
        tx.commit().await?;

        Ok(extract.clone())
    }

    /// Create a video extract with an explicit, validated queue intent.
    ///
    /// This is the canonical creation boundary for the Tauri command, MCP tool,
    /// and tests. It validates the parent video, title, range, and intent before
    /// inserting one row in a transaction.
    pub async fn create_video_extract_with_intent(
        &self,
        mut extract: crate::models::VideoExtract,
        add_to_queue: bool,
        initial_review_date: Option<chrono::DateTime<Utc>>,
        now: chrono::DateTime<Utc>,
    ) -> Result<crate::models::VideoExtract> {
        extract.title = extract.title.trim().to_string();
        if extract.title.is_empty() {
            return Err(PlethoraError::InvalidInput(
                "A video extract title is required".into(),
            ));
        }
        if !extract.start_time.is_finite()
            || !extract.end_time.is_finite()
            || extract.start_time < 0.0
            || extract.end_time <= extract.start_time
            || extract.end_time - extract.start_time > 600.0
        {
            return Err(PlethoraError::InvalidInput(
                "Enter a valid segment of up to 10 minutes".into(),
            ));
        }

        let parent = self
            .get_document(&extract.document_id)
            .await?
            .ok_or_else(|| PlethoraError::NotFound("Source video not found".into()))?;
        if !matches!(parent.file_type, FileType::Video | FileType::Youtube) {
            return Err(PlethoraError::InvalidInput(
                "Video extracts require a video or YouTube source".into(),
            ));
        }
        extract.collection_id = parent.collection_id.clone();
        let (status, date) = crate::models::video_extract::resolve_creation_schedule(
            add_to_queue,
            initial_review_date,
            now,
        )
        .map_err(PlethoraError::InvalidInput)?;
        extract.queue_status = status;
        extract.next_review_date = date;
        extract.date_created = now;
        extract.date_modified = now;

        let mut tx = self.pool.begin().await?;
        super::video_extract_repository::insert_video_extract(&mut tx, &extract).await?;
        tx.commit().await?;
        Ok(extract)
    }

    /// Get a video extract by ID
    pub async fn get_video_extract(&self, id: &str) -> Result<Option<crate::models::VideoExtract>> {
        let row = sqlx::query("SELECT * FROM video_extracts WHERE id = ?")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;

        match row {
            Some(row) => {
                let tags_json: String = row.try_get("tags")?;
                let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

                let memory_state_json: Option<String> = row.try_get("memory_state").ok();
                let memory_state =
                    memory_state_json.and_then(|json| serde_json::from_str(&json).ok());

                Ok(Some(crate::models::VideoExtract {
                    id: row.try_get("id")?,
                    document_id: row.try_get("document_id")?,
                    collection_id: row
                        .try_get("collection_id")
                        .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                    queue_status: crate::models::video_extract::VideoExtractQueueStatus::from_db(
                        row.try_get::<Option<String>, _>("queue_status")
                            .ok()
                            .flatten()
                            .as_deref(),
                        row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>("next_review_date")
                            .ok()
                            .flatten(),
                    ),
                    start_time: row.try_get("start_time")?,
                    end_time: row.try_get("end_time")?,
                    title: row.try_get("title")?,
                    transcript_text: row.try_get("transcript_text").ok(),
                    notes: row.try_get("notes").ok(),
                    tags,
                    thumbnail_url: row.try_get("thumbnail_url").ok(),
                    memory_state,
                    next_review_date: row.try_get("next_review_date").ok(),
                    last_review_date: row.try_get("last_review_date").ok(),
                    first_seen_at: row.try_get("first_seen_at").ok(),
                    last_seen_at: row.try_get("last_seen_at").ok(),
                    review_count: row.try_get("review_count").unwrap_or(0),
                    reps: row.try_get("reps").unwrap_or(0),
                    date_created: row.try_get("date_created")?,
                    date_modified: row.try_get("date_modified")?,
                }))
            }
            None => Ok(None),
        }
    }

    /// Get all video extracts for a document
    pub async fn get_video_extracts_by_document(
        &self,
        document_id: &str,
    ) -> Result<Vec<crate::models::VideoExtract>> {
        let rows =
            sqlx::query("SELECT * FROM video_extracts WHERE document_id = ? ORDER BY start_time")
                .bind(document_id)
                .fetch_all(&self.pool)
                .await?;

        let mut extracts = Vec::new();
        for row in rows {
            let tags_json: String = row.try_get("tags")?;
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let memory_state_json: Option<String> = row.try_get("memory_state").ok();
            let memory_state = memory_state_json.and_then(|json| serde_json::from_str(&json).ok());

            extracts.push(crate::models::VideoExtract {
                id: row.try_get("id")?,
                document_id: row.try_get("document_id")?,
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                queue_status: crate::models::video_extract::VideoExtractQueueStatus::from_db(
                    row.try_get::<Option<String>, _>("queue_status")
                        .ok()
                        .flatten()
                        .as_deref(),
                    row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>("next_review_date")
                        .ok()
                        .flatten(),
                ),
                start_time: row.try_get("start_time")?,
                end_time: row.try_get("end_time")?,
                title: row.try_get("title")?,
                transcript_text: row.try_get("transcript_text").ok(),
                notes: row.try_get("notes").ok(),
                tags,
                thumbnail_url: row.try_get("thumbnail_url").ok(),
                memory_state,
                next_review_date: row.try_get("next_review_date").ok(),
                last_review_date: row.try_get("last_review_date").ok(),
                first_seen_at: row.try_get("first_seen_at").ok(),
                last_seen_at: row.try_get("last_seen_at").ok(),
                review_count: row.try_get("review_count").unwrap_or(0),
                reps: row.try_get("reps").unwrap_or(0),
                date_created: row.try_get("date_created")?,
                date_modified: row.try_get("date_modified")?,
            });
        }

        Ok(extracts)
    }

    /// Canonical video-extract queue candidates at an explicit cutoff.
    ///
    /// This is the only place that decides which saved extracts are eligible
    /// for an ordinary queue. It intentionally excludes reviewed rows with no
    /// date, not-queued rows, future-scheduled rows, and rows whose source is
    /// archived/dismissed.
    pub async fn get_video_extract_queue_candidates(
        &self,
        cutoff: &chrono::DateTime<chrono::Utc>,
    ) -> Result<Vec<crate::models::VideoExtract>> {
        let rows = sqlx::query(
            r#"
            SELECT ve.*
            FROM video_extracts ve
            JOIN documents d ON d.id = ve.document_id
            WHERE ve.queue_status = 'queued'
              AND COALESCE(d.is_archived, 0) = 0
              AND COALESCE(d.is_dismissed, 0) = 0
              AND (
                (ve.next_review_date IS NULL AND ve.review_count = 0)
                OR (ve.next_review_date IS NOT NULL AND ve.next_review_date <= ?1)
              )
            ORDER BY ve.next_review_date ASC, ve.id ASC
            "#,
        )
        .bind(cutoff)
        .fetch_all(&self.pool)
        .await?;

        let mut extracts = Vec::new();
        for row in rows {
            let tags_json: String = row.try_get("tags")?;
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
            let memory_state_json: Option<String> = row.try_get("memory_state").ok();
            let memory_state = memory_state_json.and_then(|json| serde_json::from_str(&json).ok());

            extracts.push(crate::models::VideoExtract {
                id: row.try_get("id")?,
                document_id: row.try_get("document_id")?,
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                queue_status: crate::models::video_extract::VideoExtractQueueStatus::from_db(
                    row.try_get::<Option<String>, _>("queue_status")
                        .ok()
                        .flatten()
                        .as_deref(),
                    row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>("next_review_date")
                        .ok()
                        .flatten(),
                ),
                start_time: row.try_get("start_time")?,
                end_time: row.try_get("end_time")?,
                title: row.try_get("title")?,
                transcript_text: row.try_get("transcript_text").ok(),
                notes: row.try_get("notes").ok(),
                tags,
                thumbnail_url: row.try_get("thumbnail_url").ok(),
                memory_state,
                next_review_date: row.try_get("next_review_date").ok(),
                last_review_date: row.try_get("last_review_date").ok(),
                first_seen_at: row.try_get("first_seen_at").ok(),
                last_seen_at: row.try_get("last_seen_at").ok(),
                review_count: row.try_get("review_count").unwrap_or(0),
                reps: row.try_get("reps").unwrap_or(0),
                date_created: row.try_get("date_created")?,
                date_modified: row.try_get("date_modified")?,
            });
        }

        Ok(extracts)
    }

    /// Batch fetch documents by IDs
    pub async fn get_documents_by_ids(&self, ids: &[String]) -> Result<HashMap<String, Document>> {
        if ids.is_empty() {
            return Ok(HashMap::new());
        }
        let placeholders: Vec<String> = ids
            .iter()
            .enumerate()
            .map(|(i, _)| format!("?{}", i + 1))
            .collect();
        let query_str = format!(
            "SELECT * FROM documents WHERE id IN ({})",
            placeholders.join(", ")
        );
        let mut query = sqlx::query(&query_str);
        for id in ids {
            query = query.bind(id);
        }
        let rows = query.fetch_all(&self.pool).await?;

        let mut map = HashMap::new();
        for row in rows {
            let file_type: String = row.get("file_type");
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
            let metadata_json: Option<String> = row.try_get("metadata")?;
            let metadata: Option<DocumentMetadata> =
                metadata_json.and_then(|json| serde_json::from_str(&json).ok());

            let doc = Document {
                id: row.get("id"),
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                title: row.get("title"),
                file_path: row.get("file_path"),
                file_type: Self::parse_file_type(&file_type),
                content: Self::decode_optional_text(&row, "content"),
                content_hash: row.get("content_hash"),
                total_pages: row.get("total_pages"),
                current_page: row.get("current_page"),
                current_scroll_percent: row.try_get("current_scroll_percent").ok(),
                current_cfi: row.try_get("current_cfi").ok(),
                current_view_state: row.try_get("current_view_state").ok(),
                position_json: row.try_get("position_json").ok(),
                progress_percent: row.try_get("progress_percent").ok(),
                category: row.get("category"),
                tags,
                date_added: row.get("date_added"),
                date_modified: row.get("date_modified"),
                content_updated_at: row.try_get("content_updated_at").ok().flatten(),
                date_last_reviewed: row.get("date_last_reviewed"),
                extract_count: row.get("extract_count"),
                learning_item_count: row.get("learning_item_count"),
                priority_rating: row.get("priority_rating"),
                priority_slider: row.get("priority_slider"),
                priority_score: row.get("priority_score"),
                priority_explicitly_set: row
                    .try_get::<Option<i64>, _>("priority_explicitly_set")
                    .ok()
                    .flatten()
                    .map(|v| v != 0)
                    .unwrap_or(false),
                is_archived: row.get("is_archived"),
                is_favorite: row.get("is_favorite"),
                is_dismissed: row.try_get("is_dismissed").unwrap_or(false),
                is_local_only: row.try_get("is_local_only")?,
                is_ai_excluded: row.try_get("is_ai_excluded")?,
                privacy_version: row.try_get("privacy_version")?,
                metadata,
                cover_image_url: row.try_get("cover_image_url").ok(),
                cover_image_source: row.try_get("cover_image_source").ok(),
                next_reading_date: row.try_get("next_reading_date").ok(),
                reading_count: row.try_get("reading_count").unwrap_or(0),
                stability: row.try_get("stability").ok(),
                difficulty: row.try_get("difficulty").ok(),
                reps: row.try_get("reps").ok(),
                total_time_spent: row.try_get("total_time_spent").ok(),
                consecutive_count: row.try_get("consecutive_count").ok(),
                interval_modifier: row.try_get("interval_modifier").unwrap_or(1.0),
                first_reviewed_at: row.try_get("first_reviewed_at").ok().flatten(),
            };
            map.insert(doc.id.clone(), doc);
        }
        Ok(map)
    }

    /// Batch fetch playlist subscriptions by IDs
    pub async fn get_playlist_subscriptions_by_ids(
        &self,
        ids: &[String],
    ) -> Result<HashMap<String, crate::models::PlaylistSubscription>> {
        if ids.is_empty() {
            return Ok(HashMap::new());
        }
        let placeholders: Vec<String> = ids
            .iter()
            .enumerate()
            .map(|(i, _)| format!("?{}", i + 1))
            .collect();
        let query_str = format!(
            "SELECT * FROM youtube_playlist_subscriptions WHERE id IN ({})",
            placeholders.join(", ")
        );
        let mut query = sqlx::query(&query_str);
        for id in ids {
            query = query.bind(id);
        }
        let rows = query.fetch_all(&self.pool).await?;

        let mut map = HashMap::new();
        for row in rows {
            let sub = crate::models::PlaylistSubscription {
                id: row.get("id"),
                playlist_id: row.get("playlist_id"),
                playlist_url: row.get("playlist_url"),
                title: row.get("title"),
                channel_name: row.get("channel_name"),
                channel_id: row.get("channel_id"),
                description: row.get("description"),
                thumbnail_url: row.get("thumbnail_url"),
                total_videos: row.get("total_videos"),
                is_active: row.get::<i32, _>("is_active") != 0,
                auto_import_new: row.get::<i32, _>("auto_import_new") != 0,
                queue_intersperse_interval: row.get("queue_intersperse_interval"),
                priority_rating: row.get("priority_rating"),
                last_refreshed_at: row.get("last_refreshed_at"),
                refresh_interval_hours: row.get("refresh_interval_hours"),
                created_at: row.get("created_at"),
                modified_at: row.get("modified_at"),
            };
            map.insert(sub.id.clone(), sub);
        }
        Ok(map)
    }

    /// Get workload forecast using GROUP BY aggregation (replaces per-day loop).
    ///
    /// Counts the same item types the Due All queue serves — learning items,
    /// documents, text extracts, and video extracts — and also reports how
    /// many of each are already overdue relative to the window start, so an
    /// overdue- or extract-heavy library renders a non-zero forecast instead
    /// of a flat zero line (issue #44 bug 05).
    pub async fn get_workload_forecast_grouped(
        &self,
        start_date: chrono::NaiveDate,
        horizon_days: i32,
    ) -> Result<WorkloadForecastGrouped> {
        let end_date = start_date + chrono::Duration::days(horizon_days as i64 - 1);
        let day_start = start_date
            .and_hms_opt(0, 0, 0)
            .expect("invalid time 0:0:0")
            .and_utc();
        let day_end = end_date
            .and_hms_opt(23, 59, 59)
            .expect("invalid time 23:59:59")
            .and_utc();

        let learning_rows: Vec<(String, i64)> = sqlx::query_as(
            "SELECT DATE(due_date) as day, COUNT(*) as count FROM learning_items WHERE due_date >= ?1 AND due_date <= ?2 AND is_suspended = false GROUP BY DATE(due_date)"
        )
        .bind(day_start)
        .bind(day_end)
        .fetch_all(&self.pool)
        .await
        .map_err(PlethoraError::Database)?;

        let doc_rows: Vec<(String, i64)> = sqlx::query_as(
            "SELECT DATE(next_reading_date) as day, COUNT(*) as count FROM documents WHERE next_reading_date >= ?1 AND next_reading_date <= ?2 AND is_archived = false GROUP BY DATE(next_reading_date)"
        )
        .bind(day_start)
        .bind(day_end)
        .fetch_all(&self.pool)
        .await
        .map_err(PlethoraError::Database)?;

        let extract_rows: Vec<(String, i64)> = sqlx::query_as(
            "SELECT DATE(next_review_date) as day, COUNT(*) as count FROM extracts WHERE next_review_date IS NOT NULL AND next_review_date >= ?1 AND next_review_date <= ?2 AND is_dismissed = 0 GROUP BY DATE(next_review_date)"
        )
        .bind(day_start)
        .bind(day_end)
        .fetch_all(&self.pool)
        .await
        .map_err(PlethoraError::Database)?;

        let video_extract_rows: Vec<(String, i64)> = sqlx::query_as(
            "SELECT DATE(ve.next_review_date) as day, COUNT(*) as count FROM video_extracts ve JOIN documents d ON d.id = ve.document_id WHERE ve.queue_status = 'queued' AND COALESCE(d.is_archived, 0) = 0 AND COALESCE(d.is_dismissed, 0) = 0 AND ve.next_review_date IS NOT NULL AND ve.next_review_date >= ?1 AND ve.next_review_date <= ?2 GROUP BY DATE(ve.next_review_date)"
        )
        .bind(day_start)
        .bind(day_end)
        .fetch_all(&self.pool)
        .await
        .map_err(PlethoraError::Database)?;

        let overdue_learning_items: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM learning_items WHERE due_date < ?1 AND is_suspended = false",
        )
        .bind(day_start)
        .fetch_one(&self.pool)
        .await
        .map_err(PlethoraError::Database)?;
        let overdue_documents: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM documents WHERE next_reading_date IS NOT NULL AND next_reading_date < ?1 AND is_archived = false",
        )
        .bind(day_start)
        .fetch_one(&self.pool)
        .await
        .map_err(PlethoraError::Database)?;
        let overdue_extracts: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM extracts WHERE next_review_date IS NOT NULL AND next_review_date < ?1 AND is_dismissed = 0",
        )
        .bind(day_start)
        .fetch_one(&self.pool)
        .await
        .map_err(PlethoraError::Database)?;
        let overdue_video_extracts: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM video_extracts ve JOIN documents d ON d.id = ve.document_id WHERE ve.queue_status = 'queued' AND COALESCE(d.is_archived, 0) = 0 AND COALESCE(d.is_dismissed, 0) = 0 AND ve.next_review_date IS NOT NULL AND ve.next_review_date < ?1",
        )
        .bind(day_start)
        .fetch_one(&self.pool)
        .await
        .map_err(PlethoraError::Database)?;

        Ok(WorkloadForecastGrouped {
            learning_rows,
            document_rows: doc_rows,
            extract_rows,
            video_extract_rows,
            overdue_learning_items,
            overdue_documents,
            overdue_extracts,
            overdue_video_extracts,
        })
    }

    /// Get all video extracts
    pub async fn get_all_video_extracts(
        &self,
        collection_id: Option<&str>,
    ) -> Result<Vec<crate::models::VideoExtract>> {
        let rows = sqlx::query("SELECT * FROM video_extracts ORDER BY date_created DESC")
            .fetch_all(&self.pool)
            .await?;

        let mut extracts = Vec::new();
        for row in rows {
            let tags_json: String = row.try_get("tags")?;
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            let memory_state_json: Option<String> = row.try_get("memory_state").ok();
            let memory_state = memory_state_json.and_then(|json| serde_json::from_str(&json).ok());

            extracts.push(crate::models::VideoExtract {
                id: row.try_get("id")?,
                document_id: row.try_get("document_id")?,
                collection_id: row
                    .try_get("collection_id")
                    .unwrap_or_else(|_| DEFAULT_COLLECTION_ID.to_string()),
                queue_status: crate::models::video_extract::VideoExtractQueueStatus::from_db(
                    row.try_get::<Option<String>, _>("queue_status")
                        .ok()
                        .flatten()
                        .as_deref(),
                    row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>("next_review_date")
                        .ok()
                        .flatten(),
                ),
                start_time: row.try_get("start_time")?,
                end_time: row.try_get("end_time")?,
                title: row.try_get("title")?,
                transcript_text: row.try_get("transcript_text").ok(),
                notes: row.try_get("notes").ok(),
                tags,
                thumbnail_url: row.try_get("thumbnail_url").ok(),
                memory_state,
                next_review_date: row.try_get("next_review_date").ok(),
                last_review_date: row.try_get("last_review_date").ok(),
                first_seen_at: row.try_get("first_seen_at").ok(),
                last_seen_at: row.try_get("last_seen_at").ok(),
                review_count: row.try_get("review_count").unwrap_or(0),
                reps: row.try_get("reps").unwrap_or(0),
                date_created: row.try_get("date_created")?,
                date_modified: row.try_get("date_modified")?,
            });
        }

        if let Some(cid) = collection_id {
            let default_scope = cid == DEFAULT_COLLECTION_ID || cid == "default" || cid.is_empty();
            extracts.retain(|extract| {
                if default_scope {
                    extract.collection_id.is_empty()
                        || extract.collection_id == cid
                        || extract.collection_id == DEFAULT_COLLECTION_ID
                        || extract.collection_id == "default"
                } else {
                    extract.collection_id == cid
                }
            });
        }

        Ok(extracts)
    }

    /// Edit content without overwriting a concurrent review or viewing update.
    pub async fn update_video_extract(
        &self,
        extract: &crate::models::VideoExtract,
    ) -> Result<crate::models::VideoExtract> {
        sqlx::query(
            "UPDATE video_extracts SET title = ?, transcript_text = ?, notes = ?, \
             tags = ?, thumbnail_url = ?, date_modified = ? WHERE id = ?",
        )
        .bind(&extract.title)
        .bind(&extract.transcript_text)
        .bind(&extract.notes)
        .bind(serde_json::to_string(&extract.tags)?)
        .bind(&extract.thumbnail_url)
        .bind(extract.date_modified)
        .bind(&extract.id)
        .execute(&self.pool)
        .await?;
        self.get_video_extract(&extract.id)
            .await?
            .ok_or_else(|| PlethoraError::NotFound("Video extract not found".into()))
    }

    /// Update video extract scheduling (FSRS)
    pub async fn update_video_extract_scheduling(
        &self,
        id: &str,
        next_review_date: Option<chrono::DateTime<Utc>>,
        memory_state: Option<crate::models::MemoryState>,
        review_count: Option<i32>,
        reps: Option<i32>,
        last_review_date: Option<chrono::DateTime<Utc>>,
    ) -> Result<()> {
        let memory_state_json = memory_state
            .map(|value| serde_json::to_string(&value))
            .transpose()?;
        let now = Utc::now();

        sqlx::query(
            r#"
            UPDATE video_extracts SET
                next_review_date = ?1,
                memory_state = ?2,
                review_count = ?3,
                reps = ?4,
                last_review_date = ?5,
                date_modified = ?6
            WHERE id = ?7
            "#,
        )
        .bind(next_review_date)
        .bind(&memory_state_json)
        .bind(review_count)
        .bind(reps)
        .bind(last_review_date)
        .bind(now)
        .bind(id)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Delete a video extract
    pub async fn delete_video_extract(&self, id: &str) -> Result<()> {
        sqlx::query("DELETE FROM video_extracts WHERE id = ?")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Populate transcript text for a video extract from transcript segments
    pub async fn populate_video_extract_transcript(
        &self,
        extract: &mut crate::models::VideoExtract,
    ) -> Result<()> {
        if extract.transcript_text.is_some() {
            return Ok(());
        }

        if let Some((_, segments_json)) = self.get_video_transcript(&extract.document_id).await? {
            let segments: Vec<crate::youtube::TranscriptSegment> =
                serde_json::from_str(&segments_json).map_err(|e| {
                    crate::error::PlethoraError::Internal(format!(
                        "Failed to parse transcript segments: {}",
                        e
                    ))
                })?;

            // Filter segments within the extract's time range and concatenate
            let transcript_text: String = segments
                .iter()
                .filter(|seg| {
                    seg.start >= extract.start_time
                        && (seg.start + seg.duration) <= extract.end_time
                })
                .map(|seg| seg.text.trim())
                .filter(|text| !text.is_empty())
                .collect::<Vec<_>>()
                .join(" ");

            if !transcript_text.is_empty() {
                extract.transcript_text = Some(transcript_text);
            }
        }

        Ok(())
    }

    fn parse_job_status(s: &str) -> TranscriptionJobStatus {
        match s {
            "pending" => TranscriptionJobStatus::Pending,
            "processing" => TranscriptionJobStatus::Processing,
            "completed" => TranscriptionJobStatus::Completed,
            "failed" => TranscriptionJobStatus::Failed,
            "cancelled" => TranscriptionJobStatus::Cancelled,
            _ => TranscriptionJobStatus::Pending,
        }
    }

    const TRANSCRIPTION_QUEUE_COLUMNS: &str =
        "id, document_id, chapter_id, audio_path, provider, model_id, language, status, error_message, priority, created_at, started_at, completed_at, retry_count, progress, processed_duration_ms, total_duration_ms, transcription_mode, session_id, asset_id, transcript_revision, executor, plan_json, lease_owner, lease_expires_at, cancel_epoch, blocked_reason, authorization_json";

    pub async fn enqueue_transcription(&self, entry: &TranscriptionQueueEntry) -> Result<()> {
        let status_str = match entry.status {
            TranscriptionJobStatus::Pending => "pending",
            TranscriptionJobStatus::Processing => "processing",
            TranscriptionJobStatus::Completed => "completed",
            TranscriptionJobStatus::Failed => "failed",
            TranscriptionJobStatus::Cancelled => "cancelled",
        };
        sqlx::query(
            "INSERT INTO transcription_queue (id, document_id, chapter_id, audio_path, provider, model_id, language, status, error_message, priority, created_at, started_at, completed_at, retry_count, progress, processed_duration_ms, total_duration_ms, transcription_mode, session_id, asset_id, transcript_revision, executor, plan_json, lease_owner, lease_expires_at, cancel_epoch, blocked_reason, authorization_json) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28)"
        )
        .bind(&entry.id)
        .bind(&entry.document_id)
        .bind(&entry.chapter_id)
        .bind(&entry.audio_path)
        .bind(&entry.provider)
        .bind(&entry.model_id)
        .bind(&entry.language)
        .bind(status_str)
        .bind(&entry.error_message)
        .bind(entry.priority)
        .bind(entry.created_at.to_rfc3339())
        .bind(entry.started_at.map(|t| t.to_rfc3339()))
        .bind(entry.completed_at.map(|t| t.to_rfc3339()))
        .bind(entry.retry_count)
        .bind(entry.progress)
        .bind(entry.processed_duration_ms)
        .bind(entry.total_duration_ms)
        .bind(&entry.transcription_mode)
        .bind(&entry.session_id)
        .bind(&entry.asset_id)
        .bind(entry.transcript_revision)
        .bind(&entry.executor)
        .bind(&entry.plan_json)
        .bind(&entry.lease_owner)
        .bind(entry.lease_expires_at)
        .bind(entry.cancel_epoch)
        .bind(&entry.blocked_reason)
        .bind(&entry.authorization_json)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    pub async fn dequeue_next_transcription(&self) -> Result<Option<TranscriptionQueueEntry>> {
        let query = format!(
            "SELECT {} FROM transcription_queue WHERE status = 'pending' AND (executor IS NULL OR executor = 'rust-local') ORDER BY priority DESC, created_at ASC LIMIT 1",
            Self::TRANSCRIPTION_QUEUE_COLUMNS
        );
        let row = sqlx::query_as::<_, TranscriptionQueueDbRow>(&query)
            .fetch_optional(self.pool())
            .await?;

        Ok(row.map(TranscriptionQueueDbRow::into_entry))
    }

    pub async fn update_transcription_status(
        &self,
        id: &str,
        status: TranscriptionJobStatus,
        error_message: Option<&str>,
        progress: Option<i32>,
    ) -> Result<()> {
        let status_str = match status {
            TranscriptionJobStatus::Pending => "pending",
            TranscriptionJobStatus::Processing => "processing",
            TranscriptionJobStatus::Completed => "completed",
            TranscriptionJobStatus::Failed => "failed",
            TranscriptionJobStatus::Cancelled => "cancelled",
        };
        let now = Utc::now().to_rfc3339();

        match status {
            TranscriptionJobStatus::Processing => {
                sqlx::query("UPDATE transcription_queue SET status = ?1, started_at = ?2, progress = ?3 WHERE id = ?4")
                    .bind(status_str)
                    .bind(&now)
                    .bind(progress.unwrap_or(0))
                    .bind(id)
                    .execute(self.pool())
                    .await?;
            }
            TranscriptionJobStatus::Completed => {
                sqlx::query("UPDATE transcription_queue SET status = ?1, completed_at = ?2, progress = ?3, lease_owner = NULL, lease_expires_at = NULL WHERE id = ?4")
                    .bind(status_str)
                    .bind(&now)
                    .bind(progress.unwrap_or(100))
                    .bind(id)
                    .execute(self.pool())
                    .await?;
            }
            TranscriptionJobStatus::Failed => {
                sqlx::query("UPDATE transcription_queue SET status = ?1, error_message = ?2, retry_count = retry_count + 1, lease_owner = NULL, lease_expires_at = NULL WHERE id = ?3")
                    .bind(status_str)
                    .bind(error_message)
                    .bind(id)
                    .execute(self.pool())
                    .await?;
            }
            _ => {
                sqlx::query("UPDATE transcription_queue SET status = ?1 WHERE id = ?2")
                    .bind(status_str)
                    .bind(id)
                    .execute(self.pool())
                    .await?;
            }
        }
        Ok(())
    }

    pub async fn reset_transcription_to_pending(&self, id: &str, retry_count: i32) -> Result<()> {
        sqlx::query("UPDATE transcription_queue SET status = 'pending', retry_count = ?1, error_message = NULL, started_at = NULL, lease_owner = NULL, lease_expires_at = NULL WHERE id = ?2")
            .bind(retry_count)
            .bind(id)
            .execute(self.pool())
            .await?;
        Ok(())
    }

    pub async fn get_transcription_queue_entry(
        &self,
        document_id: &str,
    ) -> Result<Option<TranscriptionQueueEntry>> {
        let query = format!(
            "SELECT {} FROM transcription_queue WHERE document_id = ?1 ORDER BY created_at DESC LIMIT 1",
            Self::TRANSCRIPTION_QUEUE_COLUMNS
        );
        let row = sqlx::query_as::<_, TranscriptionQueueDbRow>(&query)
            .bind(document_id)
            .fetch_optional(self.pool())
            .await?;

        Ok(row.map(TranscriptionQueueDbRow::into_entry))
    }

    pub async fn get_transcription_queue_entry_by_id(
        &self,
        id: &str,
    ) -> Result<Option<TranscriptionQueueEntry>> {
        let query = format!(
            "SELECT {} FROM transcription_queue WHERE id = ?1 LIMIT 1",
            Self::TRANSCRIPTION_QUEUE_COLUMNS
        );
        let row = sqlx::query_as::<_, TranscriptionQueueDbRow>(&query)
            .bind(id)
            .fetch_optional(self.pool())
            .await?;

        Ok(row.map(TranscriptionQueueDbRow::into_entry))
    }

    pub async fn get_transcription_queue_entry_by_session(
        &self,
        session_id: &str,
        revision: i64,
    ) -> Result<Option<TranscriptionQueueEntry>> {
        let query = format!(
            "SELECT {} FROM transcription_queue WHERE session_id = ?1 AND transcript_revision = ?2 ORDER BY created_at DESC LIMIT 1",
            Self::TRANSCRIPTION_QUEUE_COLUMNS
        );
        let row = sqlx::query_as::<_, TranscriptionQueueDbRow>(&query)
            .bind(session_id)
            .bind(revision)
            .fetch_optional(self.pool())
            .await?;

        Ok(row.map(TranscriptionQueueDbRow::into_entry))
    }

    pub async fn claim_transcription_job(
        &self,
        worker_id: &str,
        lease_duration_ms: i64,
        supported_executors: &[String],
    ) -> Result<Option<TranscriptionQueueEntry>> {
        let now = Utc::now().timestamp_millis();
        let new_expires_at = now + lease_duration_ms;
        let started_at = Utc::now().to_rfc3339();

        let mut tx = self.pool().begin().await?;

        let mut query_str = format!(
            "SELECT {} FROM transcription_queue WHERE (status = 'pending' OR (status = 'processing' AND lease_expires_at IS NOT NULL AND lease_expires_at < ?1))",
            Self::TRANSCRIPTION_QUEUE_COLUMNS
        );
        if !supported_executors.is_empty() {
            let placeholders: Vec<String> = (0..supported_executors.len())
                .map(|i| format!("?{}", i + 2))
                .collect();
            query_str.push_str(&format!(" AND executor IN ({})", placeholders.join(",")));
        }
        query_str.push_str(" ORDER BY priority DESC, created_at ASC LIMIT 1");

        let mut q = sqlx::query_as::<_, TranscriptionQueueDbRow>(&query_str).bind(now);
        for exec in supported_executors {
            q = q.bind(exec);
        }

        let candidate = q.fetch_optional(&mut *tx).await?;

        let entry = match candidate {
            Some(row) => row.into_entry(),
            None => {
                tx.commit().await?;
                return Ok(None);
            }
        };

        // CAS update: claim only if it is still pending or expired with the same cancel_epoch
        let update_res = sqlx::query(
            r#"
            UPDATE transcription_queue
            SET status = 'processing',
                lease_owner = ?1,
                lease_expires_at = ?2,
                started_at = COALESCE(started_at, ?3)
            WHERE id = ?4
              AND cancel_epoch = ?5
              AND (status = 'pending' OR (status = 'processing' AND lease_expires_at IS NOT NULL AND lease_expires_at < ?6))
            "#,
        )
        .bind(worker_id)
        .bind(new_expires_at)
        .bind(&started_at)
        .bind(&entry.id)
        .bind(entry.cancel_epoch)
        .bind(now)
        .execute(&mut *tx)
        .await?;

        if update_res.rows_affected() == 0 {
            tx.commit().await?;
            return Ok(None);
        }

        tx.commit().await?;

        let claimed = self.get_transcription_queue_entry_by_id(&entry.id).await?;
        Ok(claimed)
    }

    pub async fn claim_transcription_job_by_id(
        &self,
        id: &str,
        worker_id: &str,
        lease_duration_ms: i64,
    ) -> Result<Option<TranscriptionQueueEntry>> {
        let now = Utc::now().timestamp_millis();
        let new_expires_at = now + lease_duration_ms;
        let started_at = Utc::now().to_rfc3339();

        let update_res = sqlx::query(
            r#"
            UPDATE transcription_queue
            SET status = 'processing',
                lease_owner = ?1,
                lease_expires_at = ?2,
                started_at = COALESCE(started_at, ?3)
            WHERE id = ?4
              AND (status = 'pending' OR (status = 'processing' AND lease_expires_at IS NOT NULL AND lease_expires_at < ?5))
            "#,
        )
        .bind(worker_id)
        .bind(new_expires_at)
        .bind(&started_at)
        .bind(id)
        .bind(now)
        .execute(self.pool())
        .await?;

        if update_res.rows_affected() == 0 {
            return Ok(None);
        }

        self.get_transcription_queue_entry_by_id(id).await
    }

    pub async fn renew_transcription_lease(
        &self,
        id: &str,
        worker_id: &str,
        lease_duration_ms: i64,
        expected_cancel_epoch: i64,
    ) -> Result<bool> {
        let new_expires_at = Utc::now().timestamp_millis() + lease_duration_ms;
        let res = sqlx::query(
            "UPDATE transcription_queue SET lease_expires_at = ?1 WHERE id = ?2 AND lease_owner = ?3 AND status = 'processing' AND cancel_epoch = ?4"
        )
        .bind(new_expires_at)
        .bind(id)
        .bind(worker_id)
        .bind(expected_cancel_epoch)
        .execute(self.pool())
        .await?;

        Ok(res.rows_affected() > 0)
    }

    pub async fn update_transcription_progress_with_lease(
        &self,
        id: &str,
        worker_id: &str,
        progress: i32,
        processed_duration_ms: Option<i64>,
        total_duration_ms: Option<i64>,
        expected_cancel_epoch: i64,
    ) -> Result<bool> {
        let res = sqlx::query(
            r#"
            UPDATE transcription_queue
            SET progress = ?1,
                processed_duration_ms = COALESCE(?2, processed_duration_ms),
                total_duration_ms = COALESCE(?3, total_duration_ms)
            WHERE id = ?4 AND lease_owner = ?5 AND status = 'processing' AND cancel_epoch = ?6
            "#,
        )
        .bind(progress)
        .bind(processed_duration_ms)
        .bind(total_duration_ms)
        .bind(id)
        .bind(worker_id)
        .bind(expected_cancel_epoch)
        .execute(self.pool())
        .await?;

        Ok(res.rows_affected() > 0)
    }

    pub async fn complete_transcription_job_with_lease(
        &self,
        id: &str,
        worker_id: &str,
        expected_cancel_epoch: i64,
    ) -> Result<bool> {
        let now = Utc::now().to_rfc3339();
        let res = sqlx::query(
            r#"
            UPDATE transcription_queue
            SET status = 'completed',
                completed_at = ?1,
                progress = 100,
                lease_owner = NULL,
                lease_expires_at = NULL
            WHERE id = ?2 AND lease_owner = ?3 AND status = 'processing' AND cancel_epoch = ?4
            "#,
        )
        .bind(&now)
        .bind(id)
        .bind(worker_id)
        .bind(expected_cancel_epoch)
        .execute(self.pool())
        .await?;

        Ok(res.rows_affected() > 0)
    }

    pub async fn fail_transcription_job_with_lease(
        &self,
        id: &str,
        worker_id: &str,
        error_message: &str,
        expected_cancel_epoch: i64,
    ) -> Result<bool> {
        let res = sqlx::query(
            r#"
            UPDATE transcription_queue
            SET status = 'failed',
                error_message = ?1,
                retry_count = retry_count + 1,
                lease_owner = NULL,
                lease_expires_at = NULL
            WHERE id = ?2 AND lease_owner = ?3 AND status = 'processing' AND cancel_epoch = ?4
            "#,
        )
        .bind(error_message)
        .bind(id)
        .bind(worker_id)
        .bind(expected_cancel_epoch)
        .execute(self.pool())
        .await?;

        Ok(res.rows_affected() > 0)
    }

    pub async fn get_transcription_queue_by_status(
        &self,
        status: TranscriptionJobStatus,
    ) -> Result<Vec<TranscriptionQueueEntry>> {
        let status_str = match status {
            TranscriptionJobStatus::Pending => "pending",
            TranscriptionJobStatus::Processing => "processing",
            TranscriptionJobStatus::Completed => "completed",
            TranscriptionJobStatus::Failed => "failed",
            TranscriptionJobStatus::Cancelled => "cancelled",
        };
        let query = format!(
            "SELECT {} FROM transcription_queue WHERE status = ?1 ORDER BY priority DESC, created_at ASC",
            Self::TRANSCRIPTION_QUEUE_COLUMNS
        );
        let rows = sqlx::query_as::<_, TranscriptionQueueDbRow>(&query)
            .bind(status_str)
            .fetch_all(self.pool())
            .await?;

        Ok(rows
            .into_iter()
            .map(TranscriptionQueueDbRow::into_entry)
            .collect())
    }

    pub async fn get_full_transcription_queue(
        &self,
    ) -> Result<Vec<TranscriptionQueueEntryWithDoc>> {
        let query = format!(
            "SELECT {}, COALESCE(d.title, 'Unknown') as document_title FROM transcription_queue tq LEFT JOIN documents d ON tq.document_id = d.id ORDER BY tq.priority DESC, tq.created_at ASC",
            Self::TRANSCRIPTION_QUEUE_COLUMNS
                .split(',')
                .map(|col| format!("tq.{}", col.trim()))
                .collect::<Vec<_>>()
                .join(", ")
        );
        let rows = sqlx::query_as::<_, FullTranscriptionQueueDbRow>(&query)
            .fetch_all(self.pool())
            .await?;

        Ok(rows
            .into_iter()
            .map(FullTranscriptionQueueDbRow::into_entry_with_doc)
            .collect())
    }

    pub async fn cancel_transcription_job(&self, id: &str) -> Result<()> {
        sqlx::query(
            "UPDATE transcription_queue SET status = 'cancelled', cancel_epoch = cancel_epoch + 1, lease_owner = NULL, lease_expires_at = NULL WHERE id = ?1"
        )
            .bind(id)
            .execute(self.pool())
            .await?;
        Ok(())
    }

    pub async fn get_untranscribed_media_documents(&self) -> Result<Vec<(String, String, String)>> {
        let rows = sqlx::query_as::<_, (String, String, String)>(
            "SELECT d.id, d.title, d.file_path FROM documents d WHERE d.file_type IN ('audio', 'video') AND (d.content IS NULL OR d.content = '') AND d.id NOT IN (SELECT document_id FROM transcription_queue WHERE status IN ('pending', 'processing', 'completed'))"
        )
        .fetch_all(self.pool())
        .await?;
        Ok(rows)
    }

    pub async fn reset_processing_transcriptions(&self) -> Result<()> {
        sqlx::query("UPDATE transcription_queue SET status = 'pending', started_at = NULL WHERE status = 'processing'")
            .execute(self.pool())
            .await?;
        Ok(())
    }

    pub async fn update_transcription_progress(
        &self,
        id: &str,
        progress: i32,
        processed_duration_ms: Option<i64>,
        total_duration_ms: Option<i64>,
    ) -> Result<()> {
        sqlx::query(
            "UPDATE transcription_queue SET progress = ?1, processed_duration_ms = COALESCE(?2, processed_duration_ms), total_duration_ms = COALESCE(?3, total_duration_ms) WHERE id = ?4",
        )
        .bind(progress)
        .bind(processed_duration_ms)
        .bind(total_duration_ms)
        .bind(id)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    pub async fn delete_transcription_queue_by_status(&self, statuses: &[String]) -> Result<u64> {
        if statuses.is_empty() {
            return Ok(0);
        }
        let placeholders: Vec<String> = statuses
            .iter()
            .enumerate()
            .map(|(i, _)| format!("?{}", i + 1))
            .collect();
        let query = format!(
            "DELETE FROM transcription_queue WHERE status IN ({})",
            placeholders.join(",")
        );
        let mut q = sqlx::query(&query);
        for status in statuses {
            q = q.bind(status);
        }
        let result = q.execute(self.pool()).await?;
        Ok(result.rows_affected())
    }

    pub async fn delete_transcription_queue_entry(&self, id: &str) -> Result<bool> {
        let result = sqlx::query("DELETE FROM transcription_queue WHERE id = ?1")
            .bind(id)
            .execute(self.pool())
            .await?;
        Ok(result.rows_affected() > 0)
    }

    // ── Podcast feed operations ──────────────────────────────────────────────

    pub async fn insert_podcast_feed(
        &self,
        feed: &crate::models::podcast::PodcastFeed,
    ) -> Result<()> {
        sqlx::query(
            r#"
            INSERT INTO podcast_feeds (
                id, title, description, image_url, author, language,
                link, feed_url, last_fetched, subscribed_at, sort_order,
                auto_transcribe, transcribe_language
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
            "#,
        )
        .bind(&feed.id)
        .bind(&feed.title)
        .bind(&feed.description)
        .bind(&feed.image_url)
        .bind(&feed.author)
        .bind(&feed.language)
        .bind(&feed.link)
        .bind(&feed.feed_url)
        .bind(&feed.last_fetched)
        .bind(&feed.subscribed_at)
        .bind(feed.sort_order)
        .bind(feed.auto_transcribe as i32)
        .bind(&feed.transcribe_language)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    pub async fn get_podcast_feed(
        &self,
        id: &str,
    ) -> Result<Option<crate::models::podcast::PodcastFeed>> {
        let row = sqlx::query("SELECT * FROM podcast_feeds WHERE id = ?")
            .bind(id)
            .fetch_optional(self.pool())
            .await?;

        match row {
            Some(row) => Ok(Some(map_row_to_podcast_feed(&row))),
            None => Ok(None),
        }
    }

    /// Get-or-create the "NotebookLM Imports" podcast feed used as the home
    /// for imported audio artifacts. Deduplicated by a synthetic feed_url so
    /// repeated imports reuse one feed rather than creating duplicates.
    pub async fn ensure_notebooklm_podcast_feed(
        &self,
    ) -> Result<crate::models::podcast::PodcastFeed> {
        const FEED_URL: &str = "notebooklm://imports";
        if let Some(feed) = self.get_podcast_feed_by_url(FEED_URL).await? {
            return Ok(feed);
        }
        let now = Utc::now().to_rfc3339();
        let feed = crate::models::podcast::PodcastFeed {
            id: uuid::Uuid::new_v4().to_string(),
            title: "NotebookLM Imports".to_string(),
            description: Some(
                "Audio Overviews and podcasts imported from NotebookLM artifacts.".to_string(),
            ),
            image_url: None,
            author: None,
            language: None,
            link: None,
            feed_url: FEED_URL.to_string(),
            last_fetched: Some(now.clone()),
            subscribed_at: now,
            sort_order: i32::MAX,
            auto_transcribe: false,
            transcribe_language: None,
        };
        self.insert_podcast_feed(&feed).await?;
        Ok(feed)
    }

    pub async fn get_podcast_feed_by_url(
        &self,
        feed_url: &str,
    ) -> Result<Option<crate::models::podcast::PodcastFeed>> {
        let row = sqlx::query("SELECT * FROM podcast_feeds WHERE feed_url = ?")
            .bind(feed_url)
            .fetch_optional(self.pool())
            .await?;

        match row {
            Some(row) => Ok(Some(map_row_to_podcast_feed(&row))),
            None => Ok(None),
        }
    }

    pub async fn get_podcast_feeds(&self) -> Result<Vec<crate::models::podcast::PodcastFeed>> {
        let rows = sqlx::query("SELECT * FROM podcast_feeds ORDER BY sort_order, subscribed_at")
            .fetch_all(self.pool())
            .await?;

        Ok(rows.iter().map(map_row_to_podcast_feed).collect())
    }

    pub async fn rename_podcast_feed(&self, id: &str, new_title: &str) -> Result<()> {
        sqlx::query("UPDATE podcast_feeds SET title = ?1 WHERE id = ?2")
            .bind(new_title)
            .bind(id)
            .execute(self.pool())
            .await?;
        Ok(())
    }

    pub async fn delete_podcast_feed(&self, id: &str) -> Result<()> {
        let now_ts = Utc::now().timestamp();
        let retention_ts = now_ts + 30 * 24 * 3600;
        let episode_ids: Vec<String> = sqlx::query_scalar::<_, String>(
            "SELECT id FROM podcast_episodes WHERE feed_id = ?1",
        )
        .bind(id)
        .fetch_all(self.pool())
        .await
        .unwrap_or_default();
        for media_id in &episode_ids {
            let _ = sqlx::query(
                "UPDATE language_occurrences
                 SET orphan_state = 'orphaned', orphaned_at = ?1,
                     retention_expires_at = COALESCE(retention_expires_at, ?2)
                 WHERE media_id = ?3 AND orphan_state = 'live'",
            )
            .bind(now_ts)
            .bind(retention_ts)
            .bind(media_id)
            .execute(self.pool())
            .await;
            let _ = sqlx::query(
                "DELETE FROM language_profile_associations WHERE content_type = 'media' AND content_id = ?1",
            )
            .bind(media_id)
            .execute(self.pool())
            .await;
            let _ = sqlx::query(
                "UPDATE language_audio_alignments SET status = 'stale', updated_at = ?1 WHERE media_id = ?2",
            )
            .bind(now_ts)
            .bind(media_id)
            .execute(self.pool())
            .await;
        }
        sqlx::query("DELETE FROM podcast_feeds WHERE id = ?")
            .bind(id)
            .execute(self.pool())
            .await?;
        Ok(())
    }

    pub async fn update_podcast_feed_last_fetched(
        &self,
        id: &str,
        last_fetched: &str,
    ) -> Result<()> {
        sqlx::query("UPDATE podcast_feeds SET last_fetched = ?1 WHERE id = ?2")
            .bind(last_fetched)
            .bind(id)
            .execute(self.pool())
            .await?;
        Ok(())
    }

    pub async fn update_podcast_feed_metadata(
        &self,
        feed: &crate::models::podcast::PodcastFeed,
    ) -> Result<()> {
        sqlx::query(
            r#"
            UPDATE podcast_feeds SET
                title = ?1, description = ?2, image_url = ?3,
                author = ?4, link = ?5
            WHERE id = ?6
            "#,
        )
        .bind(&feed.title)
        .bind(&feed.description)
        .bind(&feed.image_url)
        .bind(&feed.author)
        .bind(&feed.link)
        .bind(&feed.id)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    pub async fn count_podcast_episodes(&self, feed_id: &str) -> Result<i64> {
        let result: (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM podcast_episodes WHERE feed_id = ?")
                .bind(feed_id)
                .fetch_one(self.pool())
                .await?;
        Ok(result.0)
    }

    pub async fn count_unplayed_podcast_episodes(&self, feed_id: &str) -> Result<i64> {
        let result: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM podcast_episodes WHERE feed_id = ? AND played = 0",
        )
        .bind(feed_id)
        .fetch_one(self.pool())
        .await?;
        Ok(result.0)
    }

    pub async fn insert_podcast_episode(
        &self,
        feed_id: &str,
        episode: &crate::models::podcast::ParsedPodcastEpisode,
    ) -> Result<()> {
        let id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            INSERT OR IGNORE INTO podcast_episodes (
                id, feed_id, guid, title, description, published_date,
                duration, audio_url, audio_type, file_size, image_url,
                link, played, playback_position, date_added,
                chapters_url, chapters_type
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 0, 0.0, ?13, ?14, ?15)
            "#,
        )
        .bind(&id)
        .bind(feed_id)
        .bind(&episode.guid)
        .bind(&episode.title)
        .bind(&episode.description)
        .bind(&episode.published_date)
        .bind(episode.duration)
        .bind(&episode.audio_url)
        .bind(&episode.audio_type)
        .bind(episode.file_size)
        .bind(&episode.image_url)
        .bind(&episode.link)
        .bind(&now)
        .bind(&episode.chapters_url)
        .bind(&episode.chapters_type)
        .execute(self.pool())
        .await?;

        if !episode.inline_chapters.is_empty() {
            let mut chaps = episode.inline_chapters.clone();
            for (idx, ch) in chaps.iter_mut().enumerate() {
                ch.episode_id = id.clone();
                if ch.id.is_empty() {
                    ch.id = format!("{}:inline:{}", id, idx);
                }
            }
            let _ = self.upsert_podcast_chapters(&id, &chaps).await;
            let _ = self
                .update_episode_chapters_source(&id, &chaps[0].source)
                .await;
        }
        Ok(())
    }

    /// Insert a podcast episode row with an explicit id, so a library Document
    /// can reference the episode (e.g. an imported NotebookLM audio artifact
    /// whose `metadata.source` is `podcast:<episode-id>`). No-op if the id
    /// already exists.
    pub async fn insert_podcast_episode_with_id(
        &self,
        episode_id: &str,
        feed_id: &str,
        title: &str,
        audio_url: &str,
        duration: Option<i64>,
    ) -> Result<()> {
        let now = Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            INSERT OR IGNORE INTO podcast_episodes (
                id, feed_id, guid, title, description, published_date,
                duration, audio_url, audio_type, file_size, image_url,
                link, played, playback_position, date_added
            ) VALUES (?1, ?2, ?3, ?4, NULL, NULL, ?5, ?6, NULL, NULL, NULL, NULL, 0, 0.0, ?7)
            "#,
        )
        .bind(episode_id)
        .bind(feed_id)
        .bind(episode_id)
        .bind(title)
        .bind(duration)
        .bind(audio_url)
        .bind(&now)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    /// Bulk insert podcast episodes, deduplicating by (feed_id, guid).
    /// Uses INSERT OR IGNORE so existing episodes (with their played/position state) are preserved.
    pub async fn insert_podcast_episodes_bulk(
        &self,
        feed_id: &str,
        episodes: &[crate::models::podcast::ParsedPodcastEpisode],
    ) -> Result<()> {
        if episodes.is_empty() {
            return Ok(());
        }

        let mut tx =
            self.pool().begin().await.map_err(|e| {
                PlethoraError::Internal(format!("Failed to begin transaction: {}", e))
            })?;

        let mut inline_chapters_to_save: Vec<(String, Vec<crate::models::PodcastChapter>)> =
            Vec::new();

        for episode in episodes {
            let id = uuid::Uuid::new_v4().to_string();
            let now = Utc::now().to_rfc3339();

            let res = sqlx::query(
                r#"
                INSERT OR IGNORE INTO podcast_episodes (
                    id, feed_id, guid, title, description, published_date,
                    duration, audio_url, audio_type, file_size, image_url,
                    link, played, playback_position, date_added,
                    chapters_url, chapters_type
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 0, 0.0, ?13, ?14, ?15)
                "#,
            )
            .bind(&id)
            .bind(feed_id)
            .bind(&episode.guid)
            .bind(&episode.title)
            .bind(&episode.description)
            .bind(&episode.published_date)
            .bind(episode.duration)
            .bind(&episode.audio_url)
            .bind(&episode.audio_type)
            .bind(episode.file_size)
            .bind(&episode.image_url)
            .bind(&episode.link)
            .bind(&now)
            .bind(&episode.chapters_url)
            .bind(&episode.chapters_type)
            .execute(&mut *tx)
            .await?;

            if res.rows_affected() > 0 && !episode.inline_chapters.is_empty() {
                let mut chaps = episode.inline_chapters.clone();
                for (idx, ch) in chaps.iter_mut().enumerate() {
                    ch.episode_id = id.clone();
                    if ch.id.is_empty() {
                        ch.id = format!("{}:inline:{}", id, idx);
                    }
                }
                inline_chapters_to_save.push((id, chaps));
            }
        }

        tx.commit()
            .await
            .map_err(|e| PlethoraError::Internal(format!("Failed to commit bulk insert: {}", e)))?;

        for (ep_id, chaps) in inline_chapters_to_save {
            let source = chaps[0].source.clone();
            let _ = self.upsert_podcast_chapters(&ep_id, &chaps).await;
            let _ = self.update_episode_chapters_source(&ep_id, &source).await;
        }

        Ok(())
    }

    pub async fn get_podcast_episodes(
        &self,
        feed_id: Option<&str>,
        include_played: Option<bool>,
    ) -> Result<Vec<crate::models::podcast::PodcastEpisode>> {
        let rows = match (feed_id, include_played) {
            (Some(id), Some(false)) => {
                let sql = "SELECT * FROM podcast_episodes WHERE feed_id = ? AND played = 0 ORDER BY published_date DESC";
                sqlx::query(sql).bind(id).fetch_all(self.pool()).await?
            }
            (Some(id), _) => {
                let sql =
                    "SELECT * FROM podcast_episodes WHERE feed_id = ? ORDER BY published_date DESC";
                sqlx::query(sql).bind(id).fetch_all(self.pool()).await?
            }
            (None, Some(false)) => {
                let sql =
                    "SELECT * FROM podcast_episodes WHERE played = 0 ORDER BY published_date DESC";
                sqlx::query(sql).fetch_all(self.pool()).await?
            }
            (None, _) => {
                let sql = "SELECT * FROM podcast_episodes ORDER BY published_date DESC";
                sqlx::query(sql).fetch_all(self.pool()).await?
            }
        };

        Ok(rows.iter().map(map_row_to_podcast_episode).collect())
    }

    pub async fn update_episode_played(&self, episode_id: &str, played: bool) -> Result<()> {
        sqlx::query("UPDATE podcast_episodes SET played = ?1 WHERE id = ?2")
            .bind(played as i32)
            .bind(episode_id)
            .execute(self.pool())
            .await?;
        Ok(())
    }

    pub async fn update_episode_position(&self, episode_id: &str, position: f64) -> Result<()> {
        sqlx::query("UPDATE podcast_episodes SET playback_position = ?1 WHERE id = ?2")
            .bind(position)
            .bind(episode_id)
            .execute(self.pool())
            .await?;
        Ok(())
    }

    pub async fn get_episode_position(&self, episode_id: &str) -> Result<f64> {
        let result: (f64,) =
            sqlx::query_as("SELECT playback_position FROM podcast_episodes WHERE id = ?")
                .bind(episode_id)
                .fetch_one(self.pool())
                .await?;
        Ok(result.0)
    }

    // ── Podcast transcription helpers ────────────────────────────────────────

    pub async fn get_podcast_episode_by_id(
        &self,
        episode_id: &str,
    ) -> Result<Option<crate::models::podcast::PodcastEpisode>> {
        let row = sqlx::query("SELECT * FROM podcast_episodes WHERE id = ?")
            .bind(episode_id)
            .fetch_optional(self.pool())
            .await?;
        match row {
            Some(row) => Ok(Some(map_row_to_podcast_episode(&row))),
            None => Ok(None),
        }
    }

    pub async fn update_episode_transcript_status(
        &self,
        episode_id: &str,
        status: &str,
        error: Option<&str>,
        transcript: Option<&str>,
    ) -> Result<()> {
        let now = Utc::now().to_rfc3339();
        sqlx::query(
            r#"
            UPDATE podcast_episodes
            SET transcript_status = ?1,
                transcript_error = ?2,
                transcript_text = COALESCE(?3, transcript_text),
                transcribed_at = CASE WHEN ?1 = 'done' THEN ?4 ELSE transcribed_at END
            WHERE id = ?5
            "#,
        )
        .bind(status)
        .bind(error)
        .bind(transcript)
        .bind(&now)
        .bind(episode_id)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    /// Read the on-device transcription checkpoint for a document (Android
    /// STT): how far decoding got and how many segments were persisted before
    /// the last interruption. None when the document has no checkpoint.
    pub async fn get_transcription_checkpoint(
        &self,
        document_id: &str,
    ) -> Result<Option<TranscriptionCheckpoint>> {
        let row = sqlx::query_as::<_, (String, i64, i64)>(
            "SELECT model_id, decode_offset_ms, segment_cursor \
             FROM transcription_checkpoints WHERE document_id = ?",
        )
        .bind(document_id)
        .fetch_optional(self.pool())
        .await?;
        Ok(row.map(
            |(model_id, decode_offset_ms, segment_cursor)| TranscriptionCheckpoint {
                document_id: document_id.to_string(),
                model_id,
                decode_offset_ms,
                segment_cursor,
            },
        ))
    }

    /// Upsert the on-device transcription checkpoint for a document.
    pub async fn save_transcription_checkpoint(
        &self,
        document_id: &str,
        model_id: &str,
        decode_offset_ms: i64,
        segment_cursor: i64,
    ) -> Result<()> {
        let now = Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO transcription_checkpoints \
             (document_id, model_id, decode_offset_ms, segment_cursor, updated_at) \
             VALUES (?, ?, ?, ?, ?) \
             ON CONFLICT(document_id) DO UPDATE SET \
             model_id = excluded.model_id, \
             decode_offset_ms = excluded.decode_offset_ms, \
             segment_cursor = excluded.segment_cursor, \
             updated_at = excluded.updated_at",
        )
        .bind(document_id)
        .bind(model_id)
        .bind(decode_offset_ms)
        .bind(segment_cursor)
        .bind(&now)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    /// Clear the on-device transcription checkpoint once a job completes.
    pub async fn clear_transcription_checkpoint(&self, document_id: &str) -> Result<()> {
        sqlx::query("DELETE FROM transcription_checkpoints WHERE document_id = ?")
            .bind(document_id)
            .execute(self.pool())
            .await?;
        Ok(())
    }

    /// Replace the per-segment + word-level timings for a podcast episode.
    /// Called after transcription (local Whisper or Groq) completes with real
    /// `start_ms`/`end_ms` per segment (and, when available from Groq word-level
    /// transcription, the per-word timings as JSON). Existing rows for the
    /// episode are deleted first so re-transcription replaces cleanly.
    pub async fn save_podcast_transcript_segments(
        &self,
        episode_id: &str,
        segments: &[crate::transcription::engine::TranscriptSegment],
        word_timings_by_segment: &[Option<String>],
    ) -> Result<()> {
        let mut tx = self.pool().begin().await?;
        sqlx::query("DELETE FROM podcast_transcript_segments WHERE episode_id = ?")
            .bind(episode_id)
            .execute(&mut *tx)
            .await?;
        for (idx, seg) in segments.iter().enumerate() {
            let words = word_timings_by_segment.get(idx).cloned().flatten();
            sqlx::query(
                r#"
                INSERT INTO podcast_transcript_segments
                    (episode_id, segment_index, start_ms, end_ms, text, word_timings_json)
                VALUES (?, ?, ?, ?, ?, ?)
                "#,
            )
            .bind(episode_id)
            .bind(idx as i64)
            .bind(seg.start_ms)
            .bind(seg.end_ms)
            .bind(&seg.text)
            .bind(words.as_deref())
            .execute(&mut *tx)
            .await?;
        }
        let full_text = segments
            .iter()
            .map(|s| s.text.trim())
            .filter(|t| !t.is_empty())
            .collect::<Vec<_>>()
            .join(" ");
        if !full_text.is_empty() {
            let doc_ids = find_podcast_episode_document_ids(&mut *tx, episode_id).await?;
            for doc_id in doc_ids {
                sync_document_transcript_content(&mut *tx, &doc_id, &full_text).await?;
            }
        }
        tx.commit().await?;
        Ok(())
    }

    /// Fetch the persisted per-segment timings (with optional word timings) for
    /// a podcast episode, ordered by start time. Returns an empty vec when no
    /// real segments have been stored yet (caller falls back to the blob split).
    pub async fn get_podcast_transcript_segments(
        &self,
        episode_id: &str,
    ) -> Result<Vec<crate::transcription::engine::TranscriptSegment>> {
        let rows = sqlx::query_as::<_, PodcastTranscriptSegmentRow>(
            r#"
            SELECT start_ms, end_ms, text, word_timings_json
            FROM podcast_transcript_segments
            WHERE episode_id = ?
            ORDER BY start_ms ASC
            "#,
        )
        .bind(episode_id)
        .fetch_all(self.pool())
        .await?;
        Ok(rows
            .into_iter()
            .map(|r| crate::transcription::engine::TranscriptSegment {
                start_ms: r.start_ms,
                end_ms: r.end_ms,
                text: r.text,
                confidence: r.word_timings_json.as_deref().map(|_| 1.0).unwrap_or(0.0),
                words_json: r.word_timings_json,
            })
            .collect())
    }

    /// Fetch the per-word timings JSON for a specific segment (by start_ms) of a
    /// podcast episode. Used for word-level (karaoke) highlighting when Groq
    /// word-level transcription provided timings. Returns None when only
    /// segment-level timings are available.
    pub async fn get_podcast_segment_word_timings(
        &self,
        episode_id: &str,
        start_ms: i64,
    ) -> Result<Option<String>> {
        let row: Option<(Option<String>,)> = sqlx::query_as(
            "SELECT word_timings_json FROM podcast_transcript_segments WHERE episode_id = ? AND start_ms = ? LIMIT 1",
        )
        .bind(episode_id)
        .bind(start_ms)
        .fetch_optional(self.pool())
        .await?;
        Ok(row.and_then(|(w,)| w))
    }

    /// Fetch the persisted per-segment timings INCLUDING the per-word timings
    /// JSON for a podcast episode, ordered by start time. Returns the
    /// TranscriptSegmentInfo shape (start_ms/end_ms/text/word_timings_json) so
    /// the API response carries word-level data straight to the viewer. Returns
    /// an empty vec when no real segments are stored (caller falls back to blob).
    pub async fn get_podcast_transcript_segments_with_words(
        &self,
        episode_id: &str,
    ) -> Result<Vec<crate::commands::podcast::TranscriptSegmentInfo>> {
        let rows = sqlx::query_as::<_, PodcastTranscriptSegmentWithWordsRow>(
            r#"
            SELECT start_ms, end_ms, text, word_timings_json
            FROM podcast_transcript_segments
            WHERE episode_id = ?
            ORDER BY start_ms ASC
            "#,
        )
        .bind(episode_id)
        .fetch_all(self.pool())
        .await?;
        Ok(rows
            .into_iter()
            .map(|r| crate::commands::podcast::TranscriptSegmentInfo {
                start_ms: r.start_ms,
                end_ms: r.end_ms,
                text: r.text,
                word_timings_json: r.word_timings_json,
            })
            .collect())
    }

    pub async fn set_feed_auto_transcribe(
        &self,
        feed_id: &str,
        enabled: bool,
        language: Option<&str>,
    ) -> Result<()> {
        sqlx::query(
            "UPDATE podcast_feeds SET auto_transcribe = ?1, transcribe_language = ?2 WHERE id = ?3",
        )
        .bind(enabled as i32)
        .bind(language)
        .bind(feed_id)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    pub async fn get_untranscribed_episodes(
        &self,
        feed_id: &str,
    ) -> Result<Vec<crate::models::podcast::PodcastEpisode>> {
        let rows = sqlx::query(
            r#"
            SELECT * FROM podcast_episodes
            WHERE feed_id = ?
              AND (transcript_status IS NULL OR transcript_status = 'none')
              AND audio_url IS NOT NULL
              AND audio_url != ''
            ORDER BY published_date DESC
            "#,
        )
        .bind(feed_id)
        .fetch_all(self.pool())
        .await?;
        Ok(rows.iter().map(map_row_to_podcast_episode).collect())
    }

    // ===========================================================================
    // Tag-Aware Scheduling (TAS) — Tag CRUD
    // ===========================================================================

    /// Sync tags: scan all items for tag names and insert any that don't yet
    /// exist in the `tags` table. Returns the count of newly created tags.
    pub async fn sync_tags_from_items(&self) -> Result<usize> {
        // Collect all unique tag names from learning_items, extracts, and documents
        let mut all_names = std::collections::HashSet::new();

        // From learning_items
        let item_rows = sqlx::query("SELECT tags FROM learning_items")
            .fetch_all(self.pool())
            .await?;
        for row in &item_rows {
            let tags_json: String = row.try_get("tags").unwrap_or_else(|_| "[]".into());
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
            all_names.extend(tags);
        }

        // From extracts
        let extract_rows = sqlx::query("SELECT tags FROM extracts")
            .fetch_all(self.pool())
            .await?;
        for row in &extract_rows {
            let tags_json: String = row.try_get("tags").unwrap_or_else(|_| "[]".into());
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
            all_names.extend(tags);
        }

        // From documents
        let doc_rows = sqlx::query("SELECT tags FROM documents")
            .fetch_all(self.pool())
            .await?;
        for row in &doc_rows {
            let tags_json: String = row.try_get("tags").unwrap_or_else(|_| "[]".into());
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
            all_names.extend(tags);
        }

        // Get existing tag names
        let existing_rows = sqlx::query("SELECT name FROM tags")
            .fetch_all(self.pool())
            .await?;
        let existing_names: std::collections::HashSet<String> = existing_rows
            .iter()
            .map(|r: &sqlx::sqlite::SqliteRow| r.get("name"))
            .collect();

        // Insert new tags
        let now = chrono::Utc::now().to_rfc3339();
        let mut created = 0usize;

        for name in &all_names {
            if existing_names.contains(name) {
                continue;
            }
            let id = uuid::Uuid::new_v4().to_string();
            sqlx::query(
                "INSERT INTO tags (id, name, prerequisites, maturity_threshold, item_count, mature_count, date_created, date_modified)
                 VALUES (?, ?, '[]', 0.8, 0, 0, ?, ?)"
            )
            .bind(&id)
            .bind(name)
            .bind(&now)
            .bind(&now)
            .execute(self.pool())
            .await?;
            created += 1;
        }

        // Update item counts for all tags
        for name in &all_names {
            let tag = self.get_tag_by_name(name).await?;
            if let Some(tag) = tag {
                let items = self.get_learning_items_for_tag(name).await?;
                let stabilities: Vec<Option<f64>> = items
                    .iter()
                    .map(|item| item.memory_state.as_ref().map(|ms| ms.stability))
                    .collect();
                let stats = crate::tas::maturity::recompute_tag_stability_stats(&stabilities, &tag);
                self.update_tag_stability_stats(
                    &tag.id,
                    stats.item_count,
                    stats.avg_stability,
                    stats.mature_count,
                )
                .await?;
            }
        }

        Ok(created)
    }

    /// Get a tag by name
    pub async fn get_tag_by_name(&self, name: &str) -> Result<Option<crate::models::Tag>> {
        let row = sqlx::query(
            "SELECT id, name, prerequisites, maturity_threshold, centroid, coherence,
                    item_count, avg_stability, mature_count, date_created, date_modified
             FROM tags WHERE name = ?",
        )
        .bind(name)
        .fetch_optional(self.pool())
        .await?;

        match row {
            Some(row) => {
                let prereqs_json: String =
                    row.try_get("prerequisites").unwrap_or_else(|_| "[]".into());
                let prerequisites: Vec<String> =
                    serde_json::from_str(&prereqs_json).unwrap_or_default();
                let centroid_blob: Option<Vec<u8>> = row.try_get("centroid").ok();
                let centroid: Option<Vec<f32>> = centroid_blob.and_then(|b| {
                    if b.len() % 4 != 0 {
                        return None;
                    }
                    let mut vec = Vec::with_capacity(b.len() / 4);
                    for chunk in b.chunks_exact(4) {
                        vec.push(f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
                    }
                    Some(vec)
                });

                Ok(Some(crate::models::Tag {
                    id: row.try_get("id")?,
                    name: row.try_get("name")?,
                    prerequisites,
                    maturity_threshold: row.try_get("maturity_threshold").unwrap_or(0.8),
                    centroid,
                    coherence: row.try_get("coherence").ok(),
                    item_count: row.try_get("item_count").unwrap_or(0),
                    avg_stability: row.try_get("avg_stability").ok(),
                    mature_count: row.try_get("mature_count").unwrap_or(0),
                    date_created: row.try_get("date_created")?,
                    date_modified: row.try_get("date_modified")?,
                }))
            }
            None => Ok(None),
        }
    }

    pub async fn get_all_tags(&self) -> Result<Vec<crate::models::Tag>> {
        let rows = sqlx::query(
            "SELECT id, name, prerequisites, maturity_threshold, centroid, coherence,
                    item_count, avg_stability, mature_count, date_created, date_modified
             FROM tags ORDER BY name",
        )
        .fetch_all(self.pool())
        .await?;

        let mut tags = Vec::new();
        for row in rows {
            let prereqs_json: String = row.try_get("prerequisites").unwrap_or_else(|_| "[]".into());
            let prerequisites: Vec<String> =
                serde_json::from_str(&prereqs_json).unwrap_or_default();
            let centroid_blob: Option<Vec<u8>> = row.try_get("centroid").ok();
            let centroid: Option<Vec<f32>> = centroid_blob.and_then(|b| {
                if b.len() % 4 != 0 {
                    return None;
                }
                let mut vec = Vec::with_capacity(b.len() / 4);
                for chunk in b.chunks_exact(4) {
                    vec.push(f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
                }
                Some(vec)
            });

            tags.push(crate::models::Tag {
                id: row.try_get("id")?,
                name: row.try_get("name")?,
                prerequisites,
                maturity_threshold: row.try_get("maturity_threshold").unwrap_or(0.8),
                centroid,
                coherence: row.try_get("coherence").ok(),
                item_count: row.try_get("item_count").unwrap_or(0),
                avg_stability: row.try_get("avg_stability").ok(),
                mature_count: row.try_get("mature_count").unwrap_or(0),
                date_created: row.try_get("date_created")?,
                date_modified: row.try_get("date_modified")?,
            });
        }
        Ok(tags)
    }

    pub async fn get_tag(&self, tag_id: &str) -> Result<crate::models::Tag> {
        let row = sqlx::query(
            "SELECT id, name, prerequisites, maturity_threshold, centroid, coherence,
                    item_count, avg_stability, mature_count, date_created, date_modified
             FROM tags WHERE id = ?",
        )
        .bind(tag_id)
        .fetch_optional(self.pool())
        .await?
        .ok_or_else(|| PlethoraError::NotFound(format!("Tag not found: {tag_id}")))?;
        Self::row_to_tag(&row)
    }

    pub async fn set_tag_prerequisites(
        &self,
        tag_id: &str,
        prerequisite_ids: &[String],
    ) -> Result<crate::models::Tag> {
        let prereqs_json = serde_json::to_string(prerequisite_ids).map_err(|e| {
            PlethoraError::Internal(format!("Failed to serialize prerequisites: {e}"))
        })?;
        let now = Utc::now().to_rfc3339();
        let mut tx = self.pool.begin().await?;

        let rows =
            sqlx::query("UPDATE tags SET prerequisites = ?1, date_modified = ?2 WHERE id = ?3")
                .bind(&prereqs_json)
                .bind(&now)
                .bind(tag_id)
                .execute(&mut *tx)
                .await?
                .rows_affected();
        if rows == 0 {
            tx.rollback().await?;
            return Err(PlethoraError::NotFound(format!("Tag not found: {tag_id}")));
        }

        let row = sqlx::query(
            "SELECT id, name, prerequisites, maturity_threshold, centroid, coherence,
                    item_count, avg_stability, mature_count, date_created, date_modified
             FROM tags WHERE id = ?1",
        )
        .bind(tag_id)
        .fetch_one(&mut *tx)
        .await?;
        let tag = Self::row_to_tag(&row)?;
        let payload = payload::tag_payload(&tag)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Tag,
            tag_id,
            SyncOperation::Update,
            None,
            payload,
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(tag)
    }

    pub async fn upsert_tag(
        &self,
        name: &str,
        prerequisites: &[String],
        maturity_threshold: f64,
    ) -> Result<crate::models::Tag> {
        // Check if tag exists by name
        let existing = sqlx::query("SELECT id FROM tags WHERE name = ?")
            .bind(name)
            .fetch_optional(self.pool())
            .await?;

        let now = Utc::now().to_rfc3339();

        if let Some((id,)) =
            existing.map(|row: sqlx::sqlite::SqliteRow| (row.get::<String, _>("id"),))
        {
            // Update existing
            let prereqs_json = serde_json::to_string(prerequisites).map_err(|e| {
                PlethoraError::Internal(format!("Failed to serialize prerequisites: {e}"))
            })?;
            let mut tx = self.pool.begin().await?;
            sqlx::query(
                "UPDATE tags SET prerequisites = ?, maturity_threshold = ?, date_modified = ? WHERE id = ?"
            )
            .bind(&prereqs_json)
            .bind(maturity_threshold)
            .bind(&now)
            .bind(&id)
            .execute(&mut *tx)
            .await?;
            let row = sqlx::query(
                "SELECT id, name, prerequisites, maturity_threshold, centroid, coherence,
                        item_count, avg_stability, mature_count, date_created, date_modified
                 FROM tags WHERE id = ?1",
            )
            .bind(&id)
            .fetch_one(&mut *tx)
            .await?;
            let tag = Self::row_to_tag(&row)?;
            let item_payload = payload::tag_payload(&tag)
                .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
            journal_entity(
                &mut tx,
                EntityType::Tag,
                &id,
                SyncOperation::Update,
                bootstrap::revision_from_rfc3339(&tag.date_modified),
                item_payload,
            )
            .await?;
            tx.commit().await?;
            notify_after_commit();
            Ok(tag)
        } else {
            // Create new
            let id = uuid::Uuid::new_v4().to_string();
            let prereqs_json = serde_json::to_string(prerequisites).map_err(|e| {
                PlethoraError::Internal(format!("Failed to serialize prerequisites: {e}"))
            })?;
            let mut tx = self.pool.begin().await?;
            sqlx::query(
                "INSERT INTO tags (id, name, prerequisites, maturity_threshold, item_count, mature_count, date_created, date_modified)
                 VALUES (?, ?, ?, ?, 0, 0, ?, ?)"
            )
            .bind(&id)
            .bind(name)
            .bind(&prereqs_json)
            .bind(maturity_threshold)
            .bind(&now)
            .bind(&now)
            .execute(&mut *tx)
            .await?;
            let tag = crate::models::Tag {
                id: id.clone(),
                name: name.to_string(),
                prerequisites: prerequisites.to_vec(),
                maturity_threshold,
                centroid: None,
                coherence: None,
                item_count: 0,
                avg_stability: None,
                mature_count: 0,
                date_created: now.clone(),
                date_modified: now,
            };
            let item_payload = payload::tag_payload(&tag)
                .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
            journal_entity(
                &mut tx,
                EntityType::Tag,
                &id,
                SyncOperation::Create,
                Some(0),
                item_payload,
            )
            .await?;
            tx.commit().await?;
            notify_after_commit();
            Ok(tag)
        }
    }

    pub async fn delete_tag(&self, tag_id: &str) -> Result<()> {
        let tag = self.get_tag(tag_id).await?;

        let mut tx = self.pool.begin().await?;
        let delete_payload = delete_payload("tag", tag_id)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Tag,
            tag_id,
            SyncOperation::Delete,
            bootstrap::revision_from_rfc3339(&tag.date_modified),
            delete_payload,
        )
        .await?;

        let rows = sqlx::query("DELETE FROM tags WHERE id = ?")
            .bind(tag_id)
            .execute(&mut *tx)
            .await?
            .rows_affected();

        if rows == 0 {
            return Err(PlethoraError::NotFound(format!("Tag not found: {tag_id}")));
        }

        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    pub async fn remove_tag_from_prerequisites(&self, tag_id: &str) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let rows = sqlx::query(
            "SELECT id, name, prerequisites, maturity_threshold, centroid, coherence,
                    item_count, avg_stability, mature_count, date_created, date_modified
             FROM tags",
        )
        .fetch_all(&mut *tx)
        .await?;
        let now = Utc::now().to_rfc3339();
        let mut changed = false;

        for row in rows {
            let mut tag = Self::row_to_tag(&row)?;
            if !tag
                .prerequisites
                .iter()
                .any(|prerequisite| prerequisite == tag_id)
            {
                continue;
            }
            tag.prerequisites
                .retain(|prerequisite| prerequisite != tag_id);
            tag.date_modified = now.clone();
            let prereqs_json = serde_json::to_string(&tag.prerequisites).map_err(|e| {
                PlethoraError::Internal(format!("Failed to serialize prerequisites: {e}"))
            })?;
            sqlx::query("UPDATE tags SET prerequisites = ?1, date_modified = ?2 WHERE id = ?3")
                .bind(&prereqs_json)
                .bind(&tag.date_modified)
                .bind(&tag.id)
                .execute(&mut *tx)
                .await?;
            let payload = payload::tag_payload(&tag)
                .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
            journal_entity(
                &mut tx,
                EntityType::Tag,
                &tag.id,
                SyncOperation::Update,
                None,
                payload,
            )
            .await?;
            changed = true;
        }

        tx.commit().await?;
        if changed {
            notify_after_commit();
        }
        Ok(())
    }

    pub async fn get_learning_items_for_tag(
        &self,
        tag_name: &str,
    ) -> Result<Vec<crate::models::LearningItem>> {
        // Learning items store tags as JSON array in a TEXT column
        // We search for tag_name appearing in the JSON array
        let all_items = self.get_all_learning_items().await?;
        Ok(all_items
            .into_iter()
            .filter(|item| item.tags.contains(&tag_name.to_string()))
            .collect())
    }

    /// Generic setting getter (key-value store)
    pub async fn get_setting(&self, key: &str) -> Result<Option<String>> {
        let row = sqlx::query("SELECT value FROM settings WHERE key = ?")
            .bind(key)
            .fetch_optional(self.pool())
            .await?;
        Ok(row.map(|r: sqlx::sqlite::SqliteRow| r.get("value")))
    }

    /// Generic setting setter (key-value store)
    pub async fn set_setting(&self, key: &str, value: &str) -> Result<()> {
        if !is_syncable_setting_key(key) {
            let now = Utc::now().to_rfc3339();
            sqlx::query(
                "INSERT INTO settings (key, value, date_modified) VALUES (?, ?, ?)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, date_modified = excluded.date_modified"
            )
            .bind(key)
            .bind(value)
            .bind(&now)
            .execute(&self.pool)
            .await?;
            return Ok(());
        }

        let now = Utc::now().to_rfc3339();
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "INSERT INTO settings (key, value, date_modified) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, date_modified = excluded.date_modified"
        )
        .bind(key)
        .bind(value)
        .bind(&now)
        .execute(&mut *tx)
        .await?;

        let item_payload = payload::setting_payload(key, value)
            .map_err(|e| PlethoraError::Internal(format!("Sync payload encode failed: {e}")))?;
        journal_entity(
            &mut tx,
            EntityType::Setting,
            key,
            SyncOperation::Update,
            None,
            item_payload,
        )
        .await?;
        tx.commit().await?;
        notify_after_commit();
        Ok(())
    }

    /// Update tag stability stats in the database
    pub async fn update_tag_stability_stats(
        &self,
        tag_id: &str,
        item_count: i32,
        avg_stability: Option<f64>,
        mature_count: i32,
    ) -> Result<()> {
        let now = Utc::now().to_rfc3339();
        sqlx::query(
            "UPDATE tags SET item_count = ?, avg_stability = ?, mature_count = ?, date_modified = ? WHERE id = ?"
        )
        .bind(item_count)
        .bind(avg_stability)
        .bind(mature_count)
        .bind(&now)
        .bind(tag_id)
        .execute(self.pool())
        .await?;
        Ok(())
    }

    /// Compute tag centroids and coherence from existing item embeddings.
    ///
    /// For each tag, collects embeddings of all learning items with that tag,
    /// computes the centroid (mean vector) and coherence (avg pairwise cosine
    /// similarity of items within the tag), and writes them to the `tags` table.
    /// Returns the number of tags updated.
    pub async fn compute_tag_centroids(&self) -> Result<usize> {
        // 1. Load all tags
        let tags = self.get_all_tags().await?;
        if tags.is_empty() {
            return Ok(0);
        }

        // 2. Load all learning items with their tags
        let all_items = self.get_all_learning_items().await?;

        // 3. Build map: learning_item.id -> tags
        let item_tags: std::collections::HashMap<String, Vec<String>> = all_items
            .iter()
            .map(|item| (item.id.clone(), item.tags.clone()))
            .collect();

        // 4. Collect all relevant item IDs and load embeddings in one query
        let all_item_ids: Vec<String> = item_tags.keys().cloned().collect();
        let embeddings = self.get_embeddings_for_items(&all_item_ids).await?;
        let emb_map: std::collections::HashMap<String, &[f32]> = embeddings
            .iter()
            .map(|e| (e.item_id.clone(), e.embedding.as_slice()))
            .collect();

        // 5. For each tag, collect embeddings and compute centroid + coherence
        let now = Utc::now().to_rfc3339();
        let mut updated = 0usize;

        for tag in &tags {
            // Find all items with this tag
            let mut tag_embeddings: Vec<&[f32]> = Vec::new();

            for (item_id, item_tag_list) in &item_tags {
                if item_tag_list.contains(&tag.name) {
                    if let Some(emb) = emb_map.get(item_id.as_str()) {
                        tag_embeddings.push(emb);
                    }
                }
            }

            if tag_embeddings.is_empty() {
                continue;
            }

            // Compute centroid
            let dim = tag_embeddings[0].len();
            if dim == 0 {
                continue;
            }

            let centroid = compute_centroid(&tag_embeddings, dim);
            let coherence = if tag_embeddings.len() >= 2 {
                compute_avg_pairwise_cosine(&tag_embeddings)
            } else {
                // Single item: maximum coherence by definition
                1.0
            };

            // Serialize centroid to blob
            let centroid_blob: Vec<u8> = centroid.iter().flat_map(|v| v.to_le_bytes()).collect();

            // Write to tags table
            sqlx::query(
                "UPDATE tags SET centroid = ?, coherence = ?, date_modified = ? WHERE id = ?",
            )
            .bind(&centroid_blob)
            .bind(coherence)
            .bind(&now)
            .bind(&tag.id)
            .execute(self.pool())
            .await?;

            updated += 1;
        }

        Ok(updated)
    }
}

/// Compute the centroid (element-wise mean) of a set of equal-length vectors.
fn compute_centroid(embeddings: &[&[f32]], dim: usize) -> Vec<f32> {
    let mut centroid = vec![0.0f32; dim];
    let count = embeddings.len() as f32;
    for emb in embeddings {
        for (i, &val) in emb.iter().enumerate() {
            centroid[i] += val;
        }
    }
    for val in &mut centroid {
        *val /= count;
    }
    centroid
}

/// Compute average pairwise cosine similarity among a set of vectors.
fn compute_avg_pairwise_cosine(embeddings: &[&[f32]]) -> f64 {
    let n = embeddings.len();
    if n < 2 {
        return 1.0;
    }
    let mut total: f64 = 0.0;
    let mut pairs: usize = 0;
    for i in 0..n {
        for j in (i + 1)..n {
            let sim = cosine_similarity_f32(embeddings[i], embeddings[j]);
            total += sim as f64;
            pairs += 1;
        }
    }
    total / pairs as f64
}

/// Cosine similarity between two f32 slices.
fn cosine_similarity_f32(a: &[f32], b: &[f32]) -> f32 {
    let (dot, norm_a, norm_b) = a
        .iter()
        .zip(b.iter())
        .fold((0.0f32, 0.0f32, 0.0f32), |(d, na, nb), (&x, &y)| {
            (d + x * y, na + x * x, nb + y * y)
        });
    let denom = (norm_a.sqrt() * norm_b.sqrt()).max(1e-12);
    (dot / denom).clamp(-1.0, 1.0)
}

// Helper structs for podcast transcript segment rows (migration 052).
#[derive(sqlx::FromRow, Debug, Clone)]
struct PodcastTranscriptSegmentRow {
    start_ms: i64,
    end_ms: i64,
    text: String,
    word_timings_json: Option<String>,
}

#[derive(sqlx::FromRow, Debug, Clone)]
struct PodcastTranscriptSegmentWithWordsRow {
    start_ms: i64,
    end_ms: i64,
    text: String,
    word_timings_json: Option<String>,
}

// Helper struct for study statistics rows
#[derive(sqlx::FromRow)]
struct StudyStatsRow {
    id: String,
    date: String,
    cards_reviewed: i32,
    correct_reviews: i32,
    total_study_time: i32,
    new_cards: i32,
    learning_cards: i32,
    review_cards: i32,
}

// ── Podcast row mapping helpers ─────────────────────────────────────────────

use crate::models::podcast::{PodcastEpisode, PodcastFeed};

fn map_row_to_podcast_feed(row: &SqliteRow) -> PodcastFeed {
    PodcastFeed {
        id: row.get("id"),
        title: row.get("title"),
        description: row.try_get("description").ok().flatten(),
        image_url: row.try_get("image_url").ok().flatten(),
        author: row.try_get("author").ok().flatten(),
        language: row.try_get("language").ok().flatten(),
        link: row.try_get("link").ok().flatten(),
        feed_url: row.get("feed_url"),
        last_fetched: row.try_get("last_fetched").ok().flatten(),
        subscribed_at: row.get("subscribed_at"),
        sort_order: row.get("sort_order"),
        auto_transcribe: row.try_get("auto_transcribe").unwrap_or(0) != 0,
        transcribe_language: row.try_get("transcribe_language").ok().flatten(),
    }
}

fn map_row_to_podcast_episode(row: &SqliteRow) -> PodcastEpisode {
    let played: i32 = row.try_get("played").unwrap_or(0);
    PodcastEpisode {
        id: row.get("id"),
        feed_id: row.get("feed_id"),
        guid: row.try_get("guid").ok().flatten(),
        title: row.get("title"),
        description: row.try_get("description").ok().flatten(),
        published_date: row.try_get("published_date").ok().flatten(),
        duration: row.try_get("duration").ok().flatten(),
        audio_url: row.get("audio_url"),
        audio_type: row.try_get("audio_type").ok().flatten(),
        file_size: row.try_get("file_size").ok().flatten(),
        image_url: row.try_get("image_url").ok().flatten(),
        link: row.try_get("link").ok().flatten(),
        played: played != 0,
        playback_position: row.try_get("playback_position").unwrap_or(0.0),
        date_added: row.get("date_added"),
        transcript_text: row.try_get("transcript_text").ok().flatten(),
        transcript_status: row
            .try_get("transcript_status")
            .unwrap_or_else(|_| "none".to_string()),
        transcript_error: row.try_get("transcript_error").ok().flatten(),
        transcribed_at: row.try_get("transcribed_at").ok().flatten(),
        ad_removal_status: row.try_get("ad_removal_status").ok().flatten(),
        clean_transcript_id: row.try_get("clean_transcript_id").ok().flatten(),
        chapters_source: row.try_get("chapters_source").ok().flatten(),
        ad_free_duration_ms: row.try_get("ad_free_duration_ms").ok().flatten(),
        chapters_url: row.try_get("chapters_url").ok().flatten(),
        chapters_type: row.try_get("chapters_type").ok().flatten(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::connection::Database;
    use crate::models::{Document, DocumentMetadata, Extract, FileType, ItemType, LearningItem};
    use sha2::{Digest, Sha256};
    use std::path::PathBuf;

    async fn setup_repo() -> Repository {
        let db = Database::new(PathBuf::from(":memory:")).await.expect("db");
        db.migrate().await.expect("migrate");
        Repository::new(db.pool().clone())
    }

    #[tokio::test]
    async fn share_metadata_merge_preserves_browser_origin_content_and_dates() {
        let repo = setup_repo().await;
        let doc = Document::new(
            "Browser article".into(),
            "https://example.org/article".into(),
            FileType::Html,
        );
        let id = doc.id.clone();
        repo.create_document(&doc).await.unwrap();
        sqlx::query("UPDATE documents SET content = 'saved body', metadata = ?1 WHERE id = ?2")
            .bind(r#"{"source":"browser_extension","originalUrl":"https://example.org/article","fetchedAt":"2025-01-02T03:04:05Z","browserCaptureContext":{"sourceUrl":"https://example.org/article"},"articleHtml":"preserve me"}"#)
            .bind(&id)
            .execute(repo.pool())
            .await
            .unwrap();
        let before: chrono::DateTime<Utc> =
            sqlx::query_scalar("SELECT date_added FROM documents WHERE id = ?1")
                .bind(&id)
                .fetch_one(repo.pool())
                .await
                .unwrap();

        repo.merge_document_metadata(&id, serde_json::json!({
            "shareProvenance": {"source": "android_share", "batchId": "batch-1", "sourceUrl": "https://example.org/article"}
        })).await.unwrap();

        let row = sqlx::query("SELECT content, date_added, metadata FROM documents WHERE id = ?1")
            .bind(&id)
            .fetch_one(repo.pool())
            .await
            .unwrap();
        let content: String = row.try_get("content").unwrap();
        let after: chrono::DateTime<Utc> = row.try_get("date_added").unwrap();
        let raw: String = row.try_get("metadata").unwrap();
        let metadata: serde_json::Value = serde_json::from_str(&raw).unwrap();
        assert_eq!(content, "saved body");
        assert_eq!(after, before);
        assert_eq!(metadata["articleHtml"], "preserve me");
        assert_eq!(metadata["originalUrl"], "https://example.org/article");
        assert_eq!(metadata["captureProvenance"]["source"], "browser_extension");
        assert_eq!(
            metadata["captureProvenance"]["sourceUrl"],
            "https://example.org/article"
        );
        assert_eq!(metadata["shareProvenance"]["batchId"], "batch-1");
    }

    #[tokio::test]
    async fn rss_customization_roundtrip_and_scope() {
        let repo = setup_repo().await;
        let parse = |value| {
            serde_json::from_value::<crate::commands::rss::RssUserPreferenceUpdate>(value).unwrap()
        };
        let global = repo
            .set_rss_user_preferences(
                None,
                None,
                parse(serde_json::json!({"font_size":24,"show_author":false,"line_height":1.7})),
            )
            .await
            .unwrap();
        assert_eq!(global.font_size, Some(24));
        assert_eq!(global.line_height, Some(1.7));
        let scoped = repo.set_rss_user_preferences(Some("a"), None, parse(serde_json::json!({"keyword_include":"AI","content_width":80,"thumbnail_size":"large","card_height":"tall","font_family":"Georgia","text_align":"justify"}))).await.unwrap();
        assert_eq!(scoped.font_size, None);
        assert_eq!(scoped.content_width, Some(80));
        assert_eq!(scoped.thumbnail_size.as_deref(), Some("large"));
        assert_eq!(scoped.card_height.as_deref(), Some("tall"));
        assert_eq!(scoped.text_align.as_deref(), Some("justify"));
        let updated = repo
            .set_rss_user_preferences(
                Some("a"),
                None,
                parse(serde_json::json!({"keyword_include":"","content_width":null})),
            )
            .await
            .unwrap();
        assert_eq!(updated.keyword_include.as_deref(), Some(""));
        assert_eq!(updated.content_width, None);
        assert_eq!(updated.thumbnail_size.as_deref(), Some("large"));
        assert_eq!(
            repo.get_rss_user_preferences(None, None)
                .await
                .unwrap()
                .unwrap()
                .font_size,
            Some(24)
        );
        assert!(repo
            .get_rss_user_preferences(Some("b"), None)
            .await
            .unwrap()
            .is_none());
        assert!(repo
            .get_rss_user_preferences(None, Some("another-user"))
            .await
            .unwrap()
            .is_none());
        assert!(repo
            .set_rss_user_preferences(None, None, parse(serde_json::json!({"line_height":9})))
            .await
            .is_err());
    }

    #[tokio::test]
    async fn reading_queue_projection_replaces_stale_legacy_due_date() {
        let repo = setup_repo().await;
        let now = chrono::DateTime::<Utc>::from_timestamp_millis(1797076800000).unwrap();
        let release = now + chrono::Duration::milliseconds(1);
        let document = repo.create_document(&Document::new(
            "Migrated fixture".to_string(), "/tmp/reading-fixture.pdf".to_string(), FileType::Pdf,
        )).await.unwrap();
        let mut state = crate::algorithms::reading_continuation::State::default();
        state.intent.gate = Some(crate::algorithms::reading_continuation::calendar::Gate {
            at: release.timestamp_millis(), day: "2026-12-12".into(), zone: "UTC".into(),
        });
        sqlx::query("INSERT INTO reading_owners(owner,actor,epoch,writable) VALUES ('test-user','device',2,1)")
            .execute(repo.pool()).await.unwrap();
        sqlx::query(r#"INSERT INTO reading_projection(owner,document,generation,state,heads,ticket,release_ms) VALUES ('test-user',?,'g',?,'{}','["0","seed","1"]',?)"#)
            .bind(&document.id).bind(serde_json::to_string(&state).unwrap()).bind(release.timestamp_millis())
            .execute(repo.pool()).await.unwrap();
        let tomorrow = now + chrono::Duration::days(1);
        assert!(repo.list_due_documents_for_queue_at(&tomorrow, &now, None).await.unwrap().is_empty());
        let ready = repo.list_due_documents_for_queue_at(&tomorrow, &release, None).await.unwrap();
        assert_eq!(ready.len(), 1);
        assert_eq!(ready[0].id, document.id);
        assert_eq!(ready[0].next_reading_date, Some(release));
        sqlx::query("UPDATE reading_owners SET writable = 0").execute(repo.pool()).await.unwrap();
        assert!(repo.list_due_documents_for_queue_at(&tomorrow, &release, None).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn default_collection_scope_includes_legacy_null_and_empty_rows() {
        let repo = setup_repo().await;
        let now = Utc::now();

        // A learning item with a legacy empty collection id (the column is
        // NOT NULL since the collections backfill, so legacy unassigned rows
        // carry '' rather than NULL).
        let mut item = LearningItem::new(ItemType::Flashcard, "Legacy empty card".to_string());
        item.due_date = now - chrono::Duration::hours(1);
        let created_item = repo.create_learning_item(&item).await.expect("item");
        sqlx::query("UPDATE learning_items SET collection_id = '' WHERE id = ?")
            .bind(&created_item.id)
            .execute(&repo.pool)
            .await
            .expect("legacy empty collection");

        // A due document with a legacy empty-string collection id.
        let doc = repo
            .create_document(&Document::new(
                "Legacy empty-collection doc".to_string(),
                "/tmp/legacy.pdf".to_string(),
                FileType::Pdf,
            ))
            .await
            .expect("document");
        sqlx::query("UPDATE documents SET collection_id = '', next_reading_date = ? WHERE id = ?")
            .bind(now - chrono::Duration::hours(1))
            .bind(&doc.id)
            .execute(&repo.pool)
            .await
            .expect("legacy empty collection");

        // The real default-collection sentinel must include both legacy rows…
        let due_items = repo
            .get_due_learning_items(&now, Some(DEFAULT_COLLECTION_ID))
            .await
            .expect("due learning items");
        assert!(
            due_items.iter().any(|i| i.id == created_item.id),
            "legacy empty-collection item must be visible under the default sentinel"
        );

        let due_docs = repo
            .list_due_documents_for_queue(&now, Some(DEFAULT_COLLECTION_ID))
            .await
            .expect("due documents");
        assert!(
            due_docs.iter().any(|d| d.id == doc.id),
            "legacy empty-collection document must be visible under the default sentinel"
        );

        // …and a different collection must exclude both.
        let other = "11111111-2222-3333-4444-555555555555";
        let excluded_items = repo
            .get_due_learning_items(&now, Some(other))
            .await
            .expect("other collection items");
        assert!(excluded_items.iter().all(|i| i.id != created_item.id));
        let excluded_docs = repo
            .list_due_documents_for_queue(&now, Some(other))
            .await
            .expect("other collection docs");
        assert!(excluded_docs.iter().all(|d| d.id != doc.id));
    }

    #[tokio::test]
    async fn document_category_set_preserve_and_clear_semantics() {
        let repo = setup_repo().await;
        let doc = repo
            .create_document(&Document::new(
                "Category doc".to_string(),
                "/tmp/category.md".to_string(),
                FileType::Markdown,
            ))
            .await
            .expect("document");

        // SET: a non-empty category writes.
        let mut updated = doc.clone();
        updated.category = Some("History".to_string());
        let saved = repo.update_document(&doc.id, &updated).await.expect("set");
        assert_eq!(saved.category.as_deref(), Some("History"));

        // PRESERVE: a partial update without a category (None or empty string
        // — the not-provided convention) leaves the stored category alone.
        let mut partial = saved.clone();
        partial.category = None;
        partial.is_favorite = !saved.is_favorite;
        let preserved = repo
            .update_document(&doc.id, &partial)
            .await
            .expect("preserve");
        assert_eq!(preserved.category.as_deref(), Some("History"));

        let mut empty = preserved.clone();
        empty.category = Some(String::new());
        let still_preserved = repo
            .update_document(&doc.id, &empty)
            .await
            .expect("preserve empty");
        assert_eq!(
            still_preserved.category.as_deref(),
            Some("History"),
            "empty string means not-provided, not clear"
        );

        // CLEAR: the dedicated path is the only way to unset.
        let cleared = repo.clear_document_category(&doc.id).await.expect("clear");
        assert!(cleared.category.is_none());
        let reloaded = repo
            .get_document(&doc.id)
            .await
            .expect("read")
            .expect("row");
        assert!(reloaded.category.is_none());
    }

    #[tokio::test]
    async fn update_extract_writes_and_roundtrips_html_content() {
        let repo = setup_repo().await;
        let doc = repo
            .create_document(&Document::new(
                "Extract doc".to_string(),
                "/tmp/extracts.md".to_string(),
                FileType::Markdown,
            ))
            .await
            .expect("document");

        let mut extract = Extract::new(doc.id.clone(), "Plain **bold** content".to_string());
        extract.html_content = Some("<p>Plain <strong>bold</strong> content</p>".to_string());
        let created = repo.create_extract(&extract).await.expect("create");

        // A new html_content (regenerated by the shared editor) is written.
        let mut updated = created.clone();
        updated.html_content = Some(
            "<div><p>Plain <strong>bold</strong> content</p><figure><img src=\"data:image/png;base64,FULL\"/></figure></div>".to_string(),
        );
        let saved = repo.update_extract(&updated).await.expect("update");
        assert_eq!(
            saved.html_content.as_deref(),
            updated.html_content.as_deref()
        );

        // …and the write roundtrips through a fresh read.
        let reloaded = repo
            .get_extract(&created.id)
            .await
            .expect("read")
            .expect("row");
        assert!(reloaded
            .html_content
            .as_deref()
            .unwrap_or_default()
            .contains("data:image/png;base64,FULL"));
    }

    #[tokio::test]
    async fn workload_forecast_counts_extracts_and_overdue_backlog() {
        let repo = setup_repo().await;
        let now = Utc::now();

        let doc = repo
            .create_document(&Document::new(
                "Forecast doc".to_string(),
                "/tmp/forecast.mp4".to_string(),
                FileType::Video,
            ))
            .await
            .expect("document");

        // One overdue text extract, one in-window text extract, one overdue
        // video extract, one overdue learning item.
        let mut overdue_extract = Extract::new(doc.id.clone(), "overdue extract".to_string());
        overdue_extract.next_review_date = Some(now - chrono::Duration::days(1));
        repo.create_extract(&overdue_extract)
            .await
            .expect("overdue extract");

        let mut future_extract = Extract::new(doc.id.clone(), "future extract".to_string());
        future_extract.next_review_date = Some(now + chrono::Duration::days(2));
        repo.create_extract(&future_extract)
            .await
            .expect("future extract");

        let video = crate::models::VideoExtract::with_scheduling(
            doc.id.clone(),
            0.0,
            60.0,
            "overdue segment".to_string(),
            now - chrono::Duration::days(1),
        );
        repo.create_video_extract(&video)
            .await
            .expect("overdue video extract");

        let mut item = LearningItem::new(ItemType::Flashcard, "overdue card".to_string());
        item.due_date = now - chrono::Duration::days(1);
        repo.create_learning_item(&item)
            .await
            .expect("overdue card");

        let start = Utc::now().date_naive();
        let grouped = repo
            .get_workload_forecast_grouped(start, 7)
            .await
            .expect("forecast");

        assert!(
            !grouped.extract_rows.is_empty(),
            "in-window extracts must be counted in the daily rows"
        );
        assert_eq!(
            grouped.overdue_extracts, 1,
            "overdue text extract must be counted"
        );
        assert_eq!(
            grouped.overdue_video_extracts, 1,
            "overdue video extract must be counted"
        );
        assert_eq!(
            grouped.overdue_learning_items, 1,
            "overdue card must be counted"
        );
    }

    fn sha_hex(bytes: &[u8]) -> String {
        let mut hasher = Sha256::new();
        hasher.update(bytes);
        format!("{:x}", hasher.finalize())
    }

    #[tokio::test]
    async fn transcription_queue_preserves_resume_chapter_and_progress_across_restart_reset() {
        let repo = setup_repo().await;
        let document = repo
            .create_document(&Document::new(
                "Long audiobook".to_string(),
                "/tmp/long-audiobook.m4b".to_string(),
                FileType::Audio,
            ))
            .await
            .expect("create audio document");
        let mut entry = TranscriptionQueueEntry::new(
            document.id.clone(),
            document.file_path.clone(),
            "local".to_string(),
            "parakeet-tdt-ctc-110m".to_string(),
            "en".to_string(),
        );
        entry.chapter_id = Some("chapter-17".to_string());
        entry.status = TranscriptionJobStatus::Processing;
        entry.progress = 71;
        repo.enqueue_transcription(&entry).await.expect("enqueue");

        // This is the same reset performed when the app starts after an
        // interrupted transcription. It must keep both the target row and the
        // checkpoint-derived progress so process_next can resume it.
        repo.reset_processing_transcriptions()
            .await
            .expect("reset interrupted queue entry");

        let resumed = repo
            .dequeue_next_transcription()
            .await
            .expect("dequeue")
            .expect("pending resume entry");
        assert_eq!(resumed.document_id, document.id);
        assert_eq!(resumed.chapter_id.as_deref(), Some("chapter-17"));
        assert_eq!(resumed.transcript_chapter_id(), "chapter-17");
        assert_eq!(resumed.progress, 71);
        assert_eq!(resumed.status, TranscriptionJobStatus::Pending);
    }

    #[tokio::test]
    async fn arena_review_provenance_round_trips_and_commit_ids_are_unique() {
        let repo = setup_repo().await;
        let item = LearningItem::new(ItemType::Flashcard, "Arena prompt".to_string());
        repo.create_learning_item(&item)
            .await
            .expect("learning item");
        let due = Utc::now();

        for (index, (source, model)) in [("arena", None), ("model", Some("m3")), ("custom", None)]
            .into_iter()
            .enumerate()
        {
            let result_id = format!("arena-result-{index}");
            let commit_id = format!("arena-commit-{index}");
            let snapshot = format!(r#"{{"version":1,"source":"{source}"}}"#);
            let provenance = ArenaReviewProvenance {
                schedule_source: source,
                schedule_model_id: model,
                arena_commit_id: &commit_id,
                recommended_interval: 4.25 + index as f64,
                decision_time_ms: 900 + index as u64,
                snapshot: &snapshot,
            };

            repo.create_review_result_with_arena(
                &result_id,
                &item.collection_id,
                None,
                &item.id,
                3,
                12,
                &due,
                5.0 + index as f64,
                2.5,
                Some(&provenance),
            )
            .await
            .expect("create Arena review result");

            let row = sqlx::query(
                "SELECT schedule_source, schedule_model_id, arena_commit_id, \
                        arena_recommended_interval, arena_decision_time_ms, arena_snapshot \
                 FROM review_results WHERE id = ?1",
            )
            .bind(&result_id)
            .fetch_one(repo.pool())
            .await
            .expect("read Arena provenance");
            assert_eq!(row.get::<String, _>("schedule_source"), source);
            assert_eq!(
                row.get::<Option<String>, _>("schedule_model_id").as_deref(),
                model
            );
            assert_eq!(row.get::<String, _>("arena_commit_id"), commit_id);
            assert_eq!(
                row.get::<i64, _>("arena_decision_time_ms"),
                900 + index as i64
            );
            assert_eq!(row.get::<String, _>("arena_snapshot"), snapshot);
            assert_eq!(
                repo.get_review_item_by_arena_commit_id(&commit_id)
                    .await
                    .expect("commit lookup")
                    .as_deref(),
                Some(item.id.as_str()),
            );
        }

        let duplicate_snapshot = "{}";
        let duplicate = ArenaReviewProvenance {
            schedule_source: "arena",
            schedule_model_id: None,
            arena_commit_id: "arena-commit-0",
            recommended_interval: 4.25,
            decision_time_ms: 1,
            snapshot: duplicate_snapshot,
        };
        let duplicate_result = repo
            .create_review_result_with_arena(
                "duplicate-arena-result",
                &item.collection_id,
                None,
                &item.id,
                3,
                1,
                &due,
                4.25,
                2.5,
                Some(&duplicate),
            )
            .await;
        assert!(
            duplicate_result.is_err(),
            "unique partial index must reject duplicate commit IDs"
        );
        assert!(repo
            .undo_arena_review_by_commit_id("arena-commit-0")
            .await
            .expect("delete Arena review event"));
        assert!(repo
            .get_review_item_by_arena_commit_id("arena-commit-0")
            .await
            .expect("deleted commit lookup")
            .is_none());

        repo.create_review_result(
            "legacy-result",
            &item.collection_id,
            None,
            &item.id,
            3,
            4,
            &due,
            3.0,
            2.5,
        )
        .await
        .expect("legacy result remains writable");
        let legacy_source: Option<String> = sqlx::query_scalar(
            "SELECT schedule_source FROM review_results WHERE id = 'legacy-result'",
        )
        .fetch_one(repo.pool())
        .await
        .expect("legacy result remains readable");
        assert!(legacy_source.is_none());
    }

    #[tokio::test]
    async fn arena_commit_is_atomic_stale_safe_and_idempotent() {
        let repo = setup_repo().await;
        let original = LearningItem::new(ItemType::Flashcard, "Atomic Arena prompt".to_string());
        repo.create_learning_item(&original)
            .await
            .expect("learning item");
        let original = repo
            .get_learning_item_by_id(&original.id)
            .await
            .expect("stored item read")
            .expect("stored item");
        let expected_item_revision =
            crate::commands::review::precision_item_revision(&original).expect("item revision");
        let collection = crate::algorithms::precision::PrecisionCollectionState::default();
        let expected_arena_revision =
            crate::commands::review::arena_revision(&collection).expect("Arena revision");

        let mut scheduled = original.clone();
        scheduled.interval = 12.0;
        scheduled.due_date = Utc::now() + chrono::Duration::days(12);
        scheduled.review_count += 1;
        scheduled.last_review_date = Some(Utc::now());
        scheduled.state = ItemState::Review;
        scheduled.algorithm_type = "precision".to_string();
        scheduled.algorithm_state = Some(r#"{"interval":12}"#.to_string());
        let provenance_snapshot = serde_json::to_string(&serde_json::json!({
            "version": 1,
            "grade": 4,
            "prior_item_state": "new",
            "undo_collection": {
                "m2_optimizer": &collection.m2_optimizer,
                "m3_matrices": &collection.m3_matrices,
                "arena": &collection.arena,
            },
        }))
        .expect("provenance snapshot");
        let provenance = ArenaReviewProvenance {
            schedule_source: "arena",
            schedule_model_id: None,
            arena_commit_id: "atomic-arena-commit",
            recommended_interval: 12.0,
            decision_time_ms: 1_250,
            snapshot: &provenance_snapshot,
        };
        let statistics_date = Utc::now().format("%Y-%m-%d").to_string();

        let stale = repo
            .commit_precision_arena_review(
                &scheduled,
                &collection,
                "atomic-stale-result",
                None,
                3,
                8,
                &provenance,
                "stale-item-revision",
                &expected_arena_revision,
                &statistics_date,
                1,
                1,
                0,
                0,
            )
            .await;
        assert!(matches!(stale, Err(PlethoraError::ArenaPreviewStale(_))));
        let rolled_back_result_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM review_results WHERE arena_commit_id = 'atomic-arena-commit'",
        )
        .fetch_one(repo.pool())
        .await
        .expect("rollback result count");
        assert_eq!(rolled_back_result_count, 0);
        assert_eq!(
            repo.get_learning_item_by_id(&original.id)
                .await
                .expect("item read")
                .expect("item")
                .interval,
            original.interval,
            "stale transaction must not change the item",
        );

        sqlx::query(&format!(
            "CREATE TRIGGER inject_arena_failure BEFORE UPDATE ON learning_items \
             WHEN NEW.id = '{}' BEGIN SELECT RAISE(ABORT, 'injected Arena failure'); END",
            original.id,
        ))
        .execute(repo.pool())
        .await
        .expect("failure trigger");
        let injected_failure = repo
            .commit_precision_arena_review(
                &scheduled,
                &collection,
                "atomic-injected-failure-result",
                None,
                3,
                8,
                &provenance,
                &expected_item_revision,
                &expected_arena_revision,
                &statistics_date,
                1,
                1,
                0,
                0,
            )
            .await;
        assert!(injected_failure.is_err());
        sqlx::query("DROP TRIGGER inject_arena_failure")
            .execute(repo.pool())
            .await
            .expect("drop failure trigger");
        assert_eq!(
            sqlx::query_scalar::<_, i64>(
                "SELECT COUNT(*) FROM review_results WHERE arena_commit_id = 'atomic-arena-commit'",
            )
            .fetch_one(repo.pool())
            .await
            .expect("injected rollback result count"),
            0,
        );
        assert_eq!(
            repo.get_learning_item_by_id(&original.id)
                .await
                .expect("item read after injected failure")
                .expect("item after injected failure")
                .interval,
            original.interval,
            "an injected mid-transaction failure must roll the item back",
        );

        let committed = repo
            .commit_precision_arena_review(
                &scheduled,
                &collection,
                "atomic-valid-result",
                None,
                3,
                8,
                &provenance,
                &expected_item_revision,
                &expected_arena_revision,
                &statistics_date,
                1,
                1,
                0,
                0,
            )
            .await
            .expect("valid Arena commit");
        assert!(committed);
        assert_eq!(
            repo.get_learning_item_by_id(&original.id)
                .await
                .expect("item read")
                .expect("item")
                .interval,
            12.0,
        );
        let statistics: (i64, i64, i64) = sqlx::query_as(
            "SELECT cards_reviewed, correct_reviews, new_cards FROM study_statistics WHERE date = ?1",
        )
        .bind(&statistics_date)
        .fetch_one(repo.pool())
        .await
        .expect("statistics");
        assert_eq!(statistics, (1, 1, 1));

        let repeated = repo
            .commit_precision_arena_review(
                &scheduled,
                &collection,
                "atomic-retry-result",
                None,
                3,
                8,
                &provenance,
                &expected_item_revision,
                &expected_arena_revision,
                &statistics_date,
                1,
                1,
                0,
                0,
            )
            .await
            .expect("idempotent retry");
        assert!(!repeated);
        let unchanged_statistics: i64 =
            sqlx::query_scalar("SELECT cards_reviewed FROM study_statistics WHERE date = ?1")
                .bind(&statistics_date)
                .fetch_one(repo.pool())
                .await
                .expect("statistics after retry");
        assert_eq!(unchanged_statistics, 1);

        assert!(repo
            .undo_arena_review_by_commit_id("atomic-arena-commit")
            .await
            .expect("undo Arena review event"));
        let reconciled_statistics: (i64, i64, i64) = sqlx::query_as(
            "SELECT cards_reviewed, correct_reviews, new_cards FROM study_statistics WHERE date = ?1",
        )
        .bind(&statistics_date)
        .fetch_one(repo.pool())
        .await
        .expect("statistics after undo");
        assert_eq!(reconciled_statistics, (0, 0, 0));
        assert!(repo
            .get_review_item_by_arena_commit_id("atomic-arena-commit")
            .await
            .expect("commit lookup after undo")
            .is_none());
    }

    #[tokio::test]
    async fn image_assets_are_deduplicated_by_sha256() {
        let repo = setup_repo().await;
        let bytes = vec![1_u8, 2, 3, 4, 5];
        let sha = sha_hex(&bytes);

        let first = repo
            .create_or_get_image_asset(
                "image/png",
                Some("a.png"),
                &bytes,
                &sha,
                Some(100),
                Some(100),
            )
            .await
            .expect("first");
        let second = repo
            .create_or_get_image_asset(
                "image/png",
                Some("b.png"),
                &bytes,
                &sha,
                Some(100),
                Some(100),
            )
            .await
            .expect("second");

        assert_eq!(first.id, second.id);
    }

    #[tokio::test]
    async fn delete_image_asset_is_blocked_when_referenced() {
        let repo = setup_repo().await;
        let bytes = vec![9_u8, 8, 7, 6];
        let sha = sha_hex(&bytes);
        let asset = repo
            .create_or_get_image_asset(
                "image/png",
                Some("asset.png"),
                &bytes,
                &sha,
                Some(10),
                Some(10),
            )
            .await
            .expect("asset");

        let mut item = LearningItem::new(ItemType::Flashcard, "Question".to_string());
        item.answer = Some("Answer".to_string());
        item.image_asset_ids = vec![asset.id.clone()];
        repo.create_learning_item(&item)
            .await
            .expect("learning item");

        let deleted = repo
            .delete_image_asset_if_unreferenced(&asset.id)
            .await
            .expect("delete");
        assert!(!deleted);
    }

    #[tokio::test]
    async fn startup_document_summaries_are_bounded_and_use_collection_index() {
        let repo = setup_repo().await;
        for index in 0..3 {
            let mut document = Document::new(
                format!("startup-{index}"),
                format!("/tmp/startup-{index}.pdf"),
                FileType::Pdf,
            );
            document.content = Some("large document body".repeat(100));
            repo.create_document(&document).await.expect("document");
        }

        let (page, total) = repo
            .list_startup_document_summaries(DEFAULT_COLLECTION_ID, 2, 0)
            .await
            .expect("startup page");
        assert_eq!(page.len(), 2);
        assert_eq!(total, 3);
        assert_eq!(page[0].collection_id, DEFAULT_COLLECTION_ID);

        let plans = sqlx::query(
            "EXPLAIN QUERY PLAN SELECT id, title, date_added FROM documents
             WHERE collection_id = ?1 ORDER BY date_added DESC LIMIT ?2",
        )
        .bind(DEFAULT_COLLECTION_ID)
        .bind(2_i64)
        .fetch_all(repo.pool())
        .await
        .expect("query plan");
        let details = plans
            .iter()
            .filter_map(|row| row.try_get::<String, _>("detail").ok())
            .collect::<Vec<_>>()
            .join(" ");
        assert!(
            details.contains("idx_documents_collection_date_added"),
            "startup query should use the collection/date index: {details}"
        );

        let (empty_page, empty_total) = repo
            .list_startup_document_summaries("empty-collection", 50, 0)
            .await
            .expect("empty startup page");
        assert!(empty_page.is_empty());
        assert_eq!(empty_total, 0);
    }

    #[tokio::test]
    async fn list_image_assets_reports_reference_counts() {
        let repo = setup_repo().await;
        let bytes = vec![137, 80, 78, 71];
        let sha = "usage-sha";
        let asset = repo
            .create_or_get_image_asset(
                "image/png",
                Some("asset.png"),
                &bytes,
                sha,
                Some(10),
                Some(10),
            )
            .await
            .expect("create image asset");

        // Create a document first (LearningItem::with_answer requires a valid document_id FK)
        let doc = repo
            .create_document(&Document::new(
                "Test Doc".to_string(),
                "/tmp/test.pdf".to_string(),
                FileType::Pdf,
            ))
            .await
            .expect("create document");
        let mut item = LearningItem::with_answer(
            doc.id,
            ItemType::Flashcard,
            "prompt".to_string(),
            "answer".to_string(),
        );
        item.image_asset_ids = vec![asset.id.clone()];
        repo.create_learning_item(&item)
            .await
            .expect("create learning item");

        let assets = repo
            .list_image_assets_with_usage()
            .await
            .expect("list image assets with usage");
        let matching = assets
            .into_iter()
            .find(|candidate| candidate.asset.id == asset.id)
            .expect("matching asset present");

        assert_eq!(matching.reference_count, 1);
    }

    #[tokio::test]
    async fn document_create_read_roundtrip() {
        let repo = setup_repo().await;
        let mut doc = Document::new(
            "Test Book".to_string(),
            "/tmp/test.pdf".to_string(),
            FileType::Pdf,
        );
        doc.tags = vec!["tag1".to_string(), "tag2".to_string()];
        doc.category = Some("science".to_string());
        doc.priority_rating = 3;
        doc.next_reading_date = Some("2031-04-08T09:00:00Z".parse().unwrap());
        let created = repo.create_document(&doc).await.expect("create");
        let read = repo
            .get_document(&created.id)
            .await
            .expect("get")
            .expect("found");

        assert_eq!(read.id, created.id);
        assert_eq!(read.title, "Test Book");
        assert!(matches!(read.file_type, FileType::Pdf));
        assert_eq!(read.tags, vec!["tag1".to_string(), "tag2".to_string()]);
        assert_eq!(read.category.as_deref(), Some("science"));
        assert_eq!(read.priority_rating, 3);
        assert_eq!(read.next_reading_date, doc.next_reading_date);
        // create_document goes through the default (priority_explicitly_set = 0);
        // only update_document_priority flips it to true.
        assert!(!read.priority_explicitly_set);
    }

    /// documents.extract_count / learning_item_count are maintained by the
    /// migration 081 triggers. The delete sites are raw `DELETE FROM ...`
    /// scattered across four command modules, so this asserts the counts fall
    /// for a plain SQL delete — not just for a repository method — and that a
    /// cascade (extract -> its cards) carries the card count down with it.
    #[tokio::test]
    async fn document_counts_follow_inserts_deletes_and_cascades() {
        let repo = setup_repo().await;
        let doc = repo
            .create_document(&Document::new(
                "Counted".to_string(),
                "/tmp/counted.epub".to_string(),
                FileType::Epub,
            ))
            .await
            .expect("doc");

        let counts = |id: String| {
            let repo = repo.clone();
            async move {
                let doc = repo.get_document(&id).await.expect("get").expect("present");
                (doc.extract_count, doc.learning_item_count)
            }
        };

        let keep = repo
            .create_extract(&Extract::new(doc.id.clone(), "first".to_string()))
            .await
            .expect("extract");
        let drop = repo
            .create_extract(&Extract::new(doc.id.clone(), "second".to_string()))
            .await
            .expect("extract");

        let mut loose = LearningItem::new(ItemType::Flashcard, "unowned".to_string());
        loose.document_id = Some(doc.id.clone());
        let loose = repo.create_learning_item(&loose).await.expect("item");

        let mut owned = LearningItem::new(ItemType::Flashcard, "owned by extract".to_string());
        owned.document_id = Some(doc.id.clone());
        owned.extract_id = Some(keep.id.clone());
        repo.create_learning_item(&owned).await.expect("item");

        assert_eq!(counts(doc.id.clone()).await, (2, 2), "after inserts");

        repo.delete_extract(&drop.id).await.expect("delete extract");
        assert_eq!(counts(doc.id.clone()).await, (1, 2), "extract deleted");

        // Mirrors commands/learning_item.rs:369 and friends — raw delete, no
        // count bookkeeping of its own.
        sqlx::query("DELETE FROM learning_items WHERE id = ?1")
            .bind(&loose.id)
            .execute(repo.pool())
            .await
            .expect("delete item");
        assert_eq!(counts(doc.id.clone()).await, (1, 1), "card deleted");

        // Deleting the extract cascades to `owned`; the card count must follow.
        repo.delete_extract(&keep.id).await.expect("delete extract");
        assert_eq!(counts(doc.id.clone()).await, (0, 0), "cascade");
    }

    #[tokio::test]
    async fn extract_create_read_roundtrip() {
        let repo = setup_repo().await;
        let doc = repo
            .create_document(&Document::new(
                "Src".to_string(),
                "/tmp/s.epub".to_string(),
                FileType::Epub,
            ))
            .await
            .expect("doc");
        let mut ext = Extract::new(
            doc.id.clone(),
            "Important passage about gravity.".to_string(),
        );
        ext.notes = Some("key concept".to_string());
        ext.highlight_color = Some("yellow".to_string());
        let created = repo.create_extract(&ext).await.expect("create");
        let read = repo
            .get_extract(&created.id)
            .await
            .expect("get")
            .expect("found");

        assert_eq!(read.id, created.id);
        assert_eq!(read.document_id, doc.id);
        assert_eq!(read.content, "Important passage about gravity.");
        assert_eq!(read.notes.as_deref(), Some("key concept"));
        assert_eq!(read.highlight_color.as_deref(), Some("yellow"));
    }

    #[tokio::test]
    async fn extract_count_is_persisted_on_create_and_delete() {
        // Regression test for the Compact View "Has extracts" signal drift:
        // create_extract / delete_extract must keep documents.extract_count in
        // sync at write time so the count (and the filter) survives a reload.
        let repo = setup_repo().await;
        let doc = repo
            .create_document(&Document::new(
                "Src".to_string(),
                "/tmp/count.epub".to_string(),
                FileType::Epub,
            ))
            .await
            .expect("doc");
        let doc_id = doc.id.clone();

        let reload_count = || async {
            repo.get_document(&doc_id)
                .await
                .expect("get")
                .expect("found")
                .extract_count
        };

        let mut a = Extract::new(doc.id.clone(), "first".to_string());
        a.id = "ext-a".to_string();
        let mut b = Extract::new(doc.id.clone(), "second".to_string());
        b.id = "ext-b".to_string();

        repo.create_extract(&a).await.expect("create a");
        repo.create_extract(&b).await.expect("create b");
        assert_eq!(
            reload_count().await,
            2,
            "two creates should persist count 2"
        );

        repo.delete_extract(&a.id).await.expect("delete a");
        assert_eq!(reload_count().await, 1, "delete should persist count 1");

        // Deleting the last extract floors at 0, never negative.
        repo.delete_extract(&b.id).await.expect("delete b");
        assert_eq!(
            reload_count().await,
            0,
            "final delete should persist count 0"
        );
    }

    #[tokio::test]
    async fn learning_item_create_read_roundtrip() {
        let repo = setup_repo().await;
        let doc = repo
            .create_document(&Document::new(
                "Src".to_string(),
                "/tmp/s.pdf".to_string(),
                FileType::Pdf,
            ))
            .await
            .expect("doc");
        let mut item = LearningItem::new(ItemType::Qa, "What is gravity?".to_string());
        item.document_id = Some(doc.id.clone());
        item.answer = Some("A fundamental force of nature.".to_string());
        item.difficulty = 5;
        item.tags = vec!["physics".to_string()];
        let created = repo.create_learning_item(&item).await.expect("create");
        let items = repo
            .get_learning_items_by_document(&doc.id)
            .await
            .expect("get");

        assert_eq!(items.len(), 1);
        let read = &items[0];
        assert_eq!(read.id, created.id);
        assert_eq!(read.question, "What is gravity?");
        assert_eq!(
            read.answer.as_deref(),
            Some("A fundamental force of nature.")
        );
        assert_eq!(read.difficulty, 5);
        assert_eq!(read.tags, vec!["physics".to_string()]);
    }

    #[tokio::test]
    async fn full_document_hierarchy_roundtrip() {
        let repo = setup_repo().await;

        let doc = repo
            .create_document(&Document::new(
                "Hierarchy Test".to_string(),
                "/tmp/h.pdf".to_string(),
                FileType::Pdf,
            ))
            .await
            .expect("doc");

        let ext = Extract::new(doc.id.clone(), "Extract content here.".to_string());
        let created_ext = repo.create_extract(&ext).await.expect("extract");

        let mut item1 = LearningItem::new(ItemType::Flashcard, "Flashcard Q".to_string());
        item1.document_id = Some(doc.id.clone());
        item1.extract_id = Some(created_ext.id.clone());
        item1.answer = Some("Flashcard A".to_string());

        let mut item2 = LearningItem::with_answer(
            doc.id.clone(),
            ItemType::Cloze,
            "Cloze {{c1::text}} here.".to_string(),
            "text".to_string(),
        );
        item2.extract_id = Some(created_ext.id.clone());

        repo.create_learning_item(&item1).await.expect("item1");
        repo.create_learning_item(&item2).await.expect("item2");

        // Verify hierarchy
        let read_doc = repo
            .get_document(&doc.id)
            .await
            .expect("get doc")
            .expect("doc exists");
        assert_eq!(read_doc.id, doc.id);

        let read_ext = repo
            .get_extract(&created_ext.id)
            .await
            .expect("get ext")
            .expect("ext exists");
        assert_eq!(read_ext.document_id, doc.id);

        let ext_items = repo
            .get_learning_items_by_extract(&created_ext.id)
            .await
            .expect("ext items");
        assert_eq!(ext_items.len(), 2);

        let doc_items = repo
            .get_learning_items_by_document(&doc.id)
            .await
            .expect("doc items");
        assert_eq!(doc_items.len(), 2);
    }

    #[tokio::test]
    async fn document_update_roundtrip() {
        let repo = setup_repo().await;
        let doc = repo
            .create_document(&Document::new(
                "Original".to_string(),
                "/tmp/u.pdf".to_string(),
                FileType::Pdf,
            ))
            .await
            .expect("create");

        let mut updated = doc.clone();
        updated.title = "Updated Title".to_string();
        updated.category = Some("history".to_string());
        updated.tags = vec!["a".to_string(), "b".to_string()];
        repo.update_document(&updated.id, &updated)
            .await
            .expect("update");

        repo.update_document_dismiss(&doc.id, true)
            .await
            .expect("dismiss");

        // Archiving flips only the archived flag — the sibling lifecycle flags
        // set above must survive, which is the whole reason archiving gets its
        // own narrow method instead of routing through `update_document`.
        repo.update_document_archive(&doc.id, true)
            .await
            .expect("archive");

        // Update priority (requires rating, slider, score). An explicit slider
        // of 0 must both persist and flip priority_explicitly_set so the Alt+P
        // popup seeds 0 rather than the neutral midpoint.
        repo.update_document_priority(&doc.id, 4, 0, 0.0)
            .await
            .expect("priority");

        let read = repo
            .get_document(&doc.id)
            .await
            .expect("get")
            .expect("found");
        assert_eq!(read.title, "Updated Title");
        assert_eq!(read.category.as_deref(), Some("history"));
        assert_eq!(read.tags, vec!["a".to_string(), "b".to_string()]);
        assert!(read.is_dismissed);
        assert!(read.is_archived);
        assert!(!read.is_favorite);
        assert_eq!(read.priority_rating, 4);
        assert_eq!(read.priority_slider, 0);
        assert!(read.priority_explicitly_set);
    }

    #[tokio::test]
    async fn all_migrations_apply_cleanly() {
        let db = Database::new(PathBuf::from(":memory:")).await.expect("db");
        db.migrate().await.expect("migrate");

        // Verify all migrations were tracked
        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM _schema_migrations")
            .fetch_one(db.pool())
            .await
            .expect("count migrations");
        let total = crate::database::migrations::MIGRATIONS.len() as i64;
        assert_eq!(
            count.0, total,
            "All {} migrations should be tracked, but got {}",
            total, count.0
        );
    }

    #[tokio::test]
    async fn all_migrations_are_idempotent() {
        let db = Database::new(PathBuf::from(":memory:")).await.expect("db");
        db.migrate().await.expect("migrate 1");
        db.migrate().await.expect("migrate 2");

        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM _schema_migrations")
            .fetch_one(db.pool())
            .await
            .expect("count");
        let total = crate::database::migrations::MIGRATIONS.len() as i64;
        assert_eq!(
            count.0, total,
            "Migration count should be unchanged after second pass"
        );
    }

    #[tokio::test]
    async fn fresh_db_passes_integrity_check() {
        let db = Database::new(PathBuf::from(":memory:")).await.expect("db");
        db.migrate().await.expect("migrate");

        let row: (String,) = sqlx::query_as("PRAGMA integrity_check")
            .fetch_one(db.pool())
            .await
            .expect("integrity check");
        assert_eq!(row.0, "ok", "Fresh migrated DB should pass integrity check");
    }

    #[tokio::test]
    async fn core_tables_exist_after_migration() {
        let db = Database::new(PathBuf::from(":memory:")).await.expect("db");
        db.migrate().await.expect("migrate");

        let expected_tables = [
            "documents",
            "extracts",
            "learning_items",
            "review_results",
            "study_statistics",
            "rss_folders",
            "_schema_migrations",
        ];

        for table in &expected_tables {
            let result: (i64,) = sqlx::query_as(&format!(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='{}'",
                table
            ))
            .fetch_one(db.pool())
            .await
            .unwrap_or((0,));

            assert_eq!(
                result.0, 1,
                "Table '{}' should exist after migrations",
                table
            );
        }
    }

    #[tokio::test]
    async fn podcast_transcript_segments_round_trip() {
        // Verifies the persistence path used by Groq (and local Whisper)
        // transcription: real per-segment start_ms/end_ms timings + optional
        // per-word timings JSON are saved and retrieved intact, and that the
        // save replaces prior segments for the episode (idempotent re-transcribe).
        let repo = setup_repo().await;

        let episode_id = "ep-test-1";
        let segments = vec![
            crate::transcription::engine::TranscriptSegment {
                start_ms: 0,
                end_ms: 2000,
                text: "Hello world.".to_string(),
                confidence: 1.0,
                words_json: None,
            },
            crate::transcription::engine::TranscriptSegment {
                start_ms: 2000,
                end_ms: 4000,
                text: "Good morning.".to_string(),
                confidence: 1.0,
                words_json: None,
            },
        ];
        let word_timings = vec![
            // Word-level timings only on the first segment (as Groq would produce).
            Some(r#"[{"word":"Hello","start_ms":0,"end_ms":500},{"word":"world.","start_ms":600,"end_ms":1000}]"#.to_string()),
            None,
        ];

        repo.save_podcast_transcript_segments(episode_id, &segments, &word_timings)
            .await
            .expect("save");

        // Retrieve with words.
        let got = repo
            .get_podcast_transcript_segments_with_words(episode_id)
            .await
            .expect("get with words");
        assert_eq!(got.len(), 2, "both segments returned");
        assert_eq!(got[0].start_ms, 0);
        assert_eq!(got[0].end_ms, 2000);
        assert_eq!(got[0].text, "Hello world.");
        assert!(
            got[0].word_timings_json.is_some(),
            "word timings preserved on seg 0"
        );
        assert!(
            got[1].word_timings_json.is_none(),
            "no word timings on seg 1"
        );

        // The word-timings JSON is retrievable per-segment by start_ms too.
        let wt = repo
            .get_podcast_segment_word_timings(episode_id, 0)
            .await
            .expect("get words");
        assert!(wt.is_some());

        // Re-saving replaces (re-transcription is idempotent, no duplicates).
        repo.save_podcast_transcript_segments(
            episode_id,
            &segments[..1],
            &[word_timings[0].clone()],
        )
        .await
        .expect("re-save");
        let got2 = repo
            .get_podcast_transcript_segments_with_words(episode_id)
            .await
            .expect("get after re-save");
        assert_eq!(got2.len(), 1, "re-save replaced prior segments");
    }

    #[tokio::test]
    async fn arena_state_and_matrices_round_trip() {
        let repo = setup_repo().await;

        // Verify initial state is none
        assert!(repo.get_arena_state().await.expect("get state").is_none());
        assert!(repo
            .get_arena_m2_optimizer()
            .await
            .expect("get m2")
            .is_none());
        assert!(repo
            .get_arena_m3_matrices()
            .await
            .expect("get m3")
            .is_none());

        // Save arena state
        let arena_json = r#"{"weights":[6.0,14.0,45.0,25.0,10.0]}"#;
        repo.save_arena_state(arena_json)
            .await
            .expect("save arena state");
        let loaded_arena = repo.get_arena_state().await.expect("load arena state");
        assert_eq!(loaded_arena.as_deref(), Some(arena_json));

        // Save m2 optimizer
        let m2_bytes = vec![1, 2, 3, 4];
        repo.save_arena_m2_optimizer(&m2_bytes)
            .await
            .expect("save m2");
        let loaded_m2 = repo.get_arena_m2_optimizer().await.expect("load m2");
        assert_eq!(loaded_m2.as_deref(), Some(m2_bytes.as_slice()));

        // Save model params
        repo.save_arena_model_params("fsrs", "[1.0, 2.0]", None)
            .await
            .expect("save fsrs params");
        let loaded_params = repo
            .get_arena_model_params("fsrs")
            .await
            .expect("load fsrs params");
        assert_eq!(loaded_params.as_deref(), Some("[1.0, 2.0]"));
    }

    #[tokio::test]
    async fn guarded_browser_enrichment_accepts_only_current_improvements() {
        let repo = setup_repo().await;
        let mut doc = Document::new(
            "Browser article".to_string(),
            "https://example.com/article".to_string(),
            FileType::Html,
        );
        doc.content = Some("short body".to_string());
        doc.metadata = Some(DocumentMetadata {
            source: Some("browser_extension".to_string()),
            ..Default::default()
        });
        let created = repo
            .create_document(&doc)
            .await
            .expect("create browser document");
        let richer_metadata = DocumentMetadata {
            source: Some("browser_extension".to_string()),
            article_html: Some(
                "<article>A substantially longer durable article body.</article>".to_string(),
            ),
            ..Default::default()
        };

        assert!(!repo
            .guarded_enrich_browser_document(
                &created.id,
                created.date_modified,
                "",
                richer_metadata.clone(),
            )
            .await
            .expect("reject empty"));
        assert!(repo
            .guarded_enrich_browser_document(
                &created.id,
                created.date_modified,
                "A substantially longer durable article body.",
                richer_metadata.clone(),
            )
            .await
            .expect("accept improvement"));

        let enriched = repo
            .get_document(&created.id)
            .await
            .expect("get")
            .expect("document");
        assert_eq!(
            enriched.content.as_deref(),
            Some("A substantially longer durable article body.")
        );
        assert!(!repo
            .guarded_enrich_browser_document(
                &created.id,
                created.date_modified,
                "A stale result that is longer than both previous article bodies but must not win.",
                richer_metadata,
            )
            .await
            .expect("reject stale"));
    }

    #[tokio::test]
    async fn browser_document_content_survives_reopening_the_database() {
        let temp = tempfile::tempdir().expect("tempdir");
        let path = temp.path().join("browser-import.sqlite");
        let document_id;

        {
            let db = Database::new(path.clone()).await.expect("first database");
            db.migrate().await.expect("first migration");
            let repo = Repository::new(db.pool().clone());
            let mut doc = Document::new(
                "Persisted article".to_string(),
                "https://example.com/persisted".to_string(),
                FileType::Html,
            );
            doc.content = Some("Article text stored on the parent document.".to_string());
            doc.metadata = Some(DocumentMetadata {
                source: Some("browser_extension".to_string()),
                article_html: Some(
                    "<article>Article text stored on the parent document.</article>".to_string(),
                ),
                ..Default::default()
            });
            document_id = repo.create_document(&doc).await.expect("create").id;
            assert!(repo
                .list_extracts_by_document(&document_id)
                .await
                .expect("extracts")
                .is_empty());
            db.pool().close().await;
        }

        let reopened = Database::new(path).await.expect("reopened database");
        reopened.migrate().await.expect("reopened migration");
        let repo = Repository::new(reopened.pool().clone());
        let doc = repo
            .get_document(&document_id)
            .await
            .expect("get")
            .expect("document");
        assert_eq!(
            doc.content.as_deref(),
            Some("Article text stored on the parent document.")
        );
        assert!(repo
            .list_extracts_by_document(&document_id)
            .await
            .expect("extracts")
            .is_empty());
    }

    // ── Knowledge-tree overlay ──

    /// Helper: count rows in element_tree for a given kind.
    async fn element_tree_count(repo: &Repository, kind: &str) -> i64 {
        let (n,): (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM element_tree WHERE element_kind = ?1")
                .bind(kind)
                .fetch_one(repo.pool())
                .await
                .expect("count");
        n
    }

    /// Task 2.13: create document → extract → cloze and assert the three-level
    /// tree with correct parent/child/sibling pointers, built automatically by
    /// the IR flow's tree-edge wiring.
    #[tokio::test]
    async fn element_tree_tracks_extract_and_cloze_creation() {
        let repo = setup_repo().await;

        // 1. A new document registers a root Topic node.
        let mut doc = Document::new(
            "Tree doc".to_string(),
            "/tree.pdf".to_string(),
            FileType::Pdf,
        );
        repo.create_document(&doc).await.expect("create document");

        let doc_node = crate::database::ElementTreeRepository::new(repo.pool().clone())
            .find_node_id(crate::database::ElementKind::Document, &doc.id)
            .await
            .expect("find doc node")
            .expect("document registered a root node");
        let node = sqlx::query_as::<_, (i32, Option<i64>)>(
            "SELECT element_type, parent_id FROM element_tree WHERE id = ?1",
        )
        .bind(doc_node)
        .fetch_one(repo.pool())
        .await
        .expect("read doc node");
        assert_eq!(node.0, crate::database::ELEMENT_TYPE_TOPIC);
        assert!(node.1.is_none(), "document node is a root");

        // 2. An extract registers a Topic child under the document.
        let mut extract = Extract::new(doc.id.clone(), "extracted text".to_string());
        repo.create_extract(&extract).await.expect("create extract");

        let ext_node = crate::database::ElementTreeRepository::new(repo.pool().clone())
            .find_node_id(crate::database::ElementKind::Extract, &extract.id)
            .await
            .expect("find extract node")
            .expect("extract registered a node");
        let ext_row = sqlx::query_as::<_, (i32, Option<i64>, Option<i64>)>(
            "SELECT element_type, parent_id, prev_sibling_id FROM element_tree WHERE id = ?1",
        )
        .bind(ext_node)
        .fetch_one(repo.pool())
        .await
        .expect("read extract node");
        assert_eq!(ext_row.0, crate::database::ELEMENT_TYPE_TOPIC);
        assert_eq!(
            ext_row.1,
            Some(doc_node),
            "extract's parent is the document"
        );
        // First extract: no prev sibling, and it is the document's first child.
        assert_eq!(ext_row.2, None);

        // The document's first_child_id should now point at the extract.
        let doc_first_child: (Option<i64>,) =
            sqlx::query_as("SELECT first_child_id FROM element_tree WHERE id = ?1")
                .bind(doc_node)
                .fetch_one(repo.pool())
                .await
                .expect("read doc first child");
        assert_eq!(doc_first_child.0, Some(ext_node));

        // 3. A cloze card under the extract registers an Item child.
        let mut item = LearningItem::new(ItemType::Cloze, "cloze question".to_string());
        item.extract_id = Some(extract.id.clone());
        item.document_id = Some(doc.id.clone());
        repo.create_learning_item(&item).await.expect("create item");

        let card_node = crate::database::ElementTreeRepository::new(repo.pool().clone())
            .find_node_id(crate::database::ElementKind::LearningItem, &item.id)
            .await
            .expect("find card node")
            .expect("card registered a node");
        let card_row = sqlx::query_as::<_, (i32, Option<i64>)>(
            "SELECT element_type, parent_id FROM element_tree WHERE id = ?1",
        )
        .bind(card_node)
        .fetch_one(repo.pool())
        .await
        .expect("read card node");
        assert_eq!(card_row.0, crate::database::ELEMENT_TYPE_ITEM);
        assert_eq!(
            card_row.1,
            Some(ext_node),
            "card's parent is the extract, not the document"
        );

        // documents.learning_item_count must have been bumped (task 2.9).
        let (count,): (i32,) =
            sqlx::query_as("SELECT learning_item_count FROM documents WHERE id = ?1")
                .bind(&doc.id)
                .fetch_one(repo.pool())
                .await
                .expect("read count");
        assert_eq!(count, 1);

        // Silence unused-mut warnings for the constructed models above.
        let _ = &mut doc;
        let _ = &mut extract;
        let _ = &mut item;
    }

    /// Task 2.13 (sibling wiring): two extracts under one document are linked
    /// as siblings in creation order.
    #[tokio::test]
    async fn element_tree_extract_siblings_are_chained_in_creation_order() {
        let repo = setup_repo().await;
        let doc = Document::new(
            "Siblings".to_string(),
            "/s.pdf".to_string(),
            FileType::Markdown,
        );
        repo.create_document(&doc).await.expect("create document");

        let e1 = Extract::new(doc.id.clone(), "first".to_string());
        let e2 = Extract::new(doc.id.clone(), "second".to_string());
        repo.create_extract(&e1).await.expect("create e1");
        // Tiny delay so date_created ordering is unambiguous.
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        repo.create_extract(&e2).await.expect("create e2");

        let et = crate::database::ElementTreeRepository::new(repo.pool().clone());
        let n1 = et
            .find_node_id(crate::database::ElementKind::Extract, &e1.id)
            .await
            .unwrap()
            .unwrap();
        let n2 = et
            .find_node_id(crate::database::ElementKind::Extract, &e2.id)
            .await
            .unwrap()
            .unwrap();

        let r1 = et.get_node(n1).await.unwrap().unwrap();
        let r2 = et.get_node(n2).await.unwrap().unwrap();
        assert_eq!(r1.next_sibling_id, Some(n2), "e1 -> e2");
        assert_eq!(r2.prev_sibling_id, Some(n1), "e2 <- e1");
        assert!(r1.prev_sibling_id.is_none());
        assert!(r2.next_sibling_id.is_none());
    }

    /// Task 2.13 (unlink on delete): deleting an extract unlinks its overlay
    /// node from the sibling chain.
    #[tokio::test]
    async fn element_tree_extract_delete_unlinks_node() {
        let repo = setup_repo().await;
        let doc = Document::new("Del".to_string(), "/d.pdf".to_string(), FileType::Pdf);
        repo.create_document(&doc).await.expect("create document");
        let e1 = Extract::new(doc.id.clone(), "first".to_string());
        let e2 = Extract::new(doc.id.clone(), "second".to_string());
        let e3 = Extract::new(doc.id.clone(), "third".to_string());
        repo.create_extract(&e1).await.expect("e1");
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        repo.create_extract(&e2).await.expect("e2");
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        repo.create_extract(&e3).await.expect("e3");

        // Delete the middle extract; e1 and e3 should reconnect.
        repo.delete_extract(&e2.id).await.expect("delete e2");

        let et = crate::database::ElementTreeRepository::new(repo.pool().clone());
        let n1 = et
            .find_node_id(crate::database::ElementKind::Extract, &e1.id)
            .await
            .unwrap()
            .unwrap();
        let n3 = et
            .find_node_id(crate::database::ElementKind::Extract, &e3.id)
            .await
            .unwrap()
            .unwrap();
        let r1 = et.get_node(n1).await.unwrap().unwrap();
        let r3 = et.get_node(n3).await.unwrap().unwrap();
        assert_eq!(r1.next_sibling_id, Some(n3));
        assert_eq!(r3.prev_sibling_id, Some(n1));

        // The concrete extracts table lost one row; the overlay node for e2
        // was unlinked from the chain (spec allows the row to be retained for
        // history). What matters is the live extracts count dropped.
        let (extract_rows,): (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM extracts WHERE document_id = ?1")
                .bind(&doc.id)
                .fetch_one(repo.pool())
                .await
                .unwrap();
        assert_eq!(extract_rows, 2);
        let _ = element_tree_count; // helper retained for other tests
    }

    /// Task 2.14: migration backfill reconstructs the tree from existing FKs.
    /// We insert documents / extracts / learning_items directly (bypassing the
    /// tree-wiring in create_*), then re-run the migration's backfill SQL and
    /// assert it produced the expected node count and edges.
    #[tokio::test]
    async fn element_tree_migration_backfill_reconstructs_edges() {
        // The 078 migration runs during db.migrate(), so to test the backfill
        // in isolation we: (a) create a fresh migrated DB (empty tree), then
        // (b) insert concrete rows directly, then (c) re-run the backfill SQL
        // statements manually and assert the reconstructed tree.
        let db = Database::new(PathBuf::from(":memory:")).await.expect("db");
        db.migrate().await.expect("migrate");
        let pool = db.pool();

        // No nodes yet — a fresh migrate of an empty DB backfills nothing.
        let (empty,): (i64,) = sqlx::query_as("SELECT COUNT(*) FROM element_tree")
            .fetch_one(pool)
            .await
            .unwrap();
        assert_eq!(empty, 0);

        // Insert one document, one extract under it, and one card under the
        // extract — directly via SQL, simulating pre-overlay data.
        let now = Utc::now().to_rfc3339();
        sqlx::query(
            r#"INSERT INTO documents (id, collection_id, title, file_path, file_type, tags, date_added, date_modified, extract_count, learning_item_count, priority_rating, priority_slider, priority_score, is_archived, is_favorite, is_dismissed)
               VALUES ('d1','00000000-0000-0000-0000-000000000001','t','/d.pdf','pdf','[]','2024-01-01','2024-01-01',1,1,0,0,0,0,0,0)"#,
        )
        .execute(pool).await.unwrap();
        sqlx::query(
            r#"INSERT INTO extracts (id, collection_id, document_id, content, progressive_disclosure_level, max_disclosure_level, date_created, date_modified, tags, review_count, reps)
               VALUES ('e1','00000000-0000-0000-0000-000000000001','d1','c',0,3,'2024-01-02','2024-01-02','[]',0,0)"#,
        )
        .execute(pool).await.unwrap();
        sqlx::query(
            r#"INSERT INTO learning_items (id, collection_id, extract_id, document_id, item_type, question, difficulty, interval, ease_factor, due_date, date_created, date_modified, review_count, lapses, state, is_suspended, tags, image_asset_ids)
               VALUES ('c1','00000000-0000-0000-0000-000000000001','e1','d1','cloze','q',3,0,2.5,'2024-01-03','2024-01-03','2024-01-03',0,0,'new',0,'[]','[]')"#,
        )
        .execute(pool).await.unwrap();

        // Re-run the backfill block from migration 078 in the same shape. (We
        // can't re-run the migration itself — it's already recorded — so we
        // exercise the same SQL the migration carries, proving the backfill is
        // idempotent and reconstructs edges from the FKs.)
        for stmt in [
            "INSERT INTO element_tree (element_kind, element_ref_id, parent_id, first_child_id, next_sibling_id, prev_sibling_id, element_type, concept_link_id, inter_element_link_id, descendant_count_a, descendant_count_b, sort_order, created_at) SELECT 'document', d.id, NULL, NULL, NULL, NULL, 0, NULL, NULL, 0, 0, 0, d.date_added FROM documents d WHERE NOT EXISTS (SELECT 1 FROM element_tree e WHERE e.element_kind = 'document' AND e.element_ref_id = d.id)",
            "INSERT INTO element_tree (element_kind, element_ref_id, parent_id, first_child_id, next_sibling_id, prev_sibling_id, element_type, concept_link_id, inter_element_link_id, descendant_count_a, descendant_count_b, sort_order, created_at) SELECT 'extract', x.id, ed.id, NULL, NULL, NULL, 0, NULL, NULL, 0, 0, ROW_NUMBER() OVER (PARTITION BY x.document_id ORDER BY x.date_created), x.date_created FROM extracts x JOIN element_tree ed ON ed.element_kind = 'document' AND ed.element_ref_id = x.document_id WHERE NOT EXISTS (SELECT 1 FROM element_tree e WHERE e.element_kind = 'extract' AND e.element_ref_id = x.id)",
            "INSERT INTO element_tree (element_kind, element_ref_id, parent_id, first_child_id, next_sibling_id, prev_sibling_id, element_type, concept_link_id, inter_element_link_id, descendant_count_a, descendant_count_b, sort_order, created_at) SELECT 'learning_item', li.id, COALESCE(ex.id, ed.id), NULL, NULL, NULL, 1, NULL, NULL, 0, 0, ROW_NUMBER() OVER (PARTITION BY COALESCE(li.extract_id, li.document_id) ORDER BY li.date_created), li.date_created FROM learning_items li LEFT JOIN element_tree ex ON ex.element_kind = 'extract' AND ex.element_ref_id = li.extract_id LEFT JOIN element_tree ed ON ed.element_kind = 'document' AND ed.element_ref_id = li.document_id WHERE NOT EXISTS (SELECT 1 FROM element_tree e WHERE e.element_kind = 'learning_item' AND e.element_ref_id = li.id)",
        ] {
            sqlx::query(stmt).execute(pool).await.expect("backfill stmt");
        }
        // Stitch sibling chains / first child pointers.
        sqlx::query("UPDATE element_tree SET first_child_id = (SELECT e2.id FROM element_tree e2 WHERE e2.parent_id = element_tree.id ORDER BY e2.sort_order, e2.created_at, e2.id LIMIT 1) WHERE EXISTS (SELECT 1 FROM element_tree c WHERE c.parent_id = element_tree.id)").execute(pool).await.unwrap();
        sqlx::query("UPDATE element_tree SET next_sibling_id = (SELECT n.id FROM element_tree n WHERE n.parent_id = element_tree.parent_id AND (n.sort_order, n.created_at, n.id) > (element_tree.sort_order, element_tree.created_at, element_tree.id) ORDER BY n.sort_order, n.created_at, n.id LIMIT 1) WHERE parent_id IS NOT NULL").execute(pool).await.unwrap();
        sqlx::query("UPDATE element_tree SET prev_sibling_id = (SELECT p.id FROM element_tree p WHERE p.parent_id = element_tree.parent_id AND (p.sort_order, p.created_at, p.id) < (element_tree.sort_order, element_tree.created_at, element_tree.id) ORDER BY p.sort_order DESC, p.created_at DESC, p.id DESC LIMIT 1) WHERE parent_id IS NOT NULL").execute(pool).await.unwrap();

        // Three nodes total: one document, one extract, one card.
        let (total,): (i64,) = sqlx::query_as("SELECT COUNT(*) FROM element_tree")
            .fetch_one(pool)
            .await
            .unwrap();
        assert_eq!(total, 3);

        // The extract's parent is the document; the card's parent is the extract.
        let ext_parent: (Option<i64>,) = sqlx::query_as(
            "SELECT parent_id FROM element_tree WHERE element_kind='extract' AND element_ref_id='e1'",
        )
        .fetch_one(pool).await.unwrap();
        let doc_node: i64 = sqlx::query_as::<_, (i64,)>(
            "SELECT id FROM element_tree WHERE element_kind='document' AND element_ref_id='d1'",
        )
        .fetch_one(pool)
        .await
        .unwrap()
        .0;
        assert_eq!(ext_parent.0, Some(doc_node));

        let card_parent: (Option<i64>,) = sqlx::query_as(
            "SELECT parent_id FROM element_tree WHERE element_kind='learning_item' AND element_ref_id='c1'",
        )
        .fetch_one(pool).await.unwrap();
        let ext_node: i64 = sqlx::query_as::<_, (i64,)>(
            "SELECT id FROM element_tree WHERE element_kind='extract' AND element_ref_id='e1'",
        )
        .fetch_one(pool)
        .await
        .unwrap()
        .0;
        assert_eq!(card_parent.0, Some(ext_node));

        // The document's first child is the extract (its only Topic child).
        let doc_first: (Option<i64>,) =
            sqlx::query_as("SELECT first_child_id FROM element_tree WHERE id = ?1")
                .bind(doc_node)
                .fetch_one(pool)
                .await
                .unwrap();
        assert_eq!(doc_first.0, Some(ext_node));

        // Idempotency: re-running the backfill inserts nothing new.
        sqlx::query("INSERT INTO element_tree (element_kind, element_ref_id, parent_id, first_child_id, next_sibling_id, prev_sibling_id, element_type, concept_link_id, inter_element_link_id, descendant_count_a, descendant_count_b, sort_order, created_at) SELECT 'document', d.id, NULL, NULL, NULL, NULL, 0, NULL, NULL, 0, 0, 0, d.date_added FROM documents d WHERE NOT EXISTS (SELECT 1 FROM element_tree e WHERE e.element_kind = 'document' AND e.element_ref_id = d.id)").execute(pool).await.unwrap();
        let (still,): (i64,) = sqlx::query_as("SELECT COUNT(*) FROM element_tree")
            .fetch_one(pool)
            .await
            .unwrap();
        assert_eq!(still, 3);

        // Use `now` to avoid an unused-variable warning if the compiler
        // complains (the RFC3339 timestamps above are inlined).
        let _ = now;
    }

    #[tokio::test]
    async fn update_learning_item_content_persists_columns_and_leaves_scheduling_untouched() {
        let repo = setup_repo().await;
        let mut item = LearningItem::new(ItemType::Basic, "Old question".to_string());
        item.answer = Some("Old answer".to_string());
        // Simulate a card that has been graded: the content edit must not
        // disturb any of this scheduling state.
        item.due_date = Utc::now() + chrono::Duration::days(12);
        item.interval = 9.0;
        item.ease_factor = 2.15;
        item.review_count = 7;
        item.lapses = 2;
        item.state = crate::models::ItemState::Review;
        item.tags = vec!["deck-a".to_string()];
        repo.create_learning_item(&item).await.expect("seed item");

        // Direct write with no sync/receive path involved: the row must carry
        // the new content after a plain re-read.
        let updated = repo
            .update_learning_item_content(&item.id, "New question", Some("New answer"), None)
            .await
            .expect("update content")
            .expect("row exists");
        assert_eq!(updated.question, "New question");
        assert_eq!(updated.answer.as_deref(), Some("New answer"));

        let reread = repo
            .get_learning_item_by_id(&item.id)
            .await
            .expect("re-read")
            .expect("row exists");
        assert_eq!(reread.question, "New question");
        assert_eq!(reread.answer.as_deref(), Some("New answer"));
        // Scheduling state survives the content edit untouched.
        assert_eq!(reread.due_date, item.due_date);
        assert_eq!(reread.interval, 9.0);
        assert_eq!(reread.ease_factor, 2.15);
        assert_eq!(reread.review_count, 7);
        assert_eq!(reread.lapses, 2);
        assert!(matches!(reread.state, crate::models::ItemState::Review));
        assert_eq!(reread.tags, vec!["deck-a".to_string()]);
    }

    #[tokio::test]
    async fn update_learning_item_content_writes_optional_columns_only_when_supplied() {
        let repo = setup_repo().await;
        let mut item = LearningItem::new(ItemType::Cloze, "Cloze question".to_string());
        item.answer = Some("Cloze answer".to_string());
        item.cloze_text = Some("The {{c1::sun}} rises in the east.".to_string());
        repo.create_learning_item(&item).await.expect("seed item");

        // Omitting answer/cloze_text leaves both stored columns unchanged —
        // partial-update callers (e.g. the Knowledge Sphere rename) must not
        // have their answer silently nulled by a question-only edit.
        let question_only = repo
            .update_learning_item_content(&item.id, "Edited question", None, None)
            .await
            .expect("question-only update")
            .expect("row exists");
        assert_eq!(question_only.question, "Edited question");
        assert_eq!(question_only.answer.as_deref(), Some("Cloze answer"));
        assert_eq!(
            question_only.cloze_text.as_deref(),
            Some("The {{c1::sun}} rises in the east.")
        );

        // Supplying them replaces them.
        let with_both = repo
            .update_learning_item_content(
                &item.id,
                "Edited question",
                Some(""),
                Some("The {{c1::moon}} rises at night."),
            )
            .await
            .expect("full update")
            .expect("row exists");
        assert_eq!(with_both.answer.as_deref(), Some(""));
        assert_eq!(
            with_both.cloze_text.as_deref(),
            Some("The {{c1::moon}} rises at night.")
        );

        // Unknown ids report no row instead of failing silently.
        let missing = repo
            .update_learning_item_content("does-not-exist", "q", None, None)
            .await
            .expect("no-error on missing id");
        assert!(missing.is_none());
    }

    #[tokio::test]
    async fn update_learning_item_content_and_tags_with_version_atomicity_and_invariance() {
        let repo = setup_repo().await;
        let mut item = LearningItem::new(
            ItemType::Cloze,
            "Original {{c1::cloze}} question".to_string(),
        );
        item.answer = Some("Original answer".to_string());
        item.cloze_text = Some("Original {{c1::cloze}} text".to_string());
        item.cloze_ranges = Some(vec![(9, 14)]);
        item.tags = vec!["tag1".to_string(), "tag2".to_string()];
        item.due_date = Utc::now() + chrono::Duration::days(5);
        item.interval = 14.5;
        item.ease_factor = 2.4;
        item.review_count = 11;
        item.lapses = 3;
        item.priority_slider = 85;
        item.priority_score = 0.85;
        item.priority_explicitly_set = true;
        let doc = Document::new(
            "Doc".to_string(),
            "/tmp/test_doc.pdf".to_string(),
            FileType::Pdf,
        );
        repo.create_document(&doc).await.expect("create doc");
        item.document_id = Some(doc.id.clone());
        item.extract_id = None;
        item.memory_state = Some(crate::models::MemoryState::new(12.0, 3.5));

        repo.create_learning_item(&item).await.expect("seed item");
        let initial = repo
            .get_learning_item_by_id(&item.id)
            .await
            .expect("fetch initial")
            .expect("initial exists");

        let updated = repo
            .update_learning_item_content_and_tags_with_version(
                &item.id,
                "Updated question",
                Some("Updated answer"),
                Some("Updated {{c1::text}}"),
                Some(&[(8, 12)]),
                Some(&["tag3".to_string(), "tag4".to_string()]),
                Some("Reason 1"),
            )
            .await
            .expect("update succeeds")
            .expect("row exists");

        // 1. Content and tags updated
        assert_eq!(updated.question, "Updated question");
        assert_eq!(updated.answer.as_deref(), Some("Updated answer"));
        assert_eq!(updated.cloze_text.as_deref(), Some("Updated {{c1::text}}"));
        assert_eq!(updated.cloze_ranges, Some(vec![(8, 12)]));
        assert_eq!(updated.tags, vec!["tag3".to_string(), "tag4".to_string()]);

        // 2. All scheduling, priority, memory, source fields completely preserved
        assert_eq!(updated.due_date, initial.due_date);
        assert_eq!(updated.interval, initial.interval);
        assert_eq!(updated.ease_factor, initial.ease_factor);
        assert_eq!(updated.review_count, initial.review_count);
        assert_eq!(updated.lapses, initial.lapses);
        assert_eq!(updated.priority_slider, initial.priority_slider);
        assert_eq!(updated.priority_score, initial.priority_score);
        assert_eq!(
            updated.priority_explicitly_set,
            initial.priority_explicitly_set
        );
        assert_eq!(updated.source_reference, item.source_reference);
        assert_eq!(updated.document_id, item.document_id);
        assert_eq!(updated.extract_id, item.extract_id);
        assert_eq!(
            updated
                .memory_state
                .as_ref()
                .map(|m| (m.stability, m.difficulty)),
            item.memory_state
                .as_ref()
                .map(|m| (m.stability, m.difficulty))
        );

        // 3. Version snapshot recorded prior state
        let versions: Vec<String> = sqlx::query_scalar(
            "SELECT value FROM settings WHERE key LIKE ?1 ORDER BY date_modified DESC",
        )
        .bind(format!("card_version:{}:%", item.id))
        .fetch_all(repo.pool())
        .await
        .expect("fetch versions");

        assert_eq!(versions.len(), 1);
        let parsed_ver: CardVersionEntry =
            serde_json::from_str(&versions[0]).expect("parse version");
        assert_eq!(parsed_ver.question, "Original {{c1::cloze}} question");
        assert_eq!(parsed_ver.answer.as_deref(), Some("Original answer"));
        assert_eq!(
            parsed_ver.cloze_text.as_deref(),
            Some("Original {{c1::cloze}} text")
        );
        assert_eq!(parsed_ver.cloze_ranges, Some(vec![(9, 14)]));
        assert_eq!(
            parsed_ver.tags,
            Some(vec!["tag1".to_string(), "tag2".to_string()])
        );
        assert_eq!(parsed_ver.reason.as_deref(), Some("Reason 1"));
    }

    #[tokio::test]
    async fn restore_learning_item_version_preserves_absent_fields_in_old_snapshots() {
        let repo = setup_repo().await;
        let mut item = LearningItem::new(ItemType::Cloze, "Current question".to_string());
        item.answer = Some("Current answer".to_string());
        item.cloze_text = Some("Current {{c1::cloze}}".to_string());
        item.cloze_ranges = Some(vec![(8, 13)]);
        item.tags = vec!["preserved-tag".to_string()];
        item.due_date = Utc::now() + chrono::Duration::days(10);
        item.interval = 20.0;
        repo.create_learning_item(&item).await.expect("seed item");

        // Old version snapshot without cloze_text, cloze_ranges, or tags fields
        let old_json = format!(
            r#"{{"version_id":"old-v1","item_id":"{}","timestamp":"2026-01-01T00:00:00Z","reason":"old edit","question":"Old Q","answer":"Old A"}}"#,
            item.id
        );
        let parsed_old: CardVersionEntry =
            serde_json::from_str(&old_json).expect("parse old version");
        assert!(parsed_old.cloze_text.is_none());
        assert!(parsed_old.cloze_ranges.is_none());
        assert!(parsed_old.tags.is_none());

        // Restore using update_learning_item_content_and_tags_with_version (simulating revert)
        let restored = repo
            .update_learning_item_content_and_tags_with_version(
                &item.id,
                &parsed_old.question,
                parsed_old.answer.as_deref(),
                parsed_old.cloze_text.as_deref(),
                parsed_old.cloze_ranges.as_deref(),
                parsed_old.tags.as_deref(),
                Some("Revert to old"),
            )
            .await
            .expect("restore succeeds")
            .expect("row exists");

        // Question and answer restored
        assert_eq!(restored.question, "Old Q");
        assert_eq!(restored.answer.as_deref(), Some("Old A"));

        // Absent fields preserved!
        assert_eq!(
            restored.cloze_text.as_deref(),
            Some("Current {{c1::cloze}}")
        );
        assert_eq!(restored.cloze_ranges, Some(vec![(8, 13)]));
        assert_eq!(restored.tags, vec!["preserved-tag".to_string()]);

        // Scheduling unchanged
        assert_eq!(restored.due_date, item.due_date);
        assert_eq!(restored.interval, 20.0);
    }
}

// ---------------------------------------------------------------------------
// Dynamic Adaptive Queue Engine
//
// Four read paths plus one write, all additive. None of them touches a scheduler
// table: ranking reads scheduling state and telemetry, it never mutates them.
// ---------------------------------------------------------------------------

impl Repository {
    /// Persist a ranking snapshot for later restore.
    ///
    /// `INSERT OR REPLACE` keyed by a fresh id, so history is retained and a
    /// caller restoring "the last snapshot for this knob signature" gets the most
    /// recent one. Snapshots are pruned separately; they are cheap to rebuild but
    /// not free to recompute identically, which is why they are stored at all.
    pub async fn daqe_store_snapshot(
        &self,
        snapshot: &crate::models::daqe::QueueSnapshot,
    ) -> crate::error::Result<()> {
        let knobs_json = serde_json::to_string(&snapshot.knobs).unwrap_or_else(|_| "{}".into());
        let ranked_ids_json = serde_json::to_string(
            &snapshot
                .ranked
                .iter()
                .map(|r| &r.item.id)
                .collect::<Vec<_>>(),
        )
        .unwrap_or_else(|_| "[]".into());
        let top10_json = serde_json::to_string(
            &snapshot
                .top10
                .iter()
                .map(|r| &r.item.id)
                .collect::<Vec<_>>(),
        )
        .unwrap_or_else(|_| "[]".into());
        let breakdown_json = serde_json::to_string(
            &snapshot
                .ranked
                .iter()
                .map(|r| &r.breakdown)
                .collect::<Vec<_>>(),
        )
        .unwrap_or_else(|_| "[]".into());

        sqlx::query(
            "INSERT OR REPLACE INTO daqe_queue_snapshots
                (id, collection_id, profile, knobs_json, ranked_ids_json,
                 term_breakdown_json, top10_json, computed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&snapshot.id)
        .bind(snapshot.collection_id.as_deref())
        .bind(&snapshot.profile)
        .bind(knobs_json)
        .bind(ranked_ids_json)
        .bind(breakdown_json)
        .bind(top10_json)
        .bind(snapshot.computed_at.to_rfc3339())
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// The newest snapshot for this collection and knob signature.
    ///
    /// Matching on the exact `knobs_json` is what makes reuse sound: a snapshot
    /// produced under different knobs is a different ordering, and serving it
    /// would show the user a ranking their settings do not describe.
    pub async fn daqe_load_snapshot(
        &self,
        collection_id: Option<&str>,
        knobs: &crate::models::daqe::DaqeKnobs,
    ) -> crate::error::Result<Option<crate::models::daqe::QueueSnapshot>> {
        let knobs_json = serde_json::to_string(knobs).unwrap_or_else(|_| "{}".into());
        let row: Option<(
            String,
            Option<String>,
            String,
            String,
            String,
            String,
            String,
        )> = sqlx::query_as(
            "SELECT id, collection_id, profile, ranked_ids_json,
                    term_breakdown_json, top10_json, computed_at
             FROM daqe_queue_snapshots
             WHERE knobs_json = ?
               AND ((collection_id IS NULL AND ? IS NULL) OR collection_id = ?)
             ORDER BY computed_at DESC
             LIMIT 1",
        )
        .bind(&knobs_json)
        .bind(collection_id)
        .bind(collection_id)
        .fetch_optional(&self.pool)
        .await?;

        let Some((id, collection_id, profile, ranked_ids, breakdowns, _top10, computed_at)) = row
        else {
            return Ok(None);
        };

        let ids: Vec<String> = serde_json::from_str(&ranked_ids).unwrap_or_default();
        let breakdown_values: Vec<crate::models::daqe::TermBreakdown> =
            serde_json::from_str(&breakdowns).unwrap_or_default();
        // The stored order carries ids, not items: the item payloads belong to the
        // caller, which already has them. Restoring is therefore a *projection*,
        // and the store does the projection. What is recovered here is the order,
        // the scores, and the breakdowns.
        let ranked: Vec<crate::models::daqe::RankedItem> = ids
            .into_iter()
            .zip(breakdown_values)
            .enumerate()
            .map(
                |(input_index, (id, breakdown))| crate::models::daqe::RankedItem {
                    item: crate::models::queue::QueueItem {
                        id,
                        ..Default::default()
                    },
                    score: breakdown.score(),
                    breakdown,
                    input_index,
                },
            )
            .collect();

        let computed_at = chrono::DateTime::parse_from_rfc3339(&computed_at)
            .map(|parsed| parsed.with_timezone(&chrono::Utc))
            .unwrap_or_else(|_| chrono::Utc::now());
        let top10 = ranked.iter().take(10).cloned().collect();

        Ok(Some(crate::models::daqe::QueueSnapshot {
            id,
            collection_id,
            profile,
            knobs: *knobs,
            ranked,
            top10,
            computed_at,
            rubric_version: crate::models::daqe::RANKER_RUBRIC_VERSION,
        }))
    }

    /// Resistance counts for one item, as the friction penalty reads them.
    ///
    /// Defaults to "untracked" for an item with no rows, which is the same as a
    /// zero penalty — the point being that absence is never imputed into a
    /// positive resistance score.
    pub async fn daqe_friction_inputs(
        &self,
        item_id: &str,
    ) -> crate::error::Result<crate::algorithms::daqe::FrictionInputs> {
        let observed: (i64, i64, i64) = sqlx::query_as(
            "SELECT COALESCE(SUM(active_seconds), 0) * 1000,
                    COALESCE(SUM(idle_time_ms), 0),
                    COUNT(*)
             FROM item_activity_log
             WHERE item_id = ?",
        )
        .bind(item_id)
        .fetch_one(&self.pool)
        .await?;

        // Postponement and abandonment counts come from the existing queue tables
        // rather than a DAQE table of their own; `is_dismissed` and the postpone
        // history already recorded against the item are the evidence.
        let postpone_count: Option<(i64,)> = sqlx::query_as(
            "SELECT COUNT(*) FROM (SELECT 1 FROM postpone_log WHERE item_id = ? LIMIT 100)",
        )
        .bind(item_id)
        .fetch_optional(&self.pool)
        .await
        .unwrap_or(None);

        // A session under ten seconds of active dwell is a skip, not a read. The
        // threshold belongs here, in the producer, not in the caller.
        let rapid_skips: i64 = sqlx::query_as(
            "SELECT COUNT(*) FROM item_activity_log
             WHERE item_id = ? AND active_seconds < 10",
        )
        .bind(item_id)
        .fetch_optional(&self.pool)
        .await
        .ok()
        .flatten()
        .map(|(count,)| count)
        .unwrap_or(0);

        let (active_ms, idle_ms, _sessions) = observed;

        Ok(crate::algorithms::daqe::FrictionInputs {
            postpone_count: postpone_count
                .map(|(count,)| count as i32)
                .unwrap_or_default(),
            rapid_skip_count: rapid_skips as i32,
            active_dwell_ms: active_ms,
            idle_time_ms: idle_ms,
            abandoned_reviews: 0,
        })
    }

    /// The item's `relevance.rs` composite, when it can be computed.
    ///
    /// `Ok(None)` means "no relevance measured" — no goal, no rating history, no
    /// semantic index entry — which the ranker reports as an untracked term rather
    /// than as a neutral-looking score.
    pub async fn daqe_relevance(
        &self,
        item: &crate::models::queue::QueueItem,
    ) -> crate::error::Result<Option<f64>> {
        let tags_json: Option<(Option<String>,)> =
            sqlx::query_as("SELECT tags FROM documents WHERE id = ?")
                .bind(&item.document_id)
                .fetch_optional(&self.pool)
                .await
                .unwrap_or(None);

        let Some((Some(tags_json),)) = tags_json else {
            return Ok(None);
        };
        let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
        if tags.is_empty() {
            return Ok(None);
        }

        // This path carries the tag-affinity signal only. The classifier and
        // semantic signals need the semantic index and the classifier registry,
        // which live outside a ranking pass. `compute_relevance` redistributes a
        // missing signal's weight proportionally among the survivors rather than
        // treating it as zero — which is exactly why calling it with empty
        // collaborators still yields a usable score instead of a zero.
        let input = crate::algorithms::relevance::RelevanceInput {
            item_id: item.id.clone(),
            item_type: crate::algorithms::relevance::RelevanceItemType::Document,
            tags,
            author: None,
            feed_id: None,
            category: item.category.clone(),
            source: item.source.clone(),
            title: item.document_title.clone(),
            embedding: None,
        };
        let result = crate::algorithms::relevance::compute_relevance(
            &input,
            &[],
            &crate::algorithms::relevance::TagAffinityCache::new(200),
            &std::collections::HashMap::new(),
            &None,
        );
        Ok(Some(result.score))
    }

    /// Items reviewed in the current session, for the interleaving penalty.
    ///
    /// Ordered most-recent-last, matching `RankContext::recent_window`'s
    /// expectation that the window is the trailing slice.
    pub async fn daqe_recent_history(
        &self,
    ) -> crate::error::Result<Vec<crate::algorithms::daqe::RecentItem>> {
        let rows: Vec<(String, String, Option<String>, String)> = sqlx::query_as(
            "SELECT item_id, item_type, category, MAX(started_at) AS last_seen
             FROM item_activity_log
             GROUP BY item_id, item_type
             ORDER BY last_seen DESC
             LIMIT 20",
        )
        .fetch_all(&self.pool)
        .await
        .unwrap_or_default();

        Ok(rows
            .into_iter()
            .rev()
            .map(
                |(item_id, item_type, topic, _)| crate::algorithms::daqe::RecentItem {
                    item_id,
                    topic,
                    item_type,
                },
            )
            .collect())
    }
}
