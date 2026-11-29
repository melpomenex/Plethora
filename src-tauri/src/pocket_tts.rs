//! Pocket TTS desktop runtime, managed assets, and cancellable local synthesis.

mod legacy;
mod models;
mod native;
pub mod voices;

use anyhow::{anyhow, bail, ensure, Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::ffi::OsString;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::sync::{Mutex as AsyncMutex, RwLock, Semaphore};
use tokio_util::sync::CancellationToken;

const PROGRESS_EVENT: &str = "pocket-tts://install-progress";
const FINISHED_EVENT: &str = "pocket-tts://install-finished";
const RECOVERY_HINT: &str = "Open Settings → Text to Speech to install or repair Pocket TTS.";
const PROBE_TEXT: &str = "This is a Pocket TTS installation check.";
const MAX_INPUT_CHARS: usize = 5000;
const PROCESS_TIMEOUT: Duration = Duration::from_secs(300);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PocketTTSSource {
    Native,
    Provisioned,
    Bundled,
    System,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PocketTTSState {
    NotInstalled,
    Installing,
    Installed,
    Broken,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
pub struct PocketTTSStatus {
    state: PocketTTSState,
    source: Option<PocketTTSSource>,
    executable: Option<String>,
    detail: Option<String>,
    error: Option<String>,
    release: Option<&'static str>,
    executable_version: Option<String>,
    artifact_sha256: Option<&'static str>,
    legacy_available: bool,
    managed_legacy_available: bool,
    native_supported: bool,
    memory_bytes: u64,
    cpu_threads: usize,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Quantization {
    #[default]
    Auto,
    Standard,
    Int8,
}

impl Quantization {
    fn effective(self) -> Self {
        // Keep full precision until comparative measurements justify a default
        // for a particular model and device class.
        if self == Self::Auto {
            Self::Standard
        } else {
            self
        }
    }
}

#[derive(Debug, Serialize)]
pub struct PocketTTSResult {
    audio_data: String,
    sample_rate: u32,
    duration_sec: f64,
    runtime_source: PocketTTSSource,
    runtime_release: &'static str,
    artifact_sha256: Option<&'static str>,
    executable_version: Option<String>,
    model_revision: Option<String>,
    voice_profile_revision: Option<String>,
    quantization: Option<Quantization>,
}

#[derive(Clone)]
struct InstallSlot {
    id: String,
    cancel: CancellationToken,
}

pub struct PocketTTSInstallState {
    install: Mutex<Option<InstallSlot>>,
    jobs: Mutex<HashMap<uuid::Uuid, CancellationToken>>,
    generation: AsyncMutex<()>,
    assets: RwLock<()>,
    admission: Semaphore,
    shutdown: CancellationToken,
}

impl Default for PocketTTSInstallState {
    fn default() -> Self {
        Self {
            install: Mutex::default(),
            jobs: Mutex::default(),
            generation: AsyncMutex::default(),
            assets: RwLock::new(()),
            admission: Semaphore::new(8),
            shutdown: CancellationToken::new(),
        }
    }
}

impl PocketTTSInstallState {
    fn current_install(&self) -> Option<InstallSlot> {
        self.install
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clone()
    }

    fn stop_jobs(&self) {
        for token in self
            .jobs
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .values()
        {
            token.cancel();
        }
    }
}

struct InstallGuard {
    app: AppHandle,
    id: String,
}

impl Drop for InstallGuard {
    fn drop(&mut self) {
        let state = self.app.state::<PocketTTSInstallState>();
        let mut slot = state
            .install
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if slot.as_ref().is_some_and(|current| current.id == self.id) {
            slot.take();
        }
    }
}

struct JobGuard<'a> {
    state: &'a PocketTTSInstallState,
    id: uuid::Uuid,
}

impl Drop for JobGuard<'_> {
    fn drop(&mut self) {
        self.state
            .jobs
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .remove(&self.id);
    }
}

fn root(app: &AppHandle) -> Result<PathBuf> {
    Ok(app.path().app_data_dir()?.join("pocket-tts"))
}

fn executable_name() -> &'static str {
    if cfg!(windows) {
        "pocket-tts.exe"
    } else {
        "pocket-tts"
    }
}

fn current_target_triple() -> &'static str {
    env!("TAURI_TARGET_TRIPLE")
}

