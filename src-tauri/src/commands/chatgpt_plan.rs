//! Sign in with ChatGPT, official open-source plan-usage flow.
//! Credentials never leave Rust. No Codex files, API keys, proxy or billing fallback.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine as _};
use futures_util::StreamExt;
use rand::{rngs::OsRng, RngCore};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs::{self, File, OpenOptions},
    path::PathBuf,
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};
use tauri::{ipc::Channel, AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpListener,
    sync::watch,
    time::timeout,
};
use url::Url;

use crate::utils::keychain::{KeyringIo, OsKeyring};

pub(super) const KEYCHAIN_SERVICE: &str = "com.plethora.app.chatgpt-plan";
const ISSUER: &str = "https://auth.openai.com";
const AUTHORIZE: &str = "https://auth.openai.com/api/accounts/authorize";
const TOKEN: &str = "https://auth.openai.com/api/accounts/oauth/token";
const OIDC: &str = "https://auth.openai.com/.well-known/openid-configuration";
const JWKS: &str = "https://auth.openai.com/.well-known/jwks.json";
const RESOURCE: &str = "https://api.openai.com/v1";
const RESPONSES: &str = "https://api.openai.com/v1/responses";
const MODELS: &str = "https://api.openai.com/v1/models";
const USAGE_SCOPE: &str = "chatgpt.tokens.use.direct";
const SCOPES: &str =
    "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const CALLBACK: &str = "/auth/callback";
const MAX_RECORD: usize = 256 * 1024;
// OAuth records are small; live model listings include substantial nested
// metadata. This applies only to the decoded GET /v1/models response.
const MAX_MODEL_CATALOG: usize = 4 * 1024 * 1024;
const MAX_EVENT: usize = 128 * 1024;
const MAX_OUTPUT: usize = 512 * 1024;

#[derive(Debug, Serialize)]
pub struct PlanError {
    code: &'static str,
    message: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    status: Option<u16>,
    #[serde(skip_serializing_if = "Option::is_none")]
    request_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    provider_code: Option<String>,
}

type Result<T> = std::result::Result<T, PlanError>;

fn error(code: &'static str, message: &'static str) -> PlanError {
    PlanError {
        code,
        message,
        status: None,
        request_id: None,
        provider_code: None,
    }
}

fn storage_error() -> PlanError {
    error(
        "connection_storage",
        "Couldn't read or save the local ChatGPT connection.",
    )
}
fn keychain_error() -> PlanError {
    error(
        "keychain_required",
        "Plethora couldn't access your OS keychain. Enable or unlock it, then try again.",
    )
}
fn identity_error() -> PlanError {
    error(
        "unverified_account",
        "Couldn't verify this ChatGPT account. Please sign in again.",
    )
}
fn network_error() -> PlanError {
    error(
        "provider_unreachable",
        "Couldn't reach ChatGPT. Check your connection and try again.",
    )
}
fn stream_error() -> PlanError {
    error(
        "incomplete_response",
        "ChatGPT didn't complete the response.",
    )
}
fn reconnect_error() -> PlanError {
    error(
        "reconnect_required",
        "Reconnect your ChatGPT account in AI settings.",
    )
}
fn cancelled() -> PlanError {
    error("cancelled", "ChatGPT request cancelled.")
}

// This public-client flow is enabled on desktop by default. Set either
// PLETHORA_LOCAL_CHATGPT_PLAN_PREVIEW=0 (build) or
// PLETHORA_CHATGPT_PLAN_PREVIEW=0 (runtime) to disable it.
fn preview_available(desktop: bool, local_build: Option<&str>, runtime: Option<&str>) -> bool {
    desktop && local_build != Some("0") && runtime != Some("0")
}

fn available() -> bool {
    preview_available(
        cfg!(any(target_os = "linux", target_os = "macos")),
        option_env!("PLETHORA_LOCAL_CHATGPT_PLAN_PREVIEW"),
        std::env::var("PLETHORA_CHATGPT_PLAN_PREVIEW")
            .ok()
            .as_deref(),
    )
}

fn ensure_available() -> Result<()> {
    available().then_some(()).ok_or_else(|| {
        error(
            "preview_unavailable",
            "ChatGPT plan usage isn't available in this build.",
        )
    })
}

fn client(seconds: u64) -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(seconds))
        .build()
        .map_err(|_| network_error())
}

fn now() -> i64 {
    chrono::Utc::now().timestamp()
}

fn random_secret() -> String {
    let mut data = [0; 32];
    OsRng.fill_bytes(&mut data);
    B64.encode(data)
}

#[derive(Default, Deserialize, Serialize)]
struct LocalRegistration {
    host_id: String,
    client_id: Option<String>,
    subject: Option<String>,
    account_label: Option<String>,
    token: Option<PlanToken>,
    needs_reconnect: bool,
}

#[derive(Deserialize, Serialize)]
struct PlanToken {
    access: Option<String>,
    refresh: Option<String>,
    id: String,
    scopes: String,
    expires_at: i64,
    earliest_refresh_at: Option<i64>,
}

#[derive(Deserialize)]
struct Exchange {
    access_token: Option<String>,
    refresh_token: Option<String>,
    id_token: Option<String>,
    token_type: Option<String>,
    scope: Option<String>,
    expires_in: Option<i64>,
    earliest_refresh_at: Option<Value>,
}

fn plan_granted(scopes: &str) -> bool {
    scopes
        .split_ascii_whitespace()
        .any(|scope| scope == USAGE_SCOPE)
        && scopes
            .split_ascii_whitespace()
            .any(|scope| scope == "resource.invoke")
}

