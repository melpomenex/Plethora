/**
 * Frontend diagnostics bridge to the Rust DiagnosticsService.
 * Batches events, enforces client-side redaction, and degrades gracefully in browser mode.
 */

export type DiagnosticLevel = "error" | "warn" | "info" | "debug" | "trace";

export type DiagnosticSubsystem =
  | "app_lifecycle"
  | "frontend_rendering"
  | "backend_runtime"
  | "media"
  | "graphics"
  | "database"
  | "ipc"
  | "networking"
  | "background_jobs"
  | "sync"
  | "ai_inference"
  | "rag_embeddings"
  | "transcription"
  | "tts"
  | "readers"
  | "study_plans"
  | "spaced_repetition"
  | "rss_smart_feeds"
  | "import_export"
  | "updates"
  | "platform_integration";

export type DiagnosticMode = "standard" | "enhanced" | "investigation";

export type InvestigationPreset =
  | "application_freezes"
  | "video_playback"
  | "audio_playback"
  | "slow_application"
  | "ai_assistant"
  | "study_plans"
  | "synchronization"
  | "import_failures"
  | "graphics_problems"
  | "custom";

export interface DiagnosticEvent {
  schema_version: number;
  timestamp: string;
  monotonic_ms: number;
  session_id: string;
  event_id: string;
  correlation_id?: string;
  level: DiagnosticLevel;
  subsystem: DiagnosticSubsystem;
  component: string;
  event: string;
  duration_ms?: number;
  suppressed_count?: number;
  metadata: Record<string, unknown>;
}

export interface DiagnosticEventInput {
  level: DiagnosticLevel;
  subsystem: DiagnosticSubsystem;
  component: string;
  event: string;
  correlation_id?: string;
  duration_ms?: number;
  metadata?: Record<string, unknown>;
}

export interface InvestigationState {
  id: string;
  preset: InvestigationPreset;
  started_at_ms: number;
  expires_at_ms: number;
  duration_minutes: number;
  subsystems: DiagnosticSubsystem[];
  level: DiagnosticLevel;
  previous_mode: DiagnosticMode;
  previous_global_level: DiagnosticLevel;
}

export interface DiagnosticsPreferences {
  mode: DiagnosticMode;
  global_level: DiagnosticLevel;
  subsystem_levels: Partial<Record<DiagnosticSubsystem, DiagnosticLevel>>;
  retention_days: number;
  max_total_bytes: number;
  slow_ipc_threshold_ms: number;
  slow_db_threshold_ms: number;
  active_investigation?: InvestigationState | null;
}

export interface EffectiveDiagnosticsConfig extends DiagnosticsPreferences {
  precedence_source: string;
}

export type ResponsivenessStatus =
  | "healthy"
  | "degraded"
  | "suspected_hang"
  | "sustained_hang"
  | "severe_hang"
  | "suspended";

export interface HealthSnapshot {
  frontend_status: ResponsivenessStatus;
  backend_status: ResponsivenessStatus;
  last_frontend_heartbeat_age_ms: number;
  last_backend_probe_lag_ms: number;
  active_view: string;
  media_type?: string | null;
  ongoing_incident_id?: string | null;
}

export interface StorageUsage {
  logs_bytes: number;
  incidents_bytes: number;
  sessions_bytes: number;
  total_bytes: number;
  dropped_events: number;
  writer_errors: number;
  writer_healthy: boolean;
}

export interface GraphicsEnvironmentInfo {
  platform: string;
  session_type: string;
  compositor: string;
  webview_backend: string;
  webkit_version?: string | null;
  graphics_backend: string;
  hardware_acceleration: string;
  gpu_vendor: string;
  renderer: string;
  policy_reason: string;
  overrides: Record<string, string>;
  gst_debug?: string | null;
}

export interface SessionRecord {
  session_id: string;
  app_version: string;
  build_id: string;
  platform: string;
  arch: string;
  start_timestamp: string;
  shutdown_timestamp?: string | null;
  diagnostic_mode: DiagnosticMode;
  exit_classification: string;
  last_incident_id?: string | null;
  panic_summary?: string | null;
  acknowledged: boolean;
}

export interface BackgroundTaskRecord {
  task_id: string;
  task_type: string;
  state: string;
  start_timestamp: string;
  queue_duration_ms: number;
  execution_duration_ms: number;
  progress?: number | null;
  cancelled: boolean;
  failure_classification?: string | null;
  correlation_id?: string | null;
}

