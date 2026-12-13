//! The main app may access its own renderer credential namespace only.
//! Native AI, wearable, plan and synchronization secrets remain inaccessible.
use crate::error::{PlethoraError, Result};
use crate::utils::keychain::{credential_io, keychain_enabled};

fn protect_native_provider_grants(service: &str) -> Result<()> {
    if service != "com.plethora.app" {
        return Err(PlethoraError::InvalidInput(
            "Protected credential namespace".into(),
        ));
    }
    Ok(())
}

async fn access(
    service: String,
    account: String,
    operation: &'static str,
    value: Option<String>,
) -> Result<Option<String>> {
    protect_native_provider_grants(&service)?;
    if !keychain_enabled() {
        return Err(PlethoraError::Internal(
            "OS credential storage disabled".into(),
        ));
    }
    tokio::task::spawn_blocking(move || {
        credential_io(&service, &account, operation, value.as_deref())
            .map_err(PlethoraError::Internal)
    })
    .await
    .map_err(|_| PlethoraError::Internal("Credential storage interrupted".into()))?
}

#[tauri::command]
pub async fn secure_storage_set(service: String, account: String, value: String) -> Result<()> {
    access(service, account, "set", Some(value))
        .await
        .map(|_| ())
}

#[tauri::command]
pub async fn secure_storage_get(service: String, account: String) -> Result<Option<String>> {
    access(service, account, "get", None).await
}

#[tauri::command]
pub async fn secure_storage_clear(service: String, account: String) -> Result<()> {
    access(service, account, "clear", None).await.map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn subscription_grants_cannot_use_renderer_keychain_commands() {
        assert!(
            protect_native_provider_grants(crate::commands::chatgpt_plan::KEYCHAIN_SERVICE)
                .is_err()
        );
        assert!(protect_native_provider_grants("copilot-cli").is_err());
        assert!(protect_native_provider_grants("Copilot-CLI").is_err());
        assert!(protect_native_provider_grants(crate::commands::minimax_plan::SERVICE).is_err());
        assert!(protect_native_provider_grants("COM.PLETHORA.APP.MINIMAX-PLAN").is_err());
        for service in ["com.plethora.app.ai", "com.plethora.app.health", "unknown"] {
            assert!(protect_native_provider_grants(service).is_err());
        }
        assert!(protect_native_provider_grants("com.plethora.app").is_ok());
    }
}
