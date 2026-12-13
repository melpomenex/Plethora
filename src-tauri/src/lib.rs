//! Incrementum Tauri application
#![allow(dead_code, private_interfaces, unused)]

mod ai;
mod ai_learning;
mod algorithms;
mod anki;
mod arena_model_identity;
mod backup;
pub mod battery;
mod browser_sync_server;
mod build_profile;
mod cloud;
mod cloud_sync;
mod commands;
pub mod database;
pub mod diagnostics;
mod demo;
mod entitlements;
pub mod error;
mod generator;
mod rss_preferences;
pub mod rss_smart_feeds;
// Linux graphics policy: single owner of the WebKitGTK acceleration env
// decision (PLETHORA_GPU_MODE), applied from main() before any webview.
pub mod graphics;
pub mod health;
// Linux AppImage parent environment setup must run before WebKit/GStreamer
// can start helper processes. Other targets use a no-op implementation.
mod audio_lifecycle;
mod integrations;
mod ipc_compat;
mod kindle_clippings;
mod laya_runtime;
mod legacy_data;
pub mod linux_runtime;
#[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
mod mcp;
mod media_control;
mod migrations;
pub mod models;
#[cfg(plethora_cli)]
mod notebooklm;
mod notifications;
mod ocr;
pub mod study_mode;
pub mod study_trail;
// `pub` (visibility only, no behavior change) so the dev-only diagnostic bin
// `src/bin/pdf-reflow-diag.rs` can call `pdf::analysis::analyze_page`
// directly without a Tauri runtime.
pub mod mobile;
pub mod pdf;
mod plethora_auth;
mod plethora_cloud;
mod pocket_tts;
pub mod podcast;
pub mod processor;
pub mod recording;
mod scheduler;
mod scheduler_identity;
mod segmentation;
mod services;
mod study_json_import;
mod sync;
mod tas;
mod threadreader;
pub mod transcription;
mod tts;
mod twitter;
mod utils;
pub mod vision;
pub mod visuals;
mod youtube;
// `screenshot` requires the `xcap` crate, which only has a backend on desktop
// (see the target-specific dependency in Cargo.toml). On android/ios the
// `screenshot` cargo feature is a no-op and the module is excluded entirely.
#[cfg(all(
    feature = "screenshot",
    not(any(target_os = "android", target_os = "ios"))
))]
mod screenshot;
// Native tray / menu-bar / status-area icon (requirement #20). Desktop-only:
// tauri-build emits the `desktop` cfg alias for every non-mobile target, so
// Android/iOS never compile the tray code.
mod external_open;
#[cfg(desktop)]
mod tray;

mod epub_server;
#[cfg(test)]
mod golden_test_support;
#[cfg(test)]
mod issue6_test_support;
mod media_compat;
mod media_server;
mod security;
#[cfg(test)]
mod security_tests;
mod sponsorblock;
mod web_proxy;

use anyhow::Context;
use database::Database;
use std::collections::HashSet;
use std::io::Write;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use tauri::{Emitter, Manager};
use tokio::sync::Notify;
use url::Url;
#[cfg(feature = "startup-bench")]
mod startup_fixture;
#[doc(hidden)]
pub mod startup_trace;

// Global state for the database
struct AppState {
    db: Arc<Mutex<Option<Database>>>,
}

use commands::ai::AIState;
use commands::focus_timer::FocusTimer;

impl AppState {
    fn new() -> Self {
        Self {
            db: Arc::new(Mutex::new(None)),
        }
    }
}

/// Gates frontend commands until database migrations and managed services settle.
#[derive(Default)]
struct BackendReadyState {
    result: std::sync::OnceLock<Result<(), &'static str>>,
    notify: Notify,
    optional_started: AtomicBool,
}

impl BackendReadyState {
    fn mark_ready(&self) {
        self.finish(Ok(()));
    }

    fn finish(&self, result: Result<(), &'static str>) {
        if self.result.set(result).is_ok() {
            self.notify.notify_waiters();
        }
    }

    async fn wait(&self) -> Result<(), &'static str> {
        loop {
            let notified = self.notify.notified();
            if let Some(result) = self.result.get() {
                return *result;
            }
            notified.await;
        }
    }
}

/// One-shot notices generated during startup that the frontend should surface
/// to the user exactly once on boot. Stored in managed state so the frontend
/// can poll them even if it boots after the originating event was emitted.
#[derive(Debug, Clone, serde::Serialize, PartialEq, Eq)]
pub enum StartupNotice {
    /// The on-disk SQLite database was corrupt; it was quarantined and a fresh
    /// empty database was created. The user has lost local data and may want
    /// to restore from a cloud backup.
    DatabaseRecoveredAfterQuarantine,
    /// A fresh database was created, but we found an auto-backup file
    /// in the public Downloads directory. The user may want to restore it.
    AutoBackupFound { backup_path: String },
    /// External file-level sync left SQLite conflict/corrupt siblings beside
    /// the live database. The files are preserved; the frontend only warns.
    DatabaseIntegrityWarning { artifacts: Vec<String> },
    /// A legacy Incrementum app-data directory was found and a migration is
    /// available. The frontend offers a localized consent dialog (task 3.1).
    LegacyDataAvailable { legacy_path: String },
    /// The legacy Incrementum app-data migration completed; the legacy
    /// directory is preserved untouched at `legacy_path`.
    LegacyDataMigrated {
        legacy_path: String,
        backup_db: Option<String>,
    },
}

mod startup_notice {
    use super::StartupNotice;
    use std::sync::Mutex;
    use tauri::{AppHandle, Manager};

    /// Managed state holding an optional pending startup notice.
    #[derive(Default)]
    pub struct StartupNoticeState {
        pending: Mutex<Option<StartupNotice>>,
    }

    /// Store a startup notice, overwriting any previous one. No-op if the app
    /// handle has no managed state yet (e.g. very early in setup).
    pub fn set(app: &AppHandle, notice: StartupNotice) {
        if let Some(state) = app.try_state::<StartupNoticeState>() {
            *state.pending.lock().unwrap() = Some(notice);
        }
    }

    /// Take and return the pending startup notice, clearing it so it is only
    /// surfaced once. Returns `None` if there is nothing pending or the state
    /// has not been registered.
    pub fn take(app: &AppHandle) -> Option<StartupNotice> {
        app.try_state::<StartupNoticeState>()?
            .pending
            .lock()
            .ok()
            .and_then(|mut g| g.take())
    }

    /// Register the managed state. Call once during setup, before any
    /// `set`/`take` calls.
    pub fn register(app: &AppHandle) {
        // Idempotent: only insert if not already managed.
        if app.try_state::<StartupNoticeState>().is_none() {
            app.manage(StartupNoticeState::default());
        }
    }
}

fn startup_log_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    if let Ok(app_dir) = app.path().app_data_dir() {
        app_dir.join("logs").join("startup.log")
    } else {
        std::env::temp_dir().join("plethora-startup.log")
    }
}

fn log_startup(app: &tauri::AppHandle, message: &str) {
    let log_path = startup_log_path(app);
    if let Some(parent) = log_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)
    {
        let timestamp = chrono::Utc::now().to_rfc3339();
        let _ = writeln!(file, "[{timestamp}] {message}");
    }
}

/// Find SQLite conflict artifacts without mutating them. A marker keeps the
/// same set from reappearing on every launch; a newly-created sibling changes
/// the signature and raises the notice again.
fn detect_database_integrity_artifacts(app: &tauri::AppHandle, app_dir: &std::path::Path) {
    let mut artifact_entries: Vec<(String, String)> = Vec::new();
    let entries = match std::fs::read_dir(app_dir) {
        Ok(entries) => entries,
        Err(err) => {
            tracing::warn!("database integrity scan skipped: {}", err);
            return;
        }
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or_default();
        // `.sync-conflict-` matches Syncthing conflict siblings; `.corrupt.`
        // matches this app's own quarantine naming under BOTH the legacy
        // `incrementum.db.corrupt.*` and current `plethora.db.corrupt.*`
        // stems (task 3.1/3.2 compatibility).
        if name.contains(".sync-conflict-")
            || name.contains(".corrupt-")
            || name.contains(".corrupt.")
        {
            let metadata = match entry.metadata() {
                Ok(metadata) => metadata,
                Err(_) => continue,
            };
            let modified = metadata
                .modified()
                .ok()
                .and_then(|value| value.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|value| value.as_nanos())
                .unwrap_or_default();
            let path_string = path.display().to_string();
            artifact_entries.push((
                path_string.clone(),
                format!("{}|{}|{}", path_string, metadata.len(), modified),
            ));
        }
    }
    artifact_entries.sort_by(|left, right| left.0.cmp(&right.0));
    if artifact_entries.is_empty() {
        return;
    }
    let artifacts: Vec<String> = artifact_entries
        .iter()
        .map(|(path, _)| path.clone())
        .collect();
    let marker = app_dir.join(".database-integrity-notice");
    let signature = artifact_entries
        .iter()
        .map(|(_, signature)| signature.as_str())
        .collect::<Vec<_>>()
        .join("\n");
    let previous = std::fs::read_to_string(&marker).unwrap_or_default();
    if previous == signature {
        return;
    }
    if let Err(err) = std::fs::write(&marker, &signature) {
        tracing::warn!(
            "failed to persist database integrity notice marker: {}",
            err
        );
    }
    startup_notice::set(app, StartupNotice::DatabaseIntegrityWarning { artifacts });
}

/// Remove stranded podcast download files in the background. Active episode
/// IDs are excluded so a live transcription can never lose its input.
fn sweep_orphaned_transcription_temp_files(
    app: tauri::AppHandle,
    active_episode_ids: HashSet<String>,
) {
    let temp_dir = match app.path().app_data_dir() {
        Ok(path) => path.join("temp_transcription"),
        Err(err) => {
            tracing::debug!("transcription temp sweep skipped: {}", err);
            return;
        }
    };
    let now = std::time::SystemTime::now();
    let max_age = std::time::Duration::from_secs(24 * 60 * 60);
    let entries = match std::fs::read_dir(&temp_dir) {
        Ok(entries) => entries,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return,
        Err(err) => {
            tracing::debug!("transcription temp sweep unreadable: {}", err);
            return;
        }
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(metadata) = entry.metadata() else {
            continue;
        };
        if !metadata.is_file() {
            continue;
        }
        let Ok(modified) = metadata.modified() else {
            continue;
        };
        let Ok(age) = now.duration_since(modified) else {
            continue;
        };
        if age <= max_age {
            continue;
        }
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or_default();
        let active = active_episode_ids
            .iter()
            .any(|id| name.starts_with(&format!("{}_episode.", id)));
        if active {
            continue;
        }
        if let Err(err) = std::fs::remove_file(&path) {
            tracing::debug!(
                "failed to remove orphaned transcription temp file {}: {}",
                path.display(),
                err
            );
        } else {
            tracing::info!(
                "removed orphaned transcription temp file {}",
                path.display()
            );
        }
    }
}

fn install_panic_hook(app: tauri::AppHandle) {
    // Preserve the default hook so panics are still visible in the console,
    // while also writing to the startup log for GUI launches.
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        log_startup(&app, &format!("panic: {info}"));
        default_hook(info);
    }));
}

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
async fn wait_for_backend_ready(state: tauri::State<'_, BackendReadyState>) -> Result<(), String> {
    startup_trace::mark("readiness-handler-entry");
    let result = state.wait().await.map_err(str::to_owned);
    startup_trace::mark("readiness-handler-complete");
    result
}

#[tauri::command]
async fn start_optional_runtime(
    app: tauri::AppHandle,
    state: tauri::State<'_, BackendReadyState>,
    repository: tauri::State<'_, database::Repository>,
) -> Result<(), String> {
    state.wait().await.map_err(str::to_owned)?;
    if state.optional_started.swap(true, Ordering::AcqRel) {
        return Ok(());
    }
    sync::scheduler::init(app.clone());
    startup_trace::mark("sync-scheduler-initialized");
    if let Err(error) =
        browser_sync_server::initialize_if_enabled(Arc::new(repository.inner().clone()), app, None)
            .await
    {
        tracing::warn!("Browser sync server initialization failed: {error}");
    }
    Ok(())
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthCheckResponse {
    status: &'static str,
    timestamp: u64,
    platform: &'static str,
}

#[tauri::command]
fn ping_health() -> HealthCheckResponse {
    use std::io::Write;
    println!("[plethora-ready] health ping received from webview");
    let _ = std::io::stdout().flush();
    HealthCheckResponse {
        status: "ok",
        timestamp: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0),
        platform: if cfg!(target_os = "ios") {
            "ios"
        } else if cfg!(target_os = "android") {
            "android"
        } else if cfg!(target_os = "macos") {
            "macos"
        } else if cfg!(target_os = "windows") {
            "windows"
        } else {
            "linux"
        },
    }
}

#[cfg(test)]
mod backend_ready_tests {
    use super::BackendReadyState;
    use std::sync::Arc;
    use std::time::Duration;

    #[tokio::test]
    async fn waiters_are_released_only_after_backend_is_ready() {
        let state = Arc::new(BackendReadyState::default());
        let waiter_state = Arc::clone(&state);
        let waiter = tokio::spawn(async move { waiter_state.wait().await });

        tokio::task::yield_now().await;
        assert!(!waiter.is_finished());

        state.mark_ready();
        tokio::time::timeout(Duration::from_secs(1), waiter)
            .await
            .expect("backend-ready waiter timed out")
            .expect("backend-ready waiter panicked")
            .expect("backend initialization failed");
    }

    #[tokio::test]
    async fn failed_initialization_releases_current_and_future_waiters() {
        let state = BackendReadyState::default();
        let (waited, ()) = tokio::join!(state.wait(), async {
            tokio::task::yield_now().await;
            state.finish(Err("local-startup-failed"));
        });
        assert_eq!(waited, Err("local-startup-failed"));
        assert_eq!(state.wait().await, waited);
    }
}

