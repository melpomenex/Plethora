/**
 * Structured, privacy-conscious diagnostics for the audiobook import/playback
 * pipeline. The console-to-logcat bridge forwards these records to Android's
 * native logger; on desktop they remain ordinary console output.
 */

import { emitDiagnostic } from "./diagnostics/client";

export type AudiobookDiagnosticEvent =
  | "import"
  | "source_resolution"
  | "media_request"
  | "playback";

export interface AudiobookDiagnosticFields {
  documentId?: string;
  filePath?: string;
  fileSize?: number;
  extension?: string;
  strategy?: string;
  status?: string | number;
  range?: string | null;
  mediaErrorCode?: number | string;
  message?: string;
  elapsedMs?: number;
  [key: string]: unknown;
}

function getBasename(filePath?: string): string | undefined {
  if (!filePath) return undefined;
  const normalized = filePath.replaceAll("\\", "/");
  return normalized.split("/").pop() || undefined;
}

function getExtension(filePath?: string): string | undefined {
  const basename = getBasename(filePath);
  const dot = basename?.lastIndexOf(".");
  return dot !== undefined && dot >= 0 ? basename.slice(dot + 1).toLowerCase() : undefined;
}

/** Return safe fields suitable for logcat without logging full local paths. */
export function redactAudiobookDiagnosticFields(
  fields: AudiobookDiagnosticFields,
): Record<string, unknown> {
  const { filePath, ...rest } = fields;
  const redacted = { ...rest } as Record<string, unknown>;
  if (filePath) {
    redacted.fileName = getBasename(filePath);
    redacted.extension ??= getExtension(filePath);
  }
  return redacted;
}

export function logAudiobookDiagnostic(
  event: AudiobookDiagnosticEvent,
  fields: AudiobookDiagnosticFields = {},
  level: "info" | "warn" | "error" = "info",
): void {
  const redacted = redactAudiobookDiagnosticFields(fields);
  const payload = {
    event: `audiobook.${event}`,
    ...redacted,
    timestamp: new Date().toISOString(),
  };
  const message = `[${payload.event}] ${JSON.stringify(payload)}`;
  console[level](message);
  emitDiagnostic({
    level,
    subsystem: "media",
    component: "audiobook",
    event: `audiobook_${event}`,
    duration_ms: typeof fields.elapsedMs === "number" ? Math.round(fields.elapsedMs) : undefined,
    metadata: {
      source_type: "audiobook",
      ...(redacted.fileName ? { file_name: redacted.fileName } : {}),
      ...(redacted.extension ? { extension: redacted.extension } : {}),
      ...(fields.strategy ? { player_backend: fields.strategy } : {}),
      ...(fields.status !== undefined ? { status: fields.status } : {}),
      ...(fields.mediaErrorCode !== undefined ? { error_code: String(fields.mediaErrorCode) } : {}),
    },
  });
}
