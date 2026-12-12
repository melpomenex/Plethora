//! Dedicated, user-visible Antigravity session; not a generic AI provider.
//! Uses the unmodified CLI headless documented stream with one long-lived
//! child, plain user events, and no automation, document, tools or system input.
use super::{
    account, catalog, check_config, direct_gemini_model, find_cli, meaningful, parse_usage,
    read_capped, read_config, DiagramModelCatalog,
};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    path::{Path, PathBuf},
    process::Stdio,
    sync::Mutex,
    time::Duration,
};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, ChildStdout, Command},
};
use tokio_util::sync::CancellationToken;

const FRAME_CAP: usize = 256 * 1024;
const ANSWER_CAP: usize = 150 * 1024;
const TEXT_CAP: usize = 16 * 1024;
const TURN_TIMEOUT: Duration = Duration::from_secs(180);
const META_TIMEOUT: Duration = Duration::from_secs(20);
// Documented Antigravity/global customization and CLI history roots, plus older
// Antigravity session/artifact roots. Existing mounts must be regular dirs
// so an unexpected symlink can't point the mask at a different location.
const MASK_DIRS: &[&str] = &[
    "config",
    "skills",
    "plugins",
    "tmp",
    "history",
    "sessions",
    "projects",
    "antigravity-cli/skills",
    "antigravity-cli/mcp",
    "antigravity-cli/plugin_data",
    "antigravity-cli/plugins",
    "antigravity-cli/rules",
    "antigravity-cli/agents",
    "antigravity-cli/workflows",
    "antigravity-cli/sidecars",
    "antigravity-cli/conversations",
    "antigravity-cli/history",
    "antigravity-cli/cache",
    "antigravity-cli/logs",
    "antigravity-cli/sessions",
    "antigravity/brain",
    "antigravity/mcp",
    "antigravity/plugin_data",
    "antigravity/projects",
    "antigravity/conversations",
    "antigravity/artifacts",
    "antigravity-acp",
    "antigravity/scratch",
    "antigravity/history",
];
const MASK_TEXT: &[&str] = &[
    "AGENTS.md",
    "GEMINI.md",
    "antigravity-cli/AGENTS.md",
    "antigravity-cli/GEMINI.md",
];
const MASK_JSON: &[&str] = &[
    "antigravity-cli/hooks.json",
    "antigravity-cli/mcp_config.json",
];

fn present_mask(path: &Path, directory: bool) -> Result<bool, &'static str> {
    match std::fs::symlink_metadata(path) {
        Ok(meta) if (directory && meta.is_dir()) || (!directory && meta.is_file()) => Ok(true),
        Ok(_) => Err("startup_extensions"),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(_) => Err("startup_extensions"),
    }
}

fn verify_local_config(home: &Path) -> Result<(), &'static str> {
    if !cfg!(target_os = "linux") || !Path::new("/usr/bin/bwrap").is_file() {
        return Err("antigravity_chat_isolation");
    }
    let gemini = home.join(".gemini");
    if !present_mask(&gemini, true)? {
        return Err("sign_in");
    }
    present_mask(&gemini.join("antigravity-cli"), true)?;
    present_mask(&gemini.join("antigravity-cli/settings.json"), false)?;
    for path in MASK_DIRS {
        present_mask(&gemini.join(path), true)?;
    }
    for path in MASK_TEXT.iter().chain(MASK_JSON) {
        present_mask(&gemini.join(path), false)?;
    }
    check_config(home)?;
    let cfg = read_config(&home.join(".gemini/antigravity-cli/settings.json"))?;
    // The official default is false. This check is independent of whether a
    // CLI build propagates the also-present --settings override to its ACP worker.
    if meaningful(cfg.get("useG1Credits"))
        || meaningful(cfg.get("customModels"))
        || meaningful(cfg.get("extraModelProviders"))
    {
        return Err("antigravity_chat_billing");
    }
    Ok(())
}