#[cfg(plethora_apk)]
#[tauri::command]
async fn download_update_apk(
    app: tauri::AppHandle,
    url: String,
    on_progress: tauri::ipc::Channel<f64>,
) -> Result<String, String> {
    use futures::StreamExt;
    use std::fs::File;
    use std::io::Write;

    let client = reqwest::Client::builder()
        .user_agent("plethora-updater")
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

    let res = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to update URL: {e}"))?;

    let total_size = res.content_length().unwrap_or(0);

    let cache_dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    let apk_path = cache_dir.join("latest_update.apk");

    let mut file =
        File::create(&apk_path).map_err(|e| format!("Failed to create local update file: {e}"))?;

    let mut downloaded: u64 = 0;
    let mut stream = res.bytes_stream();

    while let Some(item) = stream.next().await {
        let chunk = item.map_err(|e| format!("Error downloading update chunk: {e}"))?;
        file.write_all(&chunk)
            .map_err(|e| format!("Error writing update to disk: {e}"))?;
        downloaded += chunk.len() as u64;
        if total_size > 0 {
            let progress = downloaded as f64 / total_size as f64;
            let _ = on_progress.send(progress);
        }
    }

    Ok(apk_path.to_string_lossy().to_string())
}

/// The bundle type the current binary was packaged in — "appimage", "deb",
/// "rpm", "app" (macOS), "msi"/"nsis" (Windows) — or "unknown" for unbundled
/// dev runs. The update flow uses this to decide whether an in-place updater
/// install can work: tauri-plugin-updater replaces the running executable,
/// which on Linux is only user-writable for AppImage installs. deb/rpm
/// installs live at /usr/bin and must download a new package instead of
/// attempting (and always failing) the in-place path.
#[tauri::command]
fn updater_bundle_type() -> String {
    tauri::utils::platform::bundle_type()
        .map(|t| format!("{t:?}").to_lowercase())
        .unwrap_or_else(|| "unknown".to_string())
}

/// Consume and return any pending one-shot startup notice (e.g. "your database
/// was reset due to corruption"). Returns `null` when nothing is pending. The
/// frontend should call this once on boot; the notice is cleared on read so it
/// is only surfaced a single time.
#[tauri::command]
fn consume_startup_notice(app_handle: tauri::AppHandle) -> Option<StartupNotice> {
    startup_notice::take(&app_handle)
}

/// Run the one-time Incrementum → Plethora app-data migration after the user
/// consented in the frontend dialog. Closes the live database pool, copies the
/// legacy tree in (never moving or deleting anything from it), sets the
/// current database aside as a `.pre-migration-backup`, and returns a report.
/// The frontend relaunches the app immediately after this succeeds so all
/// services re-open the migrated database.
#[tauri::command]
async fn migrate_legacy_data(
    app: tauri::AppHandle,
    repo: tauri::State<'_, database::Repository>,
) -> std::result::Result<serde_json::Value, String> {
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, repo);
        return Err("Legacy data migration is desktop-only".to_string());
    }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        let legacy_dir = legacy_data::legacy_app_data_dir(&app_dir);
        // Close the pool first so no connection writes through the file set
        // while it is being replaced.
        repo.pool().close().await;
        let report = tauri::async_runtime::spawn_blocking(move || {
            legacy_data::perform_migration(&app_dir, &legacy_dir)
        })
        .await
        .map_err(|e| format!("migration task failed: {e}"))?
        .map_err(|e| format!("migration failed: {e:#}"))?;
        serde_json::to_value(&report).map_err(|e| e.to_string())
    }
}

/// Record that the user declined the one-time legacy-data migration; the
/// offer will not be repeated. The legacy directory is left untouched either
/// way.
#[tauri::command]
fn decline_legacy_data_migration(app: tauri::AppHandle) -> std::result::Result<(), String> {
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = app;
        return Ok(());
    }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        legacy_data::mark_declined(&app_dir);
        Ok(())
    }
}

#[tauri::command]
async fn restore_local_db_backup(
    app: tauri::AppHandle,
    repo: tauri::State<'_, database::Repository>,
    backup_path: String,
) -> std::result::Result<(), String> {
    let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db_path = app_dir.join(database::connection::DB_FILE_NAME);

    // Close the connection pool to avoid lock conflicts
    let pool = repo.pool().clone();
    pool.close().await;

    let backup_db_path = std::path::PathBuf::from(backup_path);
    if !backup_db_path.exists() {
        return Err("Backup file does not exist".to_string());
    }

    // Run online backup copy pages
    tokio::task::spawn_blocking(move || {
        let backup_db = rusqlite::Connection::open_with_flags(
            &backup_db_path,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )?;
        let mut live_db = rusqlite::Connection::open_with_flags(
            &db_path,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE,
        )?;
        live_db.busy_timeout(std::time::Duration::from_secs(30))?;
        let backup = rusqlite::backup::Backup::new(&backup_db, &mut live_db)?;
        backup.run_to_completion(5, std::time::Duration::from_millis(250), None)?;
        Ok::<(), rusqlite::Error>(())
    })
    .await
    .map_err(|e| format!("Restore task join error: {e}"))?
    .map_err(|e| format!("SQLite copy failed: {e}"))?;

    Ok(())
}

#[cfg(target_os = "macos")]
fn apply_platform_vibrancy(window: &tauri::WebviewWindow, theme_id: &str) -> bool {
    use window_vibrancy::{apply_vibrancy, clear_vibrancy, NSVisualEffectMaterial};
    if theme_id == "liquid-glass"
        || theme_id == "amber-liquid-glass"
        || theme_id == "rose-liquid-glass"
    {
        apply_vibrancy(
            window,
            NSVisualEffectMaterial::UnderWindowBackground,
            None,
            None,
        )
        .is_ok()
    } else {
        let _ = clear_vibrancy(window);
        false
    }
}

#[cfg(target_os = "windows")]
fn apply_platform_vibrancy(window: &tauri::WebviewWindow, theme_id: &str) -> bool {
    use window_vibrancy::{apply_acrylic, apply_mica, clear_acrylic, clear_mica};
    if theme_id == "liquid-glass"
        || theme_id == "amber-liquid-glass"
        || theme_id == "rose-liquid-glass"
    {
        if apply_mica(window, None).is_ok() {
            true
        } else {
            // Amber-tinted fallback (30, 20, 8) for acrylic
            apply_acrylic(window, Some((30, 20, 8, 120))).is_ok()
        }
    } else {
        let _ = clear_mica(window);
        let _ = clear_acrylic(window);
        false
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn apply_platform_vibrancy(_window: &tauri::WebviewWindow, _theme_id: &str) -> bool {
    false
}

#[tauri::command]
fn apply_theme_vibrancy(
    window: tauri::WebviewWindow,
    theme_id: String,
    colors: Option<serde_json::Value>,
) -> bool {
    crate::browser_sync_server::set_active_theme(theme_id.clone(), colors);
    apply_platform_vibrancy(&window, &theme_id)
}

/// In dev (`tauri dev`) the binary runs unbundled, so macOS never applies the
/// .app bundle's icns and the Dock falls back to a generic — or a stale
/// Launch Services — icon. Set the rounded brand tile at runtime for
/// unbundled runs only; bundled .app builds keep their icns.
#[cfg(target_os = "macos")]
fn apply_unbundled_dock_icon() {
    if let Ok(exe) = std::env::current_exe() {
        if exe.to_string_lossy().contains(".app/") {
            return;
        }
    }
    use objc2::AnyThread;
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication, NSImage};
    use objc2_foundation::NSData;

    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let app = NSApplication::sharedApplication(mtm);
    let png: &'static [u8] = include_bytes!("../icons/macos-dock-icon.png");
    // Safety: `png` is a compile-time constant PNG payload; all AppKit calls
    // happen on the main thread (guaranteed by MainThreadMarker).
    let data = unsafe { NSData::dataWithBytes_length(png.as_ptr() as *const _, png.len()) };
    let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) else {
        tracing::warn!("[dock-icon] rounded tile PNG failed to decode");
        return;
    };
    unsafe { app.setApplicationIconImage(Some(&image)) };
}

/// Give every window the Plethora mascot icon at runtime.
///
/// Bundled installs get their icons from the package (.desktop + hicolor on
/// Linux, the embedded .ico resource on Windows), but unbundled runs —
/// `tauri dev` and cargo-run binaries — would otherwise show the generic
/// window-manager cog. GTK accepts a runtime window icon on X11; Wayland
/// taskbars derive icons from the desktop entry instead (bundled installs
/// ship one). On Windows this covers the taskbar/alt-tab icon of dev runs.
#[cfg(any(target_os = "linux", target_os = "windows"))]
fn apply_window_icons(app: &tauri::AppHandle) {
    use tauri::Manager;
    const ICON_PNG: &'static [u8] = include_bytes!("../icons/icon.png");
    let icon = match tauri::image::Image::from_bytes(ICON_PNG) {
        Ok(icon) => icon,
        Err(err) => {
            tracing::warn!("[window-icon] mascot PNG failed to decode: {err}");
            return;
        }
    };
    for (_label, window) in app.webview_windows() {
        if let Err(err) = window.set_icon(icon.clone()) {
            tracing::warn!("[window-icon] failed to set on window: {err}");
        }
    }
}