export interface IpcSummary {
  pending_count: number;
  pending: Array<{ correlation_id: string; command: string; start_monotonic_ms: number }>;
  total_recorded: number;
  slow_count: number;
  failure_count: number;
  avg_latency_ms: number;
  slowest_recent: Array<{
    correlation_id: string;
    command: string;
    duration_ms: number;
    success: boolean;
    slow: boolean;
    error_type?: string | null;
  }>;
}

export interface DbSummary {
  total_operations: number;
  slow_operations: number;
  busy_locked_errors: number;
  timeout_errors: number;
  avg_latency_ms: number;
  db_file_bytes?: number | null;
  wal_file_bytes?: number | null;
}

export interface DiagnosticsOverview {
  config: EffectiveDiagnosticsConfig;
  health: HealthSnapshot;
  storage: StorageUsage;
  graphics: GraphicsEnvironmentInfo;
  session: SessionRecord;
  ipc: IpcSummary;
  db: DbSummary;
  active_tasks: BackgroundTaskRecord[];
  task_history: BackgroundTaskRecord[];
}

export type MetricValue<T> =
  | { status: "available"; value: T }
  | { status: "unavailable"; reason: string };

export interface RuntimeMetricSample {
  timestamp: string;
  monotonic_ms: number;
  process_cpu_percent: number;
  process_rss_bytes: number;
  process_rss_delta_bytes: number;
  thread_count: MetricValue<number>;
  child_process_count: number;
  child_webview_cpu_percent: MetricValue<number>;
  system_cpu_percent: number;
  system_memory_used_bytes: number;
  system_memory_total_bytes: number;
  gpu_utilization_percent: MetricValue<number>;
  gpu_memory_used_bytes: MetricValue<number>;
  frontend_lag_ms: number;
  backend_lag_ms: number;
  active_tasks: number;
  queued_tasks: number;
  pending_ipc: number;
  avg_ipc_latency_ms: number;
  avg_db_latency_ms: number;
  diagnostic_storage_bytes: number;
}

export interface IncidentRecord {
  incident_id: string;
  session_id: string;
  kind: string;
  severity: DiagnosticLevel;
  timestamp: string;
  monotonic_ms: number;
  duration_ms: number;
  detection_method: string;
  recovered: boolean;
  recovery_timestamp?: string | null;
  uncertainty: string;
  supporting_evidence: Record<string, unknown>;
  timeline: DiagnosticEvent[];
}

export interface BundlePreview {
  included_categories: string[];
  excluded_categories: string[];
  estimated_bytes: number;
  event_count: number;
  incident_count: number;
  privacy_redaction_active: boolean;
  time_range_start?: string | null;
  time_range_end?: string | null;
}

export interface BundleExportResult {
  path: string;
  total_bytes: number;
  entry_count: number;
  truncated: boolean;
}

export interface EventQuery {
  search?: string;
  min_level?: DiagnosticLevel;
  subsystem?: DiagnosticSubsystem;
  session_id?: string;
  correlation_id?: string;
  since_timestamp?: string;
  until_timestamp?: string;
  offset?: number;
  limit?: number;
}

export interface EventQueryResult {
  events: DiagnosticEvent[];
  total_matched: number;
  has_more: boolean;
}

const MAX_CLIENT_QUEUE = 128;
const FLUSH_INTERVAL_MS = 500;
const SENSITIVE_STRING_RE =
  /(Bearer\s+[A-Za-z0-9\-._~+/]+=*|sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|ghp_[A-Za-z0-9]{16,})/gi;