fn sandbox_command(home: &Path, work: &Path, args: &[&str]) -> Result<Command, &'static str> {
    let bwrap = Path::new("/usr/bin/bwrap");
    if !cfg!(target_os = "linux") || !bwrap.is_file() {
        return Err("antigravity_chat_isolation");
    }
    let native_cli = find_cli(home)?;
    let gemini = home.join(".gemini");
    if !gemini.is_dir() {
        return Err("sign_in");
    }
    // Start with a minimal system root, not a bind of the user's system or
    // workspace. The only host account data visible to the official runtime
    // is its own read-only directory, with history and customizations masked.
    // Browser sessions, app data, shell history, and API environment stay out.
    let mut command = Command::new(bwrap);
    command
        .env_clear()
        .env("PATH", "/usr/bin:/bin")
        .env("LANG", "C.UTF-8");
    command.args([
        "--unshare-pid",
        "--die-with-parent",
        "--new-session",
        "--proc",
        "/proc",
        "--dev",
        "/dev",
    ]);
    for path in [
        "/usr",
        "/bin",
        "/lib",
        "/lib64",
        "/etc/ssl",
        "/etc/pki",
        "/etc/ca-certificates",
        "/etc/hosts",
        "/etc/passwd",
        "/etc/nsswitch.conf",
        "/etc/machine-id",
        "/var/lib/dbus/machine-id",
        "/etc/resolv.conf",
    ] {
        command.args(["--ro-bind-try", path, path]);
    }
    command.args(["--tmpfs", "/tmp", "--dir", "/account", "--dir", "/chat"]);
    command.arg("--ro-bind").arg(native_cli).arg("/agy");
    command
        .arg("--ro-bind")
        .arg(&gemini)
        .arg("/account/.gemini");
    command.arg("--bind").arg(work).arg("/chat");
    for path in MASK_DIRS {
        if present_mask(&gemini.join(path), true)? {
            command.args(["--tmpfs", &format!("/account/.gemini/{path}")]);
        }
    }
    let blank_rule = work.join("empty-rule");
    let empty_json = work.join("empty-config");
    std::fs::write(&blank_rule, "").map_err(|_| "antigravity_chat_isolation")?;
    std::fs::write(&empty_json, "{}").map_err(|_| "antigravity_chat_isolation")?;
    for (paths, replacement) in [(MASK_TEXT, &blank_rule), (MASK_JSON, &empty_json)] {
        for path in paths {
            if present_mask(&gemini.join(path), false)? {
                command
                    .arg("--ro-bind")
                    .arg(replacement)
                    .arg(format!("/account/.gemini/{path}"));
            }
        }
    }
    let mut settings = json!({
        "useG1Credits": false, "modelProvider": "", "allowNonWorkspaceAccess": false,
        "toolPermission": "request-review", "agentMode": "plan",
        "permissions": {"deny":["read_file(*)", "write_file(*)", "read_url(*)", "execute_url(*)",
            "download_url(*)", "command(*)", "unsandboxed(*)", "mcp(*)"]}
    });
    let original_config = gemini.join("antigravity-cli/settings.json");
    if original_config.is_file() {
        let original = read_config(&original_config)?;
        if let Some(default) = original["model"]
            .as_str()
            .filter(|value| approved_model_label(value))
        {
            settings["model"] = json!(default);
        }
        // Native runtime sees a sealed settings file in the standard location,
        // not the user's editable original. CLI also receives the official flag.
        let sealed = work.join("session-settings.json");
        std::fs::write(&sealed, settings.to_string()).map_err(|_| "antigravity_chat_isolation")?;
        command
            .arg("--ro-bind")
            .arg(&sealed)
            .arg("/account/.gemini/antigravity-cli/settings.json");
    }
    command
        .args([
            "--chdir",
            "/chat",
            "--setenv",
            "HOME",
            "/account",
            "--",
            "/agy",
            "--settings",
        ])
        .arg(settings.to_string())
        .args(["--mode", "plan", "--sandbox", "--log-file", "/tmp/agy.log"])
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    Ok(command)
}