#[tauri::command]
fn tray_take_pending_action(app: tauri::AppHandle) -> Option<String> {
    #[cfg(desktop)]
    {
        return app
            .try_state::<crate::tray::PendingTrayAction>()
            .and_then(|state| state.0.lock().ok().and_then(|mut guard| guard.take()));
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        None
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(not(target_os = "linux"))]
    startup_trace::mark("native-entry");
    #[cfg(target_os = "linux")]
    startup_trace::mark("tauri-entry");
    // Install the rustls crypto provider as the very first thing. reqwest's
    // `rustls-tls` feature compiles rustls 0.23 in `*-no-provider` mode, so no
    // provider is auto-registered. On Android the first TLS Client build (which
    // happens inside Wry's WebView request interception) panics with
    // "No rustls crypto provider is configured" and SIGABRTs the app. Installing
    // `ring` here (the backend reqwest selects) makes every later Client build
    // resolve a provider. Must run before dotenvy/Tauri init/client creation.
    let _ = rustls::crypto::ring::default_provider().install_default();

    // EARLY LOG: Entry point
    let _ = (|| -> anyhow::Result<()> {
        let log_path = std::env::temp_dir().join("plethora-startup.log");
        let mut file = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&log_path)?;
        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system time before UNIX epoch")
            .as_secs();
        writeln!(file, "[{timestamp}] startup: run() entry")?;
        Ok(())
    })();

    // Load .env file for environment variables (OAuth client IDs, etc.)
    // This must happen before any code that reads environment variables
    if let Err(e) = dotenvy::dotenv() {
        // Only log if .env exists but failed to load, not if it just doesn't exist
        if std::path::Path::new(".env").exists() {
            eprintln!("Warning: Failed to load .env file: {}", e);
        }
    }

    // EARLY LOG: After dotenv
    let _ = (|| -> anyhow::Result<()> {
        let log_path = std::env::temp_dir().join("plethora-startup.log");
        let mut file = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&log_path)?;
        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system time before UNIX epoch")
            .as_secs();
        writeln!(file, "[{timestamp}] startup: after dotenv")?;
        Ok(())
    })();

    // NOTE: WebKitGTK environment variables for Linux are now set in main.rs
    // before this function is called. This ensures they are set early enough
    // to affect all WebKit initialization.

    // NOTE: tracing initialization is now owned by tauri-plugin-log (registered
    // on the builder below). The plugin installs a global `log` logger; the
    // `log` feature on the `tracing` crate (see Cargo.toml) bridges tracing
    // events into that logger, so tracing::warn!/info!/error! reach Logcat on
    // Android and stdout+logfile on desktop.

    // The isolated rehearsal must not load assets from a concurrently running
    // production app's localhost server. Both origins are in the desktop ACL.
    #[cfg(all(not(dev), not(any(target_os = "android", target_os = "ios"))))]
    let (frontend_host, frontend_port) = if utils::keychain::isolated_preview_enabled() {
        ("127.0.0.1", 15173)
    } else {
        ("localhost", 9527)
    };

    // EARLY LOG: Before chrono
    let _ = (|| -> anyhow::Result<()> {
        let log_path = std::env::temp_dir().join("plethora-startup.log");
        let mut file = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&log_path)?;
        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system time before UNIX epoch")
            .as_secs();
        writeln!(file, "[{timestamp}] startup: before chrono")?;
        Ok(())
    })();

    // Early log for debugging startup crashes
    let _ = (|| -> anyhow::Result<()> {
        let log_path = std::env::temp_dir().join("plethora-startup.log");
        let mut file = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&log_path)?;
        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system time before UNIX epoch")
            .as_secs();
        writeln!(file, "[{timestamp}] startup: before builder")?;
        Ok(())
    })();

    // Check for command line argument to clear window state
    #[cfg(all(not(dev), not(any(target_os = "android", target_os = "ios"))))]
    {
        let clear_requested = std::env::args().any(|arg| {
            arg == "--clear-window-state" || arg == "--reset-window-state" || arg == "-c"
        });

        if clear_requested {
            // Clear the state under the CURRENT identifier first, then the
            // legacy `com.incrementum.app` one (kept so pre-rebrand installs
            // are covered too).
            let mut candidates: Vec<std::path::PathBuf> = Vec::new();
            if cfg!(target_os = "macos") {
                if let Some(data_dir) = dirs::data_dir() {
                    candidates.push(data_dir.join("com.plethora.app/.window-state.json"));
                    candidates.push(data_dir.join("com.incrementum.app/.window-state.json"));
                }
            } else {
                if let Some(config_dir) = dirs::config_dir() {
                    candidates.push(config_dir.join("com.plethora.app/.window-state.json"));
                    candidates.push(config_dir.join("com.incrementum.app/.window-state.json"));
                }
            }

            for path in candidates {
                if path.exists() {
                    let _ = std::fs::remove_file(&path);
                }
            }
        }
    }

    startup_trace::mark("builder-construction-start");
    let mut builder = tauri::Builder::default();

    // Single-instance must register before every other plugin (upstream requirement).
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            external_open::on_second_instance(app, argv, cwd);
        }));
    }

    #[cfg(target_os = "linux")]
    if startup_trace::enabled() {
        builder = builder
            .plugin(
                tauri::plugin::Builder::<_, ()>::new("startup-trace")
                    .js_init_script("window.__PLETHORA_STARTUP_TRACE__ = true;")
                    .build(),
            )
            .on_page_load(|webview, payload| {
                if webview.label() == "main" {
                    use tauri::webview::PageLoadEvent;
                    startup_trace::mark(match payload.event() {
                        PageLoadEvent::Started => "webview-load-start",
                        PageLoadEvent::Finished => "webview-load-complete",
                    });
                }
            });
    }

    #[cfg(any(target_os = "macos", target_os = "ios"))]
    {
        use std::sync::atomic::{AtomicU32, Ordering};
        static RECOVERY_COUNT: AtomicU32 = AtomicU32::new(0);
        builder = builder.on_web_content_process_terminate(move |webview| {
            let count = RECOVERY_COUNT.fetch_add(1, Ordering::Relaxed) + 1;
            let label = webview.label().to_string();
            tracing::warn!("[WebviewRecovery] content process terminated: {}", label);
            let app = webview.app_handle();
            let _ = app.emit(
                "webview-content-process-terminated",
                serde_json::json!({
                    "label": label,
                    "recoveryCount": count,
                }),
            );
            if let Err(err) = webview.reload() {
                tracing::error!("[WebviewRecovery] reload failed: {err}");
            }
        });
    }

    builder = builder
        // Logging — registered first so every other plugin's init is captured.
        // On Android, TargetKind::Stdout is auto-routed through android_logger
        // to Logcat (see tauri-plugin-log src/lib.rs ~line 589), which is what
        // makes `adb logcat` show app logs in release builds. On desktop we also
        // tee to a rotating log file in the OS log dir. The `tracing` crate's
        // `log` feature (Cargo.toml) bridges tracing::* events into this logger.
        .plugin({
            // Stdout → Logcat on Android (auto-routed by the plugin), and to the
            // console on desktop. Added first so every later plugin's init logs.
            let mut log_targets = vec![tauri_plugin_log::Target::new(
                tauri_plugin_log::TargetKind::Stdout,
            )];
            // Desktop also tees to a rotating file in the OS log dir.
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            log_targets.push(tauri_plugin_log::Target::new(
                tauri_plugin_log::TargetKind::LogDir { file_name: None },
            ));
            tauri_plugin_log::Builder::new()
                .targets(log_targets)
                .level(log::LevelFilter::Info)
                // Silence chatty dependency modules.
                .level_for("hyper", log::LevelFilter::Warn)
                .level_for("rustls", log::LevelFilter::Warn)
                .level_for("sqlx", log::LevelFilter::Warn)
                // pdf-extract logs per-glyph benign "Unicode mismatch"/missing
                // char notices at warn — one per glyph is a stdout flood that
                // lags the whole machine on Windows (issue #45). Real
                // extraction failures are error-level and stay visible.
                .level_for("pdf_extract", log::LevelFilter::Error)
                .build()
        });
    #[cfg(not(plethora_store))]
    {
        builder = builder.plugin(tauri_plugin_shell::init());
    }
    builder = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_deep_link::init())
        // Filesystem access for writeTextFile/readFile from
        // @tauri-apps/plugin-fs (used by app-state export, image save, and
        // NotebookLM artifact export). Dialog-picked paths are granted scope
        // automatically; the fs:default permission covers the rest.
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        // OS info — available on all targets (desktop + android + ios).
        // The frontend uses platform() to detect native mobile builds so it
        // can render the mobile UI shell instead of the desktop tabbed view.
        .plugin(tauri_plugin_os::init())
        // Folder import: recursive document import from a user-picked folder.
        // Desktop uses a native folder dialog + walkdir; Android uses SAF
        // (ACTION_OPEN_DOCUMENT_TREE) and iOS uses UIDocumentPickerViewController
        // in folder mode, staging files into app-private storage.
        .plugin(plethora_folder_import::init())
        .plugin(plethora_haptics::init())
        // Android system Back is intercepted by the scoped navigation plugin,
        // which claims one frontend transition before acknowledging root.
        .plugin(plethora_navigation::init())
        // On-device TTS for Android: native sherpa-onnx inference (KittenTTS
        // Micro / Kokoro-82M) with AudioTrack playback, audio focus, lifecycle,
        // model downloads, and System-TTS fallback — all owned by the Kotlin
        // plugin. No PCM crosses the Tauri IPC. Desktop commands return an
        // Android-only error; Pocket TTS is the desktop local option, untouched.
        .plugin(plethora_android_tts::init())
        // On-device generative AI for Android: ML Kit GenAI (Gemini Nano via
        // AICore) for capability detection, summarization, and free-form
        // prompting. Off Android the status command reports
        // `platform_unsupported` and inference returns a typed error, so the
        // frontend falls back to the configured cloud provider unchanged.
        .plugin(plethora_android_genai::init())
        .plugin(plethora_apple_intelligence::init())
        .plugin(plethora_windows_intelligence::init())
        // On-device STT for Android: sherpa-onnx long-form transcription of
        // imported audiobooks/podcasts (decode → VAD → OfflineRecognizer in a
        // foreground service). Rust orchestrates persistence by polling job
        // status; no PCM crosses the IPC. Non-Android commands reject with
        // `platform_unsupported`; the Groq cloud path stays untouched.
        .plugin(plethora_android_stt::init())
        .plugin(plethora_android_speech::init())
        .plugin(plethora_android_vision::init())
        .plugin(plethora_android_nlp::init())
        .plugin(plethora_android_search::init())

        .plugin(plethora_healthconnect::init());
    #[cfg(target_os = "ios")]
    { builder = builder.plugin(plethora_backup_exclusion::init()); }
    #[cfg(target_os = "android")]
    { builder = builder.plugin(plethora_credential_vault::init()); }
    #[cfg(feature = "native-healthkit")]
    { builder = builder.plugin(plethora_healthkit::init()); }
    #[cfg(not(plethora_store))]
    { builder = builder
        // StoreKit 2 billing (iOS): native product query, purchase with
        // appAccountToken, verified entitlements, restore, and the
        // Transaction.updates listener. On non-iOS targets every command
        // returns a typed UNSUPPORTED error (the crate compiles everywhere so
        // the command surface exists; the Swift side loads on iOS only).
        .plugin(plethora_storekit::init())
        // Google Play Billing (Android): native product query, purchase with
        // obfuscatedAccountId, query/restore, and PurchasesUpdatedListener
        // events. On non-Android targets every command returns
        // platform_unsupported (the crate compiles everywhere so the command
        // surface exists; the Kotlin side loads on Android only).
        .plugin(plethora_playbilling::init());
    }

    // Updater + process (relaunch after install) are desktop-only.
    // The plugin reads its config from the `plugins.updater` block in
    // tauri.conf.json. `tauri-plugin-process` provides the relaunch
    // command invoked from the frontend after a successful update.
    #[cfg(not(any(target_os = "ios", target_os = "android")))]
    {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
        builder = builder.plugin(tauri_plugin_process::init());
    }

    builder = builder.plugin(tauri_plugin_notification::init());

    // Desktop release builds serve the frontend over http://localhost via the
    // tauri-plugin-localhost plugin (a desktop-only dependency). This sidesteps
    // the `tauri://` custom-protocol being treated as a remote origin, which
    // otherwise breaks YouTube iframe embeds (Error 153). On android/ios the
    // plugin is absent from the dependency graph and the mobile build passes
    // --features custom-protocol, so Tauri serves the bundled frontendDist via
    // tauri:// instead — the mobile WebView can't reach the loopback server.
    #[cfg(all(not(dev), not(any(target_os = "android", target_os = "ios"))))]
    {
        builder = builder.plugin(tauri_plugin_localhost::Builder::new(frontend_port).host(frontend_host).build());
    }

    // Desktop-only: persist the main window's size and maximized state across
    // launches so the app reopens at the size the user left it. Mobile targets
    // don't have freely positionable windows, so it's gated to desktop.
    //
    // Only SIZE + MAXIMIZED are persisted. Persisting POSITION, VISIBLE,
    // DECORATIONS and FULLSCREEN triggers well-known macOS bugs in this plugin
    // (tauri-apps/plugins-workspace#1918 window gets stuck via is_maximized()
    // in restore_state; #3215 restore failures; #3289 window resized too small
    // / restored off-screen after a monitor disconnect) that can render the
    // whole window invisible. tauri.conf.json sets `center: true`, so with
    // POSITION disabled the window re-centers safely each launch.
    #[cfg(all(not(dev), not(any(target_os = "android", target_os = "ios"))))]
    {
        builder = builder.plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .build(),
        );
    }

    #[cfg(any(target_os = "linux", target_os = "windows", target_os = "macos"))]
    {
        builder = builder
            .menu(|app| {
                use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
                let mut menu = Menu::new(app)?;

                #[cfg(target_os = "macos")]
                {
                    use tauri::menu::Submenu;
                    let app_submenu = Submenu::with_items(
                        app,
                        "Plethora",
                        true,
                        &[
                            &PredefinedMenuItem::about(app, Some("About Plethora"), None)?,
                            &PredefinedMenuItem::separator(app)?,
                            &MenuItem::with_id(
                                app,
                                "clear-window-state",
                                "Clear Window State",
                                true,
                                None::<&str>,
                            )?,
                            &PredefinedMenuItem::separator(app)?,
                            &PredefinedMenuItem::hide(app, Some("Hide Plethora"))?,
                            &PredefinedMenuItem::separator(app)?,
                            &PredefinedMenuItem::quit(app, Some("Quit Plethora"))?,
                        ],
                    )?;
                    menu.append(&app_submenu)?;

                    // Put command palette accelerators in a normal application menu.
                    // NSApplication resolves these before WKWebView can swallow Cmd+K.
                    let edit_submenu = Submenu::with_items(
                        app,
                        "Edit",
                        true,
                        &[
                            &MenuItem::with_id(
                                app,
                                "accel-k",
                                "Command Palette",
                                true,
                                Some("Cmd+K"),
                            )?,
                            &MenuItem::with_id(
                                app,
                                "accel-p",
                                "Command Palette (P)",
                                true,
                                Some("Cmd+P"),
                            )?,
                            &PredefinedMenuItem::separator(app)?,
                            &PredefinedMenuItem::cut(app, None)?,
                            &PredefinedMenuItem::copy(app, None)?,
                            &PredefinedMenuItem::paste(app, None)?,
                            &PredefinedMenuItem::select_all(app, None)?,
                        ],
                    )?;
                    menu.append(&edit_submenu)?;
                }

                // Windows: no native menu bar — webview handles keyboard shortcuts directly.
                #[cfg(target_os = "windows")]
                {}

                #[cfg(target_os = "linux")]
                {}

                Ok(menu)
            })
            .on_menu_event(|app, event| {
                let id = event.id.as_ref();
                tracing::info!("[cmd+key] menu event fired: {}", id);

                if id == "clear-window-state" {
                    #[cfg(all(
                        not(dev),
                        not(any(target_os = "android", target_os = "ios"))
                    ))]
                    {
                        if let Ok(config_dir) = app.path().app_config_dir() {
                            let state_file = config_dir.join(".window-state.json");
                            if state_file.exists() {
                                let _ = std::fs::remove_file(&state_file);
                            }
                        }
                    }
                    use tauri_plugin_dialog::DialogExt;
                    app.dialog()
                        .message("Window state cleared. Please restart the application for changes to take effect.")
                        .title("Window State Reset")
                        .show(|_| {});
                    return;
                }

                if !matches!(id, "accel-k" | "accel-p") {
                    return;
                }

                tracing::info!("[cmd+key] emitting command-palette-open to webview");
                if app.get_webview_window("main").is_some() {
                    if let Err(e) = app.emit_to("main", "command-palette-open", id) {
                        tracing::error!("[cmd+key] emit_to FAILED: {}", e);
                    }
                }
            });
    }

    builder
        .setup(move |app| {
            let app_handle = app.handle().clone();
            install_panic_hook(app_handle.clone());
            log_startup(&app_handle, "startup: begin");
            startup_trace::mark("setup-entry");
            #[cfg(target_os = "linux")]
            if let Some(window) = app.get_webview_window("main") {
                startup_trace::attach_webview(&window);
            }

            // Dev runs are unbundled binaries; give them the rounded Dock
            // icon that bundled .app builds get from their icns.
            #[cfg(target_os = "macos")]
            apply_unbundled_dock_icon();

            // Same class of fix for Linux/Windows: unbundled runs get the
            // mascot as their window icon instead of the generic cog.
            #[cfg(any(target_os = "linux", target_os = "windows"))]
            apply_window_icons(&app.handle());

            // Native tray / menu-bar / status-area icon (requirement #20).
            // Desktop-only; see src/tray.rs for platform conventions. Failure
            // to create the tray must not abort startup (e.g. Linux
            // environments without a status-notifier host) — warn and continue.
            #[cfg(desktop)]
            {
                app.manage(crate::tray::PendingTrayAction::default());
                if let Err(err) = crate::tray::setup_tray(app) {
                    tracing::warn!("[tray] failed to create tray icon: {err}");
                }
            }


            // Verify window state file is valid JSON, delete if corrupted or empty
            #[cfg(all(
                not(dev),
                not(any(target_os = "android", target_os = "ios"))
            ))]
            {
                if let Ok(config_dir) = app.path().app_config_dir() {
                    let state_file = config_dir.join(".window-state.json");
                    if state_file.exists() {
                        let mut needs_delete = false;
                        if let Ok(content) = std::fs::read_to_string(&state_file) {
                            if content.trim().is_empty() || serde_json::from_str::<serde_json::Value>(&content).is_err() {
                                needs_delete = true;
                            }
                        } else {
                            needs_delete = true;
                        }
                        if needs_delete {
                            tracing::warn!("Window state file is corrupted or empty, deleting to prevent startup hangs: {:?}", state_file);
                            let _ = std::fs::remove_file(&state_file);
                        }
                    }
                }
            }

            // Register managed state for one-shot startup notices before any
            // code that might set one (e.g. database recovery) runs.
            startup_notice::register(&app_handle);
            let diag_dir = app
                .path()
                .app_local_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("com.plethora.app"))
                .join("diagnostics");
            let cli_args_owned: Vec<String> = std::env::args().collect();
            let cli_args_refs: Vec<&str> = cli_args_owned.iter().map(|s| s.as_str()).collect();
            let cli_diag = diagnostics::config::CliDiagnosticsArgs::from_args(cli_args_refs);
            let export_on_start = cli_diag.export_path.clone();
            let diag_svc = diagnostics::DiagnosticsService::initialize(
                diag_dir,
                cli_diag,
                tokio::runtime::Handle::try_current().ok(),
            );
            if let Some(dest) = export_on_start {
                let _ = diag_svc.export_bundle(diagnostics::bundle::BundleExportOptions {
                    destination_path: dest,
                    excluded_categories: Vec::new(),
                    max_bytes: None,
                });
            }
            app.manage(BackendReadyState::default());
            app.manage(commands::health::DemoHealthVault::default());
            app.manage(commands::health_sources::HealthSourceOperations::default());
            app.manage(health::oauth::HealthOAuthManager::default());
            app.manage(health::importers::ImportJobManager::default());
            commands::health_cloud::listen_for_mobile_callback(&app_handle);
            app.manage(external_open::PendingExternalOpens::default());

            // Window APIs stay on the setup thread. Let the WebView paint
            // while required local initialization proceeds on the runtime.
            if let Some(window) = app.get_webview_window("main") {
                // On desktop release builds the frontend is served over
                // http://localhost via tauri-plugin-localhost, so navigate
                // the main window there. On android/ios the localhost plugin
                // is absent and the frontend is served from the bundled
                // frontendDist via the tauri:// protocol — navigating to
                // localhost:9527 there leaves the screen blank ("could not
                // be loaded"), so skip the redirect on mobile.
                #[cfg(all(
                    not(dev),
                    not(any(target_os = "android", target_os = "ios"))
                ))]
                if let Ok(url) = Url::parse(&format!("http://{frontend_host}:{frontend_port}/")) {
                    let _ = window.navigate(url);
                }
                #[cfg(all(
                    feature = "devtools",
                    not(any(target_os = "ios", target_os = "android"))
                ))]
                if crate::utils::keychain::env_or_legacy("PLETHORA_OPEN_DEVTOOLS").is_some() {
                    window.open_devtools();
                }
                startup_trace::mark("webview-setup-complete");

                // Hide the Linux menu bar where it would otherwise clutter the UI.
                // Windows WebView2 needs the native menu visible for accelerators.
                #[cfg(target_os = "linux")]
                {
                    let _ = window.hide_menu();
                }

                #[cfg(desktop)]
                external_open::queue_startup_args(&app_handle);
            }

            let app = app_handle.clone();
            let initialize = async move {
                let app_handle = app.clone();
                // These services are constructed in the Tokio runtime.
                app.manage(AppState::new());
                let saved_ai_config =
                    commands::ai::load_ai_config_preferences(&app);
                app.manage(AIState {
                    config: Arc::new(std::sync::Mutex::new(saved_ai_config)),
                });
                app.manage(rss_smart_feeds::worker::SmartFeedWorkerState::new());
                app.manage(FocusTimer::new());
                app.manage(media_control::MediaControlBridge::default());
                app.manage(media_compat::jobs::MediaCompatState::new());
                app.manage(audio_lifecycle::AudioLifecycleState::default());
                audio_lifecycle::start(&app);
                app.manage(commands::podcast::PodcastTranscriptionTokens::default());
                // document_id -> plugin job id for running on-device STT jobs
                // (cancel support for transcribe_audio_file_on_device).
                app.manage(commands::podcast::OnDeviceSttJobs::default());
                app.manage(Arc::new(entitlements::EntitlementCache::new()));
                app.manage(Arc::new(plethora_auth::AuthManager::new()));
                startup_trace::mark("auth-init-start");
                plethora_auth::init(app.clone());
                startup_trace::mark("auth-init-complete");
                app.manage(Arc::new(plethora_cloud::CloudJobService::new()));
                app.manage(Arc::new(sync::SyncEngine::new()));

                // Initialize the OCR processor with defaults before any IPC
                // can arrive: cold-start OCR commands used to fail with
                // "OCR processor not initialized" (issue #44 bug 04). The
                // user's persisted settings replace the defaults when the
                // settings UI loads/saves via update_ocr_config.
                startup_trace::mark("ocr-init-start");
                commands::ocr::ensure_processor_initialized().await;
                startup_trace::mark("ocr-init-complete");

                let isolated_preview = utils::keychain::isolated_preview_enabled();
                let app_dir = if let Some(custom_dir) = std::env::var_os("PLETHORA_DATA_DIR")
                    .filter(|v| !v.is_empty())
                {
                    std::path::PathBuf::from(custom_dir)
                } else {
                    let base = app
                        .path()
                        .app_data_dir()
                        .context("Failed to get app data dir")?;
                    if isolated_preview {
                        base.join("reading-preview-sandbox")
                    } else {
                        base
                    }
                };

                #[cfg(feature = "startup-bench")]
                startup_fixture::validate_dir(&app_dir)?;

                log_startup(
                    &app_handle,
                    &format!("startup: app data dir = {}", app_dir.display()),
                );

                std::fs::create_dir_all(&app_dir).with_context(|| {
                    format!("Failed to create app data dir: {}", app_dir.display())
                })?;

                sync::keys::init_storage(app_dir.clone());

                log_startup(&app_handle, "startup: app data dir ready");

                // One-time legacy Incrementum → Plethora data migration
                // (task 3.1, desktop only). Detection arms a pending marker
                // BEFORE the fresh database makes the directory non-empty;
                // the consent dialog itself lives in the frontend so it can
                // be localized (see MainLayout).
                #[cfg(not(any(target_os = "android", target_os = "ios")))]
                if !isolated_preview {
                    if let Some(legacy_dir) = legacy_data::detect_pending_migration(&app_dir) {
                        log_startup(
                            &app_handle,
                            &format!(
                                "startup: legacy data available at {}",
                                legacy_dir.display()
                            ),
                        );
                        startup_notice::set(
                            &app_handle,
                            StartupNotice::LegacyDataAvailable {
                                legacy_path: legacy_dir.display().to_string(),
                            },
                        );
                    } else if let Some(report) =
                        legacy_data::take_migration_completion_notice(&app_dir)
                    {
                        log_startup(&app_handle, "startup: legacy data migration completed");
                        startup_notice::set(
                            &app_handle,
                            StartupNotice::LegacyDataMigrated {
                                legacy_path: report.legacy_dir,
                                backup_db: report.backup_db,
                            },
                        );
                    }
                }

                // Never mutate SQLite siblings created by an external file
                // sync tool; preserve them and surface a dismissible notice.
                detect_database_integrity_artifacts(&app_handle, &app_dir);

                let db_path = database::connection::resolve_database_path(&app_dir);

                let (db, db_outcome) = Database::open_or_recover(db_path)
                    .await
                    .context("Failed to initialize database")?;

                if matches!(
                    db_outcome,
                    database::connection::OpenOutcome::RecoveredAfterQuarantine
                ) {
                    // The on-disk database was corrupt and got quarantined aside;
                    // a fresh empty database now lives at db_path. Tell the
                    // frontend so it can surface a "your database was reset —
                    // restore from a backup?" notice. The webview may not be
                    // listening yet, so also stash a pending notice the frontend
                    // can poll on boot (see `consume_startup_notice`).
                    log_startup(
                        &app_handle,
                        "startup: database was CORRUPT — quarantined and recreated",
                    );
                    tracing::error!(
                        "Startup database failed integrity check; quarantined the \
                         corrupt file and created a fresh database. Local data was reset."
                    );
                    startup_notice::set(
                        &app_handle,
                        StartupNotice::DatabaseRecoveredAfterQuarantine,
                    );
                    let _ = app_handle.emit("database-recovered", ());
                } else if matches!(db_outcome, database::connection::OpenOutcome::CreatedFresh) {
                    #[cfg(target_os = "android")]
                    {
                        // Current Plethora location first; the legacy
                        // Incrementum paths stay watched so pre-rebrand
                        // auto-backups are still offered (task 3.9).
                        let paths = [
                            "/storage/emulated/0/Download/Plethora/Plethora_Backup_Auto.db",
                            "/sdcard/Download/Plethora/Plethora_Backup_Auto.db",
                            "/storage/emulated/0/Download/Incrementum/Incrementum_Backup_Auto.db",
                            "/sdcard/Download/Incrementum/Incrementum_Backup_Auto.db",
                        ];
                        for p in &paths {
                            let path = std::path::Path::new(p);
                            if path.exists() {
                                tracing::info!("Found database auto-backup at: {}", p);
                                startup_notice::set(
                                    &app_handle,
                                    StartupNotice::AutoBackupFound {
                                        backup_path: p.to_string(),
                                    },
                                );
                                break;
                            }
                        }
                    }
                }

                let pool = db.pool().clone();
                log_startup(&app_handle, "startup: database initialized");
                startup_trace::mark("database-open-complete");

                #[cfg(target_os = "linux")]
                if startup_trace::enabled() {
                    let delay = std::env::var("PLETHORA_STARTUP_MIGRATION_DELAY_MS")
                        .ok().and_then(|value| value.parse::<u64>().ok()).unwrap_or(0).min(30_000);
                    if delay > 0 {
                        tokio::time::sleep(std::time::Duration::from_millis(delay)).await;
                    }
                }

                startup_trace::mark("migrations-start");
                crate::database::migrations::run_migrations(&pool)
                    .await
                    .context("Failed to run migrations")?;

                log_startup(&app_handle, "startup: migrations complete");
                startup_trace::mark("migrations-complete");

                #[cfg(feature = "startup-bench")]
                startup_fixture::prepare(&app_dir, &pool).await?;

                // Publish database handles only once required migrations and
                // recovery are complete. Commands using the shared readiness
                // gate wait for the rest of managed state as well.
                let repo = database::Repository::new(pool.clone());
                if !app.manage(repo.clone()) {
                    anyhow::bail!("Repository state was already managed before database setup");
                }
                *app.state::<AppState>().db.lock().expect("app state mutex poisoned") = Some(db);

                match commands::health::open_vault(&app, &app_dir).await {
                    Ok(vault) => {
                        app.manage(vault);
                    }
                    Err(error) => tracing::warn!(%error, "Health vault unavailable"),
                }

                migrations::fsrs7_migration::spawn_fsrs7_migration(pool.clone());

                // Close reading sessions the last run left open — a crash, a
                // force-quit, or an OS shutdown. Each is ended at its last
                // recorded heartbeat, so the unobserved gap since then adds
                // nothing to the document's time. Idempotent: a second launch
                // finds nothing left to close.
                match database::ItemActivityRepository::new(pool.clone())
                    .close_stale_reading_sessions()
                    .await
                {
                    Ok(0) => {}
                    Ok(recovered) => {
                        tracing::info!("Recovered {} stale reading session(s)", recovered);
                    }
                    Err(e) => {
                        tracing::warn!("Failed to recover stale reading sessions: {}", e);
                    }
                }

                // Initialize cloud auth provider and AI key store (managed immediately so commands can access them)
                let legacy_store_dir = if isolated_preview {
                    None
                } else {
                    let legacy = legacy_data::legacy_app_data_dir(&app_dir);
                    if legacy.is_dir() {
                        Some(legacy)
                    } else {
                        None
                    }
                };
                let auth_store =
                    cloud::auth_store::AuthStore::new(app_dir.clone(), legacy_store_dir.clone());
                let cloud_auth_provider = cloud::auth_store::CloudAuthProvider::new();
                let ai_key_store =
                    commands::ai_key_store::AIKeyStore::new(app_dir.clone(), legacy_store_dir);

                app.manage(cloud_auth_provider.clone());
                app.manage(auth_store.clone());
                app.manage(ai_key_store.clone());
                app.manage(commands::study_plan_research::StudyPlanResearchRequestState::default());
                app.manage(pocket_tts::PocketTTSInstallState::default());
                app.manage(tts::SherpaTtsState::default());
                app.manage(Arc::new(tts::chatterbox::ChatterboxSupervisor::new()));
                app.manage(models::hf::commands::ActiveHfDownloads::default());
                app.manage(transcription::TranscriptionState {
                    job_queue: transcription::job_queue::JobQueue::new(
                        app.clone(),
                        repo.clone(),
                    ),
                    auto_queue: transcription::auto_queue::AutoTranscriptionQueue::new(
                        app.clone(),
                        repo.clone(),
                    ),
                });
                // AI learning semantic index: background chunking/embedding
                // worker + retrieval state (no AppHandle dependency — it is
                // fully testable against an in-memory database).
                app.manage(commands::ai_learning::AiLearningState::new(
                    repo.clone(),
                ));
                let mirage_engine =
                    vision::MirageEngine::with_models_dir(app_dir.join("models"));
                app.manage(mirage_engine.clone());
                vision::search_worker::spawn_background_visual_indexer(
                    repo.clone(),
                    mirage_engine,
                    16,
                );
                // On-device embedding bridge (task 4.5, design D10): hand the
                // indexer a direct Rust→Kotlin path into the android-genai
                // plugin's EmbeddingGemma command. Android only; everywhere
                // else the OnDevice backend stays the lexical-only stub.
                #[cfg(target_os = "android")]
                {
                    let bridge_app = app.clone();
                    ai_learning::embeddings_backend::install_on_device_embedder(std::sync::Arc::new(
                        move |texts: &[String], normalize: bool, kind: &str| {
                            let plugin_kind = match kind {
                                "query" => plethora_android_genai::EmbeddingKind::Query,
                                _ => plethora_android_genai::EmbeddingKind::Document,
                            };
                            plethora_android_genai::embed_texts_via_app(
                                &bridge_app,
                                texts.to_vec(),
                                normalize,
                                plugin_kind,
                            )
                            .map(|result| {
                                ai_learning::embeddings_backend::OnDeviceEmbedOutput {
                                    vectors: result.vectors,
                                }
                            })
                            .map_err(|e| {
                                ai_learning::embeddings_backend::OnDeviceEmbedFailure {
                                    code: e.code,
                                    message: e.message,
                                }
                            })
                        },
                    ));
                }

                #[cfg(target_os = "ios")]
                {
                    let bridge_app = app.clone();
                    ai_learning::embeddings_backend::install_on_device_embedder(std::sync::Arc::new(
                        move |texts: &[String], _normalize: bool, _kind: &str| {
                            plethora_apple_intelligence::embed_texts_via_app(
                                &bridge_app,
                                texts.to_vec(),
                                None,
                            )
                            .map(|result| {
                                ai_learning::embeddings_backend::OnDeviceEmbedOutput {
                                    vectors: result
                                        .vectors
                                        .into_iter()
                                        .map(|v| v.into_iter().map(|x| x as f32).collect())
                                        .collect(),
                                }
                            })
                            .map_err(|e| {
                                ai_learning::embeddings_backend::OnDeviceEmbedFailure {
                                    code: e.code,
                                    message: e.message,
                                }
                            })
                        },
                    ));
                    let spotlight_app = app.clone();
                    let spotlight_app_delete = app.clone();
                    ai_learning::spotlight::install_spotlight_projector(
                        std::sync::Arc::new(move |items: &[ai_learning::spotlight::SpotlightItem]| {
                            let payload: Vec<serde_json::Value> = items
                                .iter()
                                .map(|item| {
                                    serde_json::json!({
                                        "identifier": item.identifier,
                                        "domain": item.domain,
                                        "title": item.title,
                                        "text": item.text,
                                        "uri": item.uri,
                                    })
                                })
                                .collect();
                            let _ = plethora_apple_intelligence::spotlight_donate_via_app(
                                &spotlight_app,
                                serde_json::Value::Array(payload),
                            );
                        }),
                        std::sync::Arc::new(move |ids: &[String]| {
                            let _ = plethora_apple_intelligence::spotlight_delete_via_app(
                                &spotlight_app_delete,
                                ids.to_vec(),
                            );
                        }),
                    );
                }

                let active_episode_ids = app
                    .state::<commands::podcast::PodcastTranscriptionTokens>()
                    .lock()
                    .map(|tokens| tokens.keys().cloned().collect::<HashSet<_>>())
                    .unwrap_or_default();
                let sweep_app = app_handle.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    sweep_orphaned_transcription_temp_files(sweep_app, active_episode_ids);
                });

                // block app startup.  Providers are registered into the managed
                // state once loaded.
                let bg_cloud_auth = cloud_auth_provider.clone();
                let bg_auth_store = auth_store.clone();
                tauri::async_runtime::spawn(async move {
                    for provider_type in &[
                        cloud::CloudProviderType::OneDrive,
                        cloud::CloudProviderType::GoogleDrive,
                        cloud::CloudProviderType::Dropbox,
                    ] {
                        if let Ok(Some(token)) = bg_auth_store.get_token(*provider_type).await {
                            let provider: Box<dyn cloud::CloudProvider> = match provider_type {
                                cloud::CloudProviderType::OneDrive => {
                                    Box::new(cloud::OneDriveProvider::with_token(
                                        cloud::OneDriveConfig::default(),
                                        token,
                                    ))
                                }
                                cloud::CloudProviderType::GoogleDrive => {
                                    Box::new(cloud::GoogleDriveProvider::with_token(
                                        cloud::GoogleDriveConfig::default(),
                                        token,
                                    ))
                                }
                                cloud::CloudProviderType::Dropbox => {
                                    Box::new(cloud::DropboxProvider::with_token(
                                        cloud::DropboxConfig::default(),
                                        token,
                                    ))
                                }
                            };
                            bg_cloud_auth.set_provider(*provider_type, provider);
                        }
                    }
                    tracing::info!("Cloud auth token loading complete");
                });

                // Load API keys from keychain into in-memory AIState on startup.
                let ai_state_handle: tauri::State<'_, AIState> = app.state::<AIState>();
                let ai_config_mutex = Arc::clone(&ai_state_handle.config);
                let bg_key_store = ai_key_store.clone();
                drop(ai_state_handle);
                tauri::async_runtime::spawn(async move {
                    for provider in &["openai", "anthropic", "openrouter", "brave", "deepseek"] {
                        match bg_key_store.get_key(provider).await {
                            Ok(Some(key)) => {
                                let mut config =
                                    ai_config_mutex.lock().expect("AI config mutex poisoned");
                                let current = config.get_or_insert_with(Default::default);
                                match *provider {
                                    "openai" => current.api_keys.openai = Some(key),
                                    "anthropic" => current.api_keys.anthropic = Some(key),
                                    "openrouter" => current.api_keys.openrouter = Some(key),
                                    "brave" => current.api_keys.brave = Some(key),
                                    "deepseek" => current.api_keys.deepseek = Some(key),
                                    _ => {}
                                }
                            }
                            Ok(None) => {}
                            Err(e) => {
                                tracing::warn!("Failed to load AI key for {}: {}", provider, e);
                            }
                        }
                    }
                    tracing::info!("AI API keys loaded from keychain");
                });

                // Check and import demo content in the background so it doesn't
                // block app startup.
                let demo_repo = repo.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = demo::check_and_import_demo_content(&demo_repo).await {
                        tracing::warn!("Demo content import failed: {}", e);
                    }
                });

                // Sweep any stale unreferenced staging import files older than 24h
                commands::document::sweep_stale_staging_files(&app_handle, &repo).await;

                // Repository state was managed earlier in setup (right after it
                // was created), so there is nothing to manage here.

                Ok::<(), anyhow::Error>(())
            };
            tauri::async_runtime::spawn(async move {
                let result = initialize.await;
                let readiness = app_handle.state::<BackendReadyState>();
                match result {
                    Ok(()) => {
                        readiness.mark_ready();
                        startup_trace::mark("native-ready");
                        log_startup(&app_handle, "startup: backend ready");
                        log_startup(&app_handle, "startup: complete");
                    }
                    Err(err) => {
                        readiness.finish(Err("local-startup-failed"));
                        startup_trace::mark("native-failed");
                        log_startup(&app_handle, &format!("startup: error: {err:#}"));
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            wait_for_backend_ready,
            start_optional_runtime,
            ping_health,
            commands::health::health_list_providers,
            commands::health_cloud::health_connect_cloud,
            commands::health_cloud::health_sync_cloud,
            commands::health_sources::health_connect_native,
            commands::health_sources::health_sync_native,
            commands::health_sources::health_disconnect_provider,
            commands::health::health_get_connections,
            commands::health::health_get_source_preferences,
            commands::health::health_set_source_preferences,
            commands::health::health_get_privacy_settings,
            commands::health::health_update_privacy_settings,
            commands::health::health_get_consent_log,
            commands::health::health_upsert_manual_sleep,
            commands::health::health_get_manual_sleep,
            commands::health::health_delete_manual_sleep,
            commands::health::health_override_sleep_kind,
            commands::health::health_import_file,
            commands::health::health_export_json,
            commands::health::health_import_encrypted_bundle,
            commands::health::health_export_encrypted_bundle,
            commands::health::health_load_demo_dataset,
            commands::health::health_clear_demo_dataset,
            commands::health::health_delete_provider_data,
            commands::health::health_wipe_all_data,
            commands::health::health_get_sleep_chart_data,
            commands::health::health_get_learning_insights,
            commands::health::health_get_study_plan_insights,
            commands::health::health_list_import_adapters,
            commands::health::health_get_provider_export_guides,
            commands::health::health_pick_wearable_import_files,
            commands::health::health_preview_wearable_import,
            commands::health::health_commit_wearable_import,
            commands::health::health_cancel_wearable_import,
            commands::health::health_list_import_batches,
            commands::health::health_delete_import_batch,
            commands::health::health_save_csv_mapping_profile,
            commands::health::health_list_csv_mapping_profiles,
            commands::health::health_delete_csv_mapping_profile,
            commands::health::health_pick_watched_folder,
            commands::health::health_add_watched_folder,
            commands::health::health_list_watched_folders,
            commands::health::health_remove_watched_folder,
            commands::health::health_scan_watched_folders,
            commands::memory_scenario::get_memory_scenario_config,
            #[cfg(plethora_apk)]
            download_update_apk,
            updater_bundle_type,
            consume_startup_notice,
            migrate_legacy_data,
            decline_legacy_data_migration,
            restore_local_db_backup,
            apply_theme_vibrancy,
            commands::get_help_index_summary,
            commands::get_bundled_help_index,
            commands::search_help_docs_native,
            commands::get_documents,
            commands::mirage_status,
            commands::mirage_ensure_model,
            commands::mirage_analyze_image,
            commands::mirage_snap_to_extract,
            commands::mirage_generate_occlusion_cards,
            commands::mirage_create_region_occlusion_card,
            commands::mirage_search_visual,
            commands::mirage_index_asset,
            commands::create_language_profile,
            commands::get_language_profiles,
            commands::get_language_profile,
            commands::update_language_profile,
            commands::archive_language_profile,
            commands::unarchive_language_profile,
            commands::delete_language_profile_association,
            commands::delete_language_profile,
            commands::get_active_language_profile,
            commands::set_active_language_profile,
            commands::associate_language_profile_content,
            commands::get_language_profile_associations,
            external_open::take_pending_external_opens,
            commands::resolve_language_profile_context,
            commands::get_language_profile_suggestion,
            commands::dismiss_language_profile_suggestion,
            commands::export_language_profiles,
            commands::import_language_profiles,
            commands::serialize_language_profiles_for_sync,
            commands::apply_language_profiles_sync,
            commands::upsert_language_lexical_entry,
            commands::get_language_lexical_entry,
            commands::list_language_lexical_entries,
            commands::search_language_lexical_entries,
            commands::delete_language_lexical_entry,
            commands::delete_language_occurrence,
            commands::purge_expired_language_occurrences,
            commands::list_language_surface_forms,
            commands::list_language_lookup_events,
            commands::import_language_lexicon,
            commands::record_language_encounter,
            commands::record_language_encounter_batch,
            commands::list_language_occurrences,
            commands::record_language_lookup,
            commands::migrate_language_lookup_history,
            commands::apply_language_lexical_override,
            commands::export_language_lexicon,
            commands::serialize_language_lexicon_for_sync,
            commands::apply_language_lexicon_sync,
            commands::get_language_knowledge_state,
            commands::resolve_language_knowledge_state,
            commands::set_language_knowledge_state,
            commands::set_language_knowledge_states_batch,
            commands::record_language_knowledge_evidence,
            commands::list_language_knowledge_history,
            commands::undo_language_knowledge_change,
            commands::create_language_memorization_link,
            commands::list_language_knowledge_states,
            commands::list_language_memorization_links,
            commands::delete_language_memorization_link,
            commands::list_language_knowledge_evidence,
            commands::preview_language_known_word_import,
            commands::import_language_known_words,
            commands::export_language_knowledge,
            commands::serialize_language_knowledge_for_sync,
            commands::apply_language_knowledge_sync,
            commands::upsert_language_practice_attempt,
            commands::get_language_practice_attempt,
            commands::list_language_practice_attempts,
            commands::import_language_practice_attempts,
            commands::delete_language_practice_attempt,
            commands::purge_expired_language_practice_attempts,
            commands::export_language_practice_attempts,
            commands::upsert_language_phrase,
            commands::list_language_phrases,
            commands::delete_language_phrase,
            commands::upsert_language_srs_draft,
            commands::find_language_srs_draft_by_key,
            commands::upsert_language_audio_alignment,
            commands::list_language_audio_alignments,
            commands::upsert_language_coverage_result,
            commands::get_language_coverage_results,
            commands::invalidate_language_coverage_for_entry,
            commands::upsert_language_recommendation_candidate,
            commands::list_language_recommendation_candidates,
            commands::record_language_analytics_event,
            commands::list_language_analytics_daily,
            commands::record_language_generated_document,
            commands::list_language_generated_documents,
            commands::put_language_translation_cache,
            commands::get_language_translation_cache,
            commands::put_language_processing_job,
            commands::get_language_processing_job,
            commands::put_language_processing_chunk,
            commands::get_language_processing_chunks,
            commands::put_language_processing_result,
            commands::get_language_processing_result,
            commands::list_language_packs,
            commands::install_language_pack_with_entries,
            commands::lookup_language_pack_dictionary,
            commands::verify_language_pack,
            commands::remove_language_pack,
            commands::get_document,
            commands::resolve_document_cover,
            commands::set_document_cover,
            commands::create_document,
            commands::update_document,
            commands::set_document_privacy,
            commands::merge_document_metadata,
            commands::clear_document_category,
                                                                                                                        commands::get_learning_item_ids_modified_since,
            commands::get_learning_items_for_postpone,
                                                                                                                                                                                                                                                                                                                                                                                    commands::update_document_content,
            commands::update_document_priority,
            commands::update_document_progress,
            commands::delete_document,
            commands::bulk_delete_documents,
            commands::bulk_move_documents_to_collection,
            commands::bulk_set_document_priority,
            commands::dismiss_document,
            commands::archive_document,
            commands::collections::get_collections,
            commands::collections::create_collection,
            commands::collections::get_collection,
            commands::collections::update_collection,
            commands::collections::delete_collection,
            commands::collections::get_active_collection,
            commands::collections::set_active_collection,
            commands::collections::get_collection_due_count,
            commands::saved_queues::get_saved_queues,
            commands::saved_queues::get_saved_queue,
            commands::saved_queues::create_saved_queue,
            commands::saved_queues::update_saved_queue,
            commands::saved_queues::delete_saved_queue,
            commands::saved_queues::get_active_saved_queue_id,
            commands::saved_queues::set_active_saved_queue_id,
            commands::get_document_position,
            commands::reading_continuation::get_reading_stop_context,
            commands::reading_continuation::submit_reading_stop,
            commands::reading_continuation::preview_reading_migration,
            commands::reading_continuation::upgrade_reading_library_on_device,
            commands::reading_continuation::reading_library_upgrade_available,
            commands::reading_continuation::preview_reading_offers,
            commands::reading_continuation::commit_reading_foreground_activation,
            commands::reading_continuation::list_recent_reading_receipts,
            commands::reading_continuation::clear_reading_run,
            commands::audio_playback::claim_audio_owner,
            commands::audio_playback::commit_audio_checkpoint,
            commands::audio_playback::get_audio_checkpoint,
            commands::audio_playback::get_audio_session,
            commands::audio_playback::save_audio_session,
            commands::audio_playback::reconcile_native_audio_journal,
            commands::audio_sources::resolve_native_audio_source,
            commands::save_document_position,
            commands::get_document_progress,
            commands::create_bookmark,
            commands::list_bookmarks,
            commands::delete_bookmark,
            commands::start_reading_session,
            commands::end_reading_session,
            commands::get_active_session,
            commands::record_active_time,
            commands::get_item_stats_summary,
            commands::get_item_stats_detail,
            commands::get_documents_with_progress,
            commands::get_startup_snapshot,
            commands::get_daily_reading_stats,
            commands::import_document,
            commands::import_documents,
            commands::import_document_from_bytes,
            commands::import_document_multi,
            commands::stage_import_file_start,
            commands::append_import_file_chunk,
            commands::import_pdf_highlights_as_extracts,
            commands::read_document_file,
            commands::hash_document_file,
            commands::get_pdf_document_source_info,
            commands::read_pdf_document_range,
            commands::save_rotated_pdf_copy,
            commands::save_pdf_page_copy,
            commands::save_pdf_viewer_artifact,
            commands::get_pdf_reflow_cache_page,
            commands::put_pdf_reflow_cache_page,
            commands::delete_pdf_reflow_cache,
            commands::pdf_reflow_get_page,
            commands::pdf_reflow_put_page,
            commands::pdf_reflow_put_asset,
            commands::pdf_reflow_get_asset,
            commands::pdf_reflow_delete_cache,
            commands::pdf_reflow_analyze_page,
            commands::pdf_reflow_apply_ocr_page,
            commands::pdf_reflow_build_graphical_fallback,
            commands::pdf_reflow_resolve_selection,
            commands::pdf_reflow_selection_rects,
            media_server::get_media_stream_url,
            media_compat::commands::probe_media_transport,
            media_compat::commands::inspect_local_media,
            media_compat::commands::get_media_runtime_capabilities,
            media_compat::commands::plan_media_playback,
            media_compat::commands::start_media_compatibility_job,
            media_compat::commands::cancel_media_compatibility_job,
            media_compat::commands::list_media_compatibility_jobs,
            media_compat::commands::get_media_compatibility_artifact_url,
            media_compat::commands::get_media_compatibility_cache_usage,
            media_compat::commands::clear_media_compatibility_cache,
            media_compat::commands::prune_media_compatibility_cache,
            media_compat::commands::start_media_stream_session,
            media_compat::commands::stop_media_stream_session,
            epub_server::get_epub_stream_url,
            web_proxy::get_web_proxy_url,
            web_proxy::set_web_bridge_script,
            commands::fetch_url_content,
                                                commands::fetch_web_page_preview,
            commands::store_source_snapshot,
            commands::capture_rendered_dom,
            commands::update_web_article,
            commands::find_document_id_by_source_url,
            commands::delete_source_snapshots,
            commands::cleanup_source_snapshots,
            commands::convert_pdf_to_html,
            commands::convert_document_pdf_to_html,
            commands::extract_document_text,
            commands::get_extracts,
            commands::get_extract,
            commands::create_extract,
            commands::update_extract,
            commands::update_pdf_annotation,
            commands::delete_extract,
            commands::set_extract_priority,
            commands::get_learning_object_sources,
            commands::get_session_learning_object_sources,
            commands::bulk_delete_extracts,
            commands::get_card_source_context,
            commands::bulk_generate_cards,
            commands::submit_extract_review,
            commands::create_cloze_from_extract,
            commands::create_qa_from_extract,
            commands::get_recent_extracts_bounded,
            commands::get_reviewable_extracts,
            commands::get_due_items,
            commands::create_learning_item,
            commands::create_learning_items_batch,
            commands::record_ai_provenance,
            commands::get_ai_provenance,
            commands::ai_conversation_list,
            commands::ai_conversation_get,
            commands::ai_conversation_create,
            commands::ai_conversation_update_metadata,
            commands::ai_conversation_delete,
            commands::ai_conversation_commit_draft,
            commands::ai_conversation_append_turn,
            commands::ai_conversation_finalize_attempt,
            commands::ai_conversation_append_attempt,
            commands::ai_conversation_replace_sources,
            commands::ai_conversation_journal_import,
            commands::ai_conversation_list_import_journal,
            commands::assistant_panel_conversations_get,
            commands::assistant_panel_conversations_set,
            commands::update_learning_item_content_with_version,
            commands::update_learning_item_tags,
            commands::update_learning_item_priority,
            commands::get_auto_postpone_candidates,
            commands::apply_auto_postpone_plan,
            commands::build_neural_queue,
            commands::get_neural_queue_front,
            commands::get_neural_queue_resolved_front,
            commands::consume_neural_queue_element,
            commands::refill_neural_queue_if_depleted,
            commands::get_neural_queue_remaining,
            // Knowledge relationships (Phase 5): concepts + typed links
            // (D21) and the passage extract-worthiness cache (D23). Kept
            // with the knowledge-infrastructure registrations.
            commands::upsert_concept,
            commands::get_concept,
            commands::find_concepts_by_names,
            commands::list_concepts,
            commands::list_confirmed_concept_links,
            commands::propose_concept_link,
            commands::save_concept_link_suggestions,
            commands::update_concept_link,
            commands::accept_concept_link,
            commands::dismiss_concept_link,
            commands::delete_concept_link,
            commands::list_concept_links_for,
            commands::list_concept_links_targeting,
            commands::get_concept_backlinks,
            commands::concept_link_fingerprint_dismissed,
            commands::get_concept_evidence_annotation,
            commands::get_passage_score,
            commands::put_passage_score,
            commands::cleanup_passage_scores,
            commands::get_passage_score_dismissals,
            commands::put_passage_score_dismissal,
            commands::get_items_by_tag,
            commands::get_learning_item_versions,
            commands::revert_learning_item_version,
            commands::set_learning_item_prerequisites,
            commands::get_learning_item_prerequisites,
            commands::get_daily_note_links,
            commands::export_mnemosyne,
            commands::generate_learning_items_from_extract,
            commands::get_learning_items,
            commands::get_learning_item,
            commands::delete_learning_item,
            commands::restore_learning_item,
            commands::get_learning_items_by_extract,
            commands::get_all_learning_items,
            commands::get_learning_items_by_acceptance_key,
            commands::search_learning_items_bounded,
            commands::get_due_learning_items_bounded,
            commands::check_semantic_duplicate_candidates,
            commands::ingest_image_asset,
            commands::ingest_image_asset_from_path,
            commands::ingest_remote_image_asset,
            commands::list_image_assets,
            commands::get_image_asset,
            commands::delete_image_asset,
            commands::rename_image_asset,
            commands::get_categories,
            commands::create_category,
            commands::rename_category,
            commands::delete_category,
            commands::get_queue,
            commands::get_next_queue_item,
            commands::get_priority_standing,
            commands::get_queue_items,
            commands::get_queued_items,
            commands::get_due_queue_items,
            commands::get_due_documents_only,
            commands::rank_queue,
            commands::rank_queue_with_decision,
            commands::decision_model_availability,
            commands::daqe_decision_request,
            commands::get_last_queue_snapshot,
            commands::get_queue_with_playlist_intersperse,
            commands::get_queue_stats,
            commands::postpone_item,
            commands::reschedule_document,
            commands::bulk_suspend_items,
            commands::bulk_unsuspend_items,
            commands::bulk_delete_items,
            commands::bulk_update_item_priorities,
            commands::bulk_update_typed_item_priorities,
            commands::get_queue_external_priorities,
            commands::bulk_postpone_items,
            commands::bulk_move_items_to_collection,
            commands::bulk_update_item_tags,
            commands::bulk_set_item_lifecycle,
            commands::export_queue,
            commands::advance_item,
            commands::advance_due_queue,
            tray_take_pending_action,
            commands::load_balance_queue,
            commands::apply_easy_days,
            commands::simulate_review_forecast,
            commands::forget_extract,
            commands::dismiss_extract,
            commands::graduate_extract,
            commands::start_review,
            commands::submit_review,
            commands::restore_learning_item_state,
            commands::get_next_review_times,
            commands::preview_review_intervals,
            commands::get_arena_stats,
            ipc_compat::get_sm20_arena_stats,
            commands::optimize_arena_fsrs,
            ipc_compat::optimize_sm20_fsrs,
            commands::optimize_precision_kernel,
            ipc_compat::optimize_sm20_m4,
            commands::get_review_streak,
            commands::record_recall_prompt,
            commands::set_recall_prompt_outcome,
            commands::get_recent_recall_prompts,
            commands::record_answer_assessment,
            commands::get_answer_assessments_for_item,
            commands::get_answer_assessment_counts,
            commands::get_review_sessions_by_collection,
            commands::get_all_review_results,
            commands::get_review_results_by_sessions,
            commands::get_categories_by_collection,
            commands::calculate_classic_next,
            commands::calculate_sm2_next,
            commands::rate_document,
            commands::rate_document_engaging,
            commands::restore_document_scheduling,
            commands::rate_extract,
            commands::calculate_priority_scores,
            commands::compare_algorithms_command,
            commands::get_algorithm_params,
            commands::get_review_statistics,
            commands::get_due_workload_forecast,
            commands::optimize_algorithm_params,
            commands::get_arena_optimization_status,
            ipc_compat::get_sm20_optimization_status,
            commands::optimize_arena_locally,
            ipc_compat::optimize_sm20_locally,
            commands::get_default_engagement_preferences,
            commands::get_smart_start_position,
            commands::get_ai_config,
            commands::set_ai_config,
            commands::set_api_key,
            commands::get_masked_api_key,
            commands::remove_api_key,
            commands::secure_storage_set,
            commands::secure_storage_get,
            commands::secure_storage_clear,
            commands::generate_flashcards_from_extract,
            commands::generate_flashcards_from_content,
            commands::answer_question,
            commands::answer_about_extract,
            commands::summarize_content,
            commands::extract_key_points,
            commands::generate_title,
            commands::simplify_content,
            commands::generate_questions,
            commands::list_ollama_models,
            commands::test_ai_connection,
            commands::brave_web_search,
            commands::generate_progressive_summaries,
            commands::get_memory_content,
            commands::save_memory_content,
            commands::update_memory_from_chat,
            commands::get_dashboard_stats,
            commands::get_capture_activity,
            commands::get_browser_capture_documents,
            commands::get_capture_documents,
            commands::get_memory_stats,
            commands::get_activity_data,
            commands::get_category_stats,
            commands::get_leech_dashboard,
            commands::get_workload_data,
            commands::get_workload_day_details,
            youtube::get_youtube_video_info,
            youtube::get_youtube_transcript,
            youtube::get_youtube_transcript_by_id,
            youtube::save_youtube_transcript_segments,
            youtube::extract_youtube_video_id,
            youtube::import_youtube_video,
            twitter::import_twitter_video,
            twitter::get_twitter_video_info,
            twitter::get_twitter_thread,
            twitter::import_twitter_thread,
            twitter::enrich_twitter_thread,
            twitter::cache_twitter_video,
            youtube::get_youtube_chapters,
            commands::import_video_file,
            commands::get_video_storage_path,
            commands::add_video_bookmark,
            commands::get_video_bookmarks,
            commands::delete_video_bookmark,
            commands::set_video_chapters,
            commands::get_video_chapters,
            commands::set_video_transcript,
            commands::get_video_transcript,
            commands::generate_video_transcript,
            commands::split_audio_for_groq,
            commands::cleanup_audio_chunks,
            commands::read_file_bytes,
            commands::create_video_extract,
            commands::get_video_extracts,
            commands::get_all_video_extracts,
            commands::get_video_extract,
            commands::set_video_extract_queue_membership,
            commands::postpone_video_extract,
            commands::get_video_extract_review_candidates,
            commands::update_video_extract,
            commands::delete_video_extract,
            commands::rate_video_extract,
            commands::mark_video_extract_seen,
            commands::get_video_extract_lifecycle,
            commands::parse_audiobook_metadata,
            commands::import_podcast_audio_file,
            commands::scan_directory_for_audiobooks,
            commands::multipart_audiobook::import_multipart_audiobook,
            commands::parse_audiobook_chapters,
            commands::prepare_audiobook_playback,
            commands::extract_audio_sample,
            commands::generate_audiobook_transcript,
            commands::get_transcription_config,
            commands::set_transcription_config,
            commands::extract_audio_cover_art,
            // Audio Editions and Listening Sessions commands
            commands::create_audio_edition,
            commands::get_audio_edition,
            commands::get_pocket_audio_edition_source,
            commands::publish_pocket_audio_edition_section,
            commands::export_pocket_audio_edition,
            commands::get_audio_edition_by_document,
            commands::list_audio_editions,
            commands::update_audio_edition_status,
            commands::delete_audio_edition,
            commands::get_audio_edition_section,
            commands::get_audio_edition_sections,
            commands::update_audio_edition_section_status,
            commands::save_audio_edition_anchors,
            commands::get_audio_edition_anchors,
            commands::get_anchors_for_edition,
            commands::find_anchor_by_audio_time,
            commands::find_anchor_by_source,
            commands::create_listening_session,
            commands::get_listening_session,
            commands::get_active_listening_session,
            commands::end_listening_session,
            commands::mark_listening_session_reviewed,
            commands::list_unreviewed_listening_sessions,
            commands::list_listening_sessions,
            commands::add_listening_session_item,
            commands::get_listening_session_items,
            commands::delete_listening_session_item,
            commands::update_listening_session_item,
            // Desktop remote-media bridge (souvlaki): normalized media-key
            // events + metadata/playback-state updates.
            media_control::update_media_metadata,
            media_control::detach_media_controls,
            // YouTube playlist auto-import commands
            commands::subscribe_to_playlist,
            commands::get_playlist_subscriptions,
            commands::get_playlist_subscription,
            commands::update_playlist_subscription,
            commands::delete_playlist_subscription,
            commands::refresh_playlist,
            commands::import_playlist_video,
            commands::get_unimported_playlist_videos,
            commands::get_playlist_settings,
            commands::update_playlist_settings,
            commands::get_playlist_queue_items,
            commands::mark_playlist_video_queued,
            integrations::export_to_obsidian,
            integrations::export_extract_to_obsidian,
            integrations::export_flashcards_to_obsidian,
            integrations::export_conversation_to_obsidian,
            integrations::export_assistant_message_to_obsidian,
            integrations::import_from_obsidian,
            integrations::sync_to_obsidian,
            integrations::sync_from_obsidian,
            integrations::migrate_obsidian_vault_ids,
            integrations::sync_to_logseq,
            integrations::sync_from_logseq,
            integrations::delete_from_obsidian,
            integrations::sync_flashcard_to_anki,
            integrations::sync_flashcards_to_anki,
            #[cfg(plethora_cli)]
            integrations::start_extension_server,
            #[cfg(plethora_cli)]
            integrations::stop_extension_server,
            #[cfg(plethora_cli)]
            integrations::get_extension_server_status,
            integrations::send_to_extension,
            integrations::process_extension_page,
            // NotebookLM integration commands
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_get_settings,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_set_settings,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_connect,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_disconnect,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_health,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_list_notebooks,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_create_notebook,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_select_notebook,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_list_sources,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_add_source,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_refresh_source,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_ask,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_research,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_generate_artifact,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_get_jobs,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_get_job,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_set_artifact_position,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_preview_flashcards,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_preview_quiz_import,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_sync_flashcards,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_sync_quiz,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_sync_preview_items,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_export_job_artifact,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_import_job_artifact,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_check_cli,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_cli_login,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_cli_logout,
            #[cfg(plethora_cli)]
            notebooklm::notebooklm_cli_status,
            pocket_tts::pocket_tts_status,
            pocket_tts::pocket_tts_generate,
            pocket_tts::pocket_tts_install,
            pocket_tts::pocket_tts_cancel_generation,
            pocket_tts::pocket_tts_model_status,
            pocket_tts::pocket_tts_model_download,
            pocket_tts::pocket_tts_model_remove,
            pocket_tts::pocket_tts_cleanup_legacy,
            pocket_tts::voices::pocket_tts_preview_voice,
            pocket_tts::voices::pocket_tts_import_voice,
            pocket_tts::voices::pocket_tts_list_voices,
            pocket_tts::voices::pocket_tts_rename_voice,
            pocket_tts::voices::pocket_tts_delete_voice,
            pocket_tts::voices::pocket_tts_export_embedding,
            pocket_tts::voices::pocket_tts_import_embedding,
            pocket_tts::pocket_tts_cancel_install,
            pocket_tts::pocket_tts_uninstall,
            pocket_tts::pocket_tts_stop,
            pocket_tts::pocket_tts_cleanup,
            // Browser sync server commands (HTTP for extension)
            browser_sync_server::start_browser_sync_server,
            browser_sync_server::stop_browser_sync_server,
            browser_sync_server::get_browser_sync_server_status,
            browser_sync_server::get_browser_sync_config,
            browser_sync_server::set_browser_sync_config,
            browser_sync_server::get_automation_api_key,
            browser_sync_server::rotate_automation_api_key,
            commands::create_rss_feed,
            commands::get_rss_feeds,
            commands::get_rss_feed,
            commands::update_rss_feed,
            commands::delete_rss_feed,
            commands::create_rss_article,
            commands::bulk_create_rss_articles,
            commands::get_rss_articles,
            commands::mark_rss_article_read,
            commands::mark_rss_feed_read,
            commands::toggle_rss_article_queued,
            commands::update_rss_feed_fetched,
            commands::get_rss_feed_unread_count,
            commands::cleanup_old_rss_articles,
            commands::fetch_rss_feed_url,
            // RSS full content fetching commands
            commands::fetch_article_full_content,
            commands::update_feed_auto_fetch,
            commands::get_article_full_content,
            // Substack API proxy commands
            commands::substack_search,
            commands::substack_categories,
            commands::substack_pub_homepage,
            commands::substack_category_feed,
            // RSS feature commands (NewsBlur-inspired)
            commands::add_rss_classifier,
            commands::remove_rss_classifier,
            commands::get_rss_classifiers,
            commands::update_rss_classifiers_batch,
            commands::compute_intelligence_score,
            commands::recompute_all_intelligence_scores,
            commands::set_rss_article_feedback,
            commands::get_rss_preference_profile,
            commands::score_rss_items_semantic,
            commands::rebuild_rss_preference_profile,
            commands::get_rss_articles_with_intelligence,
            commands::create_rss_smart_feed,
            commands::get_rss_smart_feeds,
            commands::get_rss_smart_feed,
            commands::update_rss_smart_feed,
            commands::delete_rss_smart_feed,
            commands::get_rss_smart_feed_articles,
            commands::evaluate_rss_smart_feed,
            commands::cancel_rss_smart_feed_evaluation,
            commands::get_rss_smart_feed_progress,
            commands::submit_rss_smart_feed_feedback,
            commands::get_rss_smart_feed_capabilities,
            commands::get_article_smart_feed_memberships,
            commands::export_rss_smart_feeds,
            commands::import_rss_smart_feeds,
            commands::mark_rss_article_unread,
            commands::mark_rss_articles_before_date_read,
            commands::mark_rss_articles_after_date_read,
            commands::auto_mark_articles_as_read,
            commands::get_read_rss_articles,
            commands::get_river_of_news,
            commands::search_rss_articles,
            commands::fts_search,
            commands::palette_search,
            commands::fts_search_suggestions,
            commands::fts_get_stats,
            commands::fts_reindex,
            commands::compute_story_clusters,
            commands::get_rss_article_clusters,
            commands::invalidate_clusters_for_feed,
            commands::add_tag,
            commands::remove_tag,
            commands::get_article_tags,
            commands::get_all_tags,
            commands::tag_article,
            commands::untag_article,
            commands::get_articles_by_tag,
            commands::rename_tag,
            commands::merge_tags,
            commands::create_annotation,
            commands::get_article_annotations,
            commands::update_annotation,
            commands::delete_annotation,
            commands::get_discovered_sites,
            commands::delete_discovered_site,
            commands::refresh_discoveries,
            commands::seed_curated_feeds,
            commands::create_rss_folder,
            commands::update_rss_folder,
            commands::delete_rss_folder,
            commands::get_rss_folders,
            commands::create_rss_reading_list,
            commands::update_rss_reading_list,
            commands::delete_rss_reading_list,
            commands::get_rss_reading_lists,
            commands::duplicate_rss_reading_list,
            commands::move_feed_to_folder,
            commands::reorder_feeds,
            commands::reorder_folders,
            commands::toggle_feed_active,
            commands::get_feed_statistics,
            commands::set_feed_view_preferences,
            commands::migrate_folders_from_localstorage,
            commands::segment_document,
            commands::auto_segment_and_create_extracts,
            commands::split_document,
            commands::import_legacy_archive,
            commands::preview_segmentation,
            commands::extract_key_points_from_text,
            commands::batch_segment_documents,
            commands::get_recommended_segmentation,
            commands::check_notification_permission,
            commands::request_notification_permission,
            commands::send_notification,
            commands::send_study_reminder,
            commands::send_cards_due_notification,
            commands::send_review_completed_notification,
            commands::send_document_imported_notification,
            commands::schedule_study_reminders,
            commands::get_notification_settings,
            commands::update_notification_settings,
            commands::create_custom_notification,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_list_servers,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_add_server,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_remove_server,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_update_server,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_list_tools,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_call_tool,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_get_app_tools,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_call_app_tool,
            // Deprecated pre-rebrand aliases — removed after one release.
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_get_incrementum_tools,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_call_incrementum_tool,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_get_server_tools,
            #[cfg(any(plethora_local_mcp, plethora_remote_mcp))]
            commands::mcp::mcp_get_server_info,
            commands::llm::llm_authorize_dispatch,
            commands::llm::llm_revoke_dispatches,
            commands::llm::llm_chat,
            commands::llm::llm_chat_with_context,
            commands::llm::llm_stream_chat,
            commands::llm::llm_stream_chat_with_context,
            commands::llm::llm_cancel_stream,
            commands::llm::llm_get_models,
            commands::llm::llm_test_connection,
            commands::oauth_start,
            commands::oauth_callback,
            commands::oauth_get_account,
            commands::oauth_disconnect,
            commands::oauth_is_authenticated,
            commands::backup_create,
            commands::backup_restore,
            commands::backup_list,
            commands::backup_delete,
            commands::cloud_sync_init,
            commands::cloud_sync_now,
            commands::cloud_sync_get_status,
            commands::cloud_sync_resolve_conflicts,
            commands::cloud_list_files,
            commands::cloud_import_files,
            commands::import_collection_archive,
            commands::import_collection_archive_merge,
            commands::scheduler_init,
            commands::scheduler_start,
            commands::scheduler_stop,
            commands::scheduler_update_config,
            commands::scheduler_get_status,
            commands::scheduler_trigger_backup,
            anki::import_anki_package_to_learning_items,
            anki::import_anki_package_bytes_to_learning_items,
            anki::export_deck_as_apkg,
            anki::export_deck_as_csv,
            anki::export_all_decks_as_apkg,
            // Study JSON import commands
            study_json_import::import_study_json_file,
            study_json_import::validate_study_json_file,
            // Kindle clippings import commands
            kindle_clippings::parse_kindle_clippings_file,
            kindle_clippings::validate_kindle_clippings,
            kindle_clippings::import_kindle_clippings_file,
            // Mobile (bytes) variants — receive file contents over IPC because
            // the Tauri dialog returns unreadable content:// URIs on Android.
            kindle_clippings::parse_kindle_clippings_file_bytes,
            kindle_clippings::validate_kindle_clippings_bytes,
            kindle_clippings::import_kindle_clippings_file_bytes,
            kindle_clippings::backfill_kindle_imports,
            demo::import_demo_content_manually,
            demo::get_demo_content_status,
            commands::init_ocr,
            commands::ocr_image_file,
            commands::ocr_image_bytes,
            commands::ocr_pdf_file,
            commands::extract_key_phrases,
            commands::get_available_ocr_providers,
            commands::is_provider_available,
            commands::get_ocr_config,
            commands::update_ocr_config,
            #[cfg(plethora_cli)]
            commands::nougat_runtime_status,
            #[cfg(plethora_cli)]
            commands::nougat_install_managed_runtime,
            #[cfg(plethora_cli)]
            laya_runtime::laya_server_status,
            #[cfg(plethora_cli)]
            laya_runtime::laya_server_start,
            #[cfg(plethora_cli)]
            laya_runtime::laya_server_stop,
            #[cfg(plethora_cli)]
            commands::glm_runtime_status,
            #[cfg(plethora_cli)]
            commands::glm_download_ollama_installer,
            #[cfg(plethora_cli)]
            commands::glm_open_installer,
            #[cfg(plethora_cli)]
            commands::glm_start_ollama_runtime,
            #[cfg(plethora_cli)]
            commands::glm_stop_ollama_runtime,
            #[cfg(plethora_cli)]
            commands::glm_pull_ollama_model,
            #[cfg(all(
                feature = "screenshot",
                not(any(target_os = "android", target_os = "ios"))
            ))]
            screenshot::capture_screenshot,
            #[cfg(all(
                feature = "screenshot",
                not(any(target_os = "android", target_os = "ios"))
            ))]
            screenshot::capture_screen_by_index,
            #[cfg(all(
                feature = "screenshot",
                not(any(target_os = "android", target_os = "ios"))
            ))]
            screenshot::capture_app_window,
            #[cfg(all(
                feature = "screenshot",
                not(any(target_os = "android", target_os = "ios"))
            ))]
            screenshot::capture_app_window_region,
            #[cfg(all(
                feature = "screenshot",
                not(any(target_os = "android", target_os = "ios"))
            ))]
            screenshot::get_screen_info,
            transcription::get_transcription_profiles,
            transcription::download_transcription_model,
            transcription::delete_transcription_model,
            transcription::start_transcription,
            transcription::transcription_compute_diagnostics,
            #[cfg(plethora_cli)]
            transcription::gpu_runtime_status,
            #[cfg(plethora_cli)]
            transcription::gpu_runtime_install,
            #[cfg(plethora_cli)]
            transcription::gpu_runtime_install_cancel,
            #[cfg(plethora_cli)]
            transcription::gpu_runtime_uninstall,
            models::hf::commands::hf_inspect_model,
            models::hf::commands::hf_install_model,
            models::hf::commands::hf_cancel_install,
            models::hf::commands::hf_uninstall_model,
            models::hf::commands::get_installed_hf_models,
            models::hf::commands::get_nemotron_asr_catalog_entry,
            models::hf::commands::get_system_info,
            tts::commands::sherpa_tts_status,
            tts::commands::sherpa_tts_load,
            tts::commands::sherpa_tts_synthesize,
            tts::commands::sherpa_tts_cancel,
            tts::commands::sherpa_tts_unload,
            tts::chatterbox::chatterbox_status,
            tts::chatterbox::chatterbox_start,
            tts::chatterbox::chatterbox_stop,
            tts::chatterbox::chatterbox_download_model,
            tts::chatterbox::chatterbox_cancel_download,
            tts::chatterbox::chatterbox_delete_model,
            tts::chatterbox::chatterbox_list_voice_profiles,
            tts::chatterbox::chatterbox_create_voice_profile,
            tts::chatterbox::chatterbox_clone_voice,
            tts::chatterbox::chatterbox_delete_voice_profile,
            transcription::get_transcript,
            transcription::save_transcript,
            transcription::enqueue_auto_transcription,
            transcription::get_transcription_queue,
            transcription::cancel_transcription_job,
            transcription::retry_transcription_job,
            transcription::prioritize_transcription_job,
            transcription::get_transcription_status,
            transcription::enqueue_session_transcription,
            transcription::claim_transcription_job,
            transcription::renew_transcription_lease,
            transcription::update_transcription_progress_with_lease,
            transcription::complete_transcription_job_with_lease,
            transcription::fail_transcription_job_with_lease,
            transcription::get_session_transcription_status,
            transcription::enqueue_all_untranscribed,
            transcription::get_untranscribed_media_documents,
            transcription::clear_transcription_queue,
            transcription::remove_transcription_entry,
            transcription::is_local_nemotron_installed,
            transcription::transcribe_local_nemotron,
            transcription::is_local_whistle_installed,
            transcription::transcribe_local_whistle,
            commands::embed_queue_items,
            commands::embed_active_rss_articles,
            commands::compute_semantic_graph,
            commands::get_embedding_config,
            commands::ai_learning_enqueue_document,
            commands::ai_learning_enqueue_all,
            commands::ai_learning_index_status,
            commands::ai_learning_index_pause,
            commands::ai_learning_index_resume,
            commands::ai_learning_index_cancel,
            commands::ai_learning_reset_index,
            commands::ai_learning_retrieve,
            commands::ai_learning_remove_source_chunks,
            commands::ai_learning_ensure_documents_indexed,
            commands::ai_learning_sample_document_chunks,
            commands::get_focus_timer_state,
            commands::start_focus_timer,
            commands::pause_focus_timer,
            commands::reset_focus_timer,
            commands::skip_focus_timer_phase,
            commands::update_focus_timer_config,
            commands::get_focus_timer_remaining,
            commands::tick_focus_timer,
            commands::reset_focus_timer_daily_stats,
            battery::get_battery_state,
            commands::search_podcasts,
            commands::subscribe_podcast,
            commands::unsubscribe_podcast,
            commands::rename_podcast_feed,
            commands::get_podcast_feeds,
            commands::refresh_podcast_feed,
            commands::get_podcast_episodes,
            commands::mark_episode_played,
            commands::update_episode_position,
            commands::get_episode_position,
            commands::import_podcast_episode_as_document,
            // Podcast transcription commands
            commands::podcast::transcribe_podcast_episode,
            commands::podcast::get_podcast_transcript,
            commands::podcast::save_podcast_transcript_segments,
            commands::podcast::resolve_podcast_audio_url,
            commands::podcast::split_audio_for_groq_mobile,
            commands::podcast::cleanup_mobile_audio_chunks,
            commands::podcast::transcribe_podcast_groq_chunks,
            #[cfg(target_os = "linux")]
            commands::linux_dictation::linux_dictation_status,
            #[cfg(target_os = "linux")]
            commands::linux_dictation::linux_dictation_start,
            #[cfg(target_os = "linux")]
            commands::linux_dictation::linux_dictation_stop,
            #[cfg(target_os = "linux")]
            commands::linux_dictation::linux_dictation_cancel,
            commands::podcast::transcribe_audio_file_groq,
            commands::podcast::transcribe_audio_file_on_device,
            commands::podcast::cancel_on_device_transcription,
            commands::podcast::cancel_podcast_transcription,
            commands::podcast::set_feed_auto_transcribe,
            commands::podcast::download_podcast_episode,
            commands::podcast::get_downloaded_episode_path,
            commands::podcast::delete_downloaded_episode,
            commands::podcast::save_podcast_transcript,
            // Podcast Ad Removal & Chapter Commands
            commands::podcast_ad::get_episode_chapters,
            commands::podcast_ad::get_episode_ad_intervals,
            commands::podcast_ad::detect_episode_ads,
            commands::podcast_ad::cancel_ad_detection,
            commands::podcast_ad::save_manual_ad_interval,
            commands::podcast_ad::delete_ad_interval,
            commands::podcast_ad::get_podcast_ad_settings,
            commands::podcast_ad::update_podcast_ad_settings,
            sponsorblock::get_sponsorblock_cuts,
            // TAS (Tag-Aware Scheduling) commands
            commands::tas::build_tas_queue,
            commands::tas::set_tag_prerequisites,
            commands::tas::get_tag_maturity_stats,
            commands::tas::get_tags,
            commands::tas::upsert_tag,
            commands::tas::delete_tag,
            commands::tas::sync_tags,
            commands::tas::compute_tag_centroids,
            commands::tas::get_tas_config,
            commands::tas::update_tas_config,
            // Entitlements commands
            entitlements::entitlement_get_snapshot,
            entitlements::entitlement_refresh,
            entitlements::entitlement_override_set,
            entitlements::entitlement_override_clear,
            // Plethora Auth commands
            plethora_auth::account_get_state,
            plethora_auth::account_sign_in,
            plethora_auth::account_auth_register,
            plethora_auth::account_auth_login,
            plethora_auth::account_sync_session,
            plethora_auth::account_sign_out,
            plethora_auth::account_refresh,
            plethora_auth::account_list_devices,
            plethora_auth::account_revoke_device,
            // Plethora Cloud commands
            plethora_cloud::cloud_job_submit,
            plethora_cloud::cloud_job_get_status,
            plethora_cloud::cloud_job_cancel,
            // Sync commands
            sync::sync_get_status,
            sync::sync_push,
            sync::sync_pull,
            sync::sync_run,
            sync::sync_list_issues,
            sync::sync_resolve_issue,
            sync::sync_bootstrap_upload,
            sync::sync_generate_recovery_key,
            sync::sync_store_recovery_key,
            sync::sync_ack_recovery_key,
            sync::sync_recovery_key_acknowledged,
            sync::sync_clear_recovery_ack,
            sync::sync_pairing_begin,
            sync::sync_pairing_export,
            sync::sync_pairing_accept,
            sync::sync_revoke_device_epoch,
            sync::sync_revoke_sync_device,
            sync::sync_on_network_restored,
            sync::sync_set_online,
            sync::sync_set_wifi_only,
            sync::sync_set_on_wifi,
            sync::sync_fetch_storage_usage,
            sync::sync_upload_blob,
            sync::sync_has_master_key,
            commands::create_recording_session,
            commands::get_recording_session,
            commands::find_session_by_document_id,
            commands::find_session_by_media_hash,
            commands::list_recording_sessions,
            commands::update_recording_session_profile,
            commands::update_recording_session_overview,
            commands::get_session_segments,
            commands::get_session_document_privacy,
            commands::get_recording_asset,
            commands::get_recording_media_path,
            commands::append_recording_part,
            commands::finalize_recording_session,
            commands::recover_recording_session,
            commands::stage_session_media,
            commands::export_partial_recording,
            commands::commit_session_unit,
            commands::import_session_transcript,
            commands::create_session_marker,
            commands::list_session_markers,
            commands::resolve_session_markers,
            commands::correct_session_segment,
            commands::create_session_analysis_run,
            commands::get_session_analysis_run,
            commands::upsert_session_analysis_unit,
            commands::list_session_analysis_units,
            commands::create_session_learning_draft,
            commands::get_session_learning_draft,
            commands::list_session_learning_drafts,
            commands::update_session_learning_draft,
            commands::reject_session_learning_drafts,
            commands::accept_session_drafts,
            commands::delete_session_media,
            commands::delete_recording_session,
            commands::process_cleanup_journal,
            commands::update_session_speaker,
            commands::list_session_speakers,
            commands::associate_session_document,
            commands::disassociate_session_document,
            commands::list_session_related_documents,
            commands::create_study_plan,
            commands::list_study_plans,
            commands::get_study_plan,
            commands::get_study_reading_trail,
            commands::save_study_reading_manifest,
            commands::save_study_trail_session,
            commands::get_study_attempt_sources,
            commands::get_study_reading_chunks,
            commands::generate_study_trail_segments,
            commands::get_study_trail_overview,
            commands::upsert_study_mode_session,
            commands::get_study_mode_session,
            commands::find_study_mode_session_by_scope,
            commands::save_study_mode_artifact,
            commands::list_study_mode_artifacts,
            commands::mark_study_mode_artifacts_stale,
            commands::dismiss_study_mode_artifact,
            commands::restore_study_mode_artifact,
            commands::delete_study_mode_artifact,
            commands::delete_study_mode_artifacts_for_scope,
            commands::upsert_study_learner_preference,
            commands::list_study_learner_preferences,
            commands::delete_study_learner_preference,
            commands::create_study_formative_question,
            commands::submit_study_formative_answer,
            commands::verify_study_mode_artifact,
            commands::record_study_efficacy_event,
            commands::update_study_trail_item_progress,
            commands::submit_formative_check,
            commands::generate_formative_multiple_choice,
            commands::override_study_trail_assignment,
            commands::check_assessment_eligibility,
            commands::get_remediation_trail_items,
            commands::save_study_plan_draft,
            commands::rename_study_plan,
            commands::get_study_plan_preferences,
            commands::update_study_plan_preferences,
            commands::update_study_plan_language_linkage,
            commands::publish_study_plan_version,
            commands::discard_study_plan_draft,
            commands::set_study_plan_node_activity,
            commands::archive_study_plan,
            commands::delete_study_plan,
            commands::import_legacy_study_plans,
            commands::search_study_plan_web,
            commands::capture_study_plan_research_snapshot,
            commands::list_study_plan_research_snapshots,
            commands::accept_study_plan_research_snapshot,
            commands::cancel_study_plan_research_request,
            commands::create_study_plan_lesson,
            commands::get_study_plan_lesson,
            commands::list_study_plan_lessons_for_node,
            commands::save_study_plan_lesson_checkpoint,
            commands::resolve_study_source_refs,
            commands::get_study_source_catalog,
            commands::ensure_podcast_episode_document,
            commands::ensure_rss_article_document,
            commands::start_study_generation_job,
            commands::claim_study_job_step,
            commands::complete_study_job_step,
            commands::fail_study_job_step,
            commands::cancel_study_generation_job,
            commands::resume_study_generation_job,
            commands::recover_interrupted_study_jobs,
            commands::list_study_generation_jobs,
            commands::create_assessment_blueprint,
            commands::save_assessment_blueprint_draft,
            commands::get_assessment_blueprint_revision,
            commands::list_assessment_blueprints,
            commands::upsert_assessment_question_draft,
            commands::publish_assessment_blueprint,
            commands::discard_assessment_blueprint_draft,
            commands::archive_assessment_blueprint,
            commands::delete_unused_assessment_blueprint,
            commands::start_exam_attempt,
            commands::get_exam_attempt,
            commands::list_exam_attempts,
            commands::save_exam_response,
            commands::submit_exam_attempt,
            commands::check_practice_response,
            commands::cancel_exam_attempt,
            commands::delete_exam_history,
            commands::record_rubric_grade,
            commands::record_manual_grade,
            commands::get_response_grade_history,
            commands::get_concept_mastery_summary,
            commands::get_diagnostic_prior_evidence,
            commands::get_study_plan_evidence,
            commands::list_learning_gaps,
            commands::dismiss_learning_gap,
            commands::refresh_local_learning_gaps,
            commands::reconcile_learning_evidence,
            commands::record_remediation_disposition,
            // Unified Learning Events (Phase 1A)
            commands::append_learning_event,
            commands::append_learning_events_batch,
            commands::retract_learning_event,
            commands::list_learning_events,
            commands::get_learning_event_checkpoint,
            commands::advance_learning_event_checkpoint,
            // Persistent Guided Learning Sessions, Time Accounting & Analytics
            commands::learning_sessions::upsert_learning_session,
            commands::learning_sessions::list_learning_sessions,
            commands::learning_sessions::get_learning_session_detail,
            commands::learning_sessions::delete_learning_session,
            commands::learning_sessions::recover_interrupted_learning_sessions,
            commands::learning_sessions::record_activity_interval,
            commands::learning_sessions::get_time_accounting_summary,
            commands::get_comprehensive_analytics,
            commands::set_learning_goal_target,
            commands::get_goal_attainment_history,
            commands::dismiss_learning_insight,
            commands::list_dismissed_learning_insights,
            commands::get_learning_insight_preferences,
            commands::update_learning_insight_preferences,
            commands::rebuild_analytics_aggregates,
            commands::delete_learning_analytics_history,
            commands::export_learning_analytics,
            // Persistent 5D Learner Model (Phase 1B)
            commands::record_competency_evidence,
            commands::invalidate_competency_evidence,
            commands::recompute_concept_competency,
            commands::get_concept_competency_profile,
            commands::list_concept_competency_profiles,
            commands::set_learner_competency_declaration,
            commands::get_concept_evidence_history,
            // Unified Learning Goals (Phase 1C)
            commands::create_learning_goal,
            commands::list_learning_goals,
            commands::get_learning_goal_detail,
            commands::update_learning_goal,
            commands::evolve_learning_goal,
            commands::delete_learning_goal,
            commands::link_learning_goal_source,
            commands::unlink_learning_goal_source,
            commands::upsert_learning_goal_milestone,
            commands::get_learning_goal_feasibility,
            commands::list_goals_for_source,
            // Reading Goals & Motivation
            commands::create_reading_goal,
            commands::get_active_reading_goal,
            commands::update_reading_goal,
            commands::get_goal_progress,
            commands::update_goal_progress,
            commands::get_reading_streak,
            commands::get_achievements,
            commands::check_and_unlock_achievements,
            audio_lifecycle::get_audio_lifecycle_capabilities,
            diagnostics::diagnostics_get_overview,
            diagnostics::diagnostics_set_preferences,
            diagnostics::diagnostics_start_investigation,
            diagnostics::diagnostics_stop_investigation,
            diagnostics::diagnostics_emit_events,
            diagnostics::diagnostics_query_events,
            diagnostics::diagnostics_frontend_heartbeat,
            diagnostics::diagnostics_report_lifecycle,
            diagnostics::diagnostics_record_ipc_metric,
            diagnostics::diagnostics_get_metrics,
            diagnostics::diagnostics_get_incidents,
            diagnostics::diagnostics_get_previous_session,
            diagnostics::diagnostics_acknowledge_previous_session,
            diagnostics::diagnostics_clear_storage,
            diagnostics::diagnostics_get_dir,
            diagnostics::diagnostics_preview_bundle,
            diagnostics::diagnostics_export_bundle,
            diagnostics::diagnostics_cancel_export,
            diagnostics::diagnostics_trigger_fault,
            #[cfg(plethora_cli)]
            commands::antigravity::antigravity_plan_status,
            #[cfg(plethora_cli)]
            commands::antigravity::antigravity_diagram_models,
            #[cfg(plethora_cli)]
            commands::antigravity::antigravity_draw,
            #[cfg(plethora_cli)]
            commands::antigravity::antigravity_cancel,
            #[cfg(plethora_cli)]
            commands::antigravity::chat::antigravity_chat_start,
            #[cfg(plethora_cli)]
            commands::antigravity::chat::antigravity_chat_configure,
            #[cfg(plethora_cli)]
            commands::antigravity::chat::antigravity_chat_send,
            #[cfg(plethora_cli)]
            commands::antigravity::chat::antigravity_chat_stop,
            #[cfg(plethora_cli)]
            commands::chatgpt_plan::chatgpt_plan_status,
            #[cfg(plethora_cli)]
            commands::chatgpt_plan::chatgpt_plan_sign_in,
            #[cfg(plethora_cli)]
            commands::chatgpt_plan::chatgpt_plan_disconnect,
            #[cfg(plethora_cli)]
            commands::chatgpt_plan::chatgpt_plan_models,
            #[cfg(plethora_cli)]
            commands::chatgpt_plan::chatgpt_plan_complete,
            #[cfg(plethora_cli)]
            commands::chatgpt_plan::chatgpt_plan_cancel,
            #[cfg(plethora_cli)]
            commands::copilot_plan::copilot_plan_status,
            #[cfg(plethora_cli)]
            commands::copilot_plan::copilot_plan_sign_in,
            #[cfg(plethora_cli)]
            commands::copilot_plan::copilot_plan_disconnect,
            #[cfg(plethora_cli)]
            commands::copilot_plan::copilot_plan_models,
            #[cfg(plethora_cli)]
            commands::copilot_plan::copilot_plan_complete,
            #[cfg(plethora_cli)]
            commands::copilot_plan::copilot_plan_cancel,
            commands::minimax_plan::minimax_plan_status,
            commands::minimax_plan::minimax_plan_connect,
            commands::minimax_plan::minimax_plan_disconnect,
            commands::minimax_plan::minimax_plan_models,
            commands::minimax_plan::minimax_plan_complete,
            commands::minimax_plan::minimax_plan_cancel,
            commands::visuals::render_svg_diagram,
            commands::visuals::visual_artifact_save,
            commands::visuals::visual_artifact_get,
            commands::visuals::visual_artifact_list_by_conversation,
            commands::visuals::visual_artifact_delete,
        ])
        .build({
            startup_trace::mark("context-construction-start");
            let context = tauri::generate_context!();
            startup_trace::mark("context-construction-complete");
            context
        })
        .expect("error while running tauri application")
        .run(|app_handle, event| {
            external_open::on_run_event(&app_handle, &event);
            sync::scheduler::on_run_event(&event);
            if matches!(&event, tauri::RunEvent::Exit) {
                if let Some(diag) = diagnostics::global_diagnostics() {
                    diag.shutdown();
                }
                #[cfg(target_os = "linux")]
                commands::linux_dictation::stop_on_exit();
                laya_runtime::stop_on_exit();
                pocket_tts::stop_on_exit(app_handle);
            }
            audio_lifecycle::on_run_event(&app_handle, &event);
        });
}
