//! Native preview for an already scoped continuation snapshot. No document
//! bodies, model scores, queue reshuffle, or writes are permitted here.
use crate::algorithms::reading_continuation::{
    calendar::instant,
    projection::{OfferLane, Projection},
    Key, Offer, Phase, State,
};
use crate::error::{PlethoraError, Result};
use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::sync::{Arc, LazyLock, Mutex};

pub struct ScopeSnapshot<'a> {
    pub owner: &'a str,
    pub scope: &'a str,
    pub run: Option<&'a str>,
    /// IDs established by the host's hard filters before limiting/top-up.
    pub members: &'a HashSet<String>,
    pub seen: &'a HashSet<String>,
    /// Unavailable for this reading run, not a persistent exclusion.
    pub failed: &'a HashSet<String>,
    /// Replica reader must establish whether an invitation was already used.
    pub consumed_tokens: &'a HashSet<Key>,
    /// Ambiguous migrated rows never become available without explicit review.
    pub repairs: &'a HashSet<String>,
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfferPreview {
    pub phase: Phase,
    pub revision: String,
    pub ids: Vec<String>,
    pub ready: usize,
    pub waiting: usize,
    pub needs_review: usize,
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfferCandidate {
    pub document: String,
    pub generation: String,
    pub content_revision: String,
    pub intent_heads: Vec<Key>,
    pub reason: OfferLane,
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfferPreviewDetails {
    pub owner: String,
    pub phase: Phase,
    pub revision: String,
    pub ids: Vec<String>,
    pub reasons: Vec<OfferLane>,
    pub ready: usize,
    pub waiting: usize,
    pub needs_review: usize,
    pub active_document: Option<String>,
    pub seen: Vec<String>,
    pub top_candidate: Option<OfferCandidate>,
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UndoableReadingReceipt {
    pub request_id: String,
    pub owner: String,
    pub document_id: String,
    pub document_title: String,
    pub generation: String,
    pub field: String,
    pub heads: Vec<Key>,
    pub action: serde_json::Value,
}

pub async fn active_writable_owner(pool: &SqlitePool) -> Result<Option<String>> {
    let owner: Option<String> = sqlx::query_scalar(
        "SELECT owner FROM reading_owners WHERE epoch=2 AND writable=1 ORDER BY rowid ASC LIMIT 1",
    )
    .fetch_optional(pool)
    .await?;
    Ok(owner)
}

pub async fn read_offer_preview(
    pool: &SqlitePool,
    snapshot: &ScopeSnapshot<'_>,
    now: i64,
    limit: usize,
) -> Result<Option<OfferPreview>> {
    let Some(details) = read_offer_preview_details(pool, snapshot, now, limit).await? else {
        return Ok(None);
    };
    Ok(Some(OfferPreview {
        phase: details.phase,
        revision: details.revision,
        ids: details.ids,
        ready: details.ready,
        waiting: details.waiting,
        needs_review: details.needs_review,
    }))
}

pub async fn read_offer_preview_details(
    pool: &SqlitePool,
    snapshot: &ScopeSnapshot<'_>,
    now: i64,
    limit: usize,
) -> Result<Option<OfferPreviewDetails>> {
    instant(now).map_err(|reason| PlethoraError::InvalidInput(reason.into()))?;
    if snapshot.owner.is_empty() || snapshot.scope.is_empty() {
        return Err(PlethoraError::InvalidInput("Missing reading scope".into()));
    }
    let mut tx = pool.begin().await?;
    let revision: Option<String> = sqlx::query_scalar(
        "SELECT clock FROM reading_owners WHERE owner=? AND epoch=2 AND writable=1",
    )
    .bind(snapshot.owner)
    .fetch_optional(&mut *tx)
    .await?;
    let Some(revision) = revision else {
        return Ok(None);
    };
    let cursor: Option<(String, Option<String>)> =
        sqlx::query_as("SELECT phase,session FROM reading_scopes WHERE owner=? AND scope=?")
            .bind(snapshot.owner)
            .bind(snapshot.scope)
            .fetch_optional(&mut *tx)
            .await?;
    let mut seen = snapshot.seen.clone();
    let mut active_document = None;
    let mut run_seen = Vec::new();
    if let (Some(run), Some((_, Some(session)))) = (snapshot.run, &cursor) {
        let session: LocalRun = serde_json::from_str(session)?;
        if session.run == run {
            if !session.active.is_empty() {
                active_document = Some(session.active);
            }
            run_seen = session.seen.iter().cloned().collect();
            seen.extend(session.seen);
        }
    }
    let phase = match cursor.as_ref().map(|(phase, _)| phase.as_str()) {
        None | Some("R") => Phase::R,
        Some("F") => Phase::F,
        Some("P") => Phase::P,
        _ => {
            return Err(PlethoraError::InvalidInput(
                "Reading scope needs repair".into(),
            ))
        }
    };
    let staged: Vec<(String, String, String)> = sqlx::query_as(
        "SELECT p.document,p.state,p.ticket FROM reading_projection p
         JOIN documents d ON d.id=p.document
         WHERE p.owner=? AND p.deleted=0",
    )
    .bind(snapshot.owner)
    .fetch_all(&mut *tx)
    .await?;
    let local_consumption: Vec<String> =
        sqlx::query_scalar("SELECT token FROM reading_consumed_invites WHERE owner=?")
            .bind(snapshot.owner)
            .fetch_all(&mut *tx)
            .await?;
    let local_consumption: HashSet<Key> = local_consumption
        .iter()
        .map(|token| serde_json::from_str(token))
        .collect::<std::result::Result<_, _>>()?;
    let mut rows = Vec::new();
    let mut ready = 0;
    let mut waiting = 0;
    let mut needs_review = 0;
    for (id, encoded, ticket) in staged {
        if !snapshot.members.contains(&id) {
            continue;
        }
        let state: State = serde_json::from_str(&encoded)?;
        let consumed = state.intent.resume.as_ref().is_some_and(|token| {
            snapshot.consumed_tokens.contains(token) || local_consumption.contains(token)
        });
        let repair = snapshot.repairs.contains(&id);
        let offer = Offer {
            id,
            state,
            ticket: serde_json::from_str(&ticket)?,
            consumed,
            live: true,
            allowed: true,
            matches: true,
            repair,
        };
        if repair {
            needs_review += 1;
        }
        if offer.eligible(now) {
            ready += 1;
        } else if offer.eligible(i64::MAX) {
            waiting += 1;
        }
        if !snapshot.failed.contains(&offer.id) && !seen.contains(&offer.id) {
            rows.push(offer);
        }
    }
    let mut projection =
        Projection::new(rows, now).map_err(|reason| PlethoraError::InvalidInput(reason.into()))?;
    let pairs = projection.preview_with_lanes(phase, limit);
    let ids: Vec<String> = pairs.iter().map(|(id, _)| id.clone()).collect();
    let reasons: Vec<OfferLane> = pairs.iter().map(|(_, lane)| *lane).collect();
    let mut top_candidate = None;
    if let Some((top_id, top_lane)) = pairs.first() {
        let meta: Option<(String, String, Option<String>)> = sqlx::query_as(
            "SELECT p.generation, p.heads, coalesce(nullif(d.content_hash,''), d.content_updated_at)
             FROM reading_projection p
             JOIN documents d ON d.id=p.document
             WHERE p.owner=? AND p.document=? AND p.deleted=0",
        )
        .bind(snapshot.owner)
        .bind(top_id)
        .fetch_optional(&mut *tx)
        .await?;
        if let Some((generation, heads_json, content_revision)) = meta {
            if let Some(content_revision) = content_revision.filter(|s| !s.is_empty()) {
                let heads: BTreeMap<String, Vec<Key>> = serde_json::from_str(&heads_json)?;
                top_candidate = Some(OfferCandidate {
                    document: top_id.clone(),
                    generation,
                    content_revision,
                    intent_heads: heads.get("intent").cloned().unwrap_or_default(),
                    reason: *top_lane,
                });
            }
        }
    }
    tx.commit().await?;
    Ok(Some(OfferPreviewDetails {
        owner: snapshot.owner.to_string(),
        phase,
        revision,
        ids,
        reasons,
        ready,
        waiting,
        needs_review,
        active_document,
        seen: run_seen,
        top_candidate,
    }))
}

/// Internal transaction for an already prepared foreground renderer. It is
/// not an IPC endpoint: the host must own and verify the filter membership
/// and hold the presentation lease before calling it.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForegroundProposal {
    pub owner: String,
    pub scope: String,
    pub run: String,
    pub request: String,
    pub document: String,
    pub generation: String,
    pub content_revision: String,
    pub projection_revision: String,
    pub intent_heads: Vec<Key>,
    pub phase: Phase,
    pub members: BTreeSet<String>,
    pub failed: BTreeSet<String>,
    pub repairs: BTreeSet<String>,
}

#[derive(Default, Serialize, Deserialize)]
struct LocalRun {
    run: String,
    active: String,
    seen: HashSet<String>,
}

#[derive(Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForegroundReceipt {
    pub ticket: Key,
    pub consumed: Option<Key>,
    pub next_phase: Phase,
}

static OWNER_ACTIVATION_LOCKS: LazyLock<Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

pub async fn commit_foreground_locked(
    pool: &SqlitePool,
    proposal: &ForegroundProposal,
    now: i64,
    is_foreground_readable: impl FnOnce() -> bool,
) -> Result<ForegroundReceipt> {
    let lock = {
        let mut map = OWNER_ACTIVATION_LOCKS
            .lock()
            .map_err(|_| PlethoraError::InvalidInput("Reading activation lock poisoned".into()))?;
        map.entry(proposal.owner.clone())
            .or_insert_with(|| Arc::new(tokio::sync::Mutex::new(())))
            .clone()
    };
    let _guard = lock.lock().await;
    commit_foreground(pool, proposal, now, is_foreground_readable).await
}

pub async fn clear_reading_run(
    pool: &SqlitePool,
    owner: &str,
    scope: &str,
    run: &str,
) -> Result<()> {
    if owner.is_empty() || scope.is_empty() || run.is_empty() {
        return Err(PlethoraError::InvalidInput("Invalid reading run".into()));
    }
    let mut tx = super::connection::begin_write(pool).await?;
    let active_owner: Option<String> = sqlx::query_scalar(
        "SELECT owner FROM reading_owners WHERE owner=? AND epoch=2 AND writable=1",
    )
    .bind(owner)
    .fetch_optional(&mut *tx)
    .await?;
    if active_owner.is_none() {
        return Err(PlethoraError::InvalidInput(
            "Reading owner is not writable".into(),
        ));
    }
    let session = serde_json::to_string(&LocalRun {
        run: run.to_string(),
        active: String::new(),
        seen: HashSet::new(),
    })?;
    sqlx::query(
        "INSERT INTO reading_scopes(owner,scope,phase,session) VALUES(?,?,'R',?)
         ON CONFLICT(owner,scope) DO UPDATE SET session=excluded.session",
    )
    .bind(owner)
    .bind(scope)
    .bind(session)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn list_recent_reading_receipts(
    pool: &SqlitePool,
    limit: usize,
) -> Result<Vec<UndoableReadingReceipt>> {
    let rows: Vec<(String, String, String)> = sqlx::query_as(
        "SELECT r.owner, r.request, r.command
         FROM reading_receipts r
         JOIN reading_owners o ON o.owner=r.owner AND o.epoch=2 AND o.writable=1
         WHERE r.activation IS NULL
         ORDER BY r.rowid DESC
         LIMIT ?",
    )
    .bind((limit.max(1).min(50) * 4) as i64)
    .fetch_all(pool)
    .await?;

    let mut undone = HashSet::new();
    let mut results = Vec::new();
    for (owner, request_id, command_json) in rows {
        let Ok(cmd) = serde_json::from_str::<serde_json::Value>(&command_json) else {
            continue;
        };
        if let Some(target) = cmd.get("mutation").and_then(|m| m.get("Undo")).and_then(|v| v.as_str()) {
            undone.insert((owner, target.to_string()));
            continue;
        }
        if undone.contains(&(owner.clone(), request_id.clone())) {
            continue;
        }
        let Some(action) = cmd.get("mutation").and_then(|m| m.get("Decide")).cloned() else {
            continue;
        };
        let Some(document_id) = cmd.get("document").and_then(|v| v.as_str()).map(String::from) else {
            continue;
        };
        let Some(generation) = cmd.get("generation").and_then(|v| v.as_str()).map(String::from) else {
            continue;
        };
        let field = if let Some(flag_arr) = action.get("Flag").and_then(|v| v.as_array()) {
            flag_arr
                .first()
                .and_then(|v| v.as_str())
                .unwrap_or("intent")
                .to_string()
        } else if action.get("Priority").is_some() {
            "priority".to_string()
        } else {
            "intent".to_string()
        };
        let proj: Option<(String, String)> = sqlx::query_as(
            "SELECT p.heads, COALESCE(d.title, '')
             FROM reading_projection p
             LEFT JOIN documents d ON d.id=p.document
             WHERE p.owner=? AND p.document=? AND p.generation=? AND p.deleted=0",
        )
        .bind(&owner)
        .bind(&document_id)
        .bind(&generation)
        .fetch_optional(pool)
        .await?;
        let Some((heads_json, document_title)) = proj else {
            continue;
        };
        let heads_map: BTreeMap<String, Vec<Key>> = serde_json::from_str(&heads_json)?;
        let heads = heads_map.get(&field).cloned().unwrap_or_default();
        results.push(UndoableReadingReceipt {
            request_id,
            owner,
            document_id,
            document_title,
            generation,
            field,
            heads,
            action,
        });
        if results.len() >= limit.max(1).min(50) {
            break;
        }
    }
    Ok(results)
}

pub async fn commit_foreground(
    pool: &SqlitePool,
    proposal: &ForegroundProposal,
    now: i64,
    is_foreground_readable: impl FnOnce() -> bool,
) -> Result<ForegroundReceipt> {
    let stale = || PlethoraError::InvalidInput("Stale or unreadable activation".into());
    instant(now).map_err(|reason| PlethoraError::InvalidInput(reason.into()))?;
    if [
        &proposal.owner,
        &proposal.scope,
        &proposal.run,
        &proposal.request,
        &proposal.document,
        &proposal.generation,
        &proposal.content_revision,
    ]
    .iter()
    .any(|s| s.is_empty())
    {
        return Err(stale());
    }
    let command = serde_json::to_string(proposal)?;
    let mut tx = super::connection::begin_write(pool).await?;
    if let Some((previous, receipt, activation)) =
        sqlx::query_as::<_, (String, String, Option<String>)>(
            "SELECT command,result,activation FROM reading_receipts WHERE owner=? AND request=?",
        )
        .bind(&proposal.owner)
        .bind(&proposal.request)
        .fetch_optional(&mut *tx)
        .await?
    {
        if activation.is_none() || command != previous {
            return Err(stale());
        }
        let receipt = serde_json::from_str(&receipt)?;
        tx.commit().await?;
        return Ok(receipt);
    }
    let (actor, clock, sequence): (String, String, String) = sqlx::query_as(
        "SELECT actor,clock,sequence FROM reading_owners WHERE owner=? AND epoch=2 AND writable=1",
    )
    .bind(&proposal.owner)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(stale)?;
    let cursor: Option<(String, Option<String>)> =
        sqlx::query_as("SELECT phase,session FROM reading_scopes WHERE owner=? AND scope=?")
            .bind(&proposal.owner)
            .bind(&proposal.scope)
            .fetch_optional(&mut *tx)
            .await?;
    let phase = match cursor.as_ref().map(|(phase, _)| phase.as_str()) {
        None | Some("R") => Phase::R,
        Some("F") => Phase::F,
        Some("P") => Phase::P,
        _ => return Err(stale()),
    };
    if clock != proposal.projection_revision || phase != proposal.phase {
        return Err(stale());
    }
    let mut run: LocalRun = cursor
        .and_then(|(_, session)| session)
        .map(|session| serde_json::from_str(&session))
        .transpose()?
        .unwrap_or_default();
    if run.run != proposal.run {
        run = LocalRun {
            run: proposal.run.clone(),
            ..LocalRun::default()
        };
    }

    // Read scheduling metadata, not the document bodies. Verify actual source
    // revision and intent heads for the proposed foreground item.
    let rows = sqlx::query(
        "SELECT p.document,p.generation,p.state,p.heads,p.ticket,
                coalesce(nullif(d.content_hash,''),d.content_updated_at) AS revision,
                c.token IS NOT NULL AS consumed
         FROM reading_projection p JOIN documents d ON d.id=p.document
         LEFT JOIN reading_consumed_invites c ON c.owner=p.owner
              AND c.token=json_extract(p.state,'$.intent.resume')
         WHERE p.owner=? AND p.deleted=0",
    )
    .bind(&proposal.owner)
    .fetch_all(&mut *tx)
    .await?;
    let mut offers = Vec::new();
    for row in rows {
        let id: String = row.try_get("document")?;
        if !proposal.members.contains(&id)
            || proposal.failed.contains(&id)
            || run.seen.contains(&id)
        {
            continue;
        }
        if id == proposal.document {
            let heads: BTreeMap<String, Vec<Key>> = serde_json::from_str(row.try_get("heads")?)?;
            if row.try_get::<String, _>("generation")? != proposal.generation
                || row.try_get::<Option<String>, _>("revision")?.as_deref()
                    != Some(&proposal.content_revision)
                || heads.get("intent").map(Vec::as_slice).unwrap_or_default()
                    != proposal.intent_heads
            {
                return Err(stale());
            }
        }
        offers.push(Offer {
            repair: proposal.repairs.contains(&id),
            id,
            state: serde_json::from_str(row.try_get("state")?)?,
            ticket: serde_json::from_str(row.try_get("ticket")?)?,
            consumed: row.try_get("consumed")?,
            matches: true,
            live: true,
            allowed: true,
        });
    }
    let projection = Projection::new(offers, now)
        .map_err(|reason| PlethoraError::InvalidInput(reason.into()))?;
    let winner = projection
        .peek(phase)
        .filter(|row| row.id == proposal.document)
        .ok_or_else(stale)?;
    if !is_foreground_readable() {
        return Err(stale());
    }
    let ticket = Key(
        super::reading_continuation::increment(clock)?,
        actor,
        super::reading_continuation::increment(sequence)?,
    );
    let consumed = winner
        .state
        .intent
        .resume
        .as_ref()
        .filter(|_| !winner.consumed)
        .cloned();
    let next_phase = phase.successor();
    let receipt = ForegroundReceipt {
        ticket,
        consumed,
        next_phase,
    };
    run.seen.insert(proposal.document.clone());
    run.active.clone_from(&proposal.document);

    sqlx::query("UPDATE reading_owners SET clock=?,sequence=? WHERE owner=?")
        .bind(receipt.ticket.0.to_string())
        .bind(receipt.ticket.2.to_string())
        .bind(&proposal.owner)
        .execute(&mut *tx)
        .await?;
    sqlx::query(
        "UPDATE reading_projection SET ticket=? WHERE owner=? AND document=? AND generation=?",
    )
    .bind(serde_json::to_string(&receipt.ticket)?)
    .bind(&proposal.owner)
    .bind(&proposal.document)
    .bind(&proposal.generation)
    .execute(&mut *tx)
    .await?;
    if let Some(token) = &receipt.consumed {
        sqlx::query("INSERT INTO reading_consumed_invites(owner,token) VALUES(?,?)")
            .bind(&proposal.owner)
            .bind(serde_json::to_string(token)?)
            .execute(&mut *tx)
            .await?;
    }
    sqlx::query("INSERT INTO reading_scopes(owner,scope,phase,session) VALUES(?,?,?,?)
                 ON CONFLICT(owner,scope) DO UPDATE SET phase=excluded.phase,session=excluded.session")
        .bind(&proposal.owner).bind(&proposal.scope).bind(match next_phase {
            Phase::R => "R", Phase::F => "F", Phase::P => "P",
        }).bind(serde_json::to_string(&run)?).execute(&mut *tx).await?;
    sqlx::query(
        "INSERT INTO reading_receipts(owner,request,command,result,activation) VALUES(?,?,?,?,?)",
    )
    .bind(&proposal.owner)
    .bind(&proposal.request)
    .bind(command)
    .bind(serde_json::to_string(&receipt)?)
    .bind(&proposal.request)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(receipt)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::algorithms::reading_continuation::calendar::Gate;

    #[tokio::test]
    async fn preview_respects_scope_phase_dates_and_does_not_write() {
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool)
            .await
            .unwrap();
        let members = ["a", "b", "f", "q"].into_iter().map(String::from).collect();
        let mut seen = HashSet::new();
        seen.insert("a".into());
        let empty = HashSet::new();
        let snapshot = ScopeSnapshot {
            owner: "local",
            scope: "fixed",
            run: None,
            members: &members,
            seen: &seen,
            failed: &empty,
            consumed_tokens: &HashSet::new(),
            repairs: &HashSet::from(["q".into()]),
        };
        assert!(read_offer_preview(&pool, &snapshot, 0, 10)
            .await
            .unwrap()
            .is_none());
        sqlx::query(
            "INSERT INTO reading_owners(owner,actor,epoch,writable) VALUES('local','actor',2,1)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query("INSERT INTO reading_scopes(owner,scope,phase) VALUES('local','fixed','F')")
            .execute(&pool)
            .await
            .unwrap();
        for (sequence, (id, priority)) in
            [("a", 40), ("b", 20), ("f", 60), ("q", 70), ("outside", 100)]
                .iter()
                .enumerate()
        {
            sqlx::query("INSERT INTO documents(id,title,file_path,file_type,content,date_added,date_modified) VALUES(?,?,'/secret','pdf','body','2026-01-01','2026-01-01')")
                .bind(*id).bind(*id).execute(&pool).await.unwrap();
            let mut state = State {
                priority: *priority,
                ..State::default()
            };
            if *id == "f" {
                state.intent.gate = Some(Gate {
                    day: "1970-01-02".into(),
                    zone: "UTC".into(),
                    at: 86_400_000,
                });
            }
            sqlx::query("INSERT INTO reading_projection(owner,document,generation,state,heads,ticket) VALUES('local',?,'g',?,'{}',?)")
                .bind(*id).bind(serde_json::to_string(&state).unwrap())
                .bind(serde_json::to_string(&Key(0, "seed".into(), sequence as u64 + 1)).unwrap())
                .execute(&pool).await.unwrap();
        }
        let first = read_offer_preview(&pool, &snapshot, 0, 10)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(first.phase, Phase::F);
        assert_eq!(first.ids, ["b"]);
        assert_eq!((first.ready, first.waiting, first.needs_review), (2, 1, 1));
        assert!(read_offer_preview(&pool, &snapshot, 0, 0)
            .await
            .unwrap()
            .unwrap()
            .ids
            .is_empty());
        let next = read_offer_preview(&pool, &snapshot, 86_400_000, 10)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(next.ids, ["b", "f"]);
        assert_eq!((next.ready, next.waiting, next.needs_review), (3, 0, 1));
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM reading_receipts")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count, 0);
        assert_eq!(next.revision, first.revision);
        sqlx::query("UPDATE documents SET content_hash='r1' WHERE id='b'")
            .execute(&pool)
            .await
            .unwrap();
        let mut proposal = ForegroundProposal {
            owner: "local".into(),
            scope: "fixed".into(),
            run: "run".into(),
            request: "present".into(),
            document: "b".into(),
            generation: "g".into(),
            content_revision: "r1".into(),
            projection_revision: first.revision,
            intent_heads: vec![],
            phase: Phase::F,
            members: members.iter().cloned().collect(),
            failed: BTreeSet::new(),
            repairs: BTreeSet::from(["q".into()]),
        };
        // Earlier ticket `a` wins the scope even though b was eligible.
        assert!(
            commit_foreground(&pool, &proposal, 0, || panic!("wrong winner revealed"))
                .await
                .is_err()
        );
        proposal.failed.insert("a".into());
        assert!(commit_foreground(&pool, &proposal, 0, || false)
            .await
            .is_err());
        sqlx::query(
            "CREATE TRIGGER fail_presentation BEFORE INSERT ON reading_receipts
            BEGIN SELECT RAISE(ABORT,'injected failure'); END",
        )
        .execute(&pool)
        .await
        .unwrap();
        assert!(commit_foreground(&pool, &proposal, 0, || true)
            .await
            .is_err());
        sqlx::query("DROP TRIGGER fail_presentation")
            .execute(&pool)
            .await
            .unwrap();
        let receipt = commit_foreground(&pool, &proposal, 0, || true)
            .await
            .unwrap();
        assert_eq!(receipt.next_phase, Phase::P);
        let duplicate = commit_foreground(&pool, &proposal, 1, || panic!("duplicate revealed"))
            .await
            .unwrap();
        assert_eq!(duplicate, receipt);
        proposal.request = "stale-alternative".into();
        assert!(
            commit_foreground(&pool, &proposal, 0, || panic!("stale revealed"))
                .await
                .is_err()
        );
        let (phase, session): (String, String) = sqlx::query_as(
            "SELECT phase,session FROM reading_scopes WHERE owner='local' AND scope='fixed'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(phase, "P");
        let session: LocalRun = serde_json::from_str(&session).unwrap();
        assert_eq!(session.active, "b");
        assert_eq!(session.seen, HashSet::from(["b".into()]));
        let resumed = ScopeSnapshot {
            run: Some("run"),
            ..snapshot
        };
        let after = read_offer_preview(&pool, &resumed, 0, 10)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(after.phase, Phase::P);
        assert!(after.ids.is_empty());
        assert_eq!(after.ready, 2); // counts are before both transient and durable seen
    }

    #[tokio::test]
    async fn disposable_cutover_restart_undo_and_rollback() {
        use crate::algorithms::reading_continuation::calendar::Zone;
        use crate::algorithms::reading_continuation::Action;
        use crate::database::reading_continuation::{submit, Command, Mutation};

        let dir = tempfile::tempdir().unwrap();
        let db_path = dir.path().join("disposable.db");
        let url = format!("sqlite://{}?mode=rwc", db_path.display());
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect(&url)
            .await
            .unwrap();
        super::super::migrations::run_migrations(&pool).await.unwrap();

        sqlx::query("INSERT INTO reading_owners(owner,actor,epoch,writable) VALUES('local','a1',2,1)")
            .execute(&pool)
            .await
            .unwrap();
        for (seq, (id, title, ftype, prio)) in [
            ("doc-html", "HTML Article", "html", 40),
            ("doc-pdf", "PDF Book", "pdf", 80),
            ("doc-epub", "EPUB Essay", "epub", 60),
        ]
        .iter()
        .enumerate()
        {
            sqlx::query("INSERT INTO documents(id,title,file_path,file_type,content,content_hash,date_added,date_modified) VALUES(?,?,'/tmp/doc',?,'body','rev-1','2026-01-01','2026-01-01')")
                .bind(*id).bind(*title).bind(*ftype)
                .execute(&pool).await.unwrap();
            let state = State { priority: *prio, ..State::default() };
            sqlx::query("INSERT INTO reading_projection(owner,document,generation,state,heads,ticket) VALUES('local',?,'g1',?,'{}',?)")
                .bind(*id)
                .bind(serde_json::to_string(&state).unwrap())
                .bind(serde_json::to_string(&Key(0, "seed".into(), seq as u64 + 1)).unwrap())
                .execute(&pool).await.unwrap();
        }
        // Unrelated flashcard row must remain untouched across cutover & rollback
        sqlx::query("INSERT INTO learning_items(id,document_id,item_type,question,answer,due_date,interval,ease_factor,review_count,lapses,state,is_suspended,date_created,date_modified) VALUES('card-1','doc-pdf','qa','Q','A','2026-01-01',1.0,2.5,0,0,'new',0,'2026-01-01','2026-01-01')")
            .execute(&pool).await.unwrap();

        let members: HashSet<String> = ["doc-html", "doc-pdf", "doc-epub"].into_iter().map(String::from).collect();
        let empty = HashSet::new();
        let empty_keys = HashSet::new();
        let snap = ScopeSnapshot {
            owner: "local",
            scope: "all",
            run: Some("run-1"),
            members: &members,
            seen: &empty,
            failed: &empty,
            consumed_tokens: &empty_keys,
            repairs: &empty,
        };
        let preview = read_offer_preview_details(&pool, &snap, 1_700_000_000_000, 10)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(preview.ids, vec!["doc-pdf", "doc-html", "doc-epub"]);
        assert_eq!(preview.reasons, vec![OfferLane::Priority, OfferLane::Fair, OfferLane::Priority]);

        let cand = preview.top_candidate.unwrap();
        let receipt = commit_foreground_locked(
            &pool,
            &ForegroundProposal {
                owner: "local".into(),
                scope: "all".into(),
                run: "run-1".into(),
                request: "act-1".into(),
                document: cand.document.clone(),
                generation: cand.generation.clone(),
                content_revision: cand.content_revision.clone(),
                projection_revision: preview.revision,
                intent_heads: cand.intent_heads,
                phase: preview.phase,
                members: members.iter().cloned().collect(),
                failed: BTreeSet::new(),
                repairs: BTreeSet::new(),
            },
            1_700_000_000_000,
            || true,
        )
        .await
        .unwrap();
        assert_eq!(receipt.next_phase, Phase::F);

        let utc = || Zone {
            name: "UTC".into(),
            version: "2026".into(),
            from: 0,
            until: 2_000_000_000_000,
            offsets: vec![(0, 0)],
        };
        submit(
            &pool,
            "local",
            &Command {
                version: 2,
                owner: "local".into(),
                document: "doc-pdf".into(),
                generation: "g1".into(),
                request: "stop-1".into(),
                expected: vec![],
                now: 1_700_000_000_000,
                zone: utc(),
                mutation: Mutation::Decide(Action::Continue),
                checkpoint: None,
            },
        )
        .await
        .unwrap();

        // Simulate process restart by closing and reopening the SQLite pool
        pool.close().await;
        let reopened = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect(&url)
            .await
            .unwrap();

        let receipts = list_recent_reading_receipts(&reopened, 5).await.unwrap();
        assert_eq!(receipts.len(), 1);
        assert_eq!(receipts[0].request_id, "stop-1");
        assert_eq!(receipts[0].document_id, "doc-pdf");

        // Undo across restart compensates only the intent field
        let undone = submit(
            &reopened,
            "local",
            &Command {
                version: 2,
                owner: "local".into(),
                document: "doc-pdf".into(),
                generation: "g1".into(),
                request: "undo-1".into(),
                expected: receipts[0].heads.clone(),
                now: 1_700_000_001_000,
                zone: utc(),
                mutation: Mutation::Undo("stop-1".into()),
                checkpoint: None,
            },
        )
        .await
        .unwrap();
        assert!(undone.after.intent.gate.is_none());
        assert!(list_recent_reading_receipts(&reopened, 5).await.unwrap().is_empty());

        // Rollback disables writes while preserving card & receipts
        sqlx::query("UPDATE reading_owners SET writable=0 WHERE owner='local'")
            .execute(&reopened)
            .await
            .unwrap();
        assert!(read_offer_preview_details(&reopened, &snap, 1_700_000_002_000, 10)
            .await
            .unwrap()
            .is_none());
        let card_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM learning_items WHERE id='card-1'")
            .fetch_one(&reopened)
            .await
            .unwrap();
        assert_eq!(card_count, 1);
    }
}
