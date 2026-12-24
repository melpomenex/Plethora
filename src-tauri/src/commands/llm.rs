//! LLM Commands for Tauri with Streaming Support
use futures_util::StreamExt;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::ai::llm_policy::{
    resolve_request_policy, LlmRequestPolicy, PolicyResolutionInput, DEFAULT_MAX_OUTPUT_TOKENS,
};
use crate::ai::ollama_chat::{
    build_ollama_chat_body, classify_ollama_error, log_ollama_send, normalize_ollama_base_url,
    ollama_chat_url, ollama_show_url, ollama_tags_url, parse_ollama_show_details,
    sanitize_ollama_error, OllamaErrorKind, OllamaNativeResponse, OllamaNativeStreamChunk,
};
use crate::ai::prompt_budget::{
    assemble_context_with_budget, build_context_prompt as assemble_context_prompt, BudgetMessage,
    ContextBudgetInput,
};
use crate::ai::stream_registry::{StreamRequestRegistry, DEFAULT_MAX_STREAM_REQUESTS};

const DEFAULT_MAX_TOKENS: usize = DEFAULT_MAX_OUTPUT_TOKENS;

// Event names for streaming
const LLM_STREAM_CHUNK: &str = "llm:stream:chunk";
const LLM_STREAM_DONE: &str = "llm:stream:done";
const LLM_STREAM_ERROR: &str = "llm:stream:error";

/// Registry of in-flight `llm_stream_chat` requests so `llm_cancel_stream`
/// can abort them (design D7 cancellation). Entries are removed on every
/// terminal path; bounded to guard against leaks from panicked stream tasks.
static STREAM_REQUESTS: StreamRequestRegistry =
    StreamRequestRegistry::new(DEFAULT_MAX_STREAM_REQUESTS);

#[inline]
fn stream_event_payload(payload: impl Serialize, request_id: Option<&str>) -> serde_json::Value {
    let mut payload = serde_json::to_value(payload).unwrap_or(serde_json::Value::Null);
    if let (Some(request_id), Some(object)) = (request_id, payload.as_object_mut()) {
        object.insert(
            "requestId".to_string(),
            serde_json::Value::String(request_id.to_string()),
        );
    }
    payload
}

#[inline]
fn emit_stream_event(
    app: &AppHandle,
    event: &str,
    payload: impl Serialize,
    request_id: Option<&str>,
) {
    let payload = stream_event_payload(payload, request_id);
    if let Err(e) = app.emit(event, payload) {
        tracing::debug!(event, error = %e, "failed to emit LLM stream event");
    }
}

// Throttling for streamed token deltas: coalesce deltas before emitting an IPC
// event so we don't flood the frontend with one event per token.
const STREAM_FLUSH_INTERVAL: std::time::Duration = std::time::Duration::from_millis(40);
const STREAM_FLUSH_SIZE: usize = 256;

/// Flush accumulated streamed text to the frontend as a single `llm:stream:chunk`
/// event. Emits nothing (but still resets the flush timer) when the buffer is
/// empty. The payload shape matches the per-token events it replaces:
/// `{ "content": <text>, "done": <bool> }`.
#[inline]
fn flush_stream_chunk(
    app: &AppHandle,
    buf: &mut String,
    last_flush: &mut std::time::Instant,
    done: bool,
    request_id: Option<&str>,
) {
    if !buf.is_empty() {
        emit_stream_event(
            app,
            LLM_STREAM_CHUNK,
            serde_json::json!({
                "content": buf.as_str(),
                "done": done,
            }),
            request_id,
        );
        buf.clear();
    }
    *last_flush = std::time::Instant::now();
}

#[derive(Debug, Serialize)]
struct OpenAIRequest {
    model: String,
    messages: Vec<OpenAIMessage>,
    temperature: f64,
    max_tokens: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    stream: Option<bool>,
}

#[derive(Debug, Serialize)]
struct OpenAIMessage {
    role: String,
    content: OpenAIMessageContent,
}

#[derive(Debug, Serialize)]
#[serde(untagged)]
enum OpenAIMessageContent {
    Text(String),
    Parts(Vec<OpenAIContentPart>),
}

#[derive(Debug, Serialize)]
#[serde(tag = "type")]
enum OpenAIContentPart {
    #[serde(rename = "text")]
    Text { text: String },
    #[serde(rename = "image_url")]
    ImageUrl { image_url: OpenAIImageUrl },
}

#[derive(Debug, Serialize)]
struct OpenAIImageUrl {
    url: String,
}

#[derive(Debug, Deserialize)]
struct OpenAIResponse {
    #[serde(default)]
    choices: Vec<OpenAIChoice>,
    usage: Option<OpenAIUsage>,
}

#[derive(Debug, Deserialize)]
struct OpenAIChoice {
    message: OpenAIResponseMessageContent,
    #[serde(default)]
    finish_reason: Option<String>,
}

