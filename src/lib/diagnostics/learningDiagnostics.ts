/**
 * Privacy-safe diagnostics for learning workflows, AI inference, and network requests.
 * Records only operation categories, timings, result classifications, and counts.
 */

import {
  emitDiagnostic,
  sanitizeUrlForDiagnostics,
  type DiagnosticLevel,
  type DiagnosticSubsystem,
} from "./client";

export function recordLearningOperation(params: {
  subsystem: Extract<
    DiagnosticSubsystem,
    "readers" | "spaced_repetition" | "study_plans" | "rag_embeddings" | "transcription" | "tts"
  >;
  component: string;
  operation: string;
  durationMs?: number;
  success: boolean;
  itemCount?: number;
  errorCode?: string;
  correlationId?: string;
}): void {
  emitDiagnostic({
    level: params.success ? "info" : "warn",
    subsystem: params.subsystem,
    component: params.component,
    event: params.operation,
    correlation_id: params.correlationId,
    duration_ms: params.durationMs,
    metadata: {
      status: params.success ? "ok" : "error",
      ...(params.itemCount !== undefined ? { item_count: params.itemCount } : {}),
      ...(params.errorCode ? { error_code: params.errorCode } : {}),
    },
  });
}

export function recordAiOperation(params: {
  provider: string;
  model: string;
  operation: string;
  localInference: boolean;
  durationMs: number;
  ttftMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  retryCount?: number;
  status: "ok" | "rate_limited" | "timeout" | "cancelled" | "error";
  errorCode?: string;
  correlationId?: string;
}): void {
  const level: DiagnosticLevel =
    params.status === "ok" || params.status === "cancelled" ? "info" : "warn";
  emitDiagnostic({
    level,
    subsystem: "ai_inference",
    component: params.provider,
    event: params.operation,
    correlation_id: params.correlationId,
    duration_ms: params.durationMs,
    metadata: {
      provider: params.provider,
      model: params.model,
      local_inference: params.localInference,
      status: params.status,
      ...(params.ttftMs !== undefined ? { ttft_ms: params.ttftMs } : {}),
      ...(params.inputTokens !== undefined ? { input_tokens: params.inputTokens } : {}),
      ...(params.outputTokens !== undefined ? { output_tokens: params.outputTokens } : {}),
      ...(params.retryCount !== undefined ? { retry_count: params.retryCount } : {}),
      ...(params.errorCode ? { error_code: params.errorCode } : {}),
    },
  });
}

export function recordNetworkOperation(params: {
  category: string;
  url: string;
  durationMs: number;
  statusCode?: number;
  retryCount?: number;
  failureCategory?: string;
  correlationId?: string;
}): void {
  const safeUrl = sanitizeUrlForDiagnostics(params.url);
  let domain = "unknown";
  try {
    domain = new URL(safeUrl).host;
  } catch {
    domain = "unknown";
  }
  const ok = !params.failureCategory && (params.statusCode === undefined || params.statusCode < 400);
  emitDiagnostic({
    level: ok ? "debug" : "warn",
    subsystem: "networking",
    component: params.category,
    event: ok ? "network_request_completed" : "network_request_failed",
    correlation_id: params.correlationId,
    duration_ms: params.durationMs,
    metadata: {
      category: params.category,
      domain,
      ...(params.statusCode !== undefined ? { status_code: params.statusCode } : {}),
      ...(params.retryCount !== undefined ? { retry_count: params.retryCount } : {}),
      ...(params.failureCategory ? { failure_category: params.failureCategory } : {}),
    },
  });
}
