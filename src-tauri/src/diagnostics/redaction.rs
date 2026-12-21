//! Allowlist-first metadata sanitization and secondary secret redaction.

use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::Value;
use std::collections::{BTreeMap, HashSet};
use url::Url;

/// Keys explicitly permitted in structured diagnostic metadata.
static ALLOWED_METADATA_KEYS: Lazy<HashSet<&'static str>> = Lazy::new(|| {
    [
        "playback_position_seconds",
        "buffered_seconds",
        "player_backend",
        "source_type",
        "codec",
        "video_codec",
        "audio_codec",
        "resolution",
        "duration_seconds",
        "ui_responsive",
        "playback_state",
        "stall_duration_ms",
        "buffer_events",
        "seek_target_seconds",
        "view",
        "document_type",
        "media_type",
        "main_thread_lag_ms",
        "visibility",
        "command",
        "operation",
        "category",
        "status",
        "status_code",
        "retry_count",
        "attempt",
        "provider",
        "model",
        "local_inference",
        "input_tokens",
        "output_tokens",
        "ttft_ms",
        "count",
        "item_count",
        "card_count",
        "page_count",
        "queue_depth",
        "active_tasks",
        "queued_tasks",
        "pool_size",
        "pool_idle",
        "db_bytes",
        "wal_bytes",
        "error_code",
        "error_type",
        "failure_category",
        "reason",
        "backend",
        "display_backend",
        "renderer",
        "webkit_version",
        "gpu_mode",
        "domain",
        "extension",
        "file_name",
        "preset",
        "mode",
        "level",
        "phase",
        "recovered",
        "uncertainty",
        "dropped_events",
        "suppressed_count",
        "gst_debug",
        "restart_required",
        "task_id",
        "task_type",
        "task_state",
        "progress",
        "target_subsystem",
    ]
    .into_iter()
    .collect()
});

static SENSITIVE_KEY_PATTERNS: &[&str] = &[
    "api_key",
    "apikey",
    "secret",
    "password",
    "passwd",
    "token",
    "auth",
    "authorization",
    "cookie",
    "credential",
    "private_key",
    "prompt",
    "response_body",
    "content",
    "transcript",
    "flashcard",
    "note_text",
    "raw_sql",
    "params",
];

static URL_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r#"(?i)https?://[^\s"'<>]+"#).unwrap());
static COOKIE_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"(?i)\b(?:set-)?cookie["']?\s*[:=][^\r\n]*"#).unwrap());
static JWT_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b").unwrap());

static BEARER_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*").unwrap());
static KEY_PREFIX_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"\b(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|ghp_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|pk_live_[A-Za-z0-9]{10,}|rk_live_[A-Za-z0-9]{10,})").unwrap()
});
static KV_SECRET_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r#"(?i)(api[_-]?key|password|secret|(?:access|refresh|id|session)?[_-]?token|session(?:[_-]?(?:id|key))?|authorization)["']?\s*[:=]\s*(?:"(?:\\.|[^"\\])*"|'[^']*'|[^\s"',;}{]+)"#).unwrap()
});
static UNIX_USER_PATH_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"/(?:home|Users)/[^/\s]+").unwrap());
static WIN_USER_PATH_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)[A-Z]:\\Users\\[^\\\s]+").unwrap());

/// Redact secrets, tokens, auth headers, signed URLs, and user home directories from free-form text.
pub fn redact_string(input: &str) -> String {
    let s = URL_RE.replace_all(input, |caps: &regex::Captures| redact_url(&caps[0]));
    let s = COOKIE_RE.replace_all(&s, "Cookie: [REDACTED]");
    let s = JWT_RE.replace_all(&s, "[REDACTED]");
    let s = BEARER_RE.replace_all(&s, "$1 [REDACTED]");
    let s = KEY_PREFIX_RE.replace_all(&s, "[REDACTED_KEY]");
    let s = KV_SECRET_RE.replace_all(&s, "$1=[REDACTED]");
    let s = UNIX_USER_PATH_RE.replace_all(&s, "/[USER_HOME]");
    WIN_USER_PATH_RE
        .replace_all(&s, "C:\\Users\\[USER_HOME]")
        .into_owned()
}

/// Omit all query and fragment data, including unknown provider-specific grants.
pub fn redact_url(raw: &str) -> String {
    match Url::parse(raw) {
        Ok(mut url) => {
            let _ = url.set_username("");
            let _ = url.set_password(None);
            url.set_query(None);
            url.set_fragment(None);
            url.to_string()
        }
        Err(_) => "[REDACTED_URL]".to_string(),
    }
}

