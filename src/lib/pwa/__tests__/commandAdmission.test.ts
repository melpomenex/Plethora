import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { browserInvoke } from "../../browser-backend";
import { invokeCommand, resolveIsTauri } from "../../tauri";
import {
  admitAndExecuteCommand,
  evaluateCommandAdmission,
} from "../capabilities";
import {
  clearRedactedCommandDiagnostics,
  getRedactedCommandDiagnostics,
  isPwaCommandError,
} from "../errors";

describe("01 guard-pwa-commands: C1 command admission and acceptance", () => {
  const originalTauriInternals = (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;

  beforeEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    clearRedactedCommandDiagnostics();
  });

  afterEach(() => {
    if (originalTauriInternals !== undefined) {
      (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = originalTauriInternals;
    } else {
      delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    }
  });

  it("migrated empty guest library: list succeeds, unknown get and save reject with unsupported", async () => {
    const docs = await browserInvoke<unknown[]>("get_documents");
    expect(Array.isArray(docs)).toBe(true);
    expect(docs.length).toBe(0);

    await expect(browserInvoke("get_unknown_guest_record")).rejects.toMatchObject({
      code: "unsupported",
      command: "get_unknown_guest_record",
      retryable: false,
      messageKey: "pwa.command.unsupported",
    });

    await expect(browserInvoke("save_unknown_guest_record", { title: "test" })).rejects.toMatchObject({
      code: "unsupported",
      command: "save_unknown_guest_record",
      retryable: false,
      messageKey: "pwa.command.unsupported",
    });
  });

  it("rejects spoofed __TAURI_INTERNALS__ when runtimeTarget is pwa or distribution is web", () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke: async () => "spoofed",
    };
    expect(resolveIsTauri("pwa", "web")).toBe(false);
    expect(resolveIsTauri("pwa", "development")).toBe(false);
    expect(resolveIsTauri("web", "web")).toBe(false);
  });

  it("rejects legacy sync_now, get_sync_log, and resolve_sync_conflict instead of returning canned Synced", async () => {
    await expect(browserInvoke("sync_now")).rejects.toMatchObject({
      code: "unsupported",
      command: "sync_now",
      feature: "F58",
      alternative: "alt.manual_backup",
    });
    await expect(browserInvoke("get_sync_log")).rejects.toMatchObject({
      code: "unsupported",
      command: "get_sync_log",
      feature: "F58",
    });
    await expect(browserInvoke("resolve_sync_conflict")).rejects.toMatchObject({
      code: "unsupported",
      command: "resolve_sync_conflict",
      feature: "F58",
    });
  });

  it("F68: health, sleep, and wearables are unavailable on web without leaking records", async () => {
    for (const cmd of [
      "health_connect_native",
      "health_commit_wearable_import",
      "health_get_sleep_chart_data",
    ]) {
      const decision = evaluateCommandAdmission(cmd, false, { runtimeTarget: "pwa" });
      expect(decision.status).toBe("unavailable");
      expect(decision.feature).toBe("F68");
      expect(decision.alternative?.id).toBe("alt.native_health_unavailable");

      await expect(browserInvoke(cmd)).rejects.toMatchObject({
        code: "unsupported",
        command: cmd,
        feature: "F68",
      });
    }
  });

  it("F69: NotebookLM CLI, Logseq bridge, MCP host, and updater deny access with native guidance", async () => {
    for (const cmd of ["notebooklm_connect", "mcp_list_servers", "updater_bundle_type"]) {
      await expect(browserInvoke(cmd)).rejects.toSatisfy((err: unknown) => {
        return (
          isPwaCommandError(err) &&
          err.feature === "F69" &&
          (err.code === "policy" || err.code === "unsupported")
        );
      });
    }
    await expect(browserInvoke("sync_from_logseq")).rejects.toMatchObject({
      code: "unsupported",
      feature: "F69",
      alternative: "alt.native_integration_manual_export",
    });
  });

  it("F70: folder monitoring offers user-initiated picker and no background promise", async () => {
    const decision = evaluateCommandAdmission("health_add_watched_folder", false, {
      runtimeTarget: "pwa",
    });
    expect(decision.status).toBe("needs_user_action");
    expect(decision.feature).toBe("F70");
    expect(decision.alternative?.actionKind).toBe("user_file_picker");

    await expect(browserInvoke("watch_folder")).rejects.toMatchObject({
      code: "unsupported",
      feature: "F70",
      alternative: "alt.user_initiated_file_picker",
    });
  });

  it("2.4 disruption: provider goes offline after admission, retry commits once with redacted diagnostics", async () => {
    let attempts = 0;
    let commits = 0;
    const providerExecutor = async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("Failed to fetch https://secret.example.com/token=abc123 offline");
      }
      commits += 1;
      return { ok: true };
    };

    await expect(
      admitAndExecuteCommand("get_documents", true, providerExecutor, { runtimeTarget: "pwa" })
    ).rejects.toThrow("Failed to fetch");

    const retryResult = await admitAndExecuteCommand("get_documents", true, providerExecutor, {
      runtimeTarget: "pwa",
    });
    expect(retryResult).toEqual({ ok: true });
    expect(commits).toBe(1);

    const diagnostics = getRedactedCommandDiagnostics();
    expect(diagnostics.length).toBe(2);
    for (const entry of diagnostics) {
      expect(Object.keys(entry).sort()).toEqual(["command", "durationMs", "reason"]);
      expect(entry.command).toBe("get_documents");
      expect(typeof entry.durationMs).toBe("number");
      expect(entry.reason).not.toContain("secret.example.com");
      expect(entry.reason).not.toContain("abc123");
    }
    expect(diagnostics[0].reason).toBe("error:offline");
    expect(diagnostics[1].reason).toBe("ok");
  });

  it("routes collection commands through invokeCommand without raw @tauri-apps/api/core import", async () => {
    // Verify collections.ts delegates to invokeCommand (tauri.ts) rather than bare @tauri-apps/api/core
    const fs = await import("node:fs");
    const path = await import("node:path");
    const src = fs.readFileSync(
      path.resolve(process.cwd(), "src/api/collections.ts"),
      "utf8"
    );
    expect(src).not.toContain("@tauri-apps/api/core");
    expect(src).toContain("from '../lib/tauri'");
  });
});