impl PlanToken {
    fn from_exchange(exchange: Exchange, prior: Option<&Self>, id: String) -> Result<Self> {
        let scopes = exchange
            .scope
            .or_else(|| prior.map(|value| value.scopes.clone()))
            .unwrap_or_default();
        let plan = plan_granted(&scopes);
        let valid_token = |value: &String| !value.is_empty() && value.len() <= 64 * 1024;
        let access = exchange.access_token.filter(valid_token);
        let refresh = exchange.refresh_token.filter(valid_token);
        let expires = exchange
            .expires_in
            .filter(|duration| (1..=86_400).contains(duration));
        if plan
            && (!exchange
                .token_type
                .as_deref()
                .is_some_and(|v| v.eq_ignore_ascii_case("bearer"))
                || access.is_none()
                || expires.is_none()
                || (prior.is_some() && refresh.is_none()))
        {
            return Err(identity_error());
        }
        let earliest_refresh_at = exchange.earliest_refresh_at.as_ref().and_then(|v| {
            v.as_i64().or_else(|| {
                chrono::DateTime::parse_from_rfc3339(v.as_str()?)
                    .ok()
                    .map(|dt| dt.timestamp())
            })
        });
        Ok(Self {
            access: if plan { access } else { None },
            refresh: if plan { refresh } else { None },
            id,
            scopes,
            expires_at: now().saturating_add(expires.unwrap_or_default()),
            earliest_refresh_at,
        })
    }
}

struct Record {
    account: String,
    registration: LocalRegistration,
    _lock: File,
}

fn connection_dir(app: &AppHandle) -> Result<PathBuf> {
    Ok(app
        .path()
        .app_config_dir()
        .map_err(|_| storage_error())?
        .join("chatgpt-plan"))
}

fn read_registration(keychain: &dyn KeyringIo, account: &str) -> Result<LocalRegistration> {
    match keychain.get(KEYCHAIN_SERVICE, account) {
        Ok(payload) if payload.len() <= MAX_RECORD => {
            serde_json::from_str(&payload).map_err(|_| storage_error())
        }
        Err(e) if e == "keyring get: No matching entry found in secure storage" => {
            Ok(LocalRegistration::default())
        }
        Ok(_) => Err(storage_error()),
        Err(_) => Err(keychain_error()),
    }
}

