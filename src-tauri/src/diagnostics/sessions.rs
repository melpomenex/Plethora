//! Persistent session lifecycle tracking and previous-session classification.

use crate::diagnostics::schema::DiagnosticMode;
use crate::diagnostics::writer::{create_private_dir, dir_size_bytes};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExitClassification {
    Active,
    CleanShutdown,
    UnexpectedTermination,
    RecordedPanic,
    FrontendFatalError,
    RecordedHang,
    UnknownTermination,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionRecord {
    pub session_id: String,
    pub app_version: String,
    pub build_id: String,
    pub platform: String,
    pub arch: String,
    pub start_timestamp: String,
    pub shutdown_timestamp: Option<String>,
    pub diagnostic_mode: DiagnosticMode,
    pub exit_classification: ExitClassification,
    pub last_incident_id: Option<String>,
    pub panic_summary: Option<String>,
    pub acknowledged: bool,
}

pub struct SessionTracker {
    sessions_dir: PathBuf,
    current: Mutex<SessionRecord>,
    previous: Mutex<Option<SessionRecord>>,
}

impl SessionTracker {
    pub fn initialize(
        sessions_dir: PathBuf,
        session_id: String,
        diagnostic_mode: DiagnosticMode,
    ) -> Self {
        let _ = create_private_dir(&sessions_dir);
        let current_path = sessions_dir.join("current-session.json");
        let previous_path = sessions_dir.join("previous-session.json");

        // Inspect any leftover current-session.json from the previous run.
        let mut previous: Option<SessionRecord> = fs::read_to_string(&current_path)
            .ok()
            .and_then(|s| serde_json::from_str::<SessionRecord>(&s).ok());

        if let Some(ref mut prev) = previous {
            if prev.exit_classification == ExitClassification::Active {
                prev.exit_classification = if prev.panic_summary.is_some() {
                    ExitClassification::RecordedPanic
                } else if prev.last_incident_id.is_some() {
                    ExitClassification::RecordedHang
                } else {
                    ExitClassification::UnexpectedTermination
                };
            }
            let _ = write_atomic_json(&previous_path, prev);
        } else {
            previous = fs::read_to_string(&previous_path)
                .ok()
                .and_then(|s| serde_json::from_str::<SessionRecord>(&s).ok());
        }

        let record = SessionRecord {
            session_id,
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            build_id: option_env!("PLETHORA_BUILD_ID")
                .or(option_env!("VERGEN_GIT_SHA"))
                .unwrap_or("local")
                .to_string(),
            platform: std::env::consts::OS.to_string(),
            arch: std::env::consts::ARCH.to_string(),
            start_timestamp: chrono::Utc::now().to_rfc3339(),
            shutdown_timestamp: None,
            diagnostic_mode,
            exit_classification: ExitClassification::Active,
            last_incident_id: None,
            panic_summary: None,
            acknowledged: false,
        };
        let _ = write_atomic_json(&current_path, &record);

        Self {
            sessions_dir,
            current: Mutex::new(record),
            previous: Mutex::new(previous),
        }
    }

    pub fn current_session(&self) -> SessionRecord {
        self.current
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|e| e.into_inner().clone())
    }

    pub fn previous_session(&self) -> Option<SessionRecord> {
        self.previous.lock().ok().and_then(|g| g.clone())
    }

    pub fn has_unacknowledged_interruption(&self) -> Option<SessionRecord> {
        let prev = self.previous_session()?;
        if prev.acknowledged {
            return None;
        }
        match prev.exit_classification {
            ExitClassification::UnexpectedTermination
            | ExitClassification::RecordedPanic
            | ExitClassification::FrontendFatalError
            | ExitClassification::RecordedHang
            | ExitClassification::UnknownTermination => Some(prev),
            ExitClassification::Active | ExitClassification::CleanShutdown => None,
        }
    }

    pub fn acknowledge_previous_session(&self) {
        if let Ok(mut prev_guard) = self.previous.lock() {
            if let Some(ref mut prev) = *prev_guard {
                prev.acknowledged = true;
                let _ = write_atomic_json(&self.sessions_dir.join("previous-session.json"), prev);
            }
        }
    }

    pub fn mark_incident(&self, incident_id: &str) {
        if let Ok(mut cur) = self.current.lock() {
            cur.last_incident_id = Some(incident_id.to_string());
            let _ = write_atomic_json(&self.sessions_dir.join("current-session.json"), &*cur);
        }
    }

    pub fn mark_panic(&self, summary: String) {
        if let Ok(mut cur) = self.current.lock() {
            cur.exit_classification = ExitClassification::RecordedPanic;
            cur.panic_summary = Some(summary);
            cur.shutdown_timestamp = Some(chrono::Utc::now().to_rfc3339());
            let _ = write_atomic_json(&self.sessions_dir.join("current-session.json"), &*cur);
        }
    }

    pub fn mark_frontend_fatal(&self, incident_id: &str) {
        if let Ok(mut cur) = self.current.lock() {
            cur.exit_classification = ExitClassification::FrontendFatalError;
            cur.last_incident_id = Some(incident_id.to_string());
            let _ = write_atomic_json(&self.sessions_dir.join("current-session.json"), &*cur);
        }
    }

    pub fn mark_clean_shutdown(&self) {
        if let Ok(mut cur) = self.current.lock() {
            cur.exit_classification = ExitClassification::CleanShutdown;
            cur.shutdown_timestamp = Some(chrono::Utc::now().to_rfc3339());
            let _ = write_atomic_json(&self.sessions_dir.join("current-session.json"), &*cur);
        }
    }

    pub fn sessions_size_bytes(&self) -> u64 {
        dir_size_bytes(&self.sessions_dir)
    }

    pub fn clear(&self) {
        let _ = fs::remove_file(self.sessions_dir.join("previous-session.json"));
        if let Ok(mut prev) = self.previous.lock() {
            *prev = None;
        }
    }
}

pub fn write_atomic_json<T: Serialize>(path: &Path, value: &T) -> std::io::Result<()> {
    let tmp = path.with_extension("json.tmp");
    let data = serde_json::to_string_pretty(value)?;
    fs::write(&tmp, data)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    }
    fs::rename(tmp, path)?;
    Ok(())
}
