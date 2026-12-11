//! AppImage dictation: a single locally owned capture, bounded raw samples,
//! then the packaged Whisper CLI over pipes. No audio or transcript files.
#![cfg(target_os = "linux")]

use serde::{Deserialize, Serialize};
use std::{
    os::unix::fs::{FileTypeExt, PermissionsExt},
    path::{Path, PathBuf},
    process::Stdio,
    sync::Mutex,
    time::Duration,
};
use tauri::{AppHandle, Manager};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    process::{Child, Command},
    sync::{oneshot, watch},
};

const RATE: usize = 16_000;
const CAPTURE_SECS: u64 = 60;
const MAX_PCM: usize = RATE * 2 * CAPTURE_SECS as usize;
const MAX_TRANSCRIPT: usize = 16_384;
const DECODE_TIMEOUT: Duration = Duration::from_secs(115);
type Audio = Result<Vec<u8>, &'static str>;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    session_id: String,
    locale: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Capability {
    platform: &'static str,
    available: bool,
    locale: String,
    processing: &'static str,
    microphone_permission: &'static str,
    reason: Option<&'static str>,
}

#[derive(Serialize)]
pub struct Transcript {
    text: String,
}

#[derive(PartialEq, Eq, Clone, Copy)]
enum Phase {
    Capture,
    Stop,
    Cancel,
}

struct Runtime {
    capture: PathBuf,
    whisper: PathBuf,
    model: PathBuf,
    lang: String,
}

struct Session {
    id: String,
    runtime: Runtime,
    phase: watch::Sender<Phase>,
    audio: Option<oneshot::Receiver<Audio>>,
}

static SESSION: Mutex<Option<Session>> = Mutex::new(None);

fn native_locale(locale: &str) -> Result<String, &'static str> {
    let tag = locale.split(['-', '_']).next().unwrap_or_default();
    if !(2..=3).contains(&tag.len()) || !tag.bytes().all(|ch| ch.is_ascii_alphabetic()) {
        return Err("Choose a supported language for local dictation.");
    }
    Ok(tag.to_ascii_lowercase())
}

fn valid_session(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 96
        && id
            .bytes()
            .all(|ch| ch.is_ascii_alphanumeric() || b":_-".contains(&ch))
}

fn model_at(dir: &Path, lang: &str) -> Option<PathBuf> {
    // These sizes are the installed profiles in ModelManager. Excluding partial
    // downloads is cheap; verification of downloads remains with that manager.
    let models = [
        ("ggml-distil-small.en.bin", 336191657, true),
        ("ggml-base.bin", 147951465, false),
        ("ggml-small.bin", 487601967, false),
    ];
    models.into_iter().find_map(|(name, len, english)| {
        let path = dir.join(name);
        if (english && lang != "en")
            || !path.metadata().is_ok_and(|m| m.is_file() && m.len() == len)
        {
            return None;
        }
        Some(path)
    })
}

fn is_executable(path: &Path) -> bool {
    path.metadata()
        .is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0 && m.len() > 0)
}

fn resolve_whisper(app: &AppHandle) -> Option<PathBuf> {
    // Bundled externalBin lives beside the installed binary. Never pick a
    // developer checkout path over the AppImage's packaged executable.
    let name = format!("whisper-{}", env!("TAURI_TARGET_TRIPLE"));
    let sibling = std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(|dir| dir.join("whisper")));
    let resources = app
        .path()
        .resource_dir()
        .ok()
        .map(|dir| dir.join("bin").join(&name));
    let dev = if cfg!(debug_assertions) {
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("bin").join(name))
    } else {
        None
    };
    [sibling, resources, dev]
        .into_iter()
        .flatten()
        .find(|p| is_executable(p))
}

fn resolve(app: &AppHandle, locale: &str) -> Result<Runtime, &'static str> {
    let lang = native_locale(locale)?;
    let capture = [
        "/usr/bin/pw-record",
        "/bin/pw-record",
        "/run/current-system/sw/bin/pw-record",
    ]
    .into_iter()
    .map(PathBuf::from)
    .find(|p| is_executable(p))
    .ok_or("Local dictation needs the Linux PipeWire capture utility (pw-record).")?;
    let socket = std::env::var_os("XDG_RUNTIME_DIR")
        .map(PathBuf::from)
        .map(|dir| dir.join("pipewire-0"))
        .and_then(|path| path.metadata().ok());
    if !socket.is_some_and(|meta| meta.file_type().is_socket()) {
        return Err("Local dictation needs a running PipeWire audio session.");
    }
    let whisper = resolve_whisper(app).ok_or("This build is missing its local Whisper runtime.")?;
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|_| "Plethora's local model directory is unavailable.")?;
    let model = model_at(&dir.join("models").join("whisper"), &lang).ok_or(
        "Install a compatible Whisper model in Settings → Audio Transcription. English Fast works for English; choose Multilingual Fast or Balanced for other languages.",
    )?;
    Ok(Runtime {
        capture,
        whisper,
        model,
        lang,
    })
}