static SESSION: tokio::sync::Mutex<Option<Session>> = tokio::sync::Mutex::const_new(None);
static STOP: Mutex<Option<(String, CancellationToken)>> = Mutex::new(None);

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct Choice {
    value: String,
    label: String,
}

#[derive(Clone, Serialize)]
pub struct ChatState {
    id: String,
    models: Vec<Choice>,
    model: String,
    efforts: Vec<Choice>,
    effort: String,
    locked: bool,
}

#[derive(Serialize)]
pub struct ChatReply {
    answer: String,
}

struct Session {
    state: ChatState,
    catalog: DiagramModelCatalog,
    home: PathBuf,
    stop: CancellationToken,
    driver: Option<Driver>,
    work: tempfile::TempDir,
}

struct Driver {
    _child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
    // Keep the exact runtime-pinned direct Gemini variant for init validation.
    model_id: String,
    conversation: Option<String>,
    completed: u64,
}

fn approved_model_label(label: &str) -> bool {
    direct_gemini_model(label)
        || ["Gemini 4 Hydrogen", "Gemini 4 Carbon", "Gemini 4 Neon"]
            .iter()
            .any(|name| {
                label.strip_prefix(name).is_some_and(|suffix| {
                    matches!(suffix, " (Low)" | " (Medium)" | " (High)" | " (XHigh)")
                })
            })
}

fn model_label(family: &str) -> Option<&'static str> {
    match family {
        "gemini-4-hydrogen" => Some("Gemini 4 Hydrogen"),
        "gemini-4-carbon" => Some("Gemini 4 Carbon"),
        "gemini-4-neon" => Some("Gemini 4 Neon"),
        _ => None,
    }
}

fn effort_label(level: &str) -> Option<&'static str> {
    match level {
        "low" => Some("Low"),
        "medium" => Some("Medium"),
        "high" => Some("High"),
        "xhigh" => Some("Extra high"),
        _ => None,
    }
}

fn split_variant(id: &str) -> Option<(&str, &str)> {
    let (family, effort) = id.rsplit_once('-')?;
    (direct_gemini_model(id) && model_label(family).is_some() && effort_label(effort).is_some())
        .then_some((family, effort))
}

fn choices(catalog: &DiagramModelCatalog, family: Option<&str>) -> Vec<Choice> {
    let mut found = Vec::<Choice>::new();
    for model in &catalog.models {
        let Some((group, effort)) = split_variant(&model.id) else {
            continue;
        };
        let (value, label) = match family {
            Some(selected) if selected == group => (effort, effort_label(effort)),
            Some(_) => continue,
            None => (group, model_label(group)),
        };
        if let Some(label) = label {
            if !found.iter().any(|choice| choice.value == value) {
                found.push(Choice {
                    value: value.to_string(),
                    label: label.to_string(),
                });
            }
        }
    }
    found
}

fn project_state(id: String, catalog: &DiagramModelCatalog) -> Result<ChatState, &'static str> {
    let models = choices(catalog, None);
    let first = models.first().ok_or("antigravity_chat_no_models")?;
    let fallback = first.value.as_str();
    let preferred = catalog.default_model.as_deref().and_then(split_variant);
    let model = preferred.map_or(fallback, |(family, _)| family).to_string();
    let efforts = choices(catalog, Some(&model));
    let selected = preferred
        .map(|(_, effort)| effort)
        .filter(|value| efforts.iter().any(|e| e.value == *value));
    let effort = selected
        .or_else(|| {
            efforts
                .iter()
                .find(|choice| choice.value == "medium")
                .map(|choice| choice.value.as_str())
        })
        .or_else(|| efforts.first().map(|choice| choice.value.as_str()))
        .ok_or("antigravity_chat_no_models")?
        .to_string();
    Ok(ChatState {
        id,
        models,
        model,
        efforts,
        effort,
        locked: false,
    })
}

