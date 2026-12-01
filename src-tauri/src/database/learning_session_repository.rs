//! Repository for durable guided learning sessions and session items.

use crate::error::Result;
use crate::models::learning_session::{
    LearningSessionDetail, LearningSessionListFilter, LearningSessionListPage,
    PersistedLearningSession, PersistedLearningSessionItem, SessionHistoricalComparison,
    UpsertLearningSessionInput,
};
use chrono::Utc;
use sqlx::{Pool, QueryBuilder, Row, Sqlite};

#[derive(Clone)]
pub struct LearningSessionRepository {
    pool: Pool<Sqlite>,
}

impl LearningSessionRepository {
    pub fn new(pool: Pool<Sqlite>) -> Self {
        Self { pool }
    }

    pub fn pool(&self) -> &Pool<Sqlite> {
        &self.pool
    }

    /// Transactional upsert of a guided learning session and all of its items.
    /// Preserves `created_at` and `config_snapshot_json` on existing sessions so
    /// historical configurations are never overwritten by later user preference edits.
    pub async fn upsert_session(&self, input: &UpsertLearningSessionInput) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        let now = Utc::now().to_rfc3339();
        let started_at = input
            .started_at
            .clone()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| now.clone());

        let existing: Option<(String, String)> = sqlx::query_as(
            "SELECT created_at, config_snapshot_json FROM learning_sessions WHERE id = ?1",
        )
        .bind(&input.id)
        .fetch_optional(&mut *tx)
        .await?;

        let (created_at, config_snapshot_json) = match existing {
            Some((c, snap)) => (
                c,
                if snap.trim().is_empty() || snap == "{}" {
                    input.config_snapshot_json.clone()
                } else {
                    snap
                },
            ),
            None => (now.clone(), input.config_snapshot_json.clone()),
        };

        sqlx::query(
            "INSERT INTO learning_sessions (
                id, profile_id, goal_id, time_budget_minutes, elapsed_active_seconds,
                status, current_item_index, is_local_only, created_at, updated_at,
                paused_at, completed_at, title, mode, timing_policy, lifecycle_state,
                planned_duration_seconds, elapsed_wall_clock_seconds, paused_seconds,
                idle_seconds, break_seconds, completion_reason,
                activities_completed_count, activities_skipped_count, study_plan_id,
                config_snapshot_json, user_feedback, started_at, ended_at
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5,
                ?6, ?7, ?8, ?9, ?10,
                ?11, ?12, ?13, ?14, ?15, ?16,
                ?17, ?18, ?19, ?20, ?21, ?22,
                ?23, ?24, ?25, ?26, ?27, ?28, ?29
            )
            ON CONFLICT(id) DO UPDATE SET
                profile_id = excluded.profile_id,
                goal_id = excluded.goal_id,
                time_budget_minutes = excluded.time_budget_minutes,
                elapsed_active_seconds = excluded.elapsed_active_seconds,
                status = excluded.status,
                current_item_index = excluded.current_item_index,
                is_local_only = excluded.is_local_only,
                updated_at = excluded.updated_at,
                paused_at = excluded.paused_at,
                completed_at = excluded.completed_at,
                title = excluded.title,
                mode = excluded.mode,
                timing_policy = excluded.timing_policy,
                lifecycle_state = excluded.lifecycle_state,
                planned_duration_seconds = excluded.planned_duration_seconds,
                elapsed_wall_clock_seconds = excluded.elapsed_wall_clock_seconds,
                paused_seconds = excluded.paused_seconds,
                idle_seconds = excluded.idle_seconds,
                break_seconds = excluded.break_seconds,
                completion_reason = excluded.completion_reason,
                activities_completed_count = excluded.activities_completed_count,
                activities_skipped_count = excluded.activities_skipped_count,
                study_plan_id = excluded.study_plan_id,
                user_feedback = COALESCE(excluded.user_feedback, learning_sessions.user_feedback),
                ended_at = COALESCE(excluded.ended_at, learning_sessions.ended_at)",
        )
        .bind(&input.id)
        .bind(&input.profile_id)
        .bind(&input.goal_id)
        .bind(input.time_budget_minutes)
        .bind(input.elapsed_active_seconds)
        .bind(&input.status)
        .bind(input.current_item_index)
        .bind(if input.is_local_only { 1i64 } else { 0i64 })
        .bind(&created_at)
        .bind(&now)
        .bind(&input.paused_at)
        .bind(&input.completed_at)
        .bind(&input.title)
        .bind(&input.mode)
        .bind(&input.timing_policy)
        .bind(&input.lifecycle_state)
        .bind(input.planned_duration_seconds)
        .bind(input.elapsed_wall_clock_seconds)
        .bind(input.paused_seconds)
        .bind(input.idle_seconds)
        .bind(input.break_seconds)
        .bind(&input.completion_reason)
        .bind(input.activities_completed_count)
        .bind(input.activities_skipped_count)
        .bind(&input.study_plan_id)
        .bind(&config_snapshot_json)
        .bind(&input.user_feedback)
        .bind(&started_at)
        .bind(&input.ended_at)
        .execute(&mut *tx)
        .await?;

        sqlx::query("DELETE FROM learning_session_items WHERE session_id = ?1")
            .bind(&input.id)
            .execute(&mut *tx)
            .await?;

        for item in &input.items {
            let outcomes = item
                .outcomes_json
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or("{}");
            sqlx::query(
                "INSERT INTO learning_session_items (
                    id, session_id, position, activity_id, dedupe_key, kind,
                    target_entity_type, target_entity_id, activity_json, state,
                    started_at, completed_at, active_seconds, completion_event_id,
                    resume_checkpoint_json, title, planned_seconds, paused_seconds,
                    idle_seconds, ended_at, completion_reason, outcomes_json,
                    progress_before_json, progress_after_json
                ) VALUES (
                    ?1, ?2, ?3, ?4, ?5, ?6,
                    ?7, ?8, ?9, ?10,
                    ?11, ?12, ?13, ?14,
                    ?15, ?16, ?17, ?18,
                    ?19, ?20, ?21, ?22,
                    ?23, ?24
                )",
            )
            .bind(&item.id)
            .bind(&input.id)
            .bind(item.position)
            .bind(&item.activity_id)
            .bind(&item.dedupe_key)
            .bind(&item.kind)
            .bind(&item.target_entity_type)
            .bind(&item.target_entity_id)
            .bind(&item.activity_json)
            .bind(&item.state)
            .bind(&item.started_at)
            .bind(&item.completed_at)
            .bind(item.active_seconds)
            .bind(&item.completion_event_id)
            .bind(&item.resume_checkpoint_json)
            .bind(&item.title)
            .bind(item.planned_seconds)
            .bind(item.paused_seconds)
            .bind(item.idle_seconds)
            .bind(&item.ended_at)
            .bind(&item.completion_reason)
            .bind(outcomes)
            .bind(&item.progress_before_json)
            .bind(&item.progress_after_json)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    /// Marks any stale `in_progress` sessions on startup as `interrupted` so
    /// unexpected closures are cleanly distinguished from intentional early exits.
    pub async fn mark_interrupted_on_startup(&self) -> Result<u64> {
        let now = Utc::now().to_rfc3339();
        let res = sqlx::query(
            "UPDATE learning_sessions
             SET lifecycle_state = 'interrupted',
                 status = 'paused',
                 paused_at = COALESCE(paused_at, ?1),
                 updated_at = ?1
             WHERE lifecycle_state = 'in_progress' AND status = 'active'",
        )
        .bind(&now)
        .execute(&self.pool)
        .await?;
        Ok(res.rows_affected())
    }

    pub async fn list_sessions(
        &self,
        filter: &LearningSessionListFilter,
    ) -> Result<LearningSessionListPage> {
        let limit = filter.limit.unwrap_or(25).clamp(1, 200);
        let offset = filter.offset.unwrap_or(0).max(0);

        let mut count_qb: QueryBuilder<'_, Sqlite> =
            QueryBuilder::new("SELECT COUNT(*) FROM learning_sessions s WHERE 1=1");
        Self::apply_list_filters(&mut count_qb, filter);
        let total_count: i64 = count_qb.build_query_scalar().fetch_one(&self.pool).await?;

        let mut qb: QueryBuilder<'_, Sqlite> = QueryBuilder::new(
            "SELECT
                s.id, s.title, s.mode, s.profile_id, s.timing_policy, s.goal_id,
                s.study_plan_id, s.time_budget_minutes, s.planned_duration_seconds,
                s.elapsed_active_seconds, s.elapsed_wall_clock_seconds, s.paused_seconds,
                s.idle_seconds, s.break_seconds, s.status, s.lifecycle_state,
                s.completion_reason, s.current_item_index, s.activities_completed_count,
                s.activities_skipped_count, s.is_local_only, s.config_snapshot_json,
                s.user_feedback, s.started_at, s.paused_at, s.completed_at, s.ended_at,
                s.created_at, s.updated_at,
                (SELECT COUNT(DISTINCT le.id) FROM learning_events le
                 WHERE le.session_id = s.id AND le.event_type = 'review_committed'
                   AND le.retracted_by_event_id IS NULL) AS reviews_count,
                (SELECT COUNT(DISTINCT le.id) FROM learning_events le
                 WHERE le.session_id = s.id AND le.event_type = 'review_committed'
                   AND le.retracted_by_event_id IS NULL
                   AND COALESCE(json_extract(le.payload_json, '$.rating'), 0) >= 3) AS successful_recalls_count,
                (SELECT COUNT(*) FROM learning_session_items lsi WHERE lsi.session_id = s.id) AS total_activities_count
             FROM learning_sessions s
             WHERE 1=1",
        );
        Self::apply_list_filters(&mut qb, filter);
        qb.push(" ORDER BY COALESCE(s.started_at, s.created_at) DESC LIMIT ");
        qb.push_bind(limit);
        qb.push(" OFFSET ");
        qb.push_bind(offset);

        let rows = qb.build().fetch_all(&self.pool).await?;
        let sessions = rows
            .iter()
            .map(Self::row_to_session)
            .collect::<Result<Vec<_>>>()?;

        Ok(LearningSessionListPage {
            sessions,
            total_count,
        })
    }

    pub async fn get_session_detail(&self, session_id: &str) -> Result<Option<LearningSessionDetail>> {
        let row = sqlx::query(
            "SELECT
                s.id, s.title, s.mode, s.profile_id, s.timing_policy, s.goal_id,
                s.study_plan_id, s.time_budget_minutes, s.planned_duration_seconds,
                s.elapsed_active_seconds, s.elapsed_wall_clock_seconds, s.paused_seconds,
                s.idle_seconds, s.break_seconds, s.status, s.lifecycle_state,
                s.completion_reason, s.current_item_index, s.activities_completed_count,
                s.activities_skipped_count, s.is_local_only, s.config_snapshot_json,
                s.user_feedback, s.started_at, s.paused_at, s.completed_at, s.ended_at,
                s.created_at, s.updated_at,
                (SELECT COUNT(DISTINCT le.id) FROM learning_events le
                 WHERE le.session_id = s.id AND le.event_type = 'review_committed'
                   AND le.retracted_by_event_id IS NULL) AS reviews_count,
                (SELECT COUNT(DISTINCT le.id) FROM learning_events le
                 WHERE le.session_id = s.id AND le.event_type = 'review_committed'
                   AND le.retracted_by_event_id IS NULL
                   AND COALESCE(json_extract(le.payload_json, '$.rating'), 0) >= 3) AS successful_recalls_count,
                (SELECT COUNT(*) FROM learning_session_items lsi WHERE lsi.session_id = s.id) AS total_activities_count
             FROM learning_sessions s
             WHERE s.id = ?1",
        )
        .bind(session_id)
        .fetch_optional(&self.pool)
        .await?;

        let Some(row) = row else {
            return Ok(None);
        };
        let session = Self::row_to_session(&row)?;

        let item_rows = sqlx::query(
            "SELECT
                i.id, i.session_id, i.position, i.activity_id, i.dedupe_key, i.kind,
                i.title, i.target_entity_type, i.target_entity_id, i.activity_json, i.state,
                i.started_at, i.completed_at, i.ended_at, i.active_seconds, i.planned_seconds,
                i.paused_seconds, i.idle_seconds, i.completion_reason, i.completion_event_id,
                i.outcomes_json, i.progress_before_json, i.progress_after_json,
                i.resume_checkpoint_json,
                CASE
                    WHEN i.target_entity_type = 'document' THEN EXISTS(SELECT 1 FROM documents d WHERE d.id = i.target_entity_id)
                    WHEN i.target_entity_type = 'study_plan' THEN EXISTS(SELECT 1 FROM study_plans sp WHERE sp.id = i.target_entity_id)
                    WHEN i.target_entity_type = 'learning_item' THEN EXISTS(SELECT 1 FROM learning_items li WHERE li.id = i.target_entity_id)
                    ELSE 1
                END AS source_exists
             FROM learning_session_items i
             WHERE i.session_id = ?1
             ORDER BY i.position ASC",
        )
        .bind(session_id)
        .fetch_all(&self.pool)
        .await?;

        let items = item_rows
            .iter()
            .map(Self::row_to_item)
            .collect::<Result<Vec<_>>>()?;

        let comp_row = sqlx::query(
            "SELECT
                COUNT(*) AS cnt,
                AVG(elapsed_active_seconds) AS avg_active,
                AVG(CASE WHEN (activities_completed_count + activities_skipped_count) > 0
                    THEN CAST(activities_completed_count AS REAL) / (activities_completed_count + activities_skipped_count)
                    ELSE NULL END) AS avg_comp
             FROM learning_sessions
             WHERE id != ?1 AND profile_id = ?2 AND lifecycle_state IN ('completed', 'ended_early')",
        )
        .bind(session_id)
        .bind(&session.profile_id)
        .fetch_one(&self.pool)
        .await?;

        let comparable_sessions_count: i64 = comp_row.try_get("cnt").unwrap_or(0);
        let comparison = SessionHistoricalComparison {
            comparable_sessions_count,
            avg_active_seconds: if comparable_sessions_count >= 3 {
                comp_row.try_get("avg_active").ok().flatten()
            } else {
                None
            },
            avg_completion_rate: if comparable_sessions_count >= 3 {
                comp_row.try_get("avg_comp").ok().flatten()
            } else {
                None
            },
            avg_reviews_count: None,
        };

        Ok(Some(LearningSessionDetail {
            session,
            items,
            comparison,
        }))
    }

    pub async fn delete_session(&self, session_id: &str) -> Result<bool> {
        let res = sqlx::query("DELETE FROM learning_sessions WHERE id = ?1")
            .bind(session_id)
            .execute(&self.pool)
            .await?;
        Ok(res.rows_affected() > 0)
    }

    fn apply_list_filters<'a>(
        qb: &mut QueryBuilder<'a, Sqlite>,
        filter: &'a LearningSessionListFilter,
    ) {
        if let Some(search) = filter.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let pattern = format!("%{}%", search);
            qb.push(" AND (s.title LIKE ");
            qb.push_bind(pattern.clone());
            qb.push(" OR s.profile_id LIKE ");
            qb.push_bind(pattern.clone());
            qb.push(" OR EXISTS (SELECT 1 FROM learning_session_items i WHERE i.session_id = s.id AND i.title LIKE ");
            qb.push_bind(pattern);
            qb.push("))");
        }
        if let Some(state) = filter
            .lifecycle_state
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty() && *s != "all")
        {
            qb.push(" AND s.lifecycle_state = ");
            qb.push_bind(state);
        }
        if let Some(profile) = filter
            .profile_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty() && *s != "all")
        {
            qb.push(" AND s.profile_id = ");
            qb.push_bind(profile);
        }
        if let Some(start) = filter.start_date.as_deref().filter(|s| !s.trim().is_empty()) {
            qb.push(" AND COALESCE(s.started_at, s.created_at) >= ");
            qb.push_bind(start);
        }
        if let Some(end) = filter.end_date.as_deref().filter(|s| !s.trim().is_empty()) {
            qb.push(" AND COALESCE(s.started_at, s.created_at) <= ");
            qb.push_bind(end);
        }
    }

    fn row_to_session(row: &sqlx::sqlite::SqliteRow) -> Result<PersistedLearningSession> {
        Ok(PersistedLearningSession {
            id: row.try_get("id")?,
            title: row.try_get("title").unwrap_or_default(),
            mode: row.try_get("mode").unwrap_or_else(|_| "learning".to_string()),
            profile_id: row.try_get("profile_id")?,
            timing_policy: row
                .try_get("timing_policy")
                .unwrap_or_else(|_| "guided".to_string()),
            goal_id: row.try_get("goal_id")?,
            study_plan_id: row.try_get("study_plan_id").ok().flatten(),
            time_budget_minutes: row.try_get("time_budget_minutes")?,
            planned_duration_seconds: row.try_get("planned_duration_seconds").ok().flatten(),
            elapsed_active_seconds: row.try_get("elapsed_active_seconds")?,
            elapsed_wall_clock_seconds: row.try_get("elapsed_wall_clock_seconds").unwrap_or(0),
            paused_seconds: row.try_get("paused_seconds").unwrap_or(0),
            idle_seconds: row.try_get("idle_seconds").unwrap_or(0),
            break_seconds: row.try_get("break_seconds").unwrap_or(0),
            status: row.try_get("status")?,
            lifecycle_state: row
                .try_get("lifecycle_state")
                .unwrap_or_else(|_| "completed".to_string()),
            completion_reason: row.try_get("completion_reason").ok().flatten(),
            current_item_index: row.try_get("current_item_index")?,
            activities_completed_count: row.try_get("activities_completed_count").unwrap_or(0),
            activities_skipped_count: row.try_get("activities_skipped_count").unwrap_or(0),
            is_local_only: row.try_get::<i64, _>("is_local_only").unwrap_or(0) != 0,
            config_snapshot_json: row
                .try_get("config_snapshot_json")
                .unwrap_or_else(|_| "{}".to_string()),
            user_feedback: row.try_get("user_feedback").ok().flatten(),
            started_at: row.try_get("started_at").ok().flatten(),
            paused_at: row.try_get("paused_at")?,
            completed_at: row.try_get("completed_at")?,
            ended_at: row.try_get("ended_at").ok().flatten(),
            created_at: row.try_get("created_at")?,
            updated_at: row.try_get("updated_at")?,
            reviews_count: row.try_get("reviews_count").unwrap_or(0),
            successful_recalls_count: row.try_get("successful_recalls_count").unwrap_or(0),
            total_activities_count: row.try_get("total_activities_count").unwrap_or(0),
        })
    }

    fn row_to_item(row: &sqlx::sqlite::SqliteRow) -> Result<PersistedLearningSessionItem> {
        Ok(PersistedLearningSessionItem {
            id: row.try_get("id")?,
            session_id: row.try_get("session_id")?,
            position: row.try_get("position")?,
            activity_id: row.try_get("activity_id")?,
            dedupe_key: row.try_get("dedupe_key")?,
            kind: row.try_get("kind")?,
            title: row.try_get("title").unwrap_or_default(),
            target_entity_type: row.try_get("target_entity_type")?,
            target_entity_id: row.try_get("target_entity_id")?,
            activity_json: row.try_get("activity_json")?,
            state: row.try_get("state")?,
            started_at: row.try_get("started_at")?,
            completed_at: row.try_get("completed_at")?,
            ended_at: row.try_get("ended_at").ok().flatten(),
            active_seconds: row.try_get("active_seconds")?,
            planned_seconds: row.try_get("planned_seconds").ok().flatten(),
            paused_seconds: row.try_get("paused_seconds").unwrap_or(0),
            idle_seconds: row.try_get("idle_seconds").unwrap_or(0),
            completion_reason: row.try_get("completion_reason").ok().flatten(),
            completion_event_id: row.try_get("completion_event_id")?,
            outcomes_json: row
                .try_get("outcomes_json")
                .unwrap_or_else(|_| "{}".to_string()),
            progress_before_json: row.try_get("progress_before_json").ok().flatten(),
            progress_after_json: row.try_get("progress_after_json").ok().flatten(),
            resume_checkpoint_json: row.try_get("resume_checkpoint_json")?,
            source_exists: row.try_get::<i64, _>("source_exists").unwrap_or(1) != 0,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations::run_migrations;
    use crate::models::learning_session::LearningSessionItemInput;
    use sqlx::sqlite::SqlitePoolOptions;

    async fn setup_repo() -> ((), LearningSessionRepository) {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        run_migrations(&pool).await.unwrap();
        ((), LearningSessionRepository::new(pool))
    }

    #[tokio::test]
    async fn thirty_minute_observed_session_persists_with_exact_durations_and_immutable_snapshot() {
        let (_dir, repo) = setup_repo().await;
        let input = UpsertLearningSessionInput {
            id: "sess-30min-fixture".to_string(),
            title: "Morning Guided Session".to_string(),
            mode: "learning".to_string(),
            profile_id: "balanced".to_string(),
            timing_policy: "guided".to_string(),
            goal_id: None,
            study_plan_id: None,
            time_budget_minutes: Some(30),
            planned_duration_seconds: Some(1800),
            elapsed_active_seconds: 1800,
            elapsed_wall_clock_seconds: 1800,
            paused_seconds: 0,
            idle_seconds: 0,
            break_seconds: 0,
            status: "completed".to_string(),
            lifecycle_state: "completed".to_string(),
            completion_reason: Some("session_time".to_string()),
            current_item_index: 2,
            activities_completed_count: 3,
            activities_skipped_count: 0,
            is_local_only: false,
            config_snapshot_json: r#"{"timeBudgetMinutes":30,"timingPolicy":"guided"}"#.to_string(),
            user_feedback: None,
            started_at: Some("2026-12-01T09:00:00Z".to_string()),
            paused_at: None,
            completed_at: Some("2026-12-01T09:30:00Z".to_string()),
            ended_at: Some("2026-12-01T09:30:00Z".to_string()),
            items: vec![
                LearningSessionItemInput {
                    id: "item-1".to_string(),
                    position: 0,
                    activity_id: "act-1".to_string(),
                    dedupe_key: "document:doc-1".to_string(),
                    kind: "source_reading".to_string(),
                    title: "First learning activity".to_string(),
                    target_entity_type: "document".to_string(),
                    target_entity_id: "doc-1".to_string(),
                    activity_json: "{}".to_string(),
                    state: "completed".to_string(),
                    started_at: Some("2026-12-01T09:00:00Z".to_string()),
                    completed_at: Some("2026-12-01T09:08:34Z".to_string()),
                    ended_at: Some("2026-12-01T09:08:34Z".to_string()),
                    active_seconds: 514, // 8m 34s
                    planned_seconds: Some(514),
                    paused_seconds: 0,
                    idle_seconds: 0,
                    completion_reason: Some("activity_time".to_string()),
                    completion_event_id: None,
                    outcomes_json: Some("{}".to_string()),
                    progress_before_json: None,
                    progress_after_json: None,
                    resume_checkpoint_json: None,
                },
                LearningSessionItemInput {
                    id: "item-2".to_string(),
                    position: 1,
                    activity_id: "act-2".to_string(),
                    dedupe_key: "review:queue".to_string(),
                    kind: "flashcard_review".to_string(),
                    title: "Flashcard review".to_string(),
                    target_entity_type: "learning_item".to_string(),
                    target_entity_id: "queue".to_string(),
                    activity_json: "{}".to_string(),
                    state: "completed".to_string(),
                    started_at: Some("2026-12-01T09:08:34Z".to_string()),
                    completed_at: Some("2026-12-01T09:21:25Z".to_string()),
                    ended_at: Some("2026-12-01T09:21:25Z".to_string()),
                    active_seconds: 771, // 12m 51s
                    planned_seconds: Some(771),
                    paused_seconds: 0,
                    idle_seconds: 0,
                    completion_reason: Some("activity_time".to_string()),
                    completion_event_id: None,
                    outcomes_json: Some(r#"{"reviewedCount":6}"#.to_string()),
                    progress_before_json: None,
                    progress_after_json: None,
                    resume_checkpoint_json: None,
                },
                LearningSessionItemInput {
                    id: "item-3".to_string(),
                    position: 2,
                    activity_id: "act-3".to_string(),
                    dedupe_key: "document:doc-2".to_string(),
                    kind: "source_reading".to_string(),
                    title: "Final learning activity".to_string(),
                    target_entity_type: "document".to_string(),
                    target_entity_id: "doc-2".to_string(),
                    activity_json: "{}".to_string(),
                    state: "completed".to_string(),
                    started_at: Some("2026-12-01T09:21:25Z".to_string()),
                    completed_at: Some("2026-12-01T09:30:00Z".to_string()),
                    ended_at: Some("2026-12-01T09:30:00Z".to_string()),
                    active_seconds: 515, // 8m 35s
                    planned_seconds: Some(515),
                    paused_seconds: 0,
                    idle_seconds: 0,
                    completion_reason: Some("session_time".to_string()),
                    completion_event_id: None,
                    outcomes_json: Some("{}".to_string()),
                    progress_before_json: None,
                    progress_after_json: None,
                    resume_checkpoint_json: None,
                },
            ],
        };

        repo.upsert_session(&input).await.unwrap();

        // Attempting to overwrite config_snapshot_json later must preserve original snapshot
        let mut updated = input.clone();
        updated.config_snapshot_json = r#"{"timeBudgetMinutes":60}"#.to_string();
        repo.upsert_session(&updated).await.unwrap();

        let detail = repo.get_session_detail("sess-30min-fixture").await.unwrap().unwrap();
        assert_eq!(detail.session.elapsed_active_seconds, 1800);
        assert_eq!(detail.items.len(), 3);
        assert_eq!(detail.items[0].active_seconds, 514);
        assert_eq!(detail.items[1].active_seconds, 771);
        assert_eq!(detail.items[2].active_seconds, 515);
        assert_eq!(detail.items[0].completion_reason.as_deref(), Some("activity_time"));
        assert_eq!(detail.items[2].completion_reason.as_deref(), Some("session_time"));
        assert!(detail.session.config_snapshot_json.contains("30"));
    }

    #[tokio::test]
    async fn startup_marks_in_progress_session_as_interrupted() {
        let (_dir, repo) = setup_repo().await;
        let input = UpsertLearningSessionInput {
            id: "sess-crash".to_string(),
            title: "Interrupted Session".to_string(),
            mode: "learning".to_string(),
            profile_id: "balanced".to_string(),
            timing_policy: "guided".to_string(),
            goal_id: None,
            study_plan_id: None,
            time_budget_minutes: Some(30),
            planned_duration_seconds: Some(1800),
            elapsed_active_seconds: 600,
            elapsed_wall_clock_seconds: 610,
            paused_seconds: 0,
            idle_seconds: 10,
            break_seconds: 0,
            status: "active".to_string(),
            lifecycle_state: "in_progress".to_string(),
            completion_reason: None,
            current_item_index: 0,
            activities_completed_count: 0,
            activities_skipped_count: 0,
            is_local_only: false,
            config_snapshot_json: "{}".to_string(),
            user_feedback: None,
            started_at: Some("2026-12-01T10:00:00Z".to_string()),
            paused_at: None,
            completed_at: None,
            ended_at: None,
            items: vec![],
        };
        repo.upsert_session(&input).await.unwrap();
        let affected = repo.mark_interrupted_on_startup().await.unwrap();
        assert_eq!(affected, 1);

        let detail = repo.get_session_detail("sess-crash").await.unwrap().unwrap();
        assert_eq!(detail.session.lifecycle_state, "interrupted");
        assert_eq!(detail.session.status, "paused");
        assert_eq!(detail.session.elapsed_active_seconds, 600);
    }
}
