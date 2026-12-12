//! Bridges to the user's installed, official agy CLI.

#[path = "antigravity_chat.rs"]
pub mod chat;
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    path::{Path, PathBuf},
    process::Stdio,
    sync::Mutex,
    time::Duration,
};
use tokio::{
    io::{AsyncRead, AsyncReadExt, AsyncWriteExt},
    process::Command,
    sync::oneshot,
};

const LIMIT: u64 = 512 * 1024;
type Draw = (String, oneshot::Sender<()>);
static DRAW: Mutex<Option<Draw>> = Mutex::new(None);

struct Active(String);
impl Drop for Active {
    fn drop(&mut self) {
        if let Ok(mut active) = DRAW.lock() {
            if active.as_ref().is_some_and(|(id, _)| *id == self.0) {
                *active = None;
            }
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatus {
    weekly_remaining: Option<u32>,
    short_window_remaining: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct DiagramModel {
    id: String,
    label: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagramModelCatalog {
    models: Vec<DiagramModel>,
    default_model: Option<String>,
    #[serde(flatten)]
    account: Option<AccountStatus>,
}

fn direct_gemini_model(id: &str) -> bool {
    // Only direct Gemini models are covered by the Gemini-only quota check.
    // Orchestrator aliases, partner routes, BYOK aliases, and unknown families
    // must not silently share that billing assertion.
    let fields: Vec<_> = id.split('-').collect();
    matches!(
        fields.as_slice(),
        [
            "gemini",
            "4",
            "hydrogen" | "carbon" | "neon",
            "low" | "medium" | "high" | "xhigh"
        ]
    )
}

fn parse_models(reply: &str) -> Result<Vec<DiagramModel>, &'static str> {
    // The official `agy models` output is one tab-separated ID and label
    // per line. Never pass arbitrary catalog text through to the command line.
    let mut models = Vec::<DiagramModel>::new();
    for (id, label) in reply.lines().filter_map(|row| row.split_once('\t')) {
        if !direct_gemini_model(id)
            || label.is_empty()
            || label.len() > 100
            || label.chars().any(char::is_control)
            || models.iter().any(|entry| entry.id == id)
        {
            continue;
        }
        models.push(DiagramModel {
            id: id.to_owned(),
            label: label.to_owned(),
        });
    }
    if models.is_empty() {
        Err("models_unavailable")
    } else {
        Ok(models)
    }
}

fn listed_model<'a>(
    models: &'a [DiagramModel],
    explicit: Option<&str>,
    cli_default: Option<&str>,
) -> Result<&'a DiagramModel, &'static str> {
    if let Some(id) = explicit {
        // Settings must store a canonical ID; only the CLI's own settings
        // may use the human-readable display name.
        return models
            .iter()
            .find(|model| model.id == id)
            .ok_or("model_unavailable");
    }
    let value = cli_default.ok_or("model_default_unverified")?;
    models
        .iter()
        .find(|model| model.id == value || model.label == value)
        .ok_or("model_default_unverified")
}

async fn catalog(home: &Path) -> Result<DiagramModelCatalog, &'static str> {
    let models = parse_models(&run_cli(home, &["models"], None, 20).await?)?;
    let cli = read_config(&home.join(".gemini/antigravity-cli/settings.json"))?;
    let default_model = listed_model(&models, None, cli["model"].as_str())
        .ok()
        .map(|model| model.id.clone());
    Ok(DiagramModelCatalog {
        models,
        default_model,
        account: None,
    })
}

fn read_config(path: &Path) -> Result<Value, &'static str> {
    let file = match std::fs::File::open(path) {
        Ok(file) => file,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Value::Null),
        Err(_) => return Err("configuration"),
    };
    let data = std::io::read_to_string(std::io::Read::take(file, LIMIT + 1))
        .map_err(|_| "configuration")?;
    if data.len() as u64 > LIMIT {
        return Err("configuration");
    }
    serde_json::from_str(&data).map_err(|_| "configuration")
}

fn meaningful(value: Option<&Value>) -> bool {
    match value {
        None | Some(Value::Null) => false,
        Some(Value::String(s)) => !s.trim().is_empty(),
        Some(Value::Bool(b)) => *b,
        Some(Value::Array(a)) => !a.is_empty(),
        Some(Value::Object(o)) => !o.is_empty(),
        Some(_) => true,
    }
}

fn check_config(home: &Path) -> Result<(), &'static str> {
    let cli = read_config(&home.join(".gemini/antigravity-cli/settings.json"))?;
    if ["modelProvider", "gcp", "customModelsConfig"]
        .iter()
        .any(|key| meaningful(cli.get(key)))
    {
        return Err("billing_mode");
    }
    Ok(())
}

