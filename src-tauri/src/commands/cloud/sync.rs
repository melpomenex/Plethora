use crate::cloud::{CloudProviderType, FileInfo};
use tauri::State;

use crate::cloud::auth_store::CloudAuthProvider;
use crate::database::Repository;
/// List cloud files for import
#[tauri::command]
pub async fn cloud_list_files(
    provider_type: String,
    path: String,
    auth_provider: State<'_, CloudAuthProvider>,
) -> Result<Vec<FileInfo>, String> {
    let provider_type = CloudProviderType::from_str(&provider_type)
        .ok_or_else(|| format!("Unknown provider type: {}", provider_type))?;

    let provider = auth_provider.get_provider(provider_type).ok_or_else(|| {
        format!(
            "No authenticated {} provider found. Please authenticate first.",
            provider_type
        )
    })?;

    let guard = provider.read().await;
    guard.list_files(&path).await.map_err(|e| e.to_string())
}

/// Import files from cloud
#[tauri::command]
pub async fn cloud_import_files(
    provider_type: String,
    files: Vec<String>,
    _repo: State<'_, Repository>,
    auth_provider: State<'_, CloudAuthProvider>,
) -> Result<ImportResult, String> {
    let provider_type = CloudProviderType::from_str(&provider_type)
        .ok_or_else(|| format!("Unknown provider type: {}", provider_type))?;

    let provider = auth_provider.get_provider(provider_type).ok_or_else(|| {
        format!(
            "No authenticated {} provider found. Please authenticate first.",
            provider_type
        )
    })?;

    let guard = provider.read().await;

    let mut imported = 0;
    let mut failed = 0;
    let mut errors = Vec::new();

    for file_path in &files {
        match guard.download_file(file_path, None).await {
            Ok(_) => imported += 1,
            Err(e) => {
                failed += 1;
                errors.push(format!("{}: {}", file_path, e));
            }
        }
    }

    Ok(ImportResult {
        imported,
        failed,
        errors,
    })
}

/// Import result
#[derive(serde::Serialize, serde::Deserialize)]
pub struct ImportResult {
    pub imported: usize,
    pub failed: usize,
    pub errors: Vec<String>,
}
