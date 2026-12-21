//! Opt-in managed Vega provisioning. The local model is never downloaded by a ranking request.

use super::*;
use crate::models::hf::downloader::download_file_with_sink;
use serde_json::{json, Value};

pub(super) mod catalog;
use catalog::{Artifact, VEGA_ARTIFACTS, VEGA_REVISION};

const ENDPOINT: &str = "http://127.0.0.1:8001";
const PORT: u16 = 8001;
const ROUTE: &str = "http://127.0.0.1:8001/v1/systemone";

const SERVER_SCRIPT: &str = r#"
import sys
import torch
import uvicorn
from laya.router import Router
from laya.serve import create_app
torch.set_num_threads(4)
device = 'cuda' if torch.cuda.is_available() else 'cpu'
router = Router(vega=sys.argv[1], device=device)
uvicorn.run(create_app(router=router), host='127.0.0.1', port=8001,
            access_log=False, log_level='error', proxy_headers=False)
"#;

struct VegaState {
    runtime: RuntimeState,
    key: Option<String>,
}

fn current() -> &'static Mutex<VegaState> {
    static VEGA_STATE: OnceLock<Mutex<VegaState>> = OnceLock::new();
    VEGA_STATE.get_or_init(|| {
        Mutex::new(VegaState {
            runtime: RuntimeState {
                child: None,
                status: make_status("stopped", None),
            },
            key: None,
        })
    })
}

fn make_status(phase: &str, detail: Option<String>) -> LayaServerStatus {
    let running = phase == "running";
    LayaServerStatus {
        variant: Some(LayaVariant::Vega),
        phase: phase.to_string(),
        running,
        managed: running,
        endpoint: ENDPOINT.to_string(),
        detail,
        device: None,
    }
}

fn publish(app: &AppHandle, phase: &str, detail: Option<String>) -> LayaServerStatus {
    let status = make_status(phase, detail);
    if let Ok(mut state) = current().lock() {
        state.runtime.status = status.clone();
    }
    let _ = app.emit(LAYA_STATUS_EVENT, status.clone());
    status
}

pub(super) fn status() -> LayaServerStatus {
    let Ok(mut state) = current().lock() else {
        return make_status(
            "error",
            Some("Could not read the Vega server status.".into()),
        );
    };
    if state
        .runtime
        .child
        .as_mut()
        .is_some_and(|child| !matches!(child.try_wait(), Ok(None)))
    {
        state.runtime.child = None;
        state.key = None;
        state.runtime.status = make_status("stopped", Some("The Vega process exited.".into()));
    }
    state.runtime.status.clone()
}

pub(crate) fn is_managed_route(url: &str) -> bool {
    url == ROUTE
}

/// Refuse an unrelated process on the reserved port. The credential never goes
/// through the WebView: only the Rust queue dispatch and probe use it.
pub(crate) fn managed_key(url: &str) -> Result<Option<String>> {
    if !is_managed_route(url) {
        return Ok(None);
    }
    if !status().running {
        return Err(PlethoraError::Validation(
            "Start managed Laya Vega before using its endpoint.".into(),
        ));
    }
    current()
        .lock()
        .ok()
        .and_then(|state| state.key.clone())
        .map(Some)
        .ok_or_else(|| {
            PlethoraError::Validation("The local Vega server is no longer running.".into())
        })
}