/// Redact decoded strings before serializing so escaping and JSONL boundaries
/// cannot conceal credentials or be damaged by free-text substitutions.
pub fn redact_bundle_entry(name: &str, content: &str) -> Result<String, String> {
    fn scrub(value: &mut Value) {
        match value {
            Value::String(text) => *text = redact_string(text),
            Value::Array(items) => items.iter_mut().for_each(scrub),
            Value::Object(fields) => {
                for (key, field) in fields {
                    let normalized = key.to_ascii_lowercase();
                    if matches!(
                        normalized.as_str(),
                        "session" | "session_key" | "sessionkey"
                    ) || [
                        "authorization",
                        "cookie",
                        "credential",
                        "password",
                        "secret",
                        "api_key",
                        "apikey",
                        "token",
                    ]
                    .iter()
                    .any(|pattern| normalized.contains(pattern))
                    {
                        *field = Value::String("[REDACTED]".into());
                    } else {
                        scrub(field);
                    }
                }
            }
            _ => {}
        }
    }
    fn json(raw: &str) -> Result<String, String> {
        let mut value: Value =
            serde_json::from_str(raw).map_err(|_| "Invalid diagnostic JSON".to_string())?;
        scrub(&mut value);
        serde_json::to_string(&value).map_err(|_| "Cannot serialize diagnostic JSON".to_string())
    }
    if name.ends_with(".jsonl") {
        let mut output = String::new();
        for line in content.lines() {
            output.push_str(&json(line)?);
            output.push('\n');
        }
        Ok(output)
    } else if name.ends_with(".json") {
        json(content)
    } else {
        Ok(redact_string(content))
    }
}

/// Sanitize a file path to its filename + extension only (no directory hierarchy).
pub fn sanitize_file_path(raw: &str) -> String {
    std::path::Path::new(raw)
        .file_name()
        .and_then(|n| n.to_str())
        .map(|n| n.to_string())
        .unwrap_or_else(|| "unknown".to_string())
}

fn is_sensitive_key(key: &str) -> bool {
    let lower = key.to_ascii_lowercase();
    SENSITIVE_KEY_PATTERNS.iter().any(|p| lower.contains(p))
}

fn sanitize_value(val: &Value, depth: usize) -> Value {
    if depth > 4 {
        return Value::String("[TRUNCATED]".to_string());
    }
    match val {
        Value::Null | Value::Bool(_) | Value::Number(_) => val.clone(),
        Value::String(s) => {
            let redacted = redact_string(s);
            if redacted.len() > 512 {
                Value::String(format!(
                    "{}...[TRUNCATED]",
                    redacted.chars().take(512).collect::<String>()
                ))
            } else {
                Value::String(redacted)
            }
        }
        Value::Array(arr) => Value::Array(
            arr.iter()
                .take(16)
                .map(|v| sanitize_value(v, depth + 1))
                .collect(),
        ),
        Value::Object(map) => {
            let mut out = serde_json::Map::new();
            for (k, v) in map {
                if is_sensitive_key(k) {
                    out.insert(k.clone(), Value::String("[REDACTED]".to_string()));
                } else {
                    out.insert(k.clone(), sanitize_value(v, depth + 1));
                }
            }
            Value::Object(out)
        }
    }
}

/// Allowlist-first metadata sanitization with secondary redaction.
pub fn sanitize_metadata(raw: &BTreeMap<String, Value>) -> BTreeMap<String, Value> {
    let mut out = BTreeMap::new();
    for (k, v) in raw {
        if is_sensitive_key(k) {
            continue;
        }
        if !ALLOWED_METADATA_KEYS.contains(k.as_str()) {
            continue;
        }
        out.insert(k.clone(), sanitize_value(v, 0));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundle_preserves_records_but_removes_nested_and_embedded_credentials() {
        let event = serde_json::json!({
            "session_id": "diagnostic-run",
            "meta": { "accessToken": "canary-a", "cookie": "canary-b" },
            "details": "bad: https://user:canary-c@example.org/path?code=canary-d#canary-e",
            "message": r#"{"refresh_token":"canary-f"}"#,
            "header": "Cookie: a=canary-g; b=canary-h"
        });
        let raw = format!("{event}\n{event}\n");
        let output = redact_bundle_entry("events.jsonl", &raw).unwrap();
        assert_eq!(output.lines().count(), 2);
        assert!(!output.contains("canary"));
        for line in output.lines() {
            let parsed: Value = serde_json::from_str(line).unwrap();
            assert_eq!(parsed["session_id"], "diagnostic-run");
            assert_eq!(parsed["details"], "bad: https://example.org/path");
        }
        assert!(redact_bundle_entry("events.jsonl", "{bad").is_err());
    }

    #[test]
    fn diagnostic_strings_hide_session_headers_and_retain_newlines() {
        let text = "Cookie: id=canary-a; lang=canary-b\nurl=https://example.org/?code=canary-c\nAuthorization: Bearer canary-d\nsessionKey=canary-e";
        let output = redact_string(text);
        assert!(!output.contains("canary"));
        assert_eq!(output.lines().count(), 4);
    }
}
