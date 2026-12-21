use super::merge::{EvidenceWrite, GenerationTombstone, PositionWrite, ScopedDisplay, ScopedWrite};
use super::{Key, State};
use std::collections::HashSet;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ExchangeKind {
    Snapshot,
    Delta,
    CollectionArchive,
    LocalWebExchange,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ExchangeDocument {
    pub id: String,
    pub generation: String,
    pub seed: State,
    pub initial_ticket: Key,
    pub private: bool,
    pub is_local_only: bool,
    pub file_path: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ExchangeEnvelope {
    pub version: u8,
    pub kind: ExchangeKind,
    pub owner: String,
    pub epoch: u8,
    pub actor: String,
    pub shared: bool,
    pub documents: Vec<ExchangeDocument>,
    pub writes: Vec<ScopedWrite>,
    pub displays: Vec<ScopedDisplay>,
    pub positions: Vec<PositionWrite>,
    pub evidence: Vec<EvidenceWrite>,
    pub tombstones: Vec<GenerationTombstone>,
    pub has_local_state: bool,
}

fn portable_path(path: Option<&str>) -> Option<String> {
    path.filter(|p| p.starts_with("https://") || p.starts_with("http://"))
        .map(ToString::to_string)
}

pub fn export_exchange(mut env: ExchangeEnvelope) -> Result<ExchangeEnvelope, &'static str> {
    if env.version != 2 || env.owner.is_empty() || env.actor.is_empty() {
        return Err("Invalid exchange envelope");
    }
    if !env.shared {
        return Ok(env);
    }
    let private_ids: HashSet<String> = env
        .documents
        .iter()
        .filter(|d| d.private || d.is_local_only)
        .map(|d| d.id.clone())
        .collect();
    env.documents.retain(|d| !private_ids.contains(&d.id));
    for d in &mut env.documents {
        d.file_path = portable_path(d.file_path.as_deref());
    }
    env.writes.retain(|w| !private_ids.contains(&w.document));
    env.displays.retain(|d| !private_ids.contains(&d.document));
    env.positions.retain(|p| !private_ids.contains(&p.document));
    env.evidence.retain(|e| !private_ids.contains(&e.document));
    env.tombstones
        .retain(|t| !private_ids.contains(&t.document));
    env.has_local_state = false;
    Ok(env)
}

pub fn import_exchange(env: &ExchangeEnvelope) -> Result<(), &'static str> {
    if env.version != 2 || env.owner.is_empty() || env.actor.is_empty() {
        return Err("Invalid exchange envelope");
    }
    if env.epoch != 1 && env.epoch != 2 {
        return Err("Invalid reading epoch");
    }
    if env.shared {
        if env.has_local_state {
            return Err("Shared exchange contains forbidden local state");
        }
        for d in &env.documents {
            if d.private || d.is_local_only {
                return Err("Shared exchange contains private document");
            }
            if let Some(p) = &d.file_path {
                if !p.starts_with("https://") && !p.starts_with("http://") {
                    return Err("Shared exchange contains machine-specific path");
                }
            }
        }
    }
    Ok(())
}

pub fn clone_for_backup_restore(
    env: &ExchangeEnvelope,
    fresh_actor: &str,
) -> Result<ExchangeEnvelope, &'static str> {
    if fresh_actor.is_empty() || fresh_actor == env.actor {
        return Err("Backup clone requires a fresh actor ID");
    }
    let mut cloned = env.clone();
    cloned.actor = fresh_actor.to_string();
    Ok(cloned)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shared_export_strips_private_and_clone_rotates_actor() {
        let env = ExchangeEnvelope {
            version: 2,
            kind: ExchangeKind::LocalWebExchange,
            owner: "owner-1".into(),
            epoch: 2,
            actor: "actor-a".into(),
            shared: true,
            documents: vec![
                ExchangeDocument {
                    id: "pub".into(),
                    generation: "g1".into(),
                    seed: State::default(),
                    initial_ticket: Key(0, "s".into(), 1),
                    private: false,
                    is_local_only: false,
                    file_path: Some("https://example.com/doc.pdf".into()),
                },
                ExchangeDocument {
                    id: "priv".into(),
                    generation: "g1".into(),
                    seed: State::default(),
                    initial_ticket: Key(0, "s".into(), 2),
                    private: true,
                    is_local_only: true,
                    file_path: Some("/Users/alice/priv.pdf".into()),
                },
            ],
            writes: vec![],
            displays: vec![],
            positions: vec![],
            evidence: vec![],
            tombstones: vec![],
            has_local_state: true,
        };
        let exported = export_exchange(env.clone()).unwrap();
        assert_eq!(exported.documents.len(), 1);
        assert_eq!(exported.documents[0].id, "pub");
        assert!(!exported.has_local_state);
        assert!(import_exchange(&exported).is_ok());
        assert!(import_exchange(&env).is_err());

        assert!(clone_for_backup_restore(&exported, "actor-a").is_err());
        let cloned = clone_for_backup_restore(&exported, "actor-b").unwrap();
        assert_eq!(cloned.actor, "actor-b");
    }
}