/// Tolerant assistant-message content. OpenAI-compatible providers (notably
/// OpenRouter, which fronts many upstream models) may return `content: null`
/// for tool-call-only / refusal / reasoning turns, or a multimodal parts
/// array instead of a plain string. Either way we keep the text.
#[derive(Debug, Deserialize)]
struct OpenAIResponseMessageContent {
    #[serde(default)]
    content: Option<OpenAIResponseContentValue>,
    /// Presence only is exposed; reasoning is never forwarded as final text.
    #[serde(default)]
    #[serde(alias = "reasoning")]
    reasoning_content: Option<String>,
    #[serde(default)]
    refusal: Option<serde_json::Value>,
    #[serde(default)]
    tool_calls: Option<Vec<serde_json::Value>>,
    #[serde(default)]
    function_call: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
#[serde(untagged)]
enum OpenAIResponseContentValue {
    Text(String),
    Parts(Vec<OpenAIResponseContentPart>),
}

#[derive(Debug, Deserialize)]
struct OpenAIResponseContentPart {
    #[serde(default, rename = "type")]
    content_type: Option<String>,
    #[serde(default)]
    text: Option<String>,
}

impl OpenAIResponseMessageContent {
    fn text(&self) -> String {
        match &self.content {
            Some(OpenAIResponseContentValue::Text(s)) => s.clone(),
            Some(OpenAIResponseContentValue::Parts(parts)) => parts
                .iter()
                .filter(|p| {
                    matches!(
                        p.content_type.as_deref(),
                        None | Some("text") | Some("output_text")
                    )
                })
                .filter_map(|p| p.text.clone())
                .collect::<Vec<_>>()
                .join(""),
            None => String::new(),
        }
    }
}

impl OpenAIResponse {
    fn into_llm_response(self) -> LLMResponse {
        let choice = self.choices.first();
        let content = choice.map(|c| c.message.text()).unwrap_or_default();
        let finish_reason = normalize_finish_reason(choice.and_then(|c| c.finish_reason.clone()));
        let response_kind = choice
            .map(|c| {
                let parts = match &c.message.content {
                    Some(OpenAIResponseContentValue::Parts(parts)) => parts.as_slice(),
                    _ => &[],
                };
                if c.message
                    .refusal
                    .as_ref()
                    .is_some_and(|v| !v.is_null() && v != "")
                    || matches!(
                        finish_reason.as_deref(),
                        Some("content_filter" | "safety" | "refusal")
                    )
                    || parts
                        .iter()
                        .any(|p| p.content_type.as_deref() == Some("refusal"))
                {
                    "refusal"
                } else if !content.trim().is_empty() {
                    "final-text"
                } else if c
                    .message
                    .tool_calls
                    .as_ref()
                    .is_some_and(|calls| !calls.is_empty())
                    || c.message.function_call.is_some()
                    || matches!(
                        finish_reason.as_deref(),
                        Some("tool_calls" | "function_call")
                    )
                {
                    "tool-only"
                } else if c
                    .message
                    .reasoning_content
                    .as_ref()
                    .is_some_and(|r| !r.trim().is_empty())
                    || parts.iter().any(|p| {
                        matches!(p.content_type.as_deref(), Some("reasoning" | "thinking"))
                    })
                {
                    "reasoning-only"
                } else {
                    "empty"
                }
            })
            .unwrap_or("empty");
        LLMResponse {
            content,
            finish_reason,
            response_kind: Some(response_kind.to_string()),
            usage: self.usage.map(|u| LLMUsage {
                prompt_tokens: u.prompt_tokens(),
                completion_tokens: u.completion_tokens(),
                total_tokens: u.total_tokens(),
                prompt_cache_hit_tokens: u.prompt_cache_hit_tokens,
                prompt_cache_miss_tokens: u.prompt_cache_miss_tokens,
            }),
        }
    }
}

#[derive(Debug, Deserialize)]
struct OpenAIUsage {
    #[serde(default)]
    prompt_tokens: Option<usize>,
    #[serde(default)]
    completion_tokens: Option<usize>,
    #[serde(default)]
    total_tokens: Option<usize>,
    // DeepSeek-specific: present only on DeepSeek responses. Reports how many
    // of `prompt_tokens` were served from DeepSeek's automatic disk-based
    // prompt cache (billed at a steep discount) vs. freshly processed.
    #[serde(default)]
    prompt_cache_hit_tokens: Option<usize>,
    #[serde(default)]
    prompt_cache_miss_tokens: Option<usize>,
}

impl OpenAIUsage {
    fn prompt_tokens(&self) -> usize {
        self.prompt_tokens.unwrap_or(0)
    }
    fn completion_tokens(&self) -> usize {
        self.completion_tokens.unwrap_or(0)
    }
    fn total_tokens(&self) -> usize {
        self.total_tokens.unwrap_or(0)
    }
}

/// Shorten a response body for inclusion in an error message (char-safe).
fn ellipsize_body(body: &str, max_chars: usize) -> String {
    if body.chars().count() <= max_chars {
        body.to_string()
    } else {
        let prefix: String = body.chars().take(max_chars).collect();
        format!("{}…", prefix)
    }
}

#[derive(Debug, Deserialize)]
struct OpenAIStreamChunk {
    #[serde(default)]
    id: Option<String>,
    #[serde(default)]
    choices: Vec<OpenAIStreamChoice>,
    #[serde(default)]
    usage: Option<OpenAIUsage>,
}

#[derive(Debug, Deserialize)]
struct OpenAIStreamChoice {
    #[serde(default)]
    delta: OpenAIStreamDelta,
    #[serde(default)]
    finish_reason: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
struct OpenAIStreamDelta {
    #[serde(default)]
    content: Option<String>,
    #[serde(default)]
    tool_calls: Option<Vec<serde_json::Value>>,
    #[serde(default)]
    function_call: Option<serde_json::Value>,
    #[serde(default)]
    reasoning_content: Option<String>,
    #[serde(default)]
    reasoning: Option<String>,
    #[serde(default)]
    refusal: Option<String>,
}

/// Remove one complete SSE line, retaining an incomplete line across network
/// reads so a provider record split at any byte boundary is not discarded.
fn take_complete_sse_line(buffer: &mut Vec<u8>) -> Option<String> {
    let newline = buffer.iter().position(|byte| *byte == b'\n')?;
    let bytes = buffer.drain(..=newline).collect::<Vec<_>>();
    let line = &bytes[..bytes.len().saturating_sub(1)];
    let line = line.strip_suffix(b"\r").unwrap_or(line);
    Some(String::from_utf8_lossy(line).into_owned())
}

#[derive(Debug, Serialize)]
struct AnthropicRequest {
    #[serde(skip_serializing_if = "Option::is_none")]
    system: Option<String>,
    model: String,
    messages: Vec<AnthropicMessage>,
    max_tokens: usize,
    temperature: f64,
    anthropic_version: String,
    stream: Option<bool>,
}

fn join_system_messages(messages: &[LLMMessage]) -> Option<String> {
    let text = messages
        .iter()
        .filter_map(|m| extract_text_from_message_content(&m.content))
        .collect::<Vec<_>>()
        .join("\n\n");
    if text.trim().is_empty() {
        None
    } else {
        Some(text)
    }
}

#[derive(Debug, Serialize)]
struct AnthropicMessage {
    role: String,
    content: AnthropicMessageContent,
}

#[derive(Debug, Serialize)]
#[serde(untagged)]
enum AnthropicMessageContent {
    Text(String),
    Parts(Vec<AnthropicInputContentPart>),
}

#[derive(Debug, Serialize)]
#[serde(tag = "type")]
enum AnthropicInputContentPart {
    #[serde(rename = "text")]
    Text { text: String },
    #[serde(rename = "image")]
    Image { source: AnthropicImageSource },
}

#[derive(Debug, Serialize)]
struct AnthropicImageSource {
    #[serde(rename = "type")]
    source_type: String,
    media_type: String,
    data: String,
}

#[derive(Debug, Deserialize)]
struct AnthropicResponse {
    #[serde(default)]
    content: Vec<AnthropicContent>,
    usage: Option<AnthropicUsage>,
    #[serde(default)]
    stop_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AnthropicContent {
    #[serde(default)]
    text: String,
    #[serde(rename = "type")]
    content_type: String,
}

#[derive(Debug, Deserialize)]
struct AnthropicUsage {
    input_tokens: usize,
    output_tokens: usize,
}

#[derive(Debug, Deserialize)]
struct AnthropicStreamChunk {
    #[serde(rename = "type")]
    chunk_type: String,
    index: Option<usize>,
    delta: Option<AnthropicStreamDelta>,
    text: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AnthropicStreamDelta {
    #[serde(rename = "type")]
    delta_type: String,
    text: Option<String>,
    #[serde(default)]
    stop_reason: Option<String>,
}

fn policy_or_default(
    provider: &str,
    max_tokens: usize,
    policy: Option<LlmRequestPolicy>,
) -> LlmRequestPolicy {
    if let Some(p) = policy {
        return p.clamped();
    }
    resolve_request_policy(&PolicyResolutionInput {
        provider: provider.to_string(),
        max_output_override: Some(if max_tokens == 0 {
            DEFAULT_MAX_TOKENS
        } else {
            max_tokens
        }),
        apply_ollama_default_guard: provider.eq_ignore_ascii_case("ollama"),
        ..Default::default()
    })
}

fn ollama_messages_json(messages: Vec<LLMMessage>) -> Result<serde_json::Value, String> {
    let messages = messages
        .into_iter()
        .map(|message| {
            let mut images = Vec::new();
            let content = match message.content {
                LLMMessageContent::Text(text) => text,
                LLMMessageContent::Parts(parts) => {
                    let mut text_parts = Vec::new();
                    for part in parts {
                        match part {
                            LLMMessageContentPart::Text { text } => text_parts.push(text),
                            LLMMessageContentPart::ImageUrl { image_url } => {
                                let (mime, data) = parse_data_url(&image_url).ok_or_else(|| {
                                    "Ollama image inputs must be provided as data URLs".to_string()
                                })?;
                                if !matches!(
                                    mime.as_str(),
                                    "image/png" | "image/jpeg" | "image/webp"
                                ) {
                                    return Err("Ollama image format is unsupported".to_string());
                                }
                                images.push(data);
                            }
                        }
                    }
                    text_parts.join("\n")
                }
            };
            let mut native = serde_json::json!({ "role": message.role, "content": content });
            if !images.is_empty() {
                native["images"] = serde_json::json!(images);
            }
            Ok(native)
        })
        .collect::<Result<Vec<_>, String>>()?;
    Ok(serde_json::Value::Array(messages))
}

fn resolve_policy_from_context(
    provider: &str,
    context: &LLMContextRequest,
    max_tokens: Option<usize>,
) -> LlmRequestPolicy {
    let legacy = context.context_window_tokens;
    if legacy.is_some()
        && context.max_output_tokens.is_none()
        && context.prompt_budget_tokens.is_none()
    {
        tracing::debug!(
            context_window_tokens = ?legacy,
            "legacy context_window_tokens used as prompt-budget hint"
        );
    }
    resolve_request_policy(&PolicyResolutionInput {
        provider: provider.to_string(),
        configured_context_override: context.configured_context_tokens,
        max_output_override: context.max_output_tokens.or(max_tokens),
        prompt_budget_hint: context.prompt_budget_tokens.or(legacy),
        apply_ollama_default_guard: provider.eq_ignore_ascii_case("ollama"),
        ..Default::default()
    })
}

fn budget_messages_from_llm(messages: &[LLMMessage]) -> Vec<BudgetMessage> {
    messages
        .iter()
        .map(|m| BudgetMessage {
            role: m.role.clone(),
            content: extract_text_from_message_content(&m.content).unwrap_or_default(),
        })
        .collect()
}

fn llm_messages_from_budget(messages: Vec<BudgetMessage>) -> Vec<LLMMessage> {
    messages
        .into_iter()
        .map(|m| LLMMessage {
            role: m.role,
            content: LLMMessageContent::Text(m.content),
        })
        .collect()
}

fn read_memory_file(app: &AppHandle) -> Option<String> {
    use tauri::Manager;
    let app_dir = app.path().app_data_dir().ok()?;
    let memory_file = app_dir.join("memories").join("MEMORY.md");
    if !memory_file.exists() {
        return None;
    }
    std::fs::read_to_string(&memory_file).ok()
}

/// Normalize a provider stop reason to the task-layer vocabulary: Anthropic's
/// "max_tokens" means truncation at the output cap, reported as "length".
fn normalize_finish_reason(reason: Option<String>) -> Option<String> {
    reason.map(|r| {
        if matches!(
            r.as_str(),
            "max_tokens" | "max_output_tokens" | "MAX_TOKENS"
        ) {
            "length".to_string()
        } else {
            r
        }
    })
}

// Only the main app's consent coordinator issues tickets. Keep requests short-lived,
// single-use and bound to the normalized route, including downstream model selection.
#[derive(Debug, PartialEq)]
struct DispatchRoute {
    provider: String,
    endpoint: String,
    model: Option<String>,
}

type Tickets = std::collections::HashMap<String, (DispatchRoute, std::time::Instant)>;
static DISPATCHES: std::sync::LazyLock<std::sync::Mutex<Tickets>> =
    std::sync::LazyLock::new(Default::default);

fn dispatch_route(
    provider: &str,
    endpoint: &str,
    model: Option<String>,
) -> Result<Option<DispatchRoute>, String> {
    let url = reqwest::Url::parse(endpoint).map_err(|_| "Invalid AI endpoint")?;
    if !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("AI endpoint must not contain credentials, a query or a fragment".into());
    }
    if matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"))
        && matches!(url.scheme(), "https" | "http")
    {
        return Ok(None);
    }
    if url.scheme() != "https" {
        return Err("Remote AI endpoints require HTTPS".into());
    }
    Ok(Some(DispatchRoute {
        provider: provider.into(),
        endpoint: url.into(),
        model,
    }))
}

#[tauri::command]
pub fn llm_authorize_dispatch(
    window: tauri::WebviewWindow,
    provider: String,
    base_url: Option<String>,
    model: Option<String>,
) -> Result<Option<String>, String> {
    if window.label() != "main" {
        return Err("Cloud permission requires the main window".into());
    }
    let endpoint = normalize_base_url(base_url, &provider);
    let Some(route) = dispatch_route(&provider, &endpoint, model)? else {
        return Ok(None);
    };
    let mut tickets = DISPATCHES.lock().map_err(|_| "AI dispatch unavailable")?;
    let now = std::time::Instant::now();
    tickets.retain(|_, (_, deadline)| *deadline > now);
    if tickets.len() >= 128 {
        return Err("Too many pending AI requests".into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    tickets.insert(
        id.clone(),
        (route, now + std::time::Duration::from_secs(10)),
    );
    Ok(Some(id))
}

#[tauri::command]
pub fn llm_revoke_dispatches() -> Result<(), String> {
    DISPATCHES
        .lock()
        .map_err(|_| "AI dispatch unavailable")?
        .clear();
    Ok(())
}

fn consume_dispatch(
    provider: &str,
    endpoint: &str,
    model: Option<String>,
    dispatch_ticket: Option<String>,
) -> Result<(), String> {
    let Some(route) = dispatch_route(provider, endpoint, model)? else {
        return Ok(());
    };
    let ticket = dispatch_ticket.ok_or("Missing cloud AI permission")?;
    let mut tickets = DISPATCHES.lock().map_err(|_| "AI dispatch unavailable")?;
    match tickets.remove(&ticket) {
        Some((expected, deadline)) if route == expected && deadline > std::time::Instant::now() => {
            Ok(())
        }
        _ => Err("Cloud AI permission is invalid or expired".into()),
    }
}

fn llm_client() -> Result<Client, String> {
    static SHARED_CLIENT: std::sync::OnceLock<Result<Client, String>> = std::sync::OnceLock::new();
    SHARED_CLIENT
        .get_or_init(|| {
            Client::builder()
                .redirect(reqwest::redirect::Policy::none())
                .connect_timeout(std::time::Duration::from_secs(20))
                .tcp_nodelay(true)
                .build()
                .map_err(|_| "Could not initialize model connection".to_string())
        })
        .clone()
}

#[cfg(test)]
mod dispatch_tests {
    use super::*;

    #[test]
    fn route_changes_replay_and_missing_permission_are_rejected() {
        let url = "https://api.openai.com/v1";
        let id = uuid::Uuid::new_v4().to_string();
        for endpoint in ["https://other.invalid/v1", url] {
            let route = dispatch_route("openai", url, None).unwrap().unwrap();
            DISPATCHES.lock().unwrap().insert(
                id.clone(),
                (
                    route,
                    std::time::Instant::now() + std::time::Duration::from_secs(10),
                ),
            );
            assert_eq!(
                consume_dispatch("openai", endpoint, None, Some(id.clone())).is_ok(),
                endpoint == url
            );
            assert!(consume_dispatch("openai", url, None, Some(id.clone())).is_err());
        }
        assert!(consume_dispatch("openai", url, None, None).is_err());
        assert!(consume_dispatch("ollama", "http://localhost:11434", None, None).is_ok());
        assert!(consume_dispatch("ollama", "http://localhost@other.invalid", None, None).is_err());
    }
}

// Non-streaming commands
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn llm_chat(
    provider: String,
    model: Option<String>,
    messages: Vec<LLMMessage>,
    temperature: f64,
    max_tokens: usize,
    api_key: Option<String>,
    base_url: Option<String>,
    policy: Option<LlmRequestPolicy>,
    task_managed_recovery: Option<bool>,
    pin_endpoint: Option<bool>,
    dispatch_ticket: Option<String>,
) -> Result<LLMResponse, String> {
    let client = if pin_endpoint == Some(true) {
        Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .no_proxy()
            .build()
            .map_err(|_| "Could not initialize pinned model connection".to_string())?
    } else {
        llm_client()?
    };
    let base_url = normalize_base_url(base_url, &provider);
    if provider == "custom" && base_url.is_empty() {
        return Err("Base URL is required for custom providers".to_string());
    }
    consume_dispatch(&provider, &base_url, model.clone(), dispatch_ticket)?;
    let model = normalize_model(model, &provider);
    if provider == "custom" && model.is_empty() {
        return Err("Model is required for custom providers".to_string());
    }
    let policy = policy_or_default(&provider, max_tokens, policy);
    let max_tokens = policy.max_output_tokens;
    let api_key = normalize_api_key(api_key);
    let requires_api_key = provider_requires_api_key(&provider, &base_url);

    if provider != "ollama" {
        validate_base_url_not_private(&base_url)
            .map_err(|e| format!("Base URL not allowed: {}", e))?;
    }

    if api_key.is_none() && requires_api_key {
        return Err("API key is required".to_string());
    }

    let result = match provider.as_str() {
        "openai" | "gemini" | "deepseek" | "custom" => {
            call_openai_with_key(
                &client,
                &model,
                messages,
                temperature,
                max_tokens,
                api_key.as_deref(),
                &base_url,
                task_managed_recovery.unwrap_or(false),
            )
            .await
        }
        "anthropic" => {
            call_anthropic_with_key(
                &client,
                &model,
                messages,
                temperature,
                max_tokens,
                &api_key.expect("anthropic API key required"),
                &base_url,
            )
            .await
        }
        "ollama" => {
            call_ollama_with_url(&client, &model, messages, temperature, &policy, &base_url).await
        }
        "openrouter" => {
            call_openrouter_with_key(
                &client,
                &model,
                messages,
                temperature,
                max_tokens,
                &api_key.expect("openrouter API key required"),
                &base_url,
            )
            .await
        }
        _ => Err(format!("Unknown provider: {}", provider)),
    };

    if pin_endpoint == Some(true) {
        result.map_err(|error| {
            // Provider error bodies can echo the original request. Keep only
            // a fixed diagnostic before crossing IPC into the shared logger.
            if error.to_ascii_lowercase().contains("timed out") {
                "Model request timed out".to_string()
            } else {
                "Pinned model request failed".to_string()
            }
        })
    } else {
        result
    }
}

fn prepare_context_chat(
    app: &AppHandle,
    provider: String,
    messages: Vec<LLMMessage>,
    context: &LLMContextRequest,
    max_tokens: Option<usize>,
) -> Result<(Vec<LLMMessage>, LlmRequestPolicy, usize), String> {
    let latest_user_message = messages
        .iter()
        .rev()
        .find(|message| message.role == "user")
        .and_then(|message| extract_text_from_message_content(&message.content));

    let policy = resolve_policy_from_context(&provider, context, max_tokens);
    let memory_content = if context.memory_enabled.unwrap_or(false) {
        read_memory_file(&app)
    } else {
        None
    };

    let last_user_idx = messages.iter().rposition(|m| m.role == "user");
    let (history_src, last_user, trailing) = match last_user_idx {
        Some(i) => (
            &messages[..i],
            Some(messages[i].clone()),
            &messages[i + 1..],
        ),
        None => (messages.as_slice(), None, &messages[0..0]),
    };

    let protected_system = messages
        .iter()
        .filter(|m| m.role == "system")
        .cloned()
        .collect::<Vec<_>>();
    let history = history_src
        .iter()
        .filter(|m| m.role != "system")
        .cloned()
        .collect::<Vec<_>>();
    let assembled = assemble_context_with_budget(
        &provider,
        &ContextBudgetInput {
            context_type: context.r#type.clone(),
            scope: context.scope.clone(),
            system_instruction: join_system_messages(&protected_system),
            document_id: context.document_id.clone(),
            url: context.url.clone(),
            selection: context.selection.clone(),
            content: context.content.clone(),
            memory_content,
            history: budget_messages_from_llm(&history),
            current_user_message: latest_user_message.clone(),
        },
        &policy,
    )
    .map_err(|overflow| overflow.user_message())?;

    let mut initial_messages = vec![LLMMessage {
        role: "system".to_string(),
        content: LLMMessageContent::Text(assembled.system_prompt),
    }];
    initial_messages.extend(llm_messages_from_budget(assembled.history));
    if let Some(user) = last_user {
        initial_messages.push(user);
    }
    initial_messages.extend(trailing.iter().filter(|m| m.role != "system").cloned());

    let estimated_prompt = assembled.estimated_prompt_tokens;
    Ok((initial_messages, policy, estimated_prompt))
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn llm_chat_with_context(
    app: AppHandle,
    provider: String,
    model: Option<String>,
    messages: Vec<LLMMessage>,
    context: LLMContextRequest,
    api_key: Option<String>,
    base_url: Option<String>,
    max_tokens: Option<usize>,
    dispatch_ticket: Option<String>,
) -> Result<LLMResponse, String> {
    let (initial_messages, policy, estimated_prompt) =
        prepare_context_chat(&app, provider.clone(), messages, &context, max_tokens)?;
    let send = || {
        llm_chat(
            provider.clone(),
            model.clone(),
            initial_messages.clone(),
            0.7,
            policy.max_output_tokens,
            api_key.clone(),
            base_url.clone(),
            Some(policy),
            None,
            None,
            dispatch_ticket.clone(),
        )
    };

    match send().await {
        Ok(response) => Ok(response),
        Err(error)
            if provider == "ollama"
                && classify_ollama_error(&error) == OllamaErrorKind::TransientEof =>
        {
            send().await.map_err(|retry_error| {
                sanitize_ollama_error(&retry_error, Some(&policy), Some(estimated_prompt))
            })
        }
        Err(error) if provider == "ollama" => Err(sanitize_ollama_error(
            &error,
            Some(&policy),
            Some(estimated_prompt),
        )),
        Err(error) => Err(error),
    }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn llm_stream_chat_with_context(
    app: AppHandle,
    provider: String,
    model: Option<String>,
    messages: Vec<LLMMessage>,
    context: LLMContextRequest,
    api_key: Option<String>,
    base_url: Option<String>,
    request_id: Option<String>,
    max_tokens: Option<usize>,
    pin_endpoint: Option<bool>,
    dispatch_ticket: Option<String>,
) -> Result<(), String> {
    let (messages, policy, _) =
        prepare_context_chat(&app, provider.clone(), messages, &context, max_tokens)?;
    llm_stream_chat(
        app,
        provider,
        model,
        messages,
        0.7,
        policy.max_output_tokens,
        api_key,
        base_url,
        request_id,
        Some(policy),
        pin_endpoint,
        None,
        dispatch_ticket,
    )
    .await
}

// Streaming command - emits events to frontend
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn llm_stream_chat(
    app: AppHandle,
    provider: String,
    model: Option<String>,
    messages: Vec<LLMMessage>,
    temperature: f64,
    max_tokens: usize,
    api_key: Option<String>,
    base_url: Option<String>,
    request_id: Option<String>,
    policy: Option<LlmRequestPolicy>,
    pin_endpoint: Option<bool>,
    ollama_figure_json: Option<bool>,
    dispatch_ticket: Option<String>,
) -> Result<(), String> {
    // Every frontend caller supplies an id so events can be correlated even
    // when several windows or chat surfaces stream at the same time.
    let request_id = request_id.filter(|id| !id.trim().is_empty());
    let client = if pin_endpoint == Some(true) {
        Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .no_proxy()
            .build()
            .map_err(|_| "Could not initialize pinned model connection".to_string())?
    } else {
        llm_client()?
    };
    let base_url = normalize_base_url(base_url, &provider);
    if provider == "custom" && base_url.is_empty() {
        emit_stream_event(
            &app,
            LLM_STREAM_ERROR,
            serde_json::json!({
                "error": "Base URL is required for custom providers"
            }),
            request_id.as_deref(),
        );
        return Err("Base URL is required for custom providers".to_string());
    }
    consume_dispatch(&provider, &base_url, model.clone(), dispatch_ticket)?;
    let model = normalize_model(model, &provider);
    if provider == "custom" && model.is_empty() {
        emit_stream_event(
            &app,
            LLM_STREAM_ERROR,
            serde_json::json!({
                "error": "Model is required for custom providers"
            }),
            request_id.as_deref(),
        );
        return Err("Model is required for custom providers".to_string());
    }
    let policy = policy_or_default(&provider, max_tokens, policy);
    let max_tokens = policy.max_output_tokens;
    let api_key = normalize_api_key(api_key);
    let requires_api_key = provider_requires_api_key(&provider, &base_url);

    if provider != "ollama" {
        validate_base_url_not_private(&base_url).map_err(|e| {
            emit_stream_event(
                &app,
                LLM_STREAM_ERROR,
                serde_json::json!({
                    "error": format!("Base URL not allowed: {}", e)
                }),
                request_id.as_deref(),
            );
            format!("Base URL not allowed: {}", e)
        })?;
    }

    if api_key.is_none() && requires_api_key {
        emit_stream_event(
            &app,
            LLM_STREAM_ERROR,
            serde_json::json!({
                "error": "API key is required"
            }),
            request_id.as_deref(),
        );
        return Err("API key is required".to_string());
    }

    // Cancellation support (design D7): register the stream so
    // `llm_cancel_stream` can abort it. Blank ids stream without
    // cancellation, matching callers that never pass a request id.
    let cancel_token = request_id
        .as_deref()
        .and_then(|id| STREAM_REQUESTS.register(id));

    let stream_fut = async {
        match provider.as_str() {
            "openai" | "gemini" | "deepseek" | "custom" => {
                stream_openai(
                    &app,
                    request_id.as_deref(),
                    &client,
                    &model,
                    messages,
                    temperature,
                    max_tokens,
                    api_key.as_deref(),
                    &base_url,
                )
                .await
            }
            "anthropic" => {
                stream_anthropic(
                    &app,
                    request_id.as_deref(),
                    &client,
                    &model,
                    messages,
                    temperature,
                    max_tokens,
                    &api_key.expect("anthropic API key required"),
                    &base_url,
                )
                .await
            }
            "ollama" => {
                stream_ollama(
                    &app,
                    request_id.as_deref(),
                    &client,
                    &model,
                    messages,
                    temperature,
                    &policy,
                    &base_url,
                    pin_endpoint == Some(true) && ollama_figure_json == Some(true),
                )
                .await
            }
            "openrouter" => {
                stream_openai(
                    &app,
                    request_id.as_deref(),
                    &client,
                    &model,
                    messages,
                    temperature,
                    max_tokens,
                    Some(api_key.as_deref().expect("openrouter API key required")),
                    &base_url,
                )
                .await
            }
            _ => {
                emit_stream_event(
                    &app,
                    LLM_STREAM_ERROR,
                    serde_json::json!({
                        "error": format!("Unknown provider: {}", provider)
                    }),
                    request_id.as_deref(),
                );
                Err(format!("Unknown provider: {}", provider))
            }
        }
    };

    // Cancellation owns a terminal event: if the cancel signal wins, the
    // stream future is dropped here (aborting the in-flight reqwest call, so
    // no further chunks are emitted) and we emit the single terminal
    // `llm:stream:error` with code "cancelled". `biased` with the stream
    // polled first keeps the guarantee one-sided: a stream that already
    // finished keeps its terminal event and a racing cancel becomes a no-op,
    // so at most one terminal event is ever emitted per request.
    let result = match (cancel_token, request_id.as_deref()) {
        (Some(mut token), Some(id)) => tokio::select! {
            biased;
            result = stream_fut => result,
            () = token.cancelled() => {
                emit_stream_event(
                    &app,
                    LLM_STREAM_ERROR,
                    serde_json::json!({
                        "error": "Stream cancelled",
                        "code": "cancelled",
                    }),
                    Some(id),
                );
                Ok(())
            }
        },
        (_, _) => stream_fut.await,
    };

    // Terminal cleanup: no-op when cancel already removed the entry, which
    // prevents a second terminal claim for this request id.
    if let Some(id) = request_id.as_deref() {
        STREAM_REQUESTS.complete(id);
    }

    result
}

/// Cancel an in-flight [`llm_stream_chat`] request (design D7).
///
/// When a live request is cancelled, its reqwest stream is aborted and the
/// stream task emits a single terminal `llm:stream:error` event with
/// `code: "cancelled"` (mirroring the on-device cancel semantics). Returns
/// `true` when a live request was cancelled; `false` means the id is unknown
/// or the stream already finished — a no-op with no event emitted.
#[tauri::command]
pub async fn llm_cancel_stream(request_id: String) -> Result<bool, String> {
    Ok(STREAM_REQUESTS.cancel(&request_id))
}

#[allow(clippy::too_many_arguments)]
async fn stream_openai(
    app: &AppHandle,
    request_id: Option<&str>,
    client: &Client,
    model: &str,
    messages: Vec<LLMMessage>,
    temperature: f64,
    max_tokens: usize,
    api_key: Option<&str>,
    base_url: &str,
) -> Result<(), String> {
    let request = OpenAIRequest {
        model: model.to_string(),
        messages: map_openai_messages(messages)?,
        temperature,
        max_tokens,
        stream: Some(true),
    };

    let response = send_openai_compatible_post(client, base_url, "/chat/completions", api_key, &request)
        .await
        .map_err(|e| {
            emit_stream_event(
                app,
                LLM_STREAM_ERROR,
                serde_json::json!({
                    "error": format!("OpenAI API request failed: {}", e)
                }),
                request_id,
            );
            format!("OpenAI API request failed: {}", e)
        })?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        emit_stream_event(
            app,
            LLM_STREAM_ERROR,
            serde_json::json!({
                "error": format!("OpenAI API error ({}): {}", status, error_text)
            }),
            request_id,
        );
        return Err(format!("OpenAI API error ({}): {}", status, error_text));
    }

    let mut stream = response.bytes_stream();
    let mut buffer = Vec::new();
    let mut chunk_buf = String::new();
    let mut last_flush = std::time::Instant::now();
    let mut finish_reason: Option<String> = None;
    let mut usage: Option<OpenAIUsage> = None;
    let mut has_answer = false;
    let mut has_tool = false;
    let mut has_reasoning = false;
    let mut has_refusal = false;
    let mut stream_error = None;
    // Some OpenAI-compatible gateways finish the answer but leave the SSE
    // connection open. Allow a short trailer for usage or a provider error,
    // then finish locally rather than waiting until the caller cancels.
    let trailer_deadline = std::sync::Mutex::new(None::<tokio::time::Instant>);

    let mut consume_line = |line: &str| -> bool {
        let Some(data) = line.trim().strip_prefix("data:").map(str::trim) else {
            return false;
        };
        if data == "[DONE]" {
            return true;
        }
        // OpenRouter may report a provider error after sending HTTP 200.
        // Preserve only the numeric status and a recognized rate-limit class.
        if data.contains("\"error\"") {
            if let Ok(value) = serde_json::from_str::<serde_json::Value>(data) {
                if let Some(error) = value.get("error").filter(|v| v.is_object()) {
                    let code = error.get("code").and_then(|v| {
                        v.as_u64().or_else(|| v.as_str()?.parse().ok())
                    }).filter(|code| (400..=599).contains(code));
                    let upstream = error.pointer("/metadata/limit_source").and_then(|v| v.as_str())
                        == Some("upstream_provider_shared_pool");
                    stream_error = Some(match code {
                        Some(code) if upstream => format!(
                            "OpenAI API error ({}): {}", code,
                            r#"{"error":{"metadata":{"limit_source":"upstream_provider_shared_pool"}}}"#
                        ),
                        Some(code) => format!("OpenAI API error ({}):", code),
                        None => "OpenAI-compatible provider interrupted the model stream.".into(),
                    });
                    return true;
                }
            }
        }
        let Ok(chunk_data) = serde_json::from_str::<OpenAIStreamChunk>(data) else {
            return false;
        };
        if chunk_data.usage.is_some() {
            usage = chunk_data.usage;
        }
        if let Some(choice) = chunk_data.choices.first() {
            if let Some(reason) = &choice.finish_reason {
                finish_reason = Some(reason.clone());
                let mut trailer = trailer_deadline.lock().unwrap();
                if trailer.is_none() && matches!(reason.as_str(),
                    "stop" | "end_turn" | "stop_sequence" | "completed" | "length" |
                    "max_tokens" | "max_output_tokens" | "content_filter" | "refusal" |
                    "tool_calls" | "function_call")
                {
                    *trailer = Some(tokio::time::Instant::now() + std::time::Duration::from_secs(2));
                }
            }
            if let Some(content) = &choice.delta.content {
                if !content.is_empty() {
                    has_answer = true;
                    chunk_buf.push_str(content);
                }
            }
            has_tool |= choice
                .delta
                .tool_calls
                .as_ref()
                .is_some_and(|calls| !calls.is_empty())
                || choice.delta.function_call.is_some();
            has_reasoning |= choice
                .delta
                .reasoning_content
                .as_ref()
                .is_some_and(|text| !text.is_empty())
                || choice
                    .delta
                    .reasoning
                    .as_ref()
                    .is_some_and(|text| !text.is_empty());
            has_refusal |= choice
                .delta
                .refusal
                .as_ref()
                .is_some_and(|text| !text.is_empty());
            if choice.finish_reason.is_some()
                || last_flush.elapsed() >= STREAM_FLUSH_INTERVAL
                || chunk_buf.chars().count() >= STREAM_FLUSH_SIZE
            {
                flush_stream_chunk(app, &mut chunk_buf, &mut last_flush, false, request_id);
            }
        }
        false
    };

    'stream: loop {
        let deadline = *trailer_deadline.lock().unwrap();
        let next = match deadline {
            Some(deadline) => match tokio::time::timeout_at(deadline, stream.next()).await {
                Ok(next) => next,
                Err(_) => break,
            },
            None => stream.next().await,
        };
        let Some(item) = next else { break; };
        let chunk = item.map_err(|e| {
            emit_stream_event(
                app,
                LLM_STREAM_ERROR,
                serde_json::json!({ "error": format!("Stream error: {}", e) }),
                request_id,
            );
            format!("Stream error: {}", e)
        })?;
        buffer.extend_from_slice(&chunk);
        while let Some(line) = take_complete_sse_line(&mut buffer) {
            if consume_line(&line) {
                break 'stream;
            }
        }
    }
    if !buffer.is_empty() {
        let final_line = String::from_utf8_lossy(&buffer).into_owned();
        consume_line(&final_line);
    }
    drop(consume_line);
    if let Some(error) = stream_error {
        emit_stream_event(app, LLM_STREAM_ERROR, serde_json::json!({ "error": &error }), request_id);
        return Err(error);
    }

    flush_stream_chunk(app, &mut chunk_buf, &mut last_flush, false, request_id);
    let response_kind = if has_refusal
        || matches!(
            finish_reason.as_deref(),
            Some("refusal" | "content_filter" | "safety")
        ) {
        "refusal"
    } else if has_answer {
        "final-text"
    } else if has_tool
        || matches!(
            finish_reason.as_deref(),
            Some("tool_calls" | "function_call")
        )
    {
        "tool-only"
    } else if has_reasoning {
        "reasoning-only"
    } else {
        "empty"
    };
    let usage = usage.map(|usage| {
        serde_json::json!({
            "promptTokens": usage.prompt_tokens(),
            "completionTokens": usage.completion_tokens(),
            "totalTokens": usage.total_tokens(),
            "promptCacheHitTokens": usage.prompt_cache_hit_tokens,
            "promptCacheMissTokens": usage.prompt_cache_miss_tokens,
        })
    });
    emit_stream_event(
        app,
        LLM_STREAM_DONE,
        serde_json::json!({ "finishReason": normalize_finish_reason(finish_reason), "responseKind": response_kind, "usage": usage }),
        request_id,
    );
    Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn stream_anthropic(
    app: &AppHandle,
    request_id: Option<&str>,
    client: &Client,
    model: &str,
    messages: Vec<LLMMessage>,
    temperature: f64,
    max_tokens: usize,
    api_key: &str,
    base_url: &str,
) -> Result<(), String> {
    // Filter out system messages for Anthropic
    let (system_message, chat_messages): (Vec<_>, Vec<_>) =
        messages.into_iter().partition(|m| m.role == "system");

    let anthropic_messages = map_anthropic_messages(chat_messages)?;

    let request = AnthropicRequest {
        system: join_system_messages(&system_message),
        model: model.to_string(),
        messages: anthropic_messages,
        max_tokens,
        temperature,
        anthropic_version: "2023-06-01".to_string(),
        stream: Some(true),
    };

    let response = client
        .post(format!("{}/messages", base_url))
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .header("content-type", "application/json")
        .json(&request)
        .send()
        .await
        .map_err(|e| {
            emit_stream_event(
                app,
                LLM_STREAM_ERROR,
                serde_json::json!({
                    "error": format!("Anthropic API request failed: {}", e)
                }),
                request_id,
            );
            format!("Anthropic API request failed: {}", e)
        })?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        emit_stream_event(
            app,
            LLM_STREAM_ERROR,
            serde_json::json!({
                "error": format!("Anthropic API error ({}): {}", status, error_text)
            }),
            request_id,
        );
        return Err(format!("Anthropic API error ({}): {}", status, error_text));
    }

    let mut stream = response.bytes_stream();
    let mut buffer = Vec::new();
    let mut chunk_buf = String::new();
    let mut last_flush = std::time::Instant::now();
    let mut finish_reason: Option<String> = None;
    let mut saw_answer = false;
    let mut saw_error = false;
    let mut consume_line = |line: &str| -> bool {
        let Some(data) = line.trim().strip_prefix("data:").map(str::trim) else {
            return false;
        };
        let Ok(chunk_data) = serde_json::from_str::<AnthropicStreamChunk>(data) else {
            return false;
        };
        match chunk_data.chunk_type.as_str() {
            "content_block_delta" => {
                if let Some(delta) = chunk_data.delta {
                    if delta.delta_type == "text_delta" {
                        if let Some(text) = delta.text.filter(|text| !text.is_empty()) {
                            saw_answer = true;
                            chunk_buf.push_str(&text);
                            if last_flush.elapsed() >= STREAM_FLUSH_INTERVAL
                                || chunk_buf.chars().count() >= STREAM_FLUSH_SIZE
                            {
                                flush_stream_chunk(
                                    app,
                                    &mut chunk_buf,
                                    &mut last_flush,
                                    false,
                                    request_id,
                                );
                            }
                        }
                    }
                }
            }
            "message_delta" => {
                if let Some(reason) = chunk_data.delta.and_then(|delta| delta.stop_reason) {
                    finish_reason = Some(if reason == "max_tokens" {
                        "length".to_string()
                    } else {
                        reason
                    });
                }
            }
            "message_stop" => return true,
            "error" => {
                flush_stream_chunk(app, &mut chunk_buf, &mut last_flush, false, request_id);
                emit_stream_event(
                    app,
                    LLM_STREAM_ERROR,
                    serde_json::json!({ "error": "Anthropic streaming error" }),
                    request_id,
                );
                saw_error = true;
                return true;
            }
            _ => {}
        }
        false
    };

    'stream: while let Some(item) = stream.next().await {
        let chunk = item.map_err(|e| {
            emit_stream_event(
                app,
                LLM_STREAM_ERROR,
                serde_json::json!({ "error": format!("Stream error: {}", e) }),
                request_id,
            );
            format!("Stream error: {}", e)
        })?;
        buffer.extend_from_slice(&chunk);
        while let Some(line) = take_complete_sse_line(&mut buffer) {
            if consume_line(&line) {
                break 'stream;
            }
        }
    }
    if !buffer.is_empty() {
        let final_line = String::from_utf8_lossy(&buffer).into_owned();
        consume_line(&final_line);
    }
    drop(consume_line);
    if saw_error {
        return Err("Anthropic streaming error".to_string());
    }
    flush_stream_chunk(app, &mut chunk_buf, &mut last_flush, false, request_id);
    let response_kind = if saw_answer { "final-text" } else { "empty" };
    emit_stream_event(
        app,
        LLM_STREAM_DONE,
        serde_json::json!({ "finishReason": finish_reason, "responseKind": response_kind }),
        request_id,
    );
    Ok(())
}

async fn stream_ollama(
    app: &AppHandle,
    request_id: Option<&str>,
    client: &Client,
    model: &str,
    messages: Vec<LLMMessage>,
    temperature: f64,
    policy: &LlmRequestPolicy,
    base_url: &str,
    figure_json: bool,
) -> Result<(), String> {
    let messages_json = ollama_messages_json(messages)?;
    let mut request = build_ollama_chat_body(model, &messages_json, true, policy, temperature);
    if figure_json {
        request["think"] = serde_json::Value::Bool(false);
        request["format"] = serde_json::Value::String("json".to_string());
    }
    log_ollama_send("ollama", model, policy, 0);

    let emit_sanitized = |error: &str| {
        let sanitized = sanitize_ollama_error(error, Some(policy), None);
        emit_stream_event(
            app,
            LLM_STREAM_ERROR,
            serde_json::json!({ "error": sanitized }),
            request_id,
        );
        sanitized
    };

    let response = client
        .post(ollama_chat_url(base_url))
        .json(&request)
        .send()
        .await
        .map_err(|e| emit_sanitized(&format!("Ollama API request failed: {}", e)))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        tracing::debug!(status = %status, "ollama stream error (raw body omitted from user event)");
        return Err(emit_sanitized(&format!(
            "Ollama API error ({}): {}",
            status, error_text
        )));
    }

    let mut stream = response.bytes_stream();
    let mut buffer = Vec::new();
    let mut chunk_buf = String::new();
    let mut last_flush = std::time::Instant::now();

    while let Some(item) = stream.next().await {
        let chunk = item.map_err(|e| emit_sanitized(&format!("Stream error: {}", e)))?;
        buffer.extend_from_slice(&chunk);

        let data = String::from_utf8_lossy(&buffer);
        let mut consumed = 0usize;
        for line in data.split_inclusive('\n') {
            if !line.ends_with('\n') {
                break;
            }
            consumed += line.len();
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let json_str = line.strip_prefix("data: ").unwrap_or(line);
            if json_str == "[DONE]" {
                continue;
            }
            if let Ok(chunk_data) = serde_json::from_str::<OllamaNativeStreamChunk>(json_str) {
                if let Some(content) = chunk_data.delta_content() {
                    chunk_buf.push_str(content);
                    if last_flush.elapsed() >= STREAM_FLUSH_INTERVAL
                        || chunk_buf.chars().count() >= STREAM_FLUSH_SIZE
                    {
                        flush_stream_chunk(app, &mut chunk_buf, &mut last_flush, false, request_id);
                    }
                }
                if chunk_data.done {
                    let finish_reason = chunk_data
                        .done_reason
                        .clone()
                        .unwrap_or_else(|| "stop".to_string());
                    flush_stream_chunk(app, &mut chunk_buf, &mut last_flush, true, request_id);
                    emit_stream_event(
                        app,
                        LLM_STREAM_DONE,
                        serde_json::json!({ "finishReason": finish_reason }),
                        request_id,
                    );
                    return Ok(());
                }
            }
        }
        if consumed > 0 {
            buffer.drain(..consumed);
        }
    }

    flush_stream_chunk(app, &mut chunk_buf, &mut last_flush, false, request_id);
    emit_stream_event(app, LLM_STREAM_DONE, serde_json::json!({}), request_id);
    Ok(())
}

#[tauri::command]
pub async fn llm_get_models(
    provider: String,
    api_key: Option<String>,
    base_url: Option<String>,
) -> Result<Vec<ModelInfo>, String> {
    match provider.as_str() {
        "gemini" => {
            let api_key =
                normalize_api_key(api_key).ok_or_else(|| "API key is required".to_string())?;
            let client = llm_client()?;
            let url = normalize_base_url(base_url, "gemini");
            fetch_openai_compatible_models(&client, &url, Some(&api_key)).await
        }
        "deepseek" => {
            let normalized_api_key = normalize_api_key(api_key);
            let client = llm_client()?;
            let url = normalize_base_url(base_url, "deepseek");
            let fallback_models = || {
                Ok(vec![
                    ModelInfo {
                        reasoning: None,
                        id: "deepseek-chat".to_string(),
                        name: "DeepSeek Chat (V3)".to_string(),
                        context_length: Some(64000),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.00027),
                            completion: Some(0.0011),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: Some(0.00007),
                            cache_write: None,
                        }),
                    },
                    ModelInfo {
                        reasoning: None,
                        id: "deepseek-reasoner".to_string(),
                        name: "DeepSeek Reasoner (R1)".to_string(),
                        context_length: Some(64000),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.00055),
                            completion: Some(0.00219),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: Some(0.00014),
                            cache_write: None,
                        }),
                    },
                ])
            };

            match normalized_api_key {
                // With a key present, this is a live "Refresh Models" request: report the
                // real fetch error instead of silently masking it behind the fallback list,
                // which would otherwise look like a successful refresh while actually
                // showing stale, hardcoded model names.
                Some(api_key) => {
                    fetch_openai_compatible_models(&client, &url, Some(&api_key)).await
                }
                None => fallback_models(),
            }
        }
        "custom" => {
            let url = normalize_base_url(base_url, "custom");
            if url.is_empty() {
                return Err("Base URL is required for custom providers".to_string());
            }
            validate_base_url_not_private(&url)
                .map_err(|e| format!("Base URL not allowed: {}", e))?;
            let normalized_api_key = normalize_api_key(api_key);
            let client = llm_client()?;
            fetch_openai_compatible_models(&client, &url, normalized_api_key.as_deref()).await
        }
        "openai" => {
            let normalized_api_key = normalize_api_key(api_key.clone());
            if normalized_api_key.is_some()
                || provider_allows_keyless_access(
                    "openai",
                    &normalize_base_url(base_url.clone(), "openai"),
                )
            {
                let client = llm_client()?;
                let url = normalize_base_url(base_url, "openai");
                fetch_openai_compatible_models(&client, &url, normalized_api_key.as_deref()).await
            } else {
                Ok(vec![
                    ModelInfo {
                        reasoning: None,
                        id: "gpt-4o".to_string(),
                        name: "GPT-4o".to_string(),
                        context_length: Some(128000),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.0025),
                            completion: Some(0.01),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: None,
                            cache_write: None,
                        }),
                    },
                    ModelInfo {
                        reasoning: None,
                        id: "gpt-4o-mini".to_string(),
                        name: "GPT-4o Mini".to_string(),
                        context_length: Some(128000),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.00015),
                            completion: Some(0.0006),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: None,
                            cache_write: None,
                        }),
                    },
                    ModelInfo {
                        reasoning: None,
                        id: "gpt-4-turbo".to_string(),
                        name: "GPT-4 Turbo".to_string(),
                        context_length: Some(128000),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.01),
                            completion: Some(0.03),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: None,
                            cache_write: None,
                        }),
                    },
                    ModelInfo {
                        reasoning: None,
                        id: "gpt-3.5-turbo".to_string(),
                        name: "GPT-3.5 Turbo".to_string(),
                        context_length: Some(16385),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.0005),
                            completion: Some(0.0015),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: None,
                            cache_write: None,
                        }),
                    },
                ])
            }
        }
        "anthropic" => {
            let normalized_api_key = normalize_api_key(api_key);
            if let Some(api_key) = normalized_api_key.as_deref() {
                let client = llm_client()?;
                let url = normalize_base_url(base_url, "anthropic");
                match fetch_anthropic_models(&client, &url, api_key).await {
                    Ok(models) => Ok(models),
                    Err(_) => Ok(vec![
                        ModelInfo {
                            reasoning: None,
                            id: "claude-3-5-sonnet-20241022".to_string(),
                            name: "Claude 3.5 Sonnet".to_string(),
                            context_length: Some(200000),
                            pricing: Some(ModelPricing {
                                prompt: Some(0.003),
                                completion: Some(0.015),
                                request: None,
                                image: None,
                                web_search: None,
                                cache_read: Some(0.0003),
                                cache_write: Some(0.00375),
                            }),
                        },
                        ModelInfo {
                            reasoning: None,
                            id: "claude-3-5-haiku-20241022".to_string(),
                            name: "Claude 3.5 Haiku".to_string(),
                            context_length: Some(200000),
                            pricing: Some(ModelPricing {
                                prompt: Some(0.0008),
                                completion: Some(0.004),
                                request: None,
                                image: None,
                                web_search: None,
                                cache_read: Some(0.00008),
                                cache_write: Some(0.001),
                            }),
                        },
                        ModelInfo {
                            reasoning: None,
                            id: "claude-3-opus-20240229".to_string(),
                            name: "Claude 3 Opus".to_string(),
                            context_length: Some(200000),
                            pricing: Some(ModelPricing {
                                prompt: Some(0.015),
                                completion: Some(0.075),
                                request: None,
                                image: None,
                                web_search: None,
                                cache_read: Some(0.0015),
                                cache_write: Some(0.01875),
                            }),
                        },
                    ]),
                }
            } else {
                Ok(vec![
                    ModelInfo {
                        reasoning: None,
                        id: "claude-3-5-sonnet-20241022".to_string(),
                        name: "Claude 3.5 Sonnet".to_string(),
                        context_length: Some(200000),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.003),
                            completion: Some(0.015),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: Some(0.0003),
                            cache_write: Some(0.00375),
                        }),
                    },
                    ModelInfo {
                        reasoning: None,
                        id: "claude-3-5-haiku-20241022".to_string(),
                        name: "Claude 3.5 Haiku".to_string(),
                        context_length: Some(200000),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.0008),
                            completion: Some(0.004),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: Some(0.00008),
                            cache_write: Some(0.001),
                        }),
                    },
                    ModelInfo {
                        reasoning: None,
                        id: "claude-3-opus-20240229".to_string(),
                        name: "Claude 3 Opus".to_string(),
                        context_length: Some(200000),
                        pricing: Some(ModelPricing {
                            prompt: Some(0.015),
                            completion: Some(0.075),
                            request: None,
                            image: None,
                            web_search: None,
                            cache_read: Some(0.0015),
                            cache_write: Some(0.01875),
                        }),
                    },
                ])
            }
        }
        "ollama" => {
            let client = llm_client()?;
            let url = normalize_ollama_base_url(&normalize_base_url(base_url, "ollama"));
            fetch_ollama_models(&client, &url).await
        }
        "openrouter" => {
            let api_key = normalize_api_key(api_key);
            if let Some(key) = api_key {
                let client = llm_client()?;
                let url = normalize_base_url(base_url, "openrouter");
                return fetch_openrouter_models(&client, &url, &key).await;
            }
            // Fallback to default list with approximate pricing
            Ok(vec![
                ModelInfo {
                    reasoning: None,
                    id: "anthropic/claude-3.5-sonnet".to_string(),
                    name: "Claude 3.5 Sonnet".to_string(),
                    context_length: Some(200000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.003),
                        completion: Some(0.015),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "anthropic/claude-3.5-sonnet:beta".to_string(),
                    name: "Claude 3.5 Sonnet (Beta)".to_string(),
                    context_length: Some(200000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.003),
                        completion: Some(0.015),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "anthropic/claude-3.5-haiku".to_string(),
                    name: "Claude 3.5 Haiku".to_string(),
                    context_length: Some(200000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.0008),
                        completion: Some(0.004),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "anthropic/claude-3-opus".to_string(),
                    name: "Claude 3 Opus".to_string(),
                    context_length: Some(200000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.015),
                        completion: Some(0.075),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "openai/gpt-4o".to_string(),
                    name: "GPT-4o".to_string(),
                    context_length: Some(128000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.0025),
                        completion: Some(0.01),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "openai/gpt-4o-mini".to_string(),
                    name: "GPT-4o Mini".to_string(),
                    context_length: Some(128000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.00015),
                        completion: Some(0.0006),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "openai/gpt-4-turbo".to_string(),
                    name: "GPT-4 Turbo".to_string(),
                    context_length: Some(128000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.01),
                        completion: Some(0.03),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "google/gemini-pro-1.5".to_string(),
                    name: "Gemini Pro 1.5".to_string(),
                    context_length: Some(2000000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.00125),
                        completion: Some(0.005),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "meta-llama/llama-3.1-405b-instruct".to_string(),
                    name: "Llama 3.1 405B".to_string(),
                    context_length: Some(128000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.005),
                        completion: Some(0.005),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
                ModelInfo {
                    reasoning: None,
                    id: "deepseek/deepseek-chat".to_string(),
                    name: "DeepSeek Chat".to_string(),
                    context_length: Some(64000),
                    pricing: Some(ModelPricing {
                        prompt: Some(0.00027),
                        completion: Some(0.0011),
                        request: None,
                        image: None,
                        web_search: None,
                        cache_read: None,
                        cache_write: None,
                    }),
                },
            ])
        }
        _ => Err(format!("Unknown provider: {}", provider)),
    }
}

