//! Personal, interactive MiniMax M Plan adapter. Never uses Plethora's API
//! provider settings, environment credentials, a user-supplied URL, or PAYG
//! fallback. MiniMax documents these two separate endpoints at
//! https://www.minimax.io/m-plan and https://platform.minimax.io/docs/m-plan/other-tools.

use crate::utils::keychain::{keychain_enabled, KeyringIo, OsKeyring};
use reqwest::{redirect::Policy, Client, RequestBuilder, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::Duration;
use tokio::sync::oneshot;

const QUOTA_URL: &str = "https://www.minimax.io/v1/token_plan/remains";
const COMPLETION_URL: &str = "https://api.minimax.io/v1/chat/completions";
pub(super) const SERVICE: &str = "com.plethora.app.minimax-plan";
const ACCOUNT: &str = "minimax-m-plan-subscription-key";
const MODELS: &[(&str, &str)] = &[
    ("MiniMax-M4", "MiniMax M4"),
    ("MiniMax-M3.1-Flash", "MiniMax M3.1 Flash"),
];
const MAX_BODY: usize = 768 * 1024;
const MAX_INPUT: usize = 384 * 1024;
const MAX_OUTPUT_TOKENS: u32 = 16_384;
const DESKTOP: bool = cfg!(any(
    target_os = "linux",
    target_os = "macos",
    target_os = "windows"
));

static ACTIVE: Mutex<Option<(String, oneshot::Sender<()>)>> = Mutex::new(None);
static ACCOUNT_UPDATE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanStatus {
    available: bool,
    connected: bool,
    keychain_required: bool,
}

#[derive(Serialize)]
pub struct DisconnectResult {
    #[serde(rename = "remoteRevoked")]
    remote_revoked: bool,
}

#[derive(Serialize)]
pub struct Model {
    id: &'static str,
    name: &'static str,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Message {
    role: Role,
    content: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Role {
    System,
    User,
    Assistant,
}

#[derive(Serialize)]
pub struct Completion {
    text: String,
}

fn check_platform() -> Result<(), &'static str> {
    if !DESKTOP {
        Err("MiniMax plan connections require the desktop app.")
    } else if !keychain_enabled() {
        Err("Enable the Plethora OS keychain before connecting a MiniMax plan.")
    } else {
        Ok(())
    }
}

fn is_subscription_key(value: &str) -> bool {
    value.starts_with("sk-cp-")
        && (24..=512).contains(&value.len())
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn read_key(keyring: &dyn KeyringIo) -> Result<Option<String>, &'static str> {
    match keyring.get(SERVICE, ACCOUNT) {
        Ok(key) if is_subscription_key(&key) => Ok(Some(key)),
        Ok(_) => Err("Saved MiniMax key is not a plan key. Disconnect and reconnect."),
        // KeyringIo exposes stable Display output rather than the typed error.
        Err(error) if error == "keyring get: No matching entry found in secure storage" => Ok(None),
        Err(_) => Err("Couldn’t access the OS keychain. Unlock it and try again."),
    }
}

async fn stored_key() -> Result<Option<String>, &'static str> {
    check_platform()?;
    tokio::task::spawn_blocking(|| read_key(&OsKeyring))
        .await
        .map_err(|_| "Couldn’t access the OS keychain.")?
}

fn client(timeout: Duration) -> Result<Client, &'static str> {
    Client::builder()
        .https_only(true)
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(8))
        .timeout(timeout)
        .build()
        .map_err(|_| "Couldn’t start a secure MiniMax connection.")
}

fn request_error(error: reqwest::Error) -> &'static str {
    if error.is_timeout() {
        "MiniMax didn’t respond in time."
    } else {
        "Couldn’t reach MiniMax."
    }
}

async fn bounded_json(request: RequestBuilder) -> Result<Value, &'static str> {
    let mut reply = request.send().await.map_err(request_error)?;
    match reply.status() {
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => {
            return Err("MiniMax rejected this plan key. Reconnect using an active plan key.")
        }
        StatusCode::TOO_MANY_REQUESTS => {
            return Err("MiniMax rate or plan quota limit reached. No fallback was used.")
        }
        status if !status.is_success() => {
            return Err("MiniMax couldn’t complete the plan request.")
        }
        _ => {}
    }
    if reply
        .content_length()
        .is_some_and(|len| len > MAX_BODY as u64)
    {
        return Err("MiniMax returned a response too large to use.");
    }
    let mut body = Vec::new();
    while let Some(chunk) = reply.chunk().await.map_err(request_error)? {
        if body.len().saturating_add(chunk.len()) > MAX_BODY {
            return Err("MiniMax returned a response too large to use.");
        }
        body.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&body).map_err(|_| "MiniMax did not return a usable response.")
}

