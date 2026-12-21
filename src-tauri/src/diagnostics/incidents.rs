//! Incident recording, 120s pre-incident timeline capture, and bounded incident storage.

use crate::diagnostics::schema::{DiagnosticEvent, DiagnosticLevel};
use crate::diagnostics::sessions::write_atomic_json;
use crate::diagnostics::writer::{create_private_dir, dir_size_bytes};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

pub const PRE_INCIDENT_WINDOW_MS: u64 = 120_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum IncidentKind {
    SuspectedFrontendHang,
    SustainedFrontendHang,
    SevereFrontendHang,
    BackendResponsivenessDegradation,
    UnexpectedTermination,
    RecordedPanic,
    FrontendFatalError,
    MediaPlaybackStall,
    SevereMemoryPressure,
    PerformanceDegradation,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncidentRecord {
    pub incident_id: String,
    pub session_id: String,
    pub kind: IncidentKind,
    pub severity: DiagnosticLevel,
    pub timestamp: String,
    pub monotonic_ms: u64,
    pub duration_ms: u64,
    pub detection_method: String,
    pub recovered: bool,
    pub recovery_timestamp: Option<String>,
    pub uncertainty: String,
    pub supporting_evidence: BTreeMap<String, serde_json::Value>,
    pub timeline: Vec<DiagnosticEvent>,
    pub active_tasks_snapshot: Vec<serde_json::Value>,
    pub pending_ipc_snapshot: Vec<serde_json::Value>,
    pub environment_summary: BTreeMap<String, serde_json::Value>,
}

pub struct IncidentStore {
    incidents_dir: PathBuf,
    max_bytes: u64,
    index: Mutex<Vec<IncidentRecord>>,
}

impl IncidentStore {
    pub fn new(incidents_dir: PathBuf, max_bytes: u64) -> Self {
        let _ = create_private_dir(&incidents_dir);
        let index_path = incidents_dir.join("incident-index.json");
        let existing = fs::read_to_string(&index_path)
            .ok()
            .and_then(|s| serde_json::from_str::<Vec<IncidentRecord>>(&s).ok())
            .unwrap_or_default();

        Self {
            incidents_dir,
            max_bytes: max_bytes.max(1024 * 1024),
            index: Mutex::new(existing),
        }
    }

    pub fn record_or_update(&self, incident: IncidentRecord) {
        if let Ok(mut guard) = self.index.lock() {
            if let Some(existing) = guard
                .iter_mut()
                .find(|i| i.incident_id == incident.incident_id)
            {
                *existing = incident.clone();
            } else {
                guard.push(incident.clone());
                if guard.len() > 200 {
                    let removed = guard.remove(0);
                    let _ = fs::remove_file(
                        self.incidents_dir
                            .join(format!("{}.json", removed.incident_id)),
                    );
                }
            }
            let _ = write_atomic_json(
                &self
                    .incidents_dir
                    .join(format!("{}.json", incident.incident_id)),
                &incident,
            );
            let _ = write_atomic_json(&self.incidents_dir.join("incident-index.json"), &*guard);
        }
        self.enforce_cap();
    }

    pub fn list(&self) -> Vec<IncidentRecord> {
        let Ok(guard) = self.index.lock() else {
            return Vec::new();
        };
        let mut out = guard.clone();
        out.reverse();
        out
    }

    pub fn get(&self, incident_id: &str) -> Option<IncidentRecord> {
        let Ok(guard) = self.index.lock() else {
            return None;
        };
        guard.iter().find(|i| i.incident_id == incident_id).cloned()
    }

    pub fn clear(&self) {
        if let Ok(mut guard) = self.index.lock() {
            guard.clear();
        }
        if let Ok(entries) = fs::read_dir(&self.incidents_dir) {
            for entry in entries.flatten() {
                let _ = fs::remove_file(entry.path());
            }
        }
    }

    pub fn size_bytes(&self) -> u64 {
        dir_size_bytes(&self.incidents_dir)
    }

    fn enforce_cap(&self) {
        while self.size_bytes() > self.max_bytes {
            let removed_id = {
                let Ok(mut guard) = self.index.lock() else {
                    break;
                };
                if guard.is_empty() {
                    break;
                }
                let removed = guard.remove(0);
                let _ = write_atomic_json(&self.incidents_dir.join("incident-index.json"), &*guard);
                removed.incident_id
            };
            let _ = fs::remove_file(self.incidents_dir.join(format!("{removed_id}.json")));
        }
    }
}
