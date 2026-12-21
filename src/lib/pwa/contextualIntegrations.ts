/**
 * Contextual PWA integrations: install gesture, shortcuts, foreground badges,
 * push opt-in, wake lock visibility lifecycle, and clipboard fallback.
 *
 * Implements docs/pwa-production/offline.md (Workstream 05).
 */

export interface InstallPromptEventLike {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export class InstallCoordinator {
  private deferredPrompt: InstallPromptEventLike | null = null;
  private dismissed = false;

  captureBeforeInstallPrompt(event: InstallPromptEventLike): void {
    this.deferredPrompt = event;
  }

  canOfferInstall(isStandalone: boolean): boolean {
    return !isStandalone && !this.dismissed && this.deferredPrompt !== null;
  }

  async triggerInstallOnGesture(isStandalone: boolean): Promise<"accepted" | "dismissed" | "unavailable"> {
    if (!this.canOfferInstall(isStandalone) || !this.deferredPrompt) {
      return "unavailable";
    }
    await this.deferredPrompt.prompt();
    const choice = await this.deferredPrompt.userChoice;
    if (choice.outcome === "dismissed") {
      this.dismissed = true;
    }
    this.deferredPrompt = null;
    return choice.outcome;
  }
}

export class ShortcutDispatcher {
  private readonly handledLaunches = new Set<string>();

  activateShortcut(
    launchKey: string,
    targetPath: "/read" | "/review" | "/save" | "/documents"
  ): { activated: boolean; targetPath: string } {
    if (this.handledLaunches.has(launchKey)) {
      return { activated: false, targetPath };
    }
    this.handledLaunches.add(launchKey);
    return { activated: true, targetPath };
  }
}

export class ForegroundBadgeCoordinator {
  private dueCount = 0;
  private pushEnabled = false;

  setPushEnabled(enabled: boolean): void {
    this.pushEnabled = enabled;
  }

  isPushEnabled(): boolean {
    return this.pushEnabled;
  }

  updateDueCount(count: number): number {
    this.dueCount = Math.max(0, count);
    return this.dueCount;
  }

  getDueCount(): number {
    return this.dueCount;
  }

  clearOnSignOut(): void {
    this.dueCount = 0;
    this.pushEnabled = false;
  }
}

export class ReaderWakeLockController {
  private active = false;
  private shouldHoldWhenVisible = false;

  async requestForReadingSession(acquireImpl?: () => Promise<boolean>): Promise<boolean> {
    this.shouldHoldWhenVisible = true;
    const ok = acquireImpl ? await acquireImpl() : true;
    this.active = ok;
    return ok;
  }

  async handleVisibilityChange(visible: boolean, acquireImpl?: () => Promise<boolean>): Promise<void> {
    if (!visible) {
      this.active = false;
      return;
    }
    if (this.shouldHoldWhenVisible) {
      this.active = acquireImpl ? await acquireImpl() : true;
    }
  }

  release(): void {
    this.shouldHoldWhenVisible = false;
    this.active = false;
  }

  isActive(): boolean {
    return this.active;
  }
}

export async function readClipboardWithManualFallback(
  readTextImpl: () => Promise<string>
): Promise<{ ok: true; text: string } | { ok: false; manualPasteRequired: true }> {
  try {
    const text = await readTextImpl();
    return { ok: true, text };
  } catch {
    return { ok: false, manualPasteRequired: true };
  }
}
