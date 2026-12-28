//! Admission of documents added after a library was upgraded.
//!
//! The upgrade seeds one projection per document that exists at that moment.
//! Documents imported later have none, so the scheduler must admit them before
//! it can offer decisions. Admission waits until a document is first used (or
//! the next launch): importers create a row and then fill in its priority and
//! date, and the legacy fence rejects those writes once a projection exists.
use super::reading_continuation::increment;
use super::reading_legacy_source::{legacy_document, SCHEDULE_COLUMNS};
use crate::algorithms::reading_continuation::{
    calendar::{Calendar, Zone},
    migration::{stage, Repair},
    Key,
};
use crate::error::{PlethoraError, Result};
use sqlx::SqlitePool;

const MISSING: &str = "NOT EXISTS (
    SELECT 1 FROM reading_projection p JOIN reading_owners o ON o.owner = p.owner
    WHERE p.document = documents.id AND p.deleted = 0 AND o.epoch = 2
)";

/// Stored dates are UTC instants, and no renderer calendar is available here.
fn utc() -> Zone {
    const FIRST: i64 = -62_135_596_800_000;
    Zone {
        name: "UTC".into(),
        version: "admission".into(),
        from: FIRST,
        until: 253_402_300_800_000,
        offsets: vec![(FIRST, 0)],
    }
}

/// Admit one document if an upgraded library does not schedule it yet.
/// The common case is a single read and takes no write lock.
pub async fn admit_if_missing(pool: &SqlitePool, document: &str) -> Result<()> {
    let missing: bool = sqlx::query_scalar(&format!(
        "SELECT EXISTS(SELECT 1 FROM reading_owners WHERE epoch = 2 AND writable = 1)
         AND EXISTS(SELECT 1 FROM documents WHERE id = ? AND {MISSING})"
    ))
    .bind(document)
    .fetch_one(pool)
    .await?;
    if missing {
        admit(pool, Some(document)).await?;
    }
    Ok(())
}

/// Admit every document an upgraded library does not schedule yet. Never
/// upgrades a library: without an active, writable owner this does nothing.
pub async fn admit_all_missing(pool: &SqlitePool) -> Result<usize> {
    admit(pool, None).await
}

