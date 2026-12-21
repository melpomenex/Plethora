//! Backend IPC latency and outstanding-request tracker.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;

pub const IPC_HISTORY_CAP: usize = 500;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IpcRecord {
    pub correlation_id: String,
    pub command: String,
    pub start_monotonic_ms: u64,
    pub duration_ms: u64,
    pub success: bool,
    pub slow: bool,
    pub error_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingIpcRecord {
    pub correlation_id: String,
    pub command: String,
    pub start_monotonic_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct IpcSummary {
    pub pending_count: usize,
    pub pending: Vec<PendingIpcRecord>,
    pub total_recorded: u64,
    pub slow_count: u64,
    pub failure_count: u64,
    pub avg_latency_ms: f64,
    pub slowest_recent: Vec<IpcRecord>,
}

pub struct IpcTracker {
    pending: Mutex<HashMap<String, PendingIpcRecord>>,
    history: Mutex<VecDeque<IpcRecord>>,
    total_recorded: std::sync::atomic::AtomicU64,
    slow_count: std::sync::atomic::AtomicU64,
    failure_count: std::sync::atomic::AtomicU64,
}

impl IpcTracker {
    pub fn new() -> Self {
        Self {
            pending: Mutex::new(HashMap::new()),
            history: Mutex::new(VecDeque::with_capacity(IPC_HISTORY_CAP)),
            total_recorded: std::sync::atomic::AtomicU64::new(0),
            slow_count: std::sync::atomic::AtomicU64::new(0),
            failure_count: std::sync::atomic::AtomicU64::new(0),
        }
    }

    pub fn record_start(&self, correlation_id: String, command: String, start_monotonic_ms: u64) {
        if let Ok(mut guard) = self.pending.try_lock() {
            guard.insert(
                correlation_id.clone(),
                PendingIpcRecord {
                    correlation_id,
                    command,
                    start_monotonic_ms,
                },
            );
        }
    }

    pub fn record_finish(
        &self,
        correlation_id: &str,
        command: String,
        start_monotonic_ms: u64,
        duration_ms: u64,
        success: bool,
        slow_threshold_ms: u64,
        error_type: Option<String>,
    ) {
        if let Ok(mut guard) = self.pending.try_lock() {
            guard.remove(correlation_id);
        }
        let slow = duration_ms >= slow_threshold_ms;
        self.total_recorded
            .fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        if slow {
            self.slow_count
                .fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        }
        if !success {
            self.failure_count
                .fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        }
        if let Ok(mut hist) = self.history.try_lock() {
            if hist.len() >= IPC_HISTORY_CAP {
                hist.pop_front();
            }
            hist.push_back(IpcRecord {
                correlation_id: correlation_id.to_string(),
                command,
                start_monotonic_ms,
                duration_ms,
                success,
                slow,
                error_type,
            });
        }
    }

    pub fn summary(&self) -> IpcSummary {
        let pending: Vec<PendingIpcRecord> = self
            .pending
            .try_lock()
            .map(|g| g.values().cloned().collect())
            .unwrap_or_default();
        let history: Vec<IpcRecord> = self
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
        slowest.truncate(20);

        IpcSummary {
            pending_count: pending.len(),
            pending,
            total_recorded: self
                .total_recorded
                .load(std::sync::atomic::Ordering::Relaxed),
            slow_count: self.slow_count.load(std::sync::atomic::Ordering::Relaxed),
            failure_count: self
                .failure_count
                .load(std::sync::atomic::Ordering::Relaxed),
            avg_latency_ms,
            slowest_recent: slowest,
        }
    }
}
