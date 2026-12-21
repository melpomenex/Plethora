//! Centralized local-first diagnostics, observability, and hang detection service.

pub mod bundle;
pub mod config;
pub mod db;
pub mod fault_harness;
pub mod graphics_probe;
pub mod incidents;
pub mod ipc;
pub mod metrics;
pub mod redaction;
pub mod schema;
pub mod sessions;
pub mod summary;
pub mod task_registry;
pub mod watchdog;
pub mod writer;

use bundle::{
    all_bundle_categories, export_diagnostic_bundle, BundleExportOptions, BundleExportResult,
    BundlePreview,
};
use config::{
    load_preferences, resolve_effective_config, save_preferences, CliDiagnosticsArgs,
    DiagnosticsPreferences, EffectiveDiagnosticsConfig, EnvDiagnosticsOverrides,
    InvestigationState, DEFAULT_MAX_INCIDENT_BYTES, DEFAULT_MAX_LOG_BYTES,
};
use db::{DbSummary, DbTracker};
use fault_harness::{is_fault_harness_allowed, FaultKind};
use graphics_probe::{probe_graphics_environment, sample_gpu_metrics, GraphicsEnvironmentInfo};
use incidents::{IncidentKind, IncidentRecord, IncidentStore, PRE_INCIDENT_WINDOW_MS};
use ipc::{IpcSummary, IpcTracker};
use metrics::{RuntimeMetricSample, RuntimeMetricsCollector};
use once_cell::sync::OnceCell;
use redaction::redact_string;
use schema::{
    DiagnosticEvent, DiagnosticLevel, DiagnosticMode, DiagnosticSubsystem,
    FrontendDiagnosticEventInput, InvestigationPreset, DIAGNOSTIC_SCHEMA_VERSION,
};
use serde::{Deserialize, Serialize};
use sessions::{SessionRecord, SessionTracker};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use task_registry::{BackgroundTaskRecord, BackgroundTaskRegistry, TaskGuard, TaskState};
use watchdog::{
    spawn_watchdog_thread, AppLifecycleState, FrontendHeartbeatPayload, HealthSnapshot,
    WatchdogState,
};
use writer::{DiagnosticWriter, EventQuery, EventQueryResult, StorageUsage};

static GLOBAL_DIAGNOSTICS: OnceCell<Arc<DiagnosticsService>> = OnceCell::new();

pub fn global_diagnostics() -> Option<&'static Arc<DiagnosticsService>> {
    GLOBAL_DIAGNOSTICS.get()
}

pub struct DiagnosticsService {
    root_dir: PathBuf,
    prefs: Mutex<DiagnosticsPreferences>,
    env: EnvDiagnosticsOverrides,
    cli: CliDiagnosticsArgs,
    pub writer: Arc<DiagnosticWriter>,
    pub watchdog: Arc<WatchdogState>,
    pub metrics: Arc<RuntimeMetricsCollector>,
    pub tasks: Arc<BackgroundTaskRegistry>,
    pub ipc: Arc<IpcTracker>,
    pub db: Arc<DbTracker>,
    pub sessions: Arc<SessionTracker>,
    pub incidents: Arc<IncidentStore>,
    graphics_info: GraphicsEnvironmentInfo,
    export_cancel: Arc<AtomicBool>,
}

