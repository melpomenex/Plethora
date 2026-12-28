//! Staged local decision journal. There is deliberately no command to flip
//! the owner epoch here. A validated migration must establish the generation.
use crate::algorithms::reading_continuation::{
    calendar::{Calendar, Zone},
    Action, Flag, Key, Receipt, State,
};
use crate::error::{PlethoraError, Result};
use crate::models::position::DocumentPosition;
use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use std::collections::BTreeMap;

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Command {
    pub version: u8,
    pub owner: String,
    pub document: String,
    pub generation: String,
    pub request: String,
    pub expected: Vec<Key>,
    pub now: i64,
    pub zone: Zone,
    pub mutation: Mutation,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checkpoint: Option<Checkpoint>,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Checkpoint {
    pub revision: String,
    pub expected_request: Option<String>,
    pub position: DocumentPosition,
}
#[derive(Deserialize, Serialize)]
pub enum Mutation {
    Decide(Action),
    Undo(String),
}
#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Committed {
    pub key: Key,
    pub before: State,
    pub after: State,
}
fn register(a: &Action) -> &'static str {
    match a {
        Action::Flag(f, _) => match f {
            Flag::Done => "done",
            Flag::Dismissed => "dismissed",
            Flag::Suspended => "suspended",
            Flag::Archived => "archived",
            Flag::Removed => "removed",
        },
        Action::Priority(_) => "priority",
        _ => "intent",
    }
}
fn invalid(reason: &str) -> PlethoraError {
    PlethoraError::InvalidInput(reason.into())
}
pub(super) fn increment(value: String) -> Result<u64> {
    value
        .parse::<u64>()
        .ok()
        .filter(|n| n.to_string() == value)
        .and_then(|n| n.checked_add(1))
        .ok_or_else(|| {
            invalid("Invalid or exhausted counter. Export and repair before continuing.")
        })
}

