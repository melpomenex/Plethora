//! Structured diagnostic event schema, levels, subsystems, and modes.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const DIAGNOSTIC_SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DiagnosticLevel {
    Error = 1,
    Warn = 2,
    Info = 3,
    Debug = 4,
    Trace = 5,
}

impl DiagnosticLevel {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Error => "error",
            Self::Warn => "warn",
            Self::Info => "info",
            Self::Debug => "debug",
            Self::Trace => "trace",
        }
    }

    pub fn from_str_lossy(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "error" => Some(Self::Error),
            "warn" | "warning" => Some(Self::Warn),
            "info" => Some(Self::Info),
            "debug" => Some(Self::Debug),
            "trace" => Some(Self::Trace),
            _ => None,
        }
    }

    pub fn allows(self, event_level: Self) -> bool {
        (event_level as u8) <= (self as u8)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DiagnosticSubsystem {
    AppLifecycle,
    FrontendRendering,
    BackendRuntime,
    Media,
    Graphics,
    Database,
    Ipc,
    Networking,
    BackgroundJobs,
    Sync,
    AiInference,
    RagEmbeddings,
    Transcription,
    Tts,
    Readers,
    StudyPlans,
    SpacedRepetition,
    RssSmartFeeds,
    ImportExport,
    Updates,
    PlatformIntegration,
}

impl DiagnosticSubsystem {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::AppLifecycle => "app_lifecycle",
            Self::FrontendRendering => "frontend_rendering",
            Self::BackendRuntime => "backend_runtime",
            Self::Media => "media",
            Self::Graphics => "graphics",
            Self::Database => "database",
            Self::Ipc => "ipc",
            Self::Networking => "networking",
            Self::BackgroundJobs => "background_jobs",
            Self::Sync => "sync",
            Self::AiInference => "ai_inference",
            Self::RagEmbeddings => "rag_embeddings",
            Self::Transcription => "transcription",
            Self::Tts => "tts",
            Self::Readers => "readers",
            Self::StudyPlans => "study_plans",
            Self::SpacedRepetition => "spaced_repetition",
            Self::RssSmartFeeds => "rss_smart_feeds",
            Self::ImportExport => "import_export",
            Self::Updates => "updates",
            Self::PlatformIntegration => "platform_integration",
        }
    }

    pub fn all() -> &'static [Self] {
        &[
            Self::AppLifecycle,
            Self::FrontendRendering,
            Self::BackendRuntime,
            Self::Media,
            Self::Graphics,
            Self::Database,
            Self::Ipc,
            Self::Networking,
            Self::BackgroundJobs,
            Self::Sync,
            Self::AiInference,
            Self::RagEmbeddings,
            Self::Transcription,
            Self::Tts,
            Self::Readers,
            Self::StudyPlans,
            Self::SpacedRepetition,
            Self::RssSmartFeeds,
            Self::ImportExport,
            Self::Updates,
            Self::PlatformIntegration,
        ]
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DiagnosticMode {
    Standard,
    Enhanced,
    Investigation,
}

impl Default for DiagnosticMode {
    fn default() -> Self {
        Self::Standard
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InvestigationPreset {
    ApplicationFreezes,
    VideoPlayback,
    AudioPlayback,
    SlowApplication,
    AiAssistant,
    StudyPlans,
    Synchronization,
    ImportFailures,
    GraphicsProblems,
    Custom,
}

impl InvestigationPreset {
    pub fn from_str_lossy(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "application_freezes" | "freezes" | "hangs" => Some(Self::ApplicationFreezes),
            "video_playback" | "video" => Some(Self::VideoPlayback),
            "audio_playback" | "audio" => Some(Self::AudioPlayback),
            "slow_application" | "slow" | "performance" => Some(Self::SlowApplication),
            "ai_assistant" | "ai" => Some(Self::AiAssistant),
            "study_plans" | "study" => Some(Self::StudyPlans),
            "synchronization" | "sync" => Some(Self::Synchronization),
            "import_failures" | "import" => Some(Self::ImportFailures),
            "graphics_problems" | "graphics" => Some(Self::GraphicsProblems),
            "custom" => Some(Self::Custom),
            _ => None,
        }
    }

    pub fn default_subsystems(self) -> Vec<DiagnosticSubsystem> {
        use DiagnosticSubsystem::*;
        match self {
            Self::ApplicationFreezes => vec![
                AppLifecycle,
                FrontendRendering,
                BackendRuntime,
                Ipc,
                BackgroundJobs,
            ],
            Self::VideoPlayback => vec![
                Media,
                Graphics,
                Transcription,
                Ipc,
                BackendRuntime,
            ],
            Self::AudioPlayback => vec![Media, Tts, Transcription, BackgroundJobs],
            Self::SlowApplication => vec![
                FrontendRendering,
                BackendRuntime,
                Database,
                Ipc,
                BackgroundJobs,
            ],
            Self::AiAssistant => vec![AiInference, RagEmbeddings, Networking, Ipc],
            Self::StudyPlans => vec![StudyPlans, AiInference, Database, RagEmbeddings],
            Self::Synchronization => vec![Sync, Networking, Database],
            Self::ImportFailures => vec![ImportExport, Readers, Database, BackgroundJobs],
            Self::GraphicsProblems => vec![Graphics, FrontendRendering, Media, PlatformIntegration],
            Self::Custom => vec![],
        }
    }

    pub fn requires_restart_for_native_media(self) -> bool {
        matches!(self, Self::VideoPlayback | Self::AudioPlayback | Self::GraphicsProblems)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiagnosticEvent {
    pub schema_version: u32,
    pub timestamp: String,
    pub monotonic_ms: u64,
    pub session_id: String,
    pub event_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub correlation_id: Option<String>,
    pub level: DiagnosticLevel,
    pub subsystem: DiagnosticSubsystem,
    pub component: String,
    pub event: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub suppressed_count: Option<u64>,
    #[serde(default)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct FrontendDiagnosticEventInput {
    pub level: DiagnosticLevel,
    pub subsystem: DiagnosticSubsystem,
    pub component: String,
    pub event: String,
    pub correlation_id: Option<String>,
    pub duration_ms: Option<u64>,
    #[serde(default)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}
