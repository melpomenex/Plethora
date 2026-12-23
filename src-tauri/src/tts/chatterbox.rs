//! Chatterbox Local TTS Runtime Supervisor, One-Click Installer & Model Manager
//!
//! Provides lifecycle supervision, hardware acceleration probing, preflight checks,
//! isolated Python/`uv` runtime provisioning, real per-variant Hugging Face model
//! downloads (`chatterbox-nano` and `chatterbox-turbo`), and voice profile persistence.

use anyhow::{anyhow, Context, Result};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use sysinfo::System;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::Mutex as AsyncMutex;

pub const PROGRESS_EVENT: &str = "chatterbox://download-progress";
pub const FINISHED_EVENT: &str = "chatterbox://download-finished";
pub const INSTALL_PROGRESS_EVENT: &str = "chatterbox://install-progress";
pub const INSTALL_FINISHED_EVENT: &str = "chatterbox://install-finished";

pub const RUNTIME_DIR_NAME: &str = "chatterbox-runtime";
pub const MODEL_DIR_NAME: &str = "chatterbox-models";
pub const RUNTIME_READY_MARKER: &str = ".runtime-ready";
pub const VARIANT_COMPLETE_MARKER: &str = ".complete.json";

pub const VARIANT_NANO: &str = "chatterbox-nano";
pub const VARIANT_TURBO: &str = "chatterbox-turbo";

pub const HF_REPO_NANO: &str = "ResembleAI/chatterbox-nano";
pub const HF_REPO_TURBO: &str = "ResembleAI/chatterbox-turbo";

const RUNTIME_ESTIMATED_BYTES: u64 = 1_800_000_000; // ~1.8 GB (PyTorch + deps)
const NANO_ESTIMATED_BYTES: u64 = 650_000_000; // ~650 MB
const TURBO_ESTIMATED_BYTES: u64 = 2_200_000_000; // ~2.2 GB
const LOW_MEMORY_THRESHOLD_BYTES: u64 = 4 * 1024 * 1024 * 1024; // 4 GiB

// ─────────────────────────────────────────────────────────────────────────────
// Models & Data Transfer Objects
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ChatterboxLifecycleState {
    NotInstalled,
    PreflightFailed,
    Installing,
    Downloading,
    Ready,
    Starting,
    Running,
    LoadingModel,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxVariantStatus {
    pub id: String,
    pub label: String,
    pub description: String,
    pub hf_repo: String,
    pub ready: bool,
    pub disk_usage_bytes: u64,
    pub estimated_bytes: u64,
    pub recommended: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxStatus {
    pub state: ChatterboxLifecycleState,
    pub install_reason: Option<String>,
    pub running: bool,
    pub port: Option<u16>,
    pub base_url: Option<String>,
    pub backend: String,
    pub selected_variant: String,
    pub recommended_variant: String,
    pub installed_variants: Vec<ChatterboxVariantStatus>,
    pub runtime_ready: bool,
    pub models_ready: bool,
    pub model_loaded: bool,
    pub download_in_progress: bool,
    pub disk_usage_bytes: u64,
    pub low_memory_advisory: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxVoiceProfile {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub avatar_color: Option<String>,
    pub playback_speed: f64,
    pub preferred_content_types: Vec<String>,
    pub embedding_path: String,
    pub is_default: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxDownloadProgress {
    pub phase: String,
    pub bytes_downloaded: u64,
    pub total_bytes: u64,
    pub percentage: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxInstallProgress {
    pub phase: String,
    pub variant: String,
    pub bytes_downloaded: u64,
    pub total_bytes: u64,
    pub percentage: Option<f64>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxDownloadFinished {
    pub success: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxInstallFinished {
    pub success: bool,
    pub cancelled: bool,
    pub variant: String,
    pub reason: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxPreflightResult {
    pub ok: bool,
    pub reason: Option<String>,
    pub message: Option<String>,
    pub backend: String,
    pub recommended_variant: String,
    pub low_memory_advisory: Option<String>,
    pub required_bytes: u64,
    pub available_bytes: Option<u64>,
    pub tool: Option<String>,
}

// ─────────────────────────────────────────────────────────────────────────────
// Variant Metadata & Path Helpers
// ─────────────────────────────────────────────────────────────────────────────

pub fn normalize_variant(raw: Option<&str>) -> &'static str {
    match raw.map(|s| s.trim().to_ascii_lowercase()).as_deref() {
        Some(VARIANT_TURBO) | Some("turbo") => VARIANT_TURBO,
        Some(VARIANT_NANO) | Some("nano") => VARIANT_NANO,
        _ => VARIANT_NANO,
    }
}

pub fn variant_hf_repo(variant: &str) -> &'static str {
    match variant {
        VARIANT_TURBO => HF_REPO_TURBO,
        _ => HF_REPO_NANO,
    }
}

pub fn variant_estimated_bytes(variant: &str) -> u64 {
    match variant {
        VARIANT_TURBO => TURBO_ESTIMATED_BYTES,
        _ => NANO_ESTIMATED_BYTES,
    }
}

pub fn recommend_variant_for_host(backend: &str, available_memory_bytes: u64) -> &'static str {
    if backend == "cpu" || (available_memory_bytes > 0 && available_memory_bytes < LOW_MEMORY_THRESHOLD_BYTES) {
        VARIANT_NANO
    } else {
        VARIANT_TURBO
    }
}

pub fn low_memory_advisory_for_host(backend: &str, available_memory_bytes: u64) -> Option<String> {
    if available_memory_bytes > 0 && available_memory_bytes < LOW_MEMORY_THRESHOLD_BYTES {
        let avail_gb = available_memory_bytes as f64 / (1024.0 * 1024.0 * 1024.0);
        Some(format!(
            "Only {:.1} GB of free memory detected. Chatterbox Nano is recommended for faster, lower-memory synthesis.",
            avail_gb
        ))
    } else if backend == "cpu" {
        Some("No compatible GPU detected. Chatterbox Nano is recommended for responsive CPU synthesis.".to_string())
    } else {
        None
    }
}

pub fn resolve_chatterbox_runtime_dir(app_handle: &AppHandle) -> Result<PathBuf> {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .context("Failed to resolve app data dir")?;
    Ok(app_dir.join(RUNTIME_DIR_NAME))
}

pub fn resolve_chatterbox_model_dir(app_handle: &AppHandle) -> Result<PathBuf> {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .context("Failed to resolve app data dir")?;
    let model_dir = app_dir.join(MODEL_DIR_NAME);
    fs::create_dir_all(&model_dir)?;
    Ok(model_dir)
}

pub fn resolve_variant_model_dir(model_root: &Path, variant: &str) -> PathBuf {
    model_root.join(normalize_variant(Some(variant)))
}

pub fn runtime_python_path(runtime_dir: &Path) -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        runtime_dir.join("Scripts").join("python.exe")
    }
    #[cfg(not(target_os = "windows"))]
    {
        runtime_dir.join("bin").join("python")
    }
}

pub fn is_runtime_ready(runtime_dir: &Path) -> bool {
    runtime_dir.join(RUNTIME_READY_MARKER).exists() && runtime_python_path(runtime_dir).exists()
}

pub fn verify_chatterbox_assets(model_dir: &Path) -> bool {
    let marker = model_dir.join(VARIANT_COMPLETE_MARKER);
    if marker.exists() {
        if let Ok(meta) = marker.metadata() {
            if meta.len() > 0 {
                return true;
            }
        }
    }

    // Legacy layout check: accept non-empty config.json + model.safetensors
    // only if they are not the old stub marker.
    let config_path = model_dir.join("config.json");
    let model_path = model_dir.join("model.safetensors");
    if !config_path.exists() || !model_path.exists() {
        return false;
    }
    if let (Ok(cfg_meta), Ok(model_meta)) = (config_path.metadata(), model_path.metadata()) {
        if cfg_meta.len() > 0 && model_meta.len() > 1024 {
            return true;
        }
    }
    false
}

pub fn dir_size_bytes(path: &Path) -> u64 {
    if !path.exists() {
        return 0;
    }
    let mut total = 0u64;
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    total = total.saturating_add(meta.len());
                } else if meta.is_dir() {
                    total = total.saturating_add(dir_size_bytes(&p));
                }
            }
        }
    }
    total
}

