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

static SENSITIVE_QUERY_PARAMS: &[&str] = &[
    "token",
    "access_token",
    "refresh_token",
    "api_key",
    "apikey",
    "key",
    "sig",
    "signature",
    "auth",
    "expires",
    "x-amz-signature",
    "x-amz-credential",
    "x-amz-security-token",
    "password",
    "secret",
];

static BEARER_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*").unwrap());
static KEY_PREFIX_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"\b(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|ghp_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|pk_live_[A-Za-z0-9]{10,}|rk_live_[A-Za-z0-9]{10,})").unwrap()
});
static KV_SECRET_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r#"(?i)(api[_-]?key|password|secret|access_token|refresh_token|authorization)\s*[:=]\s*["']?([^\s"',;}{]+)["']?"#).unwrap()
});
static UNIX_USER_PATH_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"/(?:home|Users)/[^/\s]+").unwrap());
static WIN_USER_PATH_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)[A-Z]:\\Users\\[^\\\s]+").unwrap());

/// Redact secrets, tokens, auth headers, signed URLs, and user home directories from free-form text.
pub fn redact_string(input: &str) -> String {
    let s = BEARER_RE.replace_all(input, "$1 [REDACTED]");
    let s = KEY_PREFIX_RE.replace_all(&s, "[REDACTED_KEY]");
    let s = KV_SECRET_RE.replace_all(&s, "$1=[REDACTED]");
    let s = UNIX_USER_PATH_RE.replace_all(&s, "/[USER_HOME]");
    let s = WIN_USER_PATH_RE.replace_all(&s, "C:\\Users\\[USER_HOME]");
    redact_urls_in_text(&s)
}

fn redact_urls_in_text(input: &str) -> String {
    if !input.contains("http://") && !input.contains("https://") {
        return input.to_string();
    }
    input
        .split_whitespace()
        .map(|tok| {
            if tok.starts_with("http://") || tok.starts_with("https://") {
                redact_url(tok)
            } else {
                tok.to_string()
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Strip sensitive query parameters and userinfo from a URL, keeping scheme, host, and path.
pub fn redact_url(raw: &str) -> String {
    match Url::parse(raw) {
        Ok(mut url) => {
            if !url.username().is_empty() || url.password().is_some() {
                let _ = url.set_username("redacted");
                let _ = url.set_password(None);
            }
            let pairs: Vec<(String, String)> = url
                .query_pairs()
                .map(|(k, v)| {
                    let kl = k.to_ascii_lowercase();
                    if SENSITIVE_QUERY_PARAMS.iter().any(|p| kl == *p || kl.contains(p)) {
                        (k.into_owned(), "REDACTED".to_string())
                    } else {
                        (k.into_owned(), v.into_owned())
                    }
                })
                .collect();
            if pairs.is_empty() {
                url.set_query(None);
            } else {
                let mut q = url.query_pairs_mut();
                q.clear();
                for (k, v) in pairs {
                    q.append_pair(&k, &v);
                }
            }
            url.to_string()
        }
        Err(_) => "[REDACTED_URL]".to_string(),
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
                Value::String(format!("{}...[TRUNCATED]", &redacted[..512]))
            } else {
                Value::String(redacted)
            }
        }
        Value::Array(arr) => {
            Value::Array(arr.iter().take(16).map(|v| sanitize_value(v, depth + 1)).collect())
        }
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
pub fn sanitize_metadata(
    raw: &BTreeMap<String, Value>,
) -> BTreeMap<String, Value> {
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