impl DiagnosticsService {
    pub fn initialize(
        root_dir: PathBuf,
        cli: CliDiagnosticsArgs,
        tokio_handle: Option<tokio::runtime::Handle>,
    ) -> Arc<Self> {
        let _ = writer::create_private_dir(&root_dir);
        let mut prefs = load_preferences(&root_dir);
        let env = EnvDiagnosticsOverrides::from_env();

        // Clear any expired persisted investigation on startup.
        let now_ms = chrono::Utc::now().timestamp_millis();
        if prefs
            .active_investigation
            .as_ref()
            .is_some_and(|i| i.expires_at_ms <= now_ms)
        {
            if let Some(inv) = prefs.active_investigation.take() {
                prefs.mode = inv.previous_mode;
                prefs.global_level = inv.previous_global_level;
                prefs.subsystem_levels = inv.previous_subsystem_levels;
                let _ = save_preferences(&root_dir, &prefs);
            }
        }

        // Apply CLI/env preset if requested on startup.
        if let Some(preset) = cli.preset.or(env.preset) {
            let duration = cli.duration_minutes.unwrap_or(15);
            let inv = InvestigationState {
                id: uuid::Uuid::new_v4().to_string(),
                preset,
                started_at_ms: now_ms,
                expires_at_ms: now_ms + (duration as i64) * 60_000,
                duration_minutes: duration,
                subsystems: preset.default_subsystems(),
                level: cli.level.or(env.level).unwrap_or(DiagnosticLevel::Debug),
                previous_mode: prefs.mode,
                previous_global_level: prefs.global_level,
                previous_subsystem_levels: prefs.subsystem_levels.clone(),
            };
            prefs.active_investigation = Some(inv);
        }

        let effective = resolve_effective_config(&prefs, &env, &cli);
        let session_id = uuid::Uuid::new_v4().to_string();

        let writer = Arc::new(DiagnosticWriter::new(
            root_dir.join("logs"),
            DEFAULT_MAX_LOG_BYTES,
        ));
        writer.enforce_retention(effective.retention_days);

        let watchdog = Arc::new(WatchdogState::new());
        let metrics = Arc::new(RuntimeMetricsCollector::new());
        let tasks = Arc::new(BackgroundTaskRegistry::new());
        let ipc = Arc::new(IpcTracker::new());
        let db = Arc::new(DbTracker::new());
        let sessions = Arc::new(SessionTracker::initialize(
            root_dir.join("sessions"),
            session_id,
            effective.mode,
        ));
        let incidents = Arc::new(IncidentStore::new(
            root_dir.join("incidents"),
            DEFAULT_MAX_INCIDENT_BYTES,
        ));
        let graphics_info = probe_graphics_environment();

        // If previous session ended unexpectedly and didn't already record a hang/panic,
        // create an unexpected_termination incident so it is inspectable & exportable.
        if let Some(prev) = sessions.has_unacknowledged_interruption() {
            if prev.last_incident_id.is_none() {
                let inc = IncidentRecord {
                    incident_id: uuid::Uuid::new_v4().to_string(),
                    session_id: prev.session_id.clone(),
                    kind: if prev.panic_summary.is_some() {
                        IncidentKind::RecordedPanic
                    } else {
                        IncidentKind::UnexpectedTermination
                    },
                    severity: DiagnosticLevel::Warn,
                    timestamp: chrono::Utc::now().to_rfc3339(),
                    monotonic_ms: 0,
                    duration_ms: 0,
                    detection_method: "previous_session_exit_check".to_string(),
                    recovered: false,
                    recovery_timestamp: None,
                    uncertainty: "Previous session did not record a clean shutdown; cause may be forced termination, OS kill, power loss, or an unhandled crash.".to_string(),
                    supporting_evidence: BTreeMap::new(),
                    timeline: Vec::new(),
                    active_tasks_snapshot: Vec::new(),
                    pending_ipc_snapshot: Vec::new(),
                    environment_summary: BTreeMap::new(),
                };
                incidents.record_or_update(inc);
            }
        }

        spawn_watchdog_thread(
            Arc::clone(&watchdog),
            Arc::clone(&writer),
            Arc::clone(&incidents),
            Arc::clone(&sessions),
            tokio_handle,
        );

        let svc = Arc::new(Self {
            root_dir,
            prefs: Mutex::new(prefs),
            env,
            cli,
            writer,
            watchdog,
            metrics,
            tasks,
            ipc,
            db,
            sessions,
            incidents,
            graphics_info,
            export_cancel: Arc::new(AtomicBool::new(false)),
        });

        let _ = GLOBAL_DIAGNOSTICS.set(Arc::clone(&svc));

        // Spawn lightweight background sampler for runtime metrics & investigation expiry.
        let svc_bg = Arc::clone(&svc);
        let _ = std::thread::Builder::new()
            .name("plethora-diag-metrics".to_string())
            .spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_secs(2));
                if svc_bg.watchdog.lifecycle() == AppLifecycleState::ShuttingDown {
                    break;
                }
                svc_bg.check_investigation_expiry();
                svc_bg.collect_metrics_sample();
            });

        svc.emit(
            DiagnosticLevel::Info,
            DiagnosticSubsystem::AppLifecycle,
            "diagnostics",
            "diagnostics_service_initialized",
            None,
            None,
            BTreeMap::new(),
        );

        svc
    }

    pub fn effective_config(&self) -> EffectiveDiagnosticsConfig {
        let prefs = self.prefs.lock().map(|g| g.clone()).unwrap_or_default();
        resolve_effective_config(&prefs, &self.env, &self.cli)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn emit(
        &self,
        level: DiagnosticLevel,
        subsystem: DiagnosticSubsystem,
        component: &str,
        event: &str,
        correlation_id: Option<String>,
        duration_ms: Option<u64>,
        metadata: BTreeMap<String, serde_json::Value>,
    ) {
        let cfg = self.effective_config();
        if !cfg.should_log(subsystem, level) {
            return;
        }
        let ev = DiagnosticEvent {
            schema_version: DIAGNOSTIC_SCHEMA_VERSION,
            timestamp: chrono::Utc::now().to_rfc3339(),
            monotonic_ms: self.watchdog.monotonic_ms(),
            session_id: self.sessions.current_session().session_id,
            event_id: uuid::Uuid::new_v4().to_string(),
            correlation_id,
            level,
            subsystem,
            component: component.to_string(),
            event: event.to_string(),
            duration_ms,
            suppressed_count: None,
            metadata,
        };
        self.writer.record(ev);
    }

    pub fn collect_metrics_sample(&self) -> RuntimeMetricSample {
        let health = self.watchdog.snapshot();
        let (active_tasks, queued_tasks) = self.tasks.counts();
        let ipc_summary = self.ipc.summary();
        let db_summary = self.db.summary();
        let storage = self.storage_usage();
        let (gpu_util, gpu_mem) = sample_gpu_metrics();

        self.metrics.sample(
            self.watchdog.monotonic_ms(),
            health.last_frontend_heartbeat_age_ms,
            health.last_backend_probe_lag_ms,
            active_tasks,
            queued_tasks,
            ipc_summary.pending_count,
            ipc_summary.avg_latency_ms,
            db_summary.avg_latency_ms,
            storage.total_bytes,
            gpu_util,
            gpu_mem,
        )
    }

    pub fn check_investigation_expiry(&self) {
        let now_ms = chrono::Utc::now().timestamp_millis();
        let mut expired = false;
        if let Ok(mut prefs) = self.prefs.lock() {
            if prefs
                .active_investigation
                .as_ref()
                .is_some_and(|i| i.expires_at_ms <= now_ms)
            {
                if let Some(inv) = prefs.active_investigation.take() {
                    prefs.mode = inv.previous_mode;
                    prefs.global_level = inv.previous_global_level;
                    prefs.subsystem_levels = inv.previous_subsystem_levels;
                    let _ = save_preferences(&self.root_dir, &prefs);
                    expired = true;
                }
            }
        }
        if expired {
            self.emit(
                DiagnosticLevel::Info,
                DiagnosticSubsystem::AppLifecycle,
                "investigation",
                "investigation_expired_restored_config",
                None,
                None,
                BTreeMap::new(),
            );
        }
    }

    pub fn update_preferences(
        &self,
        mut new_prefs: DiagnosticsPreferences,
    ) -> EffectiveDiagnosticsConfig {
        if let Ok(mut prefs) = self.prefs.lock() {
            new_prefs.active_investigation = prefs.active_investigation.clone();
            *prefs = new_prefs;
            let _ = save_preferences(&self.root_dir, &prefs);
            self.writer.set_max_log_bytes(prefs.max_total_bytes / 2);
            self.writer.enforce_retention(prefs.retention_days);
        }
        self.effective_config()
    }

    pub fn start_investigation(
        &self,
        preset: InvestigationPreset,
        duration_minutes: u32,
        custom_subsystems: Option<Vec<DiagnosticSubsystem>>,
        level: Option<DiagnosticLevel>,
    ) -> EffectiveDiagnosticsConfig {
        let now_ms = chrono::Utc::now().timestamp_millis();
        let subsystems = match custom_subsystems {
            Some(list) if !list.is_empty() => list,
            _ => preset.default_subsystems(),
        };
        if let Ok(mut prefs) = self.prefs.lock() {
            let prev_mode = prefs
                .active_investigation
                .as_ref()
                .map(|i| i.previous_mode)
                .unwrap_or(prefs.mode);
            let prev_lvl = prefs
                .active_investigation
                .as_ref()
                .map(|i| i.previous_global_level)
                .unwrap_or(prefs.global_level);
            let prev_subs = prefs
                .active_investigation
                .as_ref()
                .map(|i| i.previous_subsystem_levels.clone())
                .unwrap_or_else(|| prefs.subsystem_levels.clone());

            prefs.active_investigation = Some(InvestigationState {
                id: uuid::Uuid::new_v4().to_string(),
                preset,
                started_at_ms: now_ms,
                expires_at_ms: now_ms + (duration_minutes.clamp(1, 120) as i64) * 60_000,
                duration_minutes: duration_minutes.clamp(1, 120),
                subsystems,
                level: level.unwrap_or(DiagnosticLevel::Debug),
                previous_mode: prev_mode,
                previous_global_level: prev_lvl,
                previous_subsystem_levels: prev_subs,
            });
            let _ = save_preferences(&self.root_dir, &prefs);
        }
        self.emit(
            DiagnosticLevel::Info,
            DiagnosticSubsystem::AppLifecycle,
            "investigation",
            "investigation_started",
            None,
            None,
            BTreeMap::new(),
        );
        self.effective_config()
    }

    pub fn stop_investigation(&self) -> EffectiveDiagnosticsConfig {
        if let Ok(mut prefs) = self.prefs.lock() {
            if let Some(inv) = prefs.active_investigation.take() {
                prefs.mode = inv.previous_mode;
                prefs.global_level = inv.previous_global_level;
                prefs.subsystem_levels = inv.previous_subsystem_levels;
                let _ = save_preferences(&self.root_dir, &prefs);
            }
        }
        self.emit(
            DiagnosticLevel::Info,
            DiagnosticSubsystem::AppLifecycle,
            "investigation",
            "investigation_stopped",
            None,
            None,
            BTreeMap::new(),
        );
        self.effective_config()
    }

    pub fn storage_usage(&self) -> StorageUsage {
        let logs_bytes = self.writer.logs_size_bytes();
        let incidents_bytes = self.incidents.size_bytes();
        let sessions_bytes = self.sessions.sessions_size_bytes();
        let writer_errors = self.writer.writer_errors();
        StorageUsage {
            logs_bytes,
            incidents_bytes,
            sessions_bytes,
            total_bytes: logs_bytes + incidents_bytes + sessions_bytes,
            dropped_events: self.writer.dropped_events(),
            writer_errors,
            writer_healthy: writer_errors == 0,
        }
    }

    pub fn clear_storage(&self, scope: &str) {
        match scope {
            "logs" => self.writer.clear_logs(),
            "incidents" => self.incidents.clear(),
            "all" => {
                self.writer.clear_logs();
                self.incidents.clear();
                self.sessions.clear();
            }
            "reset_settings" => {
                if let Ok(mut prefs) = self.prefs.lock() {
                    *prefs = DiagnosticsPreferences::default();
                    let _ = save_preferences(&self.root_dir, &prefs);
                }
            }
            _ => {}
        }
    }

    pub fn preview_bundle(&self, excluded_categories: Vec<String>) -> BundlePreview {
        let excluded_lower: std::collections::HashSet<String> = excluded_categories
            .iter()
            .map(|s| s.to_ascii_lowercase())
            .collect();
        let included = all_bundle_categories()
            .into_iter()
            .filter(|c| !excluded_lower.contains(c))
            .collect();
        let events = self.writer.recent_events(2000);
        let incidents = self.incidents.list();
        let storage = self.storage_usage();
        BundlePreview {
            included_categories: included,
            excluded_categories,
            estimated_bytes: (storage.total_bytes / 4).max(16 * 1024),
            event_count: events.len(),
            incident_count: incidents.len(),
            privacy_redaction_active: true,
            time_range_start: events.first().map(|e| e.timestamp.clone()),
            time_range_end: events.last().map(|e| e.timestamp.clone()),
        }
    }

    pub fn export_bundle(
        &self,
        options: BundleExportOptions,
    ) -> Result<BundleExportResult, String> {
        self.export_cancel.store(false, Ordering::Relaxed);
        let cfg = self.effective_config();
        let session = self.sessions.current_session();
        let prev = self.sessions.previous_session();
        let events = self.writer.recent_events(2000);
        let incidents = self.incidents.list();
        let metrics = self.metrics.history(None, self.watchdog.monotonic_ms());
        let ipc = self.ipc.summary();
        let db = self.db.summary();
        let active_tasks = self.tasks.active_tasks();
        let task_history = self.tasks.recent_history();

        export_diagnostic_bundle(
            &options,
            &self.export_cancel,
            &cfg,
            &session,
            prev.as_ref(),
            &self.graphics_info,
            &events,
            &incidents,
            &metrics,
            &ipc,
            &db,
            &active_tasks,
            &task_history,
            self.writer.dropped_events(),
            self.writer.writer_errors(),
        )
    }

    pub fn record_panic(&self, panic_msg: &str) {
        let redacted = redact_string(panic_msg);
        self.sessions.mark_panic(redacted.clone());
        let now = self.watchdog.monotonic_ms();
        let timeline = self
            .writer
            .events_since_monotonic(now.saturating_sub(PRE_INCIDENT_WINDOW_MS));
        let mut evidence = BTreeMap::new();
        evidence.insert("panic".to_string(), serde_json::json!(redacted));
        let inc = IncidentRecord {
            incident_id: uuid::Uuid::new_v4().to_string(),
            session_id: self.sessions.current_session().session_id,
            kind: IncidentKind::RecordedPanic,
            severity: DiagnosticLevel::Error,
            timestamp: chrono::Utc::now().to_rfc3339(),
            monotonic_ms: now,
            duration_ms: 0,
            detection_method: "rust_panic_hook".to_string(),
            recovered: false,
            recovery_timestamp: None,
            uncertainty: "In-process panic hook captured sanitized panic payload.".to_string(),
            supporting_evidence: evidence,
            timeline,
            active_tasks_snapshot: Vec::new(),
            pending_ipc_snapshot: Vec::new(),
            environment_summary: BTreeMap::new(),
        };
        self.incidents.record_or_update(inc);
    }

    pub fn shutdown(&self) {
        self.watchdog.request_shutdown();
        self.sessions.mark_clean_shutdown();
    }

    pub fn root_dir(&self) -> &PathBuf {
        &self.root_dir
    }

    pub fn graphics_info(&self) -> &GraphicsEnvironmentInfo {
        &self.graphics_info
    }
}

