/**
 * Structured PWA command admission and execution errors (C1 contract).
 *
 * Every rejected command at the browser/PWA boundary throws a `PwaCommandError`
 * with stable fields so callers never confuse an unsupported or denied
 * operation with an empty read or successful write.
 */

export type PwaCommandErrorCode =
  | "unsupported"
  | "policy"
  | "missing_api"
  | "denied"
  | "offline"
  | "auth"
  | "conflict"
  | "invalid"
  | "quota"
  | "failed";

export interface PwaCommandErrorDetails {
  code: PwaCommandErrorCode;
  command: string;
  feature: string;
  retryable: boolean;
  messageKey: string;
  alternative?: string;
}

export class PwaCommandError extends Error implements PwaCommandErrorDetails {
  readonly code: PwaCommandErrorCode;
  readonly command: string;
  readonly feature: string;
  readonly retryable: boolean;
  readonly messageKey: string;
  readonly alternative?: string;

  constructor(details: PwaCommandErrorDetails) {
    super(details.messageKey);
    this.name = "PwaCommandError";
    this.code = details.code;
    this.command = details.command;
    this.feature = details.feature;
    this.retryable = details.retryable;
    this.messageKey = details.messageKey;
    if (details.alternative !== undefined) {
      this.alternative = details.alternative;
    }
  }

  toJSON(): PwaCommandErrorDetails {
    return {
      code: this.code,
      command: this.command,
      feature: this.feature,
      retryable: this.retryable,
      messageKey: this.messageKey,
      ...(this.alternative !== undefined ? { alternative: this.alternative } : {}),
    };
  }
}

export function createPwaCommandError(details: PwaCommandErrorDetails): PwaCommandError {
  return new PwaCommandError(details);
}

export function isPwaCommandError(err: unknown): err is PwaCommandError {
  if (err instanceof PwaCommandError) return true;
  if (!err || typeof err !== "object") return false;
  const candidate = err as Partial<PwaCommandErrorDetails>;
  return (
    typeof candidate.code === "string" &&
    typeof candidate.command === "string" &&
    typeof candidate.feature === "string" &&
    typeof candidate.retryable === "boolean" &&
    typeof candidate.messageKey === "string"
  );
}

export interface RedactedCommandDiagnostic {
  command: string;
  durationMs: number;
  reason: string;
}

const MAX_DIAGNOSTIC_ENTRIES = 200;
const diagnosticsBuffer: RedactedCommandDiagnostic[] = [];

/**
 * Record a strictly redacted diagnostic entry containing only command,
 * durationMs, and stable reason (no URLs, tokens, payloads, or raw errors).
 */
export function recordRedactedCommandDiagnostic(
  command: string,
  durationMs: number,
  reason: string
): void {
  const safeDuration = Number.isFinite(durationMs) && durationMs >= 0 ? Math.round(durationMs) : 0;
  const safeReason = reason.replace(/[^a-zA-Z0-9_.:-]/g, "_").slice(0, 80) || "unknown";
  diagnosticsBuffer.push({
    command,
    durationMs: safeDuration,
    reason: safeReason,
  });
  if (diagnosticsBuffer.length > MAX_DIAGNOSTIC_ENTRIES) {
    diagnosticsBuffer.splice(0, diagnosticsBuffer.length - MAX_DIAGNOSTIC_ENTRIES);
  }
}

export function getRedactedCommandDiagnostics(): readonly RedactedCommandDiagnostic[] {
  return diagnosticsBuffer.map((entry) => ({ ...entry }));
}

export function clearRedactedCommandDiagnostics(): void {
  diagnosticsBuffer.length = 0;
}