#[tauri::command]
pub async fn llm_test_connection(
    provider: String,
    api_key: String,
    base_url: Option<String>,
) -> Result<bool, String> {
    let client = llm_client()?;
    let base_url = normalize_base_url(base_url, &provider);
    if provider == "custom" && base_url.is_empty() {
        return Err("Base URL is required for custom providers".to_string());
    }
    if provider != "ollama" {
        validate_base_url_not_private(&base_url)
            .map_err(|e| format!("Base URL not allowed: {}", e))?;
    }
    let api_key = normalize_api_key(Some(api_key)).unwrap_or_default();

    if provider_requires_api_key(&provider, &base_url) && api_key.is_empty() {
        return Err("API key is required".to_string());
    }

    let result = match provider.as_str() {
        "openai" | "gemini" | "deepseek" | "custom" => {
            test_openai_connection(
                &client,
                &base_url,
                if api_key.is_empty() {
                    None
                } else {
                    Some(api_key.as_str())
                },
            )
            .await?
        }
        "anthropic" => test_anthropic_connection(&client, &base_url, &api_key).await?,
        "ollama" => test_ollama_connection(&client, &base_url).await?,
        "openrouter" => test_openrouter_connection(&client, &base_url, &api_key).await?,
        _ => return Err(format!("Unknown provider: {}", provider)),
    };

    Ok(result)
}