#[derive(Debug, Serialize)]
pub struct DiagnosticsOverview {
    pub config: EffectiveDiagnosticsConfig,
    pub health: HealthSnapshot,
    pub storage: StorageUsage,
    pub graphics: GraphicsEnvironmentInfo,
    pub session: SessionRecord,
    pub ipc: IpcSummary,
    pub db: DbSummary,
    pub active_tasks: Vec<BackgroundTaskRecord>,
    pub task_history: Vec<BackgroundTaskRecord>,
}

#[derive(Debug, Deserialize)]
pub struct StartInvestigationArgs {
    pub preset: InvestigationPreset,
    pub duration_minutes: u32,
    pub subsystems: Option<Vec<DiagnosticSubsystem>>,
    pub level: Option<DiagnosticLevel>,
}

#[tauri::command]
pub fn diagnostics_get_overview() -> Result<DiagnosticsOverview, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(DiagnosticsOverview {
        config: svc.effective_config(),
        health: svc.watchdog.snapshot(),
        storage: svc.storage_usage(),
        graphics: svc.graphics_info().clone(),
        session: svc.sessions.current_session(),
        ipc: svc.ipc.summary(),
        db: svc.db.summary(),
        active_tasks: svc.tasks.active_tasks(),
        task_history: svc.tasks.recent_history(),
    })
}