fn typed_prompt(text: &str) -> bool {
    !text.trim().is_empty()
        && !text.trim_start().starts_with('/')
        && text.len() <= TEXT_CAP
        && !text.contains('\0')
}

fn user_frame(text: &str) -> Result<String, &'static str> {
    if !typed_prompt(text) {
        return Err("antigravity_chat_text_only");
    }
    Ok(format!(
        "{}\n",
        json!({"event":"user", "message":{"content":text}})
    ))
}

fn safe_error(result: &Value) -> &'static str {
    let message = result["error"]
        .as_str()
        .unwrap_or_default()
        .to_ascii_lowercase();
    if message.contains("authentication required")
        || message.contains("not authenticated")
        || message.contains("login required")
    {
        "sign_in"
    } else if message.contains("quota") || message.contains("rate limit") {
        "quota"
    } else {
        "antigravity_chat_incomplete"
    }
}

enum EventOutcome {
    Continue,
    Answer(String),
}

fn inspect_event(
    event: &Value,
    variant: &str,
    conversation: &mut Option<String>,
    expected_turn: u64,
) -> Result<EventOutcome, &'static str> {
    let event_type = event["event"].as_str().ok_or("antigravity_chat_protocol")?;
    match event_type {
        "init" => {
            let init = &event["init"];
            let id = event["conversation_id"]
                .as_str()
                .filter(|id| uuid::Uuid::parse_str(id).is_ok())
                .ok_or("antigravity_chat_protocol")?;
            // Official init records --model. Some versions normalize it to
            // the human label; only accept the equivalent pinned variant.
            let reported = init["model"].as_str().unwrap_or_default();
            let allowed_label = split_variant(variant).map(|(family, effort)| {
                format!(
                    "{} ({})",
                    model_label(family).unwrap_or_default(),
                    if effort == "xhigh" {
                        "XHigh"
                    } else {
                        effort_label(effort).unwrap_or_default()
                    }
                )
            });
            if conversation.is_some()
                || expected_turn != 1
                || (reported != variant && allowed_label.as_deref() != Some(reported))
                || init["permission_mode"] != "request-review"
            {
                return Err("antigravity_chat_protocol");
            }
            *conversation = Some(id.to_string());
            Ok(EventOutcome::Continue)
        }
        "step_update" => {
            let step = &event["step_update"];
            let step_type = step["step_type"].as_str().unwrap_or_default();
            if step_type == "tool"
                || !step["tool_info"].is_null()
                || !step["tool_name"].is_null()
                || !step["subagent_info"].is_null()
                || step_type.contains("tool")
                || step_type.contains("subagent")
                || step_type.contains("permission")
                || step_type.contains("workflow")
            {
                return Err("antigravity_chat_tools_denied");
            }
            if step["conversation_id"].as_str() != conversation.as_deref() || conversation.is_none()
            {
                return Err("antigravity_chat_protocol");
            }
            // Only final result text is user-visible. Intermediate reasoning,
            // previews, annotations, and model usage are not stored or shown.
            Ok(EventOutcome::Continue)
        }
        "result" => {
            let result = &event["result"];
            if result["status"] != "SUCCESS" {
                return Err(safe_error(result));
            }
            if conversation.is_none()
                || result["conversation_id"].as_str() != conversation.as_deref()
                || result["num_turns"].as_u64() != Some(expected_turn)
            {
                return Err("antigravity_chat_protocol");
            }
            let answer = result["response"]
                .as_str()
                .ok_or("antigravity_chat_incomplete")?
                .trim();
            if answer.is_empty() {
                return Err("antigravity_chat_incomplete");
            }
            if answer.len() > ANSWER_CAP {
                return Err("antigravity_chat_too_large");
            }
            Ok(EventOutcome::Answer(answer.to_string()))
        }
        _ => Err("antigravity_chat_protocol"),
    }
}