// Paths and arguments are application-owned. If the app dies before its Tokio
// wait can reap a helper, Linux kills that helper as soon as its parent dies.
fn owned_command(path: &Path) -> Command {
    let mut command = Command::new(path);
    command.kill_on_drop(true);
    let parent = unsafe { libc::getpid() };
    // Only async-signal-safe syscalls run between fork and exec.
    unsafe {
        command.pre_exec(move || {
            if libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL, 0, 0, 0) == -1 {
                return Err(std::io::Error::last_os_error());
            }
            if libc::getppid() != parent {
                return Err(std::io::Error::from_raw_os_error(libc::ECHILD));
            }
            Ok(())
        });
    }
    command
}

fn capture_command(path: &Path) -> Command {
    let mut command = owned_command(path);
    // AppImage's bundled codec libraries are for the app, not the host helper.
    for var in [
        "LD_LIBRARY_PATH",
        "LD_PRELOAD",
        "PIPEWIRE_REMOTE",
        "PIPEWIRE_MODULE_DIR",
        "SPA_PLUGIN_DIR",
        "GST_PLUGIN_PATH",
        "GST_PLUGIN_SYSTEM_PATH",
        "GST_REGISTRY",
    ] {
        command.env_remove(var);
    }
    command
        .args([
            "--media-category",
            "Capture",
            "--media-role",
            "Communication",
            "--raw",
            "--rate",
            "16000",
            "--channels",
            "1",
            "--format",
            "s16",
            "-",
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    command
}

fn wave_header(size: usize) -> [u8; 44] {
    let mut header = [0; 44];
    header[..4].copy_from_slice(b"RIFF");
    header[4..8].copy_from_slice(&((size + 36) as u32).to_le_bytes());
    header[8..16].copy_from_slice(b"WAVEfmt ");
    header[16..20].copy_from_slice(&16u32.to_le_bytes());
    header[20..22].copy_from_slice(&1u16.to_le_bytes()); // PCM
    header[22..24].copy_from_slice(&1u16.to_le_bytes()); // mono
    header[24..28].copy_from_slice(&(RATE as u32).to_le_bytes());
    header[28..32].copy_from_slice(&((RATE * 2) as u32).to_le_bytes());
    header[32..34].copy_from_slice(&2u16.to_le_bytes()); // block align
    header[34..36].copy_from_slice(&16u16.to_le_bytes());
    header[36..40].copy_from_slice(b"data");
    header[40..44].copy_from_slice(&(size as u32).to_le_bytes());
    header
}

fn has_speech(pcm: &[u8]) -> bool {
    if pcm.len() < RATE / 2 {
        return false;
    } // 250ms minimum
    pcm.chunks_exact(2)
        .filter(|s| i16::from_le_bytes([s[0], s[1]]).unsigned_abs() >= 64)
        .take(RATE / 100)
        .count()
        == RATE / 100
}

async fn stop_process(child: &mut Child) {
    let _ = child.start_kill();
    let _ = child.wait().await;
}

async fn capture(mut child: Child, mut phase: watch::Receiver<Phase>) -> Audio {
    let mut stdout = child
        .stdout
        .take()
        .ok_or("Could not open the microphone capture pipe.")?;
    let mut buf = [0u8; 4096];
    let mut pcm = Vec::new();
    let timer = tokio::time::sleep(Duration::from_secs(CAPTURE_SECS));
    tokio::pin!(timer);
    let mut ended_early = false;
    while pcm.len() < MAX_PCM {
        if *phase.borrow() != Phase::Capture {
            break;
        }
        tokio::select! {
            biased;
            _ = phase.changed() => break,
            _ = &mut timer => break,
            part = stdout.read(&mut buf) => match part {
                Ok(0) | Err(_) => { ended_early = true; break; }
                Ok(n) => pcm.extend_from_slice(&buf[..n.min(MAX_PCM-pcm.len())]),
            },
        }
    }
    stop_process(&mut child).await;
    if *phase.borrow() == Phase::Cancel {
        return Err("Dictation was cancelled.");
    }
    pcm.truncate(pcm.len() & !1);
    if ended_early && pcm.is_empty() {
        return Err("PipeWire did not deliver microphone audio. Check the default input and microphone access.");
    }
    if !has_speech(&pcm) {
        return Err("No speech detected. Check your microphone and try again.");
    }
    Ok(pcm)
}

async fn cancelled(phase: &mut watch::Receiver<Phase>) {
    while *phase.borrow_and_update() != Phase::Cancel {
        if phase.changed().await.is_err() {
            break;
        }
    }
}

async fn transcribe(
    runtime: Runtime,
    pcm: Vec<u8>,
    mut phase: watch::Receiver<Phase>,
) -> Result<Transcript, &'static str> {
    if *phase.borrow() == Phase::Cancel {
        return Err("Dictation was cancelled.");
    }
    let mut command = owned_command(&runtime.whisper);
    // Use CPU only, two threads, no timestamps. The CLI accepts a WAV stream
    // on stdin ('-'); capture and interpretation leave no audio files.
    command
        .arg("-m")
        .arg(&runtime.model)
        .args([
            "-f",
            "-",
            "--no-gpu",
            "--threads",
            "2",
            "--no-timestamps",
            "--output-txt",
            "--output-file",
            "-",
            "--suppress-nst",
            "-l",
            &runtime.lang,
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    let mut child = command
        .spawn()
        .map_err(|_| "Could not start the local Whisper runtime.")?;
    let mut stdin = child
        .stdin
        .take()
        .ok_or("Could not open the Whisper audio pipe.")?;
    let mut stdout = child
        .stdout
        .take()
        .ok_or("Could not read the Whisper transcript pipe.")?;
    let input = async move {
        stdin.write_all(&wave_header(pcm.len())).await?;
        stdin.write_all(&pcm).await?;
        stdin.shutdown().await
    };
    let output = async {
        let mut bytes = Vec::new();
        (&mut stdout)
            .take(MAX_TRANSCRIPT as u64 + 1)
            .read_to_end(&mut bytes)
            .await?;
        Ok::<_, std::io::Error>(bytes)
    };
    let run = async {
        let (_, bytes) = tokio::try_join!(input, output)
            .map_err(|_| "Local Whisper could not read the audio or return a transcript.")?;
        if bytes.len() > MAX_TRANSCRIPT {
            return Err("Local Whisper returned too much text.");
        }
        let status = child
            .wait()
            .await
            .map_err(|_| "Could not finish local dictation.")?;
        if !status.success() {
            return Err("Local Whisper failed. Check that the selected language and installed model are supported.");
        }
        let text = String::from_utf8_lossy(&bytes)
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        if text.is_empty() {
            return Err("No speech detected. Check your microphone and try again.");
        }
        Ok(Transcript { text })
    };
    let result = tokio::select! {
        biased;
        _ = cancelled(&mut phase) => Err("Dictation was cancelled."),
        _ = tokio::time::sleep(DECODE_TIMEOUT) => Err("Local speech recognition timed out. Try a shorter clip."),
        result = run => result,
    };
    if result.is_err() {
        stop_process(&mut child).await;
    }
    result
}

fn clear(id: &str) {
    if let Ok(mut state) = SESSION.lock() {
        if state.as_ref().is_some_and(|s| s.id == id) {
            *state = None;
        }
    }
}

pub(crate) fn stop_on_exit() {
    if let Ok(state) = SESSION.lock() {
        if let Some(active) = state.as_ref() {
            active.phase.send_replace(Phase::Cancel);
        }
    }
}

#[tauri::command]
pub fn linux_dictation_status(app: AppHandle, locale: String) -> Capability {
    let resolved = resolve(&app, &locale);
    Capability {
        platform: "linux",
        available: resolved.is_ok(),
        locale,
        processing: "on-device",
        microphone_permission: "unknown",
        reason: resolved.err(),
    }
}

#[tauri::command]
pub async fn linux_dictation_start(
    app: AppHandle,
    window: tauri::WebviewWindow,
    request: Request,
) -> Result<(), &'static str> {
    if window.label() != "main" {
        return Err("Dictation is only available in Plethora’s main window.");
    }
    if !valid_session(&request.session_id) {
        return Err("Invalid dictation session.");
    }
    let runtime = resolve(&app, request.locale.as_deref().unwrap_or("en"))?;
    let (phase, rx) = watch::channel(Phase::Capture);
    let (send, audio) = oneshot::channel();
    let child = {
        let mut state = SESSION
            .lock()
            .map_err(|_| "Could not start local dictation.")?;
        if state.is_some() {
            return Err("Another dictation session is active.");
        }
        let child = capture_command(&runtime.capture)
            .spawn()
            .map_err(|_| "Could not start PipeWire microphone capture.")?;
        *state = Some(Session {
            id: request.session_id.clone(),
            runtime,
            phase,
            audio: Some(audio),
        });
        child
    };
    tokio::spawn(async move {
        let _ = send.send(capture(child, rx).await);
    });
    let id = request.session_id;
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(CAPTURE_SECS + 15)).await;
        if let Ok(mut state) = SESSION.lock() {
            if state
                .as_ref()
                .is_some_and(|s| s.id == id && s.audio.is_some())
            {
                if let Some(s) = state.take() {
                    s.phase.send_replace(Phase::Cancel);
                }
            }
        }
    });
    Ok(())
}