// Non-streaming helper functions (kept for compatibility)
async fn call_openai_with_key(
    client: &Client,
    model: &str,
    messages: Vec<LLMMessage>,
    temperature: f64,
    max_tokens: usize,
    api_key: Option<&str>,
    base_url: &str,
    task_managed_recovery: bool,
) -> Result<LLMResponse, String> {
    // Reasoning-first OpenAI-compatible models (e.g. Inception Mercury, whose
    // docs default to max_tokens=8192) can spend a small token budget
    // entirely on reasoning and return HTTP 200 with an empty `content`. One
    // retry at the 8k budget recovers those runs; a second identical call
    // would fail identically.
    const EMPTY_CONTENT_RETRY_TOKENS: usize = 8192;
    let mut budget = max_tokens;
    loop {
        let request = OpenAIRequest {
            model: model.to_string(),
            messages: map_openai_messages(messages.clone())?,
            temperature,
            max_tokens: budget,
            stream: None,
        };

        let response = send_openai_compatible_post(
            client,
            base_url,
            "/chat/completions",
            api_key,
            &request,
        )
        .await
        .map_err(|e| format!("OpenAI API request failed: {}", e))?;

        if !response.status().is_success() {
            let status = response.status();
            let error_text = response.text().await.unwrap_or_default();
            return Err(format!("OpenAI API error ({}): {}", status, error_text));
        }

        let openai_response: OpenAIResponse = response
            .json()
            .await
            .map_err(|e| format!("Failed to parse OpenAI response: {}", e))?;

        let response = openai_response.into_llm_response();
        if task_managed_recovery
            || !response.content.trim().is_empty()
            || response.response_kind.as_deref() == Some("refusal")
        {
            return Ok(response);
        }
        if budget >= EMPTY_CONTENT_RETRY_TOKENS {
            return Err(format!(
                "The model returned an empty message (finish_reason={}, completion_tokens={}).{}",
                response.finish_reason.as_deref().unwrap_or("unknown"),
                response
                    .usage
                    .as_ref()
                    .map(|u| u.completion_tokens)
                    .unwrap_or(0),
                if response.response_kind.as_deref() == Some("reasoning-only") {
                    " It produced reasoning but no final answer — lower reasoning effort or raise maxTokens."
                } else {
                    " Reasoning models can exhaust the token budget before any content is emitted — raise maxTokens or retry."
                }
            ));
        }
        budget = EMPTY_CONTENT_RETRY_TOKENS;
    }
}

