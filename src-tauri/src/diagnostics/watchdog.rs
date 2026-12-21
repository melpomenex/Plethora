//! Independent OS-thread responsiveness watchdog for frontend heartbeats and backend Tokio executor.

use crate::diagnostics::incidents::{
    IncidentKind, IncidentRecord, IncidentStore, PRE_INCIDENT_WINDOW_MS,
};
use crate::diagnostics::schema::{DiagnosticEvent, DiagnosticLevel, DiagnosticSubsystem};
use crate::diagnostics::sessions::SessionTracker;
use crate::diagnostics::writer::DiagnosticWriter;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicU8, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const DEGRADED_THRESHOLD_MS: u64 = 2_000;
pub const SUSPECTED_HANG_THRESHOLD_MS: u64 = 5_000;
pub const SUSTAINED_HANG_THRESHOLD_MS: u64 = 15_000;
pub const SEVERE_HANG_THRESHOLD_MS: u64 = 30_000;
pub const BACKEND_PROBE_WARN_MS: u64 = 2_500;
pub const STARTUP_GRACE_MS: u64 = 8_000;
pub const WAKE_GRACE_MS: u64 = 4_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ResponsivenessStatus {
    Healthy,
    Degraded,
    SuspectedHang,
    SustainedHang,
    SevereHang,
    Suspended,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AppLifecycleState {
    Starting = 0,
    Active = 1,
    Minimized = 2,
    Suspended = 3,
    ShuttingDown = 4,
}

#[derive(Debug, Clone, Deserialize)]
pub struct FrontendHeartbeatPayload {
    pub monotonic_ms: u64,
    pub session_id: String,
    pub active_view: String,
    pub document_or_media_type: Option<String>,
    pub main_thread_lag_ms: u64,
    pub visibility: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct HealthSnapshot {
    pub frontend_status: ResponsivenessStatus,
    pub backend_status: ResponsivenessStatus,
    pub last_frontend_heartbeat_age_ms: u64,
    pub last_backend_probe_lag_ms: u64,
    pub active_view: String,
    pub media_type: Option<String>,
    pub ongoing_incident_id: Option<String>,
}

pub struct WatchdogState {
    epoch: Instant,
    last_frontend_hb_ms: AtomicU64,
    last_frontend_lag_ms: AtomicU64,
    last_backend_probe_lag_ms: AtomicU64,
    lifecycle: AtomicU8,
    suppression_until_ms: AtomicU64,
    last_wall_ms: AtomicU64,
    last_mono_ms: AtomicU64,
    active_view: Mutex<String>,
    media_type: Mutex<Option<String>>,
    ongoing_incident_id: Mutex<Option<String>>,
    ongoing_incident_start_ms: AtomicU64,
    shutdown: AtomicBool,
}

impl WatchdogState {
    pub fn new() -> Self {
        let now_wall = wall_ms();
        Self {
            epoch: Instant::now(),
            last_frontend_hb_ms: AtomicU64::new(0),
            last_frontend_lag_ms: AtomicU64::new(0),
            last_backend_probe_lag_ms: AtomicU64::new(0),
            lifecycle: AtomicU8::new(AppLifecycleState::Starting as u8),
            suppression_until_ms: AtomicU64::new(STARTUP_GRACE_MS),
            last_wall_ms: AtomicU64::new(now_wall),
            last_mono_ms: AtomicU64::new(0),
            active_view: Mutex::new("startup".to_string()),
            media_type: Mutex::new(None),
            ongoing_incident_id: Mutex::new(None),
            ongoing_incident_start_ms: AtomicU64::new(0),
            shutdown: AtomicBool::new(false),
        }
    }

    pub fn monotonic_ms(&self) -> u64 {
        self.epoch.elapsed().as_millis() as u64
    }

    pub fn record_frontend_heartbeat(&self, payload: FrontendHeartbeatPayload) {
        let now = self.monotonic_ms();
        self.last_frontend_hb_ms.store(now, Ordering::Relaxed);
        self.last_frontend_lag_ms
            .store(payload.main_thread_lag_ms, Ordering::Relaxed);
        if payload.visibility == "hidden" {
            self.set_lifecycle(AppLifecycleState::Minimized);
        } else if self.lifecycle() != AppLifecycleState::ShuttingDown {
            self.set_lifecycle(AppLifecycleState::Active);
        }
        if let Ok(mut view) = self.active_view.try_lock() {
            *view = payload.active_view;
        }
        if let Ok(mut mt) = self.media_type.try_lock() {
            *mt = payload.document_or_media_type;
        }
    }

    pub fn set_lifecycle(&self, state: AppLifecycleState) {
        let prev = self.lifecycle.swap(state as u8, Ordering::Relaxed);
        if prev != state as u8 && state == AppLifecycleState::Active {
            self.suppression_until_ms
                .store(self.monotonic_ms() + WAKE_GRACE_MS, Ordering::Relaxed);
        }
    }

    pub fn lifecycle(&self) -> AppLifecycleState {
        match self.lifecycle.load(Ordering::Relaxed) {
            0 => AppLifecycleState::Starting,
            1 => AppLifecycleState::Active,
            2 => AppLifecycleState::Minimized,
            3 => AppLifecycleState::Suspended,
            _ => AppLifecycleState::ShuttingDown,
        }
    }

    pub fn request_shutdown(&self) {
        self.set_lifecycle(AppLifecycleState::ShuttingDown);
        self.shutdown.store(true, Ordering::Relaxed);
    }

    pub fn snapshot(&self) -> HealthSnapshot {
        let now = self.monotonic_ms();
        let last_hb = self.last_frontend_hb_ms.load(Ordering::Relaxed);
        let age = now.saturating_sub(last_hb);
        let lifecycle = self.lifecycle();
        let suppressed = self.is_suppressed(now, lifecycle);

        let frontend_status = if suppressed {
            ResponsivenessStatus::Suspended
        } else {
            classify_age(age)
        };

        let backend_lag = self.last_backend_probe_lag_ms.load(Ordering::Relaxed);
        let backend_status = if backend_lag >= BACKEND_PROBE_WARN_MS {
            ResponsivenessStatus::Degraded
        } else {
            ResponsivenessStatus::Healthy
        };

        HealthSnapshot {
            frontend_status,
            backend_status,
            last_frontend_heartbeat_age_ms: age,
            last_backend_probe_lag_ms: backend_lag,
            active_view: self
                .active_view
                .try_lock()
                .map(|g| g.clone())
                .unwrap_or_else(|_| "unknown".to_string()),
            media_type: self.media_type.try_lock().ok().and_then(|g| g.clone()),
            ongoing_incident_id: self
                .ongoing_incident_id
                .try_lock()
                .ok()
                .and_then(|g| g.clone()),
        }
    }

    fn is_suppressed(&self, now_mono: u64, lifecycle: AppLifecycleState) -> bool {
        if matches!(
            lifecycle,
            AppLifecycleState::Starting
                | AppLifecycleState::Minimized
                | AppLifecycleState::Suspended
                | AppLifecycleState::ShuttingDown
        ) {
            return true;
        }
        now_mono < self.suppression_until_ms.load(Ordering::Relaxed)
    }

    /// Detect OS sleep/suspend via wall-clock vs monotonic-clock divergence.
    pub fn check_clock_jump(&self) -> bool {
        let now_wall = wall_ms();
        let now_mono = self.monotonic_ms();
        let prev_wall = self.last_wall_ms.swap(now_wall, Ordering::Relaxed);
        let prev_mono = self.last_mono_ms.swap(now_mono, Ordering::Relaxed);
        let wall_delta = now_wall.saturating_sub(prev_wall);
        let mono_delta = now_mono.saturating_sub(prev_mono);
        if wall_delta > mono_delta.saturating_add(5_000) {
            self.suppression_until_ms
                .store(now_mono + WAKE_GRACE_MS, Ordering::Relaxed);
            return true;
        }
        false
    }
}

pub fn classify_age(age_ms: u64) -> ResponsivenessStatus {
    if age_ms >= SEVERE_HANG_THRESHOLD_MS {
        ResponsivenessStatus::SevereHang
    } else if age_ms >= SUSTAINED_HANG_THRESHOLD_MS {
        ResponsivenessStatus::SustainedHang
    } else if age_ms >= SUSPECTED_HANG_THRESHOLD_MS {
        ResponsivenessStatus::SuspectedHang
    } else if age_ms >= DEGRADED_THRESHOLD_MS {
        ResponsivenessStatus::Degraded
    } else {
        ResponsivenessStatus::Healthy
    }
}

pub fn spawn_watchdog_thread(
    state: Arc<WatchdogState>,
    writer: Arc<DiagnosticWriter>,
    incidents: Arc<IncidentStore>,
    sessions: Arc<SessionTracker>,
    tokio_handle: Option<tokio::runtime::Handle>,
) {
    let _ = std::thread::Builder::new()
        .name("plethora-watchdog".to_string())
        .spawn(move || {
            let mut last_probe_sent: Option<Instant> = None;
            let probe_done = Arc::new(AtomicU64::new(0));

            while !state.shutdown.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_millis(500));
                if state.shutdown.load(Ordering::Relaxed) {
                    break;
                }

                // 1. Check for system sleep clock jump.
                if state.check_clock_jump() {
                    continue;
                }

                // 2. Probe Tokio executor scheduling latency without holding locks.
                if let Some(ref handle) = tokio_handle {
                    if let Some(sent_at) = last_probe_sent {
                        let done_at = probe_done.load(Ordering::Relaxed);
                        if done_at == 0 {
                            let lag = sent_at.elapsed().as_millis() as u64;
                            state.last_backend_probe_lag_ms.store(lag, Ordering::Relaxed);
                        } else {
                            state
                                .last_backend_probe_lag_ms
                                .store(done_at, Ordering::Relaxed);
                            last_probe_sent = None;
                        }
                    } else {
                        let sent = Instant::now();
                        probe_done.store(0, Ordering::Relaxed);
                        let flag = Arc::clone(&probe_done);
                        handle.spawn(async move {
                            let lag = sent.elapsed().as_millis() as u64;
                            flag.store(lag.max(1), Ordering::Relaxed);
                        });
                        last_probe_sent = Some(sent);
                    }
                }

                // 3. Evaluate frontend heartbeat freshness.
                let now = state.monotonic_ms();
                let lifecycle = state.lifecycle();
                if state.is_suppressed(now, lifecycle) {
                    continue;
                }

                let last_hb = state.last_frontend_hb_ms.load(Ordering::Relaxed);
                let age = now.saturating_sub(last_hb);
                let status = classify_age(age);

                let ongoing_id = state.ongoing_incident_id.try_lock().ok().and_then(|g| g.clone());

                match status {
                    ResponsivenessStatus::Healthy | ResponsivenessStatus::Degraded => {
                        if let Some(inc_id) = ongoing_id {
                            // Frontend recovered! Update incident and clear ongoing state.
                            if let Some(mut inc) = incidents.get(&inc_id) {
                                inc.recovered = true;
                                inc.recovery_timestamp = Some(chrono::Utc::now().to_rfc3339());
                                inc.duration_ms = now.saturating_sub(
                                    state.ongoing_incident_start_ms.load(Ordering::Relaxed),
                                );
                                incidents.record_or_update(inc);
                            }
                            if let Ok(mut g) = state.ongoing_incident_id.try_lock() {
                                *g = None;
                            }
                            writer.record(DiagnosticEvent {
                                schema_version: 1,
                                timestamp: chrono::Utc::now().to_rfc3339(),
                                monotonic_ms: now,
                                session_id: sessions.current_session().session_id,
                                event_id: uuid::Uuid::new_v4().to_string(),
                                correlation_id: Some(inc_id),
                                level: DiagnosticLevel::Info,
                                subsystem: DiagnosticSubsystem::FrontendRendering,
                                component: "watchdog".to_string(),
                                event: "frontend_hang_recovered".to_string(),
                                duration_ms: Some(age),
                                suppressed_count: None,
                                metadata: BTreeMap::new(),
                            });
                        }
                    }
                    ResponsivenessStatus::SuspectedHang
                    | ResponsivenessStatus::SustainedHang
                    | ResponsivenessStatus::SevereHang => {
                        let inc_id = ongoing_id.unwrap_or_else(|| {
                            let new_id = uuid::Uuid::new_v4().to_string();
                            if let Ok(mut g) = state.ongoing_incident_id.try_lock() {
                                *g = Some(new_id.clone());
                            }
                            state
                                .ongoing_incident_start_ms
                                .store(last_hb, Ordering::Relaxed);
                            new_id
                        });

                        let kind = match status {
                            ResponsivenessStatus::SevereHang => IncidentKind::SevereFrontendHang,
                            ResponsivenessStatus::SustainedHang => IncidentKind::SustainedFrontendHang,
                            _ => IncidentKind::SuspectedFrontendHang,
                        };
                        let severity = match status {
                            ResponsivenessStatus::SevereHang | ResponsivenessStatus::SustainedHang => {
                                DiagnosticLevel::Error
                            }
                            _ => DiagnosticLevel::Warn,
                        };

                        let mut evidence = BTreeMap::new();
                        evidence.insert(
                            "missed_heartbeat_ms".to_string(),
                            serde_json::json!(age),
                        );
                        evidence.insert(
                            "active_view".to_string(),
                            serde_json::json!(state
                                .active_view
                                .try_lock()
                                .map(|g| g.clone())
                                .unwrap_or_else(|_| "unknown".to_string())),
                        );
                        if let Some(mt) = state.media_type.try_lock().ok().and_then(|g| g.clone()) {
                            evidence.insert("media_type".to_string(), serde_json::json!(mt));
                        }
                        evidence.insert(
                            "backend_probe_lag_ms".to_string(),
                            serde_json::json!(state.last_backend_probe_lag_ms.load(Ordering::Relaxed)),
                        );

                        let timeline = writer.events_since_monotonic(
                            last_hb.saturating_sub(PRE_INCIDENT_WINDOW_MS),
                        );

                        let inc = IncidentRecord {
                            incident_id: inc_id.clone(),
                            session_id: sessions.current_session().session_id,
                            kind,
                            severity,
                            timestamp: chrono::Utc::now().to_rfc3339(),
                            monotonic_ms: now,
                            duration_ms: age,
                            detection_method: "independent_os_thread_watchdog".to_string(),
                            recovered: false,
                            recovery_timestamp: None,
                            uncertainty: "Frontend heartbeat stalled; root cause may be JS main-thread block, WebView compositor/GPU stall, or IPC bridge delay.".to_string(),
                            supporting_evidence: evidence,
                            timeline,
                            active_tasks_snapshot: Vec::new(),
                            pending_ipc_snapshot: Vec::new(),
                            environment_summary: BTreeMap::new(),
                        };
                        incidents.record_or_update(inc);
                        sessions.mark_incident(&inc_id);
                    }
                    ResponsivenessStatus::Suspended => {}
                }
            }
        });
}

fn wall_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
