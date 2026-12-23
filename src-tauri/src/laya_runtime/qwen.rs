//! Managed Qwen: private, bounded local relevance scoring. Never downloaded on a queue refresh.
use super::*;
use serde_json::{json, Value};
use vega::catalog::Artifact;

mod catalog;
use catalog::{QWEN_ARTIFACTS, QWEN_REVISION};

pub(crate) const ENDPOINT: &str = "http://127.0.0.1:8002";
const ROUTE: &str = "http://127.0.0.1:8002/v1/systemone";
const SERVER: &str = include_str!("qwen/server.py");
const CPU_LIMIT: usize = 8;
const GPU_LIMIT: usize = 20;

struct QwenState {
    runtime: RuntimeState,
    key: Option<String>,
}

fn state() -> &'static Mutex<QwenState> {
    static STATE: OnceLock<Mutex<QwenState>> = OnceLock::new();
    STATE.get_or_init(|| {
        Mutex::new(QwenState {
            runtime: RuntimeState {
                child: None,
                status: make_status("stopped", None, None),
            },
            key: None,
        })
    })
}

fn make_status(
    phase: &str,
    detail: Option<String>,
    device: Option<ComputeDevice>,
) -> LayaServerStatus {
    let running = phase == "running";
    LayaServerStatus {
        variant: Some(LayaVariant::Qwen),
        phase: phase.into(),
        running,
        managed: running,
        endpoint: ENDPOINT.into(),
        detail,
        device,
    }
}

fn publish(app: &AppHandle, phase: &str, detail: Option<String>) -> LayaServerStatus {
    let status = make_status(phase, detail, None);
    if let Ok(mut current) = state().lock() {
        current.runtime.status = status.clone();
    }
    let _ = app.emit(LAYA_STATUS_EVENT, &status);
    status
}

pub(super) fn status() -> LayaServerStatus {
    let Ok(mut current) = state().lock() else {
        return make_status(
            "error",
            Some("Could not read the Qwen runtime status.".into()),
            None,
        );
    };
    if current
        .runtime
        .child
        .as_mut()
        .is_some_and(|child| !matches!(child.try_wait(), Ok(None)))
    {
        current.runtime.child = None;
        current.key = None;
        current.runtime.status =
            make_status("stopped", Some("The Qwen process exited.".into()), None);
    }
    current.runtime.status.clone()
}

pub(crate) fn is_managed_route(url: &str) -> bool {
    url == ROUTE
}

pub(crate) fn candidate_limit() -> Option<usize> {
    match status().device {
        Some(ComputeDevice::Gpu) => Some(GPU_LIMIT),
        Some(ComputeDevice::Cpu) => Some(CPU_LIMIT),
        None => None,
    }
}

fn local_client() -> reqwest::ClientBuilder {
    reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
}

fn parse_scores(value: Value, count: usize) -> Option<Vec<f64>> {
    let rows = value.get("scores")?.as_array()?;
    if count == 0 || count != rows.len() {
        return None;
    }
    rows.iter()
        .map(|row| row.as_f64().filter(|s| (0.0..=1.0).contains(s)))
        .collect()
}

pub(crate) async fn rerank(goal: &str, documents: &[String]) -> Option<Vec<f64>> {
    let limit = candidate_limit()?;
    if documents.is_empty() || documents.len() > limit {
        tracing::warn!(
            "Qwen rerank skipped: doc count {} outside 1..={}",
            documents.len(),
            limit
        );
        return None;
    }
    // Only one active batch per app. The worker also independently rejects
    // overlaps, including after cancellations on the Rust side.
    static CALL: TokioMutex<()> = TokioMutex::const_new(());
    let Ok(_guard) = CALL.try_lock() else {
        tracing::debug!("Qwen rerank skipped: another rerank call is in flight");
        return None;
    };
    let key = state().lock().ok()?.key.clone()?;
    let client = local_client()
        .timeout(Duration::from_secs(30))
        .build()
        .ok()?;
    let response = match client
        .post(format!("{ENDPOINT}/v1/rerank"))
        .bearer_auth(key)
        .json(&json!({"goal":goal,"documents":documents}))
        .send()
        .await
    {
        Ok(r) => r,
        Err(err) => {
            tracing::warn!("Qwen rerank request failed: {err}");
            return None;
        }
    };
    let status = response.status();
    if !status.is_success() || response.content_length().unwrap_or(8193) > 8192 {
        tracing::warn!(
            "Qwen rerank returned HTTP {} (content_length={:?}, goal_len={}, docs={})",
            status,
            response.content_length(),
            goal.chars().count(),
            documents.len()
        );
        return None;
    }
    parse_scores(response.json::<Value>().await.ok()?, documents.len())
}

fn checked_device(body: &Value) -> Option<ComputeDevice> {
    if body.get("model")?.as_str()? != "qwen" || body.get("ready")?.as_bool()? != true {
        return None;
    }
    match body.get("device")?.as_str()? {
        "gpu" => Some(ComputeDevice::Gpu),
        "cpu" => Some(ComputeDevice::Cpu),
        _ => None,
    }
}