#[tauri::command]
pub fn diagnostics_set_preferences(
    preferences: DiagnosticsPreferences,
) -> Result<EffectiveDiagnosticsConfig, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.update_preferences(preferences))
}

#[tauri::command]
pub fn diagnostics_start_investigation(
    args: StartInvestigationArgs,
) -> Result<EffectiveDiagnosticsConfig, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.start_investigation(
        args.preset,
        args.duration_minutes,
        args.subsystems,
        args.level,
    ))
}

#[tauri::command]
pub fn diagnostics_stop_investigation() -> Result<EffectiveDiagnosticsConfig, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.stop_investigation())
}

#[tauri::command]
pub fn diagnostics_emit_events(events: Vec<FrontendDiagnosticEventInput>) -> Result<(), String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    for ev in events.into_iter().take(128) {
        svc.emit(
            ev.level,
            ev.subsystem,
            &ev.component,
            &ev.event,
            ev.correlation_id,
            ev.duration_ms,
            ev.metadata,
        );
    }
    Ok(())
}

#[tauri::command]
pub fn diagnostics_query_events(query: EventQuery) -> Result<EventQueryResult, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.writer.query(&query))
}

#[tauri::command]
pub fn diagnostics_frontend_heartbeat(payload: FrontendHeartbeatPayload) -> Result<(), String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    svc.watchdog.record_frontend_heartbeat(payload);
    Ok(())
}

