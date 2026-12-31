//! Snapshot adapter for the legacy SQLite reading schedule, before any epoch
//! can be enabled. Only schedule/identity columns are read: no titles, file
//! paths, document text or arbitrary metadata enter the staging journal.
pub use super::migrations::local_reading_upgrade_eligible;
use super::reading_migration_staging::StagedRow;
use crate::algorithms::reading_continuation::{
    calendar::{Calendar, Zone},
    migration::{stage, LegacyDocument, Repair, Seed},
};
use crate::error::{PlethoraError, Result};
use chrono::{DateTime, Utc};
use sha2::{Digest, Sha256};
use sqlx::{sqlite::SqliteRow, Connection, Row, SqliteConnection, SqlitePool};

pub struct LegacyPreview {
    pub manifest: String,
    pub rows: Vec<StagedRow>,
    pub before_eligible_ids: Vec<String>,
    pub unexplained_release_ids: Vec<String>,
}

// Renderer-facing report; raw staging rows never cross IPC.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyMigrationReport {
    total: usize,
    ready_before: usize,
    ready_after: usize,
    unexplained_releases: usize,
    repair_rows: Vec<LegacyRepairRow>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct LegacyRepairRow {
    id: String,
    reason: Repair,
}

impl LegacyPreview {
    pub fn report(&self) -> LegacyMigrationReport {
        LegacyMigrationReport {
            total: self.rows.len(),
            ready_before: self.before_eligible_ids.len(),
            ready_after: self.rows.iter().filter(|row| row.seed.eligible).count(),
            unexplained_releases: self.unexplained_release_ids.len(),
            repair_rows: self
                .rows
                .iter()
                .filter_map(|row| {
                    row.seed.repair.map(|reason| LegacyRepairRow {
                        id: row.seed.id.clone(),
                        reason,
                    })
                })
                .collect(),
        }
    }
}

// Read by `legacy_document`.
pub(super) const SCHEDULE_COLUMNS: &str = r#"
  id, next_reading_date, is_archived, COALESCE(is_dismissed, 0) AS is_dismissed,
  priority_explicitly_set,
  CASE WHEN typeof(priority_slider) IN ('integer','real') THEN CAST(priority_slider AS REAL) END AS priority_slider,
  CASE WHEN typeof(priority_rating) IN ('integer','real') THEN CAST(priority_rating AS REAL) END AS priority_rating,
  reading_count, reps, first_reviewed_at, date_last_reviewed
"#;

const SCAN_COLUMNS: &str = r#"
  is_archived = 0 AND COALESCE(is_dismissed, 0) = 0 AND
    (next_reading_date IS NULL OR next_reading_date <= ?) AS eligible_before,
  json_object(
    'id', id, 'fileType', file_type, 'collection', collection_id,
    'rawDate', next_reading_date, 'archived', is_archived, 'dismissed', is_dismissed,
    'explicitPriority', priority_explicitly_set, 'prioritySlider', priority_slider,
    'priorityRating', priority_rating, 'priorityScore', priority_score,
    'intervalModifier', interval_modifier, 'stability', stability, 'difficulty', difficulty,
    'readingCount', reading_count, 'reps', reps, 'streak', consecutive_count,
    'timeSpent', total_time_spent, 'reviewed', date_last_reviewed, 'firstReviewed', first_reviewed_at,
    'contentHash', content_hash, 'contentUpdatedAt', content_updated_at,
    'localOnly', is_local_only, 'aiExcluded', is_ai_excluded, 'privacyVersion', privacy_version
  ) AS raw_snapshot
"#;

fn invalid(message: &str) -> PlethoraError {
    PlethoraError::InvalidInput(message.into())
}

fn hash_part(hash: &mut Sha256, part: &[u8]) {
    hash.update((part.len() as u64).to_be_bytes());
    hash.update(part);
}

