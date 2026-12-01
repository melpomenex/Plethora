import React, { useCallback, useEffect, useState } from "react";
import {
  Pulse as Activity,
  Warning as AlertTriangle,
  CheckCircle as CheckCircle2,
  Copy,
  DownloadSimple as Download,
  FileText,
  FolderOpen,
  ClockCounterClockwise as History,
  Play,
  ShieldCheck,
  Stop as Square,
  Trash as Trash2,
} from "@phosphor-icons/react";
import {
  cancelDiagnosticBundleExport,
  clearDiagnosticStorage,
  exportDiagnosticBundle,
  getDiagnosticsDirectory,
  getDiagnosticsOverview,
  getRuntimeMetrics,
  previewDiagnosticBundle,
  queryDiagnosticEvents,
  setDiagnosticsPreferences,
  startDiagnosticInvestigation,
  stopDiagnosticInvestigation,
  triggerDiagnosticFault,
  type BundlePreview,
  type DiagnosticLevel,
  type DiagnosticMode,
  type DiagnosticsOverview,
  type DiagnosticSubsystem,
  type InvestigationPreset,
  type ResponsivenessStatus,
} from "../../lib/diagnostics/client";
import { SettingsSearchTarget } from "./search/SettingsSearchNavigation";
import { LiveLogViewerModal } from "../diagnostics/LiveLogViewerModal";
import { PerformanceDashboardModal } from "../diagnostics/PerformanceDashboardModal";
import { IncidentHistoryModal } from "../diagnostics/IncidentHistoryModal";

const INVESTIGATION_PRESETS: Array<{ id: InvestigationPreset; label: string; desc: string }> = [
  { id: "application_freezes", label: "Application freezes", desc: "Responsiveness, IPC, background tasks, performance" },
  { id: "video_playback", label: "Video playback", desc: "Media, graphics, buffering, transcript sync (native GStreamer debug requires restart)" },
  { id: "audio_playback", label: "Audio playback", desc: "Media, audio backend, buffering, TTS" },
  { id: "slow_application", label: "Slow application", desc: "CPU, memory, frontend, backend, database" },
  { id: "ai_assistant", label: "AI Assistant", desc: "AI operations, networking, IPC, RAG" },
  { id: "study_plans", label: "Study Plans", desc: "AI operations, source grounding, database" },
  { id: "synchronization", label: "Synchronization", desc: "Networking, database, sync" },
  { id: "import_failures", label: "Import failures", desc: "Import, filesystem, parsing, indexing" },
  { id: "graphics_problems", label: "Graphics problems", desc: "Renderer, compositor, GPU, WebView" },
  { id: "custom", label: "Custom", desc: "User-selected subsystems" },
];

const LEVELS: DiagnosticLevel[] = ["error", "warn", "info", "debug", "trace"];
const RETENTION_OPTIONS = [
  { days: 1, label: "24 hours" },
  { days: 7, label: "7 days" },
  { days: 14, label: "14 days" },
  { days: 30, label: "30 days" },
];

const BUNDLE_CATEGORIES = [
  "application",
  "system",
  "logs",
  "performance",
  "tasks",
  "incidents",
  "sessions",
  "investigation",
];

