//! Native-only backup exclusion. No WebView command accepts a caller-supplied path.
#![cfg(target_os = "ios")]

use tauri::{
    plugin::{PluginHandle, TauriPlugin},
    AppHandle, Manager, Wry,
};

tauri::ios_plugin_binding!(init_plugin_plethora_backup_exclusion);

struct BackupExclusion(PluginHandle<Wry>);

pub fn init() -> TauriPlugin<Wry> {
    tauri::plugin::Builder::<Wry>::new("plethora-backup-exclusion")
        .setup(|app, api| {
            let handle = api.register_ios_plugin(init_plugin_plethora_backup_exclusion)?;
            app.manage(BackupExclusion(handle));
            Ok(())
        })
        .build()
}

pub fn exclude_health_dir_from_backup_via_app(
    app: &AppHandle<Wry>,
    path: String,
) -> Result<bool, String> {
    app.state::<BackupExclusion>()
        .0
        .run_mobile_plugin::<bool>(
            "excludeHealthDirFromBackup",
            serde_json::json!({ "path": path }),
        )
        .map_err(|_| "Backup exclusion unavailable".to_string())
}