/// Decode one row selected with `SCHEDULE_COLUMNS`.
pub(super) fn legacy_document(row: &SqliteRow) -> Result<LegacyDocument> {
    let archived: i64 = row.try_get("is_archived")?;
    let dismissed: i64 = row.try_get("is_dismissed")?;
    Ok(LegacyDocument {
        id: row.try_get("id")?,
        date: row.try_get("next_reading_date")?,
        previously_scheduled: row.try_get::<i64, _>("reading_count")? > 0
            || row.try_get::<Option<i64>, _>("reps")?.unwrap_or(0) > 0
            || row
                .try_get::<Option<String>, _>("date_last_reviewed")?
                .is_some()
            || row
                .try_get::<Option<String>, _>("first_reviewed_at")?
                .is_some(),
        explicit_priority: row.try_get("priority_explicitly_set")?,
        priority_slider: row.try_get("priority_slider")?,
        priority_rating: row.try_get("priority_rating")?,
        archived: archived != 0,
        dismissed: dismissed != 0,
        lifecycle_known: matches!(archived, 0 | 1) && matches!(dismissed, 0 | 1),
        // The v1 documents table carries no separate Done or Suspend.
        // Legacy suspend-as-dismissal stays a single dismissal.
        done: false,
        suspended: false,
        removed: false,
        allowed: true,
    })
}

pub async fn preview_legacy_schedule(
    pool: &SqlitePool,
    zone: &Zone,
    now: i64,
    seed_actor: &str,
) -> Result<LegacyPreview> {
    let mut connection = pool.acquire().await?;
    scan_legacy_schedule(&mut connection, zone, now, seed_actor).await
}

async fn scan_legacy_schedule(
    connection: &mut SqliteConnection,
    zone: &Zone,
    now: i64,
    seed_actor: &str,
) -> Result<LegacyPreview> {
    let calendar = Calendar::new(now, zone).map_err(invalid)?;
    let legacy_before = DateTime::<Utc>::from_timestamp_millis(now)
        .ok_or_else(|| invalid("Invalid legacy snapshot clock"))?
        .to_rfc3339();
    // One SQL statement supplies both views of the source under the same
    // read snapshot. The lexical v1 predicate is intentionally not normalized:
    // its differences from the precise v2 instant are exposed for review.
    let rows = sqlx::query(&format!(
        "SELECT {SCHEDULE_COLUMNS}, {SCAN_COLUMNS} FROM documents ORDER BY id COLLATE BINARY"
    ))
    .bind(legacy_before)
    .fetch_all(connection)
    .await?;
    let mut inputs = Vec::with_capacity(rows.len());
    let mut snapshots = Vec::with_capacity(rows.len());
    let mut before_eligible_ids = Vec::new();
    let mut hash = Sha256::new();
    hash_part(&mut hash, b"plethora:reading-legacy-snapshot:v1");
    hash_part(&mut hash, &now.to_be_bytes());
    hash_part(&mut hash, seed_actor.as_bytes());
    hash_part(&mut hash, &serde_json::to_vec(zone)?);
    for row in rows {
        let id: String = row.try_get("id")?;
        let raw_snapshot: String = row.try_get("raw_snapshot")?;
        if row.try_get::<bool, _>("eligible_before")? {
            before_eligible_ids.push(id.clone());
        }
        hash_part(&mut hash, raw_snapshot.as_bytes());
        snapshots.push(raw_snapshot);
        inputs.push(legacy_document(&row)?);
    }
    let seeds = stage(&inputs, &calendar, seed_actor).map_err(invalid)?;
    let unexplained_release_ids = seeds
        .iter()
        .filter(|s| s.eligible && before_eligible_ids.binary_search(&s.id).is_err())
        .map(|s| s.id.clone())
        .collect();
    Ok(LegacyPreview {
        manifest: format!("{:x}", hash.finalize()),
        rows: seeds
            .into_iter()
            .zip(snapshots)
            .map(|(seed, raw_snapshot)| StagedRow { seed, raw_snapshot })
            .collect(),
        before_eligible_ids,
        unexplained_release_ids,
    })
}

#[derive(Debug, PartialEq, Eq)]
pub struct RehearsalReport {
    pub total: usize,
    pub repair_ids: Vec<String>,
    pub unexplained_release_ids: Vec<String>,
}

/// Compare the completed read-only rehearsal to the current source in the
/// same SQLite snapshot. Even a clean report does not grant write permission.
pub async fn verify_staged_rehearsal(
    pool: &SqlitePool,
    owner: &str,
    generation: &str,
    zone: &Zone,
    now: i64,
    seed_actor: &str,
) -> Result<RehearsalReport> {
    let mut tx = pool.begin().await?;
    let current = scan_legacy_schedule(&mut tx, zone, now, seed_actor).await?;
    check_staging(&mut tx, owner, generation, &current).await?;
    tx.commit().await?;
    Ok(RehearsalReport {
        total: current.rows.len(),
        repair_ids: current
            .rows
            .iter()
            .filter(|row| row.seed.repair.is_some())
            .map(|row| row.seed.id.clone())
            .collect(),
        unexplained_release_ids: current.unexplained_release_ids,
    })
}