// The CLI can start user-configured hooks or eager MCPs before model tool
// permissions apply, and global rules can otherwise be injected in prompts.
// Mask customizations only in the child mount namespace; do not change
// Antigravity's on-disk setup or copy its login.
fn isolated_command(cli: PathBuf, home: &Path, work: &Path) -> Result<Command, &'static str> {
    let gemini = home.join(".gemini");
    let root = gemini.join("config");
    let dirs = [
        root.join("plugins"),
        root.join("rules"),
        root.join("skills"),
        root.join("agents"),
        root.join("workflows"),
        root.join("sidecars"),
        gemini.join("skills"),
        gemini.join("antigravity-cli/skills"),
    ];
    let configs = [root.join("hooks.json"), root.join("mcp_config.json")];
    let rules = ["AGENTS.md", "GEMINI.md"]
        .into_iter()
        .flat_map(|name| [gemini.join(name), root.join(name)])
        .collect::<Vec<_>>();
    let extensions =
        dirs.iter().any(|p| p.is_dir()) || configs.iter().chain(&rules).any(|p| p.is_file());
    if !extensions {
        return Ok(Command::new(cli));
    }
    let bwrap = Path::new("/usr/bin/bwrap");
    if !cfg!(target_os = "linux") || !bwrap.is_file() {
        return Err("startup_extensions");
    }
    let empty = work.join("empty-settings.json");
    std::fs::write(&empty, "{}").map_err(|_| "cli_error")?;
    let blank = work.join("empty-rules.md");
    std::fs::write(&blank, "").map_err(|_| "cli_error")?;
    let mut cmd = Command::new(bwrap);
    cmd.args(["--bind", "/", "/", "--unshare-pid", "--die-with-parent"]);
    for dir in dirs.into_iter().filter(|p| p.is_dir()) {
        cmd.arg("--tmpfs").arg(dir);
    }
    for file in configs.into_iter().filter(|p| p.is_file()) {
        cmd.arg("--ro-bind").arg(&empty).arg(file);
    }
    for file in rules.into_iter().filter(|p| p.is_file()) {
        cmd.arg("--ro-bind").arg(&blank).arg(file);
    }
    cmd.arg("--").arg(cli);
    Ok(cmd)
}

fn find_cli(home: &Path) -> Result<PathBuf, &'static str> {
    if !cfg!(any(target_os = "linux", target_os = "macos")) {
        return Err("unsupported");
    }
    let candidates = [
        home.join(".local/bin/agy"),
        home.join(".antigravity/bin/agy"),
        PathBuf::from("/opt/homebrew/bin/agy"),
        PathBuf::from("/usr/local/bin/agy"),
        PathBuf::from("/usr/bin/agy"),
    ];
    candidates
        .into_iter()
        .find(|p| p.is_file())
        .ok_or("missing")
}

fn session_settings() -> String {
    json!({"modelProvider":"","useG1Credits":false,"permissions":{"deny":[
        "read_file(*)","write_file(*)","read_url(*)","execute_url(*)","command(*)","mcp(*)"
    ]}})
    .to_string()
}

async fn read_capped(reader: impl AsyncRead + Unpin) -> Result<String, &'static str> {
    let mut bytes = Vec::new();
    reader
        .take(LIMIT + 1)
        .read_to_end(&mut bytes)
        .await
        .map_err(|_| "cli_error")?;
    if bytes.len() as u64 > LIMIT {
        return Err("too_large");
    }
    String::from_utf8(bytes).map_err(|_| "cli_error")
}