async fn private_usage(home: &Path, work: &Path) -> Result<(), &'static str> {
    let args = [
        "-p",
        "/usage",
        "--output-format",
        "json",
        "--print-timeout",
        "13s",
    ];
    let mut cmd = sandbox_command(home, work, &args)?;
    cmd.stdin(Stdio::null());
    let mut child = cmd.spawn().map_err(|_| "antigravity_chat_isolation")?;
    let stdout = child.stdout.take().ok_or("antigravity_chat_protocol")?;
    let result = tokio::time::timeout(META_TIMEOUT, async {
        let text = read_capped(stdout).await?;
        let status = child
            .wait()
            .await
            .map_err(|_| "antigravity_chat_protocol")?;
        if !status.success() {
            return Err("antigravity_chat_isolation");
        }
        let quota = parse_usage(&text).map_err(|_| "antigravity_chat_isolation")?;
        if quota.weekly_remaining == Some(0) || quota.short_window_remaining == Some(0) {
            return Err("quota");
        }
        Ok(())
    })
    .await
    .map_err(|_| "antigravity_chat_timeout")?;
    result
}

impl Driver {
    fn spawn(home: &Path, work: &Path, variant: String) -> Result<Self, &'static str> {
        let args = [
            "--model",
            &variant,
            "--disable-slash-commands",
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
        ];
        let mut child = sandbox_command(home, work, &args)?
            .spawn()
            .map_err(|_| "antigravity_chat_isolation")?;
        let stdin = child.stdin.take().ok_or("antigravity_chat_protocol")?;
        let stdout = child.stdout.take().ok_or("antigravity_chat_protocol")?;
        Ok(Self {
            _child: child,
            stdin,
            stdout: BufReader::new(stdout),
            model_id: variant,
            conversation: None,
            completed: 0,
        })
    }

    async fn frame(&mut self) -> Result<Value, &'static str> {
        let mut frame = Vec::new();
        loop {
            let buffered = self
                .stdout
                .fill_buf()
                .await
                .map_err(|_| "antigravity_chat_protocol")?;
            if buffered.is_empty() {
                return Err("antigravity_chat_closed");
            }
            let newline = buffered.iter().position(|&b| b == b'\n');
            let length = newline.map_or(buffered.len(), |offset| offset + 1);
            if frame.len().saturating_add(length) > FRAME_CAP {
                return Err("antigravity_chat_protocol");
            }
            frame.extend_from_slice(&buffered[..length]);
            self.stdout.consume(length);
            if newline.is_some() {
                return serde_json::from_slice(&frame).map_err(|_| "antigravity_chat_protocol");
            }
        }
    }

    async fn turn(&mut self, text: &str) -> Result<String, &'static str> {
        let request = user_frame(text)?;
        self.stdin
            .write_all(request.as_bytes())
            .await
            .map_err(|_| "antigravity_chat_closed")?;
        self.stdin
            .flush()
            .await
            .map_err(|_| "antigravity_chat_closed")?;
        let expected = self.completed.saturating_add(1);
        for _ in 0..16_384 {
            let event = self.frame().await?;
            match inspect_event(&event, &self.model_id, &mut self.conversation, expected)? {
                EventOutcome::Continue => {}
                EventOutcome::Answer(answer) => {
                    self.completed = expected;
                    return Ok(answer);
                }
            }
        }
        Err("antigravity_chat_protocol")
    }
}

fn clear_stop(id: &str) {
    if let Ok(mut stop) = STOP.lock() {
        if stop.as_ref().is_some_and(|(active_id, _)| active_id == id) {
            *stop = None;
        }
    }
}