async fn check_staging(
    connection: &mut SqliteConnection,
    owner: &str,
    generation: &str,
    current: &LegacyPreview,
) -> Result<()> {
    let header: Option<(String, i64)> = sqlx::query_as(
        "SELECT manifest,cursor FROM reading_migration_runs WHERE owner=? AND generation=?",
    )
    .bind(owner)
    .bind(generation)
    .fetch_optional(&mut *connection)
    .await?;
    let expected = (current.manifest.clone(), current.rows.len() as i64);
    if header.as_ref() != Some(&expected) {
        return Err(invalid("Migration source or cursor changed"));
    }
    let stored: Vec<(i64, String, String, String, String)> = sqlx::query_as(
        "SELECT ordinal,document,raw_snapshot,raw_sha256,seed FROM reading_migration_rows
         WHERE owner=? AND generation=? ORDER BY ordinal",
    )
    .bind(owner)
    .bind(generation)
    .fetch_all(&mut *connection)
    .await?;
    if stored.len() != current.rows.len() {
        return Err(invalid("Migration row count changed"));
    }
    for (idx, ((ordinal, id, raw, digest, encoded), source)) in
        stored.iter().zip(&current.rows).enumerate()
    {
        if *ordinal != idx as i64 + 1
            || *id != source.seed.id
            || *raw != source.raw_snapshot
            || *digest != format!("{:x}", Sha256::digest(raw.as_bytes()))
            || serde_json::from_str::<Seed>(encoded)? != source.seed
        {
            return Err(invalid("Migration row changed or needs repair"));
        }
    }
    Ok(())
}

/// Local-only cutover transaction. It is not registered with IPC or startup:
/// the caller must provide a verified backup and prove writers/sync are fenced
/// before exposing an opt-in production entry point.
#[allow(dead_code)]
pub(super) async fn activate_staged_local_library(
    pool: &SqlitePool,
    owner: &str,
    generation: &str,
    zone: &Zone,
    captured_at: i64,
    actor: &str,
) -> Result<usize> {
    let mut tx = super::connection::begin_write(pool).await?;
    if !local_reading_upgrade_eligible(&mut tx).await? || owner.is_empty() || actor.is_empty() || generation.is_empty() {
        return Err(invalid(
            "Reading migration requires an unactivated local library",
        ));
    }
    // This on-device upgrade must preserve ordinary document privacy metadata.
    // Scheduler projections and operations are private to this installation.
    let missing_revision: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM documents WHERE coalesce(nullif(content_hash,''),nullif(content_updated_at,'')) IS NULL",
    ).fetch_one(&mut *tx).await?;
    if missing_revision != 0 {
        return Err(invalid("Reading migration is missing source revisions"));
    }
    let current = scan_legacy_schedule(&mut tx, zone, captured_at, actor).await?;
    check_staging(&mut tx, owner, generation, &current).await?;
    if current.rows.is_empty()
        || !current.unexplained_release_ids.is_empty()
        || current
            .rows
            .iter()
            .any(|row| !row.seed.allowed || row.seed.repair.is_some())
    {
        return Err(invalid(
            "Reading migration requires review before activation",
        ));
    }
    // Start paused; no committed intermediate view of the epoch is possible.
    sqlx::query("INSERT INTO reading_owners(owner,actor,epoch,writable,sequence,checksum) VALUES(?,?,2,0,?,?)")
        .bind(owner).bind(actor).bind(current.rows.len().to_string()).bind(&current.manifest)
        .execute(&mut *tx).await?;
    for row in &current.rows {
        let released = row
            .seed
            .state
            .intent
            .gate
            .as_ref()
            .map(|g| g.at)
            .max(row.seed.state.intent.skip);
        sqlx::query("INSERT INTO reading_projection(owner,document,generation,state,heads,ticket,release_ms,private)
            VALUES(?,?,?,?,'{}',?,?,1)")
            .bind(owner).bind(&row.seed.id).bind(generation)
            .bind(serde_json::to_string(&row.seed.state)?)
            .bind(serde_json::to_string(&row.seed.ticket)?).bind(released)
            .execute(&mut *tx).await?;
        sqlx::query("INSERT INTO reading_snapshots(owner,document,generation,legacy,checksum) VALUES(?,?,?,?,?)")
            .bind(owner).bind(&row.seed.id).bind(generation).bind(row.raw_snapshot.as_bytes())
            .bind(format!("{:x}", Sha256::digest(row.raw_snapshot.as_bytes())))
            .execute(&mut *tx).await?;
    }
    sqlx::query("UPDATE reading_owners SET writable=1 WHERE owner=?")
        .bind(owner)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(current.rows.len())
}