async fn setup(app: &AppHandle) -> Result<LayaServerStatus> {
    if status().running {
        return Ok(status());
    }
    if std::net::TcpStream::connect_timeout(
        &SocketAddr::from(([127, 0, 0, 1], 8002)),
        Duration::from_millis(250),
    )
    .is_ok()
    {
        return Err(PlethoraError::Validation(
            "Port 8002 is already in use. Free that port before starting Qwen.".into(),
        ));
    }
    let root = runtime_root(app)?;
    publish(
        app,
        "preparing-model",
        Some("Checking verified Qwen model files…".into()),
    );
    let model = vega::ensure_artifact_files(
        app,
        &root,
        QWEN_REVISION,
        QWEN_ARTIFACTS,
        "Qwen",
        |app, percent| {
            publish(
                app,
                "preparing-model",
                Some(format!("Downloading verified Qwen weights… {percent}%")),
            );
        },
    )
    .await?;
    publish(
        app,
        "installing-runtime",
        Some("Preparing the isolated local model runtime…".into()),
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
        .arg(SERVER)
        .arg(model)
        .current_dir(&root)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    crate::utils::python_env::sanitize_python_env(cmd.as_std_mut());
    for token in [
        "HF_TOKEN",
        "HUGGING_FACE_HUB_TOKEN",
        "HUGGINGFACE_HUB_TOKEN",
    ] {
        cmd.env_remove(token);
    }
    cmd.env("PLETHORA_QWEN_KEY", &key)
        .env("HF_HOME", root.join("qwen-offline-cache"))
        .env("HF_HUB_OFFLINE", "1")
        .env("TRANSFORMERS_OFFLINE", "1")
        .env("HF_HUB_DISABLE_TELEMETRY", "1")
        .env("TOKENIZERS_PARALLELISM", "false")
        .env("USE_TF", "0")
        .env("DO_NOT_TRACK", "1");
    publish(
        app,
        "starting",
        Some("Loading Qwen and testing GPU or CPU inference…".into()),
    );
    let mut child = cmd
        .spawn()
        .map_err(|_| PlethoraError::Internal("Could not start the local Qwen process.".into()))?;
    let client = local_client()
        .timeout(Duration::from_secs(2))
        .build()
        .map_err(|_| PlethoraError::Internal("Could not check local Qwen readiness.".into()))?;
    let deadline = Instant::now() + Duration::from_secs(90);
    let device = loop {
        if child.try_wait()?.is_some() {
            return Err(PlethoraError::Internal("Qwen exited before real inference was ready. Check available memory and retry setup.".into()));
        }
        if let Ok(reply) = client
            .get(format!("{ENDPOINT}/health"))
            .bearer_auth(&key)
            .send()
            .await
        {
            if reply.status().is_success() {
                if let Ok(body) = reply.json::<Value>().await {
                    if let Some(device) = checked_device(&body) {
                        break device;
                    }
                }
            }
        }
        if Instant::now() >= deadline {
            return Err(PlethoraError::Internal(
                "Qwen did not finish its startup inference test in time.".into(),
            ));
        }
        sleep(Duration::from_millis(400)).await;
    };
    let ready = make_status("running", None, Some(device));
    {
        let mut current = state()
            .lock()
            .map_err(|_| PlethoraError::Internal("Could not retain the Qwen process.".into()))?;
        current.runtime.child = Some(child);
        current.runtime.status = ready.clone();
        current.key = Some(key);
    }
    let _ = app.emit(LAYA_STATUS_EVENT, &ready);
    Ok(ready)
}

pub(super) async fn start(app: &AppHandle) -> Result<LayaServerStatus> {
    let result = setup(app).await;
    if let Err(error) = &result {
        publish(app, "error", Some(error.to_string()));
    }
    result
}

pub(super) async fn stop(app: &AppHandle) -> Result<LayaServerStatus> {
    let child = {
        let mut current = state()
            .lock()
            .map_err(|_| PlethoraError::Internal("Could not stop Qwen.".into()))?;
        current.key = None;
        current.runtime.child.take()
    };
    if let Some(mut child) = child {
        let _ = child.kill().await;
    }
    Ok(publish(app, "stopped", None))
}

pub(super) fn stop_on_exit() {
    if let Ok(mut current) = state().try_lock() {
        if let Some(child) = current.runtime.child.as_mut() {
            let _ = child.start_kill();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn qwen_accepts_only_one_valid_unit_score_per_candidate() {
        assert_eq!(
            parse_scores(json!({"scores":[0.0,1.0]}), 2),
            Some(vec![0.0, 1.0])
        );
        assert_eq!(parse_scores(json!({"scores":[1.0]}), 2), None);
        assert_eq!(parse_scores(json!({"scores":[-0.01,1.0]}), 2), None);
        assert_eq!(parse_scores(json!({"scores":[null,1.0]}), 2), None);
    }

    #[test]
    fn qwen_health_requires_the_checked_device() {
        assert_eq!(
            checked_device(&json!({"ready":true,"model":"qwen","device":"cpu"})),
            Some(ComputeDevice::Cpu)
        );
        assert_eq!(
            checked_device(&json!({"ready":true,"model":"qwen","device":"gpu"})),
            Some(ComputeDevice::Gpu)
        );
        assert_eq!(
            checked_device(&json!({"ready":true,"model":"vega","device":"cpu"})),
            None
        );
        assert_eq!(checked_device(&json!({"ready":true,"model":"qwen"})), None);
    }
}