pub(super) async fn ensure_artifact_files(
    app: &AppHandle,
    root: &Path,
    revision: &str,
    artifacts: &[Artifact],
    name: &str,
    on_progress: impl Fn(&AppHandle, u64) + Copy + Send + Sync,
) -> Result<PathBuf> {
    let app_data = app.path().app_data_dir().map_err(|_| {
        PlethoraError::Internal(format!("Could not find the {name} app data directory."))
    })?;
    tokio::fs::create_dir_all(&app_data).await?;
    let app_data = app_data.canonicalize()?;
    let root = root.join("models").join(revision);
    // Refuse symlinked runtime/model directories before downloads are started.
    let mut checked = app_data.clone();
    for component in ["laya", "server-runtime", "models", revision] {
        checked.push(component);
        if let Ok(info) = tokio::fs::symlink_metadata(&checked).await {
            if !info.file_type().is_dir() {
                return Err(PlethoraError::Validation(format!(
                    "The {name} managed folder is not a regular directory."
                )));
            }
        } else {
            tokio::fs::create_dir(&checked).await?;
        }
    }
    let runtime = runtime_root(app)?.canonicalize()?;
    let model = root.canonicalize()?;
    if !model.starts_with(&runtime) || model == runtime {
        return Err(PlethoraError::Validation(format!(
            "The {name} model directory is outside managed storage."
        )));
    }
    // These are public, pinned artifacts. No Hugging Face bearer token is sent.
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(60))
        .redirect(reqwest::redirect::Policy::custom(|request| {
            let url = request.url();
            let allowed = url.host_str().is_some_and(|host| {
                host == "huggingface.co"
                    || host.ends_with(".huggingface.co")
                    || host.ends_with(".hf.co")
            });
            if url.scheme() == "https" && allowed && request.previous().len() < 8 {
                request.follow()
            } else {
                request.stop()
            }
        }))
        .build()
        .map_err(|_| PlethoraError::Internal("Could not prepare the model downloader.".into()))?;
    let total: u64 = artifacts.iter().map(|file| file.size).sum();
    let mut completed = 0;
    for &Artifact {
        repo,
        revision,
        remote,
        local,
        sha256,
        size,
    } in artifacts
    {
        let destination = model.join(local);
        let parent = destination.parent().expect("catalog paths have a parent");
        if let Ok(info) = tokio::fs::symlink_metadata(parent).await {
            if !info.file_type().is_dir() {
                return Err(PlethoraError::Validation(format!(
                    "The {name} reader folder is not a regular directory."
                )));
            }
        } else {
            tokio::fs::create_dir(parent).await?;
        }
        if !parent.canonicalize()?.starts_with(&model) {
            return Err(PlethoraError::Validation(format!(
                "A {name} file path is outside managed storage."
            )));
        }
        if let Ok(info) = tokio::fs::symlink_metadata(&destination).await {
            if !info.file_type().is_file() {
                return Err(PlethoraError::Validation(
                    "A Vega model file is not a regular file.".into(),
                ));
            }
            if info.len() == size && file_has_digest(&destination, sha256).await {
                completed += size;
                continue;
            }
        }
        let url = format!("https://huggingface.co/{repo}/resolve/{revision}/{remote}");
        let already = completed;
        download_file_with_sink(&client, &url, &destination, Some(sha256), Some(size),
            Box::new(|progress| {
                let percent = (already + progress.received.min(size)) * 100 / total.max(1);
                on_progress(app, percent);
            }), "managed-local-weights", local, None).await.map_err(|_| {
                PlethoraError::Internal(format!("Could not download or verify {remote}. Check your connection and disk space, then retry."))
            })?;
        completed += size;
    }
    Ok(model)
}

async fn ensure_model_files(app: &AppHandle, root: &Path) -> Result<PathBuf> {
    ensure_artifact_files(
        app,
        root,
        VEGA_REVISION,
        VEGA_ARTIFACTS,
        "Vega",
        |app, percent| {
            publish(
                app,
                "preparing-model",
                Some(format!(
                    "Downloading verified Vega and reader weights… {percent}%"
                )),
            );
        },
    )
    .await
}

fn readiness_payload() -> Value {
    json!({"model":"vega","state":{"title":"Synthetic readiness check","excerpts":["A dynamic array doubles its capacity when full."]},
           "questions":{"goal_alignment":{"type":"score","instructions":"Does this describe dynamic arrays?",
             "criteria":["irrelevant","tangential","related","on topic","directly relevant"]}}})
}

fn valid_readiness(value: &Value) -> bool {
    value.pointer("/routing/model").and_then(Value::as_str) == Some("vega")
        && value
            .pointer("/answers/goal_alignment/score")
            .and_then(Value::as_f64)
            .is_some_and(|score| (0.0..=4.0).contains(&score))
}

