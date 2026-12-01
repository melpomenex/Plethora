//! Diagnostics configuration, investigation state, and precedence resolution.

use crate::diagnostics::schema::{
    DiagnosticLevel, DiagnosticMode, DiagnosticSubsystem, InvestigationPreset,
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

pub const DEFAULT_MAX_LOG_BYTES: u64 = 50 * 1024 * 1024;
pub const DEFAULT_MAX_INCIDENT_BYTES: u64 = 50 * 1024 * 1024;
pub const DEFAULT_MAX_TOTAL_BYTES: u64 = 100 * 1024 * 1024;
pub const DEFAULT_RETENTION_DAYS: u32 = 7;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvestigationState {
    pub id: String,
    pub preset: InvestigationPreset,
    pub started_at_ms: i64,
    pub expires_at_ms: i64,
    pub duration_minutes: u32,
    pub subsystems: Vec<DiagnosticSubsystem>,
    pub level: DiagnosticLevel,
    pub previous_mode: DiagnosticMode,
    pub previous_global_level: DiagnosticLevel,
    pub previous_subsystem_levels: BTreeMap<DiagnosticSubsystem, DiagnosticLevel>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiagnosticsPreferences {
    pub mode: DiagnosticMode,
    pub global_level: DiagnosticLevel,
    #[serde(default)]
    pub subsystem_levels: BTreeMap<DiagnosticSubsystem, DiagnosticLevel>,
    pub retention_days: u32,
    pub max_total_bytes: u64,
    pub slow_ipc_threshold_ms: u64,
    pub slow_db_threshold_ms: u64,
    #[serde(default)]
    pub active_investigation: Option<InvestigationState>,
}

impl Default for DiagnosticsPreferences {
    fn default() -> Self {
        Self {
            mode: DiagnosticMode::Standard,
            global_level: DiagnosticLevel::Info,
            subsystem_levels: BTreeMap::new(),
            retention_days: DEFAULT_RETENTION_DAYS,
            max_total_bytes: DEFAULT_MAX_TOTAL_BYTES,
            slow_ipc_threshold_ms: 250,
            slow_db_threshold_ms: 150,
            active_investigation: None,
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct CliDiagnosticsArgs {
    pub enabled: bool,
    pub level: Option<DiagnosticLevel>,
    pub preset: Option<InvestigationPreset>,
    pub duration_minutes: Option<u32>,
    pub export_path: Option<PathBuf>,
}

impl CliDiagnosticsArgs {
    pub fn from_args<'a>(args: impl IntoIterator<Item = &'a str>) -> Self {
        let mut out = Self::default();
        let mut iter = args.into_iter().peekable();
        while let Some(arg) = iter.next() {
            match arg {
                "--diagnostics" => out.enabled = true,
                "--diagnostics-level" => {
                    if let Some(val) = iter.next() {
                        out.level = DiagnosticLevel::from_str_lossy(val);
                    }
                }
                "--diagnostics-preset" => {
                    if let Some(val) = iter.next() {
                        out.preset = InvestigationPreset::from_str_lossy(val);
                    }
                }
                "--diagnostics-duration" => {
                    if let Some(val) = iter.next() {
                        out.duration_minutes = parse_duration_minutes(val);
                    }
                }
                "--diagnostics-export" => {
                    if let Some(val) = iter.next() {
                        out.export_path = Some(PathBuf::from(val));
                    }
                }
                _ if arg.starts_with("--diagnostics-level=") => {
                    out.level = DiagnosticLevel::from_str_lossy(
                        arg.trim_start_matches("--diagnostics-level="),
                    );
                }
                _ if arg.starts_with("--diagnostics-preset=") => {
                    out.preset = InvestigationPreset::from_str_lossy(
                        arg.trim_start_matches("--diagnostics-preset="),
                    );
                }
                _ if arg.starts_with("--diagnostics-duration=") => {
                    out.duration_minutes = parse_duration_minutes(
                        arg.trim_start_matches("--diagnostics-duration="),
                    );
                }
                _ if arg.starts_with("--diagnostics-export=") => {
                    out.export_path = Some(PathBuf::from(
                        arg.trim_start_matches("--diagnostics-export="),
                    ));
                }
                _ => {}
            }
        }
        out
    }
}

#[derive(Debug, Clone, Default)]
pub struct EnvDiagnosticsOverrides {
    pub enabled: Option<bool>,
    pub level: Option<DiagnosticLevel>,
    pub preset: Option<InvestigationPreset>,
}

impl EnvDiagnosticsOverrides {
    pub fn from_env() -> Self {
        let enabled = std::env::var("PLETHORA_DIAGNOSTICS")
            .ok()
            .map(|v| v == "1" || v.eq_ignore_ascii_case("true"));
        let level = std::env::var("PLETHORA_LOG_LEVEL")
            .ok()
            .and_then(|v| DiagnosticLevel::from_str_lossy(&v));
        let preset = std::env::var("PLETHORA_DIAGNOSTICS_PRESET")
            .ok()
            .and_then(|v| InvestigationPreset::from_str_lossy(&v));
        Self {
            enabled,
            level,
            preset,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EffectiveDiagnosticsConfig {
    pub mode: DiagnosticMode,
    pub global_level: DiagnosticLevel,
    pub subsystem_levels: BTreeMap<DiagnosticSubsystem, DiagnosticLevel>,
    pub retention_days: u32,
    pub max_total_bytes: u64,
    pub slow_ipc_threshold_ms: u64,
    pub slow_db_threshold_ms: u64,
    pub active_investigation: Option<InvestigationState>,
    pub precedence_source: String,
}

impl EffectiveDiagnosticsConfig {
    pub fn effective_level_for(&self, subsystem: DiagnosticSubsystem) -> DiagnosticLevel {
        if let Some(inv) = &self.active_investigation {
            if inv.subsystems.contains(&subsystem) {
                return inv.level;
            }
        }
        self.subsystem_levels
            .get(&subsystem)
            .copied()
            .unwrap_or(self.global_level)
    }

    pub fn should_log(&self, subsystem: DiagnosticSubsystem, level: DiagnosticLevel) -> bool {
        self.effective_level_for(subsystem).allows(level)
    }
}

/// Resolve effective configuration:
/// 1. CLI args
/// 2. Env overrides
/// 3. Active investigation
/// 4. User preferences
/// 5. Defaults
pub fn resolve_effective_config(
    prefs: &DiagnosticsPreferences,
    env: &EnvDiagnosticsOverrides,
    cli: &CliDiagnosticsArgs,
) -> EffectiveDiagnosticsConfig {
    let mut mode = prefs.mode;
    let mut global_level = prefs.global_level;
    let subsystem_levels = prefs.subsystem_levels.clone();
    let mut source = "preferences".to_string();

    if let Some(inv) = &prefs.active_investigation {
        mode = DiagnosticMode::Investigation;
        global_level = global_level.max(inv.level);
        source = "investigation".to_string();
    }

    if env.enabled == Some(true) && mode == DiagnosticMode::Standard {
        mode = DiagnosticMode::Enhanced;
        source = "env".to_string();
    }
    if let Some(lvl) = env.level {
        global_level = lvl;
        source = "env".to_string();
    }

    if cli.enabled && mode == DiagnosticMode::Standard {
        mode = DiagnosticMode::Enhanced;
        source = "cli".to_string();
    }
    if let Some(lvl) = cli.level {
        global_level = lvl;
        source = "cli".to_string();
    }

    EffectiveDiagnosticsConfig {
        mode,
        global_level,
        subsystem_levels,
        retention_days: prefs.retention_days.max(1),
        max_total_bytes: prefs.max_total_bytes.max(10 * 1024 * 1024),
        slow_ipc_threshold_ms: prefs.slow_ipc_threshold_ms,
        slow_db_threshold_ms: prefs.slow_db_threshold_ms,
        active_investigation: prefs.active_investigation.clone(),
        precedence_source: source,
    }
}

pub fn parse_duration_minutes(raw: &str) -> Option<u32> {
    let trimmed = raw.trim().to_ascii_lowercase();
    if let Some(num) = trimmed.strip_suffix('m') {
        num.parse::<u32>().ok().filter(|&v| v > 0)
    } else if let Some(num) = trimmed.strip_suffix('h') {
        num.parse::<u32>().ok().map(|v| v * 60).filter(|&v| v > 0)
    } else {
        trimmed.parse::<u32>().ok().filter(|&v| v > 0)
    }
}

pub fn load_preferences(dir: &Path) -> DiagnosticsPreferences {
    let path = dir.join("config.json");
    std::fs::read_to_string(&path)
        .ok()
        .and_then(|s| serde_json::from_str::<DiagnosticsPreferences>(&s).ok())
        .unwrap_or_default()
}

pub fn save_preferences(dir: &Path, prefs: &DiagnosticsPreferences) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    let tmp = dir.join("config.json.tmp");
    let target = dir.join("config.json");
    let json = serde_json::to_string_pretty(prefs)?;
    std::fs::write(&tmp, json)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
    }
    std::fs::rename(tmp, target)?;
    Ok(())
}