// ─────────────────────────────────────────────────────────────────────────────
// Hardware Prober & Preflight Checks
// ─────────────────────────────────────────────────────────────────────────────

pub fn available_system_memory_bytes() -> u64 {
    let mut sys = System::new();
    sys.refresh_memory();
    sys.available_memory()
}

/// Probe host hardware to identify GPU compute acceleration capabilities.
pub fn probe_host_backend() -> String {
    if Path::new("/dev/nvidia0").exists()
        || Path::new("/dev/nvidiactl").exists()
        || std::env::var_os("CUDA_VISIBLE_DEVICES").is_some()
    {
        return "cuda".to_string();
    }
    if let Ok(output) = Command::new("nvidia-smi").arg("--version").output() {
        if output.status.success() {
            return "cuda".to_string();
        }
    }

    #[cfg(target_os = "macos")]
    {
        #[cfg(target_arch = "aarch64")]
        return "mps".to_string();
    }

    if Path::new("/dev/kfd").exists() {
        return "rocm".to_string();
    }
    if let Ok(output) = Command::new("rocm-smi").arg("--version").output() {
        if output.status.success() {
            return "rocm".to_string();
        }
    }

    "cpu".to_string()
}

fn find_executable_in_common_paths(names: &[&str]) -> Option<PathBuf> {
    let mut search_dirs: Vec<PathBuf> = Vec::new();
    if let Some(path_env) = std::env::var_os("PATH") {
        search_dirs.extend(std::env::split_paths(&path_env));
    }
    if let Some(home) = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")) {
        let home_path = PathBuf::from(home);
        search_dirs.push(home_path.join(".local").join("bin"));
        search_dirs.push(home_path.join(".cargo").join("bin"));
    }

    for dir in search_dirs {
        for name in names {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

pub fn discover_installer_tool() -> Option<(String, PathBuf)> {
    #[cfg(target_os = "windows")]
    let uv_names = ["uv.exe", "uv"];
    #[cfg(not(target_os = "windows"))]
    let uv_names = ["uv"];

    if let Some(path) = find_executable_in_common_paths(&uv_names) {
        return Some(("uv".to_string(), path));
    }

    #[cfg(target_os = "windows")]
    let py_names = ["python.exe", "python3.exe", "py.exe"];
    #[cfg(not(target_os = "windows"))]
    let py_names = ["python3", "python"];

    if let Some(path) = find_executable_in_common_paths(&py_names) {
        return Some(("python".to_string(), path));
    }

    None
}

pub fn evaluate_preflight(
    install_root: &Path,
    variant: &str,
    runtime_already_ready: bool,
    installer_tool: Option<(String, PathBuf)>,
    available_disk_bytes: Option<u64>,
    backend: &str,
    available_mem_bytes: u64,
) -> ChatterboxPreflightResult {
    let norm_variant = normalize_variant(Some(variant));
    let recommended_variant = recommend_variant_for_host(backend, available_mem_bytes).to_string();
    let low_memory_advisory = low_memory_advisory_for_host(backend, available_mem_bytes);
    let required_bytes = if runtime_already_ready {
        variant_estimated_bytes(norm_variant)
    } else {
        RUNTIME_ESTIMATED_BYTES.saturating_add(variant_estimated_bytes(norm_variant))
    };

    if !runtime_already_ready && installer_tool.is_none() {
        return ChatterboxPreflightResult {
            ok: false,
            reason: Some("missing_python".to_string()),
            message: Some(
                "Python 3 or uv is required to install the local Chatterbox runtime. Install Python 3.10+ or uv, then retry."
                    .to_string(),
            ),
            backend: backend.to_string(),
            recommended_variant,
            low_memory_advisory,
            required_bytes,
            available_bytes: available_disk_bytes,
            tool: None,
        };
    }

    if let Some(avail) = available_disk_bytes {
        if avail < required_bytes {
            return ChatterboxPreflightResult {
                ok: false,
                reason: Some("insufficient_disk".to_string()),
                message: Some(format!(
                    "Chatterbox ({}) needs ~{:.1} GB of free space in {}. Only {:.1} GB is available.",
                    norm_variant,
                    required_bytes as f64 / (1024.0 * 1024.0 * 1024.0),
                    install_root.display(),
                    avail as f64 / (1024.0 * 1024.0 * 1024.0),
                )),
                backend: backend.to_string(),
                recommended_variant,
                low_memory_advisory,
                required_bytes,
                available_bytes: Some(avail),
                tool: installer_tool.map(|(name, _)| name),
            };
        }
    }

    ChatterboxPreflightResult {
        ok: true,
        reason: None,
        message: None,
        backend: backend.to_string(),
        recommended_variant,
        low_memory_advisory,
        required_bytes,
        available_bytes: available_disk_bytes,
        tool: installer_tool.map(|(name, _)| name),
    }
}

pub fn run_preflight(app_handle: &AppHandle, variant: &str) -> Result<ChatterboxPreflightResult> {
    let runtime_dir = resolve_chatterbox_runtime_dir(app_handle)?;
    let model_root = resolve_chatterbox_model_dir(app_handle)?;
    let backend = probe_host_backend();
    let avail_mem = available_system_memory_bytes();
    let tool = discover_installer_tool();
    let avail_disk = crate::models::hf::system_info::volume_space(&model_root).map(|(a, _)| a);
    Ok(evaluate_preflight(
        &model_root,
        variant,
        is_runtime_ready(&runtime_dir),
        tool,
        avail_disk,
        &backend,
        avail_mem,
    ))
}

/// Resolve the path to the plethora-tts-daemon executable wrapper or python script.
pub fn resolve_daemon_path(app_handle: &AppHandle) -> Result<PathBuf> {
    if let Ok(resource_dir) = app_handle.path().resource_dir() {
        let candidates = [
            resource_dir.join("daemon").join("plethora_tts_daemon.py"),
            resource_dir.join("plethora_tts_daemon.py"),
            resource_dir.join("bin").join("plethora-tts-daemon"),
            resource_dir.join("plethora-tts-daemon"),
        ];
        for candidate in candidates {
            if candidate.exists() {
                return Ok(candidate);
            }
        }
    }

    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let dev_candidates = [
        manifest_dir.join("daemon").join("plethora_tts_daemon.py"),
        manifest_dir.join("bin").join("plethora-tts-daemon"),
        manifest_dir
            .parent()
            .map(|p| {
                p.join("src-tauri")
                    .join("daemon")
                    .join("plethora_tts_daemon.py")
            })
            .unwrap_or_default(),
        PathBuf::from("daemon/plethora_tts_daemon.py"),
        PathBuf::from("src-tauri/daemon/plethora_tts_daemon.py"),
        PathBuf::from("../src-tauri/daemon/plethora_tts_daemon.py"),
    ];
    for candidate in dev_candidates {
        if candidate.exists() {
            return Ok(candidate);
        }
    }

    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            let candidates = [
                exe_dir.join("daemon").join("plethora_tts_daemon.py"),
                exe_dir.join("plethora_tts_daemon.py"),
                exe_dir.join("bin").join("plethora-tts-daemon"),
            ];
            for candidate in candidates {
                if candidate.exists() {
                    return Ok(candidate);
                }
            }
        }
    }

    Err(anyhow!(
        "Could not locate plethora_tts_daemon script or binary"
    ))
}