async fn run_cli(
    home: &Path,
    args: &[&str],
    input: Option<&str>,
    seconds: u64,
) -> Result<String, &'static str> {
    let cli = find_cli(home)?;
    check_config(home)?;
    let work = tempfile::tempdir().map_err(|_| "cli_error")?;
    let mut command = isolated_command(cli, home, work.path())?;
    command
        .current_dir(work.path())
        .env_clear()
        .env("HOME", home)
        .env("PATH", "/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin")
        .env("LANG", "C.UTF-8")
        .args(["--mode", "plan", "--sandbox"])
        .arg("--settings")
        .arg(session_settings())
        .args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    command.stdin(if input.is_some() {
        Stdio::piped()
    } else {
        Stdio::null()
    });
    tokio::time::timeout(Duration::from_secs(seconds), async {
        let mut child = command.spawn().map_err(|_| "cli_error")?;
        let mut stdin = child.stdin.take();
        let stdout = child.stdout.take().ok_or("cli_error")?;
        let stderr = child.stderr.take().ok_or("cli_error")?;
        let communicate = async {
            if let (Some(mut writer), Some(line)) = (stdin.take(), input) {
                writer
                    .write_all(line.as_bytes())
                    .await
                    .map_err(|_| "cli_error")?;
                writer.shutdown().await.map_err(|_| "cli_error")?;
            }
            Ok(())
        };
        let (_, out, err) =
            tokio::try_join!(communicate, read_capped(stdout), read_capped(stderr))?;
        if child.wait().await.map_err(|_| "cli_error")?.success() {
            return Ok(out);
        }
        let lower = format!("{err}\n{out}").to_ascii_lowercase();
        if lower.contains("authentication required")
            || lower.contains("not authenticated")
            || lower.contains("login required")
        {
            Err("sign_in")
        } else if lower.contains("quota") || lower.contains("rate limit") {
            Err("quota")
        } else {
            Err("cli_error")
        }
    })
    .await
    .map_err(|_| "timeout")?
}

fn parse_usage(reply: &str) -> Result<AccountStatus, &'static str> {
    let response: Value = serde_json::from_str(reply).map_err(|_| "plan_unverified")?;
    if response["status"] != "SUCCESS" || response["command"]["name"] != "usage" {
        return Err("plan_unverified");
    }
    let groups = response["command"]["data"]["groups"]
        .as_array()
        .ok_or("plan_unverified")?;
    let buckets = groups
        .iter()
        .find(|group| group["name"] == "Gemini Models")
        .and_then(|g| g["buckets"].as_array())
        .ok_or("plan_unverified")?;
    let remaining = |id: &str| {
        buckets
            .iter()
            .find(|b| b["id"] == id)
            .and_then(|b| b["remaining_fraction"].as_f64())
            .filter(|x| (0.0..=1.0).contains(x))
            .map(|x| {
                if x > 0.0 {
                    ((x * 100.0).round() as u32).max(1)
                } else {
                    0
                }
            })
    };
    let result = AccountStatus {
        weekly_remaining: remaining("gemini-weekly"),
        short_window_remaining: remaining("gemini-5h"),
    };
    if result.weekly_remaining.is_none() && result.short_window_remaining.is_none() {
        return Err("plan_unverified");
    }
    Ok(result)
}

fn parse_diagram(reply: &str) -> Result<String, &'static str> {
    let mut result = None;
    for line in reply.lines().filter(|line| !line.trim().is_empty()) {
        let event: Value = serde_json::from_str(line).map_err(|_| "cli_error")?;
        if event["event"] == "result" {
            let r = &event["result"];
            if result.is_some() || r["status"] != "SUCCESS" || r["num_turns"].as_u64() != Some(1) {
                return Err("cli_error");
            }
            result = Some(
                r["response"]
                    .as_str()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .ok_or("empty")?
                    .to_owned(),
            );
        }
    }
    result.ok_or("empty")
}

async fn account(home: &Path) -> Result<AccountStatus, &'static str> {
    parse_usage(
        &run_cli(
            home,
            &[
                "-p",
                "/usage",
                "--output-format",
                "json",
                "--print-timeout",
                "15s",
            ],
            None,
            22,
        )
        .await?,
    )
}

#[tauri::command]
pub async fn antigravity_plan_status() -> Result<AccountStatus, &'static str> {
    account(&dirs::home_dir().ok_or("unsupported")?).await
}

#[tauri::command]
pub async fn antigravity_diagram_models() -> Result<DiagramModelCatalog, &'static str> {
    let home = dirs::home_dir().ok_or("unsupported")?;
    let (status, mut result) = tokio::try_join!(account(&home), catalog(&home))?;
    result.account = Some(status);
    Ok(result)
}

