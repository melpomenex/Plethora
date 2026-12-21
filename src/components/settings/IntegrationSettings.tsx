import { useState, useEffect, useRef, lazy, Suspense, type KeyboardEvent, type ComponentType } from "react";
import { useModal } from "../common/Modal";
import {
  ArrowsClockwise,
  BookOpen,
  Brain,
  Check,
  Download,
  FolderOpen,
  Globe,
  HardDrives,
  Heartbeat,
  Info,
  Key,
  Plug,
  Queue,
  Scissors,
  Sparkle,
  Trash,

  Upload,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { SponsorBlockSettingsPanel } from "./SponsorBlockSettings";
import { NumericInput } from "../common";
import { YouTubePlaylistManager } from "../media/YouTubePlaylistManager";
import { NotebookLMWorkspace } from "./NotebookLMWorkspace";
import {
  getIntegrationSettings,
  updateObsidianConfig,
  updateAnkiConfig,
  testAnkiConnection,
  getAnkiDecks,
  getAnkiModels,
  syncFlashcardsToAnki,
  syncToObsidian,
  syncFromObsidian,
  migrateObsidianVaultIds,
  startBrowserSyncServer,
  stopBrowserSyncServer,
  getBrowserSyncServerStatus,
  getBrowserSyncConfig,
  setBrowserSyncConfig,
  type ObsidianConfig,
  type AnkiConfig,
} from "../../api/integrations";
import { openFolderPicker, isTauri } from "../../lib/tauri";
import { useI18n } from "../../lib/i18n";
import { SettingsSearchTarget } from "./search/SettingsSearchNavigation";
import { useToast } from "../common/Toast";
import { usePlatformCapability } from "../../hooks/usePlatformCapability";

const HealthWearablesSettings = lazy(() => import("./HealthWearablesSettings").then((module) => ({
  default: module.HealthWearablesSettings,
})));

type IntegrationType =
  | "obsidian"
  | "anki"
  | "extension"
  | "notebooklm"
  | "youtube"
  | "sponsorblock"
  | "health";


export function IntegrationSettings() {
  const { t } = useI18n();
  const [settings, setSettings] = useState(getIntegrationSettings());
  const [activeTab, setActiveTab] = useState<IntegrationType>("obsidian");

  // §2.4 / §2.5: browser-extension sync server and the NotebookLM CLI
  // workspace are desktop-only mechanics (localhost socket / external
  // `notebooklm-py` CLI). Their tabs are hidden on mobile via the platform
  // capability registry; visibility only — no logic changes.
  const extensionServerAvailable = usePlatformCapability("browser_extension_server").available;
  const notebooklmAvailable = usePlatformCapability("notebooklm_cli").available;

  const modal = useModal();

  // Obsidian state
  const [obsidianVault, setObsidianVault] = useState("");
  const [obsidianNotes, setObsidianNotes] = useState("Plethora");
  const [obsidianAttachments, setObsidianAttachments] = useState("Plethora Assets");
  const [obsidianDataview, setObsidianDataview] = useState("");

  // Anki state
  const [ankiUrl, setAnkiUrl] = useState("http://localhost:8765");
  const [ankiDeck, setAnkiDeck] = useState("Plethora");
  const [ankiModel, setAnkiModel] = useState("Basic");
  const [ankiConnected, setAnkiConnected] = useState(false);
  const [ankiDecks, setAnkiDecks] = useState<string[]>([]);
  const [ankiModels, setAnkiModels] = useState<string[]>([]);

  // Extension state
  const [extensionPort, setExtensionPort] = useState(8766);
  const [extensionAutoStart, setExtensionAutoStart] = useState(false);
  const [extensionStatus, setExtensionStatus] = useState<{
    running: boolean;
    port: number;
    connections: number;
  }>({ running: false, port: 8766, connections: 0 });

  // Operation status
  const [isOperating, setIsOperating] = useState(false);
  const [operationResult, setOperationResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    const loaded = getIntegrationSettings();
    setSettings(loaded);

    if (loaded.obsidian) {
      setObsidianVault(loaded.obsidian.vaultPath);
      setObsidianNotes(loaded.obsidian.notesFolder);
      setObsidianAttachments(loaded.obsidian.attachmentsFolder);
      setObsidianDataview(loaded.obsidian.dataviewFolder || "");
    }

    if (loaded.anki) {
      setAnkiUrl(loaded.anki.url);
      setAnkiDeck(loaded.anki.deckName);
      setAnkiModel(loaded.anki.modelName);
    }

    setExtensionPort(loaded.extensionPort);
  }, []);

  useEffect(() => {
    const loadBrowserSyncConfig = async () => {
      try {
        const config = await getBrowserSyncConfig();
        setExtensionPort(config.port);
        setExtensionAutoStart(config.autoStart);
      } catch {
        // Ignore errors
      }
    };
    loadBrowserSyncConfig();
  }, []);

  useEffect(() => {
    loadExtensionStatus();
    const interval = setInterval(loadExtensionStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadExtensionStatus = async () => {
    try {
      const status = await getBrowserSyncServerStatus(extensionPort);
      setExtensionStatus(status);
    } catch {
      // Ignore errors
    }
  };

  const buildObsidianConfig = (): ObsidianConfig => ({
      vaultPath: obsidianVault,
      notesFolder: obsidianNotes || "Plethora",
      attachmentsFolder: obsidianAttachments || "Plethora Assets",
      dataviewFolder: obsidianDataview || undefined,
  });

  const handleSaveObsidian = () => {
    const config: ObsidianConfig = {
      vaultPath: obsidianVault,
      notesFolder: obsidianNotes,
      attachmentsFolder: obsidianAttachments,
      dataviewFolder: obsidianDataview || undefined,
    };
    updateObsidianConfig(config);
    showResult(true, t("integrations.obsidianConfigurationSaved"));
  };

  // Test Anki connection
  const handleTestAnki = async () => {
    setIsOperating(true);
    try {
      const connected = await testAnkiConnection(ankiUrl);
      setAnkiConnected(connected);

      if (connected) {
        const [decks, models] = await Promise.all([
          getAnkiDecks(ankiUrl),
          getAnkiModels(ankiUrl),
        ]);
        setAnkiDecks(decks);
        setAnkiModels(models);
        showResult(true, t("integrations.connectedToAnki"));
      } else {
        showResult(false, t("integrations.failedConnectToAnki"));
      }
    } catch {
      setAnkiConnected(false);
      showResult(false, t("integrations.failedTestAnkiConnection"));
    } finally {
      setIsOperating(false);
    }
  };

  const handleSaveAnki = () => {
    const config: AnkiConfig = {
      url: ankiUrl,
      deckName: ankiDeck,
      modelName: ankiModel,
    };
    updateAnkiConfig(config);
    showResult(true, t("integrations.ankiConfigurationSaved"));
  };

  // Toggle extension server
  const handleToggleExtension = async () => {
    setIsOperating(true);
    try {
      if (extensionStatus.running) {
        await stopBrowserSyncServer();
        showResult(true, t("integrations.extensionServerStopped"));
      } else {
        await startBrowserSyncServer(extensionPort);
        showResult(true, t("integrations.extensionServerStarted"));
      }
      loadExtensionStatus();
    } catch {
      showResult(false, t("integrations.failedToggleExtensionServer"));
    } finally {
      setIsOperating(false);
    }
  };

  const handleExtensionConfigChange = async (port?: number, autoStart?: boolean) => {
    try {
      await setBrowserSyncConfig({
        host: "127.0.0.1",
        port: port ?? extensionPort,
        autoStart: autoStart ?? extensionAutoStart,
      });
      if (autoStart !== undefined) {
        setExtensionAutoStart(autoStart);
      }
    } catch {
      // Ignore errors
    }
  };

  const showResult = (success: boolean, message: string) => {
    setOperationResult({ success, message });
    setTimeout(() => setOperationResult(null), 3000);
  };

  const tabRefs = useRef<Partial<Record<IntegrationType, HTMLButtonElement | null>>>({});

  const integrationGroups: Array<{
    id: string;
    items: Array<{
      id: IntegrationType;
      label: string;
      icon: ComponentType<{ className?: string }>;
      visible?: boolean;
    }>;
  }> = [
    {
      id: "knowledge",
      items: [
        { id: "obsidian", label: t("integrations.obsidian"), icon: BookOpen },
        { id: "anki", label: t("integrations.anki"), icon: Brain },
        { id: "notebooklm", label: t("integrations.notebooklm"), icon: Sparkle, visible: notebooklmAvailable },
      ],
    },
    {
      id: "media",
      items: [
        { id: "youtube", label: t("integrations.youtubePlaylists"), icon: Queue },
        { id: "sponsorblock", label: t("integrations.sponsorBlock"), icon: Scissors },
      ],
    },
    {
      id: "health",
      items: [{ id: "health", label: t("health.wearables"), icon: Heartbeat, visible: isTauri() }],
    },
    {
      id: "sync",
      items: [
        { id: "extension", label: t("integrations.browserExtension"), icon: Globe, visible: extensionServerAvailable },
      ],
    },
  ];

  const visibleGroups = integrationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.visible !== false),
    }))
    .filter((group) => group.items.length > 0);

  const visibleTabs = visibleGroups.flatMap((group) => group.items);

  const selectTab = (tabId: IntegrationType, focusTab = false) => {
    setActiveTab(tabId);
    const el = tabRefs.current[tabId];
    if (el) {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (focusTab) {
        el.focus();
      }
    }
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (visibleTabs.length === 0) return;
    let nextIndex: number | null = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % visibleTabs.length;
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + visibleTabs.length) % visibleTabs.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = visibleTabs.length - 1;
    }
    if (nextIndex !== null) {
      e.preventDefault();
      selectTab(visibleTabs[nextIndex].id, true);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Plug className="w-6 h-6 text-primary" />
        <h2 className="text-2xl font-bold text-foreground">{t("integrations.title")}</h2>
      </div>

      {/* Search-only reveal resolvers: open the owning tab before its content
          (and the actual target) mounts. They are not focus destinations. */}
      <div className="hidden" aria-hidden="true">
        <SettingsSearchTarget id="integrations.reveal.health" reveal={() => setActiveTab("health")} />
        <SettingsSearchTarget id="integrations.reveal.obsidian" reveal={() => setActiveTab("obsidian")} />
        <SettingsSearchTarget id="integrations.reveal.anki" reveal={() => setActiveTab("anki")} />
        <SettingsSearchTarget id="integrations.reveal.extension" reveal={() => setActiveTab("extension")} />
        <SettingsSearchTarget id="integrations.reveal.youtube" reveal={() => setActiveTab("youtube")} />
        <SettingsSearchTarget id="integrations.reveal.notebooklm" reveal={() => setActiveTab("notebooklm")} />
      </div>

      {/* Master-detail layout: vertical navigation list on desktop, scrollable single-row tablist on narrow viewports */}
      <div className="flex flex-col md:flex-row gap-6 items-start">
        <div
          role="tablist"
          aria-label={t("integrations.title")}
          className="w-full md:w-60 md:shrink-0 flex flex-row md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-2 md:pb-2 md:p-2 border-b border-border md:bg-card md:border md:rounded-xl"
        >
          {visibleGroups.map((group, groupIndex) => (
            <div
              key={group.id}
              className={`flex flex-row md:flex-col gap-1 shrink-0 md:shrink md:w-full ${
                groupIndex > 0 ? "md:border-t md:border-border/60 md:pt-1.5 md:mt-1" : ""
              }`}
            >
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const flatIndex = visibleTabs.findIndex((tItem) => tItem.id === item.id);
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      tabRefs.current[item.id] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`integration-tab-${item.id}`}
                    aria-selected={isActive}
                    tabIndex={isActive ? 0 : -1}
                    title={item.label}
                    onClick={() => selectTab(item.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, flatIndex)}
                    className={`relative flex-none md:w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-lg text-sm whitespace-nowrap text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      isActive
                        ? "bg-primary/12 text-primary font-medium after:content-[''] after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-primary after:rounded-full md:after:left-0 md:after:right-auto md:after:top-2 md:after:bottom-2 md:after:w-[3px] md:after:h-auto"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-primary" : ""}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`integration-tab-${activeTab}`}
          className="flex-1 min-w-0 w-full space-y-6"
        >

      {/* Result notification */}
      {operationResult && (
        <div
          className={`p-4 rounded-lg flex items-center gap-2 ${
            operationResult.success
              ? "bg-green-500/10 text-green-500 border border-green-500/20"
              : "bg-destructive/10 text-destructive border border-destructive/20"
          }`}
        >
          {operationResult.success ? (
            <Check className="w-4 h-4" />
          ) : (
            <X className="w-4 h-4" />
          )}
          <span>{operationResult.message}</span>
        </div>
      )}

      {/* Obsidian Settings */}
      {activeTab === "sponsorblock" && (
        <div className="bg-card text-card-foreground border border-border rounded-xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-foreground mb-3">
            {t("integrations.sponsorBlock")}
          </h3>
          <SponsorBlockSettingsPanel />
        </div>
      )}

      {activeTab === "obsidian" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <BookOpen className="w-5 h-5 text-purple-500" />
              <SettingsSearchTarget id="integrations.obsidian" label={t("integrations.obsidianIntegration")}>
<h3 className="text-lg font-semibold text-foreground">{t("integrations.obsidianIntegration")}</h3>
              </SettingsSearchTarget>
            </div>

            <div className="space-y-4">
              {/* Vault path */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  {t("integrations.vaultPath")}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={obsidianVault}
                    onChange={(e) => setObsidianVault(e.target.value)}
                    placeholder="/home/user/Documents/ObsidianVault"
                    className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  <button
                    onClick={async () => {
                      try {
                        const folder = await openFolderPicker({
                          title: t("integrations.selectObsidianVaultFolder"),
                        });
                        if (folder) {
                          setObsidianVault(folder);
                        }
                      } catch (error) {
                        console.error("Failed to open folder picker:", error);
                        showResult(false, t("integrations.failedOpenFolderPicker"));
                      }
                    }}
                    className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:opacity-90 flex items-center gap-2"
                  >
                    <FolderOpen className="w-4 h-4" />
                    {t("integrations.browse")}
                  </button>
                </div>
              </div>

              {/* Notes folder */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  {t("integrations.notesFolder")}
                </label>
                <input
                  type="text"
                  value={obsidianNotes}
                  onChange={(e) => setObsidianNotes(e.target.value)}
                  placeholder="Plethora"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Attachments folder */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  {t("integrations.attachmentsFolder")}
                </label>
                <input
                  type="text"
                  value={obsidianAttachments}
                  onChange={(e) => setObsidianAttachments(e.target.value)}
                  placeholder="Plethora Assets"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Dataview folder */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  {t("integrations.dataviewFolderOptional")}
                </label>
                <input
                  type="text"
                  value={obsidianDataview}
                  onChange={(e) => setObsidianDataview(e.target.value)}
                  placeholder="Dataview"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Save button */}
              <button
                onClick={handleSaveObsidian}
                className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90"
              >
                {t("integrations.saveObsidianConfiguration")}
              </button>
            </div>
          </div>

          {/* One-time vault id migration (opt-in, default off) */}
          <div className="bg-card border border-border rounded-lg p-6">
            <h4 className="font-semibold text-foreground mb-2">
              {t("integrations.migrateVaultIdsTitle")}
            </h4>
            <p className="text-sm text-muted-foreground mb-4">
              {t("integrations.migrateVaultIdsDesc")}
            </p>
            <button
              onClick={async () => {
                const config = buildObsidianConfig();
                if (!config.vaultPath) {
                  showResult(false, t("integrations.migrateVaultIdsNeedVault"));
                  return;
                }
                const confirmed = await modal.confirm(
                  t("integrations.migrateVaultIdsConfirm", {
                    notes: config.notesFolder,
                  }),
                  t("integrations.migrateVaultIdsTitle"),
                  { confirmText: t("integrations.migrateVaultIdsButton") }
                );
                if (!confirmed) {
                  return;
                }
                setIsOperating(true);
                try {
                  const result = await migrateObsidianVaultIds(config);
                  showResult(
                    result.errors.length === 0,
                    t("integrations.migrateVaultIdsResult", {
                      rewritten: result.filesRewritten,
                      scanned: result.filesScanned,
                    }) + (result.errors.length ? ` (${result.errors.length} errors, see logs)` : "")
                  );
                  if (result.errors.length) {
                    console.warn("[migrateVaultIds]", result.errors);
                  }
                } catch (error) {
                  console.error("Vault id migration failed:", error);
                  showResult(false, t("integrations.migrateVaultIdsFailed"));
                } finally {
                  setIsOperating(false);
                }
              }}
              disabled={isOperating}
              className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:opacity-90 disabled:opacity-50"
            >
              {t("integrations.migrateVaultIdsButton")}
            </button>
          </div>

          {/* AI Conversation Export Info */}
          <div className="bg-card border border-border rounded-lg p-6">
            <h4 className="font-semibold text-foreground mb-2">{t("integrations.aiConversationExport")}</h4>
            <p className="text-sm text-muted-foreground mb-4">
              {t("integrations.aiConversationExportDesc")}
            </p>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Info className="w-4 h-4 text-blue-500" />
              <span>{t("integrations.conversationsExportedAsMarkdown")}</span>
            </div>
          </div>

          {/* Sync actions */}
          {settings.obsidian && (
            <div className="bg-card border border-border rounded-lg p-6">
              <h4 className="font-semibold text-foreground mb-4">{t("integrations.syncActions")}</h4>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    setIsOperating(true);
                    try {
                      await syncToObsidian(settings.obsidian);
                      showResult(true, t("integrations.syncedToObsidian"));
                    } catch {
                      showResult(false, t("integrations.failedSyncToObsidian"));
                    } finally {
                      setIsOperating(false);
                    }
                  }}
                  disabled={isOperating}
                  className="flex-1 px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  {t("integrations.syncAllToObsidian")}
                </button>
                <button
                  onClick={async () => {
                    setIsOperating(true);
                    try {
                      await syncFromObsidian(settings.obsidian);
                      showResult(true, t("integrations.syncedFromObsidian"));
                    } catch {
                      showResult(false, t("integrations.failedSyncFromObsidian"));
                    } finally {
                      setIsOperating(false);
                    }
                  }}
                  disabled={isOperating}
                  className="flex-1 px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  {t("integrations.syncFromObsidian")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Anki Settings */}
      {activeTab === "anki" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <Brain className="w-5 h-5 text-blue-500" />
              <SettingsSearchTarget id="integrations.anki" label={t("integrations.ankiIntegration")}>
<h3 className="text-lg font-semibold text-foreground">{t("integrations.ankiIntegration")}</h3>
              </SettingsSearchTarget>
              {ankiConnected && (
                <span className="ml-auto px-2 py-1 bg-green-500/20 text-green-500 text-xs rounded-full flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  {t("common.connected")}
                </span>
              )}
            </div>

            <div className="space-y-4">
              {/* Anki URL */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  {t("integrations.ankiConnectUrl")}
                </label>
                <input
                  type="text"
                  value={ankiUrl}
                  onChange={(e) => setAnkiUrl(e.target.value)}
                  placeholder="http://localhost:8765"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Test connection */}
              <button
                onClick={handleTestAnki}
                disabled={isOperating}
                className="w-full px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <ArrowsClockwise className={`w-4 h-4 ${isOperating ? "animate-spin" : ""}`} />
                {t("integrations.testConnection")}
              </button>

              {/* Deck selection */}
              {ankiConnected && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      {t("integrations.targetDeck")}
                    </label>
                    <select
                      value={ankiDeck}
                      onChange={(e) => setAnkiDeck(e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      {ankiDecks.map((deck) => (
                        <option key={deck} value={deck}>
                          {deck}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Model selection */}
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      {t("integrations.cardModel")}
                    </label>
                    <select
                      value={ankiModel}
                      onChange={(e) => setAnkiModel(e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      {ankiModels.map((model) => (
                        <option key={model} value={model}>
                          {model}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Save button */}
                  <button
                    onClick={handleSaveAnki}
                    className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90"
                  >
                    {t("integrations.saveAnkiConfiguration")}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Sync actions */}
          {settings.anki && ankiConnected && (
            <div className="bg-card border border-border rounded-lg p-6">
              <h4 className="font-semibold text-foreground mb-4">{t("integrations.syncActions")}</h4>
              <p className="text-sm text-muted-foreground mb-4">
                {t("integrations.syncFlashcardsFromPlethoraToAnki")}
              </p>
              <button
                onClick={async () => {
                  setIsOperating(true);
                  try {
                    const result = await syncFlashcardsToAnki([], settings.anki);
                    showResult(
                      true,
                      `Synced ${result.added} cards to Anki${result.failed > 0 ? ` (${result.failed} failed)` : ""}`
                    );
                  } catch {
                    showResult(false, t("integrations.failedSyncToAnki"));
                  } finally {
                    setIsOperating(false);
                  }
                }}
                disabled={isOperating}
                className="w-full px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                {t("integrations.syncFlashcardsToAnki")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Browser Extension Settings */}
      {activeTab === "extension" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <Globe className="w-5 h-5 text-green-500" />
              <SettingsSearchTarget id="integrations.browserExtension" label={t("integrations.browserExtensionServer")}>
<h3 className="text-lg font-semibold text-foreground">{t("integrations.browserExtensionServer")}</h3>
              </SettingsSearchTarget>
              {extensionStatus.running && (
                <span className="ml-auto px-2 py-1 bg-green-500/20 text-green-500 text-xs rounded-full flex items-center gap-1">
                  <HardDrives className="w-3 h-3" />
                  {t("integrations.running")}
                </span>
              )}
            </div>

            <div className="space-y-4">
              {/* Port */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  {t("integrations.httpServerPort")}
                </label>
                <NumericInput
                  value={extensionPort}
                  onChange={(value) => setExtensionPort(value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {t("integrations.defaultPortHint")}
                </p>
              </div>

              {/* Auto-start toggle */}
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-medium text-foreground">
                    {t("integrations.autoStartOnAppLaunch")}
                  </label>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t("integrations.autoStartDesc")}
                  </p>
                </div>
                <button
                  onClick={() => handleExtensionConfigChange(undefined, !extensionAutoStart)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    extensionAutoStart ? "bg-primary" : "bg-muted"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      extensionAutoStart ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Status info */}
              {extensionStatus.running && (
                <div className="p-3 bg-muted/30 rounded-lg">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{t("integrations.status")}</span>
                    <span className="text-green-500">{t("integrations.running")}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{t("integrations.port")}</span>
                    <span className="text-foreground">{extensionStatus.port}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{t("integrations.connections")}</span>
                    <span className="text-foreground">{extensionStatus.connections}</span>
                  </div>
                </div>
              )}

              {/* Toggle button */}
              <button
                onClick={handleToggleExtension}
                disabled={isOperating}
                className={`w-full px-4 py-2 rounded-lg hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2 ${
                  extensionStatus.running
                    ? "bg-destructive text-destructive-foreground"
                    : "bg-primary text-primary-foreground"
                }`}
              >
                <HardDrives className="w-4 h-4" />
                {extensionStatus.running ? t("integrations.stopServer") : t("integrations.startServer")}
              </button>
            </div>
          </div>

          {/* Info */}
          <div className="p-4 bg-muted/30 rounded-lg">
            <p className="text-sm text-muted-foreground">
              {t("integrations.browserExtensionInfo", { port: extensionPort })}
            </p>
          </div>
        </div>
      )}

      {/* YouTube Playlist Settings */}
      {activeTab === "youtube" && (
        <SettingsSearchTarget id="integrations.youtubePlaylist" label={t("integrations.youtubePlaylists")}>
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-lg p-6">
              <YouTubePlaylistManager />
            </div>
          </div>
        </SettingsSearchTarget>
      )}

      {activeTab === "health" && isTauri() && (
        <Suspense fallback={<p role="status">Loading Health &amp; Wearables…</p>}>
          <HealthWearablesSettings />
        </Suspense>
      )}

      {/* NotebookLM Settings */}
      {activeTab === "notebooklm" && (
        <SettingsSearchTarget id="integrations.notebooklm" label={t("integrations.notebooklm")}>
          <NotebookLMWorkspace />
        </SettingsSearchTarget>
      )}

        </div>
      </div>
    </div>
  );
}