async fn perform_setup(app: &AppHandle) -> Result<LayaServerStatus> {
    if status().running {
        return Ok(status());
    }
    if std::net::TcpStream::connect_timeout(
        &SocketAddr::from(([127, 0, 0, 1], PORT)),
        Duration::from_millis(250),
    )
    .is_ok()
    {
        return Err(PlethoraError::Validation(
            "Port 8001 is already in use. Close that service before starting managed Vega.".into(),
        ));
    }
    publish(
        app,
        "preparing-model",
        Some("Checking Vega and reader files…".into()),
    );
    let root = runtime_root(app)?;
    let model = ensure_model_files(app, &root).await?;
    publish(
        app,
        "installing-runtime",
        Some("Preparing the isolated Laya runtime…".into()),
    );
    let python = ensure_laya_package(app, &root).await?;
    let key = format!(
        "{}{}",
        uuid::Uuid::new_v4().simple(),
        uuid::Uuid::new_v4().simple()
    );
    let mut cmd = Command::new(python);
    cmd.arg("-I")
        .arg("-c")
        .arg(SERVER_SCRIPT)
        .arg(model)
        .current_dir(&root)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    crate::utils::python_env::sanitize_python_env(cmd.as_std_mut());
    for variable in [
        "HF_TOKEN",
        "HUGGING_FACE_HUB_TOKEN",
        "HUGGINGFACE_HUB_TOKEN",
        "LAYA_JEV_STRICT",
        "LAYA_ROOT_PATH",
        "LAYA_IDLE_UNLOAD_SECONDS",
    ] {
        cmd.env_remove(variable);
    }
    cmd.env("LAYA_API_KEY", &key)
        .env("HF_HOME", root.join("vega-offline-cache"))
        .env("HF_HUB_OFFLINE", "1")
        .env("TRANSFORMERS_OFFLINE", "1")
        .env("HF_HUB_DISABLE_TELEMETRY", "1")
        .env("USE_TF", "0")
        .env("DO_NOT_TRACK", "1");
    publish(
        app,
        "starting",
        Some("Loading Vega and checking a synthetic decision…".into()),
    );
    let mut child = cmd.spawn().map_err(|_| {
        PlethoraError::Internal("Could not start the isolated Vega process.".into())
    })?;
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|_| PlethoraError::Internal("Could not check the local Vega process.".into()))?;
    let deadline = Instant::now() + Duration::from_secs(45);
    loop {
        if child.try_wait()?.is_some() {
            return Err(PlethoraError::Internal(
                "Vega exited before becoming ready. Check available memory and retry setup.".into(),
            ));
        }
        if client
            .get(format!("{ENDPOINT}/health"))
            .send()
            .await
            .is_ok_and(|response| response.status().is_success())
        {
            break;
        }
        if Instant::now() >= deadline {
            return Err(PlethoraError::Internal(
                "The local Vega server did not start in time.".into(),
            ));
        }
        sleep(Duration::from_millis(400)).await;
    }

    let response = client
        .post(ROUTE)
        .bearer_auth(&key)
        .json(&readiness_payload())
        .timeout(Duration::from_secs(600))
        .send()
        .await
        .ok()
        .filter(|response| response.status().is_success());
    let confirmed = match response {
        Some(response) => response
            .json::<Value>()
            .await
            .is_ok_and(|value| valid_readiness(&value)),
        None => false,
    };
    if !confirmed || child.try_wait()?.is_some() {
        return Err(PlethoraError::Internal(
            "The Vega model did not pass its local startup check. No library data was sent.".into(),
        ));
    }
    let ready = make_status(
        "running",
        Some("Vega completed a local test and is ready.".into()),
    );
    {
        let mut state = current()
            .lock()
            .map_err(|_| PlethoraError::Internal("Could not retain the Vega process.".into()))?;
        state.runtime.child = Some(child);
        state.runtime.status = ready.clone();
        state.key = Some(key);
    }
    let _ = app.emit(LAYA_STATUS_EVENT, ready.clone());
    Ok(ready)
}

pub(super) async fn start(app: &AppHandle) -> Result<LayaServerStatus> {
    let result = perform_setup(app).await;
    if let Err(error) = &result {
        publish(app, "error", Some(error.to_string()));
    }
    result
}

pub(super) async fn stop(app: &AppHandle) -> Result<LayaServerStatus> {
    let child = {
        let mut state = current()
            .lock()
            .map_err(|_| PlethoraError::Internal("Could not stop Vega.".into()))?;
        state.key = None;
        state.runtime.child.take()
    };
    if let Some(mut child) = child {
        let _ = child.kill().await;
    }
    Ok(publish(app, "stopped", None))
}

pub(super) fn stop_on_exit() {
    if let Ok(mut state) = current().try_lock() {
        if let Some(child) = state.runtime.child.as_mut() {
            let _ = child.start_kill();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn vega_health_is_not_enough_to_accept_a_server() {
        assert!(!valid_readiness(&json!({"status":"ok"})));
        assert!(!valid_readiness(
            &json!({"routing":{"model":"typed-decisions"}, "answers":{"goal_alignment":{"score":4.0}}})
        ));
        assert!(valid_readiness(
            &json!({"routing":{"model":"vega"}, "answers":{"goal_alignment":{"score":4.0, "abstain":true}}})
        ));
    }

    #[test]
    fn only_the_exact_local_route_is_reserved() {
        assert!(is_managed_route(ROUTE));
        assert!(!is_managed_route("http://127.0.0.1:8000/v1/systemone"));
        assert!(!is_managed_route("https://example.test/v1/systemone"));
    }
}
