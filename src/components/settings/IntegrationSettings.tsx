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
import { useApiTokensStore } from "../../stores/apiTokensStore";
import { usePlatformCapability } from "../../hooks/usePlatformCapability";
import { isPlethoraCloudAvailable } from "../../config/product";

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
  | "api-tokens"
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
        { id: "api-tokens", label: t("i18nAudit.ui.api-webhooks.cf5ae9f7"), icon: Key, visible: isPlethoraCloudAvailable() },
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
        <SettingsSearchTarget id="integrations.reveal.api-tokens" reveal={() => setActiveTab("api-tokens")} />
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

      {/* Public API Tokens & Webhooks Settings (Plethora Cloud) */}
      {activeTab === "api-tokens" && isPlethoraCloudAvailable() && (
        <SettingsSearchTarget id="integrations.publicApi" label={t("i18nAudit.ui.pro-public-api-webhooks.bbad437b")}>
          <ApiTokensIntegrationPanel />
        </SettingsSearchTarget>
      )}
        </div>
      </div>
    </div>
  );
}

function ApiTokensIntegrationPanel() {
  const { t } = useI18n();
  const { tokens, webhooks, createToken, revokeToken, registerWebhook, deleteWebhook } = useApiTokensStore();
  const [tokenName, setTokenName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(["read:library", "write:inbox"]);
  const [newlyCreatedSecret, setNewlyCreatedSecret] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookEvents, setWebhookEvents] = useState<string[]>(["document.created", "item.reviewed"]);
  const [newWebhookSecret, setNewWebhookSecret] = useState<string | null>(null);
  const toast = useToast();

  const handleCreateToken = async () => {
    if (!tokenName.trim()) {
      toast.warning(t("i18nAudit.ui.please-enter-a-token-name.623a9f27"));
      return;
    }
    try {
      const token = await createToken(tokenName.trim(), selectedScopes);
      setNewlyCreatedSecret(token.secretToken || null);
      setTokenName("");
      toast.success(t("i18nAudit.ui.api-bearer-token-created-suc.5fa1c5c2"));
    } catch (err) {
      toast.error(t("i18nAudit.ui.token-creation-failed.c74790c5"), err instanceof Error ? err.message : String(err));
    }
  };

  const handleRegisterWebhook = async () => {
    if (!webhookUrl.trim() || !webhookUrl.startsWith("http")) {
      toast.warning(t("i18nAudit.ui.please-enter-a-valid-http-ht.f7b9f7a6"));
      return;
    }
    try {
      const wh = await registerWebhook(webhookUrl.trim(), webhookEvents);
      setNewWebhookSecret(wh.secret);
      setWebhookUrl("");
      toast.success(t("i18nAudit.ui.webhook-registered-with-hmac.68b449d4"));
    } catch (err) {
      toast.error(t("i18nAudit.ui.webhook-registration-failed.e958343b"), err instanceof Error ? err.message : String(err));
    }
  };

  const availableScopes = [
    { id: "read:library", label: t("i18nAudit.ui.read-library-documents.0c28a2ef") },
    { id: "write:inbox", label: t("i18nAudit.ui.write-to-remote-inbox.227e5454") },
    { id: "read:notes", label: t("i18nAudit.ui.read-annotations-notes.6c00bac2") },
    { id: "write:cards", label: t("i18nAudit.ui.create-update-flashcards.ef10b79c") },
    { id: "admin:webhooks", label: t("i18nAudit.ui.manage-webhook-subscriptions.4ad16366") },
  ];

  return (
    <div className="space-y-6">
      {/* Overview Card */}
      <div className="p-6 bg-card border rounded-lg space-y-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <Key className="w-5 h-5 text-primary" />
          </div>
          <div>
            <SettingsSearchTarget id="integrations.publicApi" label={t("i18nAudit.ui.pro-public-api-webhooks.bbad437b")}>
<h3 className="text-lg font-semibold text-foreground">{t("i18nAudit.ui.pro-public-api-webhooks.bbad437b")}</h3>
              </SettingsSearchTarget>
            <p className="text-sm text-muted-foreground">{t("i18nAudit.ui.automate-document-ingest-cap.8aa9a43b")}</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground pt-2">
          {t("i18nAudit.ui.use-scoped-bearer-tokens-to-.a1b7a739")}</p>
      </div>

      {/* Token Generator */}
      <div className="p-6 bg-card border rounded-lg space-y-4">
        <h4 className="text-base font-semibold text-foreground">{t("i18nAudit.ui.generate-scoped-api-token.b1976131")}</h4>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{t("i18nAudit.ui.token-name-client-descriptio.74a90e3c")}</label>
            <input
              type="text"
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              placeholder={t("i18nAudit.ui.e-g-raycast-extension-obsidi.b5da80c3")}
              className="w-full px-3 py-2 bg-background border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-2">{t("i18nAudit.ui.granted-scopes.a48572fa")}</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {availableScopes.map((scope) => (
                <label key={scope.id} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedScopes.includes(scope.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedScopes([...selectedScopes, scope.id]);
                      } else {
                        setSelectedScopes(selectedScopes.filter((s) => s !== scope.id));
                      }
                    }}
                    className="rounded border-border"
                  />
                  <span>{scope.label}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            onClick={handleCreateToken}
            className="px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg text-sm font-medium transition-colors"
          >
            {t("i18nAudit.ui.generate-token.e7a2819e")}</button>
        </div>

        {newlyCreatedSecret && (
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-lg space-y-2">
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {t("i18nAudit.ui.secret-token-copy-now-this-w.6087418d")}</p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={newlyCreatedSecret}
                className="flex-1 font-mono text-xs px-3 py-2 bg-background border rounded-lg text-foreground select-all"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(newlyCreatedSecret);
                  toast.success(t("i18nAudit.ui.secret-token-copied-to-clipb.d1155252"));
                }}
                className="px-3 py-2 bg-secondary text-secondary-foreground hover:opacity-90 rounded-lg text-xs font-medium"
              >
                {t("i18nAudit.ui.copy.6ffc193a")}</button>
            </div>
          </div>
        )}
      </div>

      {/* Active Tokens Table */}
      <div className="p-6 bg-card border rounded-lg space-y-4">
        <h4 className="text-base font-semibold text-foreground">{t("i18nAudit.ui.active-tokens.a85f364a")}{tokens.filter((t) => !t.revokedAt).length})</h4>
        {tokens.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("i18nAudit.ui.no-api-tokens-created-yet.e7512102")}</p>
        ) : (
          <div className="divide-y border rounded-lg overflow-hidden">
            {tokens.map((token) => (
              <div key={token.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className={`text-sm font-medium ${token.revokedAt ? "line-through text-muted-foreground" : "text-foreground"}`}>
                    {token.name}
                  </p>
                  <p className="text-xs font-mono text-muted-foreground mt-0.5">
                    {token.prefix}{t("i18nAudit.ui.created.0b7903f8") + " "}{new Date(token.createdAt).toLocaleDateString()}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {token.scopes.map((s) => (
                      <span key={s} className="px-1.5 py-0.5 bg-muted text-muted-foreground rounded text-[10px] font-mono">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
                {!token.revokedAt && (
                  <button
                    onClick={() => {
                      void revokeToken(token.id)
                        .then(() => toast.info(t("i18nAudit.ui.token-revoked.b6bca964")))
                        .catch((err: unknown) => toast.error(t("i18nAudit.ui.revoke-failed.f29bc491"), err instanceof Error ? err.message : String(err)));
                    }}
                    className="px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                  >
                    {t("i18nAudit.ui.revoke.0bb59119")}</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Webhook Registration */}
      <div className="p-6 bg-card border rounded-lg space-y-4">
        <h4 className="text-base font-semibold text-foreground">{t("i18nAudit.ui.webhook-subscriptions.d32c7313")}</h4>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{t("i18nAudit.ui.webhook-endpoint-url.583d4a82")}</label>
            <input
              type="text"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://your-server.com/api/plethora-webhook"
              className="w-full px-3 py-2 bg-background border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <button
            onClick={handleRegisterWebhook}
            className="px-4 py-2 bg-secondary text-secondary-foreground hover:opacity-90 rounded-lg text-sm font-medium transition-colors"
          >
            {t("i18nAudit.ui.register-webhook.02df83fb")}</button>
        </div>

        {newWebhookSecret && (
          <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg space-y-2">
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
              {t("i18nAudit.ui.webhook-hmac-secret-for-sign.876fffed")}</p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={newWebhookSecret}
                className="flex-1 font-mono text-xs px-3 py-2 bg-background border rounded-lg text-foreground select-all"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(newWebhookSecret);
                  toast.success(t("i18nAudit.ui.hmac-secret-copied.7bd052ad"));
                }}
                className="px-3 py-2 bg-secondary text-secondary-foreground hover:opacity-90 rounded-lg text-xs font-medium"
              >
                {t("i18nAudit.ui.copy.6ffc193a")}</button>
            </div>
          </div>
        )}

        {webhooks.length > 0 && (
          <div className="divide-y border rounded-lg overflow-hidden mt-4">
            {webhooks.map((wh) => (
              <div key={wh.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-mono text-foreground break-all">{wh.url}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("i18nAudit.ui.events.29d9485e") + " "}{wh.events.join(", ")} {t("i18nAudit.ui.added.14a880ff") + " "}{new Date(wh.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  onClick={() => {
                    void deleteWebhook(wh.id)
                      .then(() => toast.info(t("i18nAudit.ui.webhook-removed.6033276b")))
                      .catch((err: unknown) => toast.error(t("i18nAudit.ui.delete-failed.6acb82fa"), err instanceof Error ? err.message : String(err)));
                  }}
                  className="px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                >
                  {t("i18nAudit.ui.delete.0501158d")}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