#[tauri::command]
pub async fn linux_dictation_stop(session_id: String) -> Result<Transcript, &'static str> {
    let (audio, phase, runtime) = {
        let mut state = SESSION
            .lock()
            .map_err(|_| "Could not stop local dictation.")?;
        let s = state
            .as_mut()
            .filter(|s| s.id == session_id)
            .ok_or("Dictation was cancelled.")?;
        let audio = s.audio.take().ok_or("Dictation is already stopping.")?;
        s.phase.send_replace(Phase::Stop);
        let runtime = Runtime {
            capture: s.runtime.capture.clone(),
            whisper: s.runtime.whisper.clone(),
            model: s.runtime.model.clone(),
            lang: s.runtime.lang.clone(),
        };
        (audio, s.phase.subscribe(), runtime)
    };
    let result = match audio.await {
        Ok(Ok(pcm)) => transcribe(runtime, pcm, phase).await,
        Ok(Err(err)) => Err(err),
        Err(_) => Err("The microphone capture stopped before it could return audio."),
    };
    clear(&session_id);
    result
}

#[tauri::command]
pub async fn linux_dictation_cancel(session_id: String) {
    let audio = {
        let Ok(mut state) = SESSION.lock() else {
            return;
        };
        let Some(s) = state.as_mut().filter(|s| s.id == session_id) else {
            return;
        };
        s.phase.send_replace(Phase::Cancel);
        s.audio.take()
    };
    if let Some(audio) = audio {
        let _ = tokio::time::timeout(Duration::from_secs(4), audio).await;
        clear(&session_id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn locale_and_session_inputs_are_bounded() {
        assert_eq!(native_locale("EN-US"), Ok("en".into()));
        assert_eq!(native_locale("pt_BR"), Ok("pt".into()));
        assert!(native_locale("../whisper").is_err());
        assert!(!valid_session("../secret"));
        assert!(!valid_session(&"a".repeat(97)));
        assert!(valid_session("interaction:good:2"));
    }

    #[test]
    fn model_selection_is_language_aware_and_rejects_partial_downloads() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("ggml-distil-small.en.bin");
        let file = std::fs::File::create(&p).unwrap();
        file.set_len(500).unwrap();
        assert_eq!(model_at(dir.path(), "en"), None);
        file.set_len(336191657).unwrap();
        assert_eq!(model_at(dir.path(), "en"), Some(p));
        assert_eq!(model_at(dir.path(), "de"), None);
        let p = dir.path().join("ggml-base.bin");
        std::fs::File::create(&p)
            .unwrap()
            .set_len(147951465)
            .unwrap();
        assert_eq!(model_at(dir.path(), "de"), Some(p));
    }

    #[test]
    fn canonical_wave_has_bounded_mono_pcm_and_rejects_silence() {
        let header = wave_header(MAX_PCM);
        assert_eq!(&header[..4], b"RIFF");
        assert_eq!(
            u32::from_le_bytes(header[24..28].try_into().unwrap()),
            16000
        );
        assert_eq!(
            u32::from_le_bytes(header[40..44].try_into().unwrap()),
            1_920_000
        );
        assert!(!has_speech(&vec![0; MAX_PCM]));
        assert!(has_speech(&vec![1; RATE / 2]));
    }
}
