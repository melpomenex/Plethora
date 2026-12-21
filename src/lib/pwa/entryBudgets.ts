/**
 * Entry budgets, worker/canvas lifetime pool, missing-chunk recovery,
 * and redacted diagnostic export (Workstream 12).
 *
 * Implements docs/pwa-production/release-gates.md.
 */

import { getRedactedCommandDiagnostics, type RedactedCommandDiagnostic } from "./errors";

export const ENTRY_BUDGETS = Object.freeze({
  maxEntryGzipJsBytes: 650 * 1024,
  maxPreInteractionCompressedBytes: 1024 * 1024,
  maxMainThreadScriptMsDesktop: 500,
  maxMainThreadScriptMsMobile: 900,
  maxMemoryOverIdleBytesMobile: 160 * 1024 * 1024,
  maxMemoryOverIdleBytesDesktop: 256 * 1024 * 1024,
  maxRetainedAfterCloseCyclesBytes: 32 * 1024 * 1024,
  minTouchTargetCssPx: 44,
  listOverscanRows: 20,
});

export class WorkerAndCanvasBudgetPool {
  readonly maxActiveWorkers: number;
  private readonly activeJobs = new Set<string>();
  private readonly decodedPages = new Map<number, { release: () => void }>();

  constructor(isMobile: boolean) {
    this.maxActiveWorkers = isMobile ? 1 : 2;
  }

  tryAcquireWorker(jobId: string): boolean {
    if (this.activeJobs.has(jobId)) return true;
    if (this.activeJobs.size >= this.maxActiveWorkers) return false;
    this.activeJobs.add(jobId);
    return true;
  }

  releaseWorker(jobId: string): void {
    this.activeJobs.delete(jobId);
  }

  activeWorkerCount(): number {
    return this.activeJobs.size;
  }

  /**
   * Retain only decoded canvases within [centerPage - 1, centerPage + 1].
   */
  updateViewportWindow(centerPage: number, onCreate: (page: number) => () => void): number[] {
    const keep = new Set([centerPage - 1, centerPage, centerPage + 1].filter((p) => p >= 1));
    for (const [page, entry] of this.decodedPages.entries()) {
      if (!keep.has(page)) {
        entry.release();
        this.decodedPages.delete(page);
      }
    }
    for (const page of keep) {
      if (!this.decodedPages.has(page)) {
        this.decodedPages.set(page, { release: onCreate(page) });
      }
    }
    return Array.from(this.decodedPages.keys()).sort((a, b) => a - b);
  }
}

export interface RedactedDiagnosticExport {
  schemaVersion: 1;
  exportedAt: string;
  buildId: string;
  runtimeTarget: string;
  commands: readonly RedactedCommandDiagnostic[];
  failureClass?: string;
}

export function buildRedactedDiagnosticExport(
  buildId: string,
  runtimeTarget: string,
  failureClass?: string
): RedactedDiagnosticExport {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    buildId,
    runtimeTarget,
    commands: getRedactedCommandDiagnostics(),
    ...(failureClass ? { failureClass: failureClass.replace(/[^a-zA-Z0-9_.:-]/g, "_") } : {}),
  };
}

export function handleMissingChunkRecovery(
  attemptsForBuild: number
): { action: "retry_once" | "show_recovery_banner"; preserveDraftState: true } {
  if (attemptsForBuild === 0) {
    return { action: "retry_once", preserveDraftState: true };
  }
  return { action: "show_recovery_banner", preserveDraftState: true };
}
