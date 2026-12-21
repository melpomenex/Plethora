//! Development/test-gated fault reproduction harness for exercising real hang & contention paths.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FaultKind {
    SlowIpc,
    BlockedExecutor,
    DbContention,
    LongBackgroundTask,
    MediaStall,
}

pub fn is_fault_harness_allowed() -> bool {
    cfg!(debug_assertions)
        || cfg!(test)
        || std::env::var("PLETHORA_ENABLE_FAULT_HARNESS")
            .ok()
            .as_deref()
            == Some("1")
}