fn is_plan_eligible(response: &Value) -> bool {
    // A valid JSON response or a zero status alone does not establish an
    // entitlement. Require a recognized text pool; media-only rows cannot be
    // used for this text adapter. Do not interpret ambiguous quota counters.
    response
        .pointer("/base_resp/status_code")
        .and_then(Value::as_i64)
        == Some(0)
        && response
            .get("model_remains")
            .and_then(Value::as_array)
            .is_some_and(|pools| {
                pools.iter().any(|pool| {
                    pool.get("model_name")
                        .and_then(Value::as_str)
                        .is_some_and(|name| {
                            let name = name.to_ascii_lowercase();
                            name == "general"
                                || name.starts_with("minimax-m")
                                || name.starts_with("coding-plan")
                        })
                })
            })
}

async fn verify_plan(key: &str) -> Result<(), &'static str> {
    if !is_subscription_key(key) {
        return Err(
            "Enter a MiniMax subscription key beginning with sk-cp-, not a pay-as-you-go key.",
        );
    }
    let response = bounded_json(
        client(Duration::from_secs(15))?
            .get(QUOTA_URL)
            .bearer_auth(key)
            .header(reqwest::header::ACCEPT, "application/json"),
    )
    .await?;
    if !is_plan_eligible(&response) {
        return Err("MiniMax didn’t confirm an active text subscription for this key.");
    }
    Ok(())
}

fn parse_completion(value: &Value) -> Result<Completion, &'static str> {
    // The compatibility API can return errors in a 2xx envelope. Report only
    // our own safe strings; provider message/body might echo private data.
    match value
        .pointer("/base_resp/status_code")
        .and_then(Value::as_i64)
    {
        Some(0) | None => {}
        Some(2056) => return Err("MiniMax plan quota reached. No fallback was used."),
        _ => return Err("MiniMax couldn’t complete the plan request."),
    }
    if value
        .pointer("/choices/0/finish_reason")
        .and_then(Value::as_str)
        != Some("stop")
    {
        return Err("MiniMax didn’t finish a complete text response.");
    }
    let text = value
        .pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .filter(|text| !text.trim().is_empty())
        .ok_or("MiniMax returned no answer text.")?;
    Ok(Completion {
        text: text.to_string(),
    })
}

fn validate_turn(model: &str, messages: &[Message], request_id: &str) -> Result<(), &'static str> {
    if !MODELS.iter().any(|(allowed, _)| model == *allowed) {
        return Err("That model is not supported by this MiniMax plan connection.");
    }
    if request_id.is_empty()
        || request_id.len() > 128
        || !request_id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        || messages.is_empty()
        || messages.len() > 128
        || !messages
            .iter()
            .any(|m| matches!(m.role, Role::User) && !m.content.trim().is_empty())
        || messages.iter().map(|m| m.content.len()).sum::<usize>() > MAX_INPUT
    {
        return Err("The MiniMax text request is empty or too large.");
    }
    Ok(())
}

#[tauri::command]
pub async fn minimax_plan_status() -> Result<PlanStatus, &'static str> {
    let keychain_required = DESKTOP && !keychain_enabled();
    Ok(PlanStatus {
        available: DESKTOP,
        connected: DESKTOP && !keychain_required && stored_key().await?.is_some(),
        keychain_required,
    })
}

#[tauri::command]
pub async fn minimax_plan_connect(api_key: String) -> Result<PlanStatus, &'static str> {
    check_platform()?;
    let _guard = ACCOUNT_UPDATE.lock().await;
    let api_key = api_key.trim().to_owned();
    verify_plan(&api_key).await?;
    tokio::task::spawn_blocking(move || {
        OsKeyring.set(SERVICE, ACCOUNT, &api_key).map_err(|_| {
            "Couldn’t securely save the MiniMax key. Unlock the OS keychain and retry."
        })
    })
    .await
    .map_err(|_| "Couldn’t access the OS keychain.")??;
    Ok(PlanStatus {
        available: true,
        connected: true,
        keychain_required: false,
    })
}

#[tauri::command]
pub async fn minimax_plan_disconnect() -> Result<DisconnectResult, &'static str> {
    check_platform()?;
    let _guard = ACCOUNT_UPDATE.lock().await;
    if let Ok(active) = ACTIVE.lock() {
        if let Some((id, _)) = active.as_ref() {
            let id = id.clone();
            drop(active);
            minimax_plan_cancel(id);
        }
    }
    tokio::task::spawn_blocking(|| match OsKeyring.delete(SERVICE, ACCOUNT) {
        Ok(()) => Ok(()),
        Err(error) if error == "keyring delete: No matching entry found in secure storage" => {
            Ok(())
        }
        Err(_) => Err("Couldn’t remove the MiniMax key from the OS keychain."),
    })
    .await
    .map_err(|_| "Couldn’t access the OS keychain.")??;
    Ok(DisconnectResult {
        remote_revoked: false,
    })
}

