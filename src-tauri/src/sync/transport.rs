use crate::error::{PlethoraError, Result};
use reqwest::header::{HeaderMap, HeaderValue, AUTHORIZATION, CONTENT_TYPE};

use super::api_error::map_http_error;
use super::wire::{
    CapabilitiesResponseBody, PullResponseBody, PushRequestBody, PushResponseBody, WireSyncRecord,
    SYNC_PROTOCOL_VERSION,
};

fn stale_key_epoch_from_body(body: &str) -> Option<u32> {
    let payload: serde_json::Value = serde_json::from_str(body).ok()?;
    let error = payload.get("error")?;
    if error.get("code")?.as_str()? != "stale_key_epoch" {
        return None;
    }

    let message = error.get("message")?.as_str()?;
    let account_suffix = message.rsplit_once("(account ")?.1;
    account_suffix.strip_suffix(')')?.parse().ok()
}

pub fn api_base_url() -> String {
    std::env::var("PLETHORA_API_URL")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "https://api.useplethora.com".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn auth_headers(access_token: &str) -> Result<HeaderMap> {
    auth_headers_with_epoch(access_token, None)
}

pub fn auth_headers_with_epoch(access_token: &str, reading_epoch: Option<u32>) -> Result<HeaderMap> {
    let mut headers = HeaderMap::new();
    headers.insert(
        AUTHORIZATION,
        HeaderValue::from_str(&format!("Bearer {access_token}"))
            .map_err(|e| PlethoraError::Internal(format!("Invalid bearer token: {e}")))?,
    );
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
    headers.insert(
        "x-plethora-sync-protocol-version",
        HeaderValue::from_static(SYNC_PROTOCOL_VERSION),
    );
    if let Some(epoch) = reading_epoch {
        headers.insert(
            "x-plethora-reading-epoch",
            HeaderValue::from_str(&epoch.to_string())
                .map_err(|e| PlethoraError::Internal(format!("Invalid reading epoch: {e}")))?,
        );
    }
    Ok(headers)
}

pub fn admit_reading_envelope(
    owner_epoch: u32,
    protocol: Option<&str>,
    capability: Option<&str>,
    records: &[WireSyncRecord],
) -> Result<()> {
    if owner_epoch != 1 && owner_epoch != 2 {
        return Err(PlethoraError::InvalidInput(
            "Cannot establish reading compatibility".into(),
        ));
    }
    if owner_epoch == 2 && (protocol != Some(SYNC_PROTOCOL_VERSION) || capability != Some("2")) {
        return Err(PlethoraError::InvalidInput(
            "Upgrade before syncing this library".into(),
        ));
    }
    if owner_epoch == 1 && matches!(capability, Some(c) if c != "1") {
        return Err(PlethoraError::InvalidInput(
            "Reconcile the library before syncing".into(),
        ));
    }
    for record in records {
        if record.table_kind == "reading_continuation_v2" {
            if owner_epoch != 2
                || record.operation.as_deref() != Some("append_event")
                || record.change_id.as_deref().is_none_or(str::is_empty)
            {
                return Err(PlethoraError::InvalidInput(
                    "Expected a versioned reading operation".into(),
                ));
            }
        } else if owner_epoch == 2 && matches!(record.table_kind.as_str(), "document" | "documents")
        {
            return Err(PlethoraError::InvalidInput(
                "Reconcile legacy document changes before sync".into(),
            ));
        }
    }
    Ok(())
}

pub async fn fetch_capabilities(access_token: String) -> Result<CapabilitiesResponseBody> {
    let client = reqwest::Client::new();
    let response = client
        .get(format!("{}/v1/sync/capabilities", api_base_url()))
        .headers(auth_headers(&access_token)?)
        .send()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync capabilities request failed: {e}")))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync capabilities read failed: {e}")))?;
    if !status.is_success() {
        return Err(map_http_error(status, &body, "Sync capabilities failed"));
    }
    serde_json::from_str(&body)
        .map_err(|e| PlethoraError::Internal(format!("Sync capabilities parse failed: {e}")))
}

pub async fn push_records(
    access_token: String,
    records: Vec<WireSyncRecord>,
) -> Result<PushResponseBody> {
    if records.is_empty() {
        return Ok(PushResponseBody {
            accepted: 0,
            latest_seq: 0,
            conflicts: Vec::new(),
        });
    }

    let client = reqwest::Client::new();
    let url = format!("{}/v1/sync/push", api_base_url());
    let response = client
        .post(url)
        .headers(auth_headers(&access_token)?)
        .json(&PushRequestBody { records })
        .send()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync push request failed: {e}")))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync pull response read failed: {e}")))?;

    if !status.is_success() {
        if let Some(account_epoch) = stale_key_epoch_from_body(&body) {
            return Err(PlethoraError::StaleSyncKeyEpoch { account_epoch });
        }
        return Err(map_http_error(status, &body, "Sync push failed"));
    }

    serde_json::from_str(&body)
        .map_err(|e| PlethoraError::Internal(format!("Sync push response parse failed: {e}")))
}