/// Supported opt-in flow used by the native upgrade command. Nothing has
/// changed if a backup fails or if the staged plan is stale under the write lock.
pub async fn upgrade_existing_library_on_device(
    pool: &SqlitePool,
    zone: &Zone,
    now: i64,
) -> Result<usize> {
    {
        let mut conn = pool.acquire().await?;
        if !local_reading_upgrade_eligible(&mut conn).await? {
            return Err(invalid("Reading migration requires an unactivated local library"));
        }
    }
    let owner = "local-reading-v2";
    let actor = uuid::Uuid::new_v4().to_string();
    let (generation, _) = stage_with_local_backup(pool, zone, now, owner, &actor).await?;
    activate_staged_local_library(pool, owner, &generation, zone, now, &actor).await
}

/// Use SQLite's online backup API instead of rebuilding the tables with
/// VACUUM. Preserve rowids, schema, and committed WAL pages in the snapshot.
async fn copy_sqlite_snapshot(
    source: std::path::PathBuf,
    destination: std::path::PathBuf,
) -> Result<()> {
    let runtime = tokio::runtime::Handle::current();
    tokio::task::spawn_blocking(move || {
        runtime.block_on(async move {
            use libsqlite3_sys as sqlite;
            use sqlx::sqlite::SqliteConnectOptions;

            let mut source = SqliteConnection::connect_with(
                &SqliteConnectOptions::new().filename(source).read_only(true),
            )
            .await?;
            let mut destination = SqliteConnection::connect_with(
                &SqliteConnectOptions::new()
                    .filename(destination)
                    .create_if_missing(true),
            )
            .await?;
            let mut source_handle = source.lock_handle().await?;
            let mut destination_handle = destination.lock_handle().await?;
            // SAFETY: both connections are locked for the entire operation;
            // none of the raw handles or the backup can escape this block.
            // sqlite3_backup_finish must run after every successful init.
            let (step, finish) = unsafe {
                let backup = sqlite::sqlite3_backup_init(
                    destination_handle.as_raw_handle().as_ptr(),
                    c"main".as_ptr(),
                    source_handle.as_raw_handle().as_ptr(),
                    c"main".as_ptr(),
                );
                if backup.is_null() {
                    return Err(invalid(&format!(
                        "Could not create SQLite backup (code {})",
                        sqlite::sqlite3_errcode(destination_handle.as_raw_handle().as_ptr()),
                    )));
                }
                let step = sqlite::sqlite3_backup_step(backup, -1);
                let finish = sqlite::sqlite3_backup_finish(backup);
                (step, finish)
            };
            if step != sqlite::SQLITE_DONE || finish != sqlite::SQLITE_OK {
                return Err(invalid(&format!(
                    "Could not finish SQLite backup ({step}, {finish})"
                )));
            }
            drop(destination_handle);
            drop(source_handle);
            destination.close().await?;
            source.close().await?;
            Ok(())
        })
    })
    .await
    .map_err(|e| invalid(&format!("Reading backup task failed: {e}")))?
}