#[tauri::command]
pub async fn minimax_plan_models() -> Result<Vec<Model>, &'static str> {
    let key = stored_key().await?.ok_or("Connect a MiniMax plan first.")?;
    verify_plan(&key).await?;
    // These are documented M-series plan text models, not the broader PAYG
    // catalog. MiniMax can still refuse a specific model on an older plan.
    Ok(MODELS.iter().map(|(id, name)| Model { id, name }).collect())
}

struct Active(String);
impl Drop for Active {
    fn drop(&mut self) {
        if let Ok(mut active) = ACTIVE.lock() {
            if active.as_ref().is_some_and(|(id, _)| id == &self.0) {
                *active = None;
            }
        }
    }
}

#[tauri::command]
pub fn minimax_plan_cancel(request_id: String) {
    if let Ok(mut active) = ACTIVE.lock() {
        if active.as_ref().is_some_and(|(id, _)| id == &request_id) {
            if let Some((id, sender)) = active.take() {
                let _ = sender.send(());
                // Don't admit a second turn until the existing one drops.
                *active = Some((id, oneshot::channel().0));
            }
        }
    }
}

#[tauri::command]
pub async fn minimax_plan_complete(
    model: String,
    messages: Vec<Message>,
    request_id: String,
    max_output_tokens: u32,
) -> Result<Completion, &'static str> {
    check_platform()?;
    validate_turn(&model, &messages, &request_id)?;
    let (send, receive) = oneshot::channel();
    {
        let mut active = ACTIVE.lock().map_err(|_| "MiniMax is unavailable.")?;
        if active.is_some() {
            return Err("A MiniMax plan request is already running.");
        }
        *active = Some((request_id.clone(), send));
    }
    let _active = Active(request_id);
    let job = async {
        let key = {
            let _guard = ACCOUNT_UPDATE.lock().await;
            stored_key().await?.ok_or("Connect a MiniMax plan first.")?
        };
        let body = json!({
            "model": model,
            "messages": messages,
            "stream": false,
            "max_completion_tokens": max_output_tokens.clamp(1, MAX_OUTPUT_TOKENS),
            "reasoning_effort": "low",
        });
        let response = bounded_json(
            client(Duration::from_secs(110))?
                .post(COMPLETION_URL)
                .bearer_auth(key)
                .json(&body),
        )
        .await?;
        parse_completion(&response)
    };
    tokio::select! {
        biased;
        _ = receive => Err("Stopped."),
        result = job => result,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::utils::keychain::testing::MemoryKeyring;

    #[test]
    fn credentials_are_subscription_shaped_and_never_use_general_api_key_slot() {
        let key = "sk-cp-example_fake_value_not_a_real_key";
        assert!(is_subscription_key(key));
        assert!(!is_subscription_key(
            "sk-api-example_fake_value_not_a_real_key"
        ));
        assert!(!is_subscription_key("sk-cp-example_fake_value\r\nheader"));
        let keyring = MemoryKeyring::default();
        keyring.set(SERVICE, ACCOUNT, key).unwrap();
        assert_eq!(read_key(&keyring).unwrap().as_deref(), Some(key));
    }

    #[test]
    fn only_verified_text_entitlements_connect() {
        for value in [
            json!({"base_resp":{"status_code":0}}),
            json!({"base_resp":{"status_code":1004},"model_remains":[{"model_name":"general"}]}),
            json!({"base_resp":{"status_code":0},"model_remains":[{"model_name":"MiniMax-H3"}]}),
        ] {
            assert!(!is_plan_eligible(&value));
        }
        assert!(is_plan_eligible(
            &json!({"base_resp":{"status_code":0},"model_remains":[{"model_name":"general"}]})
        ));
    }

    #[test]
    fn only_final_answer_content_is_returned() {
        let result = json!({"choices":[{"finish_reason":"stop","message":{"content":"An answer.","reasoning_content":"private"}}]});
        assert_eq!(parse_completion(&result).ok().unwrap().text, "An answer.");
        let partial =
            json!({"choices":[{"finish_reason":"length","message":{"content":"partial"}}]});
        assert!(parse_completion(&partial).is_err());
        assert!(parse_completion(&json!({"base_resp":{"status_code":2056}})).is_err());
    }

    #[test]
    fn payload_cannot_select_tools_or_unlisted_models() {
        let messages: Vec<Message> =
            serde_json::from_value(json!([{"role":"user","content":"What is gravity?"}])).unwrap();
        assert!(validate_turn("MiniMax-M4", &messages, "test-1").is_ok());
        assert!(validate_turn("H3", &messages, "test-1").is_err());
        assert!(serde_json::from_value::<Message>(json!({"role":"tool","content":"x"})).is_err());
        assert!(
            serde_json::from_value::<Message>(json!({"role":"user","content":"x","tools":[]}))
                .is_err()
        );
    }
}