// ─────────────────────────────────────────────────────────────────────────────
// Daemon Process Supervisor
// ─────────────────────────────────────────────────────────────────────────────

pub struct SupervisorInner {
    child: Option<Child>,
    port: Option<u16>,
    backend: String,
    selected_variant: String,
    running_variant: Option<String>,
    last_error: Option<String>,
    install_reason: Option<String>,
    install_phase: Option<String>,
    downloading: Arc<AtomicBool>,
    install_cancel: Arc<AtomicBool>,
    install_child_pid: Arc<std::sync::Mutex<Option<u32>>>,
    stderr_log: Arc<std::sync::Mutex<Vec<String>>>,
}

pub struct ChatterboxSupervisor {
    inner: AsyncMutex<SupervisorInner>,
}

impl ChatterboxSupervisor {
    pub fn new() -> Self {
        let backend = probe_host_backend();
        let avail_mem = available_system_memory_bytes();
        let recommended = recommend_variant_for_host(&backend, avail_mem).to_string();
        Self {
            inner: AsyncMutex::new(SupervisorInner {
                child: None,
                port: None,
                backend,
                selected_variant: recommended,
                running_variant: None,
                last_error: None,
                install_reason: None,
                install_phase: None,
                downloading: Arc::new(AtomicBool::new(false)),
                install_cancel: Arc::new(AtomicBool::new(false)),
                install_child_pid: Arc::new(std::sync::Mutex::new(None)),
                stderr_log: Arc::new(std::sync::Mutex::new(Vec::new())),
            }),
        }
    }