async fn call_anthropic_with_key(
    client: &Client,
    model: &str,
    messages: Vec<LLMMessage>,
    temperature: f64,
    max_tokens: usize,
    api_key: &str,
    base_url: &str,
) -> Result<LLMResponse, String> {
    // Filter out system messages for Anthropic
    let (system_message, chat_messages): (Vec<_>, Vec<_>) =
        messages.into_iter().partition(|m| m.role == "system");

    let anthropic_messages = map_anthropic_messages(chat_messages)?;

    let request = AnthropicRequest {
        system: join_system_messages(&system_message),
        model: model.to_string(),
        messages: anthropic_messages,
        max_tokens,
        temperature,
        anthropic_version: "2023-06-01".to_string(),
        stream: None,
    };

    let response = client
        .post(format!("{}/messages", base_url))
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .header("content-type", "application/json")
        .json(&request)
        .send()
        .await
        .map_err(|e| format!("Anthropic API request failed: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        return Err(format!("Anthropic API error ({}): {}", status, error_text));
    }

    let anthropic_response: AnthropicResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse Anthropic response: {}", e))?;

    let content = anthropic_response
        .content
        .iter()
        .filter(|c| c.content_type == "text")
        .map(|c| c.text.clone())
        .collect::<Vec<_>>()
        .join("");

    let response_kind = if anthropic_response.stop_reason.as_deref() == Some("refusal") {
        "refusal"
    } else if !content.trim().is_empty() {
        "final-text"
    } else if anthropic_response
        .content
        .iter()
        .any(|c| c.content_type == "tool_use")
    {
        "tool-only"
    } else if anthropic_response
        .content
        .iter()
        .any(|c| matches!(c.content_type.as_str(), "thinking" | "redacted_thinking"))
    {
        "reasoning-only"
    } else {
        "empty"
    };
    Ok(LLMResponse {
        response_kind: Some(response_kind.to_string()),
        content,
        usage: anthropic_response.usage.map(|u| LLMUsage {
            prompt_tokens: u.input_tokens,
            completion_tokens: u.output_tokens,
            total_tokens: u.input_tokens + u.output_tokens,
            prompt_cache_hit_tokens: None,
            prompt_cache_miss_tokens: None,
        }),
        finish_reason: normalize_finish_reason(anthropic_response.stop_reason),
    })
}

async fn call_ollama_with_url(
    client: &Client,
    model: &str,
    messages: Vec<LLMMessage>,
    temperature: f64,
    policy: &LlmRequestPolicy,
    base_url: &str,
) -> Result<LLMResponse, String> {
    let messages_json = ollama_messages_json(messages)?;
    let request = build_ollama_chat_body(model, &messages_json, false, policy, temperature);
    log_ollama_send("ollama", model, policy, 0);

    let response = client
        .post(ollama_chat_url(base_url))
        .json(&request)
        .send()
        .await
        .map_err(|e| format!("Ollama API request failed: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        tracing::debug!(status = %status, "ollama chat error (raw body not forwarded)");
        return Err(format!("Ollama API error ({}): {}", status, error_text));
    }

    let body = response
        .text()
        .await
        .map_err(|e| format!("Failed to read Ollama response: {}", e))?;
    let native: OllamaNativeResponse = serde_json::from_str(&body)
        .map_err(|e| format!("Failed to parse Ollama response: {}", e))?;

    let prompt_tokens = native.prompt_eval_count.unwrap_or(0);
    let completion_tokens = native.eval_count.unwrap_or(0);
    Ok(LLMResponse {
        response_kind: None,
        content: native.content(),
        usage: if prompt_tokens > 0 || completion_tokens > 0 {
            Some(LLMUsage {
                prompt_tokens,
                completion_tokens,
                total_tokens: prompt_tokens.saturating_add(completion_tokens),
                prompt_cache_hit_tokens: None,
                prompt_cache_miss_tokens: None,
            })
        } else {
            None
        },
        finish_reason: native.done_reason.clone().or_else(|| {
            native.done.map(|done| {
                if done {
                    "stop".to_string()
                } else {
                    "unknown".to_string()
                }
            })
        }),
    })
}

async fn call_openrouter_with_key(
    client: &Client,
    model: &str,
    messages: Vec<LLMMessage>,
    temperature: f64,
    max_tokens: usize,
    api_key: &str,
    base_url: &str,
) -> Result<LLMResponse, String> {
    // Clamp temperature to valid range for OpenAI-compatible APIs (0-2)
    let temperature = temperature.clamp(0.0, 2.0);

    let request = OpenAIRequest {
        model: model.to_string(),
        messages: map_openai_messages(messages)?,
        temperature,
        max_tokens,
        stream: None,
    };

    let response = client
        .post(format!("{}/chat/completions", base_url))
        .header("Authorization", format!("Bearer {}", api_key))
        .header("HTTP-Referer", "https://plethora.app")
        .header("X-Title", "Plethora")
        .json(&request)
        .send()
        .await
        .map_err(|e| format!("OpenRouter API request failed: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        return Err(format!(
            "OpenRouter API error ({}): {}",
            status,
            ellipsize_body(error_text.trim(), 300)
        ));
    }

    let body = response
        .text()
        .await
        .map_err(|e| format!("Failed to read OpenRouter response: {}", e))?;
    let openrouter_response: OpenAIResponse = serde_json::from_str(&body).map_err(|e| {
        // OpenRouter sometimes reports upstream failures as HTTP 200 with an
        // {"error": {...}} body; surface that instead of a decode error.
        if let Ok(value) = serde_json::from_str::<serde_json::Value>(&body) {
            if let Some(message) = value
                .get("error")
                .and_then(|err| err.get("message"))
                .and_then(|m| m.as_str())
            {
                return format!("OpenRouter error: {}", message);
            }
        }
        format!(
            "Failed to parse OpenRouter response: {} — body: {}",
            e,
            ellipsize_body(body.trim(), 300)
        )
    })?;

    if openrouter_response.choices.is_empty() {
        return Err("OpenRouter response contained no choices".to_string());
    }
    Ok(openrouter_response.into_llm_response())
}

async fn test_openai_connection(
    client: &Client,
    base_url: &str,
    api_key: Option<&str>,
) -> Result<bool, String> {
    let response = send_openai_compatible_get(client, base_url, "/models", api_key)
        .await
        .map_err(|e| format!("Connection failed: {}", e))?;

    Ok(response.status().is_success())
}

async fn test_anthropic_connection(
    client: &Client,
    base_url: &str,
    api_key: &str,
) -> Result<bool, String> {
    let response = client
        .get(format!("{}/models", base_url))
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .send()
        .await
        .map_err(|e| format!("Connection failed: {}", e))?;

    Ok(response.status().is_success())
}

async fn test_ollama_connection(client: &Client, base_url: &str) -> Result<bool, String> {
    let response = client
        .get(ollama_tags_url(base_url))
        .send()
        .await
        .map_err(|e| format!("Connection failed: {}", e))?;

    Ok(response.status().is_success())
}

async fn test_openrouter_connection(
    client: &Client,
    base_url: &str,
    api_key: &str,
) -> Result<bool, String> {
    // Verify the API key by checking models endpoint (lighter weight and reliable)
    let models_response = client
        .get(format!("{}/models", base_url))
        .header("Authorization", format!("Bearer {}", api_key))
        .header("HTTP-Referer", "https://plethora.app")
        .header("X-Title", "Plethora")
        .send()
        .await
        .map_err(|e| format!("Connection failed: {}", e))?;

    if !models_response.status().is_success() {
        let status = models_response.status();
        let error_text = models_response.text().await.unwrap_or_default();
        return Err(format!(
            "OpenRouter API key validation failed ({}): {}",
            status, error_text
        ));
    }

    Ok(true)
}

/// Model pricing. All fields are USD per 1,000 tokens, except `request`,
/// `image` and `web_search` which are per-call costs and are NOT scaled. `None`
/// means "not priced / unknown"; `Some(0.0)` means free.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelPricing {
    pub prompt: Option<f64>,
    pub completion: Option<f64>,
    pub request: Option<f64>,
    pub image: Option<f64>,
    pub web_search: Option<f64>,
    #[serde(rename = "cache_read")]
    pub cache_read: Option<f64>,
    #[serde(rename = "cache_write")]
    pub cache_write: Option<f64>,
}

