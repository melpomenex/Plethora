//! Durable, resumable staging only. This module cannot activate a generation.
use crate::algorithms::reading_continuation::migration::Seed;
use crate::error::{PlethoraError, Result};
use sha2::{Digest, Sha256};
use sqlx::SqlitePool;

#[derive(Debug, PartialEq, Eq)]
pub struct StagedAudit {
    pub total_rows: usize,
    pub eligible_ids: Vec<String>,
    pub repair_count: usize,
    pub digest: Vec<(i64, String, String, String)>,
}

pub async fn audit_staged_run(
    pool: &SqlitePool,
    owner: &str,
    generation: &str,
) -> Result<StagedAudit> {
    let rows: Vec<(i64, String, String, String)> = sqlx::query_as(
        "SELECT ordinal,document,raw_sha256,seed FROM reading_migration_rows WHERE owner=? AND generation=? ORDER BY ordinal ASC",
    )
    .bind(owner)
    .bind(generation)
    .fetch_all(pool)
    .await?;
    let mut eligible_ids = Vec::new();
    let mut repair_count = 0;
    for (_, _, _, seed_json) in &rows {
        let seed: Seed = serde_json::from_str(seed_json)?;
        if seed.repair.is_some() {
            repair_count += 1;
        }
        if seed.eligible {
            eligible_ids.push(seed.id);
        }
    }
    Ok(StagedAudit {
        total_rows: rows.len(),
        eligible_ids,
        repair_count,
        digest: rows,
    })
}

pub struct StagedRow {
    pub seed: Seed,
    /// Exact legacy bytes captured by the source adapter, not re-encoded Seed data.
    pub raw_snapshot: String,
}

fn invalid(reason: &str) -> PlethoraError {
    PlethoraError::InvalidInput(reason.into())
}

fn checksum(raw: &str) -> String {
    format!("{:x}", Sha256::digest(raw.as_bytes()))
}