impl Record {
    async fn read(app: &AppHandle) -> Result<Self> {
        let dir = connection_dir(app)?;
        let mut builder = fs::DirBuilder::new();
        builder.recursive(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt;
            builder.mode(0o700);
        }
        builder.create(&dir).map_err(|_| storage_error())?;
        let mut options = OpenOptions::new();
        options.create(true).truncate(false).read(true).write(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let lock = options
            .open(dir.join("connection.lock"))
            .map_err(|_| storage_error())?;
        lock.try_lock().map_err(|_| {
            error(
                "connection_busy",
                "ChatGPT is already connecting or updating. Try again in a moment.",
            )
        })?;
        // Use a stable, installation-local record; never expose a token-bearing
        // file to the webview or generic document import commands.
        let account = B64.encode(Sha256::digest(dir.as_os_str().as_encoded_bytes()));
        let key = account.clone();
        let registration = tokio::task::spawn_blocking(move || read_registration(&OsKeyring, &key))
            .await
            .map_err(|_| storage_error())??;
        Ok(Self {
            account,
            registration,
            _lock: lock,
        })
    }

    async fn save(&self) -> Result<()> {
        // This isolated account is explicitly requested by the user and can
        // only use the reserved OS keychain service. Never use the generic
        // app preference or its encrypted-file fallback to store this grant.
        let json = serde_json::to_string(&self.registration).map_err(|_| storage_error())?;
        if json.len() > MAX_RECORD {
            return Err(storage_error());
        }
        let account = self.account.clone();
        tokio::task::spawn_blocking(move || {
            OsKeyring
                .set(KEYCHAIN_SERVICE, &account, &json)
                .map_err(|_| keychain_error())
        })
        .await
        .map_err(|_| storage_error())?
    }
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanStatus {
    available: bool,
    connected: bool,
    plan_usage_enabled: bool,
    needs_reconnect: bool,
    account_label: Option<String>,
    keychain_required: bool,
}

fn status(record: &LocalRegistration) -> PlanStatus {
    PlanStatus {
        available: true,
        connected: record.token.is_some(),
        plan_usage_enabled: record
            .token
            .as_ref()
            .is_some_and(|t| plan_granted(&t.scopes) && t.access.is_some()),
        needs_reconnect: record.needs_reconnect,
        account_label: record.token.as_ref().and(record.account_label.clone()),
        keychain_required: false,
    }
}

#[tauri::command]
pub async fn chatgpt_plan_status(app: AppHandle) -> Result<PlanStatus> {
    if !available() {
        return Ok(PlanStatus::default());
    }
    // An untouched install doesn't probe an OS keychain or create any
    // connection files just to populate the provider picker.
    if !connection_dir(&app)?
        .join("connection.lock")
        .try_exists()
        .map_err(|_| storage_error())?
    {
        return Ok(PlanStatus {
            available: true,
            ..PlanStatus::default()
        });
    }
    match Record::read(&app).await {
        Ok(record) => Ok(status(&record.registration)),
        Err(err) if err.code == "keychain_required" => Ok(PlanStatus {
            available: true,
            keychain_required: true,
            ..PlanStatus::default()
        }),
        Err(err) => Err(err),
    }
}

fn harmless_label(value: &str) -> Option<String> {
    (!value.is_empty() && value.len() <= 256 && !value.chars().any(char::is_control))
        .then(|| value.to_owned())
}

fn provider_identifier(value: &str) -> Option<String> {
    (!value.is_empty()
        && value.len() <= 128
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.')))
    .then(|| value.to_owned())
}

fn extend_bounded(buf: &mut Vec<u8>, block: &[u8], limit: usize) -> bool {
    if buf.len().saturating_add(block.len()) > limit {
        return false;
    }
    buf.extend_from_slice(block);
    true
}

async fn bounded_response(
    response: reqwest::Response,
    limit: usize,
    oversized: fn() -> PlanError,
) -> Result<Vec<u8>> {
    let mut stream = response.bytes_stream();
    let mut buffer = Vec::new();
    while let Some(block) = stream.next().await {
        let block = block.map_err(|_| network_error())?;
        if !extend_bounded(&mut buffer, &block, limit) {
            return Err(oversized());
        }
    }
    Ok(buffer)
}

async fn bounded_json(response: reqwest::Response) -> Result<Value> {
    let buffer = bounded_response(response, MAX_RECORD, stream_error).await?;
    serde_json::from_slice(&buffer).map_err(|_| stream_error())
}

const PLAN_LIMIT_MESSAGE: &str =
    "ChatGPT reached a usage limit. Check Manage usage in AI settings.";

fn is_plan_limit_code(code: &str) -> bool {
    matches!(
        code,
        "usage_limit_reached" | "insufficient_quota" | "quota_exceeded"
            | "rate_limit_exceeded" | "rate_limit_error"
    )
}

async fn provider_error(response: reqwest::Response) -> PlanError {
    let status = response.status().as_u16();
    let request_id = response
        .headers()
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .and_then(provider_identifier);
    let body = bounded_json(response).await.unwrap_or(Value::Null);
    let provider_code = body
        .pointer("/error/code")
        .or_else(|| body.get("error"))
        .and_then(Value::as_str)
        .and_then(provider_identifier);
    let (code, message) = match (status, provider_code.as_deref()) {
        (_, Some(code)) if is_plan_limit_code(code) => ("plan_limit", PLAN_LIMIT_MESSAGE),
        (_, Some("subscription_sharing_user_not_eligible")) => (
            "account_not_eligible",
            "This ChatGPT account or workspace isn't eligible for plan usage.",
        ),
        (401, _) => (
            "reconnect_required",
            "ChatGPT didn't accept this connection. Reconnect it in AI settings.",
        ),
        (403, _) => (
            "provider_permission",
            "ChatGPT didn't authorize this request. Check your account and its permissions.",
        ),
        (429, _) => ("plan_limit", PLAN_LIMIT_MESSAGE),
        (500..=599, _) => (
            "provider_unreachable",
            "ChatGPT is temporarily unavailable. Try again later.",
        ),
        _ => ("provider_failure", "ChatGPT couldn't process this request."),
    };
    PlanError {
        code,
        message,
        status: Some(status),
        request_id,
        provider_code,
    }
}

async fn exchange(client: &reqwest::Client, form: &[(&str, &str)]) -> Result<Exchange> {
    let response = client
        .post(TOKEN)
        .form(form)
        .send()
        .await
        .map_err(|_| network_error())?;
    if !response.status().is_success() {
        return Err(provider_error(response).await);
    }
    serde_json::from_value(bounded_json(response).await?).map_err(|_| identity_error())
}

#[derive(Deserialize)]
struct JwtHeader {
    alg: String,
    kid: String,
}

#[derive(Deserialize)]
struct Claims {
    iss: String,
    aud: Value,
    azp: Option<String>,
    exp: i64,
    nbf: Option<i64>,
    iat: i64,
    nonce: Option<String>,
    sub: String,
    email: Option<String>,
}

fn validate_claims(claims: &Claims, client_id: &str, nonce: &str, now: i64) -> bool {
    let audience_matches = match &claims.aud {
        Value::String(id) => id == client_id,
        Value::Array(ids) => {
            ids.iter().all(Value::is_string)
                && ids.iter().any(|id| id.as_str() == Some(client_id))
                && (ids.len() == 1 || claims.azp.as_deref() == Some(client_id))
        }
        _ => false,
    };
    claims.iss == ISSUER
        && audience_matches
        && claims.azp.as_deref().is_none_or(|azp| azp == client_id)
        && claims.exp > now
        && claims.iat <= now + 5
        && claims.exp > claims.iat
        && claims.nbf.is_none_or(|time| time <= now + 5)
        && claims.nonce.as_deref() == Some(nonce)
        && harmless_label(&claims.sub).is_some()
}

async fn verify_identity(
    client: &reqwest::Client,
    token: &str,
    client_id: &str,
    nonce: &str,
) -> Result<Claims> {
    if token.len() > 64 * 1024 {
        return Err(identity_error());
    }
    let (signed, sig) = token.rsplit_once('.').ok_or_else(identity_error)?;
    let (head, body) = signed.split_once('.').ok_or_else(identity_error)?;
    let header_bytes = B64.decode(head).map_err(|_| identity_error())?;
    let header: JwtHeader = serde_json::from_slice(&header_bytes).map_err(|_| identity_error())?;
    if header.alg != "RS256" || provider_identifier(&header.kid).is_none() {
        return Err(identity_error());
    }
    let response = client.get(JWKS).send().await.map_err(|_| network_error())?;
    if !response.status().is_success() {
        return Err(provider_error(response).await);
    }
    let jwks = bounded_json(response).await?;
    let key = jwks
        .get("keys")
        .and_then(Value::as_array)
        .and_then(|keys| {
            keys.iter().find(|k| {
                k.get("kid").and_then(Value::as_str) == Some(header.kid.as_str())
                    && k.get("kty").and_then(Value::as_str) == Some("RSA")
                    && k.get("use")
                        .and_then(Value::as_str)
                        .is_none_or(|u| u == "sig")
                    && k.get("alg")
                        .and_then(Value::as_str)
                        .is_none_or(|a| a == "RS256")
            })
        })
        .ok_or_else(identity_error)?;
    let key_part = |name| {
        key.get(name)
            .and_then(Value::as_str)
            .and_then(|s| B64.decode(s).ok())
            .ok_or_else(identity_error)
    };
    let n = key_part("n")?;
    let e = key_part("e")?;
    let signature = B64.decode(sig).map_err(|_| identity_error())?;
    ring::signature::RsaPublicKeyComponents { n: &n, e: &e }
        .verify(
            &ring::signature::RSA_PKCS1_2048_8192_SHA256,
            signed.as_bytes(),
            &signature,
        )
        .map_err(|_| identity_error())?;
    let body = B64.decode(body).map_err(|_| identity_error())?;
    let claims: Claims = serde_json::from_slice(&body).map_err(|_| identity_error())?;
    if !validate_claims(&claims, client_id, nonce, now()) {
        return Err(identity_error());
    }
    Ok(claims)
}

#[derive(Debug)]
struct CallbackResult {
    code: String,
    client_id: Option<String>,
}

fn parse_callback(target: &str, expected_state: &str) -> Option<Result<CallbackResult>> {
    if !target.starts_with("/auth/callback?") {
        return None;
    }
    let url = Url::parse(&format!("http://127.0.0.1{target}")).ok()?;
    let mut collected = HashMap::new();
    for (key, value) in url.query_pairs() {
        if collected.insert(key, value).is_some() {
            return None;
        }
    }
    if collected.get("state")?.as_ref() != expected_state {
        return None;
    }
    if collected.contains_key("error") {
        return Some(Err(error(
            "authorization_declined",
            "ChatGPT authorization was not granted.",
        )));
    }
    let code = collected
        .get("code")
        .filter(|s| !s.is_empty() && s.len() <= 4096)?
        .to_string();
    let client_id = collected.get("client_id").map(|v| v.to_string());
    Some(Ok(CallbackResult { code, client_id }))
}

async fn wait_callback(listener: TcpListener, state: &str) -> Result<CallbackResult> {
    timeout(Duration::from_secs(180), async {
        loop {
            let (mut socket, _) = listener.accept().await.map_err(|_| network_error())?;
            let result = timeout(Duration::from_secs(2), async {
                let mut bytes = Vec::with_capacity(4096);
                let mut chunk = [0; 1024];
                loop {
                    let count = socket.read(&mut chunk).await.ok()?;
                    if count == 0 || bytes.len() + count > 8192 { return None; }
                    bytes.extend_from_slice(&chunk[..count]);
                    if bytes.windows(2).any(|ending| ending == b"\r\n") { break; }
                }
                let first_line = std::str::from_utf8(&bytes).ok()?.lines().next()?;
                let mut parts = first_line.split_ascii_whitespace();
                if parts.next()? != "GET" { return None; }
                let target = parts.next()?;
                if !parts.next()?.starts_with("HTTP/1.") { return None; }
                parse_callback(target, state)
            }).await.ok().flatten();
            let reply = if result.is_some() {
                b"HTTP/1.1 200 OK\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nReturn to Plethora to finish connecting.".as_slice()
            } else {
                b"HTTP/1.1 400 Bad Request\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nInvalid authorization callback.".as_slice()
            };
            let _ = timeout(Duration::from_secs(1), socket.write_all(reply)).await;
            if let Some(result) = result { return result; }
        }
    }).await.map_err(|_| error("authorization_timeout", "ChatGPT sign-in timed out. Try again."))?
}

#[tauri::command]
pub async fn chatgpt_plan_sign_in(app: AppHandle) -> Result<PlanStatus> {
    ensure_available()?;
    let mut record = Record::read(&app).await?;
    if record.registration.host_id.is_empty() {
        record.registration.host_id = format!("urn:uuid:{}", uuid::Uuid::new_v4());
        record.save().await?;
    }
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .await
        .map_err(|_| network_error())?;
    let port = listener.local_addr().map_err(|_| network_error())?.port();
    let redirect_uri = format!("http://127.0.0.1:{port}{CALLBACK}");
    let state = random_secret();
    let nonce = random_secret();
    let verifier = random_secret();
    let challenge = B64.encode(Sha256::digest(verifier.as_bytes()));
    let mut url = Url::parse(AUTHORIZE).map_err(|_| identity_error())?;
    let registration = &record.registration;
    let prior_client = registration.client_id.as_deref();
    url.query_pairs_mut().extend_pairs([
        ("client_id", prior_client.unwrap_or("dynamic_agent_client")),
        ("ext_agent_host_id", &registration.host_id),
        ("response_type", "code"),
        ("redirect_uri", &redirect_uri),
        ("scope", SCOPES),
        ("resource", RESOURCE),
        ("state", &state),
        ("nonce", &nonce),
        ("code_challenge_method", "S256"),
        ("code_challenge", &challenge),
    ]);
    if prior_client.is_none() {
        url.query_pairs_mut()
            .append_pair("agent_name_hint", "Plethora");
    } else if registration
        .token
        .as_ref()
        .is_some_and(|t| !plan_granted(&t.scopes))
    {
        url.query_pairs_mut().append_pair("prompt", "consent");
    }
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|_| {
            error(
                "browser_unavailable",
                "Couldn't open the ChatGPT sign-in page.",
            )
        })?;
    let callback = wait_callback(listener, &state).await?;
    let client_id = match (prior_client, callback.client_id) {
        (Some(expected), Some(received)) if expected != received => return Err(identity_error()),
        (Some(expected), _) => expected.to_owned(),
        (None, Some(received))
            if received.starts_with("oaiapp_") && provider_identifier(&received).is_some() =>
        {
            received
        }
        _ => return Err(identity_error()),
    };
    // Preserve the registration across a failed exchange without storing the code.
    record.registration.client_id = Some(client_id.clone());
    record.save().await?;
    let client = client(20)?;
    let response = exchange(
        &client,
        &[
            ("grant_type", "authorization_code"),
            ("client_id", &client_id),
            ("code", &callback.code),
            ("code_verifier", &verifier),
            ("redirect_uri", &redirect_uri),
            ("resource", RESOURCE),
        ],
    )
    .await?;
    let id = response.id_token.clone().ok_or_else(identity_error)?;
    let claims = verify_identity(&client, &id, &client_id, &nonce).await?;
    if record
        .registration
        .subject
        .as_deref()
        .is_some_and(|sub| sub != claims.sub)
    {
        return Err(error(
            "account_mismatch",
            "Choose the ChatGPT account already linked to this registration.",
        ));
    }
    let token = PlanToken::from_exchange(response, None, id)?;
    record.registration.subject = Some(claims.sub);
    record.registration.account_label = claims.email.as_deref().and_then(harmless_label);
    record.registration.token = Some(token);
    record.registration.needs_reconnect = false;
    record.save().await?;
    Ok(status(&record.registration))
}

fn terminal_refresh_failure(code: Option<&str>) -> bool {
    matches!(
        code,
        Some(
            "invalid_grant"
                | "invalid_refresh_token"
                | "token_expired"
                | "refresh_token_expired"
                | "refresh_token_invalidated"
                | "refresh_token_reused"
        )
    )
}

async fn access_token(app: &AppHandle) -> Result<String> {
    let mut record = Record::read(app).await?;
    let token = record
        .registration
        .token
        .as_ref()
        .ok_or_else(reconnect_error)?;
    if !plan_granted(&token.scopes) {
        return Err(error(
            "plan_permission_required",
            "Enable ChatGPT plan usage in AI settings.",
        ));
    }
    let expires_in = token.expires_at - now();
    if expires_in > 60
        || (expires_in > 0 && token.earliest_refresh_at.is_some_and(|time| time > now()))
    {
        return token.access.clone().ok_or_else(reconnect_error);
    }
    let Some(refresh) = token.refresh.as_deref() else {
        if expires_in > 0 {
            return token.access.clone().ok_or_else(reconnect_error);
        }
        return Err(reconnect_error());
    };
    if token.earliest_refresh_at.is_some_and(|time| time > now()) {
        return Err(error(
            "refresh_too_early",
            "ChatGPT can't renew this session yet. Try again shortly.",
        ));
    }
    let client_id = record
        .registration
        .client_id
        .as_deref()
        .ok_or_else(reconnect_error)?;
    let client = client(20)?;
    let refreshed = match exchange(
        &client,
        &[
            ("grant_type", "refresh_token"),
            ("client_id", client_id),
            ("refresh_token", refresh),
            ("resource", RESOURCE),
        ],
    )
    .await
    {
        Ok(value) => value,
        Err(err) if terminal_refresh_failure(err.provider_code.as_deref()) => {
            record.registration.token = None;
            record.registration.needs_reconnect = true;
            record.save().await?;
            return Err(reconnect_error());
        }
        Err(err) => return Err(err),
    };
    // Identity remains the verified account of this serialized refresh grant;
    // never replace it with unverified claims from a refreshed ID token.
    let new_token = PlanToken::from_exchange(refreshed, Some(token), token.id.clone())?;
    let access = new_token.access.clone();
    record.registration.token = Some(new_token);
    record.save().await?;
    access.ok_or_else(|| {
        error(
            "plan_permission_required",
            "Enable ChatGPT plan usage in AI settings.",
        )
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisconnectStatus {
    remote_revoked: bool,
}

async fn revoke(client: &reqwest::Client, refresh: &str, client_id: &str) -> bool {
    async fn endpoint(client: &reqwest::Client) -> Option<Url> {
        let response = client.get(OIDC).send().await.ok()?;
        if !response.status().is_success() {
            return None;
        }
        let data = bounded_json(response).await.ok()?;
        if data.get("issuer")?.as_str()? != ISSUER {
            return None;
        }
        let url = Url::parse(data.get("revocation_endpoint")?.as_str()?).ok()?;
        (url.origin().ascii_serialization() == ISSUER
            && url.username().is_empty()
            && url.password().is_none()
            && url.fragment().is_none())
        .then_some(url)
    }
    let Some(url) = endpoint(client).await else {
        return false;
    };
    for i in 0..2 {
        if i > 0 {
            tokio::time::sleep(Duration::from_millis(250)).await;
        }
        match client
            .post(url.clone())
            .form(&[
                ("token", refresh),
                ("token_type_hint", "refresh_token"),
                ("client_id", client_id),
            ])
            .send()
            .await
        {
            Ok(response) if response.status() == reqwest::StatusCode::OK => return true,
            Ok(response) if !response.status().is_server_error() => return false,
            _ => {}
        }
    }
    false
}

#[tauri::command]
pub async fn chatgpt_plan_disconnect(app: AppHandle) -> Result<DisconnectStatus> {
    ensure_available()?;
    let mut record = Record::read(&app).await?;
    if let Ok(map) = OPERATIONS.lock() {
        for operation in map.values() {
            let _ = operation.cancel.send(true);
        }
    }
    let remote_revoked = match (&record.registration.token, &record.registration.client_id) {
        (Some(token), Some(id)) => match &token.refresh {
            Some(refresh) => match client(5) {
                Ok(client) => revoke(&client, refresh, id).await,
                Err(_) => false,
            },
            None => token.access.is_none(),
        },
        _ => true,
    };
    record.registration.token = None;
    record.registration.needs_reconnect = false;
    record.save().await?;
    Ok(DisconnectStatus { remote_revoked })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanModel {
    #[serde(skip_serializing_if = "Option::is_none")]
    image_input: Option<bool>,
    id: String,
    name: String,
}

#[tauri::command]
pub async fn chatgpt_plan_models(app: AppHandle) -> Result<Vec<PlanModel>> {
    ensure_available()?;
    let access = access_token(&app).await?;
    let response = client(20)?
        .get(MODELS)
        .bearer_auth(access)
        .send()
        .await
        .map_err(|_| network_error())?;
    if !response.status().is_success() {
        return Err(provider_error(response).await);
    }
    let body = bounded_response(response, MAX_MODEL_CATALOG, model_catalog_too_large).await?;
    parse_model_catalog(&body)
}

fn model_catalog_too_large() -> PlanError {
    error(
        "model_catalog_too_large",
        "ChatGPT returned a model catalog that is too large to load.",
    )
}

fn invalid_model_catalog() -> PlanError {
    error(
        "invalid_model_catalog",
        "ChatGPT returned a model catalog Plethora couldn't read. Your sign-in is still saved.",
    )
}

fn parse_model_catalog(body: &[u8]) -> Result<Vec<PlanModel>> {
    let body: Value = serde_json::from_slice(body).map_err(|_| invalid_model_catalog())?;
    let models = body
        .get("models")
        .and_then(Value::as_array)
        .ok_or_else(invalid_model_catalog)?;
    Ok(models
        .iter()
        .filter_map(|model| {
            if model.get("visibility")?.as_str()? != "list" {
                return None;
            }
            Some(PlanModel {
                image_input: model
                    .get("input_modalities")
                    .and_then(Value::as_array)
                    .map(|inputs| inputs.iter().any(|v| v == "image")),
                id: provider_identifier(model.get("slug")?.as_str()?)?,
                name: harmless_label(model.get("display_name")?.as_str()?)?,
            })
        })
        .collect())
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Role {
    System,
    Developer,
    User,
    Assistant,
}

#[derive(Deserialize)]
pub struct PlanMessage {
    role: Role,
    content: String,
}

#[derive(Serialize)]
pub struct PlanCompletion {
    #[serde(skip_serializing_if = "Option::is_none")]
    usage: Option<Value>,
    text: String,
}

fn completion_body(
    model: String,
    messages: Vec<PlanMessage>,
    review_image: Option<String>,
    figure_image: Option<String>,
) -> Result<Value> {
    if provider_identifier(&model).is_none()
        || messages.is_empty()
        || messages.len() > 256
        || messages.iter().map(|m| m.content.len()).sum::<usize>() > 1024 * 1024
        || !messages
            .iter()
            .any(|m| matches!(m.role, Role::User) && !m.content.trim().is_empty())
    {
        return Err(error(
            "unsupported_input",
            "This message is empty, too large, or unsupported by the ChatGPT plan connection.",
        ));
    }
    let mut input: Vec<_> = messages
        .into_iter()
        .filter(|m| !m.content.trim().is_empty())
        .map(|m| {
            let role = match m.role {
                Role::System | Role::Developer => "developer",
                Role::User => "user",
                Role::Assistant => "assistant",
            };
            json!({ "role": role, "content": m.content })
        })
        .collect();
    if review_image.is_some() && figure_image.is_some() {
        return Err(error("unsupported_input", "Expected only one image."));
    }
    // Keep the rendered-review limit unchanged. An original PDF crop may need
    // more pixels for legibility and has its own one-PNG input boundary.
    let image_limit = if figure_image.is_some() { 8_500_000 } else { 350_000 };
    if let Some(image) = figure_image.or(review_image) {
        let invalid = || error("unsupported_input", "Expected one bounded PNG image.");
        if image.len() > image_limit
            || input.len() != 2
            || input[0]["role"] != "developer"
            || input[1]["role"] != "user"
        {
            return Err(invalid());
        }
        let data = image
            .strip_prefix("data:image/png;base64,")
            .ok_or_else(invalid)?;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(data)
            .map_err(|_| invalid())?;
        if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
            return Err(invalid());
        }
        let text = input[1]["content"].take();
        input[1]["content"] = json!([
            {"type":"input_text","text":text},
            {"type":"input_image","image_url":image,"detail":"auto"}
        ]);
    }
    Ok(json!({ "model": model, "input": input, "store": false, "stream": true }))
}

#[derive(Default)]
struct Sse {
    line: Vec<u8>,
    data: Vec<u8>,
    text: String,
    completed: bool,
    usage: Option<Value>,
}

impl Sse {
    fn push(&mut self, chunk: &[u8], mut emit: impl FnMut(&str)) -> Result<()> {
        for part in chunk.split_inclusive(|b| *b == b'\n') {
            if self.completed {
                return Ok(());
            }
            if self.line.len() + part.len() > MAX_EVENT {
                return Err(stream_error());
            }
            self.line.extend_from_slice(part);
            if part.last() != Some(&b'\n') {
                continue;
            }
            self.line.pop();
            if self.line.last() == Some(&b'\r') {
                self.line.pop();
            }
            if self.line.is_empty() && !self.data.is_empty() {
                let data = std::mem::take(&mut self.data);
                self.handle_event(&data, &mut emit)?;
            } else if let Some(data) = self.line.strip_prefix(b"data:") {
                if self.data.len() + data.len() + 1 > MAX_EVENT {
                    return Err(stream_error());
                }
                if !self.data.is_empty() {
                    self.data.push(b'\n');
                }
                self.data
                    .extend_from_slice(data.strip_prefix(b" ").unwrap_or(data));
            }
            self.line.clear();
        }
        Ok(())
    }

    fn handle_event(&mut self, data: &[u8], emit: &mut impl FnMut(&str)) -> Result<()> {
        if data == b"[DONE]" {
            return Ok(());
        }
        let event: Value = serde_json::from_slice(data).map_err(|_| stream_error())?;
        match event.get("type").and_then(Value::as_str) {
            Some("response.output_text.delta" | "response.refusal.delta") => {
                let delta = event
                    .get("delta")
                    .and_then(Value::as_str)
                    .ok_or_else(stream_error)?;
                if self.text.len() + delta.len() > MAX_OUTPUT {
                    return Err(stream_error());
                }
                self.text.push_str(delta);
                emit(delta);
            }
            Some("response.completed") => {
                let response = &event["response"];
                if response["status"]
                    .as_str()
                    .is_some_and(|s| s != "completed")
                {
                    return Err(stream_error());
                }
                let usage = &response["usage"];
                if let Some(output) = usage["output_tokens"].as_u64() {
                    self.usage = Some(json!({
                        "promptTokens": usage["input_tokens"].as_u64(),
                        "completionTokens": output,
                        "totalTokens": usage["total_tokens"].as_u64()
                    }));
                }
                self.completed = true;
            }
            Some("response.failed" | "response.incomplete" | "error") => {
                let code = event.pointer("/response/error/code")
                    .or_else(|| event.pointer("/error/code"))
                    .or_else(|| event.get("code"))
                    .and_then(Value::as_str);
                if let Some(code) = code.filter(|code| is_plan_limit_code(code)) {
                    let mut failure = error("plan_limit", PLAN_LIMIT_MESSAGE);
                    failure.provider_code = Some(code.to_owned());
                    return Err(failure);
                }
                return Err(stream_error());
            }
            _ => {}
        }
        Ok(())
    }

    fn finish(self) -> Result<PlanCompletion> {
        if !self.completed || self.text.trim().is_empty() {
            return Err(stream_error());
        }
        Ok(PlanCompletion {
            text: self.text,
            usage: self.usage,
        })
    }
}

struct Operation {
    cancel: watch::Sender<bool>,
    touched: Instant,
    started: bool,
}
static OPERATIONS: LazyLock<Mutex<HashMap<String, Operation>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
struct Guard(String);
impl Drop for Guard {
    fn drop(&mut self) {
        if let Ok(mut map) = OPERATIONS.lock() {
            map.remove(&self.0);
        }
    }
}

fn operation_id(id: &str) -> Result<()> {
    uuid::Uuid::parse_str(id)
        .map(|_| ())
        .map_err(|_| error("invalid_operation", "Invalid ChatGPT operation."))
}

fn start_operation(id: String) -> Result<(Guard, watch::Receiver<bool>)> {
    operation_id(&id)?;
    let mut map = OPERATIONS.lock().map_err(|_| stream_error())?;
    map.retain(|_, op| op.started || op.touched.elapsed() < Duration::from_secs(30));
    if let Some(op) = map.get(&id) {
        if *op.cancel.borrow() {
            return Err(cancelled());
        }
        return Err(error(
            "duplicate_operation",
            "This ChatGPT operation already started.",
        ));
    }
    if map.len() >= 128 {
        return Err(error(
            "connection_busy",
            "Too many pending ChatGPT requests.",
        ));
    }
    let (cancel, receiver) = watch::channel(false);
    map.insert(
        id.clone(),
        Operation {
            cancel,
            touched: Instant::now(),
            started: true,
        },
    );
    Ok((Guard(id), receiver))
}

#[tauri::command]
pub async fn chatgpt_plan_cancel(operation_id: String) -> Result<()> {
    ensure_available()?;
    self::operation_id(&operation_id)?;
    let mut map = OPERATIONS.lock().map_err(|_| stream_error())?;
    map.retain(|_, op| op.started || op.touched.elapsed() < Duration::from_secs(30));
    if let Some(existing) = map.get(&operation_id) {
        let _ = existing.cancel.send(true);
    } else if map.len() < 128 {
        let (cancel, _) = watch::channel(true);
        map.insert(
            operation_id,
            Operation {
                cancel,
                touched: Instant::now(),
                started: false,
            },
        );
    }
    Ok(())
}

#[tauri::command]
pub async fn chatgpt_plan_complete(
    app: AppHandle,
    model: String,
    messages: Vec<PlanMessage>,
    operation_id: String,
    events: Channel<String>,
    stream_deltas: bool,
    review_image: Option<String>,
    figure_image: Option<String>,
) -> Result<PlanCompletion> {
    ensure_available()?;
    let body = completion_body(model, messages, review_image, figure_image)?;
    let (_guard, mut cancelled_rx) = start_operation(operation_id)?;
    let client = client(120)?;
    // Do not cancel a rotating refresh token exchange halfway through. If a
    // cancellation arrives while refreshing, stop before sending any prompt.
    let access = access_token(&app).await?;
    if *cancelled_rx.borrow() {
        return Err(cancelled());
    }
    tokio::select! {
        biased;
        _ = cancelled_rx.changed() => Err(cancelled()),
        result = async {
            let response = client.post(RESPONSES).bearer_auth(access).json(&body)
                .send().await.map_err(|_| network_error())?;
            if !response.status().is_success() { return Err(provider_error(response).await); }
            let mut stream = response.bytes_stream();
            let mut sse = Sse::default();
            while let Some(chunk) = stream.next().await {
                let chunk = chunk.map_err(|_| stream_error())?;
                sse.push(&chunk, |delta| {
                    if stream_deltas { let _ = events.send(delta.to_owned()); }
                })?;
                if sse.completed { break; }
            }
            sse.finish()
        } => result,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct MockKeychain(std::result::Result<String, String>);
    impl KeyringIo for MockKeychain {
        fn get(&self, service: &str, account: &str) -> std::result::Result<String, String> {
            assert_eq!(service, KEYCHAIN_SERVICE);
            assert_eq!(account, "desktop-registration");
            self.0.clone()
        }
        fn set(&self, _: &str, _: &str, _: &str) -> std::result::Result<(), String> {
            panic!("read must not modify the keychain")
        }
        fn delete(&self, _: &str, _: &str) -> std::result::Result<(), String> {
            panic!("read must not modify the keychain")
        }
    }

    #[test]
    fn only_a_missing_keychain_record_starts_a_new_registration() {
        let find = |value| read_registration(&MockKeychain(value), "desktop-registration");
        let missing = find(Err(
            "keyring get: No matching entry found in secure storage".into(),
        ))
        .unwrap();
        assert!(missing.host_id.is_empty());
        assert_eq!(
            find(Err("keyring locked".into())).err().unwrap().code,
            "keychain_required"
        );
        assert!(find(Ok("malformed".into())).is_err());
        assert!(find(Ok("x".repeat(MAX_RECORD + 1))).is_err());
        let record = LocalRegistration {
            host_id: "existing-host".into(),
            ..LocalRegistration::default()
        };
        let found = find(Ok(serde_json::to_string(&record).unwrap())).unwrap();
        assert_eq!(found.host_id, "existing-host");
    }

    #[test]
    fn desktop_preview_is_enabled_by_default_unless_explicitly_disabled() {
        assert!(preview_available(true, None, None));
        assert!(!preview_available(true, Some("0"), None));
        assert!(!preview_available(true, None, Some("0")));
        assert!(preview_available(true, Some("1"), None));
        assert!(preview_available(true, None, Some("1")));
        assert!(!preview_available(false, Some("1"), Some("1")));
        assert!(!preview_available(false, None, None));
    }

    #[test]
    fn callback_checks_exact_state_and_rejects_duplicates() {
        assert!(parse_callback("/auth/callback?code=abc&state=wrong", "expected").is_none());
        assert!(parse_callback("/other?code=abc&state=expected", "expected").is_none());
        assert!(parse_callback(
            "/auth/callback?code=abc&state=expected&code=def",
            "expected"
        )
        .is_none());
        assert_eq!(
            parse_callback(
                "/auth/callback?code=abc&state=expected&client_id=oaiapp_a",
                "expected"
            )
            .unwrap()
            .unwrap()
            .client_id
            .as_deref(),
            Some("oaiapp_a")
        );
        assert_eq!(
            parse_callback(
                "/auth/callback?state=expected&error=access_denied",
                "expected"
            )
            .unwrap()
            .unwrap_err()
            .code,
            "authorization_declined"
        );
    }

    #[test]
    fn identity_scope_is_not_plan_usage() {
        assert!(!plan_granted("openid email profile"));
        assert!(!plan_granted(
            "openid resource.invoke chatgpt.tokens.use.direct.extra"
        ));
        assert!(!plan_granted("openid chatgpt.tokens.use.direct"));
        assert!(plan_granted(SCOPES));
    }

    #[test]
    fn id_claims_require_issuer_audience_expiry_and_nonce() {
        let mut claims = Claims {
            iss: ISSUER.into(),
            aud: json!("oaiapp_a"),
            azp: None,
            exp: 200,
            nbf: None,
            iat: 80,
            nonce: Some("nonce".into()),
            sub: "verified-user".into(),
            email: None,
        };
        assert!(validate_claims(&claims, "oaiapp_a", "nonce", 100));
        assert!(!validate_claims(&claims, "oaiapp_b", "nonce", 100));
        assert!(!validate_claims(&claims, "oaiapp_a", "replayed-nonce", 100));
        assert!(!validate_claims(&claims, "oaiapp_a", "nonce", 200));
        claims.aud = json!(["oaiapp_a", "other"]);
        assert!(!validate_claims(&claims, "oaiapp_a", "nonce", 100));
        claims.azp = Some("oaiapp_a".into());
        assert!(validate_claims(&claims, "oaiapp_a", "nonce", 100));
        claims.iss = "https://example.invalid".into();
        assert!(!validate_claims(&claims, "oaiapp_a", "nonce", 100));
    }

    #[test]
    fn account_model_catalog_accepts_realistic_metadata_and_keeps_server_order() {
        let fixture = json!({ "models": [
            {"slug":"example-luna","display_name":"Luna","visibility":"list","instructions":"x".repeat(934_907)},
            {"slug":"example-hidden","display_name":"Hidden","visibility":"hide"},
            {"slug":"example-sol","display_name":"Sol","visibility":"list"}
        ] });
        let bytes = serde_json::to_vec(&fixture).unwrap();
        let mut decoded = Vec::new();
        assert!(!extend_bounded(&mut decoded, &bytes, MAX_RECORD));
        assert!(bytes.chunks(8192).all(|part| extend_bounded(
            &mut decoded,
            part,
            MAX_MODEL_CATALOG
        )));
        let models = parse_model_catalog(&decoded).unwrap();
        assert_eq!(
            models
                .iter()
                .map(|m| (m.id.as_str(), m.name.as_str()))
                .collect::<Vec<_>>(),
            [("example-luna", "Luna"), ("example-sol", "Sol")]
        );
    }

    #[test]
    fn model_catalog_keeps_a_hard_limit_and_reports_catalog_specific_errors() {
        let mut decoded = vec![0; MAX_MODEL_CATALOG];
        assert!(!extend_bounded(&mut decoded, &[0], MAX_MODEL_CATALOG));
        assert_eq!(decoded.len(), MAX_MODEL_CATALOG);
        assert_eq!(model_catalog_too_large().code, "model_catalog_too_large");
        assert_eq!(
            parse_model_catalog(b"{\"unexpected\":[]}")
                .err()
                .unwrap()
                .code,
            "invalid_model_catalog"
        );
    }

    #[test]
    fn sends_only_documented_preview_fields() {
        let payload = completion_body(
            "gpt-example".into(),
            vec![
                PlanMessage {
                    role: Role::System,
                    content: "Learn things.".into(),
                },
                PlanMessage {
                    role: Role::User,
                    content: "What is an atom?".into(),
                },
            ],
            None,
            None,
        )
        .unwrap();
        assert_eq!(
            payload,
            json!({
                "model": "gpt-example", "store": false, "stream": true, "input": [
                    {"role":"developer","content":"Learn things."},
                    {"role":"user","content":"What is an atom?"}
                ]
            })
        );
    }

    #[test]
    fn accepts_only_bounded_inline_review_png() {
        let body = |image: &str, figure: bool| {
            completion_body(
                "gpt-example".into(),
                vec![
                    PlanMessage {
                        role: Role::System,
                        content: "Evaluate".into(),
                    },
                    PlanMessage {
                        role: Role::User,
                        content: "Evidence".into(),
                    },
                ],
                (!figure).then(|| image.to_owned()),
                figure.then(|| image.to_owned()),
            )
        };
        let png = "data:image/png;base64,iVBORw0KGgo=";
        for figure in [true, false] {
            let input = body(png, figure).unwrap();
            assert_eq!(input["input"][1]["content"][0]["text"], "Evidence");
            assert_eq!(input["input"][1]["content"][1]["image_url"], png);
            assert!(body("https://example.com/pic.png", figure).is_err());
            assert!(body("data:image/png;base64,AAAA", figure).is_err());
        }
        assert!(body(&"a".repeat(350_001), false).is_err());
        assert!(body(&"a".repeat(8_500_001), true).is_err());
    }

    #[test]
    fn plan_review_records_usage_and_rejects_incomplete_status() {
        let mut sse = Sse::default();
        sse.handle_event(br#"{"type":"response.completed","response":{"usage":{"input_tokens":6,"output_tokens":7,"total_tokens":13}}}"#, &mut |_| {}).unwrap();
        assert_eq!(sse.usage.unwrap()["completionTokens"], 7);
        assert!(Sse::default()
            .handle_event(
                br#"{"type":"response.completed","response":{"status":"incomplete"}}"#,
                &mut |_| {}
            )
            .is_err());
    }

    #[test]
    fn plan_limit_sse_events_keep_only_safe_quota_metadata() {
        let failed = json!({"type":"response.failed","response":{"error":{
            "code":"usage_limit_reached","message":"Do not expose raw request data"
        }}});
        let result = Sse::default().handle_event(&serde_json::to_vec(&failed).unwrap(), &mut |_| {});
        let err = result.unwrap_err();
        assert_eq!(err.code, "plan_limit");
        assert_eq!(err.provider_code.as_deref(), Some("usage_limit_reached"));
        assert!(!err.message.contains("raw request data"));
    }

    #[test]
    fn sse_collects_fragmented_unicode_and_requires_completion() {
        let mut parser = Sse::default();
        let mut emitted = String::new();
        let stream = "event: response.output_text.delta\r\ndata: {\"type\":\"response.output_text.delta\",\"delta\":\"café\"}\r\n\r\ndata: {\"type\":\"response.completed\"}\n\n";
        for byte in stream.as_bytes() {
            parser
                .push(&[*byte], |delta| emitted.push_str(delta))
                .unwrap();
        }
        assert_eq!(parser.finish().unwrap().text, "café");
        assert_eq!(emitted, "café");
        let mut truncated = Sse::default();
        truncated
            .push(
                b"data: {\"type\":\"response.output_text.delta\",\"delta\":\"hello\"}\n\n",
                |_| {},
            )
            .unwrap();
        assert_eq!(
            truncated.finish().err().unwrap().code,
            "incomplete_response"
        );
    }
}