#[tauri::command]
pub async fn antigravity_chat_start() -> Result<ChatState, &'static str> {
    if option_env!("PLETHORA_ANTIGRAVITY_CHAT_PREVIEW") != Some("1") {
        return Err("antigravity_chat_unqualified");
    }
    let mut slot = SESSION.lock().await;
    if slot.is_some() {
        return Err("busy");
    }
    let home = dirs::home_dir().ok_or("unsupported")?;
    verify_local_config(&home)?;
    let cache = dirs::cache_dir().ok_or("antigravity_chat_isolation")?;
    std::fs::create_dir_all(&cache).map_err(|_| "antigravity_chat_isolation")?;
    let work = tempfile::Builder::new()
        .prefix("plethora-antigravity-chat-")
        .tempdir_in(cache)
        .map_err(|_| "antigravity_chat_isolation")?;
    // Test the exact restricted mount/auth path using a CLI metadata command,
    // and independently require the existing Google account/catalog guards.
    let (_, result, ()) = tokio::try_join!(
        account(&home),
        catalog(&home),
        private_usage(&home, work.path())
    )?;
    let id = uuid::Uuid::new_v4().to_string();
    let state = project_state(id.clone(), &result)?;
    let stop = CancellationToken::new();
    *STOP.lock().map_err(|_| "antigravity_chat_protocol")? = Some((id, stop.clone()));
    *slot = Some(Session {
        state: state.clone(),
        catalog: result,
        home,
        stop,
        driver: None,
        work,
    });
    Ok(state)
}

#[tauri::command]
pub async fn antigravity_chat_configure(
    id: String,
    option: String,
    value: String,
) -> Result<ChatState, &'static str> {
    let mut slot = SESSION.lock().await;
    let session = slot
        .as_mut()
        .filter(|session| session.state.id == id)
        .ok_or("antigravity_chat_closed")?;
    if session.state.locked {
        return Err("antigravity_chat_locked");
    }
    match option.as_str() {
        "model" if session.state.models.iter().any(|item| item.value == value) => {
            let efforts = choices(&session.catalog, Some(&value));
            if !efforts
                .iter()
                .any(|item| item.value == session.state.effort)
            {
                session.state.effort = efforts
                    .iter()
                    .find(|item| item.value == "medium")
                    .or_else(|| efforts.first())
                    .ok_or("antigravity_chat_no_models")?
                    .value
                    .clone();
            }
            session.state.model = value;
            session.state.efforts = efforts;
        }
        "thought_level" if session.state.efforts.iter().any(|item| item.value == value) => {
            session.state.effort = value;
        }
        _ => return Err("antigravity_chat_unconfirmed_option"),
    }
    Ok(session.state.clone())
}

#[tauri::command]
pub async fn antigravity_chat_send(id: String, text: String) -> Result<ChatReply, &'static str> {
    if !typed_prompt(&text) {
        return Err("antigravity_chat_text_only");
    }
    let mut slot = SESSION.lock().await;
    let session = slot
        .as_mut()
        .filter(|session| session.state.id == id)
        .ok_or("antigravity_chat_closed")?;
    let stop = session.stop.clone();
    let result = tokio::select! {
        biased;
        _ = stop.cancelled() => Err("cancelled"),
        result = tokio::time::timeout(TURN_TIMEOUT, async {
            verify_local_config(&session.home)?;
            private_usage(&session.home, session.work.path()).await?;
            let variant = format!("{}-{}", session.state.model, session.state.effort);
            if session.driver.is_none() {
                let latest = catalog(&session.home).await?;
                if !latest.models.iter().any(|model| model.id == variant) {
                    return Err("antigravity_chat_no_models");
                }
                session.driver = Some(Driver::spawn(&session.home, session.work.path(), variant)?);
            }
            session.state.locked = true;
            session.driver.as_mut().ok_or("antigravity_chat_closed")?.turn(&text).await
        }) => result.unwrap_or(Err("antigravity_chat_timeout"))
    };
    match result {
        Ok(answer) => Ok(ChatReply { answer }),
        Err(error) => {
            // Kill the child (and any subprocesses in the namespace) on an
            // early/unsafe event, timeout or cancellation. Never idle with a
            // partially consumed transcript or charge a different provider.
            *slot = None;
            clear_stop(&id);
            Err(error)
        }
    }
}

