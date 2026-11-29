import { GuidedSessionHost } from "../today/GuidedSessionHost";
import { GlobalGuidedSessionIndicator } from "../today/GuidedSessionControls";
import { executeCommand } from "../../commandPalette/executeCommand";
import { useDestinationActionStore, requestDestinationAction } from "../../commandPalette/destinationActions";
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from "react";
import { useTabsStore, normalizePane, useDocumentStore, useSettingsStore, useUIStore, type TabType } from "../../stores";
import { useStartupExperienceStore } from "../../lib/startupAnimation/store";
import { hasReleaseStartupTrace, observeStartupShellPaint } from "../../lib/startupDiagnostics";
import { afterLocalStartupReady, hasLocalStartupReady } from "../../lib/startupOptionalWork";
import { useVimModeStore } from "../../stores/vimModeStore";
import { useI18n } from "../../lib/i18n";
import { useGlobalShortcuts } from "../../hooks/useKeyboardShortcuts";
import { useMouseNavigation } from "../../hooks/useMouseNavigation";
import { useInterfaceZoomBridge } from "../../hooks/useInterfaceZoom";
import { useShortcut } from "../common/KeyboardShortcuts";
import { VimiumNavigationProvider, useVimiumEnabled, type VimiumCommand } from "../common/VimiumNavigation";
const Toolbar = lazy(() => import("../Toolbar").then(({ Toolbar: toolbar }) => ({ default: toolbar })));
import { Tabs } from "../common/Tabs";
import { QueueTab, QueueScrollPage, DocumentsTab, ReviewTab, AnalyticsTab, SettingsTab, WebBrowserTab, RssTab, PodcastTab, AudiobooksTab, KnowledgeSphereTab, KnowledgeNetworkTab, NewsletterDirectoryTab, DocumentQATab, NotebookLMTab, ImageRegistryTab, DocumentViewer, ImportNeedsReviewTab, createCanonicalTab, prefetchCommonTabs, resolveNearestAvailableTabType } from "../tabs/TabRegistry";
import type { Document } from "../../types/document";
const CommandCenter = lazy(() => import("../search/CommandCenter").then(({ CommandCenter: center }) => ({ default: center })));
import { captureAndSaveScreenshot } from "../../utils/screenshotCaptureFlow";
import { ToastType, useToast } from "../common/Toast";
import { MobileLayoutWrapper } from "../mobile/MobileLayoutWrapper";
import { MarketingCaptureHost } from "../dev/MarketingCaptureHost";
import { useMobileShell } from "../../hooks/useMobileShell";
const KeyboardShortcutsHelp = lazy(() => import("../common/KeyboardShortcutsHelp").then(({ KeyboardShortcutsHelp: help }) => ({ default: help })));
const ImageSaveOverlay = lazy(() => import("../viewer/ImageSaveOverlay").then(({ ImageSaveOverlay: overlay }) => ({ default: overlay })));
const OcclusionComposerHost = lazy(() => import("../occlusion/OcclusionComposerHost").then(({ OcclusionComposerHost: host }) => ({ default: host })));
const LibraryAskHost = lazy(() => import("../search/palette/LibraryAskHost").then(({ LibraryAskHost: host }) => ({ default: host })));
import { AppleIntelligenceHost } from "../apple/AppleIntelligenceHost";
const CaptureImportDialog = lazy(() => import("../recording/CaptureImportDialog").then(({ CaptureImportDialog: comp }) => ({ default: comp })));
const ActiveRecording = lazy(() => import("../recording/ActiveRecording").then(({ ActiveRecording: comp }) => ({ default: comp })));
const RecordingStatusStrip = lazy(() => import("../recording/RecordingStatusStrip").then(({ RecordingStatusStrip: comp }) => ({ default: comp })));
import { captureController } from "../../services/recording/captureController";
const WorkspaceSwitcher = lazy(() => import("./WorkspaceSwitcher").then(({ WorkspaceSwitcher: switcher }) => ({ default: switcher })));
import { isTauri, invokeCommand, listen, whenBackendReady } from "../../lib/tauri";
import type { StartupNotice } from "../../types";
import { useModal } from "../common/Modal";
import { checkForUpdates, setSkippedVersion } from "../../utils/updateChecker";
import { emitFeedback } from "../../lib/feedback";
const PasteExtractDialog = lazy(() => import("../extracts/PasteExtractDialog").then(({ PasteExtractDialog: dialog }) => ({ default: dialog })));
const TwitterImportDialog = lazy(() => import("../documents/TwitterImportDialog").then(({ TwitterImportDialog: dialog }) => ({ default: dialog })));
import { Desktop, ListChecks, SquaresFour, BookOpen, ImageSquare, TextT, YoutubeLogo } from "@phosphor-icons/react";
import { syncActivePaneTabId } from "./activePaneSync";
import { TOUR_ANCHORS, tourAnchor } from "../onboarding/tour/anchors";
const TourHost = lazy(() => import("../onboarding/tour/TourHost").then(({ TourHost: host }) => ({ default: host })));
import type { TourControl, TourNavigationAdapter } from "../onboarding/tour/TourHost";
import { useOnboardingAutoOpen } from "../onboarding/tour/useOnboardingAutoOpen";
import { useShareTarget } from "../../hooks/useShareTarget";
import { useExternalOpen } from "../../hooks/useExternalOpen";
import { useWebviewRecovery } from "../../lib/webviewRecovery";
import { useLifecycleCheckpoint } from "../../lib/lifecycleCheckpoint";
import { cn } from "../../utils";
import { runAutoPostponeSession } from "../../lib/autoPostponeSession";
import { resolveTabType } from "../../navigation/tabDestinations";
const PaywallModal = lazy(() => import("../monetization/PaywallModal").then(({ PaywallModal: modal }) => ({ default: modal })));

let startupUpdateChecked = false;

function getActiveTabPane() {
  const paneIds = useTabsStore.getState().getTabPaneIds();
  if (paneIds.length === 0) return null;
  const pane = useTabsStore.getState().findPaneById(paneIds[0]);
  if (!pane || pane.type !== "tabs") return null;
  return pane;
}