#[tauri::command]
pub async fn antigravity_draw(
    request_id: String,
    prompt: String,
    model: Option<String>,
) -> Result<String, &'static str> {
    if request_id.is_empty()
        || request_id.len() > 72
        || prompt.trim().is_empty()
        || prompt.len() > 32_768
    {
        return Err("invalid_prompt");
    }
    if model.as_deref().is_some_and(|id| !direct_gemini_model(id)) {
        return Err("model_unavailable");
    }
    let (send, receive) = oneshot::channel();
    {
        let mut active = DRAW.lock().map_err(|_| "cli_error")?;
        if active.is_some() {
            return Err("busy");
        }
        *active = Some((request_id.clone(), send));
    }
    let _active = Active(request_id);
    let home = dirs::home_dir().ok_or("unsupported")?;
    let job = async {
        let (status, catalog) = tokio::try_join!(account(&home), catalog(&home))?;
        if status.weekly_remaining == Some(0) || status.short_window_remaining == Some(0) {
            return Err("quota");
        }
        let selected = listed_model(
            &catalog.models,
            model.as_deref(),
            catalog.default_model.as_deref(),
        )?;
        let line = format!(
            "{}\n",
            json!({"event":"user","message":{"content":format!("Create one teaching diagram.\n\n{prompt}")}})
        );
        let reply = run_cli(
            &home,
            &[
                "--model",
                &selected.id,
                "--input-format",
                "stream-json",
                "--output-format",
                "stream-json",
                "--print-timeout",
                "105s",
            ],
            Some(&line),
            115,
        )
        .await?;
        parse_diagram(&reply)
    };
    tokio::select! { result = job => result, _ = receive => Err("cancelled") }
}

#[tauri::command]
pub fn antigravity_cancel(request_id: String) {
    if let Ok(mut active) = DRAW.lock() {
        if active.as_ref().is_some_and(|(id, _)| *id == request_id) {
            if let Some((id, signal)) = active.take() {
                let _ = signal.send(());
                // Leave cancellation cleanup to the task before admitting another draw.
                let (placeholder, _) = oneshot::channel();
                *active = Some((id, placeholder));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_picks_only_direct_gemini_rows_and_preserves_valid_cli_default() {
        let rows = concat!(
            "gemini-4-hydrogen-medium\tGemini 4 Hydrogen (Medium)\n",
            "gemini-4-neon-high\tGemini 4 Neon (High)\n",
            "gemini-4-neon-high\tDuplicate\n",
            "gemini-pro-orchestrator-neon\tOrchestrator\n",
            "claude-opus-5-5-high\tClaude Opus 5.5\n",
            "--model\tCLI option\n",
            "gemini-4-hydrogen-low\tInvalid\tLabel\n",
        );
        let models = parse_models(rows).unwrap();
        assert_eq!(models.len(), 2);
        assert_eq!(
            listed_model(&models, None, Some("Gemini 4 Hydrogen (Medium)"))
                .unwrap()
                .id,
            "gemini-4-hydrogen-medium"
        );
        assert_eq!(
            listed_model(&models, Some("gemini-4-neon-high"), None)
                .unwrap()
                .id,
            "gemini-4-neon-high"
        );
        assert_eq!(
            listed_model(
                &models,
                Some("gemini-4-neon-xhigh"),
                Some("gemini-4-neon-high")
            )
            .unwrap_err(),
            "model_unavailable"
        );
        assert_eq!(
            listed_model(&models, None, Some("Orchestrator")).unwrap_err(),
            "model_default_unverified"
        );
        assert!(parse_models("claude-opus-5-5-high\tClaude\n").is_err());
    }
    #[test]
    fn only_official_quota_envelopes_enable_draws() {
        let success = json!({"status":"SUCCESS","command":{"name":"usage","data":{"groups":[
            {"name":"Gemini Models","buckets":[{"id":"gemini-weekly","remaining_fraction":0.30},
                {"id":"gemini-5h","remaining_fraction":0.0}]}]}}});
        let status = parse_usage(&success.to_string()).unwrap();
        assert_eq!(status.weekly_remaining, Some(30));
        assert_eq!(status.short_window_remaining, Some(0));
        assert!(parse_usage(r#"{"status":"SUCCESS","response":"usage: paid"}"#).is_err());
    }
    #[test]
    fn one_headless_turn_returns_only_final_response() {
        assert_eq!(parse_diagram("{\"event\":\"step_update\"}\n{\"event\":\"result\",\"result\":{\"status\":\"SUCCESS\",\"num_turns\":1,\"response\":\" figure \"}}").unwrap(), "figure");
        assert!(parse_diagram(
            r#"{"event":"result","result":{"status":"ERROR","num_turns":1,"response":"no"}}"#
        )
        .is_err());
    }
    #[test]
    fn paid_routing_is_rejected() {
        let dir = tempfile::tempdir().unwrap();
        let settings = dir.path().join(".gemini/antigravity-cli/settings.json");
        std::fs::create_dir_all(settings.parent().unwrap()).unwrap();
        std::fs::write(&settings, r#"{"modelProvider":"gemini"}"#).unwrap();
        assert_eq!(check_config(dir.path()), Err("billing_mode"));
        std::fs::write(&settings, "{}").unwrap();
        assert_eq!(check_config(dir.path()), Ok(()));
    }
}