pub async fn submit(pool: &SqlitePool, owner: &str, cmd: &Command) -> Result<Committed> {
    if cmd.version != 2
        || owner != cmd.owner
        || [owner, &cmd.document, &cmd.generation, &cmd.request]
            .iter()
            .any(|s| s.is_empty())
    {
        return Err(invalid("Invalid command identity"));
    }
    if cmd.checkpoint.is_some()
        && !matches!(
            &cmd.mutation,
            Mutation::Decide(
                Action::Continue | Action::Pick(_) | Action::Skip | Action::Flag(Flag::Done, true)
            )
        )
    {
        return Err(invalid("This action cannot change the reading position"));
    }
    let bytes = serde_json::to_string(cmd)?;
    let mut tx = super::connection::begin_write(pool).await?;
    let existing = sqlx::query_as::<_, (String, String)>(
        "SELECT command,result FROM reading_receipts WHERE owner=? AND request=?",
    )
    .bind(owner)
    .bind(&cmd.request)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some((original, result)) = existing {
        if original != bytes {
            return Err(invalid("Request ID already used"));
        }
        let receipt = serde_json::from_str(&result)?;
        tx.commit().await?;
        return Ok(receipt);
    }
    let row=sqlx::query("SELECT o.actor,o.clock,o.sequence,p.state,p.heads,p.private,d.is_local_only,d.content_hash,d.content_updated_at FROM reading_owners o
 JOIN reading_projection p ON p.owner=o.owner JOIN documents d ON d.id=p.document
 WHERE o.owner=? AND o.epoch=2 AND o.writable=1 AND p.document=? AND p.generation=? AND p.deleted=0")
 .bind(owner).bind(&cmd.document).bind(&cmd.generation).fetch_optional(&mut *tx).await?.ok_or_else(||invalid("Inactive generation or reading upgrade required"))?;
    let key = Key(
        increment(row.try_get("clock")?)?,
        row.try_get("actor")?,
        increment(row.try_get("sequence")?)?,
    );
    let before: State = serde_json::from_str(row.try_get("state")?)?;
    let mut heads: BTreeMap<String, Vec<Key>> = serde_json::from_str(row.try_get("heads")?)?;
    let calendar = Calendar::new(cmd.now, &cmd.zone).map_err(invalid)?;
    let (field, after) = match &cmd.mutation {
        Mutation::Decide(a) => (
            register(a),
            before.decide(a, &calendar, key.clone()).map_err(invalid)?,
        ),
        Mutation::Undo(target) => {
            let (original, result) = sqlx::query_as::<_, (String, String)>(
                "SELECT command,result FROM reading_receipts WHERE owner=? AND request=?",
            )
            .bind(owner)
            .bind(target)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(|| invalid("Missing receipt"))?;
            let old: Command = serde_json::from_str(&original)?;
            let old_result: Committed = serde_json::from_str(&result)?;
            if old.document != cmd.document || old.owner != cmd.owner {
                return Err(invalid("Wrong undo target"));
            }
            let Mutation::Decide(action) = old.mutation else {
                return Err(invalid("Cannot undo compensation"));
            };
            let field = register(&action);
            let receipt = Receipt {
                generation: old.generation,
                action,
                key: old_result.key,
                before: old_result.before,
            };
            (
                field,
                before
                    .compensate(&receipt, &cmd.generation, &cmd.expected)
                    .map_err(invalid)?,
            )
        }
    };
    if heads.get(field).map(Vec::as_slice).unwrap_or_default() != cmd.expected {
        return Err(invalid("Stale reading decision"));
    }
    let released = after
        .intent
        .gate
        .as_ref()
        .map(|g| g.at)
        .max(after.intent.skip);
    if let Some(cp) = &cmd.checkpoint {
        let hash: Option<String> = row.try_get("content_hash")?;
        let updated: Option<String> = row.try_get("content_updated_at")?;
        let revision = hash.filter(|s| !s.is_empty()).or(updated);
        if cp.revision.is_empty() || revision.as_deref() != Some(cp.revision.as_str()) {
            return Err(invalid("Reading source changed before saving the position"));
        }
        let bounded_offset = |value: &Option<f32>| value.map_or(true, |n| (0.0..=1.0).contains(&n));
        let valid = match &cp.position {
            DocumentPosition::Page { page, offset } => *page > 0 && bounded_offset(offset),
            DocumentPosition::Scroll {
                percent,
                element_id,
            } => {
                (0.0..=100.0).contains(percent)
                    && element_id
                        .as_ref()
                        .map_or(true, |id| !id.is_empty() && id.len() <= 4096)
            }
            DocumentPosition::Cfi { cfi, offset } => {
                !cfi.is_empty() && cfi.len() <= 8192 && bounded_offset(offset)
            }
            DocumentPosition::Time {
                seconds,
                total_duration,
            } => total_duration.map_or(true, |duration| duration > 0 && *seconds <= duration),
        };
        if !valid {
            return Err(invalid("Invalid reading position"));
        }
        let current: Option<String> = sqlx::query_scalar(
            "SELECT request FROM reading_checkpoints WHERE owner=? AND document=? AND generation=?",
        )
        .bind(owner)
        .bind(&cmd.document)
        .bind(&cmd.generation)
        .fetch_optional(&mut *tx)
        .await?;
        if current != cp.expected_request {
            return Err(invalid("Reading position changed before saving"));
        }
        sqlx::query("INSERT INTO reading_checkpoints(owner,document,generation,request,revision,position) VALUES(?,?,?,?,?,?)
            ON CONFLICT(owner,document,generation) DO UPDATE SET request=excluded.request,revision=excluded.revision,position=excluded.position")
            .bind(owner).bind(&cmd.document).bind(&cmd.generation).bind(&cmd.request)
            .bind(&cp.revision).bind(serde_json::to_string(&cp.position)?).execute(&mut *tx).await?;
    }
    let result = Committed { key, before, after };
    let encoded = serde_json::to_string(&result)?;
    // The checkpoint is local. Do not enqueue format anchors or paths in a
    // schedule operation. Position replication has a separate ownership path.
    let mut wire_command = serde_json::to_value(cmd)?;
    if let Some(object) = wire_command.as_object_mut() {
        object.remove("checkpoint");
    }
    let payload = serde_json::json!({"command":wire_command,"receipt":&result,"observed":&heads});
    heads.insert(field.into(), vec![result.key.clone()]);
    sqlx::query("UPDATE reading_owners SET clock=?,sequence=? WHERE owner=?")
        .bind(result.key.0.to_string())
        .bind(result.key.2.to_string())
        .bind(owner)
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE reading_projection SET state=?,heads=?,release_ms=? WHERE owner=? AND document=? AND generation=?")
 .bind(serde_json::to_string(&result.after)?).bind(serde_json::to_string(&heads)?).bind(released).bind(owner).bind(&cmd.document).bind(&cmd.generation).execute(&mut *tx).await?;
    let private = row.try_get::<bool, _>("private")? || row.try_get::<bool, _>("is_local_only")?;
    sqlx::query("INSERT INTO reading_operations(owner,actor,sequence,document,generation,payload,pending,queued) VALUES(?,?,?,?,?,?,0,?)")
 .bind(owner).bind(&result.key.1).bind(result.key.2.to_string()).bind(&cmd.document).bind(&cmd.generation).bind(payload.to_string()).bind(!private).execute(&mut *tx).await?;
    sqlx::query("INSERT INTO reading_receipts(owner,request,command,result) VALUES(?,?,?,?)")
        .bind(owner)
        .bind(&cmd.request)
        .bind(bytes)
        .bind(encoded)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
    #[tokio::test]
    async fn missing_reading_projection_does_not_offer_legacy_controls_after_upgrade() {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        assert!(reader_context(&pool, "absent").await.unwrap().is_none());
        sqlx::query("INSERT INTO reading_owners(owner, actor, epoch) VALUES('fixture-owner', 'fixture-device', 2)")
            .execute(&pool)
            .await
            .unwrap();
        match reader_context(&pool, "absent").await {
            Err(error) => assert!(error.to_string().contains("Reading schedule is unavailable")),
            Ok(_) => panic!("upgraded profiles must not fall back to legacy controls"),
        }
    }

    #[tokio::test]
    async fn reading_continuation_atomic_restart() {
        let dir = tempfile::tempdir().unwrap();
        let options = SqliteConnectOptions::new()
            .filename(dir.path().join("journal.db"))
            .create_if_missing(true);
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(options.clone())
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO documents(id,title,file_path,file_type,date_added,date_modified,content_hash) VALUES ('doc','book','/private','pdf','2026-01-01','2026-01-01','revision-1')").execute(&pool).await.unwrap();
        sqlx::query("INSERT INTO reading_owners(owner,actor) VALUES('user','device')")
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO reading_projection(owner,document,generation,state,heads,ticket) VALUES('user','doc','gen',?,'{}','[\"0\",\"seed\",\"1\"]')").bind(serde_json::to_string(&State::default()).unwrap()).execute(&pool).await.unwrap();
        let mut cmd = Command {
            version: 2,
            owner: "user".into(),
            document: "doc".into(),
            generation: "gen".into(),
            request: "one".into(),
            expected: vec![],
            now: 0,
            zone: Zone {
                name: "UTC".into(),
                version: "test".into(),
                from: -86400000,
                until: 864000000,
                offsets: vec![(-86400000, 0)],
            },
            mutation: Mutation::Decide(Action::Continue),
            checkpoint: Some(Checkpoint {
                revision: "revision-1".into(),
                expected_request: None,
                position: DocumentPosition::Page {
                    page: 3,
                    offset: None,
                },
            }),
        };
        assert!(submit(&pool, "user", &cmd).await.is_err());
        sqlx::query("UPDATE reading_owners SET epoch=2,writable=1")
            .execute(&pool)
            .await
            .unwrap();
        let error = sqlx::query("UPDATE documents SET next_reading_date='2026-12-15', title='must roll back' WHERE id='doc'")
            .execute(&pool).await.unwrap_err();
        assert!(error.to_string().contains("Legacy scheduling is blocked"));
        let row: (String, Option<String>) =
            sqlx::query_as("SELECT title,next_reading_date FROM documents WHERE id='doc'")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(row, ("book".into(), None));
        sqlx::query("UPDATE documents SET title='ordinary metadata edit' WHERE id='doc'")
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query("CREATE TRIGGER fail_receipt BEFORE INSERT ON reading_receipts BEGIN SELECT RAISE(ABORT,'fault'); END").execute(&pool).await.unwrap();
        assert!(submit(&pool, "user", &cmd).await.is_err());
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM reading_checkpoints")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count, 0);
        sqlx::query("DROP TRIGGER fail_receipt")
            .execute(&pool)
            .await
            .unwrap();
        let first = submit(&pool, "user", &cmd).await.unwrap();
        assert_eq!(first.key.2, 1);
        assert_eq!(first.before, State::default());
        pool.close().await;
        let pool = SqlitePoolOptions::new()
            .connect_with(options)
            .await
            .unwrap();
        assert_eq!(submit(&pool, "user", &cmd).await.unwrap(), first);
        let position: String =
            sqlx::query_scalar("SELECT position FROM reading_checkpoints WHERE request='one'")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(
            serde_json::from_str::<DocumentPosition>(&position).unwrap(),
            DocumentPosition::Page {
                page: 3,
                offset: None
            }
        );
        let wire: String =
            sqlx::query_scalar("SELECT payload FROM reading_operations WHERE sequence='1'")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert!(
            serde_json::from_str::<serde_json::Value>(&wire).unwrap()["command"]
                .get("checkpoint")
                .is_none()
        );
        cmd.checkpoint = None;
        cmd.mutation = Mutation::Decide(Action::Priority(0));
        assert!(submit(&pool, "user", &cmd).await.is_err());
        cmd.request = "two".into();
        submit(&pool, "user", &cmd).await.unwrap();
        cmd.request = "undo".into();
        cmd.mutation = Mutation::Undo("one".into());
        cmd.expected = vec![first.key.clone()];
        let restored = submit(&pool, "user", &cmd).await.unwrap();
        assert_eq!(
            restored.after,
            State {
                priority: 0,
                ..State::default()
            }
        );
        cmd.request = "stale".into();
        assert!(submit(&pool, "user", &cmd).await.is_err());
        // Concurrent multiple heads on expected are rejected, while ticket/presentations stay intact.
        cmd.request = "concurrent".into();
        cmd.expected = vec![first.key.clone(), restored.key.clone()];
        assert!(submit(&pool, "user", &cmd).await.is_err());
        let ticket: String = sqlx::query_scalar(
            "SELECT ticket FROM reading_projection WHERE owner='user' AND document='doc' AND generation='gen'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(ticket, "[\"0\",\"seed\",\"1\"]");
        let counts: (i64, i64) =
            sqlx::query_as("SELECT count(*),sum(queued) FROM reading_operations")
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(counts, (3, 0));
    }

    #[tokio::test]
    async fn submit_flag_if_managed_dismisses_and_restores_without_trigger_error() {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO documents(id,title,file_path,file_type,date_added,date_modified) VALUES ('doc','book','/private','pdf','2026-01-01','2026-01-01')")
            .execute(&pool)
            .await
            .unwrap();

        // Unactivated library returns None so legacy path runs.
        assert!(submit_flag_if_managed(&pool, "doc", Flag::Dismissed, true)
            .await
            .unwrap()
            .is_none());

        sqlx::query("INSERT INTO reading_owners(owner,actor,epoch,writable) VALUES('user','device',2,1)")
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO reading_projection(owner,document,generation,state,heads,ticket) VALUES('user','doc','gen',?,'{}','[\"0\",\"seed\",\"1\"]')")
            .bind(serde_json::to_string(&State::default()).unwrap())
            .execute(&pool)
            .await
            .unwrap();

        // Direct legacy update is still blocked by the SQLite fence.
        let legacy_err = sqlx::query("UPDATE documents SET is_dismissed=1 WHERE id='doc'")
            .execute(&pool)
            .await
            .unwrap_err();
        assert!(legacy_err.to_string().contains("Legacy scheduling is blocked"));

        // Managed flag update succeeds even without content_hash/content_updated_at.
        let dismissed = submit_flag_if_managed(&pool, "doc", Flag::Dismissed, true)
            .await
            .unwrap()
            .expect("managed document should be handled");
        assert!(dismissed.after.dismissed);

        let restored = submit_flag_if_managed(&pool, "doc", Flag::Dismissed, false)
            .await
            .unwrap()
            .expect("managed document should be handled");
        assert!(!restored.after.dismissed);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReaderContext {
    pub owner: String,
    pub generation: String,
    pub revision: String,
    pub current_request: Option<String>,
    pub position: Option<DocumentPosition>,
    pub state: State,
    pub heads: BTreeMap<String, Vec<Key>>,
}

/// Only an already activated, writable generation can offer decisions.
/// This is not a migration and never creates an owner. A document imported
/// after the upgrade is admitted here the first time it is opened.
pub async fn reader_context(pool: &SqlitePool, document: &str) -> Result<Option<ReaderContext>> {
    super::reading_admission::admit_if_missing(pool, document).await?;
    let rows = sqlx::query(
        "SELECT p.owner,p.generation,p.state,p.heads,o.writable,d.content_hash,d.content_updated_at,c.request,c.revision,c.position
         FROM reading_projection p JOIN reading_owners o ON o.owner=p.owner
         JOIN documents d ON d.id=p.document
         LEFT JOIN reading_checkpoints c ON c.owner=p.owner AND c.document=p.document AND c.generation=p.generation
         WHERE p.document=? AND p.deleted=0 AND o.epoch=2 LIMIT 2"
    ).bind(document).fetch_all(pool).await?;
    let row = match rows.as_slice() {
        [] => {
            let upgraded: bool =
                sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM reading_owners WHERE epoch <> 1)")
                    .fetch_one(pool)
                    .await?;
            return if upgraded {
                Err(invalid("Reading schedule is unavailable"))
            } else {
                Ok(None)
            };
        }
        [row] => row,
        _ => return Err(invalid("Conflicting reading generations")),
    };
    if !row.try_get::<bool, _>("writable")? {
        return Err(invalid("Reading schedule is paused"));
    }
    let hash: Option<String> = row.try_get("content_hash")?;
    let updated: Option<String> = row.try_get("content_updated_at")?;
    let Some(revision) = hash
        .filter(|s| !s.is_empty())
        .or(updated)
        .filter(|s| !s.is_empty())
    else {
        return Err(invalid("Reading source revision is unavailable"));
    };
    let captured_revision: Option<String> = row.try_get("revision")?;
    let position = if captured_revision.as_deref() == Some(revision.as_str()) {
        row.try_get::<Option<String>, _>("position")?
            .map(|s| serde_json::from_str(&s))
            .transpose()?
    } else {
        None
    };
    Ok(Some(ReaderContext {
        owner: row.try_get("owner")?,
        generation: row.try_get("generation")?,
        revision,
        current_request: row.try_get("request")?,
        position,
        state: serde_json::from_str(row.try_get::<&str, _>("state")?)?,
        heads: serde_json::from_str(row.try_get::<&str, _>("heads")?)?,
    }))
}

/// Apply a lifecycle flag (`Flag::Dismissed`, `Flag::Archived`, etc.) through the
/// reading-continuation journal when the document is managed by an epoch-2 owner.
/// Returns `Ok(None)` for unactivated legacy libraries so callers can fall back to
/// updating `documents` directly. Does not require a checkpoint/content revision.
pub async fn submit_flag_if_managed(
    pool: &SqlitePool,
    document: &str,
    flag: Flag,
    value: bool,
) -> Result<Option<Committed>> {
    super::reading_admission::admit_if_missing(pool, document).await?;
    let rows = sqlx::query(
        "SELECT p.owner,p.generation,p.heads,o.writable
         FROM reading_projection p JOIN reading_owners o ON o.owner=p.owner
         WHERE p.document=? AND p.deleted=0 AND o.epoch=2 LIMIT 2",
    )
    .bind(document)
    .fetch_all(pool)
    .await?;
    let row = match rows.as_slice() {
        [] => {
            let upgraded: bool =
                sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM reading_owners WHERE epoch <> 1)")
                    .fetch_one(pool)
                    .await?;
            return if upgraded {
                Err(invalid("Reading schedule is unavailable"))
            } else {
                Ok(None)
            };
        }
        [row] => row,
        _ => return Err(invalid("Conflicting reading generations")),
    };
    if !row.try_get::<bool, _>("writable")? {
        return Err(invalid("Reading schedule is paused"));
    }
    let owner: String = row.try_get("owner")?;
    let generation: String = row.try_get("generation")?;
    let heads: BTreeMap<String, Vec<Key>> = serde_json::from_str(row.try_get::<&str, _>("heads")?)?;
    let action = Action::Flag(flag, value);
    let field = register(&action);
    let expected = heads.get(field).cloned().unwrap_or_default();
    let now = chrono::Utc::now().timestamp_millis();
    let zone = Zone {
        name: "UTC".into(),
        version: "flag".into(),
        from: now - 86_400_000,
        until: now + 86_400_000,
        offsets: vec![(now - 86_400_000, 0)],
    };
    let cmd = Command {
        version: 2,
        owner: owner.clone(),
        document: document.to_string(),
        generation,
        request: uuid::Uuid::new_v4().to_string(),
        expected,
        now,
        zone,
        mutation: Mutation::Decide(action),
        checkpoint: None,
    };
    submit(pool, &owner, &cmd).await.map(Some)
}
