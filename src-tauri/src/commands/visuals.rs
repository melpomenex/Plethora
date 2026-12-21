use crate::database::Repository;
use crate::visuals::renderer::{render_svg_to_png, RenderedPng};
use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredVisualArtifact {
    pub id: String,
    pub conversation_id: Option<String>,
    pub message_id: Option<String>,
    pub schema_version: i64,
    pub title: String,
    pub description: Option<String>,
    pub kind: String,
    pub provenance_json: String,
    pub payload_json: String,
    pub sanitized_svg: String,
    pub dimensions_json: String,
    pub validation_json: String,
    pub model_json: Option<String>,
    pub revisions_json: String,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
}

#[tauri::command]
pub async fn render_svg_diagram(
    svg: String,
    width: Option<u32>,
    height: Option<u32>,
    transparent: Option<bool>,
) -> Result<RenderedPng, String> {
    let w = width.unwrap_or(0);
    let h = height.unwrap_or(0);
    let is_transparent = transparent.unwrap_or(false);

    tokio::task::spawn_blocking(move || render_svg_to_png(&svg, w, h, is_transparent))
        .await
        .map_err(|e| format!("SVG render task panicked: {}", e))?
}

pub async fn save_visual_artifact_in_pool(
    pool: &SqlitePool,
    artifact: &StoredVisualArtifact,
) -> Result<(), String> {
    sqlx::query(
        r#"
        INSERT INTO visual_diagram_artifacts (
            id, conversation_id, message_id, schema_version, title, description,
            kind, provenance_json, payload_json, sanitized_svg, dimensions_json,
            validation_json, model_json, revisions_json, created_at_ms, updated_at_ms, deleted_at_ms
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, NULL)
        ON CONFLICT(id) DO UPDATE SET
            conversation_id = COALESCE(excluded.conversation_id, visual_diagram_artifacts.conversation_id),
            message_id = COALESCE(excluded.message_id, visual_diagram_artifacts.message_id),
            schema_version = excluded.schema_version,
            title = excluded.title,
            description = excluded.description,
            kind = excluded.kind,
            provenance_json = excluded.provenance_json,
            payload_json = excluded.payload_json,
            sanitized_svg = excluded.sanitized_svg,
            dimensions_json = excluded.dimensions_json,
            validation_json = excluded.validation_json,
            model_json = excluded.model_json,
            revisions_json = excluded.revisions_json,
            updated_at_ms = excluded.updated_at_ms,
            deleted_at_ms = NULL
        "#,
    )
    .bind(&artifact.id)
    .bind(&artifact.conversation_id)
    .bind(&artifact.message_id)
    .bind(artifact.schema_version)
    .bind(&artifact.title)
    .bind(&artifact.description)
    .bind(&artifact.kind)
    .bind(&artifact.provenance_json)
    .bind(&artifact.payload_json)
    .bind(&artifact.sanitized_svg)
    .bind(&artifact.dimensions_json)
    .bind(&artifact.validation_json)
    .bind(&artifact.model_json)
    .bind(&artifact.revisions_json)
    .bind(artifact.created_at_ms)
    .bind(artifact.updated_at_ms)
    .execute(pool)
    .await
    .map_err(|e| format!("Failed to save visual artifact: {}", e))?;
    Ok(())
}

fn row_to_artifact(row: sqlx::sqlite::SqliteRow) -> Result<StoredVisualArtifact, String> {
    Ok(StoredVisualArtifact {
        id: row.try_get("id").map_err(|e| e.to_string())?,
        conversation_id: row.try_get("conversation_id").map_err(|e| e.to_string())?,
        message_id: row.try_get("message_id").map_err(|e| e.to_string())?,
        schema_version: row.try_get("schema_version").map_err(|e| e.to_string())?,
        title: row.try_get("title").map_err(|e| e.to_string())?,
        description: row.try_get("description").map_err(|e| e.to_string())?,
        kind: row.try_get("kind").map_err(|e| e.to_string())?,
        provenance_json: row.try_get("provenance_json").map_err(|e| e.to_string())?,
        payload_json: row.try_get("payload_json").map_err(|e| e.to_string())?,
        sanitized_svg: row.try_get("sanitized_svg").map_err(|e| e.to_string())?,
        dimensions_json: row.try_get("dimensions_json").map_err(|e| e.to_string())?,
        validation_json: row.try_get("validation_json").map_err(|e| e.to_string())?,
        model_json: row.try_get("model_json").map_err(|e| e.to_string())?,
        revisions_json: row.try_get("revisions_json").map_err(|e| e.to_string())?,
        created_at_ms: row.try_get("created_at_ms").map_err(|e| e.to_string())?,
        updated_at_ms: row.try_get("updated_at_ms").map_err(|e| e.to_string())?,
    })
}