/** Tabbed shell root — scenic backdrop is mounted in AdaptiveAppScaffold. */
function AppShellRoot({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  useLayoutEffect(() => {
    useStartupExperienceStore.getState().markRoutePainted();
  }, []);
  useEffect(() => {
    if (hasReleaseStartupTrace()) return observeStartupShellPaint();
  }, []);
  return (
    <div data-paper-surface="chrome"
      {...tourAnchor("shellRoot")}
      className={cn(
        "app-shell relative flex min-h-0 w-full h-full flex-col overflow-hidden bg-background",
        className,
      )}
    >
      <GlobalGuidedSessionIndicator />
      <div className="flex min-h-0 flex-1">{children}</div>
    </div>
  );
}

export function MainLayout() {
  const isMobile = useMobileShell();
  const tabs = useTabsStore((state) => state.tabs);
  const rawRootPane = useTabsStore((state) => state.rootPane);
  const rootPane = normalizePane(rawRootPane);
  const addTab = useTabsStore((state) => state.addTab);
  const loadTabs = useTabsStore((state) => state.loadTabs);
  const setActiveTab = useTabsStore((state) => state.setActiveTab);
  const updateTab = useTabsStore((state) => state.updateTab);
  const closeTab = useTabsStore((state) => state.closeTab);
  const reopenLastClosedTab = useTabsStore((state) => state.reopenLastClosedTab);
  const loadDocuments = useDocumentStore((state) => state.loadDocuments);
  const initializedRef = useRef(false);
  const { t } = useI18n();
  const toast = useToast();
  const [vimiumEnabled] = useVimiumEnabled();
  const [activePaneTabId, setActivePaneTabId] = useState<string | null>(null);
  const [isShortcutsHelpOpen, setIsShortcutsHelpOpen] = useState(false);
  const [isWorkspaceSwitcherOpen, setIsWorkspaceSwitcherOpen] = useState(false);
  // Startup-notice gate for the guided tour. `startupNoticeSettled` flips to
  // true once the existing `consume_startup_notice` poll has resolved; while
  // a notice is pending (or unsettled) the tour must not auto-open and must
  // not consume budget (design D8, gate 2).
  const modal = useModal();
  const [startupNoticePending, setStartupNoticePending] = useState(true);
  const [startupNoticeSettled, setStartupNoticeSettled] = useState(false);
  const [canAutoOpenTour, setCanAutoOpenTour] = useState(hasLocalStartupReady);
  // Imperative handle into the tour host. Stable across renders; populated
  // by <TourHost> on mount. Used by the auto-open hook, the Settings replay
  // button, the command palette, and the Vimium command.
  const tourControlRef = useRef<TourControl | null>(null);

  const toolbarPosition = useSettingsStore((state) => state.settings.interface.toolbarPosition);

  // Rehydrate recording capture state once on root mount
  useEffect(() => {
    void captureController.rehydrate();
  }, []);

  // Global Cmd/Ctrl + \ toggle between Zen and Architect UI density modes
  useEffect(() => {
    const handleDensityKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key === "\\" || e.code === "Backslash")) {
        e.preventDefault();
        useUIStore.getState().toggleDensityMode();
      }
    };
    window.addEventListener("keydown", handleDensityKeyDown, true);
    return () => window.removeEventListener("keydown", handleDensityKeyDown, true);
  }, []);

  // Find the first tab pane and its active tab for keyboard navigation
  useEffect(() => {
    const findFirstTabPane = (pane: typeof rootPane): typeof rootPane | null => {
      if (pane.type === "tabs") return pane;
      if (pane.type === "split") {
        for (const child of pane.children) {
          const found = findFirstTabPane(child);
          if (found) return found;
        }
      }
      return null;
    };

    const firstPane = findFirstTabPane(rootPane);
    if (firstPane && firstPane.type === "tabs") {
      setActivePaneTabId((currentTabId) => syncActivePaneTabId(currentTabId, firstPane.activeTabId));
    }
  }, [rootPane]);

  // Must be registered before other global shortcut listeners so the reserved
  // primary-modifier zoom chords have exactly one capture-phase owner.
  useInterfaceZoomBridge();
  useGlobalShortcuts();
  useMouseNavigation();
  useShortcut("gen.screenshot", () => {
    void captureAndSaveScreenshot()
      .then((asset) => {
        if (asset) {
          toast.success(
            t("imageRegistry.assetsAdded"),
            t("imageRegistry.assetsAddedDesc", { count: 1 })
          );
        }
      })
      .catch((error) => {
        console.error("Failed to capture screenshot:", error);
        toast.error(
          t("toolbar.screenshotFailed"),
          error instanceof Error ? error.message : undefined
        );
      });
  });

  useShortcut("view.fullscreen", () => {
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  });

  useShortcut("nav.up", () => {
    const activeTab = useTabsStore.getState().tabs.find((tab) => tab.id === activePaneTabId);
    if (activeTab?.type === "document-viewer") {
      openTabByType("documents");
    } else {
      openTabByType("dashboard");
    }
  });

  useShortcut("gen.help", () => {
    setIsShortcutsHelpOpen((prev) => !prev);
  });

  useShortcut("gen.settings", () => {
    openTabByType("settings");
  });

  useShortcut("review.start", () => {
    openTabByType("review");
  });

  useShortcut("edit.new-document", () => {
    void executeCommand({ id: "new-document", label: t("commandPalette.importDocument"), action: () => requestDestinationAction({ destination: "documents", action: "import" }) });
  });

  useShortcut("doc.import", () => {
    void executeCommand({ id: "new-document", label: t("commandPalette.importDocument"), action: () => requestDestinationAction({ destination: "documents", action: "import" }) });
  });

  useShortcut("edit.new-flashcard", () => {
    void executeCommand({ id: "new-flashcard", label: t("commandPalette.createFlashcard"), action: () => requestDestinationAction({ destination: "review", action: "create-card" }) });
  });

  useShortcut("gen.quit", () => {
    window.close();
  });

  useEffect(() => {
    const handleShowHelp = () => {
      setIsShortcutsHelpOpen(true);
    };

    const handleToggleTheme = () => {
      const settings = useSettingsStore.getState().settings;
      const next = settings.appearance.theme === "dark" ? "light" : "dark";
      useSettingsStore.getState().updateSettingsCategory("appearance", { theme: next });
    };

    const handleToggleSidebar = () => {
      const ui = useUIStore.getState();
      ui.setSidebarCollapsed(!ui.sidebarCollapsed);
    };

    window.addEventListener("show-shortcuts-help", handleShowHelp);
    window.addEventListener("toggle-theme", handleToggleTheme);
    window.addEventListener("toggle-sidebar", handleToggleSidebar);
    const handleOpenWorkspaceSwitcher = () => setIsWorkspaceSwitcherOpen(true);
    window.addEventListener("open-workspace-switcher", handleOpenWorkspaceSwitcher);
    return () => {
      window.removeEventListener("show-shortcuts-help", handleShowHelp);
      window.removeEventListener("toggle-theme", handleToggleTheme);
      window.removeEventListener("toggle-sidebar", handleToggleSidebar);
      window.removeEventListener("open-workspace-switcher", handleOpenWorkspaceSwitcher);
    };
  }, []);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const initTabs = async () => {
      try {
      // If no tabs exist, try restoring from saved session
      if (tabs.length === 0) {
        // loadTabs() will restore the session if restoreSession is enabled
        const restored = await loadTabs();

        // If still no tabs after loading, create the Dashboard as a base tab
        if (!restored && useTabsStore.getState().tabs.length === 0) {
          addTab(createCanonicalTab("dashboard"), undefined, "bootstrap");
        }

        // A valid restored session can still be missing the desktop base tab.
        // Read the live store after the asynchronous restore so any tab opened
        // during that gap is preserved, and use bootstrap history semantics so
        // Default View below remains the startup focus.
        if (!isMobile && !useTabsStore.getState().tabs.some((tab) => tab.type === "dashboard")) {
          addTab(createCanonicalTab("dashboard"), undefined, "bootstrap");
        }

        // Open the view chosen in Settings ▸ Default View. Runs regardless of
        // whether a session was restored: restoreSession decides which tabs
        // exist, defaultView decides which one is focused on launch. addTab
        // reuses (and activates) an existing tab of this type — queue/review/
        // documents/analytics are single-instance — so a restored session's
        // tabs are never duplicated or discarded, just refocused.
        const defaultView = useSettingsStore.getState().settings.general.defaultView;
        const startupTabs = {
          queue: { title: "Queue", type: "queue" as const, content: QueueTab, icon: <ListChecks className="w-4 h-4" /> },
          review: { title: "Review", type: "review" as const, content: ReviewTab, icon: <ListChecks className="w-4 h-4" /> },
          documents: { title: "Documents", type: "documents" as const, content: DocumentsTab, icon: <SquaresFour className="w-4 h-4" /> },
          analytics: { title: "Statistics", type: "analytics" as const, content: AnalyticsTab, icon: <SquaresFour className="w-4 h-4" /> },
        };
        const startupTab = startupTabs[defaultView] ?? startupTabs.queue;

        addTab({
          title: startupTab.title,
          icon: startupTab.icon,
          type: startupTab.type,
          content: startupTab.content,
          closable: true,
        }, undefined, "bootstrap");
      }
      } finally {
        useTabsStore.getState().finalizeNavigationBootstrap();
      }
    };

    void initTabs();

    // Warm the common tab chunks shortly after mount (and once the backend gate
    // clears, whichever comes first). JS chunks are static frontend assets and
    // do not depend on the backend, so waiting for a cold IPC probe leaves
    // early toolbar clicks racing the WebView cold-start fetch-stall window.
    const prefetchTimer = window.setTimeout(() => {
      prefetchCommonTabs();
    }, 200);
    void whenBackendReady().then(() => {
      prefetchCommonTabs();
    });
    return () => {
      window.clearTimeout(prefetchTimer);
    };
  }, []);

  useEffect(() => {
    return afterLocalStartupReady(() => {
      void runAutoPostponeSession();
    });
  }, []);

  // Background update check on startup (desktop only). Each version is shown to the
  // user at most once: the moment we surface the toast we mark the version
  // seen via setSkippedVersion(), so checkForUpdates(false) suppresses it on
  // every subsequent boot for that version. A genuinely new version notifies
  // once. Manual "Check for Updates" in Settings (force=true) still works.
  useEffect(() => {
    if (!isTauri()) return;
    return afterLocalStartupReady(() => {
      if (startupUpdateChecked) return;
      startupUpdateChecked = true;
      checkForUpdates(false)
        .then((update) => {
          if (!update) return;
          // Mark this version seen so we never re-nag about it. The user can
          // still check manually from Settings at any time.
          setSkippedVersion(update.latestVersion);
          void emitFeedback("update.available", { latestVersion: update.latestVersion }, {
            toast: {
              type: ToastType.Info,
              title: t("mainLayout.updateAvailable"),
              message: t("mainLayout.updateReady", { version: update.latestVersion.replace(/^v/, "") }),
              duration: 15000,
              action: {
                label: t("mainLayout.view"),
                onClick: () => openTabByType("settings"),
              },
            },
          });
        })
        .catch((err) => {
          console.warn("[MainLayout] startup update check failed:", err);
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Surface one-shot startup notices from the Rust backend (desktop only).
  // The reliable path is polling `consume_startup_notice` on boot, because the
  // webview may not be listening yet when the backend emits its event during
  // the setup hook. We also listen to the live `database-recovered` event as a
  // belt-and-suspenders for cases where the notice is generated after boot.
  useEffect(() => {
    if (!isTauri()) {
      // No startup notices in the web/PWA build. Unblock the tour gate so
      // the auto-open hook can proceed.
      setStartupNoticePending(false);
      setStartupNoticeSettled(true);
      return;
    }

    const showDatabaseRecoveredToast = () => {
      void emitFeedback("db.recovered-after-quarantine", {}, {
        toast: {
          type: ToastType.Error,
          title: t("mainLayout.databaseReset"),
          message: t("mainLayout.databaseResetDesc"),
          duration: 0, // persistent until dismissed
          action: {
            label: t("mainLayout.openSettings"),
            onClick: () => openTabByType("settings"),
          },
        },
      });
    };

    const showAutoBackupToast = (backupPath: string) => {
      void emitFeedback("backup.auto-backup-found", { backupPath }, {
        toast: {
          type: ToastType.Success,
          title: t("mainLayout.autoBackupFound"),
          message: t("mainLayout.autoBackupFoundDesc"),
          duration: 0,
          action: {
            label: t("mainLayout.restore"),
            onClick: async () => {
              try {
                toast.info(t("mainLayout.restoringBackup"), t("mainLayout.restoringBackupDesc"));
                await invokeCommand("restore_local_db_backup", { backupPath });

                const { relaunch } = await import("@tauri-apps/plugin-process");
                await relaunch();
              } catch (err) {
                console.error("[MainLayout] Failed to restore auto-backup:", err);
                toast.error(t("mainLayout.restoreFailed"), err instanceof Error ? err.message : String(err));
              }
            },
          },
        },
      });
    };

    const showDatabaseIntegrityToast = (artifacts: string[]) => {
      const names = artifacts.map((path) => path.split(/[\\/]/).pop() || path).join(", ");
      toast.warning(
        "Database sync conflict files found",
        `External file sync may corrupt SQLite. Preserved files: ${names}`,
        { duration: 0, action: { label: t("mainLayout.openSettings"), onClick: () => openTabByType("settings") } },
      );
    };

    // One-time Incrementum → Plethora data migration offer (task 3.1). The
    // consent dialog must be localized, so the backend only arms a pending
    // marker and defers to this frontend prompt. useModal (NOT window.confirm
    // — the desktop WebView suppresses native dialogs).
    const showLegacyDataOffer = (legacyPath: string) => {
      void modal
        .confirm(
          `${t("mainLayout.legacyDataPrompt")}\n\n${t("mainLayout.legacyDataLegacyKept")}`,
          t("mainLayout.legacyDataTitle"),
          {
            confirmText: t("mainLayout.legacyDataMigrate"),
            cancelText: t("mainLayout.legacyDataDecline"),
          }
        )
        .then((consent) => {
          if (!consent) {
            invokeCommand("decline_legacy_data_migration").catch((err) =>
              console.warn("[MainLayout] failed to decline legacy migration:", err)
            );
            setStartupNoticePending(false);
            return;
          }
          toast.info(t("mainLayout.legacyDataMigrating"), t("mainLayout.legacyDataMigratingDesc"));
          invokeCommand<{ copied_files: number }>("migrate_legacy_data")
            .then(async () => {
              const { relaunch } = await import("@tauri-apps/plugin-process");
              await relaunch();
            })
            .catch((err) => {
              console.error("[MainLayout] legacy data migration failed:", err);
              toast.error(t("mainLayout.legacyDataFailed"), err instanceof Error ? err.message : String(err));
              setStartupNoticePending(false);
            });
        });
    };

    const showLegacyDataMigratedToast = (legacyPath: string, backupDb: string | null) => {
      void emitFeedback("migration.legacy-data-migrated", { legacyPath }, {
        toast: {
          type: ToastType.Success,
          title: t("mainLayout.legacyDataMigrated"),
          message: backupDb
            ? t("mainLayout.legacyDataMigratedDescBackup", {
                path: legacyPath,
                backup: backupDb.split(/[\\/]/).pop() || backupDb,
              })
            : t("mainLayout.legacyDataMigratedDesc", { path: legacyPath }),
          duration: 0,
          action: {
            label: t("mainLayout.openSettings"),
            onClick: () => openTabByType("settings"),
          },
        },
      });
    };

    // 1) Pull any pending notice that was generated before the webview booted.
    invokeCommand<StartupNotice | null>("consume_startup_notice")
      .then((notice) => {
        // Whether or not a notice was returned, the poll has now settled and
        // the tour auto-open gate can make its decision. A non-null notice
        // leaves `startupNoticePending` true so the tour yields to it.
        if (notice) {
          setStartupNoticePending(true);
          if (notice === "DatabaseRecoveredAfterQuarantine") {
            showDatabaseRecoveredToast();
          } else if (typeof notice === "object") {
            if ("DatabaseRecoveredAfterQuarantine" in notice) {
              showDatabaseRecoveredToast();
            } else if ("AutoBackupFound" in notice) {
              const backupPath = notice.AutoBackupFound.backup_path;
              showAutoBackupToast(backupPath);
            } else if ("DatabaseIntegrityWarning" in notice) {
              showDatabaseIntegrityToast(notice.DatabaseIntegrityWarning.artifacts);
            } else if ("LegacyDataAvailable" in notice) {
              showLegacyDataOffer(notice.LegacyDataAvailable.legacy_path);
            } else if ("LegacyDataMigrated" in notice) {
              showLegacyDataMigratedToast(
                notice.LegacyDataMigrated.legacy_path,
                notice.LegacyDataMigrated.backup_db
              );
              setStartupNoticePending(false);
            }
          }
        } else {
          setStartupNoticePending(false);
        }
        setStartupNoticeSettled(true);
      })
      .catch((err) => {
        console.warn("[MainLayout] failed to read startup notice:", err);
        // On error, treat as settled with no pending notice — the tour
        // shouldn't be blocked indefinitely by a transient backend hiccup.
        setStartupNoticePending(false);
        setStartupNoticeSettled(true);
      });

    // 2) Also listen for the live event in case recovery happens after boot.
    let unlisten: (() => void) | null = null;
    listen("database-recovered", () => {
      showDatabaseRecoveredToast();
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch((err) => {
        console.warn("[MainLayout] failed to listen for database-recovered:", err);
      });

    return () => {
      try {
        unlisten?.();
      } catch {
        /* ignore */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle native Android/iOS and PWA share targets
  useShareTarget();
  useExternalOpen();
  useWebviewRecovery();
  useLifecycleCheckpoint();

  // Auto-save session on background/close
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        useTabsStore.getState().saveTabs();
      }
    };
    const handleBeforeUnload = () => {
      useTabsStore.getState().saveTabs();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  const resolveUrl = (inputUrl: string) => {
    if (!inputUrl.trim()) return "";
    if (inputUrl.startsWith("http://") || inputUrl.startsWith("https://")) {
      return inputUrl;
    }
    if (inputUrl.includes(" ")) {
      return `https://www.google.com/search?q=${encodeURIComponent(inputUrl)}`;
    }
    return `https://${inputUrl}`;
  };

  const openWebUrl = (inputUrl: string, newTab: boolean) => {
    const formatted = resolveUrl(inputUrl);
    if (!formatted) return;

    if (!newTab && activePaneTabId) {
      const activeTab = tabs.find((tab) => tab.id === activePaneTabId);
      if (activeTab?.type === "web-browser") {
        updateTab(activeTab.id, {
          data: { ...activeTab.data, initialUrl: formatted },
        });
        return;
      }
    }

    addTab({
      title: "Web Browser",
      icon: <Desktop className="w-4 h-4" />,
      type: "web-browser",
      content: WebBrowserTab,
      closable: true,
      data: { initialUrl: formatted },
    });
  };

  const openTabByType = useCallback((requestedType: TabType, forceQueueList = false) => {
    // §3.2: deep-links to platform-hidden tabs land on the nearest available
    // surface, never a broken destination. No-op on desktop/Android/web.
    const type = resolveNearestAvailableTabType(requestedType);
    if (type === "dashboard") {
      addTab(createCanonicalTab("dashboard"));
      return;
    }
    const tabConfig: Record<string, { title: string; content: React.ComponentType; closable: boolean }> = {
      documents: { title: "Documents", content: DocumentsTab, closable: true },
      queue: { title: "Queue", content: QueueTab, closable: true },
      "queue-scroll": { title: "Scroll Mode", content: QueueScrollPage, closable: true },
      review: { title: "Review", content: ReviewTab, closable: true },
      analytics: { title: "Statistics", content: AnalyticsTab, closable: true },
      settings: { title: "Settings", content: SettingsTab, closable: true },
      rss: { title: "RSS", content: RssTab, closable: true },
      newsletter: { title: "Newsletters", content: NewsletterDirectoryTab, closable: true },
      podcast: { title: "Podcasts", content: PodcastTab, closable: true },
      audiobook: { title: "Audiobooks", content: AudiobooksTab, closable: true },
      "knowledge-sphere": { title: "Knowledge Sphere", content: KnowledgeSphereTab, closable: true },
      "knowledge-network": { title: "Knowledge Network", content: KnowledgeNetworkTab, closable: true },
      "doc-qa": { title: "Document Q&A", content: DocumentQATab, closable: true },
      notebooklm: { title: "NotebookLM", content: NotebookLMTab, closable: true },
      "image-registry": { title: "Images", content: ImageRegistryTab, closable: true },
      "import-needs-review": { title: "Import Needs Review", content: ImportNeedsReviewTab, closable: true },
    };
    if (type === "queue" && !forceQueueList) {
      // "Queue" can mean either the list view or Scroll Mode — reactivate
      // whichever was more recently active instead of always the list.
      const { getMostRecentTabOfTypes, findPaneContainingTab, setActiveTab: activateTab } = useTabsStore.getState();
      const recentQueueTab = getMostRecentTabOfTypes(["queue", "queue-scroll"]);
      if (recentQueueTab) {
        const pane = findPaneContainingTab(recentQueueTab.id);
        if (pane) {
          activateTab(pane.id, recentQueueTab.id);
          return;
        }
      }
    }

    const config = tabConfig[type];
    if (!config && type !== "study-plans" && type !== "learning-insights" && type !== "language-learning" && type !== "continue-reading") return;
    addTab(config ? {
      title: config.title,
      // TabBar derives the icon from `type` via getTabIcon(); no emoji needed.
      icon: null,
      type,
      content: config.content,
      closable: config.closable,
    } : createCanonicalTab(type));
  }, [addTab]);

  useEffect(() => {
    const handleNavigate = (e: CustomEvent<string>) => {
      const path = e.detail;
      const cleanPath = path.replace(/^\//, "");
      const tabType = resolveTabType(cleanPath);
      if (tabType) {
        openTabByType(tabType, tabType === "queue" && useDestinationActionStore.getState().pending?.destination === "queue");
      }
    };

    window.addEventListener("navigate" as any, handleNavigate);
    return () => window.removeEventListener("navigate" as any, handleNavigate);
  }, [openTabByType]);

  useEffect(() => {
    const handleOpenFlashcard = () => openTabByType("review");
    window.addEventListener("plethora:open-flashcard", handleOpenFlashcard);
    return () => window.removeEventListener("plethora:open-flashcard", handleOpenFlashcard);
  }, [openTabByType]);

  // Native system tray quick actions (desktop). Consumes any pending action
  // issued during frontend boot and listens for live `tray://action` events.
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    const dispatchTrayAction = (action: string | null | undefined) => {
      if (!active || !action) return;
      switch (action) {
        case "open-queue":
          openTabByType("queue");
          break;
        case "start-review":
          openTabByType("review");
          break;
        case "continue-reading":
          openTabByType("continue-reading");
          break;
        case "import-document":
          requestDestinationAction({ destination: "documents", action: "import" });
          break;
        case "learning-insights":
          openTabByType("learning-insights");
          break;
        case "language-learning":
          openTabByType("language-learning");
          break;
        case "open-settings":
          openTabByType("settings");
          break;
        default:
          break;
      }
    };

    void invokeCommand<string | null>("tray_take_pending_action")
      .then((pending) => dispatchTrayAction(pending))
      .catch(() => {});

    let unlisten: (() => void) | null = null;
    void listen<string>("tray://action", (event) => {
      void invokeCommand<string | null>("tray_take_pending_action").catch(() => null);
      dispatchTrayAction(event.payload);
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, [openTabByType]);

  // Tour ↔ shell navigation. Steps declare `navigateToView: { kind: "event",
  // eventName: "tour-open-tab-<type>" }`; we translate those into real tab
  // switches via the canonical openTabByType helper. The events are
  // tour-namespaced so they don't collide with the app's own.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ tabType: TabType } | undefined>).detail;
      // Detail-less events encode their target in the event name
      // (tour-open-tab-documents etc.), since step definitions use that form.
      const fromName = (e.type as string).replace(/^tour-open-tab-/, "");
      const tabType = detail?.tabType ?? (fromName as TabType);
      if (tabType) openTabByType(tabType);
    };
    const eventNames = [
      "tour-open-tab",
      "tour-open-tab-documents",
      "tour-open-tab-queue",
      "tour-open-tab-review",
      "tour-open-tab-analytics",
      "tour-open-tab-knowledge-sphere",
      "tour-open-tab-settings",
      "tour-open-tab-study-plans",
      "plethora:open-tab",
    ];
    for (const name of eventNames) window.addEventListener(name, handler);
    return () => {
      for (const name of eventNames) window.removeEventListener(name, handler);
    };
  }, [openTabByType]);

  // On-demand tour entry points. The command palette and the Settings →
  // Replay button both dispatch these events; we route them through the
  // imperative tour control. Replay resets progress and leaves
  // launchCount/autoDisplayDisabled untouched (spec).
  useEffect(() => {
    const onReplay = () => tourControlRef.current?.open({ reset: true });
    const onOpen = () => tourControlRef.current?.open();
    window.addEventListener("tour-replay", onReplay);
    window.addEventListener("tour-open", onOpen);
    return () => {
      window.removeEventListener("tour-replay", onReplay);
      window.removeEventListener("tour-open", onOpen);
    };
  }, []);

  // Navigation adapter the tour uses for non-destructive view navigation.
  // The capture/restore pair remembers the first pane's active tab so closing
  // the tour returns the user to where they were, and navigateTo drives the
  // same openTabByType helper used everywhere else.
  const tourAdapter = useMemo<TourNavigationAdapter>(
    () => ({
      captureView: () => {
        const store = useTabsStore.getState();
        const firstPane = store.rootPane.type === "tabs" ? store.rootPane : null;
        return { paneId: firstPane?.id ?? null, tabId: firstPane?.activeTabId ?? null };
      },
      restoreView: (snapshot) => {
        if (!snapshot) return;
        const { paneId, tabId } = snapshot as { paneId: string | null; tabId: string | null };
        if (!paneId || !tabId) return;
        const store = useTabsStore.getState();
        const stillExists = store.tabs.some((tab) => tab.id === tabId);
        if (stillExists) store.setActiveTab(paneId, tabId);
      },
      navigateTo: (target) => {
        if (target.kind === "tab") {
          openTabByType(target.tabType as TabType);
        } else {
          window.dispatchEvent(new CustomEvent(target.eventName));
        }
      },
    }),
    [openTabByType],
  );

  // Auto-open gate. The conditions are: shell rendered (TourHost mounted
  // below), startup-notice channel settled and not pending, we're on the
  // catch-all route (MainLayout only mounts there), no deep link in the
  // hash, and budget available. The hook itself owns the once-per-session
  // flag and the budget increment.
  const isDeepLinkedLaunch = useMemo(() => {
    if (typeof window === "undefined") return false;
    const hash = window.location.hash || "";
    // Anything beyond the bare `#/` we treat as a deep link: opening into a
    // specific document, a review session, etc. The tour must not interrupt.
    return /#\/(?!$)/.test(hash);
  }, []);
  useEffect(() => afterLocalStartupReady(() => setCanAutoOpenTour(true)), []);
  useOnboardingAutoOpen({
    openTour: () => tourControlRef.current?.open(),
    startupNoticePending,
    startupNoticeSettled,
    isCatchAllRoute: true, // MainLayout only mounts on the catch-all route.
    isDeepLinkedLaunch,
    enabled: canAutoOpenTour,
  });

  const vimiumCommands = useMemo<VimiumCommand[]>(() => {
    const cmds: VimiumCommand[] = [
      {
        id: "vimium-open",
        name: "open",
        description: t("toolbar.openUrl"),
        action: (args) => openWebUrl(args.join(" "), false),
        aliases: ["o"],
      },
      {
        id: "vimium-tab",
        name: "tab",
        description: t("toolbar.openUrlNewTab"),
        action: (args) => openWebUrl(args.join(" "), true),
        aliases: ["t"],
      },
      {
        id: "vimium-dashboard",
        name: "dashboard",
        description: t("toolbar.goToDashboard"),
        action: () => openTabByType("dashboard"),
      },
      {
        id: "vimium-tour",
        name: "tour",
        description: t("onboarding.tour.command"),
        action: () => tourControlRef.current?.open({ reset: true }),
        aliases: ["onboarding"],
      },
      {
        id: "vimium-documents",
        name: "documents",
        description: t("toolbar.goToDocuments"),
        action: () => openTabByType("documents"),
      },
      {
        id: "vimium-queue",
        name: "queue",
        description: t("toolbar.goToQueue"),
        action: () => openTabByType("queue"),
      },
      {
        id: "vimium-review",
        name: "review",
        description: t("toolbar.startReviewCmd"),
        action: () => openTabByType("review"),
      },
      {
        id: "vimium-analytics",
        name: "analytics",
        description: t("toolbar.openStats"),
        action: () => openTabByType("analytics"),
      },
      {
        id: "vimium-settings",
        name: "settings",
        description: t("toolbar.openSettings"),
        action: () => openTabByType("settings"),
      },
      {
        id: "vimium-close-tab",
        name: "close-tab",
        description: t("toolbar.closeTab"),
        action: () => {
          if (activePaneTabId) closeTab(activePaneTabId);
        },
        aliases: ["close"],
      },
      {
        id: "vimium-restore-tab",
        name: "restore-tab",
        description: t("toolbar.reopenClosedTab"),
        action: () => reopenLastClosedTab(),
        aliases: ["reopen"],
      },
      {
        id: "vimium-next-tab",
        name: "next-tab",
        description: t("toolbar.switchNextTab"),
        action: () => {
          const pane = getActiveTabPane();
          if (!pane) return;
          const currentIndex = pane.tabIds.findIndex((id) => id === pane.activeTabId);
          const nextIndex = (currentIndex + 1) % pane.tabIds.length;
          if (pane.tabIds[nextIndex]) setActiveTab(pane.id, pane.tabIds[nextIndex]);
        },
      },
      {
        id: "vimium-prev-tab",
        name: "prev-tab",
        description: t("toolbar.switchPrevTab"),
        action: () => {
          const pane = getActiveTabPane();
          if (!pane) return;
          const currentIndex = pane.tabIds.findIndex((id) => id === pane.activeTabId);
          const prevIndex = currentIndex <= 0 ? pane.tabIds.length - 1 : currentIndex - 1;
          if (pane.tabIds[prevIndex]) setActiveTab(pane.id, pane.tabIds[prevIndex]);
        },
        aliases: ["previous-tab"],
      },

      {
        id: "vimium-split",
        name: "split",
        description: t("vimium.cmd.split"),
        action: (args) => {
          const pane = getActiveTabPane();
          if (!pane || !activePaneTabId) return;
          if (args.length > 0) {
            const tabType = resolveTabType(args[0]);
            if (tabType) {
              openTabByType(tabType);
              const newTabs = useTabsStore.getState().tabs;
              const newTab = newTabs[newTabs.length - 1];
              if (newTab) {
                useTabsStore.getState().spawnTabInSplit(pane.id, newTab.id, "horizontal", "after");
              }
            }
          } else {
            useTabsStore.getState().spawnTabInSplit(pane.id, activePaneTabId, "horizontal", "after");
          }
        },
        aliases: ["sp", "spl"],
      },
      {
        id: "vimium-vsplit",
        name: "vsplit",
        description: t("vimium.cmd.vsplit"),
        action: (args) => {
          const pane = getActiveTabPane();
          if (!pane || !activePaneTabId) return;
          if (args.length > 0) {
            const tabType = resolveTabType(args[0]);
            if (tabType) {
              openTabByType(tabType);
              const newTabs = useTabsStore.getState().tabs;
              const newTab = newTabs[newTabs.length - 1];
              if (newTab) {
                useTabsStore.getState().spawnTabInSplit(pane.id, newTab.id, "vertical", "after");
              }
            }
          } else {
            useTabsStore.getState().spawnTabInSplit(pane.id, activePaneTabId, "vertical", "after");
          }
        },
        aliases: ["vsp", "vs"],
      },
      {
        id: "vimium-only",
        name: "only",
        description: t("vimium.cmd.only"),
        action: () => {
          const { rootPane, collapseSplit } = useTabsStore.getState();
          if (rootPane.type !== "split") return;
          // Walk the tree and collapse all splits except the one containing the active pane
          const paneIds = useTabsStore.getState().getTabPaneIds();
          const activePaneId = paneIds[0];
          if (!activePaneId) return;
          // Recursively collapse from the root until only a single tab pane remains
          const collapseAllOthers = (pane: typeof rootPane): void => {
            if (pane.type !== "split") return;
            // Find which child contains the active pane
            const childWithActive = pane.children.find((child) => {
              if (child.id === activePaneId) return true;
              if (child.type === "split") {
                return !!useTabsStore.getState().findPaneById(activePaneId);
              }
              return false;
            });
            const childToRemove = pane.children.find((c) => c !== childWithActive);
            if (childToRemove) {
              collapseSplit(pane.id, childToRemove.id);
            }
            const newRoot = useTabsStore.getState().rootPane;
            if (newRoot.type === "split") collapseAllOthers(newRoot);
          };
          collapseAllOthers(rootPane);
        },
        aliases: ["on"],
      },
      {
        id: "vimium-swap",
        name: "swap",
        description: t("vimium.cmd.swap"),
        action: () => {
          const { rootPane } = useTabsStore.getState();
          if (rootPane.type !== "split" || rootPane.children.length < 2) return;
          // Swap first two children at the root level
          const paneIds = useTabsStore.getState().getTabPaneIds();
          if (paneIds.length < 2) return;
          // Use set to swap children order in the root split
          useTabsStore.setState((state) => {
            if (state.rootPane.type !== "split") return state;
            const children = [...state.rootPane.children];
            if (children.length >= 2) {
              [children[0], children[1]] = [children[1], children[0]];
            }
            return { rootPane: { ...state.rootPane, children } };
          });
          setTimeout(() => useTabsStore.getState().saveTabs(), 0);
        },
        aliases: ["sw"],
      },

      {
        id: "vimium-tabnew",
        name: "tabnew",
        description: t("vimium.cmd.tabnew"),
        action: (args) => {
          if (args.length > 0) {
            const tabType = resolveTabType(args[0]);
            if (tabType) {
              openTabByType(tabType);
            }
          } else {
            openTabByType("dashboard");
          }
        },
        aliases: ["tabn", "tn"],
      },
      {
        id: "vimium-tabclose",
        name: "tabclose",
        description: t("vimium.cmd.tabclose"),
        action: () => {
          if (activePaneTabId) closeTab(activePaneTabId);
        },
        aliases: ["tabc", "tc"],
      },
      {
        id: "vimium-tabonly",
        name: "tabonly",
        description: t("vimium.cmd.tabonly"),
        action: () => {
          if (activePaneTabId) {
            useTabsStore.getState().closeOtherTabs(activePaneTabId);
          }
        },
        aliases: ["tabo", "to"],
      },
      {
        id: "vimium-tabmove",
        name: "tabmove",
        description: t("vimium.cmd.tabmove"),
        action: (args) => {
          const pane = getActiveTabPane();
          if (!pane || !pane.activeTabId) return;
          const currentIdx = pane.tabIds.indexOf(pane.activeTabId);
          if (currentIdx === -1) return;
          let targetIdx: number;
          if (args.length === 0 || args[0] === "") {
            targetIdx = Math.min(currentIdx + 1, pane.tabIds.length - 1);
          } else if (args[0] === "$") {
            targetIdx = pane.tabIds.length - 1;
          } else {
            targetIdx = parseInt(args[0], 10);
            if (isNaN(targetIdx)) return;
            targetIdx = Math.max(0, Math.min(targetIdx, pane.tabIds.length - 1));
          }
          if (targetIdx !== currentIdx) {
            useTabsStore.getState().moveTab(currentIdx, targetIdx, pane.id);
          }
        },
        aliases: ["tabm", "tm"],
      },
      {
        id: "vimium-tabclose-right",
        name: "tabclose-right",
        description: t("vimium.cmd.tabcloseRight"),
        action: () => {
          if (activePaneTabId) {
            useTabsStore.getState().closeTabsToRight(activePaneTabId);
          }
        },
        aliases: ["tcr"],
      },
      {
        id: "vimium-tabreopen",
        name: "tabreopen",
        description: t("vimium.cmd.tabreopen"),
        action: () => reopenLastClosedTab(),
        aliases: ["topen"],
      },

      {
        id: "vimium-edit",
        name: "edit",
        description: t("vimium.cmd.edit"),
        action: (args) => {
          const query = args.join(" ");
          const store = useUIStore.getState();
          store.setCommandPaletteQuery(query);
          store.setCommandPaletteOpen(true);
        },
        aliases: ["e"],
      },
      {
        id: "vimium-bdelete",
        name: "bdelete",
        description: t("vimium.cmd.bdelete"),
        action: (args) => {
          if (args.length > 0) {
            const tabType = resolveTabType(args[0]);
            if (tabType) {
              const tab = useTabsStore.getState().tabs.find((t) => t.type === tabType);
              if (tab) closeTab(tab.id);
            }
          } else if (activePaneTabId) {
            closeTab(activePaneTabId);
          }
        },
        aliases: ["bd", "bclose"],
      },
      {
        id: "vimium-buffers",
        name: "buffers",
        description: t("vimium.cmd.buffers"),
        action: () => {
          // Show tabs via command palette with a special filter
          const store = useUIStore.getState();
          store.setCommandPaletteQuery("");
          store.setCommandPaletteOpen(true);
        },
        aliases: ["ls", "files"],
      },

      {
        id: "vimium-jump",
        name: "jump",
        description: t("vimium.cmd.jump"),
        action: (args) => {
          if (args.length === 0) return;
          const tabType = resolveTabType(args[0]);
          if (tabType) {
            const pane = getActiveTabPane();
            if (pane) {
              const existingTab = useTabsStore.getState().tabs.find((t) => t.type === tabType);
              if (existingTab && pane.tabIds.includes(existingTab.id)) {
                setActiveTab(pane.id, existingTab.id);
                return;
              }
            }
            openTabByType(tabType);
          }
        },
        aliases: ["j", "cd"],
      },
      {
        id: "vimium-recent",
        name: "recent",
        description: t("vimium.cmd.recent"),
        action: (args) => {
          if (args.length > 0) {
            // Open command palette with recent filter
            const store = useUIStore.getState();
            store.setCommandPaletteQuery("");
            store.setCommandPaletteOpen(true);
          } else {
            const store = useUIStore.getState();
            store.setCommandPaletteQuery("");
            store.setCommandPaletteOpen(true);
          }
        },
        aliases: ["r", "history"],
      },
      {
        id: "vimium-focus",
        name: "focus",
        description: t("vimium.cmd.focus"),
        action: (args) => {
          const paneIds = useTabsStore.getState().getTabPaneIds();
          if (paneIds.length <= 1) return;
          const currentPaneId = paneIds[0];

          if (args.length > 0) {
            const dir = args[0].toLowerCase();
            const rootPane = useTabsStore.getState().rootPane;
            if (rootPane.type !== "split") return;
            // Find current pane index and navigate directionally
            const currentIdx = rootPane.children.findIndex((c) => c.id === currentPaneId);
            if (currentIdx === -1) return;
            let targetIdx = -1;
            if ((dir === "right" || dir === "down") && currentIdx < rootPane.children.length - 1) {
              targetIdx = currentIdx + 1;
            } else if ((dir === "left" || dir === "up") && currentIdx > 0) {
              targetIdx = currentIdx - 1;
            }
            if (targetIdx >= 0 && rootPane.children[targetIdx]?.type === "tabs") {
              const targetPane = rootPane.children[targetIdx] as import("../../stores/tabsStore").TabPane;
              if (targetPane.activeTabId) {
                setActiveTab(targetPane.id, targetPane.activeTabId);
              }
            }
          } else {
            // Cycle to next pane
            const rootPane = useTabsStore.getState().rootPane;
            if (rootPane.type !== "split") return;
            const currentIdx = rootPane.children.findIndex((c) => c.id === currentPaneId);
            const nextIdx = (currentIdx + 1) % rootPane.children.length;
            const nextPane = rootPane.children[nextIdx];
            if (nextPane?.type === "tabs" && nextPane.activeTabId) {
              setActiveTab(nextPane.id, nextPane.activeTabId);
            }
          }
        },
        aliases: ["fo"],
      },
      {
        id: "vimium-zen",
        name: "zen",
        description: t("vimium.cmd.zen"),
        action: () => {
          const el = document.querySelector(".app-shell");
          if (!el) return;
          el.toggleAttribute("data-zen");
        },
        aliases: ["z"],
      },

      {
        id: "vimium-qall",
        name: "qall",
        description: t("vimium.cmd.qall"),
        action: () => {
          useTabsStore.getState().closeAllTabs();
          openTabByType("dashboard");
        },
        aliases: ["qa", "q"],
      },
      {
        id: "vimium-wqall",
        name: "wqall",
        description: t("vimium.cmd.wqall"),
        action: () => {
          useTabsStore.getState().saveTabs();
          useTabsStore.getState().closeAllTabs();
          openTabByType("dashboard");
        },
        aliases: ["wqa", "xall", "xa"],
      },
      {
        id: "vimium-reload",
        name: "reload",
        description: t("vimium.cmd.reload"),
        action: () => window.location.reload(),
        aliases: ["rld"],
      },
      {
        id: "vimium-theme",
        name: "theme",
        description: t("vimium.cmd.theme"),
        action: (args) => {
          const settings = useSettingsStore.getState().settings;
          if (args.length > 0) {
            const val = args[0].toLowerCase();
            if (val === "light" || val === "dark" || val === "system") {
              useSettingsStore.getState().updateSettingsCategory("appearance", { theme: val });
            }
          } else {
            const next = settings.appearance.theme === "dark" ? "light" : "dark";
            useSettingsStore.getState().updateSettingsCategory("appearance", { theme: next });
          }
        },
        aliases: ["th"],
      },
      // --- Capture commands (extract / flashcard / highlight) ---
      {
        id: "vimium-extract",
        name: "extract",
        description: "Create an instant extract from the current selection",
        action: () => { window.dispatchEvent(new CustomEvent("vimium:extract")); },
        aliases: ["ex"],
        requiresSelection: true,
      },
      {
        id: "vimium-extract-dialog",
        name: "extract-dialog",
        description: "Open the extract dialog for the current selection",
        action: () => { window.dispatchEvent(new CustomEvent("vimium:extract-dialog")); },
        aliases: ["exd"],
        requiresSelection: true,
      },
      {
        id: "vimium-flashcard",
        name: "flashcard",
        description: "Create a flashcard from the current selection (default type)",
        action: () => { window.dispatchEvent(new CustomEvent("vimium:flashcard")); },
        aliases: ["fc"],
        requiresSelection: true,
      },
      {
        id: "vimium-cloze",
        name: "cloze",
        description: "Create a cloze flashcard from the current selection",
        action: () => { window.dispatchEvent(new CustomEvent("vimium:flashcard", { detail: { cardType: "cloze" } })); },
        aliases: ["cl"],
        requiresSelection: true,
        cardType: "cloze",
      },
      {
        id: "vimium-qa",
        name: "qa",
        description: "Create a Q&A flashcard from the current selection",
        action: () => { window.dispatchEvent(new CustomEvent("vimium:flashcard", { detail: { cardType: "qa" } })); },
        requiresSelection: true,
        cardType: "qa",
      },
      {
        id: "vimium-mchoice",
        name: "mchoice",
        description: "Create a multiple-choice flashcard from the current selection",
        action: () => { window.dispatchEvent(new CustomEvent("vimium:flashcard", { detail: { cardType: "multiple-choice" } })); },
        aliases: ["mc"],
        requiresSelection: true,
        cardType: "multiple-choice",
      },
      {
        id: "vimium-extract2card",
        name: "extract2card",
        description: "Extract the selection then generate flashcards from it",
        action: () => { window.dispatchEvent(new CustomEvent("vimium:extract2card")); },
        aliases: ["e2c"],
        requiresSelection: true,
      },
      {
        id: "vimium-highlight",
        name: "highlight",
        description: "Highlight the current selection (optionally with a named color)",
        action: (args) => { window.dispatchEvent(new CustomEvent("vimium:highlight", { detail: { color: args[0] } })); },
        aliases: ["hl"],
        requiresSelection: true,
      },
      {
        id: "vimium-deck",
        name: "deck",
        description: "Set the deck tag for the next created flashcard (usage: :deck <name>)",
        action: (args) => {
          const tag = args.join(" ").trim();
          if (tag) {
            useVimModeStore.getState().setNextDeckTag(tag);
          }
        },
      },
    ];
    return cmds;
  }, [addTab, openWebUrl, activePaneTabId, closeTab, reopenLastClosedTab, setActiveTab]);

  const vimiumActions = useMemo(() => ({
    goBack: () => window.history.back(),
    goForward: () => window.history.forward(),
    reload: () => window.location.reload(),
    openUrl: openWebUrl,
    nextTab: () => {
      // Find first tab pane and cycle through its tabs
      const paneIds = useTabsStore.getState().getTabPaneIds();
      if (paneIds.length === 0) return;
      const firstPane = useTabsStore.getState().findPaneById(paneIds[0]);
      if (firstPane && firstPane.type === "tabs") {
        const currentIndex = firstPane.tabIds.findIndex((id) => id === firstPane.activeTabId);
        const nextIndex = (currentIndex + 1) % firstPane.tabIds.length;
        if (firstPane.tabIds[nextIndex]) {
          setActiveTab(firstPane.id, firstPane.tabIds[nextIndex]);
        }
      }
    },
    previousTab: () => {
      // Find first tab pane and cycle through its tabs
      const paneIds = useTabsStore.getState().getTabPaneIds();
      if (paneIds.length === 0) return;
      const firstPane = useTabsStore.getState().findPaneById(paneIds[0]);
      if (firstPane && firstPane.type === "tabs") {
        const currentIndex = firstPane.tabIds.findIndex((id) => id === firstPane.activeTabId);
        const prevIndex = currentIndex <= 0 ? firstPane.tabIds.length - 1 : currentIndex - 1;
        if (firstPane.tabIds[prevIndex]) {
          setActiveTab(firstPane.id, firstPane.tabIds[prevIndex]);
        }
      }
    },
    firstTab: () => {
      // Find first tab pane and select its first tab
      const paneIds = useTabsStore.getState().getTabPaneIds();
      if (paneIds.length === 0) return;
      const firstPane = useTabsStore.getState().findPaneById(paneIds[0]);
      if (firstPane && firstPane.type === "tabs" && firstPane.tabIds.length > 0) {
        setActiveTab(firstPane.id, firstPane.tabIds[0]);
      }
    },
    lastTab: () => {
      // Find first tab pane and select its last tab
      const paneIds = useTabsStore.getState().getTabPaneIds();
      if (paneIds.length === 0) return;
      const firstPane = useTabsStore.getState().findPaneById(paneIds[0]);
      if (firstPane && firstPane.type === "tabs" && firstPane.tabIds.length > 0) {
        setActiveTab(firstPane.id, firstPane.tabIds[firstPane.tabIds.length - 1]);
      }
    },
    closeTab: () => {
      if (activePaneTabId) closeTab(activePaneTabId);
    },
    restoreTab: () => reopenLastClosedTab(),
  }), [activePaneTabId, closeTab, reopenLastClosedTab, setActiveTab]);

  const renderLayout = () => {
    // Toolbar on the left
    if (toolbarPosition === "left") {
      return (
        <AppShellRoot className="w-full">
          <div className="flex w-full h-full min-h-0 overflow-hidden">
            {/* Toolbar - Left side - Hidden on mobile */}
            {!isMobile && (
              <div className="flex-shrink-0 hidden md:block h-full">
                <Suspense fallback={null}>
                  <Toolbar position="left" />
                </Suspense>
              </div>
            )}

            {/* Tabbed Interface - takes remaining space */}
            <div className="flex-1 min-w-0 h-full" data-vimium-scroll>
              <Tabs />
            </div>

            {/* Global Command Center */}
            <Suspense fallback={null}>
              <CommandCenter />
            </Suspense>
          </div>
        </AppShellRoot>
      );
    }

    // Toolbar on the right
    if (toolbarPosition === "right") {
      return (
        <AppShellRoot className="w-full">
          <div className="flex w-full h-full min-h-0 overflow-hidden">
            {/* Tabbed Interface - takes remaining space */}
            <div className="flex-1 min-w-0 h-full" data-vimium-scroll>
              <Tabs />
            </div>

            {/* Toolbar - Right side - Hidden on mobile */}
            {!isMobile && (
              <div className="flex-shrink-0 hidden md:block h-full">
                <Suspense fallback={null}>
                  <Toolbar position="right" />
                </Suspense>
              </div>
            )}

            {/* Global Command Center */}
            <Suspense fallback={null}>
              <CommandCenter />
            </Suspense>
          </div>
        </AppShellRoot>
      );
    }

    // Default: Toolbar on top
    return (
      <AppShellRoot className="flex-col flex-1">
        <div className="flex flex-1 min-h-0 flex-col">
          {/* Toolbar - Fixed at top - Hidden on mobile */}
          {!isMobile && (
            <div className="flex-shrink-0 hidden md:block">
              <Suspense fallback={null}>
                <Toolbar position="top" />
              </Suspense>
            </div>
          )}

          {/* Tabbed Interface - Below toolbar - must grow to fill remaining height */}
          <div className="flex-1 min-h-0 h-full" data-vimium-scroll>
            <Tabs />
          </div>

          {/* Global Command Center */}
          <Suspense fallback={null}>
            <CommandCenter />
          </Suspense>
        </div>
      </AppShellRoot>
    );
  };

  return (
    <MobileLayoutWrapper>
      <VimiumNavigationProvider
        enabled={vimiumEnabled}
        commands={vimiumCommands}
        actions={vimiumActions}
      >
        <GuidedSessionHost />
        {renderLayout()}
        <Suspense fallback={null}>
          <KeyboardShortcutsHelp
            isOpen={isShortcutsHelpOpen}
            onClose={() => setIsShortcutsHelpOpen(false)}
          />
          <PasteExtractDialog
            isOpen={useUIStore((s) => s.pasteExtractDialogOpen)}
            onClose={() => useUIStore.getState().setPasteExtractDialogOpen(false)}
          />
          <TwitterImportDialog
            isOpen={useUIStore((s) => s.twitterImportDialogOpen)}
            onClose={() => useUIStore.getState().setTwitterImportDialogOpen(false)}
          />
          <ImageSaveOverlay />
          <OcclusionComposerHost />
          <AppleIntelligenceHost />
          <LibraryAskHost />
          <CaptureImportDialog />
          <ActiveRecording />
          <RecordingStatusStrip />
          <WorkspaceSwitcher isOpen={isWorkspaceSwitcherOpen} onClose={() => setIsWorkspaceSwitcherOpen(false)} />
          <PaywallModal />
          <TourHost tourControlRef={tourControlRef} adapter={tourAdapter} />
        </Suspense>
        <MarketingCaptureHost />
      </VimiumNavigationProvider>
    </MobileLayoutWrapper>
  );
}