fn check_install_disk_space(dir: &Path, required: u64) -> Result<()> {
    if let Some((available, _)) = crate::models::hf::system_info::volume_space(dir) {
        ensure!(
            available >= required,
            "Pocket TTS needs {} MiB of free space. The installation volume has {} MiB available.",
            required.div_ceil(1024 * 1024),
            available / (1024 * 1024),
        );
    }
    Ok(())
}

fn remove_dir_if_present(path: &Path) -> Result<()> {
    match std::fs::remove_dir_all(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

fn cpu_threads() -> usize {
    std::thread::available_parallelism().map_or(1, |value| value.get())
}

fn process_command(path: &Path, threads: Option<usize>) -> tokio::process::Command {
    let mut command = tokio::process::Command::new(path);
    command.kill_on_drop(true).env_clear();
    // Drop inherited loader overrides (including AppImage's LD_LIBRARY_PATH).
    for key in [
        "HOME",
        "USER",
        "USERPROFILE",
        "SYSTEMROOT",
        "WINDIR",
        "PATH",
        "TEMP",
        "TMP",
        "XDG_CACHE_HOME",
        "XDG_CONFIG_HOME",
        "XDG_DATA_HOME",
        "LANG",
        "LC_ALL",
    ] {
        if let Some(value) = std::env::var_os(key) {
            command.env(key, value);
        }
    }
    if let Some(count) = threads {
        command.env(
            "RAYON_NUM_THREADS",
            count.clamp(1, cpu_threads().min(32)).to_string(),
        );
    }
    #[cfg(windows)]
    command.creation_flags(0x08000000);
    command
}

async fn bounded_output(mut pipe: impl AsyncRead + Unpin) -> std::io::Result<String> {
    let mut result = Vec::new();
    let mut buffer = [0; 4096];
    loop {
        let n = pipe.read(&mut buffer).await?;
        if n == 0 {
            break;
        }
        result.extend_from_slice(&buffer[..n.min(8192 - result.len())]);
    }
    Ok(String::from_utf8_lossy(&result).trim().to_string())
}

async fn run_cli(
    executable: &Path,
    args: &[OsString],
    text: Option<&str>,
    threads: Option<usize>,
    cancel: &CancellationToken,
    timeout: Duration,
) -> Result<String> {
    native::check_cancel(cancel)?;
    let mut command = process_command(executable, threads);
    let mut process = command
        .args(args)
        .stdin(if text.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .with_context(|| {
            format!(
                "Could not start Pocket TTS at {}. {RECOVERY_HINT}",
                executable.display()
            )
        })?;
    let stdin = process.stdin.take();
    let stdout = process
        .stdout
        .take()
        .context("Pocket TTS stdout is unavailable")?;
    let stderr = process
        .stderr
        .take()
        .context("Pocket TTS stderr is unavailable")?;
    let operation = async {
        let send = async {
            if let (Some(mut pipe), Some(text)) = (stdin, text) {
                let _ = pipe.write_all(text.as_bytes()).await;
            }
        };
        let (status, out, err, _) = tokio::join!(
            process.wait(),
            bounded_output(stdout),
            bounded_output(stderr),
            send
        );
        let status = status?;
        let stdout = out?;
        let stderr = err?;
        ensure!(
            status.success(),
            "Pocket TTS at {} failed ({status}): {}. {RECOVERY_HINT}",
            executable.display(),
            if stderr.is_empty() { &stdout } else { &stderr }
        );
        Ok(stdout)
    };
    tokio::select! {
        result = operation => result,
        _ = cancel.cancelled() => {
            let _ = process.kill().await;
            bail!("Pocket TTS operation cancelled")
        },
        _ = tokio::time::sleep(timeout) => {
            let _ = process.kill().await;
            bail!("Pocket TTS took too long to respond. {RECOVERY_HINT}")
        },
    }
}

fn generation_args(
    voice: &Path,
    output: &Path,
    config: Option<&Path>,
    quantization: Quantization,
) -> Vec<OsString> {
    let mut args = vec![
        "generate".into(),
        "--text".into(),
        "-".into(),
        "--voice".into(),
        voice.as_os_str().into(),
        "--output-path".into(),
        output.as_os_str().into(),
    ];
    if let Some(config) = config {
        args.extend([
            "--quiet".into(),
            "--config".into(),
            config.as_os_str().into(),
        ]);
        if quantization == Quantization::Int8 {
            args.push("--quantize".into());
        }
    }
    args
}

fn wav_info(path: &Path) -> Result<(u32, f64)> {
    let mut file = std::fs::File::open(path)?;
    let file_size = file.metadata()?.len();
    ensure!(
        file_size <= 128 * 1024 * 1024,
        "Pocket TTS returned an oversized WAV"
    );
    let mut header = [0; 12];
    file.read_exact(&mut header)?;
    ensure!(
        &header[..4] == b"RIFF" && &header[8..] == b"WAVE",
        "Pocket TTS returned invalid WAV audio"
    );
    let mut format = None;
    let mut payload_bytes = 0;
    while file.stream_position()? + 8 <= file_size {
        let mut chunk = [0; 8];
        file.read_exact(&mut chunk)?;
        let size = u32::from_le_bytes(chunk[4..].try_into()?) as u64;
        let start = file.stream_position()?;
        let end = start + size;
        ensure!(end <= file_size, "Pocket TTS returned truncated WAV audio");
        if &chunk[..4] == b"fmt " && size >= 16 {
            let mut fields = [0; 16];
            file.read_exact(&mut fields)?;
            let encoding = u16::from_le_bytes(fields[..2].try_into()?);
            let channels = u16::from_le_bytes(fields[2..4].try_into()?);
            let rate = u32::from_le_bytes(fields[4..8].try_into()?);
            let alignment = u16::from_le_bytes(fields[12..14].try_into()?);
            let bits = u16::from_le_bytes(fields[14..16].try_into()?);
            ensure!(
                encoding == 1
                    && (1..=2).contains(&channels)
                    && (8000..=192000).contains(&rate)
                    && matches!(bits, 8 | 16 | 24 | 32)
                    && alignment == channels * (bits / 8),
                "Pocket TTS expects PCM WAV audio"
            );
            format = Some((rate, alignment as u64));
        } else if &chunk[..4] == b"data" {
            payload_bytes += size;
        }
        file.seek(SeekFrom::Start(end + size % 2))?;
    }
    let (rate, alignment) = format.context("WAV format is missing")?;
    ensure!(
        payload_bytes > 0 && payload_bytes % alignment == 0,
        "WAV has no complete audio samples"
    );
    Ok((
        rate,
        payload_bytes as f64 / alignment as f64 / f64::from(rate),
    ))
}

async fn verify_cli_version(executable: &Path, cancel: &CancellationToken) -> Result<String> {
    let reported = run_cli(
        executable,
        &["--version".into()],
        None,
        None,
        cancel,
        Duration::from_secs(10),
    )
    .await?;
    let expected = format!("pocket-tts {}", native::RELEASE.executable_version);
    ensure!(
        reported == expected,
        "Pocket TTS executable reported an unexpected version"
    );
    Ok(native::RELEASE.executable_version.clone())
}

async fn native_wav(
    executable: &Path,
    config: &str,
    voice_path: &Path,
    text: &str,
    dir: &Path,
    quantization: Quantization,
    threads: Option<usize>,
    cancel: &CancellationToken,
) -> Result<PathBuf> {
    let path = dir.join("model.yaml");
    tokio::fs::write(&path, config).await?;
    let output = dir.join("speech.wav");
    let args = generation_args(voice_path, &output, Some(&path), quantization);
    run_cli(
        executable,
        &args,
        Some(text),
        threads,
        cancel,
        PROCESS_TIMEOUT,
    )
    .await?;
    wav_info(&output)?;
    Ok(output)
}

#[derive(Debug, Serialize)]
pub struct PocketTTSInstallRefusal {
    reason: &'static str,
    message: String,
}

impl PocketTTSInstallRefusal {
    fn new(reason: &'static str, error: impl std::fmt::Display) -> Self {
        Self {
            reason,
            message: error.to_string(),
        }
    }
}

struct InstallProgress<'a> {
    app: &'a AppHandle,
    id: &'a str,
    last: Option<(&'static str, Instant)>,
}

impl InstallProgress<'_> {
    fn emit(&mut self, phase: &'static str, received: u64, total: u64) {
        if received != 0
            && received != total
            && self.last.is_some_and(|(prev, at)| {
                phase == prev && at.elapsed() < Duration::from_millis(100)
            })
        {
            return;
        }
        self.last = Some((phase, Instant::now()));
        let percent = if total == 0 {
            0.0
        } else {
            100.0 * received as f64 / total as f64
        };
        let _ = self.app.emit(PROGRESS_EVENT, serde_json::json!({
            "id": self.id, "phase": phase, "received": received, "total": total, "percent": percent,
        }));
    }
}

#[derive(Clone, Copy)]
enum InstallKind {
    Runtime,
    Model(&'static models::Model, &'static models::Voice),
}

fn begin_install(
    app: AppHandle,
    kind: InstallKind,
) -> std::result::Result<String, PocketTTSInstallRefusal> {
    let artifact = native::platform_artifact()
        .map_err(|error| PocketTTSInstallRefusal::new("unsupported", error))?;
    let root = root(&app).map_err(|error| PocketTTSInstallRefusal::new("internal", error))?;
    std::fs::create_dir_all(&root)
        .map_err(|error| PocketTTSInstallRefusal::new("internal", error))?;
    if matches!(kind, InstallKind::Runtime) {
        check_install_disk_space(&root, artifact.disk_requirement())
            .map_err(|error| PocketTTSInstallRefusal::new("diskSpace", error))?;
    }
    let state = app.state::<PocketTTSInstallState>();
    let prefix = match kind {
        InstallKind::Runtime => "pocket-tts",
        InstallKind::Model(..) => "pocket-model",
    };
    let id = format!("{prefix}-{}", uuid::Uuid::new_v4());
    let cancel = state.shutdown.child_token();
    {
        let mut slot = state
            .install
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if slot.is_some() {
            return Err(PocketTTSInstallRefusal::new(
                "alreadyInstalling",
                "A Pocket TTS installation is already in progress.",
            ));
        }
        *slot = Some(InstallSlot {
            id: id.clone(),
            cancel: cancel.clone(),
        });
    }

    let task_id = id.clone();
    let task_app = app.clone();
    let guard = InstallGuard {
        app,
        id: id.clone(),
    };
    tauri::async_runtime::spawn(async move {
        let mut progress = InstallProgress {
            app: &task_app,
            id: &task_id,
            last: None,
        };
        progress.emit("environment-prep", 0, 0);
        let result = match kind {
            InstallKind::Runtime => {
                install_runtime(&task_app, &root, artifact, &cancel, &mut progress).await
            }
            InstallKind::Model(model, voice) => {
                let state = task_app.state::<PocketTTSInstallState>();
                tokio::select! {
                    _ = cancel.cancelled() => native::check_cancel(&cancel),
                    _guard = state.assets.write() => model.prepare(&root, voice, &cancel, true, |received, total| {
                        progress.emit("runtime-fetch", received, total);
                    }).await,
                }
            }
        };
        let ok = result.is_ok();
        if ok {
            progress.emit("complete", 1, 1);
        }
        drop(guard);
        let message = match result {
            Ok(()) => "Pocket TTS installation is ready.".to_owned(),
            Err(error) => format!("{error:#}"),
        };
        let _ = task_app.emit(FINISHED_EVENT, serde_json::json!({
            "id": task_id, "ok": ok, "cancelled": !ok && cancel.is_cancelled(), "message": message,
        }));
    });
    Ok(id)
}

async fn install_runtime(
    app: &AppHandle,
    root: &Path,
    artifact: &'static native::Artifact,
    cancel: &CancellationToken,
    progress: &mut InstallProgress<'_>,
) -> Result<()> {
    let destination = artifact.executable_path(root);
    let parent = destination
        .parent()
        .context("Pocket TTS runtime directory is missing")?;
    let runtimes = parent
        .parent()
        .context("Pocket TTS runtime root is missing")?;
    std::fs::create_dir_all(runtimes)?;
    let stage = tempfile::Builder::new()
        .prefix(".staging-")
        .tempdir_in(runtimes)?;
    let binary = artifact
        .stage(stage.path(), cancel, |received, total| {
            progress.emit("runtime-fetch", received, total);
        })
        .await?;
    verify_cli_version(&binary, cancel).await?;

    let state = app.state::<PocketTTSInstallState>();
    let _assets = tokio::select! {
        _ = cancel.cancelled() => return native::check_cancel(cancel),
        lock = state.assets.write() => lock,
    };
    let model = models::model(None)?;
    let voice = models::voice(model.default_voice())?;
    model
        .prepare(root, voice, cancel, true, |received, total| {
            progress.emit("weight-preload", received, total);
        })
        .await?;
    native_wav(
        &binary,
        &model.public_config(root)?,
        &model.voice_path(root, voice),
        PROBE_TEXT,
        stage.path(),
        Quantization::Standard,
        None,
        cancel,
    )
    .await
    .context("Native Pocket TTS synthesis probe failed")?;
    native::check_cancel(cancel)?;

    if parent.is_dir()
        && artifact
            .check_executable(&destination, cancel)
            .await
            .is_ok()
    {
        return Ok(());
    }
    native::check_cancel(cancel)?;
    let previous = stage.path().join("previous");
    if parent.exists() {
        std::fs::rename(parent, &previous)?;
    }
    if let Err(error) = std::fs::rename(
        binary
            .parent()
            .context("Staged Pocket TTS runtime directory is missing")?,
        parent,
    ) {
        if previous.exists() {
            std::fs::rename(&previous, parent)
                .context("Could not restore the previous Pocket TTS runtime")?;
        }
        return Err(error).context("Could not activate the verified Pocket TTS executable");
    }
    Ok(())
}

fn legacy_compatible(model: &models::Model, voice: &models::Voice, mode: Quantization) -> bool {
    model.id == "english" && voice.legacy && mode != Quantization::Int8
}

#[tauri::command]
pub async fn pocket_tts_status(
    app_handle: AppHandle,
) -> std::result::Result<PocketTTSStatus, String> {
    let app = &app_handle;
    let desktop = !cfg!(any(target_os = "android", target_os = "ios"));
    let artifact = native::platform_artifact();
    let native_supported = artifact.is_ok();
    let state = app.state::<PocketTTSInstallState>();
    let installing = state
        .current_install()
        .is_some_and(|slot| slot.id.starts_with("pocket-tts-"));
    let mut system = sysinfo::System::new();
    system.refresh_memory();
    let mut status = PocketTTSStatus {
        state: if installing {
            PocketTTSState::Installing
        } else {
            PocketTTSState::NotInstalled
        },
        source: None,
        executable: None,
        detail: None,
        error: None,
        release: None,
        executable_version: None,
        artifact_sha256: None,
        legacy_available: false,
        managed_legacy_available: false,
        native_supported,
        memory_bytes: system.total_memory(),
        cpu_threads: cpu_threads(),
    };
    if !desktop {
        status.error =
            Some("Pocket TTS native inference is unavailable on this mobile platform.".into());
        return Ok(status);
    }

    let cancel = state.shutdown.child_token();
    let candidates = legacy::candidates(app);
    status.legacy_available = candidates
        .iter()
        .any(|candidate| legacy::is_executable_file(&candidate.path));
    status.managed_legacy_available =
        legacy::pocket_tts_venv_dir(app).is_ok_and(|path| path.is_dir());

    match (artifact, root(app)) {
        (Ok(artifact), Ok(root)) => {
            let binary = artifact.executable_path(&root);
            if binary.exists() {
                match artifact.check_executable(&binary, &cancel).await {
                    Ok(()) => {
                        status.state = if installing {
                            PocketTTSState::Installing
                        } else {
                            PocketTTSState::Installed
                        };
                        status.source = Some(PocketTTSSource::Native);
                        status.executable = Some(binary.to_string_lossy().into_owned());
                        status.release = Some(&native::RELEASE.release);
                        status.executable_version =
                            Some(native::RELEASE.executable_version.clone());
                        status.artifact_sha256 = Some(&artifact.executable_sha256);
                        return Ok(status);
                    }
                    Err(error) => status.detail = Some(format!("{error:#}")),
                }
            }
        }
        (Err(error), _) | (_, Err(error)) => status.detail = Some(error.to_string()),
    }

    let mut broken = status.detail.is_some() && native_supported;
    for candidate in candidates
        .into_iter()
        .filter(|candidate| legacy::is_executable_file(&candidate.path))
    {
        match run_cli(
            &candidate.path,
            &["--help".into()],
            None,
            None,
            &cancel,
            Duration::from_secs(12),
        )
        .await
        {
            Ok(_) => {
                status.state = if installing {
                    PocketTTSState::Installing
                } else {
                    PocketTTSState::Installed
                };
                status.source = Some(candidate.source);
                status.executable = Some(candidate.path.to_string_lossy().into_owned());
                status.release = Some("legacy");
                return Ok(status);
            }
            Err(error) => {
                broken = true;
                if status.detail.is_none() {
                    status.detail = Some(error.to_string());
                }
            }
        }
    }
    if !installing {
        status.state = if broken {
            PocketTTSState::Broken
        } else {
            PocketTTSState::NotInstalled
        };
        status.error = Some(if native_supported {
            RECOVERY_HINT.to_owned()
        } else {
            status
                .detail
                .clone()
                .unwrap_or_else(|| "Pocket TTS is unavailable on this platform.".into())
        });
    }
    Ok(status)
}

#[tauri::command]
pub async fn pocket_tts_install(
    app_handle: AppHandle,
) -> std::result::Result<String, PocketTTSInstallRefusal> {
    begin_install(app_handle, InstallKind::Runtime)
}

#[tauri::command]
pub async fn pocket_tts_model_download(
    app_handle: AppHandle,
    model: String,
    voice: Option<String>,
) -> std::result::Result<String, PocketTTSInstallRefusal> {
    let model = models::model(Some(&model))
        .map_err(|error| PocketTTSInstallRefusal::new("invalidModel", error))?;
    let voice = models::voice(voice.as_deref().unwrap_or_else(|| model.default_voice()))
        .map_err(|error| PocketTTSInstallRefusal::new("invalidVoice", error))?;
    begin_install(app_handle, InstallKind::Model(model, voice))
}

#[tauri::command]
pub async fn pocket_tts_model_status(
    app_handle: AppHandle,
    model: String,
) -> std::result::Result<models::ModelStatus, String> {
    let status = || models::model(Some(&model))?.status(&root(&app_handle)?);
    status().map_err(|error| format!("{error:#}"))
}

#[tauri::command]
pub async fn pocket_tts_cancel_install(app_handle: AppHandle) -> std::result::Result<(), String> {
    if let Some(slot) = app_handle
        .state::<PocketTTSInstallState>()
        .current_install()
    {
        slot.cancel.cancel();
    }
    Ok(())
}

async fn remove_managed(app: &AppHandle, path: &Path) -> std::result::Result<(), String> {
    let state = app.state::<PocketTTSInstallState>();
    let _assets = state.assets.try_write().map_err(|_| {
        "Pocket TTS is busy. Stop playback or wait for the download before removing files."
    })?;
    let install = state
        .install
        .lock()
        .unwrap_or_else(|error| error.into_inner());
    if install.is_some() {
        return Err(
            "Pocket TTS is installing. Cancel the installation before removing files.".into(),
        );
    }
    remove_dir_if_present(path)
        .map_err(|error| format!("Could not remove Pocket TTS files: {error}"))
}

#[tauri::command]
pub async fn pocket_tts_uninstall(app_handle: AppHandle) -> std::result::Result<(), String> {
    let root = root(&app_handle).map_err(|error| error.to_string())?;
    remove_managed(&app_handle, &root.join("native")).await
}

#[tauri::command]
pub async fn pocket_tts_cleanup_legacy(app_handle: AppHandle) -> std::result::Result<(), String> {
    let path = legacy::pocket_tts_venv_dir(&app_handle).map_err(|error| error.to_string())?;
    let status = pocket_tts_status(app_handle.clone()).await?;
    if status.source != Some(PocketTTSSource::Native) {
        return Err("Install and verify the native Pocket TTS runtime before removing the legacy installation.".into());
    }
    remove_managed(&app_handle, &path).await
}

#[tauri::command]
pub async fn pocket_tts_model_remove(
    app_handle: AppHandle,
    model: String,
) -> std::result::Result<(), String> {
    let root = root(&app_handle).map_err(|error| error.to_string())?;
    let model = models::model(Some(&model)).map_err(|error| error.to_string())?;
    remove_managed(&app_handle, &model.directory(&root)).await
}

struct GenerationRequest<'a> {
    text: &'a str,
    voice: &'a str,
    model: Option<&'a str>,
    quantization: Quantization,
    threads: Option<usize>,
    id: uuid::Uuid,
}

async fn generate(app: &AppHandle, request: GenerationRequest<'_>) -> Result<PocketTTSResult> {
    ensure!(
        !cfg!(any(target_os = "android", target_os = "ios")),
        "Pocket TTS native inference is unavailable on mobile."
    );
    ensure!(
        !request.text.trim().is_empty() && request.text.chars().count() <= MAX_INPUT_CHARS,
        "Pocket TTS requests require between 1 and {MAX_INPUT_CHARS} characters."
    );
    let model = models::model(request.model)?;
    let voice = if request.voice.starts_with("custom:") {
        None
    } else {
        Some(models::voice(request.voice)?)
    };
    let mode = request.quantization.effective();
    ensure!(
        mode != Quantization::Int8 || model.supports_int8,
        "This Pocket TTS model does not support int8 inference. Choose standard inference."
    );
    let state = app.state::<PocketTTSInstallState>();
    let _queue = state
        .admission
        .try_acquire()
        .context("Pocket TTS already has eight pending requests.")?;
    let cancel = state.shutdown.child_token();
    {
        let mut jobs = state.jobs.lock().unwrap_or_else(|error| error.into_inner());
        ensure!(
            !jobs.contains_key(&request.id),
            "Duplicate Pocket TTS request ID"
        );
        jobs.insert(request.id, cancel.clone());
    }
    let _guard = JobGuard {
        state: &state,
        id: request.id,
    };
    let _generation = tokio::select! {
        _ = cancel.cancelled() => bail!("Pocket TTS operation cancelled"),
        lock = state.generation.lock() => lock,
    };
    let _assets = tokio::select! {
        _ = cancel.cancelled() => bail!("Pocket TTS operation cancelled"),
        lock = state.assets.read() => lock,
    };
    let root = root(app)?;
    std::fs::create_dir_all(&root)?;
    let temp = tempfile::Builder::new()
        .prefix("generation-")
        .tempdir_in(&root)?;
    let mut native_failure = None;
    if let Ok(artifact) = native::platform_artifact() {
        let binary = artifact.executable_path(&root);
        if binary.exists() {
            match artifact.check_executable(&binary, &cancel).await {
                Ok(()) => {
                    let (config, voice_path, revision, profile_revision) =
                        if let Some(voice) = voice {
                            model
                                .prepare(&root, voice, &cancel, false, |_, _| {})
                                .await?;
                            (
                                model.public_config(&root)?,
                                model.voice_path(&root, voice),
                                &model.revision,
                                None,
                            )
                        } else {
                            let profile = voices::load(&root, request.voice)?;
                            model.prepare_tokenizer(&root, &cancel).await?;
                            let (config, path) =
                                voices::prepare_custom(&root, model, &profile, &cancel).await?;
                            (
                                config,
                                path,
                                &model.voice_cloning_weights.revision,
                                Some(profile.profile_revision),
                            )
                        };
                    let output = native_wav(
                        &binary,
                        &config,
                        &voice_path,
                        request.text,
                        temp.path(),
                        mode,
                        request.threads,
                        &cancel,
                    )
                    .await?;
                    return result_for(
                        &output,
                        PocketTTSSource::Native,
                        Some(artifact),
                        Some(revision),
                        profile_revision,
                        mode,
                    );
                }
                Err(error) => native_failure = Some(error),
            }
        }
    }

    native::check_cancel(&cancel)?;
    let voice = voice.context("Custom voices require the verified native Pocket TTS runtime.")?;
    ensure!(legacy_compatible(model, voice, mode),
        "The selected Pocket TTS model, voice or quantization requires the native runtime. {RECOVERY_HINT}");
    let output = temp.path().join("speech.wav");
    let args = generation_args(Path::new(&voice.id), &output, None, Quantization::Standard);
    let mut failure = native_failure;
    for candidate in legacy::candidates(app)
        .into_iter()
        .filter(|candidate| legacy::is_executable_file(&candidate.path))
    {
        native::check_cancel(&cancel)?;
        let result = run_cli(
            &candidate.path,
            &args,
            Some(request.text),
            None,
            &cancel,
            PROCESS_TIMEOUT,
        )
        .await
        .and_then(|_| {
            result_for(
                &output,
                candidate.source,
                None,
                None,
                None,
                Quantization::Standard,
            )
        });
        match result {
            Ok(result) => return Ok(result),
            Err(error) => {
                let _ = std::fs::remove_file(&output);
                if failure.is_none() {
                    failure = Some(error);
                }
            }
        }
    }
    Err(failure.unwrap_or_else(|| anyhow!("No Pocket TTS runtime is available. {RECOVERY_HINT}")))
}

fn result_for(
    path: &Path,
    source: PocketTTSSource,
    artifact: Option<&'static native::Artifact>,
    revision: Option<&str>,
    voice_profile_revision: Option<String>,
    quantization: Quantization,
) -> Result<PocketTTSResult> {
    let (sample_rate, duration_sec) = wav_info(path)?;
    let bytes = std::fs::read(path)?;
    use base64::Engine;
    let audio_data = format!(
        "data:audio/wav;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    );
    Ok(PocketTTSResult {
        audio_data,
        sample_rate,
        duration_sec,
        runtime_source: source,
        runtime_release: if artifact.is_some() {
            &native::RELEASE.release
        } else {
            "legacy"
        },
        artifact_sha256: artifact.map(|entry| entry.executable_sha256.as_str()),
        executable_version: artifact.map(|_| native::RELEASE.executable_version.clone()),
        model_revision: revision.map(str::to_owned),
        voice_profile_revision,
        quantization: artifact.map(|_| quantization),
    })
}

#[tauri::command]
pub async fn pocket_tts_generate(
    app_handle: AppHandle,
    text: String,
    voice: String,
    speed: Option<f64>,
    model: Option<String>,
    quantization: Option<Quantization>,
    threads: Option<usize>,
    request_id: Option<uuid::Uuid>,
) -> std::result::Result<PocketTTSResult, String> {
    // Older clients sent a synthesis speed. Pocket TTS exposes playback speed
    // in the player, so accepting this optional field preserves IPC compatibility.
    let _ = speed;
    generate(
        &app_handle,
        GenerationRequest {
            text: &text,
            voice: &voice,
            model: model.as_deref(),
            quantization: quantization.unwrap_or_default(),
            threads,
            id: request_id.unwrap_or_else(uuid::Uuid::new_v4),
        },
    )
    .await
    .map_err(|error| format!("{error:#}"))
}

#[tauri::command]
pub async fn pocket_tts_cancel_generation(
    app_handle: AppHandle,
    request_id: uuid::Uuid,
) -> std::result::Result<(), String> {
    let state = app_handle.state::<PocketTTSInstallState>();
    if let Some(cancel) = state
        .jobs
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .get(&request_id)
    {
        cancel.cancel();
    }
    Ok(())
}

#[tauri::command]
pub async fn pocket_tts_stop(app_handle: AppHandle) -> std::result::Result<(), String> {
    app_handle.state::<PocketTTSInstallState>().stop_jobs();
    Ok(())
}

#[tauri::command]
pub async fn pocket_tts_cleanup(app_handle: AppHandle) -> std::result::Result<(), String> {
    pocket_tts_stop(app_handle).await
}

pub fn stop_on_exit(app: &AppHandle) {
    if let Some(state) = app.try_state::<PocketTTSInstallState>() {
        state.shutdown.cancel();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fallback_preserves_model_voice_and_quantization() {
        let model = models::model(None).unwrap();
        let alba = models::voice("Alba").unwrap();
        assert!(legacy_compatible(model, alba, Quantization::Standard));
        assert!(!legacy_compatible(model, alba, Quantization::Int8));
        assert!(!legacy_compatible(
            model,
            models::voice("lola").unwrap(),
            Quantization::Standard
        ));
        assert!(!legacy_compatible(
            models::model(Some("dutch")).unwrap(),
            alba,
            Quantization::Standard
        ));
    }

    #[test]
    fn quantization_and_config_reach_only_the_native_cli() {
        let voice = Path::new("alba");
        let output = Path::new("result.wav");
        let native = generation_args(
            voice,
            output,
            Some(Path::new("selected.yaml")),
            Quantization::Int8,
        );
        assert!(native.contains(&"--quantize".into()));
        assert!(native.contains(&"selected.yaml".into()));
        let legacy = generation_args(voice, output, None, Quantization::Standard);
        assert_eq!(
            legacy,
            [
                "generate",
                "--text",
                "-",
                "--voice",
                "alba",
                "--output-path",
                "result.wav"
            ]
        );
    }

    #[test]
    fn wav_duration_excludes_headers_and_rejects_truncation() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("speech.wav");
        let wav = crate::tts::wav::encode_wav_mono_i16(&vec![0.01; 24000], 24000);
        std::fs::write(&path, &wav).unwrap();
        assert_eq!(wav_info(&path).unwrap(), (24000, 1.0));
        std::fs::write(&path, &wav[..wav.len() - 4]).unwrap();
        assert!(wav_info(&path).is_err());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn cancelling_a_cli_process_kills_the_child() {
        let token = CancellationToken::new();
        let cancel = token.clone();
        let started = Instant::now();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(50)).await;
            cancel.cancel();
        });
        let result = run_cli(
            Path::new("/bin/sleep"),
            &["10".into()],
            None,
            None,
            &token,
            Duration::from_secs(15),
        )
        .await;
        assert!(result.unwrap_err().to_string().contains("cancelled"));
        assert!(started.elapsed() < Duration::from_secs(2));
    }
}
