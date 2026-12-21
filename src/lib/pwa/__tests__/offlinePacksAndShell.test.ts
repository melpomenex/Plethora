import { describe, it, expect } from "vitest";
import {
  OfflinePackManager,
  SwUpdateCoordinator,
  resolvePackClosure,
} from "../packs";
import {
  ForegroundBadgeCoordinator,
  InstallCoordinator,
  ReaderWakeLockController,
  ShortcutDispatcher,
  readClipboardWithManualFallback,
} from "../contextualIntegrations";

describe("05 update-pwa-mobile-navigation: offline packs, shell updates, and integrations", () => {
  it("2.1 F61: resolves overlapping packs with ref-counting and retains shared bytes when one pack is removed", () => {
    const closure = resolvePackClosure("collection", "col-1", 1, [
      { kind: "document", id: "epub-1", version: "v1", bytes: 2_000_000, children: ["lesson:les-1"] },
      { kind: "lesson", id: "les-1", version: "v1", bytes: 50_000 },
      { kind: "object", id: "ext-stream", version: "v1", bytes: 10_000_000, externalOnly: true },
    ]);
    expect(closure.members.length).toBe(3);
    expect(closure.totalBytes).toBe(2_050_000);
    expect(closure.externalOnlyCount).toBe(1);

    const manager = new OfflinePackManager();
    const packA = manager.pinPack("pack-a", "collection", "col-1", 1, closure.members, 200_000_000);
    const packB = manager.pinPack(
      "pack-b",
      "document",
      "epub-1",
      1,
      [{ kind: "document", id: "epub-1", version: "v1", bytes: 2_000_000 }],
      200_000_000
    );
    expect(packA.state).toBe("ready");
    expect(packB.state).toBe("ready");

    const removal = manager.removePack("pack-a");
    expect(removal.removed).toBe(true);
    expect(removal.retainedSharedKeys).toContain("document:epub-1:v1");
    expect(removal.deletedKeys).toContain("lesson:les-1:v1");
    expect(manager.hasLocalObject("document", "epub-1", "v1")).toBe(true);
    expect(manager.hasLocalObject("lesson", "les-1", "v1")).toBe(false);
  });

  it("blocks pack pinning when quota reserve (max 32 MiB or 10%) would be violated", () => {
    const manager = new OfflinePackManager();
    const blocked = manager.pinPack(
      "pack-quota",
      "document",
      "big-1",
      1,
      [{ kind: "document", id: "big-1", version: "v1", bytes: 5_000_000 }],
      35_000_000
    );
    expect(blocked.state).toBe("blocked");
    expect(blocked.error).toBe("insufficient_quota_with_reserve");
  });

  it("2.5 disruption: keeps old shell active until dependencies verify and dirty tabs checkpoint", () => {
    const coord = new SwUpdateCoordinator("build-v1");
    coord.markTabDirty("tab-reader-1");
    coord.notifyUpdateReady("build-v2", false);
    expect(coord.canActivateWaitingWorker()).toEqual({
      allowed: false,
      reason: "missing_dependency_in_closure",
    });

    coord.notifyUpdateReady("build-v2", true);
    expect(coord.canActivateWaitingWorker()).toEqual({
      allowed: false,
      reason: "dirty_tabs_pending_checkpoint",
    });

    coord.markTabCheckpointed("tab-reader-1");
    expect(coord.canActivateWaitingWorker()).toEqual({ allowed: true });
  });

  it("2.2 F62: suppresses install in standalone mode and deduplicates shortcut launches", async () => {
    const install = new InstallCoordinator();
    install.captureBeforeInstallPrompt({
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    expect(install.canOfferInstall(true)).toBe(false);
    expect(install.canOfferInstall(false)).toBe(true);
    expect(await install.triggerInstallOnGesture(false)).toBe("accepted");

    const shortcuts = new ShortcutDispatcher();
    expect(shortcuts.activateShortcut("launch-1", "/review").activated).toBe(true);
    expect(shortcuts.activateShortcut("launch-1", "/review").activated).toBe(false);
  });

  it("2.3/2.4 F63 & F64: updates foreground due count without push, releases wake lock on hidden, and falls back on denied clipboard", async () => {
    const badge = new ForegroundBadgeCoordinator();
    expect(badge.isPushEnabled()).toBe(false);
    expect(badge.updateDueCount(12)).toBe(12);
    badge.clearOnSignOut();
    expect(badge.getDueCount()).toBe(0);

    const wakeLock = new ReaderWakeLockController();
    await wakeLock.requestForReadingSession(async () => true);
    expect(wakeLock.isActive()).toBe(true);
    await wakeLock.handleVisibilityChange(false);
    expect(wakeLock.isActive()).toBe(false);
    await wakeLock.handleVisibilityChange(true, async () => true);
    expect(wakeLock.isActive()).toBe(true);

    const clip = await readClipboardWithManualFallback(async () => {
      throw new DOMException("Denied", "NotAllowedError");
    });
    expect(clip).toEqual({ ok: false, manualPasteRequired: true });
  });
});
