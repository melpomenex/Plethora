//! Modality-aware active learning time accounting and overlap-safe interval union.

use crate::error::Result;
use crate::models::learning_session::RecordActivityIntervalInput;
use chrono::{DateTime, Utc};
use sqlx::{Pool, Row, Sqlite};
use uuid::Uuid;

#[derive(Clone)]
pub struct TimeAccountingRepository {
    pool: Pool<Sqlite>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModalityTimeBreakdown {
    pub modality: String,
    pub active_seconds: i64,
    pub background_seconds: i64,
    pub content_covered_seconds: i64,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeAccountingSummary {
    /// Union of overlapping eligible active/background intervals (never double-counted).
    pub total_active_seconds: i64,
    pub total_background_seconds: i64,
    pub total_paused_seconds: i64,
    pub total_inactive_seconds: i64,
    pub total_content_covered_seconds: i64,
    pub by_modality: Vec<ModalityTimeBreakdown>,
}

impl TimeAccountingRepository {
    pub fn new(pool: Pool<Sqlite>) -> Self {
        Self { pool }
    }

    /// Idempotent recording of an activity time interval.
    pub async fn record_interval(&self, input: &RecordActivityIntervalInput) -> Result<bool> {
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        let res = sqlx::query(
            "INSERT INTO learning_activity_intervals (
                id, idempotency_key, modality, surface, session_id,
                entity_kind, entity_id, document_id, study_plan_id, subject_tag,
                started_at, ended_at, active_seconds, paused_seconds, inactive_seconds,
                background_seconds, wall_clock_seconds, content_covered_seconds,
                playback_rate, is_background, is_local_only, created_at
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5,
                ?6, ?7, ?8, ?9, ?10,
                ?11, ?12, ?13, ?14, ?15,
                ?16, ?17, ?18, ?19, ?20, ?21, ?22
             ) ON CONFLICT(idempotency_key) DO NOTHING",
        )
        .bind(&id)
        .bind(&input.idempotency_key)
        .bind(&input.modality)
        .bind(&input.surface)
        .bind(&input.session_id)
        .bind(&input.entity_kind)
        .bind(&input.entity_id)
        .bind(&input.document_id)
        .bind(&input.study_plan_id)
        .bind(&input.subject_tag)
        .bind(&input.started_at)
        .bind(&input.ended_at)
        .bind(input.active_seconds.max(0))
        .bind(input.paused_seconds.unwrap_or(0).max(0))
        .bind(input.inactive_seconds.unwrap_or(0).max(0))
        .bind(input.background_seconds.unwrap_or(0).max(0))
        .bind(input.wall_clock_seconds.unwrap_or(0).max(0))
        .bind(input.content_covered_seconds.unwrap_or(0).max(0))
        .bind(input.playback_rate.unwrap_or(1.0).max(0.1))
        .bind(if input.is_background.unwrap_or(false) { 1i64 } else { 0i64 })
        .bind(if input.is_local_only.unwrap_or(false) { 1i64 } else { 0i64 })
        .bind(&now)
        .execute(&self.pool)
        .await?;

        Ok(res.rows_affected() > 0)
    }

    /// Computes overlap-safe total active learning time (via interval union) and
    /// per-modality breakdowns for `[start_iso, end_iso]`, optionally filtered by
    /// `mode_scope` (`all`, `guided`, `independent`).
    pub async fn summarize_range(
        &self,
        start_iso: &str,
        end_iso: &str,
        mode_scope: &str,
    ) -> Result<TimeAccountingSummary> {
        let window_start = parse_utc_secs(start_iso).unwrap_or(0);
        let window_end = parse_utc_secs(end_iso).unwrap_or(i64::MAX);

        let mode_clause = match mode_scope {
            "guided" => "AND session_id IS NOT NULL",
            "independent" => "AND session_id IS NULL",
            _ => "",
        };

        let sql = format!(
            "SELECT modality, started_at, ended_at, active_seconds, paused_seconds,
                    inactive_seconds, background_seconds, content_covered_seconds
             FROM learning_activity_intervals
             WHERE ended_at >= ?1 AND started_at <= ?2 {}
             ORDER BY started_at ASC",
            mode_clause
        );

        let rows = sqlx::query(&sql)
            .bind(start_iso)
            .bind(end_iso)
            .fetch_all(&self.pool)
            .await?;

        let mut spans: Vec<(i64, i64)> = Vec::with_capacity(rows.len());
        let mut by_modality_map: std::collections::BTreeMap<String, ModalityTimeBreakdown> =
            std::collections::BTreeMap::new();
        let mut total_background_seconds = 0i64;
        let mut total_paused_seconds = 0i64;
        let mut total_inactive_seconds = 0i64;
        let mut total_content_covered_seconds = 0i64;

        for row in &rows {
            let modality: String = row.try_get("modality")?;
            let s_str: String = row.try_get("started_at")?;
            let e_str: String = row.try_get("ended_at")?;
            let active: i64 = row.try_get("active_seconds").unwrap_or(0);
            let paused: i64 = row.try_get("paused_seconds").unwrap_or(0);
            let inactive: i64 = row.try_get("inactive_seconds").unwrap_or(0);
            let background: i64 = row.try_get("background_seconds").unwrap_or(0);
            let content_covered: i64 = row.try_get("content_covered_seconds").unwrap_or(0);

            let s = parse_utc_secs(&s_str).unwrap_or(window_start).max(window_start);
            let e = parse_utc_secs(&e_str).unwrap_or(window_end).min(window_end);
            let wall = (e - s).max(0);
            if wall == 0 {
                continue;
            }

            let total_recorded_wall: i64 = (e_str_secs(&s_str, &e_str)).max(1);
            let clip_ratio = (wall as f64 / total_recorded_wall as f64).clamp(0.0, 1.0);
            let clipped_active = ((active as f64) * clip_ratio).round() as i64;
            let clipped_bg = ((background as f64) * clip_ratio).round() as i64;
            let clipped_paused = ((paused as f64) * clip_ratio).round() as i64;
            let clipped_inactive = ((inactive as f64) * clip_ratio).round() as i64;
            let clipped_content = ((content_covered as f64) * clip_ratio).round() as i64;

            let eligible_secs = (clipped_active + clipped_bg).min(wall);
            if eligible_secs > 0 {
                spans.push((s, s + eligible_secs));
            }

            total_background_seconds += clipped_bg;
            total_paused_seconds += clipped_paused;
            total_inactive_seconds += clipped_inactive;
            total_content_covered_seconds += clipped_content;

            let entry = by_modality_map
                .entry(modality.clone())
                .or_insert_with(|| ModalityTimeBreakdown {
                    modality,
                    active_seconds: 0,
                    background_seconds: 0,
                    content_covered_seconds: 0,
                });
            entry.active_seconds += clipped_active;
            entry.background_seconds += clipped_bg;
            entry.content_covered_seconds += clipped_content;
        }

        let total_active_seconds = merge_intervals_duration(&mut spans);

        Ok(TimeAccountingSummary {
            total_active_seconds,
            total_background_seconds,
            total_paused_seconds,
            total_inactive_seconds,
            total_content_covered_seconds,
            by_modality: by_modality_map.into_values().collect(),
        })
    }
}

fn parse_utc_secs(iso: &str) -> Option<i64> {
    DateTime::parse_from_rfc3339(iso)
        .ok()
        .map(|dt| dt.with_timezone(&Utc).timestamp())
}

fn e_str_secs(start: &str, end: &str) -> i64 {
    match (parse_utc_secs(start), parse_utc_secs(end)) {
        (Some(s), Some(e)) => (e - s).max(0),
        _ => 0,
    }
}

pub fn merge_intervals_duration(spans: &mut [(i64, i64)]) -> i64 {
    if spans.is_empty() {
        return 0;
    }
    spans.sort_unstable_by_key(|span| (span.0, span.1));
    let mut total = 0i64;
    let mut cur_start = spans[0].0;
    let mut cur_end = spans[0].1;
    for &(s, e) in &spans[1..] {
        if s <= cur_end {
            cur_end = cur_end.max(e);
        } else {
            total += (cur_end - cur_start).max(0);
            cur_start = s;
            cur_end = e;
        }
    }
    total += (cur_end - cur_start).max(0);
    total
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations::run_migrations;
    use sqlx::sqlite::SqlitePoolOptions;

    async fn setup_pool() -> Pool<Sqlite> {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        run_migrations(&pool).await.unwrap();
        pool
    }

    #[tokio::test]
    async fn overlapping_audiobook_and_flashcard_review_does_not_double_count_total() {
        let pool = setup_pool().await;
        let repo = TimeAccountingRepository::new(pool);

        // Audiobook 10:00 -> 10:15 (900s background)
        repo.record_interval(&RecordActivityIntervalInput {
            idempotency_key: "audio-1".to_string(),
            modality: "audiobook".to_string(),
            surface: "audiobook_player".to_string(),
            session_id: None,
            entity_kind: Some("media_item".to_string()),
            entity_id: Some("book-1".to_string()),
            document_id: Some("book-1".to_string()),
            study_plan_id: None,
            subject_tag: None,
            started_at: "2026-12-01T10:00:00Z".to_string(),
            ended_at: "2026-12-01T10:15:00Z".to_string(),
            active_seconds: 0,
            paused_seconds: Some(0),
            inactive_seconds: Some(0),
            background_seconds: Some(900),
            wall_clock_seconds: Some(900),
            content_covered_seconds: Some(900),
            playback_rate: Some(1.0),
            is_background: Some(true),
            is_local_only: Some(false),
        })
        .await
        .unwrap();

        // Flashcard review 10:05 -> 10:15 (600s active)
        repo.record_interval(&RecordActivityIntervalInput {
            idempotency_key: "review-1".to_string(),
            modality: "flashcard_review".to_string(),
            surface: "review".to_string(),
            session_id: None,
            entity_kind: Some("learning_item".to_string()),
            entity_id: Some("queue".to_string()),
            document_id: None,
            study_plan_id: None,
            subject_tag: None,
            started_at: "2026-12-01T10:05:00Z".to_string(),
            ended_at: "2026-12-01T10:15:00Z".to_string(),
            active_seconds: 600,
            paused_seconds: Some(0),
            inactive_seconds: Some(0),
            background_seconds: Some(0),
            wall_clock_seconds: Some(600),
            content_covered_seconds: Some(0),
            playback_rate: Some(1.0),
            is_background: Some(false),
            is_local_only: Some(false),
        })
        .await
        .unwrap();

        let summary = repo
            .summarize_range("2026-12-01T00:00:00Z", "2026-12-01T23:59:59Z", "all")
            .await
            .unwrap();
        // Union of [10:00, 10:15] and [10:05, 10:15] = 900s (15m), not 1500s!
        assert_eq!(summary.total_active_seconds, 900);
        assert_eq!(summary.by_modality.len(), 2);
    }

    #[tokio::test]
    async fn midnight_boundary_clips_interval_accurately() {
        let pool = setup_pool().await;
        let repo = TimeAccountingRepository::new(pool);

        // 23:55:00 -> 00:05:00 next day (600s)
        repo.record_interval(&RecordActivityIntervalInput {
            idempotency_key: "midnight-1".to_string(),
            modality: "reading".to_string(),
            surface: "reader".to_string(),
            session_id: None,
            entity_kind: Some("document".to_string()),
            entity_id: Some("doc-1".to_string()),
            document_id: Some("doc-1".to_string()),
            study_plan_id: None,
            subject_tag: None,
            started_at: "2026-12-01T23:55:00Z".to_string(),
            ended_at: "2026-12-02T00:05:00Z".to_string(),
            active_seconds: 600,
            paused_seconds: Some(0),
            inactive_seconds: Some(0),
            background_seconds: Some(0),
            wall_clock_seconds: Some(600),
            content_covered_seconds: Some(0),
            playback_rate: Some(1.0),
            is_background: Some(false),
            is_local_only: Some(false),
        })
        .await
        .unwrap();

        let day1 = repo
            .summarize_range("2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z", "all")
            .await
            .unwrap();
        let day2 = repo
            .summarize_range("2026-12-02T00:00:00Z", "2026-12-03T00:00:00Z", "all")
            .await
            .unwrap();
        assert_eq!(day1.total_active_seconds, 300);
        assert_eq!(day2.total_active_seconds, 300);
    }
}
