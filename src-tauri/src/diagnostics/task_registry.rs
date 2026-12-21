//! Centralized background task registry for substantial async/blocking operations.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use std::time::Instant;

pub const COMPLETED_TASK_HISTORY_CAP: usize = 200;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TaskState {
    Queued,
    Running,
    WaitingNetwork,
    WaitingDatabase,
    WaitingResource,
    Cancelling,
    Completed,
    Failed,
    TimedOut,
}

impl TaskState {
    pub fn is_terminal(self) -> bool {
        matches!(self, Self::Completed | Self::Failed | Self::TimedOut)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackgroundTaskRecord {
    pub task_id: String,
    pub task_type: String,
    pub state: TaskState,
    pub start_timestamp: String,
    pub queue_duration_ms: u64,
    pub execution_duration_ms: u64,
    pub progress: Option<f32>,
    pub cancelled: bool,
    pub failure_classification: Option<String>,
    pub correlation_id: Option<String>,
}

struct TaskEntry {
    record: BackgroundTaskRecord,
    created_at: Instant,
    started_at: Option<Instant>,
}

pub struct BackgroundTaskRegistry {
    active: Mutex<HashMap<String, TaskEntry>>,
    history: Mutex<VecDeque<BackgroundTaskRecord>>,
}

impl BackgroundTaskRegistry {
    pub fn new() -> Self {
        Self {
            active: Mutex::new(HashMap::new()),
            history: Mutex::new(VecDeque::with_capacity(COMPLETED_TASK_HISTORY_CAP)),
        }
    }

    pub fn register_queued(
        &self,
        task_type: impl Into<String>,
        correlation_id: Option<String>,
    ) -> String {
        let task_id = uuid::Uuid::new_v4().to_string();
        let entry = TaskEntry {
            record: BackgroundTaskRecord {
                task_id: task_id.clone(),
                task_type: task_type.into(),
                state: TaskState::Queued,
                start_timestamp: chrono::Utc::now().to_rfc3339(),
                queue_duration_ms: 0,
                execution_duration_ms: 0,
                progress: None,
                cancelled: false,
                failure_classification: None,
                correlation_id,
            },
            created_at: Instant::now(),
            started_at: None,
        };
        if let Ok(mut guard) = self.active.lock() {
            guard.insert(task_id.clone(), entry);
        }
        task_id
    }

    pub fn set_state(
        &self,
        task_id: &str,
        state: TaskState,
        progress: Option<f32>,
        failure: Option<String>,
    ) {
        let mut finished: Option<BackgroundTaskRecord> = None;
        if let Ok(mut guard) = self.active.lock() {
            if let Some(entry) = guard.get_mut(task_id) {
                if state == TaskState::Running && entry.started_at.is_none() {
                    entry.started_at = Some(Instant::now());
                    entry.record.queue_duration_ms = entry.created_at.elapsed().as_millis() as u64;
                }
                if let Some(started) = entry.started_at {
                    entry.record.execution_duration_ms = started.elapsed().as_millis() as u64;
                }
                entry.record.state = state;
                if progress.is_some() {
                    entry.record.progress = progress;
                }
                if state == TaskState::Cancelling {
                    entry.record.cancelled = true;
                }
                if failure.is_some() {
                    entry.record.failure_classification = failure;
                }
                if state.is_terminal() {
                    finished = guard.remove(task_id).map(|e| e.record);
                }
            }
        }
        if let Some(rec) = finished {
            if let Ok(mut hist) = self.history.lock() {
                if hist.len() >= COMPLETED_TASK_HISTORY_CAP {
                    hist.pop_front();
                }
                hist.push_back(rec);
            }
        }
    }

    pub fn active_tasks(&self) -> Vec<BackgroundTaskRecord> {
        let Ok(guard) = self.active.try_lock() else {
            return Vec::new();
        };
        guard
            .values()
            .map(|e| {
                let mut r = e.record.clone();
                if let Some(started) = e.started_at {
                    r.execution_duration_ms = started.elapsed().as_millis() as u64;
                } else {
                    r.queue_duration_ms = e.created_at.elapsed().as_millis() as u64;
                }
                r
            })
            .collect()
    }

    pub fn recent_history(&self) -> Vec<BackgroundTaskRecord> {
        let Ok(guard) = self.history.try_lock() else {
            return Vec::new();
        };
        guard.iter().cloned().collect()
    }

    pub fn counts(&self) -> (usize, usize) {
        let Ok(guard) = self.active.try_lock() else {
            return (0, 0);
        };
        let queued = guard
            .values()
            .filter(|e| e.record.state == TaskState::Queued)
            .count();
        let active = guard.len().saturating_sub(queued);
        (active, queued)
    }
}

pub struct TaskGuard {
    registry: Arc<BackgroundTaskRegistry>,
    task_id: String,
    completed: bool,
}

impl TaskGuard {
    pub fn new(
        registry: Arc<BackgroundTaskRegistry>,
        task_type: &str,
        correlation_id: Option<String>,
    ) -> Self {
        let task_id = registry.register_queued(task_type, correlation_id);
        registry.set_state(&task_id, TaskState::Running, None, None);
        Self {
            registry,
            task_id,
            completed: false,
        }
    }

    pub fn id(&self) -> &str {
        &self.task_id
    }

    pub fn finish(mut self, state: TaskState, failure: Option<String>) {
        self.completed = true;
        self.registry
            .set_state(&self.task_id, state, Some(1.0), failure);
    }
}

impl Drop for TaskGuard {
    fn drop(&mut self) {
        if !self.completed {
            self.registry
                .set_state(&self.task_id, TaskState::Completed, None, None);
        }
    }
}