pub async fn get_visual_artifact_in_pool(
    pool: &SqlitePool,
    id: &str,
) -> Result<Option<StoredVisualArtifact>, String> {
    let row = sqlx::query(
        r#"
        SELECT id, conversation_id, message_id, schema_version, title, description,
               kind, provenance_json, payload_json, sanitized_svg, dimensions_json,
               validation_json, model_json, revisions_json, created_at_ms, updated_at_ms
        FROM visual_diagram_artifacts
        WHERE id = ?1 AND deleted_at_ms IS NULL
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await
    .map_err(|e| format!("Failed to fetch visual artifact: {}", e))?;

    match row {
        Some(r) => Ok(Some(row_to_artifact(r)?)),
        None => Ok(None),
    }
}

pub async fn list_visual_artifacts_in_pool(
    pool: &SqlitePool,
    conversation_id: &str,
) -> Result<Vec<StoredVisualArtifact>, String> {
    let rows = sqlx::query(
        r#"
        SELECT id, conversation_id, message_id, schema_version, title, description,
               kind, provenance_json, payload_json, sanitized_svg, dimensions_json,
               validation_json, model_json, revisions_json, created_at_ms, updated_at_ms
        FROM visual_diagram_artifacts
        WHERE conversation_id = ?1 AND deleted_at_ms IS NULL
        ORDER BY created_at_ms DESC
        "#,
    )
    .bind(conversation_id)
    .fetch_all(pool)
    .await
    .map_err(|e| format!("Failed to list visual artifacts: {}", e))?;

    rows.into_iter().map(row_to_artifact).collect()
}

pub async fn delete_visual_artifact_in_pool(
    pool: &SqlitePool,
    id: &str,
    deleted_at_ms: i64,
) -> Result<(), String> {
    sqlx::query("UPDATE visual_diagram_artifacts SET deleted_at_ms = ?2 WHERE id = ?1")
        .bind(id)
        .bind(deleted_at_ms)
        .execute(pool)
        .await
        .map_err(|e| format!("Failed to delete visual artifact: {}", e))?;
    Ok(())
}

#[tauri::command]
pub async fn visual_artifact_save(
    artifact: StoredVisualArtifact,
    repo: State<'_, Repository>,
) -> Result<(), String> {
    save_visual_artifact_in_pool(repo.pool(), &artifact).await
}

#[tauri::command]
pub async fn visual_artifact_get(
    id: String,
    repo: State<'_, Repository>,
) -> Result<Option<StoredVisualArtifact>, String> {
    get_visual_artifact_in_pool(repo.pool(), &id).await
}

#[tauri::command]
pub async fn visual_artifact_list_by_conversation(
    conversation_id: String,
    repo: State<'_, Repository>,
) -> Result<Vec<StoredVisualArtifact>, String> {
    list_visual_artifacts_in_pool(repo.pool(), &conversation_id).await
}

#[tauri::command]
pub async fn visual_artifact_delete(id: String, repo: State<'_, Repository>) -> Result<(), String> {
    let now_ms = chrono::Utc::now().timestamp_millis();
    delete_visual_artifact_in_pool(repo.pool(), &id, now_ms).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::sqlite::SqlitePoolOptions;

    #[tokio::test]
    async fn visual_artifact_persistence_round_trip() {
        let pool = SqlitePoolOptions::new()
            .connect("sqlite::memory:")
            .await
            .expect("in-memory sqlite");

        sqlx::query(
            r#"
            CREATE TABLE visual_diagram_artifacts (
                id TEXT PRIMARY KEY,
                conversation_id TEXT,
                message_id TEXT,
                schema_version INTEGER NOT NULL DEFAULT 2,
                title TEXT NOT NULL,
                description TEXT,
                kind TEXT NOT NULL,
                provenance_json TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                sanitized_svg TEXT NOT NULL,
                dimensions_json TEXT NOT NULL,
                validation_json TEXT NOT NULL,
                model_json TEXT,
                revisions_json TEXT NOT NULL DEFAULT '[]',
                created_at_ms INTEGER NOT NULL,
                updated_at_ms INTEGER NOT NULL,
                deleted_at_ms INTEGER
            );
            "#,
        )
        .execute(&pool)
        .await
        .expect("create table");

        let sample = StoredVisualArtifact {
            id: "vis_test_1".to_string(),
            conversation_id: Some("conv_1".to_string()),
            message_id: Some("msg_1".to_string()),
            schema_version: 2,
            title: "Cell Membrane".to_string(),
            description: Some("Phospholipid bilayer".to_string()),
            kind: "svg".to_string(),
            provenance_json: r#"{"kind":"general-knowledge"}"#.to_string(),
            payload_json: r#"{"kind":"svg","svg":"<svg/>"}"#.to_string(),
            sanitized_svg: r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="20" height="20"/></svg>"#.to_string(),
            dimensions_json: r#"{"width":100,"height":100,"viewBox":"0 0 100 100"}"#.to_string(),
            validation_json: r#"{"status":"valid","structuralValid":true}"#.to_string(),
            model_json: Some(r#"{"provider":"deepseek","modelId":"deepseek-chat"}"#.to_string()),
            revisions_json: "[]".to_string(),
            created_at_ms: 1000,
            updated_at_ms: 1000,
        };

        save_visual_artifact_in_pool(&pool, &sample).await.unwrap();
        let fetched = get_visual_artifact_in_pool(&pool, "vis_test_1")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(fetched.title, "Cell Membrane");

        let list = list_visual_artifacts_in_pool(&pool, "conv_1")
            .await
            .unwrap();
        assert_eq!(list.len(), 1);

        delete_visual_artifact_in_pool(&pool, "vis_test_1", 2000)
            .await
            .unwrap();
        assert!(get_visual_artifact_in_pool(&pool, "vis_test_1")
            .await
            .unwrap()
            .is_none());
    }
}
