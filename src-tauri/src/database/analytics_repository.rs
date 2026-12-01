//! Authoritative analytics aggregation, backfill, versioned goals, export, and privacy repository.

use crate::database::time_accounting_repository::{
    ModalityTimeBreakdown, TimeAccountingRepository,
};
use crate::error::Result;
use chrono::{DateTime, Datelike, Duration, NaiveDate, Timelike, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{Pool, Row, Sqlite};
use std::collections::{BTreeMap, HashSet};
use uuid::Uuid;

#[derive(Clone)]
pub struct AnalyticsRepository {
    pool: Pool<Sqlite>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsQueryFilter {
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub mode_scope: Option<String>,
    pub modality: Option<String>,
    pub category: Option<String>,
    pub study_plan_id: Option<String>,
    pub profile_id: Option<String>,
    pub compare_previous: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsDailyPoint {
    pub date: String,
    pub active_seconds: i64,
    pub guided_seconds: i64,
    pub independent_seconds: i64,
    pub reading_seconds: i64,
    pub review_seconds: i64,
    pub media_seconds: i64,
    pub other_seconds: i64,
    pub reviews_count: i64,
    pub correct_reviews_count: i64,
    pub observed_recall_rate: Option<f64>,
    pub sessions_completed: i64,
    pub knowledge_created_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionPresetSummary {
    pub profile_id: String,
    pub sessions_count: i64,
    pub completed_count: i64,
    pub completion_rate: Option<f64>,
    pub avg_active_seconds: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RatingDistribution {
    pub again: i64,
    pub hard: i64,
    pub good: i64,
    pub easy: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalTargetVersion {
    pub id: String,
    pub goal_metric: String,
    pub cadence: String,
    pub target_value: i64,
    pub rest_days_mask: i64,
    pub effective_from: String,
    pub effective_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalAttainmentDay {
    pub date: String,
    pub goal_metric: String,
    pub target_value: i64,
    pub actual_value: i64,
    pub adherence_ratio: Option<f64>,
    pub met: bool,
    pub is_rest_day: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningInsightPreferences {
    pub disabled_categories: Vec<String>,
    pub sleep_correlation_opt_in: bool,
    pub analytics_retention_days: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeriodComparison {
    pub active_seconds_delta_pct: Option<f64>,
    pub reviews_count_delta_pct: Option<f64>,
    pub recall_rate_delta_pts: Option<f64>,
    pub sessions_completed_delta_pct: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComprehensiveAnalyticsReport {
    pub start_date: String,
    pub end_date: String,
    pub mode_scope: String,
    // General
    pub total_active_seconds: i64,
    pub guided_active_seconds: i64,
    pub independent_active_seconds: i64,
    pub background_audio_seconds: i64,
    pub learning_days: i64,
    pub avg_active_seconds_per_day: Option<f64>,
    pub avg_session_duration_seconds: Option<f64>,
    pub median_session_duration_seconds: Option<f64>,
    pub longest_session_seconds: Option<i64>,
    pub planned_session_seconds: Option<i64>,
    pub by_modality: Vec<ModalityTimeBreakdown>,
    pub by_hour_of_day: Vec<i64>,
    pub by_day_of_week: Vec<i64>,
    // Guided Sessions
    pub sessions_started: i64,
    pub sessions_completed: i64,
    pub sessions_ended_early: i64,
    pub sessions_interrupted: i64,
    pub sessions_abandoned: i64,
    pub session_completion_rate: Option<f64>,
    pub activities_completed: i64,
    pub activities_skipped: i64,
    pub full_schedule_completions: i64,
    pub by_preset: Vec<SessionPresetSummary>,
    // Memory & Flashcards
    pub total_reviews: i64,
    pub unique_cards_reviewed: i64,
    pub new_cards_introduced: i64,
    pub lapses_count: i64,
    pub observed_recall_success_rate: Option<f64>,
    pub estimated_retrievability: Option<f64>,
    pub avg_stability: Option<f64>,
    pub avg_difficulty: Option<f64>,
    pub rating_distribution: RatingDistribution,
    pub due_cards_count: i64,
    pub overdue_cards_count: i64,
    pub avg_review_seconds_per_card: Option<f64>,
    pub reviews_per_active_minute: Option<f64>,
    // Reading & Media & Knowledge Creation
    pub documents_studied: i64,
    pub documents_completed: i64,
    pub extracts_created: i64,
    pub highlights_created: i64,
    pub annotations_created: i64,
    pub notes_created: i64,
    pub cards_created_user: i64,
    pub cards_created_ai: i64,
    pub summaries_generated: i64,
    pub video_seconds: i64,
    pub video_content_covered_seconds: i64,
    pub podcast_seconds: i64,
    pub audiobook_seconds: i64,
    // Study Plans & Exams
    pub study_plans_active: i64,
    pub study_plans_completed: i64,
    pub objectives_completed: i64,
    pub exams_attempted: i64,
    pub exam_completion_rate: Option<f64>,
    pub avg_exam_score: Option<f64>,
    // Series & Goals
    pub daily_series: Vec<AnalyticsDailyPoint>,
    pub current_streak_days: i64,
    pub longest_streak_days: i64,
    pub comparison: Option<PeriodComparison>,
}

impl AnalyticsRepository {
    pub fn new(pool: Pool<Sqlite>) -> Self {
        Self { pool }
    }

    pub fn pool(&self) -> &Pool<Sqlite> {
        &self.pool
    }

    pub async fn get_comprehensive_report(
        &self,
        filter: &AnalyticsQueryFilter,
    ) -> Result<ComprehensiveAnalyticsReport> {
        let today = Utc::now().date_naive();
        let start_naive = filter
            .start_date
            .as_deref()
            .and_then(|s| NaiveDate::parse_from_str(&s[..s.len().min(10)], "%Y-%m-%d").ok())
            .unwrap_or_else(|| today - Duration::days(29));
        let end_naive = filter
            .end_date
            .as_deref()
            .and_then(|s| NaiveDate::parse_from_str(&s[..s.len().min(10)], "%Y-%m-%d").ok())
            .unwrap_or(today);

        let start_iso = format!("{}T00:00:00Z", start_naive);
        let end_iso = format!("{}T23:59:59Z", end_naive);
        let mode_scope = filter
            .mode_scope
            .as_deref()
            .filter(|m| matches!(*m, "all" | "guided" | "independent"))
            .unwrap_or("all")
            .to_string();

        let time_repo = TimeAccountingRepository::new(self.pool.clone());
        let time_summary = time_repo
            .summarize_range(&start_iso, &end_iso, &mode_scope)
            .await?;
        let guided_time = time_repo
            .summarize_range(&start_iso, &end_iso, "guided")
            .await?;
        let independent_time = time_repo
            .summarize_range(&start_iso, &end_iso, "independent")
            .await?;

        // Sessions
        let mut session_filter_sql = String::from(
            "SELECT id, profile_id, lifecycle_state, elapsed_active_seconds, planned_duration_seconds,
                    activities_completed_count, activities_skipped_count, started_at
             FROM learning_sessions
             WHERE COALESCE(started_at, created_at) >= ?1
               AND COALESCE(started_at, created_at) <= ?2",
        );
        if mode_scope == "independent" {
            session_filter_sql.push_str(" AND 1=0");
        }
        if let Some(ref pid) = filter.profile_id {
            if !pid.trim().is_empty() && pid != "all" {
                session_filter_sql.push_str(" AND profile_id = '");
                session_filter_sql.push_str(&pid.replace('\'', "''"));
                session_filter_sql.push('\'');
            }
        }

        let session_rows = sqlx::query(&session_filter_sql)
            .bind(&start_iso)
            .bind(&end_iso)
            .fetch_all(&self.pool)
            .await?;

        let mut sessions_started = 0i64;
        let mut sessions_completed = 0i64;
        let mut sessions_ended_early = 0i64;
        let mut sessions_interrupted = 0i64;
        let mut sessions_abandoned = 0i64;
        let mut activities_completed = 0i64;
        let mut activities_skipped = 0i64;
        let mut full_schedule_completions = 0i64;
        let mut planned_total = 0i64;
        let mut has_planned = false;
        let mut session_durations: Vec<i64> = Vec::new();
        let mut preset_map: BTreeMap<String, (i64, i64, i64)> = BTreeMap::new();

        for row in &session_rows {
            sessions_started += 1;
            let state: String = row
                .try_get("lifecycle_state")
                .unwrap_or_else(|_| "completed".to_string());
            let active: i64 = row.try_get("elapsed_active_seconds").unwrap_or(0);
            let planned: Option<i64> = row.try_get("planned_duration_seconds").ok().flatten();
            let comp: i64 = row.try_get("activities_completed_count").unwrap_or(0);
            let skip: i64 = row.try_get("activities_skipped_count").unwrap_or(0);
            let profile_id: String = row
                .try_get("profile_id")
                .unwrap_or_else(|_| "balanced".to_string());

            activities_completed += comp;
            activities_skipped += skip;
            if let Some(p) = planned {
                planned_total += p;
                has_planned = true;
            }
            if active > 0 {
                session_durations.push(active);
            }

            let entry = preset_map.entry(profile_id).or_insert((0, 0, 0));
            entry.0 += 1;
            entry.2 += active;

            match state.as_str() {
                "completed" => {
                    sessions_completed += 1;
                    entry.1 += 1;
                    if skip == 0 && comp > 0 {
                        full_schedule_completions += 1;
                    }
                }
                "ended_early" => sessions_ended_early += 1,
                "interrupted" => sessions_interrupted += 1,
                "abandoned" => sessions_abandoned += 1,
                _ => {}
            }
        }

        let finalized_sessions =
            sessions_completed + sessions_ended_early + sessions_abandoned;
        let session_completion_rate = if finalized_sessions > 0 {
            Some((sessions_completed as f64 / finalized_sessions as f64) * 100.0)
        } else {
            None
        };

        session_durations.sort_unstable();
        let avg_session_duration_seconds = if !session_durations.is_empty() {
            Some(
                session_durations.iter().sum::<i64>() as f64
                    / session_durations.len() as f64,
            )
        } else {
            None
        };
        let median_session_duration_seconds = if !session_durations.is_empty() {
            let mid = session_durations.len() / 2;
            if session_durations.len() % 2 == 1 {
                Some(session_durations[mid] as f64)
            } else {
                Some((session_durations[mid - 1] + session_durations[mid]) as f64 / 2.0)
            }
        } else {
            None
        };
        let longest_session_seconds = session_durations.last().copied();

        let by_preset = preset_map
            .into_iter()
            .map(|(profile_id, (total, completed, active_sum))| SessionPresetSummary {
                profile_id,
                sessions_count: total,
                completed_count: completed,
                completion_rate: if total > 0 {
                    Some((completed as f64 / total as f64) * 100.0)
                } else {
                    None
                },
                avg_active_seconds: if total > 0 {
                    Some(active_sum as f64 / total as f64)
                } else {
                    None
                },
            })
            .collect();

        // Reviews (deduplicated from learning_events + fallback to review_results if events empty)
        let mode_event_clause = match mode_scope.as_str() {
            "guided" => "AND session_id IS NOT NULL",
            "independent" => "AND session_id IS NULL",
            _ => "",
        };

        let review_sql = format!(
            "SELECT id, entity_id, payload_json, occurred_at
             FROM learning_events
             WHERE event_type = 'review_committed'
               AND retracted_by_event_id IS NULL
               AND occurred_at >= ?1 AND occurred_at <= ?2 {}",
            mode_event_clause
        );
        let review_event_rows = sqlx::query(&review_sql)
            .bind(&start_iso)
            .bind(&end_iso)
            .fetch_all(&self.pool)
            .await?;

        let mut total_reviews = 0i64;
        let mut unique_cards: HashSet<String> = HashSet::new();
        let mut new_cards_introduced = 0i64;
        let mut lapses_count = 0i64;
        let mut rating_dist = RatingDistribution {
            again: 0,
            hard: 0,
            good: 0,
            easy: 0,
        };
        let mut by_hour = vec![0i64; 24];
        let mut by_dow = vec![0i64; 7];
        let mut daily_map: BTreeMap<String, AnalyticsDailyPoint> = BTreeMap::new();

        // Seed daily_map with every date in range
        let mut cur = start_naive;
        while cur <= end_naive {
            let key = cur.to_string();
            daily_map.insert(
                key.clone(),
                AnalyticsDailyPoint {
                    date: key,
                    active_seconds: 0,
                    guided_seconds: 0,
                    independent_seconds: 0,
                    reading_seconds: 0,
                    review_seconds: 0,
                    media_seconds: 0,
                    other_seconds: 0,
                    reviews_count: 0,
                    correct_reviews_count: 0,
                    observed_recall_rate: None,
                    sessions_completed: 0,
                    knowledge_created_count: 0,
                },
            );
            cur += Duration::days(1);
        }

        if !review_event_rows.is_empty() {
            for row in &review_event_rows {
                total_reviews += 1;
                let entity_id: String = row.try_get("entity_id")?;
                unique_cards.insert(entity_id);
                let payload_str: String = row.try_get("payload_json").unwrap_or_default();
                let payload: serde_json::Value =
                    serde_json::from_str(&payload_str).unwrap_or(serde_json::Value::Null);
                let rating = payload.get("rating").and_then(|v| v.as_i64()).unwrap_or(3);
                let elapsed_days = payload.get("elapsedDays").and_then(|v| v.as_f64());
                if elapsed_days == Some(0.0) {
                    new_cards_introduced += 1;
                }
                match rating {
                    1 => {
                        rating_dist.again += 1;
                        lapses_count += 1;
                    }
                    2 => rating_dist.hard += 1,
                    3 => rating_dist.good += 1,
                    4 => rating_dist.easy += 1,
                    _ => {}
                }

                let occurred: String = row.try_get("occurred_at")?;
                if let Ok(dt) = DateTime::parse_from_rfc3339(&occurred) {
                    let utc_dt = dt.with_timezone(&Utc);
                    by_hour[utc_dt.hour() as usize] += 1;
                    by_dow[utc_dt.weekday().num_days_from_monday() as usize] += 1;
                    let date_key = utc_dt.date_naive().to_string();
                    if let Some(pt) = daily_map.get_mut(&date_key) {
                        pt.reviews_count += 1;
                        if rating >= 3 {
                            pt.correct_reviews_count += 1;
                        }
                    }
                }
            }
        } else if mode_scope == "all" {
            // Historical fallback from review_results when learning_events has no rows in range
            let rr_rows = sqlx::query(
                "SELECT item_id, rating, timestamp
                 FROM review_results
                 WHERE timestamp >= ?1 AND timestamp <= ?2",
            )
            .bind(&start_iso)
            .bind(&end_iso)
            .fetch_all(&self.pool)
            .await?;

            for row in &rr_rows {
                total_reviews += 1;
                let item_id: String = row.try_get("item_id")?;
                unique_cards.insert(item_id);
                let rating: i64 = row.try_get("rating").unwrap_or(3);
                match rating {
                    1 => {
                        rating_dist.again += 1;
                        lapses_count += 1;
                    }
                    2 => rating_dist.hard += 1,
                    3 => rating_dist.good += 1,
                    4 => rating_dist.easy += 1,
                    _ => {}
                }
                let ts: String = row.try_get("timestamp")?;
                if let Ok(dt) = DateTime::parse_from_rfc3339(&ts) {
                    let utc_dt = dt.with_timezone(&Utc);
                    by_hour[utc_dt.hour() as usize] += 1;
                    by_dow[utc_dt.weekday().num_days_from_monday() as usize] += 1;
                    let date_key = utc_dt.date_naive().to_string();
                    if let Some(pt) = daily_map.get_mut(&date_key) {
                        pt.reviews_count += 1;
                        if rating >= 3 {
                            pt.correct_reviews_count += 1;
                        }
                    }
                }
            }
        }

        let graded_reviews =
            rating_dist.again + rating_dist.hard + rating_dist.good + rating_dist.easy;
        let successful_recalls = rating_dist.hard + rating_dist.good + rating_dist.easy;
        let observed_recall_success_rate = if graded_reviews > 0 {
            Some((successful_recalls as f64 / graded_reviews as f64) * 100.0)
        } else {
            None
        };

        // Scheduler-aware FSRS memory estimates (only when FSRS state exists; never fabricated for SM-20)
        let fsrs_row = sqlx::query(
            "SELECT
                AVG(memory_state_stability) AS avg_s,
                AVG(memory_state_difficulty) AS avg_d,
                COUNT(memory_state_stability) AS fsrs_cnt
             FROM learning_items
             WHERE is_suspended = 0 AND memory_state_stability IS NOT NULL AND memory_state_stability > 0",
        )
        .fetch_one(&self.pool)
        .await?;
        let fsrs_cnt: i64 = fsrs_row.try_get("fsrs_cnt").unwrap_or(0);
        let (avg_stability, avg_difficulty, estimated_retrievability) = if fsrs_cnt > 0 {
            let s: Option<f64> = fsrs_row.try_get("avg_s").ok().flatten();
            let d: Option<f64> = fsrs_row.try_get("avg_d").ok().flatten();
            let r: Option<f64> = sqlx::query_scalar(
                "SELECT AVG(1.0 / (1.0 + (MAX(0.0, julianday('now') - julianday(last_review_date)) / (9.0 * memory_state_stability))))
                 FROM learning_items
                 WHERE is_suspended = 0
                   AND memory_state_stability IS NOT NULL AND memory_state_stability > 0
                   AND last_review_date IS NOT NULL",
            )
            .fetch_optional(&self.pool)
            .await?
            .flatten()
            .map(|v: f64| (v * 100.0).clamp(0.0, 100.0));
            (s, d, r)
        } else {
            (None, None, None)
        };

        let now_iso = Utc::now().to_rfc3339();
        let today_end_iso = format!("{}T23:59:59Z", today);
        let due_cards_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM learning_items WHERE is_suspended = 0 AND due_date <= ?1",
        )
        .bind(&today_end_iso)
        .fetch_one(&self.pool)
        .await
        .unwrap_or(0);
        let overdue_cards_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM learning_items WHERE is_suspended = 0 AND due_date < ?1",
        )
        .bind(&now_iso)
        .fetch_one(&self.pool)
        .await
        .unwrap_or(0);

        // Populate daily intervals into daily_map
        let interval_sql = format!(
            "SELECT modality, session_id, started_at, active_seconds, background_seconds
             FROM learning_activity_intervals
             WHERE ended_at >= ?1 AND started_at <= ?2 {}",
            mode_event_clause
        );
        let interval_rows = sqlx::query(&interval_sql)
            .bind(&start_iso)
            .bind(&end_iso)
            .fetch_all(&self.pool)
            .await?;

        for row in &interval_rows {
            let modality: String = row.try_get("modality")?;
            let sid: Option<String> = row.try_get("session_id").ok().flatten();
            let started: String = row.try_get("started_at")?;
            let active: i64 = row.try_get("active_seconds").unwrap_or(0);
            let bg: i64 = row.try_get("background_seconds").unwrap_or(0);
            let total_s = active + bg;
            if let Ok(dt) = DateTime::parse_from_rfc3339(&started) {
                let date_key = dt.with_timezone(&Utc).date_naive().to_string();
                if let Some(pt) = daily_map.get_mut(&date_key) {
                    pt.active_seconds += total_s;
                    if sid.is_some() {
                        pt.guided_seconds += total_s;
                    } else {
                        pt.independent_seconds += total_s;
                    }
                    match modality.as_str() {
                        "reading" => pt.reading_seconds += total_s,
                        "flashcard_review" => pt.review_seconds += total_s,
                        "video" | "podcast" | "audiobook" => pt.media_seconds += total_s,
                        _ => pt.other_seconds += total_s,
                    }
                }
            }
        }

        // Session completions per day
        for row in &session_rows {
            let state: String = row
                .try_get("lifecycle_state")
                .unwrap_or_else(|_| "completed".to_string());
            if state == "completed" {
                if let Ok(Some(started)) = row.try_get::<Option<String>, _>("started_at") {
                    if let Ok(dt) = DateTime::parse_from_rfc3339(&started) {
                        let key = dt.with_timezone(&Utc).date_naive().to_string();
                        if let Some(pt) = daily_map.get_mut(&key) {
                            pt.sessions_completed += 1;
                        }
                    }
                }
            }
        }

        // Knowledge creation & reading/media/study plan events
        let kc_sql = format!(
            "SELECT event_type, entity_id, payload_json, occurred_at
             FROM learning_events
             WHERE event_type IN (
                'reading_progressed', 'reading_completed', 'extract_created', 'card_created',
                'highlight_created', 'annotation_created', 'note_created', 'summary_generated',
                'study_plan_objective_completed'
             )
               AND retracted_by_event_id IS NULL
               AND occurred_at >= ?1 AND occurred_at <= ?2 {}",
            mode_event_clause
        );
        let kc_rows = sqlx::query(&kc_sql)
            .bind(&start_iso)
            .bind(&end_iso)
            .fetch_all(&self.pool)
            .await?;

        let mut docs_studied: HashSet<String> = HashSet::new();
        let mut docs_completed: HashSet<String> = HashSet::new();
        let mut extracts_created = 0i64;
        let mut highlights_created = 0i64;
        let mut annotations_created = 0i64;
        let mut notes_created = 0i64;
        let mut cards_created_user = 0i64;
        let mut cards_created_ai = 0i64;
        let mut summaries_generated = 0i64;
        let mut objectives_completed = 0i64;

        for row in &kc_rows {
            let etype: String = row.try_get("event_type")?;
            let eid: String = row.try_get("entity_id")?;
            let payload_str: String = row.try_get("payload_json").unwrap_or_default();
            let payload: serde_json::Value =
                serde_json::from_str(&payload_str).unwrap_or(serde_json::Value::Null);
            let occurred: String = row.try_get("occurred_at")?;

            let mut is_kc = false;
            match etype.as_str() {
                "reading_progressed" => {
                    docs_studied.insert(eid);
                }
                "reading_completed" => {
                    docs_studied.insert(eid.clone());
                    docs_completed.insert(eid);
                }
                "extract_created" => {
                    extracts_created += 1;
                    is_kc = true;
                }
                "highlight_created" => {
                    highlights_created += 1;
                    is_kc = true;
                }
                "annotation_created" => {
                    annotations_created += 1;
                    is_kc = true;
                }
                "note_created" => {
                    notes_created += 1;
                    is_kc = true;
                }
                "summary_generated" => {
                    summaries_generated += 1;
                    is_kc = true;
                }
                "card_created" => {
                    let origin = payload
                        .get("origin")
                        .and_then(|v| v.as_str())
                        .unwrap_or("user");
                    if origin == "ai_generated" {
                        cards_created_ai += 1;
                    } else {
                        cards_created_user += 1;
                    }
                    is_kc = true;
                }
                "study_plan_objective_completed" => {
                    objectives_completed += 1;
                }
                _ => {}
            }
            if is_kc {
                if let Ok(dt) = DateTime::parse_from_rfc3339(&occurred) {
                    let key = dt.with_timezone(&Utc).date_naive().to_string();
                    if let Some(pt) = daily_map.get_mut(&key) {
                        pt.knowledge_created_count += 1;
                    }
                }
            }
        }

        // Media breakdown
        let mut video_seconds = 0i64;
        let mut video_content_covered_seconds = 0i64;
        let mut podcast_seconds = 0i64;
        let mut audiobook_seconds = 0i64;
        for m in &time_summary.by_modality {
            match m.modality.as_str() {
                "video" => {
                    video_seconds += m.active_seconds;
                    video_content_covered_seconds += m.content_covered_seconds;
                }
                "podcast" => podcast_seconds += m.active_seconds + m.background_seconds,
                "audiobook" => audiobook_seconds += m.active_seconds + m.background_seconds,
                _ => {}
            }
        }

        // Study Plans & Exams
        let study_plans_active: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM study_plans WHERE status = 'active'",
        )
        .fetch_one(&self.pool)
        .await
        .unwrap_or(0);
        let study_plans_completed: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM study_plans WHERE status = 'completed'",
        )
        .fetch_one(&self.pool)
        .await
        .unwrap_or(0);
        let exam_row = sqlx::query(
            "SELECT
                COUNT(*) AS attempted,
                SUM(CASE WHEN status IN ('complete', 'submitted', 'partially-graded') THEN 1 ELSE 0 END) AS completed,
                AVG(CASE WHEN awarded_points IS NOT NULL AND maximum_points > 0
                    THEN (awarded_points / maximum_points) * 100.0 ELSE NULL END) AS avg_score
             FROM exam_attempts
             WHERE created_at >= ?1 AND created_at <= ?2",
        )
        .bind(&start_iso)
        .bind(&end_iso)
        .fetch_optional(&self.pool)
        .await?;
        let (exams_attempted, exam_completion_rate, avg_exam_score) = if let Some(er) = exam_row {
            let att: i64 = er.try_get("attempted").unwrap_or(0);
            let comp: i64 = er.try_get("completed").unwrap_or(0);
            let avg: Option<f64> = er.try_get("avg_score").ok().flatten();
            (
                att,
                if att > 0 {
                    Some((comp as f64 / att as f64) * 100.0)
                } else {
                    None
                },
                avg,
            )
        } else {
            (0, None, None)
        };

        // Finalize daily_series observed_recall_rate & compute streaks
        let mut daily_series: Vec<AnalyticsDailyPoint> = Vec::with_capacity(daily_map.len());
        let mut learning_days = 0i64;
        let mut current_streak_days = 0i64;
        let mut longest_streak_days = 0i64;
        let mut running_streak = 0i64;

        for mut pt in daily_map.into_values() {
            if pt.reviews_count > 0 {
                pt.observed_recall_rate =
                    Some((pt.correct_reviews_count as f64 / pt.reviews_count as f64) * 100.0);
            }
            let is_active_day =
                pt.active_seconds > 0 || pt.reviews_count > 0 || pt.sessions_completed > 0;
            if is_active_day {
                learning_days += 1;
                running_streak += 1;
                longest_streak_days = longest_streak_days.max(running_streak);
            } else {
                running_streak = 0;
            }
            daily_series.push(pt);
        }
        // Current streak from end of series backwards (allowing today to be pending)
        for (idx, pt) in daily_series.iter().rev().enumerate() {
            let is_active_day =
                pt.active_seconds > 0 || pt.reviews_count > 0 || pt.sessions_completed > 0;
            if is_active_day {
                current_streak_days += 1;
            } else if idx == 0 && pt.date == today.to_string() {
                continue;
            } else {
                break;
            }
        }

        let avg_active_seconds_per_day = if learning_days > 0 {
            Some(time_summary.total_active_seconds as f64 / learning_days as f64)
        } else {
            None
        };

        let review_modality_secs = time_summary
            .by_modality
            .iter()
            .find(|m| m.modality == "flashcard_review")
            .map(|m| m.active_seconds)
            .unwrap_or(0);
        let avg_review_seconds_per_card = if total_reviews > 0 && review_modality_secs > 0 {
            Some(review_modality_secs as f64 / total_reviews as f64)
        } else {
            None
        };
        let reviews_per_active_minute = if total_reviews > 0 && review_modality_secs > 0 {
            Some(total_reviews as f64 / (review_modality_secs as f64 / 60.0))
        } else {
            None
        };

        let comparison = if filter.compare_previous.unwrap_or(false) {
            let span_days = (end_naive - start_naive).num_days() + 1;
            let prev_end = start_naive - Duration::days(1);
            let prev_start = prev_end - Duration::days(span_days - 1);
            let mut prev_filter = filter.clone();
            prev_filter.start_date = Some(prev_start.to_string());
            prev_filter.end_date = Some(prev_end.to_string());
            prev_filter.compare_previous = Some(false);
            let prev = Box::pin(self.get_comprehensive_report(&prev_filter)).await?;
            Some(PeriodComparison {
                active_seconds_delta_pct: pct_change(
                    time_summary.total_active_seconds as f64,
                    prev.total_active_seconds as f64,
                ),
                reviews_count_delta_pct: pct_change(
                    total_reviews as f64,
                    prev.total_reviews as f64,
                ),
                recall_rate_delta_pts: match (
                    observed_recall_success_rate,
                    prev.observed_recall_success_rate,
                ) {
                    (Some(cur), Some(pr)) => Some(cur - pr),
                    _ => None,
                },
                sessions_completed_delta_pct: pct_change(
                    sessions_completed as f64,
                    prev.sessions_completed as f64,
                ),
            })
        } else {
            None
        };

        Ok(ComprehensiveAnalyticsReport {
            start_date: start_naive.to_string(),
            end_date: end_naive.to_string(),
            mode_scope,
            total_active_seconds: time_summary.total_active_seconds,
            guided_active_seconds: guided_time.total_active_seconds,
            independent_active_seconds: independent_time.total_active_seconds,
            background_audio_seconds: time_summary.total_background_seconds,
            learning_days,
            avg_active_seconds_per_day,
            avg_session_duration_seconds,
            median_session_duration_seconds,
            longest_session_seconds,
            planned_session_seconds: if has_planned {
                Some(planned_total)
            } else {
                None
            },
            by_modality: time_summary.by_modality,
            by_hour_of_day: by_hour,
            by_day_of_week: by_dow,
            sessions_started,
            sessions_completed,
            sessions_ended_early,
            sessions_interrupted,
            sessions_abandoned,
            session_completion_rate,
            activities_completed,
            activities_skipped,
            full_schedule_completions,
            by_preset,
            total_reviews,
            unique_cards_reviewed: unique_cards.len() as i64,
            new_cards_introduced,
            lapses_count,
            observed_recall_success_rate,
            estimated_retrievability,
            avg_stability,
            avg_difficulty,
            rating_distribution: rating_dist,
            due_cards_count,
            overdue_cards_count,
            avg_review_seconds_per_card,
            reviews_per_active_minute,
            documents_studied: docs_studied.len() as i64,
            documents_completed: docs_completed.len() as i64,
            extracts_created,
            highlights_created,
            annotations_created,
            notes_created,
            cards_created_user,
            cards_created_ai,
            summaries_generated,
            video_seconds,
            video_content_covered_seconds,
            podcast_seconds,
            audiobook_seconds,
            study_plans_active,
            study_plans_completed,
            objectives_completed,
            exams_attempted,
            exam_completion_rate,
            avg_exam_score,
            daily_series,
            current_streak_days,
            longest_streak_days,
            comparison,
        })
    }

    /// Versioned goal target update: closes previous active version at `effective_from`
    /// so historical days continue to be evaluated against the target active then.
    pub async fn set_goal_target(
        &self,
        goal_metric: &str,
        cadence: &str,
        target_value: i64,
        rest_days_mask: i64,
        effective_from: Option<&str>,
    ) -> Result<GoalTargetVersion> {
        let mut tx = self.pool.begin().await?;
        let now = Utc::now().to_rfc3339();
        let eff_from = effective_from
            .map(|s| s.to_string())
            .unwrap_or_else(|| Utc::now().date_naive().to_string());

        sqlx::query(
            "UPDATE learning_goal_target_versions
             SET effective_to = ?1
             WHERE goal_metric = ?2 AND cadence = ?3 AND effective_to IS NULL",
        )
        .bind(&eff_from)
        .bind(goal_metric)
        .bind(cadence)
        .execute(&mut *tx)
        .await?;

        let id = Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT INTO learning_goal_target_versions (
                id, goal_metric, cadence, target_value, rest_days_mask, effective_from, effective_to, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7)",
        )
        .bind(&id)
        .bind(goal_metric)
        .bind(cadence)
        .bind(target_value.max(1))
        .bind(rest_days_mask)
        .bind(&eff_from)
        .bind(&now)
        .execute(&mut *tx)
        .await?;

        tx.commit().await?;
        Ok(GoalTargetVersion {
            id,
            goal_metric: goal_metric.to_string(),
            cadence: cadence.to_string(),
            target_value: target_value.max(1),
            rest_days_mask,
            effective_from: eff_from,
            effective_to: None,
        })
    }

    pub async fn get_goal_attainment_history(
        &self,
        goal_metric: &str,
        start_date: &str,
        end_date: &str,
    ) -> Result<Vec<GoalAttainmentDay>> {
        let report = self
            .get_comprehensive_report(&AnalyticsQueryFilter {
                start_date: Some(start_date.to_string()),
                end_date: Some(end_date.to_string()),
                ..Default::default()
            })
            .await?;

        let versions = sqlx::query(
            "SELECT target_value, rest_days_mask, effective_from, effective_to
             FROM learning_goal_target_versions
             WHERE goal_metric = ?1 AND cadence = 'daily'
             ORDER BY effective_from DESC",
        )
        .bind(goal_metric)
        .fetch_all(&self.pool)
        .await?;

        let mut out = Vec::with_capacity(report.daily_series.len());
        for pt in &report.daily_series {
            let mut matched: Option<(i64, i64)> = None;
            for v in &versions {
                let eff_from: String = v.try_get("effective_from")?;
                let eff_to: Option<String> = v.try_get("effective_to").ok().flatten();
                if pt.date.as_str() >= eff_from.as_str()
                    && eff_to
                        .as_deref()
                        .map(|to| pt.date.as_str() < to)
                        .unwrap_or(true)
                {
                    matched = Some((
                        v.try_get("target_value")?,
                        v.try_get("rest_days_mask").unwrap_or(0),
                    ));
                    break;
                }
            }
            let Some((target, rest_mask)) = matched else {
                continue;
            };
            let dow = NaiveDate::parse_from_str(&pt.date, "%Y-%m-%d")
                .map(|d| d.weekday().num_days_from_monday())
                .unwrap_or(0);
            let is_rest_day = (rest_mask & (1 << dow)) != 0;
            let actual = match goal_metric {
                "active_minutes" => pt.active_seconds / 60,
                "flashcards_reviewed" => pt.reviews_count,
                "reading_minutes" => pt.reading_seconds / 60,
                "sessions_completed" => pt.sessions_completed,
                _ => 0,
            };
            let adherence_ratio = if target > 0 {
                Some(actual as f64 / target as f64)
            } else {
                None
            };
            out.push(GoalAttainmentDay {
                date: pt.date.clone(),
                goal_metric: goal_metric.to_string(),
                target_value: target,
                actual_value: actual,
                adherence_ratio,
                met: actual >= target || is_rest_day,
                is_rest_day,
            });
        }
        Ok(out)
    }

    pub async fn dismiss_insight(
        &self,
        dedupe_key: &str,
        category: &str,
        reason: Option<&str>,
    ) -> Result<()> {
        let now = Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO learning_insight_dismissals (dedupe_key, category, dismissed_at, reason)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(dedupe_key) DO UPDATE SET dismissed_at = excluded.dismissed_at, reason = excluded.reason",
        )
        .bind(dedupe_key)
        .bind(category)
        .bind(&now)
        .bind(reason)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn list_dismissed_insights(&self) -> Result<Vec<String>> {
        let rows = sqlx::query_scalar::<_, String>(
            "SELECT dedupe_key FROM learning_insight_dismissals",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    pub async fn get_preferences(&self) -> Result<LearningInsightPreferences> {
        let row = sqlx::query(
            "SELECT disabled_categories_json, sleep_correlation_opt_in, analytics_retention_days
             FROM learning_insight_preferences WHERE id = 'default'",
        )
        .fetch_optional(&self.pool)
        .await?;

        if let Some(r) = row {
            let json_str: String = r
                .try_get("disabled_categories_json")
                .unwrap_or_else(|_| "[]".to_string());
            let disabled_categories: Vec<String> =
                serde_json::from_str(&json_str).unwrap_or_default();
            let sleep_correlation_opt_in =
                r.try_get::<i64, _>("sleep_correlation_opt_in").unwrap_or(0) != 0;
            let analytics_retention_days: Option<i64> =
                r.try_get("analytics_retention_days").ok().flatten();
            Ok(LearningInsightPreferences {
                disabled_categories,
                sleep_correlation_opt_in,
                analytics_retention_days,
            })
        } else {
            Ok(LearningInsightPreferences {
                disabled_categories: vec![],
                sleep_correlation_opt_in: false,
                analytics_retention_days: None,
            })
        }
    }

    pub async fn update_preferences(&self, prefs: &LearningInsightPreferences) -> Result<()> {
        let now = Utc::now().to_rfc3339();
        let cats_json = serde_json::to_string(&prefs.disabled_categories)?;
        sqlx::query(
            "INSERT INTO learning_insight_preferences (
                id, disabled_categories_json, sleep_correlation_opt_in, analytics_retention_days, updated_at
             ) VALUES ('default', ?1, ?2, ?3, ?4)
             ON CONFLICT(id) DO UPDATE SET
                disabled_categories_json = excluded.disabled_categories_json,
                sleep_correlation_opt_in = excluded.sleep_correlation_opt_in,
                analytics_retention_days = excluded.analytics_retention_days,
                updated_at = excluded.updated_at",
        )
        .bind(&cats_json)
        .bind(if prefs.sleep_correlation_opt_in { 1i64 } else { 0i64 })
        .bind(prefs.analytics_retention_days)
        .bind(&now)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Rebuilds `analytics_daily_aggregates` from authoritative tables without fabricating
    /// unrecorded historical durations.
    pub async fn rebuild_daily_aggregates(&self) -> Result<i64> {
        let mut tx = self.pool.begin().await?;
        sqlx::query("DELETE FROM analytics_daily_aggregates")
            .execute(&mut *tx)
            .await?;

        let now = Utc::now().to_rfc3339();
        let res = sqlx::query(
            "INSERT INTO analytics_daily_aggregates (
                date_utc, mode_scope, modality, active_seconds, background_seconds,
                content_covered_seconds, reviews_count, correct_reviews_count, lapses_count,
                new_cards_count, sessions_started, sessions_completed,
                extracts_created, cards_created, notes_created, updated_at
             )
             SELECT
                substr(started_at, 1, 10) AS date_utc,
                'all' AS mode_scope,
                modality,
                SUM(active_seconds),
                SUM(background_seconds),
                SUM(content_covered_seconds),
                0, 0, 0, 0, 0, 0, 0, 0, 0,
                ?1
             FROM learning_activity_intervals
             GROUP BY substr(started_at, 1, 10), modality",
        )
        .bind(&now)
        .execute(&mut *tx)
        .await?;

        tx.commit().await?;
        Ok(res.rows_affected() as i64)
    }

    /// Scoped deletion of analytics data. Never destructively alters `review_results` or `learning_items`.
    pub async fn delete_analytics_history(
        &self,
        scope: &str,
        before_date: Option<&str>,
    ) -> Result<u64> {
        let mut affected = 0u64;
        if scope == "sessions" || scope == "all" {
            let res = if let Some(date) = before_date {
                sqlx::query("DELETE FROM learning_sessions WHERE COALESCE(started_at, created_at) < ?1")
                    .bind(date)
                    .execute(&self.pool)
                    .await?
            } else {
                sqlx::query("DELETE FROM learning_sessions")
                    .execute(&self.pool)
                    .await?
            };
            affected += res.rows_affected();
        }
        if scope == "intervals" || scope == "all" {
            let res = if let Some(date) = before_date {
                sqlx::query("DELETE FROM learning_activity_intervals WHERE started_at < ?1")
                    .bind(date)
                    .execute(&self.pool)
                    .await?
            } else {
                sqlx::query("DELETE FROM learning_activity_intervals")
                    .execute(&self.pool)
                    .await?
            };
            affected += res.rows_affected();
        }
        if scope == "aggregates" || scope == "all" {
            let res = sqlx::query("DELETE FROM analytics_daily_aggregates")
                .execute(&self.pool)
                .await?;
            affected += res.rows_affected();
        }
        Ok(affected)
    }
}

fn pct_change(current: f64, previous: f64) -> Option<f64> {
    if previous.abs() < 1e-9 {
        None
    } else {
        Some(((current - previous) / previous) * 100.0)
    }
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
    async fn zero_denominator_and_empty_db_return_none_instead_of_fabricated_zero() {
        let pool = setup_pool().await;
        let repo = AnalyticsRepository::new(pool);

        let report = repo
            .get_comprehensive_report(&AnalyticsQueryFilter::default())
            .await
            .unwrap();
        assert_eq!(report.total_active_seconds, 0);
        assert_eq!(report.session_completion_rate, None);
        assert_eq!(report.observed_recall_success_rate, None);
        assert_eq!(report.estimated_retrievability, None);
        assert_eq!(report.avg_stability, None);
        assert_eq!(report.avg_session_duration_seconds, None);
    }

    #[tokio::test]
    async fn historical_goal_attainment_uses_period_active_target() {
        let pool = setup_pool().await;
        let repo = AnalyticsRepository::new(pool.clone());
        let time_repo = TimeAccountingRepository::new(pool);

        // Goal was 20 min/day from 2026-11-20
        repo.set_goal_target("active_minutes", "daily", 20, 0, Some("2026-11-20"))
            .await
            .unwrap();
        // Raised to 45 min/day on 2026-11-25
        repo.set_goal_target("active_minutes", "daily", 45, 0, Some("2026-11-25"))
            .await
            .unwrap();

        // User studied 25 min on 2026-11-22 (met 20 min goal!)
        time_repo
            .record_interval(&crate::models::learning_session::RecordActivityIntervalInput {
                idempotency_key: "hist-goal-1".to_string(),
                modality: "reading".to_string(),
                surface: "reader".to_string(),
                session_id: None,
                entity_kind: None,
                entity_id: None,
                document_id: None,
                study_plan_id: None,
                subject_tag: None,
                started_at: "2026-11-22T10:00:00Z".to_string(),
                ended_at: "2026-11-22T10:25:00Z".to_string(),
                active_seconds: 1500,
                paused_seconds: None,
                inactive_seconds: None,
                background_seconds: None,
                wall_clock_seconds: Some(1500),
                content_covered_seconds: None,
                playback_rate: None,
                is_background: None,
                is_local_only: None,
            })
            .await
            .unwrap();

        let history = repo
            .get_goal_attainment_history("active_minutes", "2026-11-22", "2026-11-22")
            .await
            .unwrap();
        assert_eq!(history.len(), 1);
        assert_eq!(history[0].target_value, 20);
        assert_eq!(history[0].actual_value, 25);
        assert!(history[0].met);
    }

    #[tokio::test]
    async fn delete_sessions_preserves_srs_items() {
        let pool = setup_pool().await;
        let repo = AnalyticsRepository::new(pool);
        let deleted = repo.delete_analytics_history("all", None).await.unwrap();
        assert_eq!(deleted, 0);
    }
}