#[tauri::command]
pub async fn antigravity_chat_stop(id: String) {
    if let Ok(stop) = STOP.lock() {
        if let Some((active_id, token)) = stop.as_ref() {
            if active_id == &id {
                token.cancel();
            }
        }
    }
    let mut slot = SESSION.lock().await;
    if slot.as_ref().is_some_and(|session| session.state.id == id) {
        *slot = None;
    }
    clear_stop(&id);
}

#[cfg(test)]
mod tests {
    use super::super::parse_models;
    use super::*;
    const CID: &str = "9ec58bfd-4d67-4f5e-83a5-9d907e9c6b1f";

    #[test]
    fn menu_groups_account_catalog_and_preserves_valid_cli_choice() {
        let rows = "gemini-4-hydrogen-medium\tGemini 4 Hydrogen (Medium)\ngemini-4-neon-high\tGemini 4 Neon (High)\ngemini-4-hydrogen-low\tGemini 4 Hydrogen (Low)\nclaude-opus-5-5-high\tClaude\n";
        let catalog = DiagramModelCatalog {
            models: parse_models(rows).unwrap(),
            default_model: Some("gemini-4-hydrogen-low".into()),
            account: None,
        };
        let state = project_state("fixture".into(), &catalog).unwrap();
        assert_eq!(state.model, "gemini-4-hydrogen");
        assert_eq!(state.effort, "low");
        assert_eq!(state.models.len(), 2);
        assert_eq!(state.efforts.len(), 2);
        assert!(!state.locked);
    }

    #[test]
    fn only_user_text_and_final_result_cross_the_bridge() {
        let request = user_frame("text with \n another line").unwrap();
        assert_eq!(request.lines().count(), 1);
        assert!(user_frame(" /usage").is_err());
        let mut id = None;
        let variant = "gemini-4-hydrogen-medium";
        let init = json!({"event":"init","conversation_id":CID,"init":{"model":variant,"permission_mode":"request-review"}});
        assert!(matches!(
            inspect_event(&init, variant, &mut id, 1).unwrap(),
            EventOutcome::Continue
        ));
        let thought = json!({"event":"step_update","step_update":{"conversation_id":CID, "step_type":"agent_response","text_delta":"never visible"}});
        assert!(matches!(
            inspect_event(&thought, variant, &mut id, 1).unwrap(),
            EventOutcome::Continue
        ));
        let final_answer = json!({"event":"result","result":{"conversation_id":CID,"status":"SUCCESS","num_turns":1,"response":"Final"}});
        assert!(
            matches!(inspect_event(&final_answer,variant,&mut id,1).unwrap(), EventOutcome::Answer(ref answer) if answer == "Final")
        );
        assert!(inspect_event(&final_answer, variant, &mut id, 2).is_err());
    }

    #[test]
    fn abort_tools_subagents_and_wrong_model_handshake() {
        let variant = "gemini-4-hydrogen-medium";
        let mut id = None;
        let wrong = json!({"event":"init","conversation_id":CID,"init":{"model":"claude-opus","permission_mode":"request-review"}});
        assert!(inspect_event(&wrong, variant, &mut id, 1).is_err());
        let mut id = Some(CID.to_string());
        let tool = json!({"event":"step_update","step_update":{"conversation_id":CID, "step_type":"tool","tool_name":"run_command"}});
        assert!(matches!(
            inspect_event(&tool, variant, &mut id, 1),
            Err("antigravity_chat_tools_denied")
        ));
        let child = json!({"event":"step_update","step_update":{"conversation_id":CID, "step_type":"agent_response","subagent_info":{}}});
        assert!(matches!(
            inspect_event(&child, variant, &mut id, 1),
            Err("antigravity_chat_tools_denied")
        ));
    }
}