// Model information with pricing
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub context_length: Option<usize>,
    pub pricing: Option<ModelPricing>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reasoning: Option<bool>,
}

/// Normalize a single OpenRouter pricing value into the app's USD-per-1K-tokens
/// unit. OpenRouter returns prices as USD per single token, string-encoded, and
/// uses `"0"` for genuinely free models and negative values as its "not priced"
/// sentinel. Rules:
/// - unparseable / non-finite → `None`
/// - negative (not priced) → `None`
/// - exactly zero (free) → `Some(0.0)`
/// - positive → `Some(v * 1000.0)` when per-token, else `Some(v)` (per-call, unscaled)
fn normalize_openrouter_price(value: Option<&serde_json::Value>, per_token: bool) -> Option<f64> {
    let raw = value.and_then(|v| {
        if let Some(n) = v.as_f64() {
            Some(n)
        } else if let Some(s) = v.as_str() {
            s.trim().parse::<f64>().ok()
        } else {
            None
        }
    })?;
    if !raw.is_finite() || raw < 0.0 {
        return None;
    }
    if raw == 0.0 {
        return Some(0.0);
    }
    Some(if per_token { raw * 1000.0 } else { raw })
}

/// Build a `ModelPricing` from OpenRouter's `pricing` object.
///
/// `prompt`, `completion` and the cache fields are per-token (scaled ×1000);
/// `request`, `image` and `web_search` are per-call and must NOT be scaled —
/// multiplying those would be a 1000× error in the other direction.
/// OpenRouter's cache keys are `input_cache_read` / `input_cache_write`; the
/// older `cache_read` / `cache_write` keys are kept as a fallback lookup.
fn map_openrouter_pricing(
    pricing_obj: &serde_json::Map<String, serde_json::Value>,
) -> ModelPricing {
    ModelPricing {
        prompt: normalize_openrouter_price(pricing_obj.get("prompt"), true),
        completion: normalize_openrouter_price(pricing_obj.get("completion"), true),
        request: normalize_openrouter_price(pricing_obj.get("request"), false),
        image: normalize_openrouter_price(pricing_obj.get("image"), false),
        web_search: normalize_openrouter_price(pricing_obj.get("web_search"), false),
        cache_read: normalize_openrouter_price(
            pricing_obj
                .get("input_cache_read")
                .or_else(|| pricing_obj.get("cache_read")),
            true,
        ),
        cache_write: normalize_openrouter_price(
            pricing_obj
                .get("input_cache_write")
                .or_else(|| pricing_obj.get("cache_write")),
            true,
        ),
    }
}

async fn fetch_openrouter_models(
    client: &Client,
    base_url: &str,
    api_key: &str,
) -> Result<Vec<ModelInfo>, String> {
    let response = client
        .get(format!("{}/models", base_url))
        .header("Authorization", format!("Bearer {}", api_key))
        .header("HTTP-Referer", "https://plethora.app")
        .header("X-Title", "Plethora")
        .send()
        .await
        .map_err(|e| format!("Failed to fetch models from OpenRouter: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        return Err(format!(
            "OpenRouter models API error ({}): {}",
            status, error_text
        ));
    }

    // OpenRouter's models payload can contain mixed types (numbers/strings/null).
    // Parse defensively from raw JSON to avoid hard-failing on type drift.
    let payload: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse OpenRouter models response: {}", e))?;

    let data = payload
        .get("data")
        .and_then(|v| v.as_array())
        .ok_or_else(|| {
            "Failed to parse OpenRouter models response: missing `data` array".to_string()
        })?;

    let parse_usize = |value: Option<&serde_json::Value>| -> Option<usize> {
        let value = value?;
        if let Some(n) = value.as_u64() {
            return usize::try_from(n).ok();
        }
        if let Some(s) = value.as_str() {
            return s.trim().parse::<usize>().ok();
        }
        None
    };

    // Convert to ModelInfo and sort by ID
    let mut models: Vec<ModelInfo> = data
        .iter()
        .filter_map(|entry| {
            let obj = entry.as_object()?;
            let id = obj.get("id")?.as_str()?.trim().to_string();
            if id.is_empty() {
                return None;
            }

            let name = obj
                .get("name")
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| id.clone());

            let context_length = parse_usize(obj.get("context_length"));

            let pricing = obj
                .get("pricing")
                .and_then(|v| v.as_object())
                .map(map_openrouter_pricing);

            Some(ModelInfo {
                reasoning: obj.get("supported_parameters").and_then(|parameters| {
                    parameters.as_array().map(|parameters| {
                        parameters.iter().any(|parameter| {
                            matches!(parameter.as_str(), Some("reasoning" | "include_reasoning"))
                        })
                    })
                }),
                id,
                name,
                context_length,
                pricing,
            })
        })
        .collect();

    models.sort_by(|a, b| a.id.cmp(&b.id));

    if models.is_empty() {
        return Err(
            "OpenRouter models response did not contain any usable model entries".to_string(),
        );
    }

    Ok(models)
}

fn openai_compatible_candidate_urls(base_url: &str, suffix: &str) -> Vec<String> {
    let trimmed = normalize_openai_compatible_base_url(base_url);
    let mut urls = vec![format!("{}{}", trimmed, suffix)];
    let lower = trimmed.to_ascii_lowercase();
    if !lower.ends_with("/v1")
        && !lower.ends_with("/v1beta")
        && !lower.ends_with("/v1beta/openai")
    {
        urls.push(format!("{}/v1{}", trimmed, suffix));
    }
    urls
}

async fn send_openai_compatible_get(
    client: &Client,
    base_url: &str,
    suffix: &str,
    api_key: Option<&str>,
) -> Result<reqwest::Response, reqwest::Error> {
    let candidates = openai_compatible_candidate_urls(base_url, suffix);
    let mut last_response = None;
    for (idx, url) in candidates.iter().enumerate() {
        let mut request_builder = client.get(url);
        if let Some(api_key) = api_key {
            request_builder =
                request_builder.header("Authorization", format!("Bearer {}", api_key));
        }
        let response = request_builder.send().await?;
        let status = response.status();
        let has_next = idx + 1 < candidates.len();
        if has_next && matches!(status.as_u16(), 404 | 405) {
            last_response = Some(response);
            continue;
        }
        return Ok(response);
    }
    Ok(last_response.expect("at least one candidate URL"))
}

async fn send_openai_compatible_post<T: Serialize>(
    client: &Client,
    base_url: &str,
    suffix: &str,
    api_key: Option<&str>,
    body: &T,
) -> Result<reqwest::Response, reqwest::Error> {
    let candidates = openai_compatible_candidate_urls(base_url, suffix);
    let mut last_response = None;
    for (idx, url) in candidates.iter().enumerate() {
        let mut request_builder = client.post(url);
        if let Some(api_key) = api_key {
            request_builder =
                request_builder.header("Authorization", format!("Bearer {}", api_key));
        }
        let response = request_builder.json(body).send().await?;
        let status = response.status();
        let has_next = idx + 1 < candidates.len();
        if has_next && matches!(status.as_u16(), 404 | 405) {
            last_response = Some(response);
            continue;
        }
        return Ok(response);
    }
    Ok(last_response.expect("at least one candidate URL"))
}

async fn fetch_openai_compatible_models(
    client: &Client,
    base_url: &str,
    api_key: Option<&str>,
) -> Result<Vec<ModelInfo>, String> {
    let response = send_openai_compatible_get(client, base_url, "/models", api_key)
        .await
        .map_err(|e| {
            format!(
                "Failed to fetch models from OpenAI-compatible endpoint: {}",
                e
            )
        })?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        return Err(format!(
            "OpenAI-compatible models API error ({}): {}",
            status, error_text
        ));
    }

    let payload: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse OpenAI-compatible models response: {}", e))?;

    let data = payload
        .get("data")
        .and_then(|v| v.as_array())
        .or_else(|| payload.get("models").and_then(|v| v.as_array()))
        .ok_or_else(|| {
            "Failed to parse OpenAI-compatible models response: missing `data` array".to_string()
        })?;

    let mut models: Vec<ModelInfo> = data
        .iter()
        .filter_map(|entry| {
            let obj = entry.as_object()?;
            let id = obj
                .get("id")
                .or_else(|| obj.get("name"))
                .and_then(|v| v.as_str())?
                .trim()
                .to_string();
            if id.is_empty() {
                return None;
            }

            let name = obj
                .get("display_name")
                .or_else(|| obj.get("name"))
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| id.clone());

            let context_length = ["context_length", "max_model_len", "max_context_length", "context_window"]
                .iter()
                .find_map(|key| obj.get(*key).and_then(|v| v.as_u64()))
                .map(|v| v as usize);

            Some(ModelInfo {
                reasoning: None,
                name,
                id,
                context_length,
                pricing: None,
            })
        })
        .collect();

    if models.is_empty() {
        return Err("OpenAI-compatible endpoint did not return any usable models".to_string());
    }

    models.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(models)
}

async fn fetch_anthropic_models(
    client: &Client,
    base_url: &str,
    api_key: &str,
) -> Result<Vec<ModelInfo>, String> {
    let response = client
        .get(format!("{}/models", base_url))
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .send()
        .await
        .map_err(|e| format!("Failed to fetch models from Anthropic: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        return Err(format!(
            "Anthropic models API error ({}): {}",
            status, error_text
        ));
    }

    let payload: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse Anthropic models response: {}", e))?;

    let data = payload
        .get("data")
        .and_then(|v| v.as_array())
        .ok_or_else(|| {
            "Failed to parse Anthropic models response: missing `data` array".to_string()
        })?;

    let mut models: Vec<ModelInfo> = data
        .iter()
        .filter_map(|entry| {
            let obj = entry.as_object()?;
            let id = obj.get("id")?.as_str()?.trim().to_string();
            if id.is_empty() {
                return None;
            }

            let display_name = obj
                .get("display_name")
                .and_then(|v| v.as_str())
                .map(|name| name.trim().to_string())
                .filter(|name| !name.is_empty())
                .unwrap_or_else(|| id.clone());

            Some(ModelInfo {
                reasoning: None,
                id,
                name: display_name,
                context_length: None,
                pricing: None,
            })
        })
        .collect();

    if models.is_empty() {
        return Err("Anthropic models response did not contain any usable models".to_string());
    }

    models.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(models)
}

