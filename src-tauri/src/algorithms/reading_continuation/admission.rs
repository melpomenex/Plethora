use super::calendar::{Calendar, Gate};
use super::{legacy_priority, Intent, Key, Source, State};
use std::collections::HashMap;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AdmissionOrigin {
    Create,
    Segmentation,
    NotebookLm,
    PodcastIngestion,
    LegacyImport,
    RestoreDirect,
    RestoreCopy,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AdmissionInput {
    pub origin: AdmissionOrigin,
    pub document_id: String,
    pub source_key: Option<String>,
    pub explicit_date: Option<String>,
    pub explicit_priority: bool,
    pub priority_slider: Option<i64>,
    pub generation: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AdmittedRow {
    pub document_id: String,
    pub generation: String,
    pub state: State,
    pub ticket: Key,
    pub deduplicated: bool,
}

pub struct AdmissionStore {
    actor: String,
    next_seq: u64,
    by_source: HashMap<String, AdmittedRow>,
    by_doc: HashMap<String, AdmittedRow>,
}

impl AdmissionStore {
    pub fn new(actor: impl Into<String>, start_seq: u64) -> Self {
        Self {
            actor: actor.into(),
            next_seq: start_seq,
            by_source: HashMap::new(),
            by_doc: HashMap::new(),
        }
    }

    pub fn admit(
        &mut self,
        input: AdmissionInput,
        calendar: &Calendar,
    ) -> Result<AdmittedRow, &'static str> {
        if input.document_id.is_empty() || input.generation.is_empty() {
            return Err("Invalid document identity");
        }
        if let Some(ref src) = input.source_key {
            if let Some(existing) = self.by_source.get(src) {
                let mut dup = existing.clone();
                dup.deduplicated = true;
                return Ok(dup);
            }
        }
        if let Some(existing) = self.by_doc.get(&input.document_id) {
            if input.origin != AdmissionOrigin::RestoreCopy {
                let mut dup = existing.clone();
                dup.deduplicated = true;
                return Ok(dup);
            }
        }

        let gate: Option<Gate> = match input.explicit_date.as_deref() {
            Some(day) => Some(calendar.civil_gate(day, false)?),
            None => None,
        };
        self.next_seq = self.next_seq.checked_add(1).ok_or("Counter exhausted")?;
        let ticket = Key(0, self.actor.clone(), self.next_seq);
        let state = State {
            priority: legacy_priority(
                input.explicit_priority,
                input.priority_slider.map(|v| v as f64),
                None,
            ),
            intent: Intent {
                source: gate.as_ref().map(|_| Source::Manual),
                gate,
                resume: None,
                skip: None,
                demoted: None,
            },
            ..State::default()
        };
        let row = AdmittedRow {
            document_id: input.document_id.clone(),
            generation: input.generation,
            state,
            ticket,
            deduplicated: false,
        };
        if let Some(src) = input.source_key {
            self.by_source.insert(src, row.clone());
        }
        self.by_doc.insert(input.document_id, row.clone());
        Ok(row)
    }
}

#[cfg(test)]
mod tests {
    use super::super::calendar::Zone;
    use super::*;

    #[test]
    fn preserves_explicit_dates_and_deduplicates_repeated_ingestion() {
        let zone = Zone {
            name: "UTC".into(),
            version: "test".into(),
            from: -86400000,
            until: 2_000_000_000_000,
            offsets: vec![(-86400000, 0)],
        };
        let cal = Calendar::new(1767225600000, &zone).unwrap();
        let mut store = AdmissionStore::new("actor-1", 0);

        let first = store
            .admit(
                AdmissionInput {
                    origin: AdmissionOrigin::PodcastIngestion,
                    document_id: "ep-1".into(),
                    source_key: Some("feed:1:ep-1".into()),
                    explicit_date: Some("2026-01-05".into()),
                    explicit_priority: true,
                    priority_slider: Some(80),
                    generation: "g1".into(),
                },
                &cal,
            )
            .unwrap();
        assert!(!first.deduplicated);
        assert_eq!(first.ticket.2, 1);
        assert_eq!(first.state.intent.gate.as_ref().unwrap().day, "2026-01-05");
        assert_eq!(first.state.priority, 80);

        let repeat = store
            .admit(
                AdmissionInput {
                    origin: AdmissionOrigin::PodcastIngestion,
                    document_id: "ep-1-dup".into(),
                    source_key: Some("feed:1:ep-1".into()),
                    explicit_date: Some("2026-01-10".into()),
                    explicit_priority: false,
                    priority_slider: None,
                    generation: "g2".into(),
                },
                &cal,
            )
            .unwrap();
        assert!(repeat.deduplicated);
        assert_eq!(repeat.ticket, first.ticket);
        assert_eq!(repeat.state.intent.gate, first.state.intent.gate);
    }
}