#[tauri::command]
pub fn diagnostics_report_lifecycle(state: AppLifecycleState) -> Result<(), String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    svc.watchdog.set_lifecycle(state);
    Ok(())
}

#[tauri::command]
pub fn diagnostics_record_ipc_metric(
    correlation_id: String,
    command: String,
    start_monotonic_ms: u64,
    duration_ms: u64,
    success: bool,
    error_type: Option<String>,
) -> Result<(), String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    let threshold = svc.effective_config().slow_ipc_threshold_ms;
    svc.ipc.record_finish(
        &correlation_id,
        command.clone(),
        start_monotonic_ms,
        duration_ms,
        success,
        threshold,
        error_type.clone(),
    );
    if duration_ms >= threshold || !success {
        let mut meta = BTreeMap::new();
        meta.insert("command".to_string(), serde_json::json!(command));
        if let Some(et) = error_type {
            meta.insert("error_type".to_string(), serde_json::json!(et));
        }
        svc.emit(
            if !success {
                DiagnosticLevel::Warn
            } else {
                DiagnosticLevel::Info
            },
            DiagnosticSubsystem::Ipc,
            "tauri_ipc",
            if !success {
                "ipc_call_failed"
            } else {
                "ipc_call_slow"
            },
            Some(correlation_id),
            Some(duration_ms),
            meta,
        );
    }
    Ok(())
}

