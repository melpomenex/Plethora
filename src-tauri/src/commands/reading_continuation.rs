use crate::algorithms::reading_continuation::calendar::Zone;
use crate::database::{
    reading_continuation as journal, reading_legacy_source, reading_offer_preview, Repository,
};
use crate::error::{PlethoraError, Result};
use std::collections::HashSet;
use tauri::State;

#[tauri::command]
pub async fn get_reading_stop_context(
    document_id: String,
    repo: State<'_, Repository>,
) -> Result<Option<journal::ReaderContext>> {
    journal::reader_context(repo.pool(), &document_id).await
}

#[tauri::command]
pub async fn submit_reading_stop(
    input: journal::Command,
    repo: State<'_, Repository>,
) -> Result<journal::Committed> {
    let context = journal::reader_context(repo.pool(), &input.document)
        .await?
        .ok_or_else(|| PlethoraError::InvalidInput("Reading upgrade required".into()))?;
    if context.owner != input.owner || context.generation != input.generation {
        return Err(PlethoraError::InvalidInput(
            "Reading generation changed".into(),
        ));
    }
    journal::submit(repo.pool(), &context.owner, &input).await
}

/// User-initiated diagnostics only. This does not stage, repair, or activate.
#[tauri::command]
pub async fn preview_reading_migration(
    now: i64,
    zone: Zone,
    repo: State<'_, Repository>,
) -> Result<reading_legacy_source::LegacyMigrationReport> {
    Ok(
        reading_legacy_source::preview_legacy_schedule(repo.pool(), &zone, now, "preview")
            .await?
            .report(),
    )
}

#[derive(serde::Serialize)]
pub struct ReadingLibraryUpgradeRange {
    earliest: Option<i64>,
    latest: Option<i64>,
}

#[tauri::command]
pub async fn reading_library_upgrade_available(
    repo: State<'_, Repository>,
) -> Result<Option<ReadingLibraryUpgradeRange>> {
    if !local_upgrade_supported() {
        return Ok(None);
    }
    let mut conn = repo.pool().acquire().await?;
    if !reading_legacy_source::local_reading_upgrade_eligible(&mut conn).await? {
        return Ok(None);
    }
    let bounds: Option<(Option<i64>, Option<i64>)> = sqlx::query_as(
        "SELECT min(unixepoch(next_reading_date)) * 1000, max(unixepoch(next_reading_date)) * 1000
         FROM documents
         HAVING count(*) > 0 AND NOT EXISTS(SELECT 1 FROM reading_owners)",
    )
    .fetch_optional(&mut *conn)
    .await?;
    Ok(bounds.map(|(earliest, latest)| ReadingLibraryUpgradeRange { earliest, latest }))
}

fn local_upgrade_supported() -> bool {
    cfg!(any(target_os = "linux", target_os = "macos", target_os = "android", target_os = "ios"))
}

/// Explicit local action only; startup and queue reads never migrate a library.
#[tauri::command]
pub async fn upgrade_reading_library_on_device(
    now: i64,
    zone: Zone,
    repo: State<'_, Repository>,
) -> Result<usize> {
    if !local_upgrade_supported() {
        return Err(PlethoraError::InvalidInput(
            "Reading upgrade is not available on this platform".into(),
        ));
    }
    // Use a consistent serial rehearsal even when two windows request upgrade.
    static UPGRADE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = UPGRADE.lock().await;
    let result =
        reading_legacy_source::upgrade_existing_library_on_device(repo.pool(), &zone, now).await;
    if let Err(error) = &result {
        log::warn!("Reading scheduler upgrade did not activate: {error}");
    }
    result
}

#[tauri::command]
pub async fn preview_reading_offers(
    scope: String,
    run: Option<String>,
    members: Vec<String>,
    seen: Vec<String>,
    failed: Vec<String>,
    now: i64,
    limit: usize,
    repo: State<'_, Repository>,
) -> Result<Option<reading_offer_preview::OfferPreviewDetails>> {
    let Some(owner) = reading_offer_preview::active_writable_owner(repo.pool()).await? else {
        return Ok(None);
    };
    let members: HashSet<String> = members.into_iter().collect();
    let seen: HashSet<String> = seen.into_iter().collect();
    let failed: HashSet<String> = failed.into_iter().collect();
    let empty_tokens = HashSet::new();
    let empty_repairs = HashSet::new();
    let snapshot = reading_offer_preview::ScopeSnapshot {
        owner: &owner,
        scope: &scope,
        run: run.as_deref(),
        members: &members,
        seen: &seen,
        failed: &failed,
        consumed_tokens: &empty_tokens,
        repairs: &empty_repairs,
    };
    reading_offer_preview::read_offer_preview_details(repo.pool(), &snapshot, now, limit).await
}

#[tauri::command]
pub async fn commit_reading_foreground_activation(
    proposal: reading_offer_preview::ForegroundProposal,
    now: i64,
    readable: bool,
    repo: State<'_, Repository>,
) -> Result<reading_offer_preview::ForegroundReceipt> {
    reading_offer_preview::commit_foreground_locked(repo.pool(), &proposal, now, || readable).await
}

#[tauri::command]
pub async fn list_recent_reading_receipts(
    limit: Option<usize>,
    repo: State<'_, Repository>,
) -> Result<Vec<reading_offer_preview::UndoableReadingReceipt>> {
    reading_offer_preview::list_recent_reading_receipts(repo.pool(), limit.unwrap_or(10)).await
}

#[tauri::command]
pub async fn clear_reading_run(
    owner: String,
    scope: String,
    run: String,
    repo: State<'_, Repository>,
) -> Result<()> {
    reading_offer_preview::clear_reading_run(repo.pool(), &owner, &scope, &run).await
}