function StatusBadge({ status }: { status: ResponsivenessStatus }) {
  const label = status.replace(/_/g, " ");
  const healthy = status === "healthy";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium capitalize">
      {healthy ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
      ) : (
        <AlertTriangle className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
      )}
      {label}
    </span>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DiagnosticsSettingsPanel: React.FC = () => {
  const [overview, setOverview] = useState<DiagnosticsOverview | null>(null);
  const [latestRssBytes, setLatestRssBytes] = useState<number | null>(null);
  const [showSubsystemLevels, setShowSubsystemLevels] = useState(false);
  const [showSystemInfo, setShowSystemInfo] = useState(false);
  const [preset, setPreset] = useState<InvestigationPreset>("video_playback");
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  const [excludedCategories, setExcludedCategories] = useState<string[]>([]);
  const [bundlePreview, setBundlePreview] = useState<BundlePreview | null>(null);
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState<"logs" | "incidents" | "all" | null>(null);

  const [showLiveLogs, setShowLiveLogs] = useState(false);
  const [showPerfDashboard, setShowPerfDashboard] = useState(false);
  const [showIncidents, setShowIncidents] = useState(false);

  const refresh = useCallback(async () => {
    const [ov, metrics] = await Promise.all([
      getDiagnosticsOverview(),
      getRuntimeMetrics(60_000),
    ]);
    if (ov) setOverview(ov);
    if (metrics.length > 0) {
      setLatestRssBytes(metrics[metrics.length - 1].process_rss_bytes);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 3000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    void previewDiagnosticBundle(excludedCategories).then((p) => {
      if (p) setBundlePreview(p);
    });
  }, [excludedCategories, overview?.storage.total_bytes]);

  const updateConfig = async (patch: Partial<DiagnosticsOverview["config"]>) => {
    if (!overview) return;
    const next = await setDiagnosticsPreferences({
      mode: patch.mode ?? overview.config.mode,
      global_level: patch.global_level ?? overview.config.global_level,
      subsystem_levels: patch.subsystem_levels ?? overview.config.subsystem_levels,
      retention_days: patch.retention_days ?? overview.config.retention_days,
      max_total_bytes: patch.max_total_bytes ?? overview.config.max_total_bytes,
      slow_ipc_threshold_ms: overview.config.slow_ipc_threshold_ms,
      slow_db_threshold_ms: overview.config.slow_db_threshold_ms,
      active_investigation: overview.config.active_investigation,
    });
    if (next) {
      setOverview({ ...overview, config: next });
    }
  };

  const handleStartInvestigation = async () => {
    const next = await startDiagnosticInvestigation({
      preset,
      duration_minutes: durationMinutes,
      level: "debug",
    });
    if (next && overview) {
      setOverview({ ...overview, config: next });
      setStatusMessage(`Investigation "${preset.replace(/_/g, " ")}" started for ${durationMinutes}m.`);
    }
  };

  const handleStopInvestigation = async () => {
    const next = await stopDiagnosticInvestigation();
    if (next && overview) {
      setOverview({ ...overview, config: next });
      setStatusMessage("Investigation stopped and previous logging settings restored.");
    }
  };

  const handleExportBundle = async () => {
    setExporting(true);
    setStatusMessage(null);
    try {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const dest = await save({
        defaultPath: `plethora-diagnostics-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.zip`,
        filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
      });
      if (!dest) return;
      const res = await exportDiagnosticBundle({
        destination_path: dest,
        excluded_categories: excludedCategories,
      });
      if (res) {
        setStatusMessage(`Exported ${res.entry_count} files (${formatBytes(res.total_bytes)}) to ${res.path}`);
      }
    } catch (err) {
      setStatusMessage(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleOpenDir = async () => {
    const dir = await getDiagnosticsDirectory();
    if (!dir) return;
    try {
      const { openPath } = await import("@tauri-apps/plugin-opener");
      await openPath(dir);
    } catch {
      setStatusMessage(`Diagnostics directory: ${dir}`);
    }
  };

  const handleCopySystemInfo = async () => {
    if (!overview) return;
    const payload = {
      session: overview.session,
      graphics: overview.graphics,
      health: overview.health,
    };
    await navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
    setStatusMessage("Copied sanitized system information to clipboard.");
  };

  const handleCopyRecentErrors = async () => {
    const res = await queryDiagnosticEvents({ min_level: "warn", limit: 50 });
    await navigator.clipboard?.writeText(JSON.stringify(res.events, null, 2));
    setStatusMessage(`Copied ${res.events.length} recent warnings/errors to clipboard.`);
  };

  const activeInv = overview?.config.active_investigation;
  const remainingMin = activeInv
    ? Math.max(0, Math.ceil((activeInv.expires_at_ms - Date.now()) / 60_000))
    : 0;

  return (
    <div className="space-y-6">
      <SettingsSearchTarget id="diagnostics.health" label="Application health">
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold">Application health</h3>
            <p className="text-xs text-muted-foreground">
              Local-first responsiveness and resource telemetry. No data leaves your device automatically.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2.5">
              <span>Frontend responsiveness</span>
              {overview ? <StatusBadge status={overview.health.frontend_status} /> : <span className="text-xs text-muted-foreground">Unavailable</span>}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2.5">
              <span>Backend responsiveness</span>
              {overview ? <StatusBadge status={overview.health.backend_status} /> : <span className="text-xs text-muted-foreground">Unavailable</span>}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2.5">
              <span>Current memory usage</span>
              <span className="font-mono text-xs">{latestRssBytes !== null ? formatBytes(latestRssBytes) : "Sampling..."}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2.5">
              <span>Active background tasks</span>
              <span className="font-mono text-xs">{overview ? overview.active_tasks.length : 0}</span>
            </div>
          </div>
        </section>
      </SettingsSearchTarget>

      <SettingsSearchTarget id="diagnostics.logging" label="Diagnostic logging">
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h3 className="text-base font-semibold">Diagnostic logging</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Mode</span>
              <select
                value={overview?.config.mode ?? "standard"}
                onChange={(e) => void updateConfig({ mode: e.target.value as DiagnosticMode })}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="standard">Standard (Recommended, minimal overhead)</option>
                <option value="enhanced">Enhanced (IPC, DB, media & task timing)</option>
                <option value="investigation">Investigation (Targeted debug/trace)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Global logging level</span>
              <select
                value={overview?.config.global_level ?? "info"}
                onChange={(e) => void updateConfig({ global_level: e.target.value as DiagnosticLevel })}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <button
              type="button"
              onClick={() => setShowSubsystemLevels((v) => !v)}
              className="text-xs font-medium text-primary hover:underline"
            >
              {showSubsystemLevels ? "Hide subsystem logging levels" : "Configure subsystem logging levels"}
            </button>
            {showSubsystemLevels && overview && (
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {(["media", "graphics", "database", "ipc", "frontend_rendering", "backend_runtime", "ai_inference", "sync"] as DiagnosticSubsystem[]).map((sub) => (
                  <label key={sub} className="flex items-center justify-between gap-2 rounded border border-border bg-background px-2.5 py-1.5">
                    <span className="truncate">{sub}</span>
                    <select
                      value={overview.config.subsystem_levels[sub] ?? overview.config.global_level}
                      onChange={(e) =>
                        void updateConfig({
                          subsystem_levels: {
                            ...overview.config.subsystem_levels,
                            [sub]: e.target.value as DiagnosticLevel,
                          },
                        })
                      }
                      className="rounded border border-border bg-card px-1.5 py-0.5 text-xs"
                    >
                      {LEVELS.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}
          </div>
        </section>
      </SettingsSearchTarget>

      <SettingsSearchTarget id="diagnostics.investigation" label="Diagnostic investigation">
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold">Diagnostic investigation</h3>
              <p className="text-xs text-muted-foreground">
                Temporarily capture targeted debug/trace telemetry while reproducing an issue. Auto-expires safely.
              </p>
            </div>
            {activeInv && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-600">
                Active: {activeInv.preset.replace(/_/g, " ")} ({remainingMin}m left)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Preset</span>
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value as InvestigationPreset)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {INVESTIGATION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Duration</span>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value={5}>5 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            {INVESTIGATION_PRESETS.find((p) => p.id === preset)?.desc}
          </p>

          <div className="flex flex-wrap gap-2">
            {!activeInv ? (
              <button
                type="button"
                onClick={handleStartInvestigation}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Start diagnostic investigation
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleStopInvestigation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-medium hover:bg-muted"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Stop investigation
                </button>
                <button
                  type="button"
                  onClick={handleExportBundle}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export investigation bundle
                </button>
              </>
            )}
          </div>
        </section>
      </SettingsSearchTarget>

      <SettingsSearchTarget id="diagnostics.tools" label="Diagnostic tools">
        <section className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h3 className="text-base font-semibold">Tools</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowPerfDashboard(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
              Open performance monitor
            </button>
            <button
              type="button"
              onClick={() => setShowLiveLogs(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              View live logs
            </button>
            <button
              type="button"
              onClick={() => setShowIncidents(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              <History className="h-4 w-4 text-primary" aria-hidden="true" />
              View incident history
            </button>
            <button
              type="button"
              onClick={() => setShowSystemInfo((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              {showSystemInfo ? "Hide system information" : "View system information"}
            </button>
          </div>
          {showSystemInfo && overview && (
            <pre className="rounded-lg border border-border bg-background p-3 text-xs overflow-x-auto">
              {JSON.stringify({ session: overview.session, graphics: overview.graphics }, null, 2)}
            </pre>
          )}
        </section>
      </SettingsSearchTarget>

      <SettingsSearchTarget id="diagnostics.storage" label="Diagnostic storage">
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h3 className="text-base font-semibold">Storage</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-border bg-background p-3">
              <div className="text-muted-foreground">Diagnostic storage usage</div>
              <div className="font-semibold text-sm mt-1">
                {overview ? formatBytes(overview.storage.total_bytes) : "0 B"}
              </div>
            </div>
            <label className="rounded-lg border border-border bg-background p-3 space-y-1">
              <span className="text-muted-foreground block">Log retention period</span>
              <select
                value={overview?.config.retention_days ?? 7}
                onChange={(e) => void updateConfig({ retention_days: Number(e.target.value) })}
                className="w-full rounded border border-border bg-card px-2 py-1 text-xs"
              >
                {RETENTION_OPTIONS.map((r) => (
                  <option key={r.days} value={r.days}>{r.label}</option>
                ))}
              </select>
            </label>
            <div className="rounded-lg border border-border bg-background p-3">
              <div className="text-muted-foreground">Maximum storage allocation</div>
              <div className="font-semibold text-sm mt-1">
                {overview ? formatBytes(overview.config.max_total_bytes) : "100.0 MB"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleOpenDir}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Open log directory
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear("all")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear diagnostic history
            </button>
          </div>

          {confirmClear && (
            <div className="flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs">
              <span>Confirm clearing all stored logs, incidents, and previous session records?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await clearDiagnosticStorage(confirmClear);
                    setConfirmClear(null);
                    void refresh();
                    setStatusMessage("Diagnostic history cleared.");
                  }}
                  className="rounded bg-destructive px-2.5 py-1 text-destructive-foreground font-medium"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(null)}
                  className="rounded border border-border px-2.5 py-1"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </SettingsSearchTarget>

      <SettingsSearchTarget id="diagnostics.support" label="Export diagnostic bundle">
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold">Support & Bundle Export</h3>
              <p className="text-xs text-muted-foreground">
                Generates a portable, privacy-redacted ZIP archive with a deterministic <code>summary.md</code>.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Privacy redaction active
            </span>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {BUNDLE_CATEGORIES.map((cat) => {
              const included = !excludedCategories.includes(cat);
              return (
                <label key={cat} className="inline-flex items-center gap-1.5 rounded border border-border bg-background px-2.5 py-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={included}
                    onChange={() =>
                      setExcludedCategories((prev) =>
                        prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
                      )
                    }
                  />
                  <span className="capitalize">{cat}</span>
                </label>
              );
            })}
          </div>

          {bundlePreview && (
            <p className="text-xs text-muted-foreground">
              Preview: {bundlePreview.included_categories.length} categories, {bundlePreview.event_count} events,{" "}
              {bundlePreview.incident_count} incidents (~{formatBytes(bundlePreview.estimated_bytes)}).
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportBundle}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting ? "Exporting..." : "Export diagnostic bundle"}
            </button>
            {exporting && (
              <button
                type="button"
                onClick={() => void cancelDiagnosticBundleExport()}
                className="rounded-lg border border-border px-3 py-2 text-xs"
              >
                Cancel export
              </button>
            )}
            <button
              type="button"
              onClick={handleCopySystemInfo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy system information
            </button>
            <button
              type="button"
              onClick={handleCopyRecentErrors}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy recent errors
            </button>
          </div>
        </section>
      </SettingsSearchTarget>

      {import.meta.env.DEV && (
        <section className="rounded-xl border border-dashed border-amber-500/40 bg-card p-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-600">
            Developer Fault Reproduction Harness
          </h3>
          <div className="flex flex-wrap gap-2 text-xs">
            {(["slow_ipc", "db_contention", "long_background_task", "media_stall"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => void triggerDiagnosticFault(kind).then((m) => m && setStatusMessage(m))}
                className="rounded border border-border bg-background px-2.5 py-1 hover:bg-muted"
              >
                Simulate {kind.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        </section>
      )}

      {statusMessage && (
        <div role="status" className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs">
          {statusMessage}
        </div>
      )}

      <LiveLogViewerModal open={showLiveLogs} onClose={() => setShowLiveLogs(false)} />
      <PerformanceDashboardModal open={showPerfDashboard} onClose={() => setShowPerfDashboard(false)} />
      <IncidentHistoryModal open={showIncidents} onClose={() => setShowIncidents(false)} />
    </div>
  );
};