pub async fn stage_chunk(
    pool: &SqlitePool,
    owner: &str,
    generation: &str,
    manifest: &str,
    start: i64,
    rows: &[StagedRow],
) -> Result<i64> {
    if owner.is_empty()
        || generation.is_empty()
        || manifest.len() != 64
        || !manifest
            .bytes()
            .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
        || start < 0
        || rows.is_empty()
        || rows.len() > 256
    {
        return Err(invalid("Invalid migration chunk"));
    }
    let end = start
        .checked_add(rows.len() as i64)
        .ok_or_else(|| invalid("Migration cursor exhausted"))?;
    for (i, row) in rows.iter().enumerate() {
        if row.seed.id.is_empty()
            || row.seed.ticket.0 != 0
            || row.seed.ticket.1.is_empty()
            || row.seed.ticket.2 != (start + i as i64 + 1) as u64
            || row.raw_snapshot.is_empty()
        {
            return Err(invalid("Invalid staged row identity"));
        }
    }
    let mut tx = super::connection::begin_write(pool).await?;
    let epoch: Option<i64> = sqlx::query_scalar("SELECT epoch FROM reading_owners WHERE owner=?")
        .bind(owner)
        .fetch_optional(&mut *tx)
        .await?;
    if epoch.is_some_and(|epoch| epoch != 1) {
        return Err(invalid("Cannot stage for an active owner"));
    }
    sqlx::query(
        "INSERT OR IGNORE INTO reading_migration_runs(owner,generation,manifest) VALUES(?,?,?)",
    )
    .bind(owner)
    .bind(generation)
    .bind(manifest)
    .execute(&mut *tx)
    .await?;
    let (expected_manifest, cursor): (String, i64) = sqlx::query_as(
        "SELECT manifest,cursor FROM reading_migration_runs WHERE owner=? AND generation=?",
    )
    .bind(owner)
    .bind(generation)
    .fetch_one(&mut *tx)
    .await?;
    if expected_manifest != manifest || start > cursor || (start < cursor && end > cursor) {
        return Err(invalid("Migration snapshot or checkpoint changed"));
    }

    for (i, row) in rows.iter().enumerate() {
        let ordinal = start + i as i64 + 1;
        let digest = checksum(&row.raw_snapshot);
        let seed = serde_json::to_string(&row.seed)?;
        if end <= cursor {
            let old: Option<(String, String, String, String)> = sqlx::query_as(
                "SELECT document,raw_snapshot,raw_sha256,seed FROM reading_migration_rows WHERE owner=? AND generation=? AND ordinal=?"
            ).bind(owner).bind(generation).bind(ordinal).fetch_optional(&mut *tx).await?;
            if old != Some((row.seed.id.clone(), row.raw_snapshot.clone(), digest, seed)) {
                return Err(invalid("Migration replay differed"));
            }
        } else {
            sqlx::query("INSERT INTO reading_migration_rows(owner,generation,ordinal,document,raw_snapshot,raw_sha256,seed) VALUES(?,?,?,?,?,?,?)")
                .bind(owner).bind(generation).bind(ordinal).bind(&row.seed.id)
                .bind(&row.raw_snapshot).bind(digest).bind(seed).execute(&mut *tx).await?;
        }
    }
    if end > cursor {
        sqlx::query("UPDATE reading_migration_runs SET cursor=? WHERE owner=? AND generation=?")
            .bind(end)
            .bind(owner)
            .bind(generation)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(cursor.max(end))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::algorithms::reading_continuation::{Key, State};
    use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};

    fn row(id: &str, ordinal: u64, snapshot: &str) -> StagedRow {
        StagedRow {
            raw_snapshot: snapshot.into(),
            seed: Seed {
                id: id.into(),
                raw_date: None,
                state: State::default(),
                ticket: Key(0, "seed".into(), ordinal),
                allowed: true,
                repair: None,
                eligible: true,
            },
        }
    }

    #[tokio::test]
    async fn isolated_stage_restarts_and_rejects_partial_or_stale_replay() {
        let dir = tempfile::tempdir().unwrap();
        let options = SqliteConnectOptions::new()
            .filename(dir.path().join("migration.db"))
            .create_if_missing(true);
        let open = || {
            SqlitePoolOptions::new()
                .max_connections(1)
                .connect_with(options.clone())
        };
        let pool = open().await.unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        let manifest = "a".repeat(64);
        let first = row("a", 1, "{\"raw\":null}");
        assert_eq!(
            stage_chunk(&pool, "owner", "g", &manifest, 0, &[first])
                .await
                .unwrap(),
            1
        );
        // The unique document failure occurs after the first INSERT; neither
        // row nor cursor may survive.
        assert!(stage_chunk(
            &pool,
            "owner",
            "g",
            &manifest,
            1,
            &[row("b", 2, "{}"), row("a", 3, "{}")]
        )
        .await
        .is_err());
        pool.close().await;
        let pool = open().await.unwrap();
        assert!(
            stage_chunk(&pool, "owner", "g", &manifest, 0, &[row("a", 1, "{}")])
                .await
                .is_err()
        );
        assert_eq!(
            stage_chunk(
                &pool,
                "owner",
                "g",
                &manifest,
                0,
                &[row("a", 1, "{\"raw\":null}")]
            )
            .await
            .unwrap(),
            1
        );
        assert_eq!(
            stage_chunk(
                &pool,
                "owner",
                "g",
                &manifest,
                1,
                &[row("b", 2, "{}"), row("c", 3, "{}")]
            )
            .await
            .unwrap(),
            3
        );
        let raw: (String, String) = sqlx::query_as(
            "SELECT raw_snapshot,raw_sha256 FROM reading_migration_rows WHERE ordinal=1",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(raw, ("{\"raw\":null}".into(), checksum("{\"raw\":null}")));
        let active: (i64, i64) = sqlx::query_as("SELECT (SELECT COUNT(*) FROM reading_projection),(SELECT COUNT(*) FROM reading_owners)").fetch_one(&pool).await.unwrap();
        assert_eq!(active, (0, 0));
    }

    #[tokio::test]
    async fn mixed_legacy_interrupted_replay_and_second_migration_match() {
        let dir = tempfile::tempdir().unwrap();
        let options = SqliteConnectOptions::new()
            .filename(dir.path().join("parity.db"))
            .create_if_missing(true);
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        let manifest = "b".repeat(64);
        let mut r2 = row("b", 2, "{\"raw\":\"2026-02-30\"}");
        r2.seed.repair = Some(crate::algorithms::reading_continuation::migration::Repair::MalformedDate);
        r2.seed.eligible = false;
        let rows = vec![row("a", 1, "{\"raw\":null}"), r2, row("c", 3, "{\"raw\":\"2026-12-12\"}")];

        // Interrupted after first chunk, resumed, then replayed.
        assert_eq!(stage_chunk(&pool, "owner", "g1", &manifest, 0, &rows[..1]).await.unwrap(), 1);
        assert_eq!(stage_chunk(&pool, "owner", "g1", &manifest, 1, &rows[1..]).await.unwrap(), 3);
        assert_eq!(stage_chunk(&pool, "owner", "g1", &manifest, 0, &rows[..1]).await.unwrap(), 3);

        // Second migration run on a fresh generation.
        assert_eq!(stage_chunk(&pool, "owner", "g2", &manifest, 0, &rows).await.unwrap(), 3);

        let a1 = audit_staged_run(&pool, "owner", "g1").await.unwrap();
        let a2 = audit_staged_run(&pool, "owner", "g2").await.unwrap();
        assert_eq!(a1, a2);
        assert_eq!(a1.eligible_ids, vec!["a", "c"]);
        assert_eq!(a1.repair_count, 1);
    }
}