#[tauri::command]
pub fn diagnostics_get_metrics(window_ms: Option<u64>) -> Result<Vec<RuntimeMetricSample>, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.metrics.history(window_ms, svc.watchdog.monotonic_ms()))
}

#[tauri::command]
pub fn diagnostics_get_incidents() -> Result<Vec<IncidentRecord>, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.incidents.list())
}

#[tauri::command]
pub fn diagnostics_get_previous_session() -> Result<Option<SessionRecord>, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.sessions.has_unacknowledged_interruption())
}

#[tauri::command]
pub fn diagnostics_acknowledge_previous_session() -> Result<(), String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    svc.sessions.acknowledge_previous_session();
    Ok(())
}

#[tauri::command]
pub fn diagnostics_clear_storage(scope: String) -> Result<StorageUsage, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    svc.clear_storage(&scope);
    Ok(svc.storage_usage())
}

#[tauri::command]
pub fn diagnostics_get_dir() -> Result<String, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.root_dir().display().to_string())
}

#[tauri::command]
pub fn diagnostics_preview_bundle(
    excluded_categories: Vec<String>,
) -> Result<BundlePreview, String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    Ok(svc.preview_bundle(excluded_categories))
}

#[tauri::command]
pub async fn diagnostics_export_bundle(
    options: BundleExportOptions,
) -> Result<BundleExportResult, String> {
    let svc = global_diagnostics()
        .ok_or("Diagnostics service not initialized")?
        .clone();
    tokio::task::spawn_blocking(move || svc.export_bundle(options))
        .await
        .map_err(|e| format!("Bundle export join error: {e}"))?
}

