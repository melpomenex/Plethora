//! No webview commands. Native callers use separate service/account namespaces.
#![cfg(target_os = "android")]

use std::sync::OnceLock;
use tauri::{
    plugin::{PluginHandle, TauriPlugin},
    Wry,
};

static VAULT: OnceLock<PluginHandle<Wry>> = OnceLock::new();

pub fn init() -> TauriPlugin<Wry> {
    tauri::plugin::Builder::<Wry>::new("plethora-credential-vault")
        .setup(|_, api| {
            let handle = api
                .register_android_plugin("com.plethora.credentialvault", "CredentialVaultPlugin")?;
            VAULT
                .set(handle)
                .map_err(|_| "Credential vault already registered")?;
            Ok(())
        })
        .build()
}

pub fn access(
    service: &str,
    account: &str,
    operation: &str,
    value: Option<&str>,
) -> Result<Option<String>, String> {
    let result = VAULT
        .get()
        .ok_or("Credential vault unavailable")?
        .run_mobile_plugin::<serde_json::Value>(
            "access",
            serde_json::json!({
                "service": service, "account": account, "operation": operation, "value": value
            }),
        )
        .map_err(|_| "Credential vault access failed")?;
    Ok(result["value"].as_str().map(str::to_owned))
}
