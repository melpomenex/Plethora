//! Backup module
//!
//! Handles backup and restore operations

pub mod manager;
mod snapshot;

// Re-export backup manager
pub use manager::BackupManager;