    async fn probe_daemon_health(port: u16) -> Option<(bool, bool)> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_millis(800))
            .build()
            .ok()?;
        let resp = client
            .get(format!("http://127.0.0.1:{}/health", port))
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let body: serde_json::Value = resp.json().await.ok()?;
        let model_loaded = body
            .get("model_loaded")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let loading = body
            .get("loading")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        Some((model_loaded, loading))
    }

    pub async fn get_status(&self, app_handle: &AppHandle) -> ChatterboxStatus {
        let (
            running,
            port,
            backend,
            selected_variant,
            download_in_progress,
            install_phase,
            install_reason,
            last_error,
        ) = {
            let mut inner = self.inner.lock().await;
            let mut running = false;
            if let Some(ref mut child) = inner.child {
                match child.try_wait() {
                    Ok(None) => running = true,
                    Ok(Some(status)) => {
                        let stderr_recent = inner
                            .stderr_log
                            .lock()
                            .ok()
                            .map(|lines| lines.join("\n"))
                            .filter(|s| !s.trim().is_empty());
                        inner.last_error = Some(match stderr_recent {
                            Some(err) => {
                                format!("Daemon exited with code: {:?} - {}", status.code(), err)
                            }
                            None => format!("Daemon exited with code: {:?}", status.code()),
                        });
                        inner.child = None;
                        inner.port = None;
                        inner.running_variant = None;
                    }
                    Err(e) => {
                        inner.last_error = Some(format!("Error polling daemon: {}", e));
                        inner.child = None;
                        inner.port = None;
                        inner.running_variant = None;
                    }
                }
            }
            if !running && (inner.backend.is_empty() || inner.backend == "cpu") {
                inner.backend = probe_host_backend();
            }
            (
                running,
                inner.port,
                inner.backend.clone(),
                inner.selected_variant.clone(),
                inner.downloading.load(Ordering::SeqCst),
                inner.install_phase.clone(),
                inner.install_reason.clone(),
                inner.last_error.clone(),
            )
        };

        let (model_loaded, model_loading) = if let (true, Some(p)) = (running, port) {
            Self::probe_daemon_health(p).await.unwrap_or((false, false))
        } else {
            (false, false)
        };

        let runtime_dir =
            resolve_chatterbox_runtime_dir(app_handle).unwrap_or_else(|_| PathBuf::from(""));
        let model_root =
            resolve_chatterbox_model_dir(app_handle).unwrap_or_else(|_| PathBuf::from(""));
        let runtime_ready = is_runtime_ready(&runtime_dir);

        let avail_mem = available_system_memory_bytes();
        let recommended_variant = recommend_variant_for_host(&backend, avail_mem).to_string();
        let low_memory_advisory = low_memory_advisory_for_host(&backend, avail_mem);

        let nano_dir = resolve_variant_model_dir(&model_root, VARIANT_NANO);
        let turbo_dir = resolve_variant_model_dir(&model_root, VARIANT_TURBO);
        let nano_ready = verify_chatterbox_assets(&nano_dir);
        let turbo_ready = verify_chatterbox_assets(&turbo_dir);
        let nano_size = dir_size_bytes(&nano_dir);
        let turbo_size = dir_size_bytes(&turbo_dir);
        let runtime_size = dir_size_bytes(&runtime_dir);

        let installed_variants = vec![
            ChatterboxVariantStatus {
                id: VARIANT_NANO.to_string(),
                label: "Chatterbox Nano (110M)".to_string(),
                description: "Lightweight single-step model optimized for CPU and low-VRAM hosts."
                    .to_string(),
                hf_repo: HF_REPO_NANO.to_string(),
                ready: nano_ready,
                disk_usage_bytes: nano_size,
                estimated_bytes: NANO_ESTIMATED_BYTES,
                recommended: recommended_variant == VARIANT_NANO,
            },
            ChatterboxVariantStatus {
                id: VARIANT_TURBO.to_string(),
                label: "Chatterbox Turbo".to_string(),
                description: "Full expressive model designed for CUDA, Metal (MPS), or ROCm GPUs."
                    .to_string(),
                hf_repo: HF_REPO_TURBO.to_string(),
                ready: turbo_ready,
                disk_usage_bytes: turbo_size,
                estimated_bytes: TURBO_ESTIMATED_BYTES,
                recommended: recommended_variant == VARIANT_TURBO,
            },
        ];

        let models_ready = if selected_variant == VARIANT_TURBO {
            turbo_ready
        } else {
            nano_ready
        };
        let disk_usage_bytes = runtime_size
            .saturating_add(nano_size)
            .saturating_add(turbo_size);

        let state = if download_in_progress {
            if install_phase.as_deref() == Some("downloading") {
                ChatterboxLifecycleState::Downloading
            } else {
                ChatterboxLifecycleState::Installing
            }
        } else if running {
            if model_loading && !model_loaded {
                ChatterboxLifecycleState::LoadingModel
            } else {
                ChatterboxLifecycleState::Running
            }
        } else if install_reason.is_some() {
            ChatterboxLifecycleState::PreflightFailed
        } else if last_error.is_some() {
            ChatterboxLifecycleState::Error
        } else if runtime_ready && models_ready {
            ChatterboxLifecycleState::Ready
        } else {
            ChatterboxLifecycleState::NotInstalled
        };

        let base_url = port.map(|p| format!("http://127.0.0.1:{}", p));

        ChatterboxStatus {
            state,
            install_reason,
            running,
            port,
            base_url,
            backend,
            selected_variant,
            recommended_variant,
            installed_variants,
            runtime_ready,
            models_ready,
            model_loaded,
            download_in_progress,
            disk_usage_bytes,
            low_memory_advisory,
            error: last_error,
        }
    }

    pub async fn start(&self, app_handle: &AppHandle) -> Result<u16> {
        let mut inner = self.inner.lock().await;

        let desired_variant = inner.selected_variant.clone();
        let current_port = inner.port;
        let current_variant = inner.running_variant.clone();
        let mut restart_existing = false;
        if let (Some(ref mut child), Some(port)) = (&mut inner.child, current_port) {
            if child.try_wait()?.is_none() {
                if current_variant.as_deref() == Some(desired_variant.as_str()) {
                    return Ok(port);
                }
                let _ = child.kill();
                let _ = child.wait();
                restart_existing = true;
            }
        }
        if restart_existing {
            inner.child = None;
            inner.port = None;
            inner.running_variant = None;
        }

        let app_dir = app_handle.path().app_data_dir()?;
        let voices_dir = app_dir.join("voices");
        fs::create_dir_all(&voices_dir)?;

        let runtime_dir = resolve_chatterbox_runtime_dir(app_handle)?;
        let model_root = resolve_chatterbox_model_dir(app_handle)?;
        let variant_dir = resolve_variant_model_dir(&model_root, &desired_variant);
        let daemon_path = resolve_daemon_path(app_handle)?;
        let detected_backend = probe_host_backend();

        let mut cmd = if daemon_path.extension().and_then(|e| e.to_str()) == Some("py") {
            let managed_python = runtime_python_path(&runtime_dir);
            let python_bin = if is_runtime_ready(&runtime_dir) && managed_python.exists() {
                managed_python
            } else {
                PathBuf::from("python3")
            };
            let mut c = Command::new(python_bin);
            c.arg("-u");
            c.arg(&daemon_path);
            c
        } else {
            Command::new(&daemon_path)
        };

        cmd.arg("--port")
            .arg("0")
            .arg("--voices-dir")
            .arg(&voices_dir)
            .arg("--model-dir")
            .arg(&variant_dir)
            .arg("--model-variant")
            .arg(&desired_variant)
            .arg("--device")
            .arg(&detected_backend)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        // AppImage exports PYTHONHOME/PYTHONPATH for an unbundled Python.
        crate::utils::python_env::sanitize_python_env(&mut cmd);

        let mut child = cmd
            .spawn()
            .with_context(|| format!("Failed to spawn daemon at {:?}", daemon_path))?;
        let stdout = child
            .stdout
            .take()
            .context("Failed to capture daemon stdout")?;
        let stderr = child
            .stderr
            .take()
            .context("Failed to capture daemon stderr")?;

        let (stdout_tx, stdout_rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines() {
                if let Ok(l) = line {
                    if stdout_tx.send(l).is_err() {
                        break;
                    }
                } else {
                    break;
                }
            }
        });

        let stderr_log = Arc::new(std::sync::Mutex::new(Vec::new()));
        let stderr_log_drain = stderr_log.clone();
        std::thread::spawn(move || {
            let reader = BufReader::new(stderr);
            for line in reader.lines() {
                if let Ok(l) = line {
                    if let Ok(mut buf) = stderr_log_drain.lock() {
                        if buf.len() > 100 {
                            buf.remove(0);
                        }
                        buf.push(l);
                    }
                } else {
                    break;
                }
            }
        });

        let start_time = Instant::now();
        let timeout = Duration::from_secs(15);
        let mut assigned_port = None;
        let mut reported_backend = detected_backend;

        while start_time.elapsed() < timeout {
            if let Ok(Some(status)) = child.try_wait() {
                let err_detail = stderr_log
                    .lock()
                    .ok()
                    .map(|lines| lines.join("\n"))
                    .unwrap_or_default();
                let msg = if !err_detail.trim().is_empty() {
                    format!(
                        "Daemon failed to start (exit status {:?}): {}",
                        status,
                        err_detail.trim()
                    )
                } else {
                    format!(
                        "Daemon process exited prematurely with status: {:?}",
                        status
                    )
                };
                inner.last_error = Some(msg.clone());
                return Err(anyhow!(msg));
            }

            match stdout_rx.recv_timeout(Duration::from_millis(50)) {
                Ok(line) => {
                    if let Some(idx) = line.find("PLETHORA_TTS_DAEMON_READY:") {
                        let json_str = &line[idx + "PLETHORA_TTS_DAEMON_READY:".len()..];
                        if let Ok(val) = serde_json::from_str::<serde_json::Value>(json_str) {
                            if let Some(port) = val.get("port").and_then(|p| p.as_u64()) {
                                assigned_port = Some(port as u16);
                            }
                            if let Some(b) = val.get("backend").and_then(|b| b.as_str()) {
                                reported_backend = b.to_string();
                            }
                            break;
                        }
                    }
                }
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                    if let Ok(Some(status)) = child.try_wait() {
                        let err_detail = stderr_log
                            .lock()
                            .ok()
                            .map(|lines| lines.join("\n"))
                            .unwrap_or_default();
                        let msg = if !err_detail.trim().is_empty() {
                            format!(
                                "Daemon exited unexpectedly (status {:?}): {}",
                                status,
                                err_detail.trim()
                            )
                        } else {
                            format!("Daemon exited unexpectedly with status {:?}", status)
                        };
                        inner.last_error = Some(msg.clone());
                        return Err(anyhow!(msg));
                    }
                    break;
                }
            }
        }

        let port = match assigned_port {
            Some(p) => p,
            None => {
                let _ = child.kill();
                let _ = child.wait();
                let err_detail = stderr_log
                    .lock()
                    .ok()
                    .map(|lines| lines.join("\n"))
                    .unwrap_or_default();
                let msg = if !err_detail.trim().is_empty() {
                    format!(
                        "Daemon failed to report listening port within 15s: {}",
                        err_detail.trim()
                    )
                } else {
                    "Daemon failed to report listening port within 15s".to_string()
                };
                inner.last_error = Some(msg.clone());
                return Err(anyhow!(msg));
            }
        };

        inner.child = Some(child);
        inner.port = Some(port);
        inner.backend = reported_backend;
        inner.running_variant = Some(desired_variant);
        inner.last_error = None;
        inner.stderr_log = stderr_log;

        Ok(port)
    }

    pub async fn stop(&self) -> Result<()> {
        let mut inner = self.inner.lock().await;
        if let Some(mut child) = inner.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        inner.port = None;
        inner.running_variant = None;
        inner.last_error = None;
        Ok(())
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Detached Installer Helpers
// ─────────────────────────────────────────────────────────────────────────────

fn emit_progress(
    app: &AppHandle,
    phase: &str,
    variant: &str,
    bytes_downloaded: u64,
    total_bytes: u64,
    percentage: Option<f64>,
    message: &str,
) {
    let _ = app.emit(
        INSTALL_PROGRESS_EVENT,
        ChatterboxInstallProgress {
            phase: phase.to_string(),
            variant: variant.to_string(),
            bytes_downloaded,
            total_bytes,
            percentage,
            message: message.to_string(),
        },
    );
    let _ = app.emit(
        PROGRESS_EVENT,
        ChatterboxDownloadProgress {
            phase: message.to_string(),
            bytes_downloaded,
            total_bytes,
            percentage: percentage.unwrap_or(0.0),
        },
    );
}

fn emit_finished(
    app: &AppHandle,
    success: bool,
    cancelled: bool,
    variant: &str,
    reason: Option<String>,
    message: String,
) {
    let _ = app.emit(
        INSTALL_FINISHED_EVENT,
        ChatterboxInstallFinished {
            success,
            cancelled,
            variant: variant.to_string(),
            reason,
            message: message.clone(),
        },
    );
    let _ = app.emit(
        FINISHED_EVENT,
        ChatterboxDownloadFinished { success, message },
    );
}

fn run_checked_step(
    mut cmd: Command,
    cancel: &AtomicBool,
    pid_slot: &Arc<std::sync::Mutex<Option<u32>>>,
) -> Result<()> {
    crate::utils::python_env::sanitize_python_env(&mut cmd);
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut child = cmd.spawn().context("Failed to spawn installer process")?;
    if let Ok(mut slot) = pid_slot.lock() {
        *slot = Some(child.id());
    }

    let stderr = child.stderr.take();
    let stderr_buf = Arc::new(std::sync::Mutex::new(String::new()));
    let stderr_clone = stderr_buf.clone();
    let reader_handle = stderr.map(|err| {
        std::thread::spawn(move || {
            let reader = BufReader::new(err);
            for line in reader.lines().flatten() {
                if let Ok(mut b) = stderr_clone.lock() {
                    if b.len() > 4000 {
                        let tail = b[b.len() - 2000..].to_string();
                        *b = tail;
                    }
                    b.push_str(&line);
                    b.push('\n');
                }
            }
        })
    });

    let status = loop {
        if cancel.load(Ordering::SeqCst) {
            let _ = child.kill();
            let _ = child.wait();
            if let Ok(mut slot) = pid_slot.lock() {
                *slot = None;
            }
            return Err(anyhow!("CANCELLED"));
        }
        if let Some(status) = child.try_wait()? {
            break status;
        }
        std::thread::sleep(Duration::from_millis(120));
    };

    if let Ok(mut slot) = pid_slot.lock() {
        *slot = None;
    }
    if let Some(handle) = reader_handle {
        let _ = handle.join();
    }

    if !status.success() {
        let err = stderr_buf
            .lock()
            .ok()
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        return Err(anyhow!(if err.is_empty() {
            format!("Process exited with status {:?}", status.code())
        } else {
            err
        }));
    }
    Ok(())
}

fn spawn_install_job(
    app: AppHandle,
    state: Arc<ChatterboxSupervisor>,
    variant: String,
) -> Result<(), String> {
    let norm_variant = normalize_variant(Some(&variant)).to_string();
    let preflight = run_preflight(&app, &norm_variant).map_err(|e| e.to_string())?;
    if !preflight.ok {
        let reason = preflight.reason.clone();
        let msg = preflight
            .message
            .clone()
            .unwrap_or_else(|| "Preflight check failed.".to_string());
        if let Ok(mut inner) = state.inner.try_lock() {
            inner.install_reason = reason.clone();
            inner.last_error = Some(msg.clone());
        }
        return Err(msg);
    }

    let runtime_dir = resolve_chatterbox_runtime_dir(&app).map_err(|e| e.to_string())?;
    let model_root = resolve_chatterbox_model_dir(&app).map_err(|e| e.to_string())?;
    let variant_dir = resolve_variant_model_dir(&model_root, &norm_variant);
    let backend = preflight.backend.clone();
    let tool = discover_installer_tool();

    let (downloading, cancel, pid_slot) = {
        let mut inner = state.inner.try_lock().map_err(|_| "Busy".to_string())?;
        if inner.downloading.swap(true, Ordering::SeqCst) {
            return Err("Installation already in progress".to_string());
        }
        inner.selected_variant = norm_variant.clone();
        inner.install_cancel.store(false, Ordering::SeqCst);
        inner.install_reason = None;
        inner.last_error = None;
        inner.install_phase = Some("installing".to_string());
        (
            inner.downloading.clone(),
            inner.install_cancel.clone(),
            inner.install_child_pid.clone(),
        )
    };

    let total_est = if is_runtime_ready(&runtime_dir) {
        variant_estimated_bytes(&norm_variant)
    } else {
        RUNTIME_ESTIMATED_BYTES.saturating_add(variant_estimated_bytes(&norm_variant))
    };

    let state_clone = state.clone();
    tokio::task::spawn_blocking(move || {
        let finish = |ok: bool, cancelled: bool, reason: Option<&str>, msg: String| {
            downloading.store(false, Ordering::SeqCst);
            if let Ok(mut inner) = state_clone.inner.try_lock() {
                inner.install_phase = None;
                inner.install_reason = if ok || cancelled {
                    None
                } else {
                    reason.map(|r| r.to_string())
                };
                if !ok && !cancelled {
                    inner.last_error = Some(msg.clone());
                } else {
                    inner.last_error = None;
                }
            }
            emit_finished(
                &app,
                ok,
                cancelled,
                &norm_variant,
                reason.map(|r| r.to_string()),
                msg,
            );
        };

        // Step 1: Isolated Python runtime (shared across Nano and Turbo)
        if !is_runtime_ready(&runtime_dir) {
            emit_progress(
                &app,
                "runtime",
                &norm_variant,
                0,
                total_est,
                Some(5.0),
                "Creating isolated Chatterbox Python runtime...",
            );

            let Some((tool_kind, tool_path)) = tool else {
                finish(
                    false,
                    false,
                    Some("missing_python"),
                    "No Python 3 or uv binary found to create the Chatterbox runtime.".to_string(),
                );
                return;
            };

            let _ = fs::remove_dir_all(&runtime_dir);
            let venv_cmd = if tool_kind == "uv" {
                let mut c = Command::new(&tool_path);
                c.args(["venv", "--python", "3.11"]).arg(&runtime_dir);
                c
            } else {
                let mut c = Command::new(&tool_path);
                c.args(["-m", "venv"]).arg(&runtime_dir);
                c
            };

            if let Err(e) = run_checked_step(venv_cmd, &cancel, &pid_slot) {
                if e.to_string() == "CANCELLED" {
                    let _ = fs::remove_dir_all(&runtime_dir);
                    finish(false, true, Some("cancelled"), "Installation cancelled.".to_string());
                    return;
                }
                finish(false, false, Some("install_failed"), format!("Failed creating runtime venv: {}", e));
                return;
            }

            // Step 2: Install PyTorch + chatterbox-tts + huggingface_hub
            emit_progress(
                &app,
                "packages",
                &norm_variant,
                0,
                total_est,
                Some(20.0),
                "Installing PyTorch and chatterbox-tts packages...",
            );

            let py_bin = runtime_python_path(&runtime_dir);
            let mut pip_cmd = if tool_kind == "uv" {
                let mut c = Command::new(&tool_path);
                c.arg("pip").arg("install").arg("--python").arg(&py_bin);
                c
            } else {
                let mut c = Command::new(&py_bin);
                c.args(["-m", "pip", "install", "--upgrade"]);
                c
            };

            // Choose CPU index on CPU-only Linux hosts to avoid pulling huge CUDA wheels.
            if cfg!(target_os = "linux") && backend == "cpu" {
                pip_cmd.args(["--extra-index-url", "https://download.pytorch.org/whl/cpu"]);
            }
            pip_cmd.args(["chatterbox-tts", "huggingface_hub>=0.25.0"]);

            if let Err(e) = run_checked_step(pip_cmd, &cancel, &pid_slot) {
                if e.to_string() == "CANCELLED" {
                    let _ = fs::remove_dir_all(&runtime_dir);
                    finish(false, true, Some("cancelled"), "Installation cancelled.".to_string());
                    return;
                }
                finish(
                    false,
                    false,
                    Some("install_failed"),
                    format!("Failed installing Chatterbox packages: {}", e),
                );
                return;
            }

            // Step 3: Smoke test import
            emit_progress(
                &app,
                "verify_runtime",
                &norm_variant,
                0,
                total_est,
                Some(50.0),
                "Verifying Chatterbox Python runtime...",
            );

            let mut smoke_cmd = Command::new(&py_bin);
            smoke_cmd.args(["-c", "import chatterbox, huggingface_hub"]);
            if let Err(e) = run_checked_step(smoke_cmd, &cancel, &pid_slot) {
                if e.to_string() == "CANCELLED" {
                    finish(false, true, Some("cancelled"), "Installation cancelled.".to_string());
                    return;
                }
                finish(
                    false,
                    false,
                    Some("integrity_failed"),
                    format!("Runtime verification failed (import chatterbox): {}", e),
                );
                return;
            }

            let _ = fs::write(
                runtime_dir.join(RUNTIME_READY_MARKER),
                serde_json::json!({
                    "backend": backend,
                    "createdAt": chrono::Utc::now().to_rfc3339(),
                })
                .to_string(),
            );
        }

        // Step 4: Real model download from Hugging Face Hub
        if let Ok(mut inner) = state_clone.inner.try_lock() {
            inner.install_phase = Some("downloading".to_string());
        }
        let hf_repo = variant_hf_repo(&norm_variant);
        emit_progress(
            &app,
            "downloading",
            &norm_variant,
            0,
            total_est,
            Some(60.0),
            &format!("Downloading {} weights from {}...", norm_variant, hf_repo),
        );

        let _ = fs::create_dir_all(&variant_dir);
        let py_bin = runtime_python_path(&runtime_dir);
        let download_script = format!(
            "from huggingface_hub import snapshot_download; snapshot_download(repo_id={:?}, local_dir={:?}, local_dir_use_symlinks=False)",
            hf_repo,
            variant_dir.to_string_lossy()
        );
        let mut dl_cmd = Command::new(&py_bin);
        dl_cmd.args(["-c", &download_script]);

        if let Err(e) = run_checked_step(dl_cmd, &cancel, &pid_slot) {
            if e.to_string() == "CANCELLED" {
                let _ = fs::remove_dir_all(&variant_dir);
                finish(false, true, Some("cancelled"), "Model download cancelled.".to_string());
                return;
            }
            finish(
                false,
                false,
                Some("network_error"),
                format!("Failed downloading {} from {}: {}", norm_variant, hf_repo, e),
            );
            return;
        }

        // Step 5: Verify downloaded assets and write atomic completion marker
        emit_progress(
            &app,
            "verifying",
            &norm_variant,
            dir_size_bytes(&variant_dir),
            total_est,
            Some(95.0),
            "Verifying downloaded model files...",
        );

        let final_size = dir_size_bytes(&variant_dir);
        if final_size == 0 {
            finish(
                false,
                false,
                Some("integrity_failed"),
                format!("Downloaded model directory for {} is empty.", norm_variant),
            );
            return;
        }

        let marker_tmp = variant_dir.join(".complete.json.tmp");
        let marker_final = variant_dir.join(VARIANT_COMPLETE_MARKER);
        let marker_payload = serde_json::json!({
            "variant": norm_variant,
            "hfRepo": hf_repo,
            "bytes": final_size,
            "completedAt": chrono::Utc::now().to_rfc3339(),
        });
        if let Err(e) = fs::write(&marker_tmp, marker_payload.to_string())
            .and_then(|_| fs::rename(&marker_tmp, &marker_final))
        {
            finish(
                false,
                false,
                Some("integrity_failed"),
                format!("Failed finalizing model marker: {}", e),
            );
            return;
        }

        emit_progress(
            &app,
            "ready",
            &norm_variant,
            final_size,
            final_size,
            Some(100.0),
            &format!("{} is ready.", norm_variant),
        );

        finish(
            true,
            false,
            None,
            format!("Chatterbox ({}) installed and verified successfully.", norm_variant),
        );
    });

    Ok(())
}

// ─────────────────────────────────────────────────────────────────────────────
// Tauri Commands
// ─────────────────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn chatterbox_status(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
) -> Result<ChatterboxStatus, String> {
    Ok(state.get_status(&app).await)
}