async fn fetch_ollama_model_details(
    client: &Client,
    base_url: &str,
    name: &str,
) -> Result<crate::ai::ollama_chat::OllamaModelDetails, String> {
    let response = client
        .post(ollama_show_url(base_url))
        .json(&serde_json::json!({ "name": name }))
        .send()
        .await
        .map_err(|e| format!("Failed to fetch Ollama model details: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("Ollama show error ({})", response.status()));
    }
    let payload: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse Ollama show response: {e}"))?;
    Ok(parse_ollama_show_details(&payload))
}

async fn fetch_ollama_models(client: &Client, base_url: &str) -> Result<Vec<ModelInfo>, String> {
    let response = client
        .get(ollama_tags_url(base_url))
        .send()
        .await
        .map_err(|e| format!("Failed to connect to Ollama at {}: {}", base_url, e))?;

    if !response.status().is_success() {
        let status = response.status();
        let error_text = response.text().await.unwrap_or_default();
        if status.as_u16() == 404 {
            return Err(format!(
                "Ollama API error ({}): {} — If this is an OpenAI-compatible server (such as oMLX, vLLM, or llama.cpp), use the Custom (OpenAI-Compatible) provider instead.",
                status, error_text
            ));
        }
        return Err(format!("Ollama API error ({}): {}", status, error_text));
    }

    let body = response
        .text()
        .await
        .map_err(|e| format!("Failed to read Ollama response: {}", e))?;
    let payload: serde_json::Value = serde_json::from_str(&body)
        .map_err(|e| format!("Failed to parse Ollama response: {}", e))?;

    let empty: Vec<serde_json::Value> = vec![];
    let models = payload
        .get("models")
        .and_then(|v| v.as_array())
        .unwrap_or(&empty);

    let format_size = |bytes: Option<&serde_json::Value>| -> Option<String> {
        let b = bytes?.as_u64()?;
        let gb = b as f64 / (1024.0 * 1024.0 * 1024.0);
        if gb >= 1.0 {
            Some(format!("{:.1} GB", gb))
        } else {
            let mb = b as f64 / (1024.0 * 1024.0);
            Some(format!("{:.0} MB", mb))
        }
    };

    let mut result: Vec<ModelInfo> = models
        .iter()
        .filter_map(|m| {
            let name = m.get("name")?.as_str()?.to_string();
            let size = m.get("size").and_then(|v| format_size(Some(v)));
            let family = m
                .get("details")
                .and_then(|d| d.get("family"))
                .and_then(|f| f.as_str())
                .map(|s| s.to_string());

            let display_name = match (&size, &family) {
                (Some(s), Some(f)) => format!("{} ({}, {})", name, f, s),
                (Some(s), None) => format!("{} ({})", name, s),
                (None, Some(f)) => format!("{} ({})", name, f),
                (None, None) => name.clone(),
            };

            Some(ModelInfo {
                reasoning: None,
                id: name,
                name: display_name,
                context_length: None,
                pricing: None,
            })
        })
        .collect();

    if result.is_empty() {
        return Err(
            "No models found in Ollama. Run `ollama pull <model>` to install one.".to_string(),
        );
    }

    let detail_futs = result.iter().map(|m| {
        let client = client.clone();
        let base = base_url.to_string();
        let id = m.id.clone();
        async move {
            (
                id.clone(),
                fetch_ollama_model_details(&client, &base, &id).await.ok(),
            )
        }
    });
    let details = futures_util::future::join_all(detail_futs).await;
    for (id, detail) in details {
        if let Some(detail) = detail {
            if let Some(model) = result.iter_mut().find(|m| m.id == id) {
                model.context_length = detail.context_length.or(detail.default_num_ctx);
            }
        }
    }

    result.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(result)
}

// Helper functions
fn get_default_model(provider: &str) -> String {
    match provider {
        "openai" => "gpt-4o".to_string(),
        "anthropic" => "claude-3-5-sonnet-20241022".to_string(),
        "gemini" => "gemini-3.5-flash".to_string(),
        "ollama" => "llama3.2".to_string(),
        // Use a free model that's actually available on OpenRouter
        "openrouter" => "google/gemma-2-9b-it:free".to_string(),
        "custom" => String::new(),
        _ => "default".to_string(),
    }
}

fn normalize_api_key(api_key: Option<String>) -> Option<String> {
    api_key
        .map(|key| key.trim().to_string())
        .filter(|key| !key.is_empty())
}

fn normalize_model(model: Option<String>, provider: &str) -> String {
    model
        .map(|name| name.trim().to_string())
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| get_default_model(provider))
}

fn provider_allows_keyless_access(provider: &str, base_url: &str) -> bool {
    provider == "ollama"
        || provider == "custom"
        || (provider == "openai" && is_local_base_url(base_url))
}

fn provider_requires_api_key(provider: &str, base_url: &str) -> bool {
    !provider_allows_keyless_access(provider, base_url)
}

fn is_local_base_url(base_url: &str) -> bool {
    let trimmed = base_url.trim().to_ascii_lowercase();
    let without_scheme = trimmed
        .strip_prefix("http://")
        .or_else(|| trimmed.strip_prefix("https://"))
        .unwrap_or(trimmed.as_str());
    let host_port = without_scheme.split('/').next().unwrap_or("");
    let host = if host_port.starts_with('[') {
        host_port
            .split(']')
            .next()
            .unwrap_or(host_port)
            .trim_start_matches('[')
    } else {
        host_port.split(':').next().unwrap_or(host_port)
    };

    matches!(
        host,
        "localhost" | "127.0.0.1" | "0.0.0.0" | "::1" | "host.docker.internal"
    ) || host.ends_with(".local")
}

/// Validate that a user-supplied base_url is not a private/internal address.
/// Returns Err if the URL resolves to a private IP or localhost (for non-Ollama providers).
fn validate_base_url_not_private(base_url: &str) -> Result<(), String> {
    let trimmed = base_url.trim().to_ascii_lowercase();
    // Allow localhost/127.0.0.1 for Ollama which runs locally
    let without_scheme = trimmed
        .strip_prefix("http://")
        .or_else(|| trimmed.strip_prefix("https://"))
        .unwrap_or(trimmed.as_str());
    let host_port = without_scheme.split('/').next().unwrap_or("");
    let host = if host_port.starts_with('[') {
        host_port
            .split(']')
            .next()
            .unwrap_or(host_port)
            .trim_start_matches('[')
    } else {
        host_port.split(':').next().unwrap_or(host_port)
    };

    // Skip validation for known local-only hosts (Ollama use case)
    if matches!(
        host,
        "localhost" | "127.0.0.1" | "0.0.0.0" | "::1" | "host.docker.internal"
    ) || host.ends_with(".local")
    {
        return Ok(());
    }

    crate::security::validate_url_not_private(base_url)
}

fn normalize_openai_compatible_base_url(url: &str) -> String {
    let mut trimmed = url.trim().trim_end_matches('/').to_string();
    for suffix in ["/chat/completions", "/models"] {
        if trimmed.to_ascii_lowercase().ends_with(suffix) {
            trimmed.truncate(trimmed.len() - suffix.len());
            trimmed = trimmed.trim_end_matches('/').to_string();
        }
    }
    trimmed
}

fn normalize_base_url(base_url: Option<String>, provider: &str) -> String {
    let fallback = get_default_base_url(provider);
    let url = base_url.unwrap_or_else(|| fallback.clone());
    if url.trim().is_empty() {
        return fallback;
    }
    let trimmed = url.trim().trim_end_matches('/').to_string();
    if provider == "ollama" {
        normalize_ollama_base_url(&trimmed)
    } else if matches!(
        provider,
        "openai" | "gemini" | "deepseek" | "openrouter" | "custom"
    ) {
        normalize_openai_compatible_base_url(&trimmed)
    } else {
        trimmed
    }
}

fn get_default_base_url(provider: &str) -> String {
    match provider {
        "openai" => "https://api.openai.com/v1".to_string(),
        "anthropic" => "https://api.anthropic.com/v1".to_string(),
        "gemini" => "https://generativelanguage.googleapis.com/v1beta/openai".to_string(),
        "deepseek" => "https://api.deepseek.com/v1".to_string(),
        "ollama" => "http://localhost:11434".to_string(),
        "openrouter" => "https://openrouter.ai/api/v1".to_string(),
        _ => "".to_string(),
    }
}

fn build_context_prompt(context: &LLMContextRequest, latest_user_message: Option<&str>) -> String {
    let excerpt_budget = context
        .prompt_budget_tokens
        .or(context.context_window_tokens);
    assemble_context_prompt(
        &context.r#type,
        context.document_id.as_deref(),
        context.url.as_deref(),
        context.selection.as_deref(),
        context.content.as_deref(),
        excerpt_budget,
        latest_user_message,
        context.scope.as_deref(),
    )
}

#[allow(dead_code)]
fn prepend_context_message(
    messages: Vec<LLMMessage>,
    context: &LLMContextRequest,
    latest_user_message: Option<&str>,
) -> Vec<LLMMessage> {
    let context_prompt = build_context_prompt(context, latest_user_message);
    let mut messages_with_context = vec![LLMMessage {
        role: "system".to_string(),
        content: LLMMessageContent::Text(context_prompt),
    }];
    messages_with_context.extend(messages);
    messages_with_context
}

fn extract_text_from_message_content(content: &LLMMessageContent) -> Option<String> {
    match content {
        LLMMessageContent::Text(text) => Some(text.clone()),
        LLMMessageContent::Parts(parts) => {
            let text = parts
                .iter()
                .filter_map(|part| match part {
                    LLMMessageContentPart::Text { text } => Some(text.trim()),
                    LLMMessageContentPart::ImageUrl { .. } => None,
                })
                .filter(|text| !text.is_empty())
                .collect::<Vec<_>>()
                .join("\n");

            if text.is_empty() {
                None
            } else {
                Some(text)
            }
        }
    }
}

fn map_openai_messages(messages: Vec<LLMMessage>) -> Result<Vec<OpenAIMessage>, String> {
    messages
        .into_iter()
        .map(|message| {
            Ok(OpenAIMessage {
                role: message.role,
                content: map_openai_message_content(message.content),
            })
        })
        .collect()
}

fn map_openai_message_content(content: LLMMessageContent) -> OpenAIMessageContent {
    match content {
        LLMMessageContent::Text(text) => OpenAIMessageContent::Text(text),
        LLMMessageContent::Parts(parts) => {
            OpenAIMessageContent::Parts(parts.into_iter().map(map_openai_content_part).collect())
        }
    }
}

fn map_openai_content_part(part: LLMMessageContentPart) -> OpenAIContentPart {
    match part {
        LLMMessageContentPart::Text { text } => OpenAIContentPart::Text { text },
        LLMMessageContentPart::ImageUrl { image_url } => OpenAIContentPart::ImageUrl {
            image_url: OpenAIImageUrl { url: image_url },
        },
    }
}

fn map_anthropic_messages(messages: Vec<LLMMessage>) -> Result<Vec<AnthropicMessage>, String> {
    messages
        .into_iter()
        .map(|message| {
            Ok(AnthropicMessage {
                role: message.role,
                content: map_anthropic_message_content(message.content)?,
            })
        })
        .collect()
}

fn map_anthropic_message_content(
    content: LLMMessageContent,
) -> Result<AnthropicMessageContent, String> {
    match content {
        LLMMessageContent::Text(text) => Ok(AnthropicMessageContent::Text(text)),
        LLMMessageContent::Parts(parts) => Ok(AnthropicMessageContent::Parts(
            parts
                .into_iter()
                .map(map_anthropic_content_part)
                .collect::<Result<Vec<_>, _>>()?,
        )),
    }
}

fn map_anthropic_content_part(
    part: LLMMessageContentPart,
) -> Result<AnthropicInputContentPart, String> {
    match part {
        LLMMessageContentPart::Text { text } => Ok(AnthropicInputContentPart::Text { text }),
        LLMMessageContentPart::ImageUrl { image_url } => {
            let (media_type, data) = parse_data_url(&image_url).ok_or_else(|| {
                "Anthropic image inputs must be provided as data URLs".to_string()
            })?;
            Ok(AnthropicInputContentPart::Image {
                source: AnthropicImageSource {
                    source_type: "base64".to_string(),
                    media_type,
                    data,
                },
            })
        }
    }
}

fn parse_data_url(url: &str) -> Option<(String, String)> {
    let trimmed = url.trim();
    let rest = trimmed.strip_prefix("data:")?;
    let (meta, data) = rest.split_once(',')?;
    if !meta.contains(";base64") {
        return None;
    }
    let media_type = meta.split(';').next()?.trim();
    if media_type.is_empty() || data.trim().is_empty() {
        return None;
    }
    Some((media_type.to_string(), data.trim().to_string()))
}

// Types for Tauri commands

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct LLMMessage {
    pub role: String,
    pub content: LLMMessageContent,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(untagged)]
