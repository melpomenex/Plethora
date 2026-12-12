//! Official Copilot CLI SDK stdio transport. Credentials never enter Plethora's webview.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    env,
    path::{Path, PathBuf},
    process::Stdio,
    sync::Mutex,
    time::Duration,
};
use tauri::Manager;
use tokio::{
    io::{AsyncRead, AsyncReadExt, AsyncWriteExt},
    process::{Child, ChildStdin, ChildStdout, Command},
    sync::oneshot,
};

const MAX_FRAME: usize = 2 * 1024 * 1024;
const MAX_INPUT: usize = 192 * 1024;
const AUTH_TIMEOUT: Duration = Duration::from_secs(180);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(90);
type Error = &'static str;
type ActiveRun = (String, Option<oneshot::Sender<()>>);
static ACTIVE: Mutex<Option<ActiveRun>> = Mutex::new(None);
static AUTH: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

struct ActiveGuard;
impl Drop for ActiveGuard {
    fn drop(&mut self) {
        if let Ok(mut run) = ACTIVE.lock() {
            *run = None;
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    preview_enabled: bool,
    available: bool,
    connected: bool,
    account_label: Option<String>,
}

#[derive(Serialize)]
pub struct Model {
    id: String,
    name: String,
}

#[derive(Deserialize)]
pub struct Message {
    role: String,
    content: String,
}

#[derive(Serialize)]
pub struct Completion {
    text: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Disconnect {
    remote_revoked: bool,
}

struct Profile {
    cli: PathBuf,
    profile_dir: PathBuf,
}

fn preview_enabled() -> bool {
    // The official CLI can fall back to a plaintext local credential file.
    // Keep this provider developer-only until its credential-store guarantees
    // and the packaged application's IPC access have both been qualified.
    cfg!(any(target_os = "linux", target_os = "macos"))
        && env::var_os("PLETHORA_COPILOT_PLAN_PREVIEW").is_some_and(|value| value == "1")
}

fn official_cli() -> Option<PathBuf> {
    if !preview_enabled() {
        return None;
    }
    let home = dirs::home_dir()?;
    // Deliberately avoid project executables and mise shims (which can load project config).
    [
        home.join(".local/bin/copilot"),
        home.join(".local/share/mise/installs/copilot/latest/copilot"),
        home.join(".local/share/mise/installs/copilot/latest/bin/copilot"),
        PathBuf::from("/opt/homebrew/bin/copilot"),
        PathBuf::from("/usr/local/bin/copilot"),
        PathBuf::from("/usr/bin/copilot"),
    ]
    .into_iter()
    .filter_map(|path| path.canonicalize().ok())
    .find(|path| path.is_file())
}

fn profile(app: &tauri::AppHandle) -> Result<Profile, Error> {
    if !preview_enabled() {
        return Err("preview_disabled");
    }
    let cli = official_cli().ok_or("cli_unavailable")?;
    let profile_dir = app
        .path()
        .app_local_data_dir()
        .map_err(|_| "profile")?
        .join("copilot-plan");
    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder.create(&profile_dir).map_err(|_| "profile")?;
    Ok(Profile { cli, profile_dir })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProfileCredentialPolicy {
    #[serde(default)]
    store_token_plaintext: bool,
}

fn ensure_no_plaintext_opt_in(profile_dir: &Path) -> Result<(), Error> {
    use std::io::Read;
    // Only consult the application-owned dedicated profile. Deserialize just
    // the documented preference, never credentials or another CLI profile.
    for filename in ["settings.json", "config.json"] {
        let candidate = profile_dir.join(filename);
        let metadata = match std::fs::symlink_metadata(&candidate) {
            Ok(metadata) => metadata,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            Err(_) => return Err("profile"),
        };
        // Do not traverse a redirected settings file or parse arbitrary input.
        const CONFIG_LIMIT: u64 = 256 * 1024;
        if !metadata.file_type().is_file() || metadata.len() > CONFIG_LIMIT {
            return Err("profile");
        }
        let mut bytes = Vec::new();
        std::fs::File::open(&candidate)
            .map_err(|_| "profile")?
            .take(CONFIG_LIMIT + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "profile")?;
        if bytes.len() as u64 > CONFIG_LIMIT {
            return Err("profile");
        }
        let policy: ProfileCredentialPolicy =
            serde_json::from_slice(&bytes).map_err(|_| "profile")?;
        if policy.store_token_plaintext {
            return Err("plaintext_storage_disabled");
        }
    }
    Ok(())
}

fn command(profile: &Profile, work: &Path) -> Result<Command, Error> {
    ensure_no_plaintext_opt_in(&profile.profile_dir)?;
    let mut cmd = Command::new(&profile.cli);
    cmd.env_clear();
    // Leave the OS session usable for browser and keyring access, not account/API
    // tokens, custom providers, shell startup, proxy overrides, or tool settings.
    for key in [
        "HOME",
        "USER",
        "LOGNAME",
        "LANG",
        "LC_ALL",
        "DISPLAY",
        "WAYLAND_DISPLAY",
        "XDG_RUNTIME_DIR",
        "DBUS_SESSION_BUS_ADDRESS",
    ] {
        if let Some(value) = env::var_os(key) {
            cmd.env(key, value);
        }
    }
    cmd.env("PATH", "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin");
    cmd.env("COPILOT_HOME", &profile.profile_dir)
        .env("COPILOT_DISABLE_LOGIN_SHELL_ENV", "true")
        .env("COPILOT_PLUGIN_DIR_ONLY", "true")
        .env("COPILOT_MCP_TOOL_CACHE", "false")
        .env("COPILOT_AUTO_UPDATE", "false")
        .env("USE_TGREP", "false")
        .env("DO_NOT_TRACK", "1")
        .current_dir(work)
        .kill_on_drop(true)
        .stderr(Stdio::null());
    Ok(cmd)
}

/// The official CLI's SDK server uses JSON-RPC/LSP framing, not stdout scraping.
async fn read_frame(reader: &mut (impl AsyncRead + Unpin)) -> Result<Value, Error> {
    let mut headers = Vec::new();
    while !headers.ends_with(b"\r\n\r\n") {
        if headers.len() >= 256 {
            return Err("protocol");
        }
        headers.push(reader.read_u8().await.map_err(|_| "cli_closed")?);
    }
    let header = std::str::from_utf8(&headers).map_err(|_| "protocol")?;
    let length = header
        .lines()
        .find_map(|line| {
            let (key, value) = line.split_once(':')?;
            key.eq_ignore_ascii_case("Content-Length")
                .then(|| value.trim().parse::<usize>().ok())
                .flatten()
        })
        .filter(|n| (1..=MAX_FRAME).contains(n))
        .ok_or("protocol")?;
    let mut bytes = vec![0; length];
    reader
        .read_exact(&mut bytes)
        .await
        .map_err(|_| "cli_closed")?;
    serde_json::from_slice(&bytes).map_err(|_| "protocol")
}

struct Rpc {
    _child: Child,
    input: ChildStdin,
    output: ChildStdout,
    id: u64,
    events: Vec<Value>,
}

impl Rpc {
    async fn start(profile: &Profile, work: &Path) -> Result<Self, Error> {
        let mut child = command(profile, work)?
            .args([
                "--headless",
                "--stdio",
                "--no-auto-update",
                "--disable-builtin-mcps",
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .map_err(|_| "cli_unavailable")?;
        let mut rpc = Self {
            input: child.stdin.take().ok_or("protocol")?,
            output: child.stdout.take().ok_or("protocol")?,
            _child: child,
            id: 0,
            events: Vec::new(),
        };
        let result = rpc.call("ping", json!({})).await?;
        // Unknown SDK versions may interpret isolation options differently.
        if result.get("protocolVersion").and_then(Value::as_u64) != Some(4) {
            return Err("unsupported_cli");
        }
        Ok(rpc)
    }

    async fn send(&mut self, value: Value) -> Result<(), Error> {
        let bytes = serde_json::to_vec(&value).map_err(|_| "protocol")?;
        if bytes.len() > MAX_FRAME {
            return Err("request_too_large");
        }
        self.input
            .write_all(format!("Content-Length: {}\r\n\r\n", bytes.len()).as_bytes())
            .await
            .map_err(|_| "cli_closed")?;
        self.input
            .write_all(&bytes)
            .await
            .map_err(|_| "cli_closed")?;
        self.input.flush().await.map_err(|_| "cli_closed")
    }

    async fn read(&mut self) -> Result<Value, Error> {
        let msg = read_frame(&mut self.output).await?;
        // Never service callbacks from the agent: no input, shell, file or
        // permission access. Unknown callbacks are also denied.
        if msg.get("id").is_some() && msg.get("method").is_some() {
            self.send(json!({"jsonrpc":"2.0", "id":msg["id"], "error":{"code":-32601,"message":"Callback disabled"}})).await?;
        }
        Ok(msg)
    }

    async fn call(&mut self, method: &str, params: Value) -> Result<Value, Error> {
        self.id += 1;
        let id = self.id;
        self.send(json!({"jsonrpc":"2.0","id":id,"method":method,"params":params}))
            .await?;
        loop {
            let msg = self.read().await?;
            if msg["id"].as_u64() == Some(id) && msg.get("method").is_none() {
                return msg.get("result").cloned().ok_or("copilot_request");
            }
            if msg["method"] == "session.event"
                && matches!(
                    msg["params"]["event"]["type"].as_str(),
                    Some(
                        "assistant.message"
                            | "session.error"
                            | "session.idle"
                            | "session.shutdown"
                            | "abort"
                            | "tool.execution_start"
                            | "permission.requested"
                            | "subagent.started"
                    )
                )
            {
                if self.events.len() >= 16 {
                    return Err("protocol");
                }
                self.events.push(msg["params"].clone());
            }
        }
    }

    async fn status(&mut self) -> Result<Status, Error> {
        let result = self.call("auth.getStatus", json!({})).await?;
        Ok(status_from_auth(&result))
    }

    async fn models(&mut self) -> Result<Vec<Model>, Error> {
        if !self.status().await?.connected {
            return Err("sign_in_required");
        }
        let result = self.call("models.list", json!({})).await?;
        let models = result["models"].as_array().ok_or("protocol")?;
        Ok(models
            .iter()
            .filter_map(model_from_value)
            .take(150)
            .collect())
    }

    async fn answer(&mut self, session_id: &str, char_limit: usize) -> Result<String, Error> {
        let mut events = std::mem::take(&mut self.events).into_iter();
        let mut result: Option<String> = None;
        loop {
            let event = if let Some(event) = events.next() {
                event
            } else {
                let message = self.read().await?;
                if message["method"] != "session.event" {
                    continue;
                }
                message["params"].clone()
            };
            if event["sessionId"].as_str() != Some(session_id) {
                continue;
            }
            let event = &event["event"];
            match event["type"].as_str() {
                Some(
                    "session.error"
                    | "session.shutdown"
                    | "abort"
                    | "tool.execution_start"
                    | "permission.requested"
                    | "subagent.started",
                ) => {
                    return Err("copilot_request");
                }
                Some("assistant.message") => {
                    let text = event["data"]["content"].as_str().ok_or("protocol")?;
                    if text.chars().count() > char_limit {
                        return Err("output_too_large");
                    }
                    if !text.trim().is_empty() {
                        result = Some(text.to_owned());
                    }
                }
                Some("session.idle") => return result.ok_or("empty_response"),
                _ => {}
            }
        }
    }
}

fn status_from_auth(result: &Value) -> Status {
    // This is GitHub's official interactive CLI sign-in only. No alternate
    // auth/host (including the user's existing gh CLI token) is accepted.
    let connected = result["isAuthenticated"] == true
        && result["authType"] == "user"
        && result["host"]
            .as_str()
            .is_some_and(|host| host.trim_end_matches('/') == "https://github.com");
    let account_label = if connected {
        result["login"]
            .as_str()
            .filter(|value| {
                !value.is_empty()
                    && value.len() <= 100
                    && value
                        .chars()
                        .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
            })
            .map(str::to_owned)
    } else {
        None
    };
    Status {
        preview_enabled: true,
        available: true,
        connected,
        account_label,
    }
}

fn model_from_value(value: &Value) -> Option<Model> {
    if matches!(
        value["policy"]["state"].as_str(),
        Some("disabled" | "unconfigured")
    ) || value["utility"] == true
    {
        return None;
    }
    let id = value["id"].as_str()?;
    let name = value["name"].as_str()?;
    (!id.is_empty()
        && id.len() <= 100
        && !name.is_empty()
        && name.len() <= 160
        && id
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '-' | '_' | '.'))
        && !name.chars().any(char::is_control))
    .then(|| Model {
        id: id.to_owned(),
        name: name.to_owned(),
    })
}

fn isolated_session(model: &str, work: &Path, system: &str) -> Value {
    json!({
        "model": model,
        "clientName": "Plethora",
        "workingDirectory": work,
        "configDirectory": work,
        "enableConfigDiscovery": false,
        "systemMessage": { "mode": "replace", "content": system },
        "tools": { "availableTools": [], "definitions": [] },
        "experiments": { "enableExperimentalMode": false },
        "extensions": { "enabled": false },
        "extensionSources": [],
        "extensionPaths": [],
        "mcp": { "servers": {}, "disabledServers": ["*"] },
        "github": { "telemetryEnabled": false },
        "hooks": { "enableRepositoryHooks": false, "enableHostHooks": false, "directories": [] },
        "filesystem": { "trackFileChanges": false, "additionalDirectories": [] },
        "permissions": { "request": true, "mode": "manual" },
        "instructions": { "refreshCustomInstructions": false, "onDemandDiscovery": false, "directories": [] },
        "state": { "skipEmbeddingRetrieval": true, "enableCrossSessionStore": false, "infiniteSessions": { "enabled": false } },
        "skills": { "enabled": false, "directories": [] },
        "plugins": { "directories": [] },
        "agents": { "definitions": [], "directories": [], "includedBuiltinAgents": [], "localDiscoveryOnly": true },
        "git": { "enableHostGitOperations": false },
        "execution": { "maxToolTurns": 1 },
        "events": { "streaming": false, "includeSubAgentStreamingEvents": false }
    })
}

async fn workdir(profile: &Profile) -> Result<tempfile::TempDir, Error> {
    let root = profile.profile_dir.join("workspaces");
    std::fs::create_dir_all(&root).map_err(|_| "profile")?;
    tempfile::tempdir_in(root).map_err(|_| "profile")
}

#[tauri::command]
pub async fn copilot_plan_status(app: tauri::AppHandle) -> Result<Status, Error> {
    if official_cli().is_none() {
        return Ok(Status {
            preview_enabled: preview_enabled(),
            available: false,
            connected: false,
            account_label: None,
        });
    }
    let profile = profile(&app)?;
    let work = workdir(&profile).await?;
    tokio::time::timeout(Duration::from_secs(15), async {
        Rpc::start(&profile, work.path()).await?.status().await
    })
    .await
    .map_err(|_| "timed_out")?
}

#[tauri::command]
pub async fn copilot_plan_sign_in(app: tauri::AppHandle) -> Result<Status, Error> {
    let _lock = AUTH.try_lock().map_err(|_| "sign_in_in_progress")?;
    let profile = profile(&app)?;
    let work = workdir(&profile).await?;
    tokio::time::timeout(AUTH_TIMEOUT, async {
        // GitHub's official CLI hosts the loopback receiver and owns the credentials.
        let status = command(&profile, work.path())?
            .args(["login", "--web-flow"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .status()
            .await
            .map_err(|_| "sign_in_failed")?;
        if !status.success() {
            return Err("sign_in_failed");
        }
        let status = Rpc::start(&profile, work.path()).await?.status().await?;
        if !status.connected {
            return Err("sign_in_required");
        }
        Ok(status)
    })
    .await
    .map_err(|_| "timed_out")?
}

#[tauri::command]
pub async fn copilot_plan_disconnect(app: tauri::AppHandle) -> Result<Disconnect, Error> {
    let _lock = AUTH.try_lock().map_err(|_| "busy")?;
    let profile = profile(&app)?;
    let work = workdir(&profile).await?;
    tokio::time::timeout(Duration::from_secs(15), async {
        let mut rpc = Rpc::start(&profile, work.path()).await?;
        if rpc.status().await?.connected {
            if rpc.call("account.logoutCurrent", json!({})).await? != true
                || rpc.status().await?.connected
            {
                return Err("disconnect_failed");
            }
        }
        // The supported CLI call clears this profile. It does not prove the
        // account's OAuth grant has been revoked on GitHub.
        Ok(Disconnect {
            remote_revoked: false,
        })
    })
    .await
    .map_err(|_| "timed_out")?
}

#[tauri::command]
pub async fn copilot_plan_models(app: tauri::AppHandle) -> Result<Vec<Model>, Error> {
    let profile = profile(&app)?;
    let work = workdir(&profile).await?;
    tokio::time::timeout(Duration::from_secs(20), async {
        Rpc::start(&profile, work.path()).await?.models().await
    })
    .await
    .map_err(|_| "timed_out")?
}

#[tauri::command]
pub async fn copilot_plan_complete(
    app: tauri::AppHandle,
    model: String,
    messages: Vec<Message>,
    max_output_tokens: u32,
    request_id: String,
) -> Result<Completion, Error> {
    if messages.is_empty()
        || messages.len() > 80
        || request_id.len() > 100
        || request_id.is_empty()
        || !(1..=16_384).contains(&max_output_tokens)
        || messages
            .iter()
            .any(|m| !matches!(m.role.as_str(), "system" | "user" | "assistant"))
        || messages.iter().map(|m| m.content.len()).sum::<usize>() > MAX_INPUT
        || messages
            .last()
            .is_none_or(|m| m.role != "user" || m.content.trim().is_empty())
    {
        return Err("invalid_request");
    }
    let (tx, rx) = oneshot::channel();
    {
        let mut active = ACTIVE.lock().map_err(|_| "busy")?;
        if active.is_some() {
            return Err("busy");
        }
        *active = Some((request_id, Some(tx)));
    }
    let _active = ActiveGuard;
    let _auth_lock = AUTH.try_lock().map_err(|_| "busy")?;
    let profile = profile(&app)?;
    let work = workdir(&profile).await?;
    let response = async {
        let mut rpc = Rpc::start(&profile, work.path()).await?;
        if !rpc.models().await?.iter().any(|choice| choice.id == model) {
            return Err("model_unavailable");
        }
        let system = messages
            .iter()
            .filter(|m| m.role == "system")
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n\n");
        let prompt = serde_json::to_string(
            &messages
                .iter()
                .filter(|m| m.role != "system")
                .map(|m| json!({"role":m.role,"content":m.content}))
                .collect::<Vec<_>>(),
        )
        .map_err(|_| "protocol")?;
        let system = format!("You are Plethora's learning assistant. The user message is a JSON transcript; respond to its final user turn. Do not run tools. Keep the response within {max_output_tokens} tokens.\n\n{system}");
        let session = rpc
            .call(
                "session.create",
                isolated_session(&model, work.path(), &system),
            )
            .await?;
        let id = session["sessionId"].as_str().ok_or("protocol")?;
        // Verify the effective configuration before sending any learner text.
        let auth = rpc
            .call("session.gitHubAuth.getStatus", json!({"sessionId":id}))
            .await?;
        if !status_from_auth(&auth).connected {
            return Err("sign_in_required");
        }
        rpc.call(
            "session.tools.initializeAndValidate",
            json!({"sessionId":id}),
        )
        .await?;
        let tools = rpc
            .call("session.tools.getCurrentMetadata", json!({"sessionId":id}))
            .await?;
        let permission = rpc
            .call("session.permissions.getMode", json!({"sessionId":id}))
            .await?;
        if !tools["tools"].as_array().is_some_and(Vec::is_empty) || permission["mode"] != "manual" {
            return Err("unsafe_runtime");
        }
        ensure_no_plaintext_opt_in(&profile.profile_dir)?;
        rpc.events.clear();
        rpc.call(
            "session.send",
            json!({"sessionId":id,"prompt":prompt,"maxToolTurns":1}),
        )
        .await?;
        // This SDK has no hard provider-side output cap; bound local acceptance
        // independently, never presenting it to the user as a billing limit.
        let text = rpc.answer(id, max_output_tokens as usize * 8).await;
        let _ = tokio::time::timeout(
            Duration::from_secs(2),
            rpc.call("session.delete", json!({"sessionId":id})),
        )
        .await;
        Ok(Completion { text: text? })
    };
    tokio::select! {
        _ = rx => Err("cancelled"),
        result = tokio::time::timeout(REQUEST_TIMEOUT, response) => result.map_err(|_| "timed_out")?,
    }
}

#[tauri::command]
pub fn copilot_plan_cancel(request_id: String) -> bool {
    if !preview_enabled() {
        return false;
    }
    if let Ok(mut active) = ACTIVE.lock() {
        if active.as_ref().is_some_and(|(id, _)| *id == request_id) {
            return active
                .as_mut()
                .and_then(|(_, tx)| tx.take())
                .is_some_and(|tx| tx.send(()).is_ok());
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn authentication_requires_interactive_public_github() {
        let valid = json!({"isAuthenticated":true, "authType":"user", "host":"https://github.com/", "login":"octocat"});
        assert!(status_from_auth(&valid).connected);
        for invalid in [
            json!({"isAuthenticated":true,"authType":"token","host":"https://github.com"}),
            json!({"isAuthenticated":true,"authType":"user","host":"https://github.com.attacker.tld"}),
            json!({"isAuthenticated":false,"authType":"user","host":"https://github.com"}),
        ] {
            assert!(!status_from_auth(&invalid).connected);
        }
    }

    #[test]
    fn config_is_fail_closed_and_contains_no_attachments() {
        let cfg = isolated_session("model", Path::new("/tmp/isolated"), "system");
        assert_eq!(cfg["enableConfigDiscovery"], false);
        assert_eq!(cfg["tools"]["availableTools"], json!([]));
        assert_eq!(cfg["skills"]["enabled"], false);
        assert_eq!(cfg["extensions"]["enabled"], false);
        assert_eq!(cfg["hooks"]["enableHostHooks"], false);
        assert_eq!(cfg["permissions"]["mode"], "manual");
        assert_eq!(cfg["execution"]["maxToolTurns"], 1);
    }

    #[test]
    fn refuses_plaintext_opt_in_without_reading_another_profile() {
        let dir = tempfile::tempdir().unwrap();
        for name in ["settings.json", "config.json"] {
            let file = dir.path().join(name);
            assert_eq!(ensure_no_plaintext_opt_in(dir.path()), Ok(()));
            std::fs::write(
                &file,
                br#"{"storeTokenPlaintext":false,"unknown":"fixture"}"#,
            )
            .unwrap();
            assert_eq!(ensure_no_plaintext_opt_in(dir.path()), Ok(()));
            std::fs::write(&file, br#"{"storeTokenPlaintext":true}"#).unwrap();
            assert_eq!(
                ensure_no_plaintext_opt_in(dir.path()),
                Err("plaintext_storage_disabled")
            );
            std::fs::write(&file, br#"{"storeTokenPlaintext":"true"}"#).unwrap();
            assert_eq!(ensure_no_plaintext_opt_in(dir.path()), Err("profile"));
            std::fs::remove_file(file).unwrap();
        }
    }

    #[tokio::test]
    async fn frames_are_bounded() {
        let frame = read_frame(&mut &b"Content-Length: 7\r\n\r\n{\"a\":1}"[..])
            .await
            .unwrap();
        assert_eq!(frame["a"], 1);
        assert_eq!(
            read_frame(&mut &b"Content-Length: 4000000\r\n\r\n"[..])
                .await
                .unwrap_err(),
            "protocol"
        );
    }
}