let queue: DiagnosticEventInput[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;

export function createCorrelationId(prefix = "op"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function sanitizeClientString(input: string): string {
  return input.replace(SENSITIVE_STRING_RE, "[REDACTED]");
}

export function sanitizeUrlForDiagnostics(raw: string): string {
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.host}${u.pathname}`;
  } catch {
    return "[INVALID_URL]";
  }
}

async function rawTauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (typeof window === "undefined") return null;
  const internals = (window as unknown as { __TAURI_INTERNALS__?: { invoke?: (c: string, a?: Record<string, unknown>) => Promise<T> } }).__TAURI_INTERNALS__;
  if (typeof internals?.invoke === "function") {
    return internals.invoke(cmd, args);
  }
  try {
    const { invokeCommand } = await import("../tauri");
    return await invokeCommand<T>(cmd, args);
  } catch {
    return null;
  }
}

async function flushQueue(): Promise<void> {
  if (flushing || queue.length === 0) return;
  flushing = true;
  const batch = queue.splice(0, 64);
  try {
    await rawTauriInvoke("diagnostics_emit_events", { events: batch });
  } catch {
    // Diagnostics must never throw or block app execution.
  } finally {
    flushing = false;
    if (queue.length > 0 && !flushTimer) {
      flushTimer = setTimeout(() => {
        flushTimer = null;
        void flushQueue();
      }, FLUSH_INTERVAL_MS);
    }
  }
}

export function emitDiagnostic(input: DiagnosticEventInput): void {
  const sanitized: DiagnosticEventInput = {
    ...input,
    component: sanitizeClientString(input.component),
    event: sanitizeClientString(input.event),
    metadata: input.metadata ?? {},
  };
  if (queue.length >= MAX_CLIENT_QUEUE) {
    // Drop oldest non-error event first.
    const idx = queue.findIndex((e) => e.level !== "error");
    queue.splice(idx >= 0 ? idx : 0, 1);
  }
  queue.push(sanitized);
  if (queue.length >= 32) {
    void flushQueue();
  } else if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushQueue();
    }, FLUSH_INTERVAL_MS);
  }
}

export async function getDiagnosticsOverview(): Promise<DiagnosticsOverview | null> {
  return rawTauriInvoke<DiagnosticsOverview>("diagnostics_get_overview");
}

export async function setDiagnosticsPreferences(
  preferences: DiagnosticsPreferences,
): Promise<EffectiveDiagnosticsConfig | null> {
  return rawTauriInvoke<EffectiveDiagnosticsConfig>("diagnostics_set_preferences", { preferences });
}

export async function startDiagnosticInvestigation(args: {
  preset: InvestigationPreset;
  duration_minutes: number;
  subsystems?: DiagnosticSubsystem[];
  level?: DiagnosticLevel;
}): Promise<EffectiveDiagnosticsConfig | null> {
  return rawTauriInvoke<EffectiveDiagnosticsConfig>("diagnostics_start_investigation", { args });
}

export async function stopDiagnosticInvestigation(): Promise<EffectiveDiagnosticsConfig | null> {
  return rawTauriInvoke<EffectiveDiagnosticsConfig>("diagnostics_stop_investigation");
}

export async function queryDiagnosticEvents(query: EventQuery): Promise<EventQueryResult> {
  const res = await rawTauriInvoke<EventQueryResult>("diagnostics_query_events", { query });
  return res ?? { events: [], total_matched: 0, has_more: false };
}

export async function getRuntimeMetrics(windowMs?: number): Promise<RuntimeMetricSample[]> {
  const res = await rawTauriInvoke<RuntimeMetricSample[]>("diagnostics_get_metrics", {
    windowMs: windowMs ?? null,
  });
  return res ?? [];
}

export async function getDiagnosticIncidents(): Promise<IncidentRecord[]> {
  const res = await rawTauriInvoke<IncidentRecord[]>("diagnostics_get_incidents");
  return res ?? [];
}

export async function getPreviousSessionInterruption(): Promise<SessionRecord | null> {
  return rawTauriInvoke<SessionRecord | null>("diagnostics_get_previous_session");
}

export async function acknowledgePreviousSession(): Promise<void> {
  await rawTauriInvoke("diagnostics_acknowledge_previous_session");
}

export async function clearDiagnosticStorage(
  scope: "logs" | "incidents" | "all" | "reset_settings",
): Promise<StorageUsage | null> {
  return rawTauriInvoke<StorageUsage>("diagnostics_clear_storage", { scope });
}

export async function getDiagnosticsDirectory(): Promise<string | null> {
  return rawTauriInvoke<string>("diagnostics_get_dir");
}

export async function previewDiagnosticBundle(
  excludedCategories: string[],
): Promise<BundlePreview | null> {
  return rawTauriInvoke<BundlePreview>("diagnostics_preview_bundle", {
    excludedCategories,
  });
}

export async function exportDiagnosticBundle(options: {
  destination_path: string;
  excluded_categories: string[];
  max_bytes?: number;
}): Promise<BundleExportResult | null> {
  return rawTauriInvoke<BundleExportResult>("diagnostics_export_bundle", { options });
}

export async function cancelDiagnosticBundleExport(): Promise<void> {
  await rawTauriInvoke("diagnostics_cancel_export");
}

export async function triggerDiagnosticFault(
  kind: "slow_ipc" | "blocked_executor" | "db_contention" | "long_background_task" | "media_stall",
): Promise<string | null> {
  return rawTauriInvoke<string>("diagnostics_trigger_fault", { kind });
}
