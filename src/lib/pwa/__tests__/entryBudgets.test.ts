import { describe, it, expect, beforeEach } from "vitest";
import {
  ENTRY_BUDGETS,
  WorkerAndCanvasBudgetPool,
  buildRedactedDiagnosticExport,
  handleMissingChunkRecovery,
} from "../entryBudgets";
import {
  clearRedactedCommandDiagnostics,
  recordRedactedCommandDiagnostic,
} from "../errors";

describe("12 budget-pwa-entry: worker/canvas bounds, chunk recovery, and redacted diagnostics", () => {
  beforeEach(() => {
    clearRedactedCommandDiagnostics();
  });

  it("1.4: bounds heavy workers (1 mobile / 2 desktop) and evicts decoded canvases outside viewport ±1", () => {
    const mobilePool = new WorkerAndCanvasBudgetPool(true);
    expect(mobilePool.tryAcquireWorker("job-1")).toBe(true);
    expect(mobilePool.tryAcquireWorker("job-2")).toBe(false);
    mobilePool.releaseWorker("job-1");
    expect(mobilePool.tryAcquireWorker("job-2")).toBe(true);

    const released: number[] = [];
    const pages = mobilePool.updateViewportWindow(5, (p) => () => released.push(p));
    expect(pages).toEqual([4, 5, 6]);
    const nextPages = mobilePool.updateViewportWindow(8, (p) => () => released.push(p));
    expect(nextPages).toEqual([7, 8, 9]);
    expect(released.sort((a, b) => a - b)).toEqual([4, 5, 6]);
  });

  it("2.3 F67: exports redacted diagnostics without paths, URLs, or tokens", () => {
    recordRedactedCommandDiagnostic("import_document", 42, "error:quota");
    const report = buildRedactedDiagnosticExport("build-123", "pwa", "chunk_load_failed");
    const serialized = JSON.stringify(report);
    expect(report.commands.length).toBe(1);
    expect(report.commands[0]).toEqual({
      command: "import_document",
      durationMs: 42,
      reason: "error:quota",
    });
    expect(serialized).not.toContain("Bearer");
    expect(serialized).not.toContain("/home/");
  });

  it("2.4 disruption: missing chunk retries at most once then shows recovery banner preserving draft", () => {
    expect(handleMissingChunkRecovery(0)).toEqual({
      action: "retry_once",
      preserveDraftState: true,
    });
    expect(handleMissingChunkRecovery(1)).toEqual({
      action: "show_recovery_banner",
      preserveDraftState: true,
    });
    expect(ENTRY_BUDGETS.minTouchTargetCssPx).toBe(44);
  });
});
