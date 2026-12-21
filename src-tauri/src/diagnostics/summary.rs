//! Deterministic AI-agent-friendly diagnostic summary generator (`summary.md`).

use crate::diagnostics::db::DbSummary;
use crate::diagnostics::graphics_probe::GraphicsEnvironmentInfo;
use crate::diagnostics::incidents::IncidentRecord;
use crate::diagnostics::ipc::IpcSummary;
use crate::diagnostics::metrics::RuntimeMetricSample;
use crate::diagnostics::redaction::redact_string;
use crate::diagnostics::schema::{DiagnosticEvent, DiagnosticLevel, DiagnosticSubsystem};
use crate::diagnostics::sessions::SessionRecord;
use crate::diagnostics::task_registry::BackgroundTaskRecord;
use std::fmt::Write;

#[allow(clippy::too_many_arguments)]
pub fn generate_summary_markdown(
    session: &SessionRecord,
    previous_session: Option<&SessionRecord>,
    graphics: &GraphicsEnvironmentInfo,
    events: &[DiagnosticEvent],
    incidents: &[IncidentRecord],
    metrics: &[RuntimeMetricSample],
    ipc: &IpcSummary,
    db: &DbSummary,
    active_tasks: &[BackgroundTaskRecord],
    dropped_events: u64,
    writer_errors: u64,
) -> String {
    let mut out = String::with_capacity(4096);
    let _ = writeln!(out, "# Plethora Diagnostic Summary\n");
    let _ = writeln!(out, "## Environment");
    let _ = writeln!(out, "- **App Version**: {}", session.app_version);
    let _ = writeln!(out, "- **Build ID**: {}", session.build_id);
    let _ = writeln!(
        out,
        "- **Platform / Arch**: {} / {}",
        session.platform, session.arch
    );
    let _ = writeln!(out, "- **Session ID**: `{}`", session.session_id);
    let _ = writeln!(out, "- **Diagnostic Mode**: {:?}", session.diagnostic_mode);
    let _ = writeln!(
        out,
        "- **WebView Backend**: {} ({})",
        graphics.webview_backend,
        graphics.webkit_version.as_deref().unwrap_or("unknown")
    );
    let _ = writeln!(
        out,
        "- **Graphics**: {} (backend={}, reason={}, session={}, compositor={}, gpu={})",
        graphics.renderer,
        graphics.graphics_backend,
        graphics.policy_reason,
        graphics.session_type,
        graphics.compositor,
        graphics.gpu_vendor
    );

    if let Some(prev) = previous_session {
        let _ = writeln!(out, "\n## Previous Session");
        let _ = writeln!(out, "- **Session ID**: `{}`", prev.session_id);
        let _ = writeln!(
            out,
            "- **Exit Classification**: {:?}",
            prev.exit_classification
        );
        if let Some(ref p) = prev.panic_summary {
            let _ = writeln!(out, "- **Panic Summary**: {}", redact_string(p));
        }
    }

    let _ = writeln!(out, "\n## Incidents ({})", incidents.len());
    if incidents.is_empty() {
        let _ = writeln!(out, "- No incidents recorded.");
    } else {
        for inc in incidents.iter().take(10) {
            let _ = writeln!(
                out,
                "- `{}` [{:?}] at {} (duration={}ms, recovered={}, method={}) — Uncertainty: {}",
                inc.incident_id,
                inc.kind,
                inc.timestamp,
                inc.duration_ms,
                inc.recovered,
                inc.detection_method,
                inc.uncertainty
            );
        }
    }

    let errors_and_warnings: Vec<&DiagnosticEvent> = events
        .iter()
        .filter(|e| matches!(e.level, DiagnosticLevel::Error | DiagnosticLevel::Warn))
        .collect();
    let _ = writeln!(
        out,
        "\n## Recent Errors & Warnings ({})",
        errors_and_warnings.len()
    );
    for ev in errors_and_warnings.iter().rev().take(25) {
        let _ = writeln!(
            out,
            "- {} [{}] `{}:{}` {} (event_id=`{}`, corr=`{}`)",
            ev.timestamp,
            ev.level.as_str(),
            ev.subsystem.as_str(),
            ev.component,
            redact_string(&ev.event),
            ev.event_id,
            ev.correlation_id.as_deref().unwrap_or("-")
        );
    }

    let _ = writeln!(out, "\n## Slowest Operations");
    let _ = writeln!(
        out,
        "- **IPC**: total={}, slow={}, failures={}, avg={:.1}ms, pending={}",
        ipc.total_recorded,
        ipc.slow_count,
        ipc.failure_count,
        ipc.avg_latency_ms,
        ipc.pending_count
    );
    for op in ipc.slowest_recent.iter().take(5) {
        let _ = writeln!(
            out,
            "  - IPC `{}`: {}ms (success={}, corr=`{}`)",
            op.command, op.duration_ms, op.success, op.correlation_id
        );
    }
    let _ = writeln!(
        out,
        "- **Database**: total={}, slow={}, busy_locked={}, timeouts={}, avg={:.1}ms",
        db.total_operations,
        db.slow_operations,
        db.busy_locked_errors,
        db.timeout_errors,
        db.avg_latency_ms
    );
    for op in db.slowest_recent.iter().take(5) {
        let _ = writeln!(
            out,
            "  - DB `{}`: {}ms (success={})",
            op.category, op.duration_ms, op.success
        );
    }

    if !ipc.pending.is_empty() {
        let _ = writeln!(out, "\n## Pending IPC Operations ({})", ipc.pending.len());
        for p in ipc.pending.iter().take(15) {
            let _ = writeln!(
                out,
                "- `{}` (corr=`{}`, started_mono={}ms)",
                p.command, p.correlation_id, p.start_monotonic_ms
            );
        }
    }

    let _ = writeln!(out, "\n## Active Background Tasks ({})", active_tasks.len());
    for t in active_tasks.iter().take(15) {
        let _ = writeln!(
            out,
            "- `{}` ({:?}, exec={}ms, queue={}ms, corr=`{}`)",
            t.task_type,
            t.state,
            t.execution_duration_ms,
            t.queue_duration_ms,
            t.correlation_id.as_deref().unwrap_or("-")
        );
    }

    let media_events: Vec<&DiagnosticEvent> = events
        .iter()
        .filter(|e| e.subsystem == DiagnosticSubsystem::Media)
        .collect();
    let _ = writeln!(out, "\n## Recent Media Events ({})", media_events.len());
    for ev in media_events.iter().rev().take(20) {
        let _ = writeln!(
            out,
            "- {} [{}] `{}`: {} (dur={:?}ms)",
            ev.timestamp,
            ev.level.as_str(),
            ev.component,
            ev.event,
            ev.duration_ms
        );
    }

    if let (Some(first), Some(last)) = (metrics.first(), metrics.last()) {
        let _ = writeln!(out, "\n## Resource Delta");
        let _ = writeln!(
            out,
            "- RSS: {} MB -> {} MB (delta {:+} MB), CPU: {:.1}% -> {:.1}%",
            first.process_rss_bytes / (1024 * 1024),
            last.process_rss_bytes / (1024 * 1024),
            (last.process_rss_bytes as i64 - first.process_rss_bytes as i64) / (1024 * 1024),
            first.process_cpu_percent,
            last.process_cpu_percent
        );
    }

    let _ = writeln!(out, "\n## Diagnostic Completeness & Uncertainty");
    let _ = writeln!(
        out,
        "- Dropped events due to backpressure: {dropped_events}"
    );
    let _ = writeln!(out, "- Writer I/O errors: {writer_errors}");
    let _ = writeln!(out, "- Note: Correlations in timelines do not establish causal root cause without further reproduction.");
    let _ = writeln!(out, "\n## Supporting Files");
    let _ = writeln!(out, "- `manifest.json`, `application/`, `system/graphics.json`, `logs/application.jsonl`, `performance/`, `tasks/background-tasks.json`, `incidents/`, `sessions/`");

    out
}