pub async fn pull_page(
    access_token: String,
    device_id: &str,
    cursor: u64,
    limit: usize,
) -> Result<(Vec<(WireSyncRecord, u64)>, u64, bool, u32)> {
    let client = reqwest::Client::new();
    let url = format!(
        "{}/v1/sync/pull?cursor={cursor}&limit={}&deviceId={}",
        api_base_url(),
        limit.min(500),
        urlencoding::encode(device_id)
    );
    let response = client
        .get(url)
        .headers(auth_headers(&access_token)?)
        .send()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync pull request failed: {e}")))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync pull response read failed: {e}")))?;

    if !status.is_success() {
        return Err(map_http_error(status, &body, "Sync pull failed"));
    }

    let parsed: PullResponseBody = serde_json::from_str(&body)
        .map_err(|e| PlethoraError::Internal(format!("Sync pull response parse failed: {e}")))?;

    let raw: serde_json::Value = serde_json::from_str(&body)
        .map_err(|e| PlethoraError::Internal(format!("Sync pull JSON parse failed: {e}")))?;
    let mut records = Vec::new();
    if let Some(items) = raw.get("records").and_then(|v| v.as_array()) {
        for item in items {
            let wire: WireSyncRecord = serde_json::from_value(item.clone()).map_err(|e| {
                PlethoraError::Internal(format!("Sync pull record parse failed: {e}"))
            })?;
            let seq = item
                .get("seqNumber")
                .and_then(|v| v.as_u64())
                .unwrap_or(parsed.cursor);
            records.push((wire, seq));
        }
    }

    Ok((
        records,
        parsed.cursor,
        parsed.has_more,
        parsed.account_key_epoch,
    ))
}

pub async fn ack_cursor(access_token: String, cursor: u64) -> Result<()> {
    let client = reqwest::Client::new();
    let response = client
        .post(format!("{}/v1/sync/ack", api_base_url()))
        .headers(auth_headers(&access_token)?)
        .json(&serde_json::json!({ "cursor": cursor }))
        .send()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync cursor ack request failed: {e}")))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync cursor ack read failed: {e}")))?;
    if !status.is_success() {
        return Err(PlethoraError::Internal(format!(
            "Sync cursor ack failed ({status}): {body}"
        )));
    }
    Ok(())
}

pub async fn increment_sync_epoch(access_token: String) -> Result<u32> {
    let client = reqwest::Client::new();
    let response = client
        .post(format!("{}/v1/sync/increment-epoch", api_base_url()))
        .headers(auth_headers(&access_token)?)
        .json(&serde_json::json!({}))
        .send()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync increment-epoch failed: {e}")))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync increment-epoch read failed: {e}")))?;
    if !status.is_success() {
        return Err(PlethoraError::Internal(format!(
            "Sync increment-epoch failed ({status}): {body}"
        )));
    }
    let parsed: serde_json::Value = serde_json::from_str(&body)
        .map_err(|e| PlethoraError::Internal(format!("Sync increment-epoch parse failed: {e}")))?;
    Ok(parsed
        .get("accountKeyEpoch")
        .and_then(|v| v.as_u64())
        .unwrap_or(1) as u32)
}

pub async fn revoke_sync_device(access_token: String, sync_device_id: &str) -> Result<u32> {
    let client = reqwest::Client::new();
    let response = client
        .post(format!("{}/v1/sync/revoke-device", api_base_url()))
        .headers(auth_headers(&access_token)?)
        .json(&serde_json::json!({ "syncDeviceId": sync_device_id }))
        .send()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync revoke-device failed: {e}")))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| PlethoraError::Internal(format!("Sync revoke-device read failed: {e}")))?;
    if !status.is_success() {
        return Err(PlethoraError::Internal(format!(
            "Sync revoke-device failed ({status}): {body}"
        )));
    }
    let parsed: serde_json::Value = serde_json::from_str(&body)
        .map_err(|e| PlethoraError::Internal(format!("Sync revoke-device parse failed: {e}")))?;
    Ok(parsed
        .get("accountKeyEpoch")
        .and_then(|v| v.as_u64())
        .unwrap_or(1) as u32)
}

#[cfg(test)]
mod tests {
    use super::super::wire::WireSyncRecord;
    use super::{admit_reading_envelope, stale_key_epoch_from_body};

    #[test]
    fn parses_account_epoch_from_stale_key_response() {
        let body = r#"{"error":{"code":"stale_key_epoch","message":"Stale sync key epoch 1 (account 2)","retryable":false}}"#;
        assert_eq!(stale_key_epoch_from_body(body), Some(2));
    }

    #[test]
    fn ignores_other_or_malformed_api_errors() {
        assert_eq!(
            stale_key_epoch_from_body(
                r#"{"error":{"code":"device_revoked","message":"Device revoked"}}"#
            ),
            None
        );
        assert_eq!(stale_key_epoch_from_body("not json"), None);
    }

    #[test]
    fn admit_reading_envelope_fences_legacy_and_missing_versions() {
        let v2_op = WireSyncRecord {
            table_kind: "reading_continuation_v2".into(),
            record_id: "doc-1".into(),
            hlc: "1:0".into(),
            device_id: "00000000-0000-0000-0000-000000000001".into(),
            payload_ciphertext: "ct".into(),
            aad: "aad".into(),
            key_version: 1,
            change_id: Some("chg-1".into()),
            operation: Some("append_event".into()),
            base_revision: None,
            entity_revision: None,
        };
        let legacy_doc = WireSyncRecord {
            table_kind: "documents".into(),
            operation: Some("update".into()),
            ..v2_op.clone()
        };

        assert!(admit_reading_envelope(1, None, None, &[]).is_ok());
        assert!(admit_reading_envelope(1, Some("1"), Some("2"), &[]).is_err());
        assert!(admit_reading_envelope(1, Some("1"), None, &[v2_op.clone()]).is_err());

        for protocol in [None, Some("1"), Some("2")] {
            for cap in [None, Some("1"), Some("2")] {
                if protocol == Some("1") && cap == Some("2") {
                    continue;
                }
                assert!(admit_reading_envelope(2, protocol, cap, &[]).is_err());
            }
        }
        assert!(admit_reading_envelope(2, Some("1"), Some("2"), &[legacy_doc]).is_err());
        assert!(admit_reading_envelope(2, Some("1"), Some("2"), &[v2_op]).is_ok());
    }
}
