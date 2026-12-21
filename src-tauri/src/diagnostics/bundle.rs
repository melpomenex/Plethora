//! Streaming, privacy-redacted diagnostic ZIP bundle exporter.

use crate::diagnostics::config::EffectiveDiagnosticsConfig;
use crate::diagnostics::db::DbSummary;
use crate::diagnostics::graphics_probe::GraphicsEnvironmentInfo;
use crate::diagnostics::incidents::IncidentRecord;
use crate::diagnostics::ipc::IpcSummary;
use crate::diagnostics::metrics::RuntimeMetricSample;
use crate::diagnostics::redaction::redact_bundle_entry;
use crate::diagnostics::schema::{DiagnosticEvent, DiagnosticSubsystem, DIAGNOSTIC_SCHEMA_VERSION};
use crate::diagnostics::sessions::SessionRecord;
use crate::diagnostics::summary::generate_summary_markdown;
use crate::diagnostics::task_registry::BackgroundTaskRecord;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::File;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use zip::write::FileOptions;
use zip::ZipWriter;

pub const DEFAULT_MAX_BUNDLE_BYTES: u64 = 50 * 1024 * 1024;

#[derive(Debug, Clone, Deserialize)]
pub struct BundleExportOptions {
    pub destination_path: PathBuf,
    #[serde(default)]
    pub excluded_categories: Vec<String>,
    pub max_bytes: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BundlePreview {
    pub included_categories: Vec<String>,
    pub excluded_categories: Vec<String>,
    pub estimated_bytes: u64,
    pub event_count: usize,
    pub incident_count: usize,
    pub privacy_redaction_active: bool,
    pub time_range_start: Option<String>,
    pub time_range_end: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BundleExportResult {
    pub path: String,
    pub total_bytes: u64,
    pub entry_count: usize,
    pub truncated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BundleManifest {
    pub schema_version: u32,
    pub generated_at: String,
    pub app_version: String,
    pub platform: String,
    pub session_id: String,
    pub included_categories: Vec<String>,
    pub excluded_categories: Vec<String>,
    pub privacy_redacted: bool,
}

pub fn all_bundle_categories() -> Vec<String> {
    vec![
        "application".to_string(),
        "system".to_string(),
        "logs".to_string(),
        "performance".to_string(),
        "tasks".to_string(),
        "incidents".to_string(),
        "sessions".to_string(),
        "investigation".to_string(),
    ]
}

pub fn validate_archive_entry_path(entry: &str) -> Result<(), String> {
    if entry.is_empty() || entry.starts_with('/') || entry.starts_with('\\') {
        return Err(format!("Unsafe archive entry path: {entry}"));
    }
    let path = Path::new(entry);
    for comp in path.components() {
        match comp {
            Component::Normal(_) => {}
            _ => {
                return Err(format!(
                    "Path traversal or unsafe component in archive entry: {entry}"
                ))
            }
        }
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
pub fn export_diagnostic_bundle(
    options: &BundleExportOptions,
    cancel_flag: &Arc<AtomicBool>,
    config: &EffectiveDiagnosticsConfig,
    session: &SessionRecord,
    previous_session: Option<&SessionRecord>,
    graphics: &GraphicsEnvironmentInfo,
    events: &[DiagnosticEvent],
    incidents: &[IncidentRecord],
    metrics: &[RuntimeMetricSample],
    ipc: &IpcSummary,
    db: &DbSummary,
    active_tasks: &[BackgroundTaskRecord],
    task_history: &[BackgroundTaskRecord],
    dropped_events: u64,
    writer_errors: u64,
) -> Result<BundleExportResult, String> {
    let excluded: HashSet<String> = options
        .excluded_categories
        .iter()
        .map(|s| s.to_ascii_lowercase())
        .collect();
    let included: Vec<String> = all_bundle_categories()
        .into_iter()
        .filter(|c| !excluded.contains(c))
        .collect();

    if let Some(parent) = options.destination_path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create destination dir: {e}"))?;
    }

    let tmp_path = options.destination_path.with_extension("zip.tmp");
    let file = File::create(&tmp_path).map_err(|e| format!("Failed to create bundle file: {e}"))?;
    let mut zip = ZipWriter::new(file);
    let zip_opts = FileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let max_bytes = options.max_bytes.unwrap_or(DEFAULT_MAX_BUNDLE_BYTES);
    let mut written_bytes: u64 = 0;
    let mut entry_count: usize = 0;
    let mut truncated = false;

    let mut add_entry = |name: &str, raw_content: &str| -> Result<(), String> {
        if cancel_flag.load(Ordering::Relaxed) {
            return Err("Export cancelled by user".to_string());
        }
        validate_archive_entry_path(name)?;
        let safe = redact_bundle_entry(name, raw_content)?;
        if written_bytes + safe.len() as u64 > max_bytes {
            truncated = true;
            return Ok(());
        }
        zip.start_file(name, zip_opts)
            .map_err(|e| format!("Zip start_file error: {e}"))?;
        zip.write_all(safe.as_bytes())
            .map_err(|e| format!("Zip write error: {e}"))?;
        written_bytes += safe.len() as u64;
        entry_count += 1;
        Ok(())
    };

    let manifest = BundleManifest {
        schema_version: DIAGNOSTIC_SCHEMA_VERSION,
        generated_at: chrono::Utc::now().to_rfc3339(),
        app_version: session.app_version.clone(),
        platform: session.platform.clone(),
        session_id: session.session_id.clone(),
        included_categories: included.clone(),
        excluded_categories: options.excluded_categories.clone(),
        privacy_redacted: true,
    };

    let result: Result<(), String> = (|| {
        add_entry(
            "manifest.json",
            &serde_json::to_string_pretty(&manifest).unwrap_or_default(),
        )?;
        add_entry(
            "README.md",
            "# Plethora Diagnostic Bundle\n\nGenerated locally by Plethora. Start with `summary.md` for an overview, then inspect `incidents/` and `logs/`.\n",
        )?;
        let summary_md = generate_summary_markdown(
            session,
            previous_session,
            graphics,
            events,
            incidents,
            metrics,
            ipc,
            db,
            active_tasks,
            dropped_events,
            writer_errors,
        );
        add_entry("summary.md", &summary_md)?;

        if !excluded.contains("application") {
            let version_json = serde_json::json!({
                "app_version": session.app_version,
                "build_id": session.build_id,
            });
            add_entry(
                "application/version.json",
                &serde_json::to_string_pretty(&version_json).unwrap_or_default(),
            )?;
            add_entry(
                "application/settings-redacted.json",
                &serde_json::to_string_pretty(config).unwrap_or_default(),
            )?;
        }

        if !excluded.contains("system") {
            let env_json = serde_json::json!({
                "os": std::env::consts::OS,
                "arch": std::env::consts::ARCH,
                "family": std::env::consts::FAMILY,
            });
            add_entry(
                "system/environment.json",
                &serde_json::to_string_pretty(&env_json).unwrap_or_default(),
            )?;
            add_entry(
                "system/graphics.json",
                &serde_json::to_string_pretty(graphics).unwrap_or_default(),
            )?;
        }

        if !excluded.contains("logs") {
            let mut all_jsonl = String::new();
            let mut media_jsonl = String::new();
            for ev in events {
                if let Ok(line) = serde_json::to_string(ev) {
                    all_jsonl.push_str(&line);
                    all_jsonl.push('\n');
                    if ev.subsystem == DiagnosticSubsystem::Media {
                        media_jsonl.push_str(&line);
                        media_jsonl.push('\n');
                    }
                }
            }
            add_entry("logs/application.jsonl", &all_jsonl)?;
            add_entry("logs/media.jsonl", &media_jsonl)?;
        }

        if !excluded.contains("performance") {
            let mut csv = String::from("timestamp,monotonic_ms,process_cpu_percent,process_rss_bytes,system_cpu_percent,frontend_lag_ms,backend_lag_ms,avg_ipc_ms,avg_db_ms\n");
            for m in metrics {
                csv.push_str(&format!(
                    "{},{},{:.2},{},{:.2},{},{},{:.2},{:.2}\n",
                    m.timestamp,
                    m.monotonic_ms,
                    m.process_cpu_percent,
                    m.process_rss_bytes,
                    m.system_cpu_percent,
                    m.frontend_lag_ms,
                    m.backend_lag_ms,
                    m.avg_ipc_latency_ms,
                    m.avg_db_latency_ms
                ));
            }
            add_entry("performance/metrics.csv", &csv)?;
            add_entry(
                "performance/ipc-summary.json",
                &serde_json::to_string_pretty(ipc).unwrap_or_default(),
            )?;
            add_entry(
                "performance/database-summary.json",
                &serde_json::to_string_pretty(db).unwrap_or_default(),
            )?;
        }

        if !excluded.contains("tasks") {
            let tasks_json = serde_json::json!({
                "active": active_tasks,
                "recent_history": task_history,
            });
            add_entry(
                "tasks/background-tasks.json",
                &serde_json::to_string_pretty(&tasks_json).unwrap_or_default(),
            )?;
        }

        if !excluded.contains("incidents") {
            add_entry(
                "incidents/incident-index.json",
                &serde_json::to_string_pretty(incidents).unwrap_or_default(),
            )?;
        }

        if !excluded.contains("sessions") {
            add_entry(
                "sessions/current-session.json",
                &serde_json::to_string_pretty(session).unwrap_or_default(),
            )?;
            if let Some(prev) = previous_session {
                add_entry(
                    "sessions/previous-session.json",
                    &serde_json::to_string_pretty(prev).unwrap_or_default(),
                )?;
            }
        }

        if !excluded.contains("investigation") {
            if let Some(ref inv) = config.active_investigation {
                add_entry(
                    "investigation/configuration.json",
                    &serde_json::to_string_pretty(inv).unwrap_or_default(),
                )?;
            }
        }

        Ok(())
    })();

    if let Err(err) = result {
        drop(zip);
        let _ = std::fs::remove_file(&tmp_path);
        return Err(err);
    }

    zip.finish().map_err(|e| format!("Zip finish error: {e}"))?;
    std::fs::rename(&tmp_path, &options.destination_path)
        .map_err(|e| format!("Failed to finalize bundle archive: {e}"))?;
    let total_bytes = std::fs::metadata(&options.destination_path)
        .map(|m| m.len())
        .unwrap_or(written_bytes);

    Ok(BundleExportResult {
        path: options.destination_path.display().to_string(),
        total_bytes,
        entry_count,
        truncated,
    })
}