#[tauri::command]
pub fn diagnostics_cancel_export() -> Result<(), String> {
    let svc = global_diagnostics().ok_or("Diagnostics service not initialized")?;
    svc.export_cancel.store(true, Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub async fn diagnostics_trigger_fault(kind: FaultKind) -> Result<String, String> {
    if !is_fault_harness_allowed() {
        return Err("Fault harness is disabled in production builds".to_string());
    }
    let svc = global_diagnostics()
        .ok_or("Diagnostics service not initialized")?
        .clone();
    match kind {
        FaultKind::SlowIpc => {
            tokio::time::sleep(std::time::Duration::from_millis(600)).await;
            Ok("Simulated 600ms slow IPC".to_string())
        }
        FaultKind::BlockedExecutor => {
            std::thread::sleep(std::time::Duration::from_millis(3000));
            Ok("Simulated 3000ms blocked executor thread".to_string())
        }
        FaultKind::DbContention => {
            svc.db.record(
                "simulated_query",
                450,
                false,
                150,
                Some("database is locked (SQLITE_BUSY)"),
            );
            Ok("Recorded simulated DB contention".to_string())
        }
        FaultKind::LongBackgroundTask => {
            let guard = TaskGuard::new(Arc::clone(&svc.tasks), "fault_harness_job", None);
            svc.tasks
                .set_state(guard.id(), TaskState::WaitingResource, Some(0.5), None);
            tokio::time::sleep(std::time::Duration::from_millis(500)).await;
            guard.finish(TaskState::Completed, None);
            Ok("Completed simulated long background task".to_string())
        }
        FaultKind::MediaStall => {
            let mut meta = BTreeMap::new();
            meta.insert("player_backend".to_string(), serde_json::json!("webkitgtk"));
            meta.insert("source_type".to_string(), serde_json::json!("youtube"));
            meta.insert("ui_responsive".to_string(), serde_json::json!(true));
            svc.emit(
                DiagnosticLevel::Warn,
                DiagnosticSubsystem::Media,
                "fault_harness",
                "playback_stall",
                None,
                Some(5100),
                meta,
            );
            Ok("Emitted simulated media playback stall".to_string())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    #[test]
    fn config_precedence_cli_over_env_over_prefs() {
        let mut prefs = DiagnosticsPreferences::default();
        prefs.global_level = DiagnosticLevel::Warn;
        let env = EnvDiagnosticsOverrides {
            enabled: Some(true),
            level: Some(DiagnosticLevel::Info),
            preset: None,
        };
        let cli = CliDiagnosticsArgs::from_args(["--diagnostics-level", "debug"]);
        let eff = resolve_effective_config(&prefs, &env, &cli);
        assert_eq!(eff.global_level, DiagnosticLevel::Debug);
        assert_eq!(eff.precedence_source, "cli");
    }

    #[test]
    fn redaction_strips_secrets_urls_and_paths() {
        let input = "Authorization: Bearer abc123secret sk-ant-1234567890abcdef https://cdn.example.com/v?token=secret123&sig=xyz /home/alice/Books/secret.pdf";
        let out = redact_string(input);
        assert!(!out.contains("abc123secret"));
        assert!(!out.contains("sk-ant-1234567890abcdef"));
        assert!(!out.contains("secret123"));
        assert!(!out.contains("xyz"));
        assert!(!out.contains("/home/alice"));
    }

    #[test]
    fn metadata_allowlist_drops_private_content() {
        let mut raw = BTreeMap::new();
        raw.insert("player_backend".to_string(), serde_json::json!("webkitgtk"));
        raw.insert(
            "api_key".to_string(),
            serde_json::json!("sk-secret-key-999"),
        );
        raw.insert(
            "flashcard_text".to_string(),
            serde_json::json!("CANARY_FLASHCARD"),
        );
        raw.insert(
            "unknown_field".to_string(),
            serde_json::json!("CANARY_UNKNOWN"),
        );
        let clean = redaction::sanitize_metadata(&raw);
        assert_eq!(clean.get("player_backend").unwrap(), "webkitgtk");
        assert!(!clean.contains_key("api_key"));
        assert!(!clean.contains_key("flashcard_text"));
        assert!(!clean.contains_key("unknown_field"));
    }

    #[test]
    fn watchdog_classifies_hang_and_suppresses_when_minimized() {
        let wd = WatchdogState::new();
        assert_eq!(
            watchdog::classify_age(1_000),
            watchdog::ResponsivenessStatus::Healthy
        );
        assert_eq!(
            watchdog::classify_age(2_500),
            watchdog::ResponsivenessStatus::Degraded
        );
        assert_eq!(
            watchdog::classify_age(6_000),
            watchdog::ResponsivenessStatus::SuspectedHang
        );
        assert_eq!(
            watchdog::classify_age(16_000),
            watchdog::ResponsivenessStatus::SustainedHang
        );
        assert_eq!(
            watchdog::classify_age(31_000),
            watchdog::ResponsivenessStatus::SevereHang
        );

        wd.set_lifecycle(AppLifecycleState::Minimized);
        let snap = wd.snapshot();
        assert_eq!(
            snap.frontend_status,
            watchdog::ResponsivenessStatus::Suspended
        );
    }

    #[test]
    fn bundle_export_validates_paths_and_redacts_canaries() {
        let tmp = tempfile::tempdir().unwrap();
        let svc = DiagnosticsService::initialize(
            tmp.path().join("diag"),
            CliDiagnosticsArgs::default(),
            None,
        );
        let mut meta = BTreeMap::new();
        meta.insert("command".to_string(), serde_json::json!("test_cmd"));
        meta.insert(
            "prompt".to_string(),
            serde_json::json!("CANARY_PRIVATE_PROMPT"),
        );
        svc.emit(
            DiagnosticLevel::Error,
            DiagnosticSubsystem::AiInference,
            "test",
            "failed with Bearer canary_token_abc sk-canarysecret123456",
            Some("corr-1".to_string()),
            Some(120),
            meta,
        );
        std::thread::sleep(std::time::Duration::from_millis(100));

        let zip_path = tmp.path().join("bundle.zip");
        let res = svc
            .export_bundle(BundleExportOptions {
                destination_path: zip_path.clone(),
                excluded_categories: vec![],
                max_bytes: None,
            })
            .unwrap();
        assert!(res.entry_count >= 5);

        let file = std::fs::File::open(&zip_path).unwrap();
        let mut archive = zip::ZipArchive::new(file).unwrap();
        let mut found_summary = false;
        for i in 0..archive.len() {
            let mut entry = archive.by_index(i).unwrap();
            if entry.name() == "summary.md" {
                found_summary = true;
            }
            let mut body = String::new();
            entry.read_to_string(&mut body).unwrap();
            assert!(
                !body.contains("canary_token_abc"),
                "Leaked token in {}",
                entry.name()
            );
            assert!(
                !body.contains("sk-canarysecret123456"),
                "Leaked key in {}",
                entry.name()
            );
            assert!(
                !body.contains("CANARY_PRIVATE_PROMPT"),
                "Leaked prompt in {}",
                entry.name()
            );
        }
        assert!(found_summary);
        svc.shutdown();
    }

    #[test]
    fn archive_path_traversal_is_rejected() {
        assert!(bundle::validate_archive_entry_path("../evil.txt").is_err());
        assert!(bundle::validate_archive_entry_path("/etc/passwd").is_err());
        assert!(bundle::validate_archive_entry_path("logs/application.jsonl").is_ok());
    }

    #[test]
    fn session_tracker_detects_unexpected_termination_and_acknowledges() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("sessions");
        {
            let _s1 = SessionTracker::initialize(
                dir.clone(),
                "sess-1".to_string(),
                DiagnosticMode::Standard,
            );
            // Dropped without mark_clean_shutdown()
        }
        let s2 = SessionTracker::initialize(dir, "sess-2".to_string(), DiagnosticMode::Standard);
        let prev = s2.has_unacknowledged_interruption().unwrap();
        assert_eq!(prev.session_id, "sess-1");
        assert_eq!(
            prev.exit_classification,
            sessions::ExitClassification::UnexpectedTermination
        );
        s2.acknowledge_previous_session();
        assert!(s2.has_unacknowledged_interruption().is_none());
    }
}
