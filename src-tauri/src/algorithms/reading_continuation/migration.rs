//! Pure, write-disabled preview of a legacy generation. Readers must never
//! infer that the preview is an active schedule.
use super::{calendar::legacy_instant, legacy_priority, Calendar, Gate, Key, Source, State};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LegacyDocument {
    pub id: String,
    pub date: Option<String>,
    pub previously_scheduled: bool,
    pub explicit_priority: bool,
    pub priority_slider: Option<f64>,
    pub priority_rating: Option<f64>,
    pub done: bool,
    pub archived: bool,
    pub dismissed: bool,
    pub suspended: bool,
    pub removed: bool,
    pub allowed: bool,
    pub lifecycle_known: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Repair {
    UnknownLifecycle,
    MissingDateAfterScheduling,
    MalformedDate,
    ZoneDataRequired,
}

#[derive(Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Seed {
    pub id: String,
    pub raw_date: Option<String>,
    pub state: State,
    pub ticket: Key,
    pub allowed: bool,
    pub repair: Option<Repair>,
    pub eligible: bool,
}

fn gate(value: &str, calendar: &Calendar<'_>) -> Result<Gate, Repair> {
    if value.len() == 10 {
        return calendar.civil_gate(value, false).map_err(|error| {
            if error == "incomplete zone table" {
                Repair::ZoneDataRequired
            } else {
                Repair::MalformedDate
            }
        });
    }
    let at = legacy_instant(value).map_err(|_| Repair::MalformedDate)?;
    let day = calendar.local(at).map_err(|_| Repair::ZoneDataRequired)?;
    Ok(Gate {
        day,
        zone: calendar.zone_name().into(),
        at,
    })
}

pub fn stage(
    rows: &[LegacyDocument],
    calendar: &Calendar<'_>,
    seed_actor: &str,
) -> Result<Vec<Seed>, &'static str> {
    if seed_actor.is_empty() {
        return Err("missing migration identity");
    }
    let mut ordered: Vec<_> = rows.iter().collect();
    ordered.sort_unstable_by(|a, b| a.id.cmp(&b.id));
    if ordered.iter().any(|r| r.id.is_empty()) || ordered.windows(2).any(|w| w[0].id == w[1].id) {
        return Err("invalid or duplicate document identity");
    }
    ordered
        .iter()
        .enumerate()
        .map(|(i, row)| {
            let mut state = State {
                priority: legacy_priority(
                    row.explicit_priority,
                    row.priority_slider,
                    row.priority_rating,
                ),
                done: row.done,
                archived: row.archived,
                dismissed: row.dismissed,
                suspended: row.suspended,
                removed: row.removed,
                ..State::default()
            };
            let date_repair = match row.date.as_deref() {
                Some(value) => match gate(value, calendar) {
                    Ok(g) => {
                        state.intent.gate = Some(g);
                        state.intent.source = Some(Source::Legacy);
                        None
                    }
                    Err(reason) => Some(reason),
                },
                None if row.previously_scheduled => Some(Repair::MissingDateAfterScheduling),
                None => None,
            };
            let repair = if row.lifecycle_known {
                date_repair
            } else {
                Some(Repair::UnknownLifecycle)
            };
            let eligible = repair.is_none()
                && row.allowed
                && state.active()
                && state
                    .intent
                    .gate
                    .as_ref()
                    .map_or(true, |g| g.at <= calendar.now);
            Ok(Seed {
                id: row.id.clone(),
                raw_date: row.date.clone(),
                state,
                ticket: Key(
                    0,
                    seed_actor.into(),
                    u64::try_from(i + 1).map_err(|_| "too many migration rows")?,
                ),
                allowed: row.allowed,
                repair,
                eligible,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::algorithms::reading_continuation::calendar::Zone;
    const VECTORS: &str = include_str!(
        "../../../../openspec/changes/replace-document-ratings-with-reading-continuation/migration-vectors.json"
    );

    #[derive(Deserialize)]
    struct Fixture {
        now: i64,
        zone: Zone,
        rows: Vec<LegacyDocument>,
        expected: Vec<(String, Option<i64>, Option<Repair>, bool, u8)>,
    }

    #[test]
    fn shared_migration_vectors() {
        let mut fixture: Fixture = serde_json::from_str(VECTORS).unwrap();
        let calendar = Calendar::new(fixture.now, &fixture.zone).unwrap();
        let seeds = stage(&fixture.rows, &calendar, "migration").unwrap();
        let rows: Vec<_> = seeds
            .iter()
            .enumerate()
            .map(|(i, s)| {
                assert_eq!(s.ticket, Key(0, "migration".into(), (i + 1) as u64));
                assert!(s.state.intent.resume.is_none());
                assert_eq!(
                    s.raw_date,
                    fixture.rows.iter().find(|r| r.id == s.id).unwrap().date
                );
                (
                    s.id.clone(),
                    s.state.intent.gate.as_ref().map(|g| g.at),
                    s.repair,
                    s.eligible,
                    s.state.priority,
                )
            })
            .collect();
        assert_eq!(rows, fixture.expected);
        assert!(seeds
            .iter()
            .any(|s| s.id == "f-excluded" && s.state.done && s.state.suspended));
        fixture.rows.reverse();
        assert_eq!(stage(&fixture.rows, &calendar, "migration").unwrap(), seeds);
        assert!(calendar.pick("2026-12-11", false).is_err());
    }
}
