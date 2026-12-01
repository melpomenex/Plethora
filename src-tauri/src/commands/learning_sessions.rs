//! Tauri commands for durable guided learning sessions and active time intervals.

use crate::database::{
    LearningSessionRepository, Repository, TimeAccountingRepository, TimeAccountingSummary,
};
use crate::models::learning_session::{
    LearningSessionDetail, LearningSessionListFilter, LearningSessionListPage,
    RecordActivityIntervalInput, UpsertLearningSessionInput,
};
use tauri::State;

#[tauri::command]
pub async fn upsert_learning_session(
    input: UpsertLearningSessionInput,
    repo: State<'_, Repository>,
) -> Result<(), String> {
    let session_repo = LearningSessionRepository::new(repo.pool().clone());
    session_repo
        .upsert_session(&input)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn list_learning_sessions(
    filter: Option<LearningSessionListFilter>,
    repo: State<'_, Repository>,
) -> Result<LearningSessionListPage, String> {
    let session_repo = LearningSessionRepository::new(repo.pool().clone());
    session_repo
        .list_sessions(&filter.unwrap_or_default())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_learning_session_detail(
    session_id: String,
    repo: State<'_, Repository>,
) -> Result<Option<LearningSessionDetail>, String> {
    let session_repo = LearningSessionRepository::new(repo.pool().clone());
    session_repo
        .get_session_detail(&session_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_learning_session(
    session_id: String,
    repo: State<'_, Repository>,
) -> Result<bool, String> {
    let session_repo = LearningSessionRepository::new(repo.pool().clone());
    session_repo
        .delete_session(&session_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn recover_interrupted_learning_sessions(
    repo: State<'_, Repository>,
) -> Result<u64, String> {
    let session_repo = LearningSessionRepository::new(repo.pool().clone());
    session_repo
        .mark_interrupted_on_startup()
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn record_activity_interval(
    input: RecordActivityIntervalInput,
    repo: State<'_, Repository>,
) -> Result<bool, String> {
    let time_repo = TimeAccountingRepository::new(repo.pool().clone());
    time_repo
        .record_interval(&input)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_time_accounting_summary(
    start_date: String,
    end_date: String,
    mode_scope: Option<String>,
    repo: State<'_, Repository>,
) -> Result<TimeAccountingSummary, String> {
    let time_repo = TimeAccountingRepository::new(repo.pool().clone());
    time_repo
        .summarize_range(
            &start_date,
            &end_date,
            mode_scope.as_deref().unwrap_or("all"),
        )
        .await
        .map_err(|e| e.to_string())
}