pub enum LLMMessageContent {
    Text(String),
    Parts(Vec<LLMMessageContentPart>),
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(tag = "type")]
pub enum LLMMessageContentPart {
    #[serde(rename = "text")]
    Text { text: String },
    #[serde(rename = "image_url")]
    ImageUrl {
        #[serde(rename = "imageUrl", alias = "image_url")]
        image_url: String,
    },
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct LLMResponse {
    pub content: String,
    pub usage: Option<LLMUsage>,
    /// Provider-reported stop reason (e.g. "length" for truncation).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub finish_reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub response_kind: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct LLMUsage {
    pub prompt_tokens: usize,
    pub completion_tokens: usize,
    pub total_tokens: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prompt_cache_hit_tokens: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prompt_cache_miss_tokens: Option<usize>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LLMContextRequest {
    #[serde(rename = "type")]
    pub r#type: String,
    #[serde(default)]
    pub scope: Option<String>,
    pub document_id: Option<String>,
    pub url: Option<String>,
    pub selection: Option<String>,
    pub content: Option<String>,
    /// Deprecated: migration shim — treated as a prompt-budget hint only.
    #[serde(default)]
    pub context_window_tokens: Option<usize>,
    #[serde(default)]
    pub prompt_budget_tokens: Option<usize>,
    #[serde(default)]
    pub configured_context_tokens: Option<usize>,
    #[serde(default)]
    pub max_output_tokens: Option<usize>,
    #[serde(default)]
    pub memory_enabled: Option<bool>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stream_event_payload_is_correlated_to_its_request() {
        let payload = stream_event_payload(
            serde_json::json!({ "content": "fragment" }),
            Some("attempt-a"),
        );
        assert_eq!(payload["requestId"], "attempt-a");
        assert_eq!(payload["content"], "fragment");

        let legacy = stream_event_payload(serde_json::json!({ "done": true }), None);
        assert!(legacy.get("requestId").is_none());
    }

    #[test]
    fn sse_line_buffer_preserves_records_split_across_reads() {
        let mut buffer = b"data: {\"choices\":[".to_vec();
        assert_eq!(take_complete_sse_line(&mut buffer), None);
        buffer.extend_from_slice(b"]}\r\n\r\n");
        assert_eq!(
            take_complete_sse_line(&mut buffer).as_deref(),
            Some("data: {\"choices\":[]}")
        );
        assert_eq!(take_complete_sse_line(&mut buffer).as_deref(), Some(""));
        assert!(buffer.is_empty());
    }

    #[test]
    fn finish_reason_normalization_maps_max_tokens_to_length() {
        assert_eq!(
            normalize_finish_reason(Some("max_tokens".into())),
            Some("length".into())
        );
        assert_eq!(
            normalize_finish_reason(Some("stop".into())),
            Some("stop".into())
        );
        assert_eq!(
            normalize_finish_reason(Some("end_turn".into())),
            Some("end_turn".into())
        );
        assert_eq!(normalize_finish_reason(None), None);
    }

    #[test]
    fn llm_response_serializes_finish_reason() {
        let response = LLMResponse {
            content: "hello".into(),
            response_kind: None,
            usage: None,
            finish_reason: Some("length".into()),
        };
        let json = serde_json::to_value(response).unwrap();
        assert_eq!(json["content"], "hello");
        assert_eq!(json["finish_reason"], "length");
    }

    #[test]
    fn completion_fixtures_match_native_wire_contract() {
        let fixtures: serde_json::Value = serde_json::from_str(include_str!(
            "../../../src/api/llm/__tests__/fixtures/completions.json"
        ))
        .unwrap();
        for fixture in fixtures.as_array().unwrap() {
            let parsed: OpenAIResponse =
                serde_json::from_value(fixture["upstream"].clone()).unwrap();
            let actual = serde_json::to_value(parsed.into_llm_response()).unwrap();
            let mut expected = fixture["native"].clone();
            if expected["finish_reason"] == "max_tokens" {
                expected["finish_reason"] = "length".into();
            }
            assert_eq!(actual, expected, "fixture {}", fixture["name"]);
        }
        let old: LLMResponse = serde_json::from_str(r#"{"content":"ok","usage":null}"#).unwrap();
        assert!(old.response_kind.is_none());
    }

    /// Exercise actual HTTP requests so the task-owned flag cannot hide extra calls.
    #[tokio::test]
    async fn task_managed_empty_response_has_no_hidden_http_retry() {
        use std::io::{Read, Write};
        use std::net::TcpListener;
        for managed in [true, false] {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let url = format!("http://{}", listener.local_addr().unwrap());
            let server = std::thread::spawn(move || {
                let mut budgets = vec![];
                // Managed execution: initial + task correction. Legacy: hidden recovery.
                for _ in 0..2 {
                    let (mut stream, _) = listener.accept().unwrap();
                    stream
                        .set_read_timeout(Some(std::time::Duration::from_secs(5)))
                        .unwrap();
                    let mut bytes = Vec::new();
                    let body = loop {
                        let mut buffer = [0; 4096];
                        let n = stream.read(&mut buffer).unwrap();
                        assert!(n > 0);
                        bytes.extend_from_slice(&buffer[..n]);
                        if let Some(pos) = bytes.windows(4).position(|w| w == b"\r\n\r\n") {
                            let headers = String::from_utf8_lossy(&bytes[..pos]).to_lowercase();
                            let len: usize = headers
                                .lines()
                                .find_map(|l| l.strip_prefix("content-length:"))
                                .unwrap()
                                .trim()
                                .parse()
                                .unwrap();
                            if bytes.len() >= pos + 4 + len {
                                break bytes[pos + 4..pos + 4 + len].to_vec();
                            }
                        }
                    };
                    budgets.push(
                        serde_json::from_slice::<serde_json::Value>(&body).unwrap()["max_tokens"]
                            .as_u64()
                            .unwrap(),
                    );
                    let payload = r#"{"choices":[{"message":{"content":null,"reasoning_content":"PRIVATE"},"finish_reason":"length"}]}"#;
                    write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", payload.len(), payload).unwrap();
                }
                budgets
            });
            let client = Client::builder()
                .timeout(std::time::Duration::from_secs(5))
                .build()
                .unwrap();
            if managed {
                for _ in 0..2 {
                    let response =
                        call_openai_with_key(&client, "test", vec![], 0.2, 1200, None, &url, true)
                            .await
                            .unwrap();
                    assert_eq!(response.response_kind.as_deref(), Some("reasoning-only"));
                }
            } else {
                assert!(call_openai_with_key(
                    &client,
                    "test",
                    vec![],
                    0.2,
                    1200,
                    None,
                    &url,
                    false
                )
                .await
                .is_err());
            }
            assert_eq!(
                server.join().unwrap(),
                if managed {
                    vec![1200, 1200]
                } else {
                    vec![1200, 8192]
                }
            );
        }
    }

    #[test]
    fn anthropic_request_serializes_all_system_layers() {
        let messages = vec![
            LLMMessage {
                role: "system".into(),
                content: LLMMessageContent::Text("Scope and tools".into()),
            },
            LLMMessage {
                role: "system".into(),
                content: LLMMessageContent::Text("Source evidence".into()),
            },
        ];
        for stream in [Some(true), None] {
            let request = AnthropicRequest {
                system: join_system_messages(&messages),
                model: "test".into(),
                messages: vec![],
                max_tokens: 100,
                temperature: 0.2,
                anthropic_version: "2023-06-01".into(),
                stream,
            };
            let json = serde_json::to_value(request).unwrap();
            assert_eq!(json["system"], "Scope and tools\n\nSource evidence");
        }
    }

    fn assert_price(actual: Option<f64>, expected: f64) {
        let actual = actual.unwrap_or_else(|| panic!("expected price {expected}, got None"));
        assert!(
            (actual - expected).abs() < 1e-12,
            "expected price {expected}, got {actual}"
        );
    }

    #[test]
    fn openrouter_pricing_is_normalized_to_per_1k() {
        let payload: serde_json::Value = serde_json::from_str(
            r#"{
              "data": [
                {
                  "id": "anthropic/claude-3.5-sonnet",
                  "name": "Claude 3.5 Sonnet",
                  "context_length": 200000,
                  "pricing": {
                    "prompt": "0.000003",
                    "completion": "0.000015",
                    "input_cache_read": "0.0000003",
                    "input_cache_write": "0.00000375",
                    "request": "0.0000001",
                    "image": "0.01",
                    "web_search": "0.000002"
                  }
                },
                {
                  "id": "free-model",
                  "pricing": { "prompt": "0", "completion": 0 }
                },
                {
                  "id": "unpriced-model",
                  "pricing": { "prompt": "-1", "completion": "abc", "web_search": null }
                },
                {
                  "id": "no-pricing"
                },
                {
                  "id": "legacy-keys",
                  "pricing": { "cache_read": "0.000001", "cache_write": "0.000002" }
                }
              ]
            }"#,
        )
        .unwrap();

        let data = payload.get("data").and_then(|v| v.as_array()).unwrap();
        let pricing_of = |id: &str| {
            data.iter()
                .find(|e| e.get("id").and_then(|v| v.as_str()) == Some(id))
                .and_then(|e| e.get("pricing"))
                .and_then(|v| v.as_object())
                .map(map_openrouter_pricing)
        };

        // String prices on per-token fields are scaled ×1000; per-call fields
        // (request/image/web_search) are passed through unscaled.
        let sonnet = pricing_of("anthropic/claude-3.5-sonnet").expect("sonnet pricing");
        assert_price(sonnet.prompt, 0.003);
        assert_price(sonnet.completion, 0.015);
        assert_price(sonnet.cache_read, 0.0003);
        assert_price(sonnet.cache_write, 0.00375);
        assert_price(sonnet.request, 0.0000001);
        assert_price(sonnet.image, 0.01);
        assert_price(sonnet.web_search, 0.000002);

        // "0" (string or number) means genuinely free.
        let free = pricing_of("free-model").expect("free-model pricing");
        assert_eq!(free.prompt, Some(0.0));
        assert_eq!(free.completion, Some(0.0));

        // Negative sentinel, unparseable strings and null all mean unknown.
        let unpriced = pricing_of("unpriced-model").expect("unpriced-model pricing");
        assert_eq!(unpriced.prompt, None);
        assert_eq!(unpriced.completion, None);
        assert_eq!(unpriced.web_search, None);

        // Missing pricing object → None rather than a zero default.
        assert!(pricing_of("no-pricing").is_none());

        // Legacy cache keys still work as a fallback if OpenRouter renames.
        let legacy = pricing_of("legacy-keys").expect("legacy-keys pricing");
        assert_price(legacy.cache_read, 0.001);
        assert_price(legacy.cache_write, 0.002);
    }

    #[test]
    fn openai_request_uses_max_output_not_context() {
        // Test 6: cloud serialization still uses max_tokens from policy output only.
        let req = OpenAIRequest {
            model: "gpt-4o".to_string(),
            messages: vec![],
            temperature: 0.7,
            max_tokens: 2048,
            stream: None,
        };
        let value = serde_json::to_value(&req).unwrap();
        assert_eq!(value["max_tokens"], 2048);
        assert!(value.get("num_ctx").is_none());
        assert!(value.get("options").is_none());
    }

    #[test]
    fn context_overflow_does_not_classify_as_transient() {
        // Test 8: overflow must not take the shrink-retry path (removed).
        let kind = classify_ollama_error(
            "request (8581 tokens) exceeds the available context size (4096 tokens)",
        );
        assert_eq!(kind, OllamaErrorKind::ContextOverflow);
        assert_ne!(kind, OllamaErrorKind::TransientEof);
    }

    #[test]
    fn ollama_native_chat_keeps_selected_image_and_text_separate() {
        let result = ollama_messages_json(vec![LLMMessage {
            role: "user".to_string(),
            content: LLMMessageContent::Parts(vec![
                LLMMessageContentPart::Text {
                    text: "Explain this".to_string(),
                },
                LLMMessageContentPart::ImageUrl {
                    image_url: "data:image/png;base64,YWJj".to_string(),
                },
            ]),
        }])
        .unwrap();
        assert_eq!(
            result,
            serde_json::json!([
                {"role": "user", "content": "Explain this", "images": ["YWJj"]}
            ])
        );
    }

    #[test]
    fn ollama_chat_url_is_native_api() {
        assert!(ollama_chat_url("http://localhost:11434/v1").ends_with("/api/chat"));
        assert!(!ollama_chat_url("http://localhost:11434/v1").contains("/v1"));
    }

    #[test]
    fn openai_compatible_base_url_normalization_and_candidates() {
        assert_eq!(
            normalize_base_url(
                Some("http://localhost:8000/v1/chat/completions".into()),
                "custom"
            ),
            "http://localhost:8000/v1"
        );
        assert_eq!(
            openai_compatible_candidate_urls("http://localhost:8000", "/models"),
            vec![
                "http://localhost:8000/models".to_string(),
                "http://localhost:8000/v1/models".to_string(),
            ]
        );
        assert_eq!(
            openai_compatible_candidate_urls("http://localhost:8000/v1", "/models"),
            vec!["http://localhost:8000/v1/models".to_string()]
        );
    }

    #[tokio::test]
    async fn custom_provider_discovers_models_and_chats_with_v1_fallback() {
        use std::io::{Read, Write};
        use std::net::TcpListener;

        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());

        let server = std::thread::spawn(move || {
            let mut seen_paths = Vec::new();
            // Expect 4 requests:
            // 1. GET /models -> 404 {"detail":"Not Found"} (oMLX / FastAPI)
            // 2. GET /v1/models -> 200 model list
            // 3. POST /chat/completions -> 404 {"detail":"Not Found"}
            // 4. POST /v1/chat/completions -> 200 completion
            for _ in 0..4 {
                let (mut stream, _) = listener.accept().unwrap();
                stream
                    .set_read_timeout(Some(std::time::Duration::from_secs(5)))
                    .unwrap();
                let mut buf = [0u8; 4096];
                let n = stream.read(&mut buf).unwrap();
                let req = String::from_utf8_lossy(&buf[..n]);
                let first_line = req.lines().next().unwrap_or("");
                let path = first_line.split_whitespace().nth(1).unwrap_or("").to_string();
                seen_paths.push(path.clone());

                let (status, body) = match path.as_str() {
                    "/v1/models" => (
                        "200 OK",
                        r#"{"data":[{"id":"mlx-community/Qwen2.5-7B-Instruct-4bit","max_model_len":32768}]}"#,
                    ),
                    "/v1/chat/completions" => (
                        "200 OK",
                        r#"{"choices":[{"message":{"content":"hello from omlx"},"finish_reason":"stop"}]}"#,
                    ),
                    _ => ("404 Not Found", r#"{"detail":"Not Found"}"#),
                };

                write!(
                    stream,
                    "HTTP/1.1 {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    status,
                    body.len(),
                    body
                )
                .unwrap();
            }
            seen_paths
        });

        let models = llm_get_models("custom".into(), None, Some(url.clone()))
            .await
            .expect("custom model discovery should fall back to /v1/models");
        assert_eq!(models.len(), 1);
        assert_eq!(models[0].id, "mlx-community/Qwen2.5-7B-Instruct-4bit");
        assert_eq!(models[0].context_length, Some(32768));

        let client = Client::builder()
            .timeout(std::time::Duration::from_secs(5))
            .build()
            .unwrap();
        let response = call_openai_with_key(
            &client,
            "mlx-community/Qwen2.5-7B-Instruct-4bit",
            vec![LLMMessage {
                role: "user".into(),
                content: LLMMessageContent::Text("hi".into()),
            }],
            0.2,
            256,
            None,
            &url,
            false,
        )
        .await
        .expect("custom chat should fall back to /v1/chat/completions");
        assert_eq!(response.content, "hello from omlx");

        assert_eq!(
            server.join().unwrap(),
            vec![
                "/models".to_string(),
                "/v1/models".to_string(),
                "/chat/completions".to_string(),
                "/v1/chat/completions".to_string(),
            ]
        );

        assert!(llm_get_models("custom".into(), None, None).await.is_err());
    }
}