#[tauri::command]
pub async fn chatterbox_preflight(
    app: AppHandle,
    variant: Option<String>,
) -> Result<ChatterboxPreflightResult, String> {
    let norm = normalize_variant(variant.as_deref());
    run_preflight(&app, norm).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn chatterbox_set_variant(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
    variant: String,
) -> Result<ChatterboxStatus, String> {
    let norm = normalize_variant(Some(&variant)).to_string();
    let should_restart = {
        let mut inner = state.inner.lock().await;
        let changed = inner.selected_variant != norm;
        inner.selected_variant = norm.clone();
        changed && inner.child.is_some()
    };
    if should_restart {
        let model_root = resolve_chatterbox_model_dir(&app).map_err(|e| e.to_string())?;
        let target_ready = verify_chatterbox_assets(&resolve_variant_model_dir(&model_root, &norm));
        if target_ready {
            state.start(&app).await.map_err(|e| e.to_string())?;
        } else {
            state.stop().await.map_err(|e| e.to_string())?;
        }
    }
    Ok(state.get_status(&app).await)
}

#[tauri::command]
pub async fn chatterbox_start(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
) -> Result<ChatterboxStatus, String> {
    state.start(&app).await.map_err(|e| e.to_string())?;
    Ok(state.get_status(&app).await)
}

#[tauri::command]
pub async fn chatterbox_stop(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
) -> Result<ChatterboxStatus, String> {
    state.stop().await.map_err(|e| e.to_string())?;
    Ok(state.get_status(&app).await)
}

#[tauri::command]
pub async fn chatterbox_install(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
    variant: Option<String>,
) -> Result<(), String> {
    let selected = if let Some(v) = variant {
        normalize_variant(Some(&v)).to_string()
    } else {
        state.inner.lock().await.selected_variant.clone()
    };
    spawn_install_job(app, state.inner().clone(), selected)
}

/// Backward-compatible alias for older callers; invokes the real one-click installer.
#[tauri::command]
pub async fn chatterbox_download_model(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
    variant: Option<String>,
) -> Result<(), String> {
    chatterbox_install(app, state, variant).await
}

#[tauri::command]
pub async fn chatterbox_cancel_download(
    state: State<'_, Arc<ChatterboxSupervisor>>,
) -> Result<(), String> {
    let inner = state.inner.lock().await;
    inner.install_cancel.store(true, Ordering::SeqCst);
    inner.downloading.store(false, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub async fn chatterbox_repair(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
    variant: Option<String>,
) -> Result<(), String> {
    let selected = if let Some(v) = variant {
        normalize_variant(Some(&v)).to_string()
    } else {
        state.inner.lock().await.selected_variant.clone()
    };
    let _ = state.stop().await;
    let runtime_dir = resolve_chatterbox_runtime_dir(&app).map_err(|e| e.to_string())?;
    let _ = fs::remove_file(runtime_dir.join(RUNTIME_READY_MARKER));
    let model_root = resolve_chatterbox_model_dir(&app).map_err(|e| e.to_string())?;
    let variant_dir = resolve_variant_model_dir(&model_root, &selected);
    let _ = fs::remove_file(variant_dir.join(VARIANT_COMPLETE_MARKER));
    spawn_install_job(app, state.inner().clone(), selected)
}

#[tauri::command]
pub async fn chatterbox_uninstall(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
    variant: Option<String>,
) -> Result<ChatterboxStatus, String> {
    let model_root = resolve_chatterbox_model_dir(&app).map_err(|e| e.to_string())?;
    if let Some(raw_variant) = variant {
        let target = normalize_variant(Some(&raw_variant));
        let stop_running = {
            let inner = state.inner.lock().await;
            inner.running_variant.as_deref() == Some(target)
        };
        if stop_running {
            let _ = state.stop().await;
        }
        let target_dir = resolve_variant_model_dir(&model_root, target);
        if target_dir.exists() {
            fs::remove_dir_all(&target_dir).map_err(|e| e.to_string())?;
        }
    } else {
        let _ = state.stop().await;
        let runtime_dir = resolve_chatterbox_runtime_dir(&app).map_err(|e| e.to_string())?;
        if runtime_dir.exists() {
            fs::remove_dir_all(&runtime_dir).map_err(|e| e.to_string())?;
        }
        if model_root.exists() {
            fs::remove_dir_all(&model_root).map_err(|e| e.to_string())?;
            fs::create_dir_all(&model_root).map_err(|e| e.to_string())?;
        }
    }
    Ok(state.get_status(&app).await)
}

#[tauri::command]
pub async fn chatterbox_delete_model(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
    variant: Option<String>,
) -> Result<(), String> {
    let model_root = resolve_chatterbox_model_dir(&app).map_err(|e| e.to_string())?;
    if let Some(v) = variant {
        let _ = chatterbox_uninstall(app, state, Some(v)).await?;
    } else if model_root.exists() {
        let _ = state.stop().await;
        fs::remove_dir_all(&model_root).map_err(|e| e.to_string())?;
        fs::create_dir_all(&model_root).map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ─────────────────────────────────────────────────────────────────────────────
// Voice Profile Persistence (SQLite)
// ─────────────────────────────────────────────────────────────────────────────

fn open_chatterbox_db(app: &AppHandle) -> Result<Option<rusqlite::Connection>, String> {
    let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db_path = app_dir.join(crate::database::connection::DB_FILE_NAME);
    if !db_path.exists() {
        return Ok(None);
    }
    let conn = rusqlite::Connection::open(db_path).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_secs(30))
        .map_err(|e| e.to_string())?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;",
    )
    .map_err(|e| e.to_string())?;
    Ok(Some(conn))
}

#[tauri::command]
pub async fn chatterbox_list_voice_profiles(
    app: AppHandle,
) -> Result<Vec<ChatterboxVoiceProfile>, String> {
    let Some(conn) = open_chatterbox_db(&app)? else {
        return Ok(vec![]);
    };
    let mut stmt = conn
        .prepare(
            "SELECT id, name, description, avatar_color, playback_speed, preferred_content_types_json, embedding_path, is_default, created_at, updated_at
             FROM chatterbox_voice_profiles ORDER BY created_at DESC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let types_json: String = row.get(5)?;
            let preferred: Vec<String> = serde_json::from_str(&types_json).unwrap_or_default();
            Ok(ChatterboxVoiceProfile {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                avatar_color: row.get(3)?,
                playback_speed: row.get(4)?,
                preferred_content_types: preferred,
                embedding_path: row.get(6)?,
                is_default: row.get::<_, i64>(7)? == 1,
                created_at: row.get(8)?,
                updated_at: row.get(9)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut profiles = Vec::new();
    for r in rows {
        if let Ok(p) = r {
            profiles.push(p);
        }
    }
    Ok(profiles)
}

#[tauri::command]
pub async fn chatterbox_create_voice_profile(
    app: AppHandle,
    profile: ChatterboxVoiceProfile,
) -> Result<ChatterboxVoiceProfile, String> {
    let conn = open_chatterbox_db(&app)?.ok_or_else(|| "Database does not exist".to_string())?;
    let types_json = serde_json::to_string(&profile.preferred_content_types)
        .unwrap_or_else(|_| "[]".to_string());
    let now = chrono::Utc::now().timestamp();

    conn.execute(
        "INSERT INTO chatterbox_voice_profiles
         (id, name, description, avatar_color, playback_speed, preferred_content_types_json, embedding_path, is_default, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        rusqlite::params![
            profile.id,
            profile.name,
            profile.description,
            profile.avatar_color,
            profile.playback_speed,
            types_json,
            profile.embedding_path,
            if profile.is_default { 1 } else { 0 },
            now,
            now
        ],
    )
    .map_err(|e| e.to_string())?;

    let mut saved = profile;
    saved.created_at = now;
    saved.updated_at = now;
    Ok(saved)
}

#[tauri::command]
pub async fn chatterbox_delete_voice_profile(app: AppHandle, id: String) -> Result<(), String> {
    let conn = open_chatterbox_db(&app)?.ok_or_else(|| "Database does not exist".to_string())?;
    conn.execute(
        "DELETE FROM chatterbox_voice_profiles WHERE id = ?1",
        rusqlite::params![id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatterboxCloneRequest {
    pub name: String,
    pub description: Option<String>,
    pub audio_base64: String,
    pub avatar_color: Option<String>,
    pub playback_speed: Option<f64>,
}

#[tauri::command]
pub async fn chatterbox_clone_voice(
    app: AppHandle,
    state: State<'_, Arc<ChatterboxSupervisor>>,
    req: ChatterboxCloneRequest,
) -> Result<ChatterboxVoiceProfile, String> {
    if req.name.trim().is_empty() {
        return Err("Voice name cannot be empty".to_string());
    }
    if req.audio_base64.trim().is_empty() {
        return Err("Reference audio sample cannot be empty".to_string());
    }

    let port = state
        .start(&app)
        .await
        .map_err(|e| format!("Failed to start Chatterbox daemon: {}", e))?;

    let client = reqwest::Client::new();
    let url = format!("http://127.0.0.1:{}/v1/audio/voices", port);
    let body = serde_json::json!({
        "name": req.name.trim(),
        "description": req.description.as_deref().unwrap_or("Cloned speaker"),
        "audio_base64": req.audio_base64.trim(),
    });

    let resp = client
        .post(&url)
        .json(&body)
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| {
            format!(
                "Failed to communicate with local TTS daemon on port {}: {}",
                port, e
            )
        })?;

    if !resp.status().is_success() {
        let err_text = resp
            .text()
            .await
            .unwrap_or_else(|_| "Unknown error".to_string());
        return Err(format!("Daemon voice cloning failed: {}", err_text));
    }

    let voice_data: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse daemon response: {}", e))?;

    let voice_id = voice_data
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Daemon response missing 'id'".to_string())?
        .to_string();

    let latent_path = voice_data
        .get("latent_path")
        .and_then(|v| v.as_str())
        .unwrap_or(&voice_id)
        .to_string();

    let conn = open_chatterbox_db(&app)?.ok_or_else(|| "Database does not exist".to_string())?;
    let now = chrono::Utc::now().timestamp();
    let profile = ChatterboxVoiceProfile {
        id: voice_id,
        name: req.name.trim().to_string(),
        description: req.description,
        avatar_color: req.avatar_color,
        playback_speed: req.playback_speed.unwrap_or(1.0),
        preferred_content_types: vec![],
        embedding_path: latent_path,
        is_default: false,
        created_at: now,
        updated_at: now,
    };

    conn.execute(
        "INSERT INTO chatterbox_voice_profiles
         (id, name, description, avatar_color, playback_speed, preferred_content_types_json, embedding_path, is_default, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        rusqlite::params![
            profile.id,
            profile.name,
            profile.description,
            profile.avatar_color,
            profile.playback_speed,
            "[]",
            profile.embedding_path,
            0,
            now,
            now
        ],
    )
    .map_err(|e| format!("Failed to save voice profile to database: {}", e))?;

    Ok(profile)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_probe_host_backend() {
        let backend = probe_host_backend();
        assert!(
            backend == "cuda" || backend == "mps" || backend == "rocm" || backend == "cpu",
            "Expected valid backend string, got: {}",
            backend
        );
        if Path::new("/dev/nvidia0").exists() {
            assert_eq!(backend, "cuda");
        }
    }

    #[test]
    fn test_recommend_variant_for_host() {
        assert_eq!(recommend_variant_for_host("cpu", 16 * 1024 * 1024 * 1024), VARIANT_NANO);
        assert_eq!(recommend_variant_for_host("cuda", 2 * 1024 * 1024 * 1024), VARIANT_NANO);
        assert_eq!(recommend_variant_for_host("cuda", 8 * 1024 * 1024 * 1024), VARIANT_TURBO);
        assert_eq!(recommend_variant_for_host("mps", 16 * 1024 * 1024 * 1024), VARIANT_TURBO);
    }

    #[test]
    fn test_preflight_missing_python_and_low_disk() {
        let temp = tempfile::tempdir().unwrap();
        let missing = evaluate_preflight(
            temp.path(),
            VARIANT_NANO,
            false,
            None,
            Some(50 * 1024 * 1024 * 1024),
            "cpu",
            8 * 1024 * 1024 * 1024,
        );
        assert!(!missing.ok);
        assert_eq!(missing.reason.as_deref(), Some("missing_python"));
        assert_eq!(missing.recommended_variant, VARIANT_NANO);

        let low_disk = evaluate_preflight(
            temp.path(),
            VARIANT_TURBO,
            false,
            Some(("uv".to_string(), PathBuf::from("/usr/bin/uv"))),
            Some(500 * 1024 * 1024),
            "cuda",
            16 * 1024 * 1024 * 1024,
        );
        assert!(!low_disk.ok);
        assert_eq!(low_disk.reason.as_deref(), Some("insufficient_disk"));

        let ok_res = evaluate_preflight(
            temp.path(),
            VARIANT_NANO,
            true,
            None,
            Some(10 * 1024 * 1024 * 1024),
            "cpu",
            2 * 1024 * 1024 * 1024,
        );
        assert!(ok_res.ok);
        assert!(ok_res.low_memory_advisory.is_some());
    }

    #[test]
    fn test_verify_chatterbox_assets_and_markers() {
        let temp_dir = tempfile::tempdir().expect("create tempdir");
        assert!(!verify_chatterbox_assets(temp_dir.path()));

        // Old stub weights (<1024 bytes) must NOT verify as ready
        fs::write(temp_dir.path().join("config.json"), b"{}").unwrap();
        fs::write(temp_dir.path().join("model.safetensors"), b"MOCK_CHATTERBOX_WEIGHTS_VALIDATED").unwrap();
        assert!(!verify_chatterbox_assets(temp_dir.path()));

        // Completion marker marks verified
        fs::write(temp_dir.path().join(VARIANT_COMPLETE_MARKER), b"{\"variant\":\"chatterbox-nano\"}").unwrap();
        assert!(verify_chatterbox_assets(temp_dir.path()));
    }

    #[test]
    fn test_runtime_and_variant_paths() {
        let temp = tempfile::tempdir().unwrap();
        let py = runtime_python_path(temp.path());
        assert!(py.to_string_lossy().contains("python"));
        let variant_dir = resolve_variant_model_dir(temp.path(), "turbo");
        assert!(variant_dir.ends_with(VARIANT_TURBO));
    }

    #[test]
    fn test_status_serialization_camel_case() {
        let status = ChatterboxStatus {
            state: ChatterboxLifecycleState::NotInstalled,
            install_reason: None,
            running: false,
            port: None,
            base_url: None,
            backend: "cpu".to_string(),
            selected_variant: VARIANT_NANO.to_string(),
            recommended_variant: VARIANT_NANO.to_string(),
            installed_variants: vec![],
            runtime_ready: false,
            models_ready: false,
            model_loaded: false,
            download_in_progress: false,
            disk_usage_bytes: 0,
            low_memory_advisory: None,
            error: None,
        };
        let json = serde_json::to_string(&status).unwrap();
        assert!(json.contains("\"state\":\"notInstalled\""));
        assert!(json.contains("\"selectedVariant\":\"chatterbox-nano\""));
        assert!(json.contains("\"runtimeReady\":false"));
        assert!(json.contains("\"modelLoaded\":false"));
    }
}
