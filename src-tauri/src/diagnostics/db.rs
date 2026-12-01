//! SQLite observability tracker (zero raw SQL params or user content).

use serde::Serialize;
use std::collections::VecDeque;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

pub const DB_HISTORY_CAP: usize = 300;

#[derive(Debug, Clone, Serialize)]
pub struct DbOperationRecord {
    pub category: String,
    pub duration_ms: u64,
    pub success: bool,
    pub slow: bool,
    pub error_class: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DbSummary {
    pub total_operations: u64,
    pub slow_operations: u64,
    pub busy_locked_errors: u64,
    pub timeout_errors: u64,
    pub avg_latency_ms: f64,
    pub db_file_bytes: Option<u64>,
    pub wal_file_bytes: Option<u64>,
    pub slowest_recent: Vec<DbOperationRecord>,
}

pub struct DbTracker {
    history: Mutex<VecDeque<DbOperationRecord>>,
    total_operations: AtomicU64,
    slow_operations: AtomicU64,
    busy_locked_errors: AtomicU64,
    timeout_errors: AtomicU64,
    db_path: Mutex<Option<std::path::PathBuf>>,
}

impl DbTracker {
    pub fn new() -> Self {
        Self {
            history: Mutex::new(VecDeque::with_capacity(DB_HISTORY_CAP)),
            total_operations: AtomicU64::new(0),
            slow_operations: AtomicU64::new(0),
            busy_locked_errors: AtomicU64::new(0),
            timeout_errors: AtomicU64::new(0),
            db_path: Mutex::new(None),
        }
    }

    pub fn set_db_path(&self, path: &Path) {
        if let Ok(mut g) = self.db_path.lock() {
            *g = Some(path.to_path_buf());
        }
    }

    pub fn record(
        &self,
        category: &str,
        duration_ms: u64,
        success: bool,
        slow_threshold_ms: u64,
        error_class: Option<&str>,
    ) {
        self.total_operations.fetch_add(1, Ordering::Relaxed);
        let slow = duration_ms >= slow_threshold_ms;
        if slow {
            self.slow_operations.fetch_add(1, Ordering::Relaxed);
        }
        if let Some(err) = error_class {
            let lower = err.to_ascii_lowercase();
            if lower.contains("busy") || lower.contains("locked") {
                self.busy_locked_errors.fetch_add(1, Ordering::Relaxed);
            }
            if lower.contains("timeout") {
                self.timeout_errors.fetch_add(1, Ordering::Relaxed);
            }
        }
        if let Ok(mut hist) = self.history.try_lock() {
            if hist.len() >= DB_HISTORY_CAP {
                hist.pop_front();
            }
            hist.push_back(DbOperationRecord {
                category: category.to_string(),
                duration_ms,
                success,
                slow,
                error_class: error_class.map(|s| s.to_string()),
            });
        }
    }

    pub fn summary(&self) -> DbSummary {
        let history: Vec<DbOperationRecord> = self
            .history
            .try_lock()
            .map(|g| g.iter().cloned().collect())
            .unwrap_or_default();
        let avg_latency_ms = if history.is_empty() {
            0.0
        } else {
            history.iter().map(|r| r.duration_ms as f64).sum::<f64>() / history.len() as f64
        };
        let mut slowest = history;
        slowest.sort_by(|a, b| b.duration_ms.cmp(&a.duration_ms));
        slowest.truncate(15);

        let (db_file_bytes, wal_file_bytes) = self
            .db_path
            .try_lock()
            .ok()
            .and_then(|g| g.clone())
            .map(|p| {
                let db = std::fs::metadata(&p).ok().map(|m| m.len());
                let mut wal_os = p.as_os_str().to_owned();
                wal_os.push("-wal");
                let wal = std::fs::metadata(std::path::PathBuf::from(wal_os))
                    .ok()
                    .map(|m| m.len());
                (db, wal)
            })
            .unwrap_or((None, None));

        DbSummary {
            total_operations: self.total_operations.load(Ordering::Relaxed),
            slow_operations: self.slow_operations.load(Ordering::Relaxed),
            busy_locked_errors: self.busy_locked_errors.load(Ordering::Relaxed),
            timeout_errors: self.timeout_errors.load(Ordering::Relaxed),
            avg_latency_ms,
            db_file_bytes,
            wal_file_bytes,
            slowest_recent: slowest,
        }
    }
}
