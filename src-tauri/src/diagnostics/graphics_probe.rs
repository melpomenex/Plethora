//! Cross-platform graphics & WebView environment probe without mandatory vendor dependencies.

use crate::diagnostics::metrics::MetricValue;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphicsEnvironmentInfo {
    pub platform: String,
    pub session_type: String,
    pub compositor: String,
    pub webview_backend: String,
    pub webkit_version: Option<String>,
    pub graphics_backend: String,
    pub hardware_acceleration: String,
    pub gpu_vendor: String,
    pub renderer: String,
    pub policy_reason: String,
    pub overrides: BTreeMap<String, String>,
    pub gst_debug: Option<String>,
}

pub fn probe_graphics_environment() -> GraphicsEnvironmentInfo {
    #[cfg(target_os = "linux")]
    {
        let diag = crate::graphics::init_with_diagnostics();
        let mut overrides = BTreeMap::new();
        for s in &diag.settings {
            if let Some(ref val) = s.value {
                overrides.insert(s.key.to_string(), format!("{val} ({})", s.source));
            }
        }
        if let Ok(mode) = std::env::var("PLETHORA_GPU_MODE") {
            overrides.insert("PLETHORA_GPU_MODE".to_string(), mode);
        }
        let renderer = diag
            .renderer
            .clone()
            .unwrap_or_else(|| "unknown".to_string());
        let gpu_vendor = infer_vendor(&renderer);
        let compositor = std::env::var("XDG_CURRENT_DESKTOP")
            .or_else(|_| {
                std::env::var("HYPRLAND_INSTANCE_SIGNATURE").map(|_| "Hyprland".to_string())
            })
            .unwrap_or_else(|_| "unknown".to_string());
        let backend_str = match diag.decision.backend {
            crate::graphics::GraphicsBackend::Hardware => "hardware",
            crate::graphics::GraphicsBackend::Compatibility => "compatibility",
        };
        GraphicsEnvironmentInfo {
            platform: "linux".to_string(),
            session_type: diag.display_backend.as_str().to_string(),
            compositor,
            webview_backend: "WebKitGTK".to_string(),
            webkit_version: diag.webkit_version.map(|(ma, mi)| format!("{ma}.{mi}")),
            graphics_backend: backend_str.to_string(),
            hardware_acceleration: if diag.decision.disable_hardware_acceleration {
                "disabled".to_string()
            } else {
                "enabled".to_string()
            },
            gpu_vendor,
            renderer,
            policy_reason: diag.decision.reason.to_string(),
            overrides,
            gst_debug: std::env::var("GST_DEBUG").ok(),
        }
    }
    #[cfg(target_os = "macos")]
    {
        GraphicsEnvironmentInfo {
            platform: "macos".to_string(),
            session_type: "quartz".to_string(),
            compositor: "WindowServer".to_string(),
            webview_backend: "WKWebView".to_string(),
            webkit_version: None,
            graphics_backend: "metal".to_string(),
            hardware_acceleration: "enabled".to_string(),
            gpu_vendor: if cfg!(target_arch = "aarch64") {
                "Apple Silicon".to_string()
            } else {
                "Apple/Intel/AMD".to_string()
            },
            renderer: "Metal".to_string(),
            policy_reason: "platform_default".to_string(),
            overrides: BTreeMap::new(),
            gst_debug: None,
        }
    }
    #[cfg(target_os = "windows")]
    {
        GraphicsEnvironmentInfo {
            platform: "windows".to_string(),
            session_type: "dwm".to_string(),
            compositor: "DWM".to_string(),
            webview_backend: "WebView2".to_string(),
            webkit_version: None,
            graphics_backend: "directx".to_string(),
            hardware_acceleration: "enabled".to_string(),
            gpu_vendor: "unknown".to_string(),
            renderer: "WebView2".to_string(),
            policy_reason: "platform_default".to_string(),
            overrides: BTreeMap::new(),
            gst_debug: None,
        }
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        GraphicsEnvironmentInfo {
            platform: std::env::consts::OS.to_string(),
            session_type: "mobile".to_string(),
            compositor: "system".to_string(),
            webview_backend: if cfg!(target_os = "android") {
                "AndroidWebView".to_string()
            } else {
                "WKWebView".to_string()
            },
            webkit_version: None,
            graphics_backend: "system".to_string(),
            hardware_acceleration: "system".to_string(),
            gpu_vendor: "mobile_gpu".to_string(),
            renderer: "system".to_string(),
            policy_reason: "platform_default".to_string(),
            overrides: BTreeMap::new(),
            gst_debug: None,
        }
    }
}

/// Sample GPU utilization and VRAM if exposed by sysfs (AMD/Intel) without external binaries.
/// Never reports 0 when unavailable.
pub fn sample_gpu_metrics() -> (MetricValue<f32>, MetricValue<u64>) {
    #[cfg(target_os = "linux")]
    {
        if let Ok(entries) = std::fs::read_dir("/sys/class/drm") {
            for entry in entries.flatten() {
                let name = entry.file_name();
                let name_str = name.to_string_lossy();
                if !name_str.starts_with("card") || name_str.contains('-') {
                    continue;
                }
                let dev = entry.path().join("device");
                let busy = std::fs::read_to_string(dev.join("gpu_busy_percent"))
                    .ok()
                    .and_then(|s| s.trim().parse::<f32>().ok());
                let vram = std::fs::read_to_string(dev.join("mem_info_vram_used"))
                    .ok()
                    .and_then(|s| s.trim().parse::<u64>().ok());
                if busy.is_some() || vram.is_some() {
                    return (
                        busy.map(|v| MetricValue::Available { value: v })
                            .unwrap_or_else(|| MetricValue::Unavailable {
                                reason: "gpu_busy_not_exposed".to_string(),
                            }),
                        vram.map(|v| MetricValue::Available { value: v })
                            .unwrap_or_else(|| MetricValue::Unavailable {
                                reason: "vram_not_exposed".to_string(),
                            }),
                    );
                }
            }
        }
        (
            MetricValue::Unavailable {
                reason: "driver_metrics_not_exposed".to_string(),
            },
            MetricValue::Unavailable {
                reason: "driver_metrics_not_exposed".to_string(),
            },
        )
    }
    #[cfg(not(target_os = "linux"))]
    {
        (
            MetricValue::Unavailable {
                reason: "platform_unsupported".to_string(),
            },
            MetricValue::Unavailable {
                reason: "platform_unsupported".to_string(),
            },
        )
    }
}

fn infer_vendor(renderer: &str) -> String {
    let lower = renderer.to_ascii_lowercase();
    if lower.contains("nvidia") || lower.contains("geforce") || lower.contains("rtx") {
        "NVIDIA".to_string()
    } else if lower.contains("amd") || lower.contains("radeon") {
        "AMD".to_string()
    } else if lower.contains("intel") {
        "Intel".to_string()
    } else if lower.contains("llvmpipe") || lower.contains("softpipe") {
        "Software".to_string()
    } else {
        "Unknown".to_string()
    }
}