async fn admit(pool: &SqlitePool, document: Option<&str>) -> Result<usize> {
    let mut tx = super::connection::begin_write(pool).await?;
    let owner: Option<(String, String, String, String)> = sqlx::query_as(
        "SELECT owner,actor,clock,sequence FROM reading_owners
         WHERE epoch=2 AND writable=1 ORDER BY rowid LIMIT 1",
    )
    .fetch_optional(&mut *tx)
    .await?;
    let Some((owner, actor, mut clock, mut sequence)) = owner else {
        return Ok(0);
    };
    // Recheck under the write lock, so concurrent opens admit a document once.
    let rows = sqlx::query(&format!(
        "SELECT {SCHEDULE_COLUMNS} FROM documents
         WHERE (?1 IS NULL OR id = ?1) AND {MISSING} ORDER BY id COLLATE BINARY"
    ))
    .bind(document)
    .fetch_all(&mut *tx)
    .await?;
    let inputs = rows.iter().map(legacy_document).collect::<Result<Vec<_>>>()?;
    let invalid = |reason: &str| PlethoraError::InvalidInput(reason.into());
    let zone = utc();
    let calendar =
        Calendar::new(chrono::Utc::now().timestamp_millis(), &zone).map_err(invalid)?;
    let mut admitted = 0;
    for seed in stage(&inputs, &calendar, &actor).map_err(invalid)? {
        match seed.repair {
            // The queue already treats a missing date as available now.
            None | Some(Repair::MissingDateAfterScheduling) => {}
            Some(reason) => {
                log::warn!("Reading admission skipped {}: {reason:?}", seed.id);
                continue;
            }
        }
        // A fresh ticket sorts after every existing one, so an import cannot
        // jump ahead of documents that are already waiting.
        let ticket = Key(increment(clock)?, actor.clone(), increment(sequence)?);
        clock = ticket.0.to_string();
        sequence = ticket.2.to_string();
        sqlx::query(
            "INSERT INTO reading_projection(owner,document,generation,state,heads,ticket,release_ms,private)
             VALUES(?,?,?,?,'{}',?,?,1)",
        )
        .bind(&owner)
        .bind(&seed.id)
        .bind(uuid::Uuid::new_v4().to_string())
        .bind(serde_json::to_string(&seed.state)?)
        .bind(serde_json::to_string(&ticket)?)
        .bind(seed.state.intent.gate.as_ref().map(|gate| gate.at))
        .execute(&mut *tx)
        .await?;
        admitted += 1;
    }
    if admitted > 0 {
        sqlx::query("UPDATE reading_owners SET clock=?,sequence=? WHERE owner=?")
            .bind(clock)
            .bind(sequence)
            .bind(&owner)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(admitted)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::algorithms::reading_continuation::{Flag, State};
    use crate::database::reading_continuation::{reader_context, submit_flag_if_managed};
    use crate::database::Repository;
    use crate::models::{Document, FileType};
    use sqlx::sqlite::SqlitePoolOptions;

    async fn pool() -> SqlitePool {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        pool
    }

    /// An upgraded library: one scheduled document and a used clock.
    async fn upgraded() -> SqlitePool {
        let pool = pool().await;
        insert(&pool, "old", "NULL", 0).await;
        sqlx::query("INSERT INTO reading_owners(owner,actor,epoch,writable,clock,sequence) VALUES('local','device',2,1,'10','12')")
            .execute(&pool).await.unwrap();
        sqlx::query("INSERT INTO reading_projection(owner,document,generation,state,heads,ticket) VALUES('local','old','g',?,'{}','[\"9\",\"device\",\"11\"]')")
            .bind(serde_json::to_string(&State::default()).unwrap())
            .execute(&pool).await.unwrap();
        pool
    }

    async fn insert(pool: &SqlitePool, id: &str, date: &str, dismissed: i64) {
        sqlx::query(&format!(
            "INSERT INTO documents(id,title,file_path,file_type,content_hash,date_added,date_modified,next_reading_date,is_dismissed)
             VALUES('{id}','t','/{id}','pdf','rev','2026-12-28','2026-12-28',{date},{dismissed})"
        ))
        .execute(pool).await.unwrap();
    }

    async fn ticket(pool: &SqlitePool, id: &str) -> Key {
        let raw: String =
            sqlx::query_scalar("SELECT ticket FROM reading_projection WHERE document=?")
                .bind(id)
                .fetch_one(pool)
                .await
                .unwrap();
        serde_json::from_str(&raw).unwrap()
    }

    async fn projections(pool: &SqlitePool) -> i64 {
        sqlx::query_scalar("SELECT count(*) FROM reading_projection")
            .fetch_one(pool)
            .await
            .unwrap()
    }

    #[tokio::test]
    async fn document_imported_after_upgrade_can_be_read_and_keeps_import_edits() {
        let pool = upgraded().await;
        let repo = Repository::new(pool.clone());
        let doc = repo
            .create_document(&Document::new("New".into(), "/new.pdf".into(), FileType::Pdf))
            .await
            .unwrap();
        // Importers set the priority in a second write, before the first open.
        repo.update_document_priority(&doc.id, 4, 80, 80.0)
            .await
            .unwrap();

        let context = reader_context(&pool, &doc.id).await.unwrap().unwrap();
        assert_eq!(context.owner, "local");
        assert_eq!(context.state.priority, 80);
        assert!(context.state.intent.gate.is_none());

        assert_eq!(ticket(&pool, &doc.id).await, Key(11, "device".into(), 13));
        assert!(ticket(&pool, &doc.id).await > ticket(&pool, "old").await);
        let counters: (String, String) =
            sqlx::query_as("SELECT clock,sequence FROM reading_owners")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(counters, ("11".into(), "13".into()));

        // Opening it again neither duplicates it nor changes its generation.
        let again = reader_context(&pool, &doc.id).await.unwrap().unwrap();
        assert_eq!(again.generation, context.generation);
        assert_eq!(projections(&pool).await, 2);
    }

    #[tokio::test]
    async fn unopened_document_can_be_dismissed_after_upgrade() {
        let pool = upgraded().await;
        insert(&pool, "new", "NULL", 0).await;
        let result = submit_flag_if_managed(&pool, "new", Flag::Dismissed, true)
            .await
            .unwrap()
            .expect("admitted document is managed");
        assert!(result.after.dismissed);
    }

    #[tokio::test]
    async fn backfill_preserves_dates_and_flags_and_skips_unreadable_dates() {
        let pool = upgraded().await;
        insert(&pool, "a", "'2030-01-02T03:04:05Z'", 0).await;
        insert(&pool, "b", "NULL", 1).await;
        insert(&pool, "c", "'not a date'", 0).await;

        assert_eq!(admit_all_missing(&pool).await.unwrap(), 2);
        assert_eq!(admit_all_missing(&pool).await.unwrap(), 0);

        let a = reader_context(&pool, "a").await.unwrap().unwrap();
        let gate = a.state.intent.gate.unwrap();
        assert_eq!((gate.day.as_str(), gate.at), ("2030-01-02", 1_893_553_445_000));
        let b = reader_context(&pool, "b").await.unwrap().unwrap();
        assert!(b.state.dismissed);
        assert!(reader_context(&pool, "c").await.is_err());
        assert!(ticket(&pool, "a").await < ticket(&pool, "b").await);
    }

    #[tokio::test]
    async fn libraries_without_an_active_writable_owner_are_untouched() {
        let legacy = pool().await;
        insert(&legacy, "doc", "NULL", 0).await;
        assert_eq!(admit_all_missing(&legacy).await.unwrap(), 0);
        assert!(reader_context(&legacy, "doc").await.unwrap().is_none());

        let paused = upgraded().await;
        insert(&paused, "new", "NULL", 0).await;
        sqlx::query("UPDATE reading_owners SET writable=0")
            .execute(&paused)
            .await
            .unwrap();
        assert_eq!(admit_all_missing(&paused).await.unwrap(), 0);
        assert!(reader_context(&paused, "new").await.is_err());
        assert_eq!(projections(&paused).await, 1);
    }
}
