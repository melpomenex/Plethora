use super::{Flag, Intent, Key, Source, State};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Field {
    Done,
    Archived,
    Dismissed,
    Suspended,
    Removed,
    Intent,
    Priority,
}

impl From<Flag> for Field {
    fn from(f: Flag) -> Self {
        match f {
            Flag::Done => Field::Done,
            Flag::Archived => Field::Archived,
            Flag::Dismissed => Field::Dismissed,
            Flag::Suspended => Field::Suspended,
            Flag::Removed => Field::Removed,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Write {
    pub key: Key,
    pub field: Field,
    pub observed: Vec<Key>,
    pub compensation: bool,
    pub after: State,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Display {
    pub key: Key,
    pub token: Option<Key>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScopedWrite {
    pub document: String,
    pub generation: String,
    pub parent_id: Option<String>,
    pub write: Write,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScopedDisplay {
    pub document: String,
    pub generation: String,
    pub display: Display,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PositionWrite {
    pub key: Key,
    pub document: String,
    pub generation: String,
    pub revision: String,
    pub anchor: String,
    pub observed: Vec<Key>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EvidenceWrite {
    pub id: String,
    pub document: String,
    pub generation: String,
    pub revision: String,
    pub part: String,
    pub ranges: Vec<(i64, i64)>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GenerationTombstone {
    pub document: String,
    pub generation: String,
    pub key: Key,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ReplicaProjection {
    pub state: State,
    pub ticket: Key,
    pub consumed: bool,
    pub heads: BTreeMap<Field, Vec<Write>>,
    pub conflicts: BTreeSet<Field>,
    pub pending: BTreeSet<(String, u64)>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GenerationProjection {
    pub state: State,
    pub ticket: Key,
    pub consumed: bool,
    pub heads: BTreeMap<Field, Vec<Write>>,
    pub conflicts: BTreeSet<Field>,
    pub pending: BTreeSet<(String, u64)>,
    pub tombstoned: bool,
    pub pending_parents: BTreeSet<(String, u64)>,
    pub position: BTreeMap<String, PositionWrite>,
    pub alternative_positions: BTreeMap<String, Vec<PositionWrite>>,
    pub evidence: BTreeMap<(String, String), Vec<(i64, i64)>>,
}

fn identity(key: &Key) -> (String, u64) {
    (key.1.clone(), key.2)
}

fn intent_rank(i: &Intent) -> u8 {
    if i.skip.is_some() {
        1
    } else if i.source == Some(Source::Manual) {
        2
    } else {
        0
    }
}

fn flag_val(s: &State, field: Field) -> bool {
    match field {
        Field::Done => s.done,
        Field::Archived => s.archived,
        Field::Dismissed => s.dismissed,
        Field::Suspended => s.suspended,
        Field::Removed => s.removed,
        _ => false,
    }
}

fn set_flag(s: &mut State, field: Field, val: bool) {
    match field {
        Field::Done => s.done = val,
        Field::Archived => s.archived = val,
        Field::Dismissed => s.dismissed = val,
        Field::Suspended => s.suspended = val,
        Field::Removed => s.removed = val,
        _ => {}
    }
}

fn order_write(a: &Write, b: &Write) -> std::cmp::Ordering {
    if a.field == Field::Intent {
        let x = &a.after.intent;
        let y = &b.after.intent;
        let x_gate = x.gate.as_ref().map(|g| g.at).unwrap_or(i64::MIN);
        let y_gate = y.gate.as_ref().map(|g| g.at).unwrap_or(i64::MIN);
        let x_skip = x.skip.unwrap_or(i64::MIN);
        let y_skip = y.skip.unwrap_or(i64::MIN);
        return intent_rank(x)
            .cmp(&intent_rank(y))
            .then_with(|| x_gate.cmp(&y_gate))
            .then_with(|| x_skip.cmp(&y_skip))
            .then_with(|| a.key.cmp(&b.key));
    }
    if a.field != Field::Priority {
        let av = flag_val(&a.after, a.field);
        let bv = flag_val(&b.after, b.field);
        if av != bv {
            return av.cmp(&bv);
        }
    }
    a.key.cmp(&b.key)
}

fn combine_intent(winner: &Intent, heads: &[&Write]) -> Intent {
    let mut result = winner.clone();
    for w in heads {
        let intent = &w.after.intent;
        if let Some(skip) = intent.skip {
            result.skip = Some(result.skip.map_or(skip, |cur| cur.max(skip)));
            if let Some(dem) = intent.demoted {
                result.demoted = Some(result.demoted.map_or(dem, |cur| cur.max(dem)));
            }
            result.resume = None;
        }
    }
    result
}

pub fn union_spans(spans: &[(i64, i64)]) -> Result<Vec<(i64, i64)>, &'static str> {
    let mut sorted = spans.to_vec();
    sorted.sort_by_key(|(a, _)| *a);
    let mut out: Vec<(i64, i64)> = Vec::new();
    for (a, b) in sorted {
        if b < a {
            return Err("Invalid evidence span");
        }
        if a == b {
            continue;
        }
        if let Some(prev) = out.last_mut() {
            if prev.1 >= a {
                prev.1 = prev.1.max(b);
                continue;
            }
        }
        out.push((a, b));
    }
    Ok(out)
}

pub fn resolve_alias<'a>(id: &'a str, aliases: &'a HashMap<String, String>) -> &'a str {
    let mut current = id;
    let mut seen = HashSet::new();
    while seen.insert(current) {
        let Some(next) = aliases.get(current) else {
            break;
        };
        if next == current {
            break;
        }
        current = next.as_str();
    }
    current
}

pub fn project_replica(
    seed: &State,
    initial_ticket: &Key,
    writes: &[Write],
    displays: &[Display],
) -> Result<ReplicaProjection, &'static str> {
    let mut state = seed.clone();
    let mut all: BTreeMap<(String, u64), Write> = BTreeMap::new();
    let mut seen_writes: HashMap<(String, u64), Write> = HashMap::new();
    let mut seen_displays: HashMap<(String, u64), Display> = HashMap::new();

    for w in writes {
        let id = identity(&w.key);
        if let Some(prev) = seen_writes.get(&id) {
            if prev != w {
                return Err("Conflicting operation identity");
            }
        } else {
            seen_writes.insert(id.clone(), w.clone());
            all.insert(id, w.clone());
        }
    }

    let mut ordered: Vec<Write> = all.values().cloned().collect();
    ordered.sort_by(|a, b| a.key.cmp(&b.key));

    let mut pending: BTreeSet<(String, u64)> = BTreeSet::new();
    let mut superseded: BTreeSet<(String, u64)> = BTreeSet::new();

    for w in &ordered {
        let wid = identity(&w.key);
        let mut is_pending = false;
        for obs in &w.observed {
            let oid = identity(obs);
            match all.get(&oid) {
                Some(parent) if !pending.contains(&oid) => {
                    if &parent.key != obs || obs.0 >= w.key.0 {
                        return Err("Invalid causal context");
                    }
                }
                _ => {
                    is_pending = true;
                }
            }
        }
        if is_pending {
            pending.insert(wid);
        } else {
            for obs in &w.observed {
                let oid = identity(obs);
                if all.get(&oid).is_some_and(|p| p.field == w.field) {
                    superseded.insert(oid);
                }
            }
        }
    }

    let mut heads: BTreeMap<Field, Vec<Write>> = BTreeMap::new();
    for (id, w) in &all {
        if pending.contains(id) || superseded.contains(id) {
            continue;
        }
        heads.entry(w.field).or_default().push(w.clone());
    }

    let mut conflicts: BTreeSet<Field> = BTreeSet::new();
    for (field, group) in &mut heads {
        group.sort_by(|a, b| a.key.cmp(&b.key));
        let real: Vec<&Write> = group.iter().filter(|w| !w.compensation).collect();
        let candidates: Vec<&Write> = if real.is_empty() {
            group.iter().collect()
        } else {
            real.clone()
        };
        if group.len() > 1 {
            let has_distinct = match field {
                Field::Intent => group
                    .iter()
                    .any(|w| w.after.intent != group[0].after.intent),
                Field::Priority => group
                    .iter()
                    .any(|w| w.after.priority != group[0].after.priority),
                f => group
                    .iter()
                    .any(|w| flag_val(&w.after, *f) != flag_val(&group[0].after, *f)),
            };
            if !real.is_empty() || has_distinct {
                conflicts.insert(*field);
            }
        }
        let winner = candidates
            .iter()
            .copied()
            .max_by(|a, b| order_write(a, b))
            .ok_or("Empty candidate group")?;
        match field {
            Field::Intent => state.intent = combine_intent(&winner.after.intent, &candidates),
            Field::Priority => state.priority = winner.after.priority,
            f => set_flag(&mut state, *f, flag_val(&winner.after, *f)),
        }
    }

    let mut ticket = initial_ticket.clone();
    let mut consumed = false;
    for d in displays {
        let id = identity(&d.key);
        if let Some(prev) = seen_displays.get(&id) {
            if prev != d {
                return Err("Conflicting operation identity");
            }
        } else {
            seen_displays.insert(id, d.clone());
        }
        if d.key > ticket {
            ticket = d.key.clone();
        }
        if let (Some(tok), Some(resume)) = (&d.token, &state.intent.resume) {
            if tok == resume {
                consumed = true;
            }
        }
    }

    Ok(ReplicaProjection {
        state,
        ticket,
        consumed,
        heads,
        conflicts,
        pending,
    })
}

#[allow(clippy::too_many_arguments)]
pub fn project_generation(
    document: &str,
    generation: &str,
    seed: &State,
    initial_ticket: &Key,
    aliases: &HashMap<String, String>,
    known_parents: Option<&HashSet<String>>,
    tombstones: &[GenerationTombstone],
    writes: &[ScopedWrite],
    displays: &[ScopedDisplay],
    positions: &[PositionWrite],
    evidence: &[EvidenceWrite],
) -> Result<GenerationProjection, &'static str> {
    let canonical_doc = resolve_alias(document, aliases);
    let tombstoned = tombstones.iter().any(|t| {
        resolve_alias(&t.document, aliases) == canonical_doc && t.generation == generation
    });

    let mut pending_parents: BTreeSet<(String, u64)> = BTreeSet::new();
    let mut active_writes: Vec<Write> = Vec::new();
    for w in writes {
        if resolve_alias(&w.document, aliases) != canonical_doc || w.generation != generation {
            continue;
        }
        if tombstoned {
            continue;
        }
        if let (Some(pid), Some(parents)) = (&w.parent_id, known_parents) {
            let canonical_parent = resolve_alias(pid, aliases);
            if !parents.contains(canonical_parent) {
                pending_parents.insert(identity(&w.write.key));
                continue;
            }
        }
        active_writes.push(w.write.clone());
    }

    let active_displays: Vec<Display> = if tombstoned {
        Vec::new()
    } else {
        displays
            .iter()
            .filter(|d| {
                resolve_alias(&d.document, aliases) == canonical_doc && d.generation == generation
            })
            .map(|d| d.display.clone())
            .collect()
    };

    let replica = project_replica(seed, initial_ticket, &active_writes, &active_displays)?;

    let mut pos_by_rev: BTreeMap<String, Vec<PositionWrite>> = BTreeMap::new();
    let mut seen_pos: HashMap<(String, u64), PositionWrite> = HashMap::new();
    if !tombstoned {
        for p in positions {
            if resolve_alias(&p.document, aliases) != canonical_doc || p.generation != generation {
                continue;
            }
            let mut normalized = p.clone();
            normalized.document = canonical_doc.to_string();
            let id = identity(&p.key);
            if let Some(prev) = seen_pos.get(&id) {
                if prev != &normalized {
                    return Err("Conflicting position identity");
                }
            } else {
                seen_pos.insert(id, normalized.clone());
                pos_by_rev
                    .entry(p.revision.clone())
                    .or_default()
                    .push(normalized);
            }
        }
    }

    let mut position = BTreeMap::new();
    let mut alternative_positions = BTreeMap::new();
    for (rev, list) in pos_by_rev {
        let ids: HashSet<(String, u64)> = list.iter().map(|p| identity(&p.key)).collect();
        let mut superseded = HashSet::new();
        for p in &list {
            for obs in &p.observed {
                let oid = identity(obs);
                if ids.contains(&oid) {
                    superseded.insert(oid);
                }
            }
        }
        let mut maximal: Vec<PositionWrite> = list
            .into_iter()
            .filter(|p| !superseded.contains(&identity(&p.key)))
            .collect();
        maximal.sort_by(|a, b| a.key.cmp(&b.key));
        if let Some(winner) = maximal.last().cloned() {
            position.insert(rev.clone(), winner);
            if maximal.len() > 1 {
                alternative_positions.insert(rev, maximal);
            }
        }
    }

    let mut evidence_map: BTreeMap<(String, String), Vec<(i64, i64)>> = BTreeMap::new();
    let mut seen_ev: HashMap<String, EvidenceWrite> = HashMap::new();
    if !tombstoned {
        for ev in evidence {
            if resolve_alias(&ev.document, aliases) != canonical_doc || ev.generation != generation
            {
                continue;
            }
            let mut normalized = ev.clone();
            normalized.document = canonical_doc.to_string();
            if let Some(prev) = seen_ev.get(&ev.id) {
                if prev != &normalized {
                    return Err("Conflicting evidence identity");
                }
            } else {
                seen_ev.insert(ev.id.clone(), normalized.clone());
                let key = (ev.revision.clone(), ev.part.clone());
                let mut combined = evidence_map.remove(&key).unwrap_or_default();
                combined.extend_from_slice(&ev.ranges);
                evidence_map.insert(key, union_spans(&combined)?);
            }
        }
    }

    Ok(GenerationProjection {
        state: replica.state,
        ticket: replica.ticket,
        consumed: replica.consumed,
        heads: replica.heads,
        conflicts: replica.conflicts,
        pending: replica.pending,
        tombstoned,
        pending_parents,
        position,
        alternative_positions,
        evidence: evidence_map,
    })
}

#[cfg(test)]
mod tests {
    use super::super::calendar::{Calendar, Zone};
    use super::super::Action;
    use super::*;

    fn utc() -> Zone {
        Zone {
            name: "UTC".into(),
            version: "test".into(),
            from: -86400000,
            until: 864000000,
            offsets: vec![(-86400000, 0)],
        }
    }

    fn write_op(n: u64, a: Action, observed: Vec<Key>) -> Write {
        let key = Key(n, format!("device{n}"), 1);
        let zone = utc();
        let c = Calendar::new(0, &zone).unwrap();
        let field = match &a {
            Action::Flag(f, _) => Field::from(*f),
            Action::Priority(_) => Field::Priority,
            _ => Field::Intent,
        };
        Write {
            key: key.clone(),
            field,
            observed,
            compensation: false,
            after: State::default().decide(&a, &c, key).unwrap(),
        }
    }

    fn permutations<T: Clone>(items: &[T]) -> Vec<Vec<T>> {
        if items.len() <= 1 {
            return vec![items.to_vec()];
        }
        let mut out = Vec::new();
        for (i, item) in items.iter().enumerate() {
            let rest: Vec<T> = items
                .iter()
                .enumerate()
                .filter(|(j, _)| *j != i)
                .map(|(_, v)| v.clone())
                .collect();
            for mut p in permutations(&rest) {
                p.insert(0, item.clone());
                out.push(p);
            }
        }
        out
    }

    #[test]
    fn causal_check_permutations_and_skip_done_merge() {
        let seed = Key(0, "bootstrap".into(), 1);
        let manual = write_op(1, Action::Pick("1970-01-05".into()), vec![]);
        let automatic = write_op(3, Action::Continue, vec![]);
        let replacement = write_op(2, Action::Continue, vec![manual.key.clone()]);

        for order in permutations(&[manual.clone(), automatic.clone(), replacement.clone()]) {
            let mut with_dup = order.clone();
            with_dup.push(replacement.clone());
            let merged = project_replica(&State::default(), &seed, &with_dup, &[]).unwrap();
            assert_eq!(merged.state.intent.resume, Some(automatic.key.clone()));
            assert!(merged.conflicts.contains(&Field::Intent));
        }

        let done = write_op(4, Action::Flag(Flag::Done, true), vec![]);
        let restore = write_op(5, Action::Flag(Flag::Done, false), vec![]);
        let skip = write_op(6, Action::Skip, vec![]);
        for order in permutations(&[
            manual.clone(),
            automatic.clone(),
            skip.clone(),
            done.clone(),
            restore.clone(),
        ]) {
            let merged = project_replica(&State::default(), &seed, &order, &[]).unwrap();
            assert!(merged.state.done);
            assert_eq!(merged.state.intent.gate, manual.after.intent.gate);
            assert_eq!(merged.state.intent.resume, None);
            assert_eq!(merged.state.intent.skip, Some(86_400_000));
            assert_eq!(merged.state.intent.demoted, Some(604_800_000));
        }
    }

    #[test]
    fn aliases_pending_parents_tombstones_positions_and_evidence() {
        let seed = Key(0, "bootstrap".into(), 1);
        let mut aliases = HashMap::new();
        aliases.insert("doc-alias".into(), "doc-1".into());
        let known_parents: HashSet<String> = ["parent-ok".into()].into_iter().collect();

        let w1 = ScopedWrite {
            document: "doc-alias".into(),
            generation: "g1".into(),
            parent_id: Some("parent-ok".into()),
            write: write_op(1, Action::Pick("1970-01-05".into()), vec![]),
        };
        let w_pending = ScopedWrite {
            document: "doc-1".into(),
            generation: "g1".into(),
            parent_id: Some("parent-missing".into()),
            write: write_op(2, Action::Continue, vec![]),
        };
        let pos1 = PositionWrite {
            key: Key(1, "d1".into(), 1),
            document: "doc-alias".into(),
            generation: "g1".into(),
            revision: "rev1".into(),
            anchor: "page:2".into(),
            observed: vec![],
        };
        let pos2 = PositionWrite {
            key: Key(2, "d2".into(), 1),
            document: "doc-1".into(),
            generation: "g1".into(),
            revision: "rev1".into(),
            anchor: "page:1".into(),
            observed: vec![],
        };
        let ev1 = EvidenceWrite {
            id: "ev-1".into(),
            document: "doc-alias".into(),
            generation: "g1".into(),
            revision: "rev1".into(),
            part: "main".into(),
            ranges: vec![(0, 10), (20, 30)],
        };
        let ev2 = EvidenceWrite {
            id: "ev-2".into(),
            document: "doc-1".into(),
            generation: "g1".into(),
            revision: "rev1".into(),
            part: "main".into(),
            ranges: vec![(5, 25)],
        };

        let merged = project_generation(
            "doc-1",
            "g1",
            &State::default(),
            &seed,
            &aliases,
            Some(&known_parents),
            &[],
            &[w1.clone(), w_pending.clone()],
            &[],
            &[pos1.clone(), pos2.clone()],
            &[ev1.clone(), ev2.clone(), ev1.clone()],
        )
        .unwrap();

        assert!(!merged.tombstoned);
        assert_eq!(merged.pending_parents.len(), 1);
        assert_eq!(merged.position.get("rev1").unwrap().anchor, "page:1");
        assert_eq!(merged.alternative_positions.get("rev1").unwrap().len(), 2);
        assert_eq!(
            merged
                .evidence
                .get(&("rev1".into(), "main".into()))
                .unwrap(),
            &vec![(0, 30)]
        );

        let tomb = GenerationTombstone {
            document: "doc-alias".into(),
            generation: "g1".into(),
            key: Key(9, "d1".into(), 9),
        };
        let fenced = project_generation(
            "doc-1",
            "g1",
            &State::default(),
            &seed,
            &aliases,
            Some(&known_parents),
            &[tomb.clone()],
            &[w1],
            &[],
            &[pos1],
            &[ev1],
        )
        .unwrap();
        assert!(fenced.tombstoned);
        assert!(fenced.position.is_empty());
        assert!(fenced.evidence.is_empty());

        let reimported = project_generation(
            "doc-1",
            "g2",
            &State::default(),
            &seed,
            &aliases,
            Some(&known_parents),
            &[tomb],
            &[],
            &[],
            &[],
            &[],
        )
        .unwrap();
        assert!(!reimported.tombstoned);
    }
}