/// Rehearse against a verified on-device SQLite snapshot. The snapshot
/// must contain exactly the same legacy schedule as the source of the plan.
#[allow(dead_code)]
pub(super) async fn stage_with_local_backup(
    pool: &SqlitePool,
    zone: &Zone,
    captured_at: i64,
    owner: &str,
    actor: &str,
) -> Result<(String, RehearsalReport)> {
    let rehearsal = preview_legacy_schedule(pool, zone, captured_at, actor).await?;
    if rehearsal.rows.is_empty()
        || !rehearsal.unexplained_release_ids.is_empty()
        || rehearsal
            .rows
            .iter()
            .any(|row| !row.seed.allowed || row.seed.repair.is_some())
    {
        return Err(invalid(
            "Reading migration requires repair before activation",
        ));
    }
    let paths: Vec<(i64, String, String)> = sqlx::query_as("PRAGMA database_list")
        .fetch_all(pool)
        .await?;
    let main = paths
        .iter()
        .find(|(_, name, _)| name == "main")
        .map(|(_, _, path)| std::path::Path::new(path))
        .filter(|path| path.is_absolute())
        .ok_or_else(|| invalid("Reading upgrade requires an on-disk library"))?;
    let root = main
        .parent()
        .ok_or_else(|| invalid("Missing library directory"))?;
    let generation = uuid::Uuid::new_v4().to_string();
    // A local operator can use an attached drive when the system disk is
    // too small. The renderer never supplies or changes this destination.
    let override_root = std::env::var_os("PLETHORA_READING_BACKUP_DIR")
        .filter(|path| !path.is_empty())
        .map(std::path::PathBuf::from);
    let backup_root = override_root.as_deref().unwrap_or(root);
    if !backup_root.is_absolute() || !backup_root.is_dir() {
        return Err(invalid(
            "Reading backup location must be an existing absolute directory",
        ));
    }
    let backup_dir = backup_root.join(format!("reading-upgrade-backup-{generation}"));
    let mut options = std::fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        options.mode(0o700);
    }
    options
        .create(&backup_dir)
        .map_err(|e| invalid(&format!("Could not create the reading backup: {e}")))?;
    let backup = backup_dir.join("plethora.db");
    if let Err(error) = copy_sqlite_snapshot(main.to_path_buf(), backup.clone()).await {
        // The unique directory was just created here. A failed, incomplete
        // copy must not be presented as a usable backup or consume disk space.
        let _ = std::fs::remove_dir_all(&backup_dir);
        return Err(error);
    }
    // FTS5 integrity verification starts a write transaction internally,
    // even though it does not change the index. This is the private copy,
    // never the live library.
    let copied = sqlx::sqlite::SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(sqlx::sqlite::SqliteConnectOptions::new().filename(&backup))
        .await?;
    let mut integrity: Vec<String> = sqlx::query_scalar("PRAGMA quick_check")
        .fetch_all(&copied)
        .await?;
    if integrity == ["NULL value in podcast_ad_settings.boundary_snap_window_seconds"] {
        // Bundled SQLite 3.45.0 misreports an added REAL NOT NULL column
        // with a 2.5 default for the older settings row. Verify the logical
        // value, materialize it temporarily, and rerun the full check.
        // Roll back so the backup keeps the original on-disk representation.
        let mut tx = copied.begin().await?;
        let materialized = sqlx::query(
            "UPDATE podcast_ad_settings SET boundary_snap_window_seconds = boundary_snap_window_seconds
             WHERE id = 'default' AND boundary_snap_window_seconds = 2.5
               AND typeof(boundary_snap_window_seconds) = 'real'",
        )
        .execute(&mut *tx)
        .await?;
        if materialized.rows_affected() == 1 {
            integrity = sqlx::query_scalar("PRAGMA quick_check")
                .fetch_all(&mut *tx)
                .await?;
        }
        tx.rollback().await?;
    }
    if integrity != ["ok"] {
        #[cfg(test)]
        eprintln!("SQLite backup integrity result: {integrity:?}");
        return Err(invalid(
            "Reading backup failed SQLite integrity verification",
        ));
    }
    let copied_scan = preview_legacy_schedule(&copied, zone, captured_at, actor).await?;
    if copied_scan.manifest != rehearsal.manifest {
        return Err(invalid("Library changed while making the reading backup"));
    }
    copied.close().await;
    for (chunk, rows) in rehearsal.rows.chunks(256).enumerate() {
        super::reading_migration_staging::stage_chunk(
            pool,
            owner,
            &generation,
            &rehearsal.manifest,
            (chunk * 256) as i64,
            rows,
        )
        .await?;
    }
    let report =
        verify_staged_rehearsal(pool, owner, &generation, zone, captured_at, actor).await?;
    Ok((generation, report))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::algorithms::reading_continuation::migration::Repair;
    use crate::database::reading_migration_staging::{audit_staged_run, stage_chunk};

    // Backup/rehearsal test exercises the same on-disk
    // SQLite path used for a library upgrade without opening user data.
    #[tokio::test]
    async fn verified_backup_precedes_on_device_activation() {
        let dir = tempfile::tempdir().unwrap();
        let live_path = dir.path().join("local.db");
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(
                sqlx::sqlite::SqliteConnectOptions::new()
                    .filename(&live_path)
                    .create_if_missing(true),
            )
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO documents(id,title,file_path,file_type,content_hash,date_added,date_modified)
          VALUES('source','Article','/article','html','revision','2026-12-12','2026-12-12')")
            .execute(&pool).await.unwrap();
        let now = DateTime::parse_from_rfc3339("2026-12-12T12:00:00Z")
            .unwrap()
            .timestamp_millis();
        let from = now - 5 * 86_400_000;
        let zone = Zone {
            name: "UTC".into(),
            version: "test".into(),
            from,
            until: now + 365 * 86_400_000,
            offsets: vec![(from, 0)],
        };
        let (generation, staged) = stage_with_local_backup(&pool, &zone, now, "local", "device")
            .await
            .unwrap();
        assert_eq!(staged.total, 1);
        let copied = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(
                sqlx::sqlite::SqliteConnectOptions::new()
                    .filename(
                        dir.path()
                            .join(format!("reading-upgrade-backup-{generation}"))
                            .join("plethora.db"),
                    )
                    .read_only(true),
            )
            .await
            .unwrap();
        let backup_count: i64 = sqlx::query_scalar("SELECT count(*) FROM reading_owners")
            .fetch_one(&copied)
            .await
            .unwrap();
        assert_eq!(backup_count, 0);
        assert_eq!(
            activate_staged_local_library(&pool, "local", &generation, &zone, now, "device")
                .await
                .unwrap(),
            1
        );
    }

    #[tokio::test]
    async fn on_device_cutover_preserves_dates_and_privacy_and_rolls_back_a_fault() {
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO documents(id,title,file_path,file_type,content_hash,date_added,date_modified,
            next_reading_date,priority_slider,priority_explicitly_set,is_local_only)
            VALUES('article','Article','/article','html','rev1','2026-12-12','2026-12-12',
            '2026-12-14T00:00:00Z',37,1,0)")
            .execute(&pool).await.unwrap();
        let now = DateTime::parse_from_rfc3339("2026-12-12T12:00:00Z")
            .unwrap()
            .timestamp_millis();
        let from = now - 5 * 86_400_000;
        let zone = Zone {
            name: "UTC".into(),
            version: "test".into(),
            from,
            until: now + 365 * 86_400_000,
            offsets: vec![(from, 0)],
        };
        let first = preview_legacy_schedule(&pool, &zone, now, "device")
            .await
            .unwrap();
        stage_chunk(&pool, "local", "g", &first.manifest, 0, &first.rows)
            .await
            .unwrap();
        let activate = || activate_staged_local_library(&pool, "local", "g", &zone, now, "device");
        sqlx::query("UPDATE reading_migration_runs SET manifest = printf('%064d',1)")
            .execute(&pool)
            .await
            .unwrap();
        assert!(activate()
            .await
            .unwrap_err()
            .to_string()
            .contains("source or cursor changed"));
        sqlx::query("UPDATE reading_migration_runs SET manifest=?")
            .bind(&first.manifest)
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query(
            "CREATE TRIGGER test_fail_cutover BEFORE INSERT ON reading_snapshots
            BEGIN SELECT RAISE(ABORT,'cutover write interrupted'); END",
        )
        .execute(&pool)
        .await
        .unwrap();
        assert!(activate().await.is_err());
        let count: i64 = sqlx::query_scalar(
            "SELECT (SELECT count(*) FROM reading_owners) +
            (SELECT count(*) FROM reading_projection)",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(count, 0);
        sqlx::query("DROP TRIGGER test_fail_cutover")
            .execute(&pool)
            .await
            .unwrap();
        assert_eq!(activate().await.unwrap(), 1);
        let context = super::super::reading_continuation::reader_context(&pool, "article")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(context.state.priority, 37);
        assert_eq!(context.revision, "rev1");
        let date: String =
            sqlx::query_scalar("SELECT next_reading_date FROM documents WHERE id='article'")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(date, "2026-12-14T00:00:00Z");
        let privacy: (bool, bool) = sqlx::query_as(
            "SELECT d.is_local_only,p.private FROM documents d
            JOIN reading_projection p ON p.document=d.id WHERE d.id='article'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(privacy, (false, true));
        assert!(activate().await.is_err());
    }

    #[tokio::test]
    async fn real_legacy_source_is_read_only_and_staging_replays_identically() {
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO documents (id,title,file_path,file_type,content,date_added,date_modified,next_reading_date,reading_count,is_dismissed) VALUES
          ('c','secret-title','secret-path','pdf','secret-body','2026-11-01','2026-11-01','2026-12-12T10:00:00-05:00',0,0),
          ('a','secret-title','secret-path','pdf','secret-body','2026-11-01','2026-11-01',NULL,0,0),
          ('b','secret-title','secret-path','pdf','secret-body','2026-11-01','2026-11-01',NULL,1,0),
          ('d','secret-title','secret-path','pdf','secret-body','2026-11-01','2026-11-01','2026-12-13T01:00:00+14:00',0,0),
          ('e','secret-title','secret-path','pdf','secret-body','2026-11-01','2026-11-01',NULL,0,1)")
            .execute(&pool).await.unwrap();
        let now = DateTime::parse_from_rfc3339("2026-12-12T12:00:00Z")
            .unwrap()
            .timestamp_millis();
        let from = now - 5 * 86_400_000;
        let zone = Zone {
            name: "UTC".into(),
            version: "fixture".into(),
            from,
            until: now + 5 * 86_400_000,
            offsets: vec![(from, 0)],
        };
        let first = preview_legacy_schedule(&pool, &zone, now, "seed")
            .await
            .unwrap();
        assert_eq!(first.before_eligible_ids, ["a", "b", "c"]);
        assert_eq!(first.unexplained_release_ids, ["d"]);
        assert_eq!(
            first.rows[1].seed.repair,
            Some(Repair::MissingDateAfterScheduling)
        );
        assert!(first
            .rows
            .iter()
            .all(|row| !row.raw_snapshot.contains("secret-")));
        assert!(first.rows[4].seed.state.dismissed);
        assert_eq!(
            serde_json::to_value(first.report()).unwrap(),
            serde_json::json!({
                "total": 5, "readyBefore": 3, "readyAfter": 2,
                "unexplainedReleases": 1,
                "repairRows": [{ "id": "b", "reason": "missingDateAfterScheduling" }]
            })
        );
        stage_chunk(
            &pool,
            "local",
            "candidate-a",
            &first.manifest,
            0,
            &first.rows[..2],
        )
        .await
        .unwrap();
        let second = preview_legacy_schedule(&pool, &zone, now, "seed")
            .await
            .unwrap();
        assert_eq!(first.manifest, second.manifest);
        stage_chunk(
            &pool,
            "local",
            "candidate-a",
            &second.manifest,
            2,
            &second.rows[2..],
        )
        .await
        .unwrap();
        stage_chunk(
            &pool,
            "local",
            "candidate-b",
            &second.manifest,
            0,
            &second.rows,
        )
        .await
        .unwrap();
        assert_eq!(
            audit_staged_run(&pool, "local", "candidate-a")
                .await
                .unwrap(),
            audit_staged_run(&pool, "local", "candidate-b")
                .await
                .unwrap()
        );
        let active: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM reading_owners")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(active, 0);
        assert_eq!(
            verify_staged_rehearsal(&pool, "local", "candidate-a", &zone, now, "seed")
                .await
                .unwrap(),
            RehearsalReport {
                total: 5,
                repair_ids: vec!["b".into()],
                unexplained_release_ids: vec!["d".into()]
            }
        );
        sqlx::query("UPDATE reading_migration_rows SET raw_sha256='wrong' WHERE generation='candidate-b' AND ordinal=1")
            .execute(&pool).await.unwrap();
        assert!(
            verify_staged_rehearsal(&pool, "local", "candidate-b", &zone, now, "seed")
                .await
                .is_err()
        );
        sqlx::query("UPDATE documents SET next_reading_date='2027-01-01' WHERE id='a'")
            .execute(&pool)
            .await
            .unwrap();
        let changed = preview_legacy_schedule(&pool, &zone, now, "seed")
            .await
            .unwrap();
        assert_ne!(changed.manifest, first.manifest);
        assert!(
            verify_staged_rehearsal(&pool, "local", "candidate-a", &zone, now, "seed")
                .await
                .is_err()
        );
        assert!(stage_chunk(
            &pool,
            "local",
            "candidate-a",
            &changed.manifest,
            0,
            &changed.rows
        )
        .await
        .is_err());
    }
}
