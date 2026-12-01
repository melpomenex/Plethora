//! Data models for durable guided learning sessions, session items, and time intervals.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningSessionItemInput {
    pub id: String,
    pub position: i32,
    pub activity_id: String,
    pub dedupe_key: String,
    pub kind: String,
    pub title: String,
    pub target_entity_type: String,
    pub target_entity_id: String,
    pub activity_json: String,
    pub state: String,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
    pub ended_at: Option<String>,
    pub active_seconds: i64,
    pub planned_seconds: Option<i64>,
    pub paused_seconds: i64,
    pub idle_seconds: i64,
    pub completion_reason: Option<String>,
    pub completion_event_id: Option<String>,
    pub outcomes_json: Option<String>,
    pub progress_before_json: Option<String>,
    pub progress_after_json: Option<String>,
    pub resume_checkpoint_json: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertLearningSessionInput {
    pub id: String,
    pub title: String,
    pub mode: String,
    pub profile_id: String,
    pub timing_policy: String,
    pub goal_id: Option<String>,
    pub study_plan_id: Option<String>,
    pub time_budget_minutes: Option<i64>,
    pub planned_duration_seconds: Option<i64>,
    pub elapsed_active_seconds: i64,
    pub elapsed_wall_clock_seconds: i64,
    pub paused_seconds: i64,
    pub idle_seconds: i64,
    pub break_seconds: i64,
    pub status: String,
    pub lifecycle_state: String,
    pub completion_reason: Option<String>,
    pub current_item_index: i32,
    pub activities_completed_count: i32,
    pub activities_skipped_count: i32,
    pub is_local_only: bool,
    pub config_snapshot_json: String,
    pub user_feedback: Option<String>,
    pub started_at: Option<String>,
    pub paused_at: Option<String>,
    pub completed_at: Option<String>,
    pub ended_at: Option<String>,
    pub items: Vec<LearningSessionItemInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistedLearningSessionItem {
    pub id: String,
    pub session_id: String,
    pub position: i32,
    pub activity_id: String,
    pub dedupe_key: String,
    pub kind: String,
    pub title: String,
    pub target_entity_type: String,
    pub target_entity_id: String,
    pub activity_json: String,
    pub state: String,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
    pub ended_at: Option<String>,
    pub active_seconds: i64,
    pub planned_seconds: Option<i64>,
    pub paused_seconds: i64,
    pub idle_seconds: i64,
    pub completion_reason: Option<String>,
    pub completion_event_id: Option<String>,
    pub outcomes_json: String,
    pub progress_before_json: Option<String>,
    pub progress_after_json: Option<String>,
    pub resume_checkpoint_json: Option<String>,
    pub source_exists: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistedLearningSession {
    pub id: String,
    pub title: String,
    pub mode: String,
    pub profile_id: String,
    pub timing_policy: String,
    pub goal_id: Option<String>,
    pub study_plan_id: Option<String>,
    pub time_budget_minutes: Option<i64>,
    pub planned_duration_seconds: Option<i64>,
    pub elapsed_active_seconds: i64,
    pub elapsed_wall_clock_seconds: i64,
    pub paused_seconds: i64,
    pub idle_seconds: i64,
    pub break_seconds: i64,
    pub status: String,
    pub lifecycle_state: String,
    pub completion_reason: Option<String>,
    pub current_item_index: i32,
    pub activities_completed_count: i32,
    pub activities_skipped_count: i32,
    pub is_local_only: bool,
    pub config_snapshot_json: String,
    pub user_feedback: Option<String>,
    pub started_at: Option<String>,
    pub paused_at: Option<String>,
    pub completed_at: Option<String>,
    pub ended_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub reviews_count: i64,
    pub successful_recalls_count: i64,
    pub total_activities_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionHistoricalComparison {
    pub comparable_sessions_count: i64,
    pub avg_active_seconds: Option<f64>,
    pub avg_completion_rate: Option<f64>,
    pub avg_reviews_count: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningSessionDetail {
    pub session: PersistedLearningSession,
    pub items: Vec<PersistedLearningSessionItem>,
    pub comparison: SessionHistoricalComparison,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningSessionListFilter {
    pub search: Option<String>,
    pub lifecycle_state: Option<String>,
    pub profile_id: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningSessionListPage {
    pub sessions: Vec<PersistedLearningSession>,
    pub total_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordActivityIntervalInput {
    pub idempotency_key: String,
    pub modality: String,
    pub surface: String,
    pub session_id: Option<String>,
    pub entity_kind: Option<String>,
    pub entity_id: Option<String>,
    pub document_id: Option<String>,
    pub study_plan_id: Option<String>,
    pub subject_tag: Option<String>,
    pub started_at: String,
    pub ended_at: String,
    pub active_seconds: i64,
    pub paused_seconds: Option<i64>,
    pub inactive_seconds: Option<i64>,
    pub background_seconds: Option<i64>,
    pub wall_clock_seconds: Option<i64>,
    pub content_covered_seconds: Option<i64>,
    pub playback_rate: Option<f64>,
    pub is_background: Option<bool>,
    pub is_local_only: Option<bool>,
}
