import { useDestinationAction } from "../../commandPalette/destinationActions";
/**
 * Settings page - Main settings UI with search functionality
 */

import { useState, useMemo, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import {
  ArrowLeft,
  ArrowsClockwise,
  Bell,
  BookOpen,
  BookOpenText,
  Brain,
  CaretRight,
  Cloud,
  FilmStrip,
  FolderOpen,
  GraduationCap,
  Keyboard,
  Lifebuoy,
  MagnifyingGlass,
  Microphone,
  Palette,
  Plug,
  Pulse,
  Rss,
  Gear as SettingsIcon,
  Shield,
  Sliders,
  SpeakerHigh,
  User,
  X,
} from "@phosphor-icons/react";
import {
  AdaptiveContentHeader,
  SafeScrollContainer,
  StickyActionBar,
} from "../adaptive";
import { useToast } from "../common/Toast";
import { useModal } from "../common/Modal";
import { NumericInput } from "../common";
import { Switch } from "../common/Switch";
import { cn } from "../../utils";
import { createRetryableLazy } from "../../utils/retryableLazy";
import { useMobileShell } from "../../hooks/useMobileShell";
import { isTauri } from "../../lib/tauri";
import { resolveCurrentAppPlatform } from "../../lib/platformCapabilities";
import { usePlatformCapability } from "../../hooks/usePlatformCapability";
import { checkForUpdates, setSkippedVersion, type UpdateInfo } from "../../utils/updateChecker";
import { useAccountStore, useSettingsStore, useTabsStore } from "../../stores";
import { PLETHORA_API_URL, isPlethoraCloudAvailable } from "../../config/product";
import type { DefaultStartupView } from "../../stores/settingsStore";
import { UpdateAvailableDialog } from "./UpdateAvailableDialog";
import { DeleteAccountFlow } from "./DeleteAccountFlow";
import { HapticsSettingsControl } from "./HapticsSettingsControl";
import { InterfaceZoomControl } from "./InterfaceZoomControl";
import { loadGoogleFont } from "../../utils/fonts";
import { useI18n, useLocaleRevision } from "../../lib/i18n";
import { useContextualBack, type ContextualBackHandler } from "../../lib/contextualBack";
import type { NavigationCompletion } from "../../lib/navigationFeedback";
import { requestApplicationBackIntent } from "../../lib/applicationBack";
import { usePaneId, useTabId } from "../common/Tabs/TabContent";
import {
  SETTINGS_SECTION_METADATA,
  SettingsTab,
} from "./settingsSections";
import {
  SETTINGS_SEARCH_ENTRIES,
  createSettingsSearchAvailabilitySnapshot,
  isSettingsSearchEntryAvailable,
  type SettingsSearchEntry,
} from "./search/settingsSearchCatalog";
import {
  resolveSettingsSearchCatalog,
  searchSettings,
  type SettingsSearchResult,
} from "./search/settingsSearch";
import {
  SettingsSearchNavigationProvider,
  SettingsSearchTarget,
  useSettingsSearchNavigation,
  useSettingsSearchTarget,
  type SettingsSearchNavigationRequest,
} from "./search/SettingsSearchNavigation";

/**
 * Settings section ids now live in the shared `settingsSections` module
 * (also consumed by the command palette registry). Re-exported here so
 * existing imports keep working.
 */
export { SettingsTab } from "./settingsSections";

/**
 * Section panels are lazy chunks: SettingsPage used to statically import all
 * ~18 of them, producing a single ~960 KB chunk that loaded in full the moment
 * Settings opened. Only the shell (tab list, search, header) is eager now;
 * each panel is fetched when its section is first shown. Named exports are
 * adapted to React.lazy's default-export shape, mirroring TabRegistry.
 */
function lazySection<T extends React.ComponentType<any>>(
  name: string,
  loader: () => Promise<{ default: T }>
): React.ComponentType<any> {
  return createRetryableLazy(name, loader, { logPrefix: "[SettingsPage]" });
}

const KeyboardShortcutSettings = lazySection("KeyboardShortcutSettings", () =>
  import("./KeyboardShortcutsSettings").then((m) => ({ default: m.KeyboardShortcutSettings }))
);
const AIProviderSettings = lazySection("AIProviderSettings", () =>
  import("./AIProviderSettings").then((m) => ({ default: m.AISettings }))
);
const ImportExportSettingsComponent = lazySection("ImportExportSettings", () =>
  import("./ImportExportSettings").then((m) => ({ default: m.ImportExportSettings }))
);
const PrivacyCenter = lazySection("PrivacyCenter", () =>
  import("./PrivacyCenter").then((m) => ({ default: m.PrivacyCenter }))
);
const LearningSettings = lazySection("LearningSettings", () =>
  import("./LearningSettings").then((m) => ({ default: m.LearningSettings }))
);
const DocumentsSettings = lazySection("DocumentsSettings", () =>
  import("./DocumentsSettings").then((m) => ({ default: m.DocumentsSettings }))
);
const RSSSettings = lazySection("RSSSettings", () =>
  import("./RSSSettings").then((m) => ({ default: m.RSSSettings }))
);
const CloudStorageSettings = lazySection("CloudStorageSettings", () =>
  import("./CloudStorageSettings").then((m) => ({ default: m.CloudStorageSettings }))
);
const ThemePicker = lazySection("ThemePicker", () =>
  import("./ThemePicker").then((m) => ({ default: m.ThemePicker }))
);
const EinkSettingsPanel = lazySection("EinkSettingsPanel", () =>
  import("./EinkSettingsPanel").then((m) => ({ default: m.EinkSettingsPanel }))
);
const IntegrationSettings = lazySection("IntegrationSettings", () =>
  import("./IntegrationSettings").then((m) => ({ default: m.IntegrationSettings }))
);
const HandbookSettings = lazySection("HandbookSettings", () =>
  import("./HandbookSettings").then((m) => ({ default: m.HandbookSettings }))
);
const HelpSettings = lazySection("HelpSettings", () =>
  import("./HelpSettings").then((m) => ({ default: m.HelpSettings }))
);
const ThirdPartyNoticesPanel = lazySection("ThirdPartyNoticesPanel", () =>
  import("./ThirdPartyNoticesPanel").then((m) => ({ default: m.ThirdPartyNoticesPanel }))
);
const NotificationSettings = lazySection("NotificationSettings", () =>
  import("./NotificationSettings").then((m) => ({ default: m.NotificationSettings }))
);
const AudioTranscriptionSettings = lazySection("AudioTranscriptionSettings", () =>
  import("./AudioTranscriptionSettings").then((m) => ({ default: m.AudioTranscriptionSettings }))
);
const MediaPlaybackSettings = lazySection("MediaPlaybackSettings", () =>
  import("./MediaPlaybackSettings").then((m) => ({ default: m.MediaPlaybackSettings }))
);
const TTSSettings = lazySection("TTSSettings", () =>
  import("./TTSSettings").then((m) => ({ default: m.TTSSettings }))
);
const EmbeddingSettings = lazySection("EmbeddingSettings", () =>
  import("./EmbeddingSettings").then((m) => ({ default: m.EmbeddingSettings }))
);
const AiIndexPanel = lazySection("AiIndexPanel", () =>
  import("./AiIndexPanel").then((m) => ({ default: m.AiIndexPanel }))
);
const UserProfilePanel = lazySection("UserProfilePanel", () =>
  import("./UserProfilePanel").then((m) => ({ default: m.UserProfilePanel }))
);
const LanguageLearningSettings = lazySection("LanguageLearningSettings", () =>
  import("./LanguageLearningSettings").then((m) => ({ default: m.LanguageLearningSettings }))
);
const SmartQueuesSettings = lazySection("SmartQueuesSettings", () =>
  import("./SmartQueuesSettings").then((m) => ({ default: m.SmartQueuesSettings }))
);
const DiagnosticsSettingsPanel = lazySection("DiagnosticsSettingsPanel", () =>
  import("./DiagnosticsSettingsPanel").then((m) => ({ default: m.DiagnosticsSettingsPanel }))
);

/**
 * Second-stage prefetch: the section chunks are a SECOND lazy layer beneath
 * the SettingsPage chunk. Warming the page chunk alone still left the first
 * visit to any section (e.g. Text To Speech) spinning on the same WebView
 * cold-start fetch stall that importWithRetry mitigates (see
 * fix-mobile-layout-and-android-media-controls follow-ups). Raw module
 * imports share the ESM cache with the lazySection thunks above, so a warmed
 * module makes the corresponding React.lazy resolve instantly.
 */
const SETTINGS_SECTION_LOADERS: Array<() => Promise<unknown>> = [
  () => import("./KeyboardShortcutsSettings"),
  () => import("./AIProviderSettings"),
  () => import("./ImportExportSettings"),
  () => import("./LearningSettings"),
  () => import("./SmartQueuesSettings"),
  () => import("./DocumentsSettings"),
  () => import("./RSSSettings"),
  () => import("./CloudStorageSettings"),
  () => import("./ThemePicker"),
  () => import("./EinkSettingsPanel"),
  () => import("./IntegrationSettings"),
  () => import("./HandbookSettings"),
  () => import("./HelpSettings"),
  () => import("./NotificationSettings"),
  () => import("./AudioTranscriptionSettings"),
  () => import("./TTSSettings"),
  () => import("./EmbeddingSettings"),
  () => import("./AiIndexPanel"),
  () => import("./UserProfilePanel"),
  () => import("./LanguageLearningSettings"),
  () => import("./DiagnosticsSettingsPanel"),
];

let sectionsPrefetched = false;

function prefetchSettingsSections(): void {
  if (sectionsPrefetched) return;
  sectionsPrefetched = true;
  const kick = () => {
    for (const load of SETTINGS_SECTION_LOADERS) {
      // Non-fatal by design: a failed warm-up surfaces through the section's
      // own lazy boundary (which retries via importWithRetry).
      void load().catch(() => {});
    }
  };
  // Let the settings shell paint first; section fetches are background work.
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(() => kick());
  } else {
    setTimeout(kick, 200);
  }
}

// Module scope == the SettingsPage chunk just arrived == Settings was opened.
prefetchSettingsSections();

function isActiveSettingsOwner(ownerTabId?: string): boolean {
  const state = useTabsStore.getState();
  const tab = state.tabs.find((candidate) => ownerTabId ? candidate.id === ownerTabId : candidate.type === "settings");
  const pane = tab ? state.findPaneContainingTab(tab.id) : null;
  return !!tab && tab.type === "settings" && !!pane && pane.activeTabId === tab.id &&
    (!state.navigationPaneId || state.navigationPaneId === pane.id);
}

function continueSettingsBack(
  kind: "hierarchy" | "app",
  isMobile: boolean,
  showMobileMenu: boolean,
  setShowMobileMenu: (show: boolean) => void,
  returnFromSettings: () => boolean,
): void {
  if (kind === "hierarchy" && isMobile && !showMobileMenu) {
    setShowMobileMenu(true);
    return;
  }
  returnFromSettings();
}

function useSettingsBackNavigation(options: {
  activeTab: SettingsTab;
  hasChanges: boolean;
  isMobile: boolean;
  modal: ReturnType<typeof useModal>;
  ownerPaneId?: string;
  ownerTabId?: string;
  returnFromSettings: () => boolean;
  setHasChanges: (hasChanges: boolean) => void;
  setShowMobileMenu: (show: boolean) => void;
  showMobileMenu: boolean;
  t: ReturnType<typeof useI18n>["t"];
}): void {
  const {
    activeTab, hasChanges, isMobile, modal, ownerPaneId, ownerTabId,
    returnFromSettings, setHasChanges, setShowMobileMenu, showMobileMenu, t,
  } = options;
  const isNavigationOwner = useTabsStore((state) => {
    const tab = state.tabs.find((candidate) => ownerTabId ? candidate.id === ownerTabId : candidate.type === "settings");
    if (!tab || tab.type !== "settings") return false;
    const pane = state.findPaneContainingTab(tab.id);
    return !!pane && pane.activeTabId === tab.id && (!state.navigationPaneId || state.navigationPaneId === pane.id);
  });
  const showMobileMenuRef = useRef(showMobileMenu);
  showMobileMenuRef.current = showMobileMenu;
  const activeSectionRef = useRef(activeTab);
  activeSectionRef.current = activeTab;
  const pendingBackRef = useRef(false);

  const attemptBack = useCallback((kind: "hierarchy" | "app", completion?: NavigationCompletion) => {
    if (!isActiveSettingsOwner(ownerTabId)) return false;
    if (pendingBackRef.current) { completion?.suppress(); return true; }
    const continueBack = () => continueSettingsBack(
      kind, isMobile, showMobileMenuRef.current, setShowMobileMenu, returnFromSettings,
    );
    if (hasChanges) {
      completion?.defer(); pendingBackRef.current = true;
      const requestedSection = activeTab;
      void modal.confirm(t("settings.discardChangesConfirm")).then((discard) => {
        pendingBackRef.current = false;
        if (!discard || !isActiveSettingsOwner(ownerTabId) || activeSectionRef.current !== requestedSection) return;
        setHasChanges(false); continueBack(); completion?.complete();
      });
    } else {
      continueBack();
    }
    return true;
  }, [activeTab, hasChanges, isMobile, modal, ownerTabId, returnFromSettings, setHasChanges, setShowMobileMenu, t]);
  const handler = useCallback<ContextualBackHandler>((input, completion) =>
    attemptBack(input?.intent === "leave-view" ? "app" : "hierarchy", completion), [attemptBack]);
  const eligible = useCallback(() => isNavigationOwner, [isNavigationOwner]);
  useContextualBack(handler, {
    priority: 20,
    owner: ownerPaneId && ownerTabId ? { scope: "view", paneId: ownerPaneId, tabId: ownerTabId } : undefined,
    isEligible: eligible,
  });
}

/**
 * Settings tab config with keywords for search
 */
interface SettingsTabConfig {
  id: SettingsTab;
  label: string;
  icon: React.ElementType;
  keywords: string[];
  description: string;
}

const SETTINGS_TAB_ICONS: Record<SettingsTab, React.ElementType> = {
  [SettingsTab.Account]: User,
  [SettingsTab.General]: Sliders,
  [SettingsTab.LanguageLearning]: GraduationCap,
  [SettingsTab.Appearance]: Palette,
  [SettingsTab.Learning]: GraduationCap,
  [SettingsTab.SmartQueue]: Brain,
  [SettingsTab.Documents]: BookOpen,
  [SettingsTab.RSS]: Rss,
  [SettingsTab.Shortcuts]: Keyboard,
  [SettingsTab.AI]: Brain,
  [SettingsTab.AudioTranscription]: Microphone,
  [SettingsTab.MediaPlayback]: FilmStrip,
  [SettingsTab.TTS]: SpeakerHigh,
  [SettingsTab.Integrations]: Plug,
  [SettingsTab.CloudStorage]: Cloud,
  [SettingsTab.ImportExport]: FolderOpen,
  [SettingsTab.Notifications]: Bell,
  [SettingsTab.Privacy]: Shield,
  [SettingsTab.Embeddings]: Brain,
  [SettingsTab.Diagnostics]: Pulse,
  [SettingsTab.Handbook]: BookOpenText,
  [SettingsTab.Help]: Lifebuoy,
};

const SETTINGS_TAB_DESCRIPTIONS: Record<SettingsTab, string> = {
  [SettingsTab.Account]: "Account profile, subscription, Pro capabilities, and connected devices",
  [SettingsTab.General]: "Basic application settings, language, and data management",
  [SettingsTab.LanguageLearning]: "Target-language profiles and explicit reader associations",
  [SettingsTab.Appearance]: "Customize the look and feel of the app",
  [SettingsTab.Learning]: "Learning algorithm and review settings",
  [SettingsTab.SmartQueue]: "Adaptive queue ranking (DAQE), tuning knobs, and queue auto-refresh",
  [SettingsTab.Documents]: "Document import and reading preferences",
  [SettingsTab.RSS]: "RSS feed subscription, retention policies and Smart Queue settings",
  [SettingsTab.Shortcuts]: "Keyboard shortcuts and keybindings",
  [SettingsTab.AI]: "AI providers, on-device models (Gemini Nano / Apple), and AI Learning features",
  [SettingsTab.AudioTranscription]: "Download Whisper models for local transcription",
  [SettingsTab.MediaPlayback]: "Video compatibility, conversion quality, hardware acceleration, and cache",
  [SettingsTab.TTS]: "Configure Fal.ai voices, cloning, and generation presets",
  [SettingsTab.Integrations]: "Third-party app integrations",
  [SettingsTab.CloudStorage]: "Cloud storage providers and backups",
  [SettingsTab.ImportExport]: "Import and export your data",
  [SettingsTab.Notifications]: "Notification and reminder settings",
  [SettingsTab.Privacy]: "Privacy and security settings",
  [SettingsTab.Embeddings]: "Embedding model and whole-library chat indexing",
  [SettingsTab.Diagnostics]: "Logs, hang detection, performance monitor, investigation presets, and diagnostic bundles",
  [SettingsTab.Handbook]: "User guide and documentation",
  [SettingsTab.Help]: "settings.helpDesc",
};

/** Section ids/keywords come from the shared metadata; icons/descriptions are page-local. */
export const ALL_SETTINGS_TABS: SettingsTabConfig[] = SETTINGS_SECTION_METADATA.map(
  ({ id, labelKey, keywords }) => ({
    id,
    label: labelKey,
    icon: SETTINGS_TAB_ICONS[id],
    keywords,
    description: SETTINGS_TAB_DESCRIPTIONS[id],
  })
);

/** Returns the list of settings tabs visible to the user given current product availability. */
export function getVisibleSettingsTabs(): SettingsTabConfig[] {
  if (isPlethoraCloudAvailable()) {
    return ALL_SETTINGS_TABS;
  }
  return ALL_SETTINGS_TABS.filter((tab) => tab.id !== SettingsTab.Account);
}

export const SETTINGS_TABS: SettingsTabConfig[] = getVisibleSettingsTabs();

function SettingsMenuItem({
  icon: Icon,
  label,
  description,
  isActive,
  isMobile,
  onClick,
}: {
  icon: React.ElementType;
  label: string;
  description?: string;
  isActive: boolean;
  isMobile: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "settings-menu-item w-full text-left text-foreground",
        isActive && "settings-menu-item-active"
      )}
    >
      <span className="settings-menu-item-background" aria-hidden="true" />
      <span className="settings-menu-item-indicator" aria-hidden="true" />
      <span className="settings-menu-item-content">
        <Icon className={cn("w-4 h-4 flex-shrink-0", description && "mt-0.5")} />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium">{label}</span>
          {description && (
            <span
              className={cn(
                "block text-xs mt-0.5 line-clamp-1",
                isActive ? "text-primary-foreground/80" : "text-muted-foreground"
              )}
            >
              {description}
            </span>
          )}
        </span>
        {isMobile && !description && (
          <CaretRight
            className={cn(
              "w-4 h-4 ml-auto",
              isActive ? "opacity-100" : "opacity-40"
            )}
          />
        )}
      </span>
    </button>
  );
}

/**
 * Settings page component
 */
export function SettingsPage() {
  const [activeTab, setActiveTab] = useState(SettingsTab.General);
  const [hasChanges, setHasChanges] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(true);
  const [searchRequest, setSearchRequest] =
    useState<SettingsSearchNavigationRequest | null>(null);

  const isMobile = useMobileShell();
  const initialTabKey = "plethora_settings_initial_tab";
  const { t } = useI18n();
  const localeRevision = useLocaleRevision();
  const modal = useModal();
  const tabs = useTabsStore((state) => state.tabs);
  const rootPane = useTabsStore((state) => state.rootPane);
  const activeTabHistory = useTabsStore((state) => state.activeTabHistory);
  const returnFromSettings = useTabsStore((state) => state.returnFromSettings);
  const ownerPaneId = usePaneId();
  const ownerTabId = useTabId();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchNavRef = useRef<HTMLElement | null>(null);
  const searchResultRefs = useRef(new Map<string, HTMLButtonElement>());
  const searchReturnRef = useRef<{
    query: string;
    resultId: string;
    scrollTop: number;
    focusPending: boolean;
  } | null>(null);
  const searchRequestCounter = useRef(0);
  useSettingsBackNavigation({
    activeTab, hasChanges, isMobile, modal, ownerPaneId, ownerTabId,
    returnFromSettings, setHasChanges, setShowMobileMenu, showMobileMenu, t,
  });
  const returnDestination = useMemo(
    () => useTabsStore.getState().getSettingsReturnDestination(),
    [tabs, rootPane, activeTabHistory],
  );
  const appReturnLabel = returnDestination
    ? t("settings.backToDestination", { destination: returnDestination.title })
    : t("settings.backToApp");

  const tabsList = useMemo(() => getVisibleSettingsTabs(), []);

  useEffect(() => {
    const initial = localStorage.getItem(initialTabKey) as SettingsTab | null;
    if (initial && Object.values(SettingsTab).includes(initial)) {
      if (initial === SettingsTab.Account && !isPlethoraCloudAvailable()) {
        setActiveTab(SettingsTab.General);
      } else {
        setActiveTab(initial);
      }
      localStorage.removeItem(initialTabKey);
      if (isMobile) {
        setShowMobileMenu(false);
      }
    }
  }, [isMobile]);

  useDestinationAction("settings", (request) => {
    if (request.action !== "section") return;
    if (Object.values(SettingsTab).includes(request.section as SettingsTab)) {
      setActiveTab(request.section as SettingsTab);
      setShowMobileMenu(false);
    }
  });

  /**
   * Resolve the catalog against the active locale and the same product/platform
   * gates the panels render against. `localeRevision` forces a rebuild when an
   * asynchronously loaded dictionary becomes ready.
   */
  const searchCompanionEnabled = useSettingsStore(
    (state) => state.settings.interface.companion?.enabled === true,
  );
  const searchFsrsEnabled = useSettingsStore(
    (state) => state.settings.learning.algorithm === "fsrs",
  );
  const searchDaqeEnabled = useSettingsStore(
    (state) => state.settings.daqe?.rankingEnabled === true,
  );
  const searchTtsProvider = useSettingsStore((state) =>
    String(state.settings.tts?.provider ?? "system"),
  );

  const existingAccount = useAccountStore((state) => state.isAuthenticated);
  const searchAvailability = useMemo(
    () =>
      createSettingsSearchAvailabilitySnapshot({
        existingAccount,
        companionEnabled: searchCompanionEnabled,
        fsrsEnabled: searchFsrsEnabled,
        daqeEnabled: searchDaqeEnabled,
        ttsProvider: searchTtsProvider,
      }),
    // Conditional panels mount/unmount as these values change; rebuild so
    // unavailable controls disappear rather than becoming dead results.
    [
      localeRevision,
      existingAccount,
      searchCompanionEnabled,
      searchFsrsEnabled,
      searchDaqeEnabled,
      searchTtsProvider,
    ],
  );
  const resolvedSearchCatalog = useMemo(
    () =>
      resolveSettingsSearchCatalog(SETTINGS_SEARCH_ENTRIES, {
        translate: t,
        availability: searchAvailability,
      }),
    [t, localeRevision, searchAvailability],
  );

  // Group filtered results by relevance for search display
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return null;
    return searchSettings(resolvedSearchCatalog, searchQuery);
  }, [searchQuery, resolvedSearchCatalog]);

  // window.confirm() is suppressed in the desktop WebView (wry implements no
  // runJavaScriptConfirmPanel delegate) and returns false, which made this
  // guard reject every tab change and back navigation once anything had been
  // touched. The in-app modal actually asks the user, but it is asynchronous —
  // so guarded navigation keeps a synchronous path when there is nothing to
  // discard, and defers only when a dialog genuinely has to be shown.
  const confirmDiscardChanges = useCallback(
    (proceed: () => void) => {
      if (!hasChanges) {
        proceed();
        return;
      }
      void modal.confirm(t("settings.discardChangesConfirm")).then((discard) => {
        if (!discard) return;
        setHasChanges(false);
        proceed();
      });
    },
    [hasChanges, modal, t],
  );

  const handleTabChange = (tab: SettingsTab) => {
    confirmDiscardChanges(() => {
      setSearchRequest(null);
      searchReturnRef.current = null;
      setActiveTab(tab);
      if (isMobile) {
        setShowMobileMenu(false);
      }
    });
  };

  /**
   * Activate one resolved result. Availability is rechecked, the existing
   * discard guard runs before anything changes, then a monotonic request is
   * handed to the Settings-scoped target provider. The provider waits for the
   * section panel/target to register and never changes a setting itself.
   */
  const activateSearchResult = (result: SettingsSearchResult) => {
    const entry: SettingsSearchEntry = result.entry.entry;
    if (!isSettingsSearchEntryAvailable(entry, searchAvailability)) {
      return;
    }
    const request: SettingsSearchNavigationRequest = {
      id: searchRequestCounter.current + 1,
      entryId: entry.id,
      targetId: entry.targetId,
      revealTargetId: entry.revealTargetId,
      label: result.entry.label,
      section: entry.section,
    };
    searchRequestCounter.current = request.id;
    const returnState = {
      query: searchQuery,
      resultId: entry.id,
      scrollTop: searchNavRef.current?.scrollTop ?? 0,
      focusPending: false,
    };
    searchReturnRef.current = returnState;
    confirmDiscardChanges(() => {
      // Compact back should restore focus to the originating result; desktop
      // keeps the list visible beside the panel, so no focus transfer happens.
      returnState.focusPending = isMobile;
      setSearchRequest(request);
      setActiveTab(entry.section);
      if (isMobile) {
        setShowMobileMenu(false);
      }
    });
  };

  const handleSearchQueryChange = (value: string) => {
    setSearchQuery(value);
    // Typing supersedes any in-flight reveal; it never moves focus or selects
    // a destination. IME composition still reaches this handler as text grows.
    if (searchRequest) setSearchRequest(null);
  };

  const returnToSearchResults = () => {
    setSearchRequest(null);
    if (isMobile) setShowMobileMenu(true);
    window.requestAnimationFrame(() => {
      const saved = searchReturnRef.current;
      if (!saved) {
        searchInputRef.current?.focus();
        return;
      }
      if (searchNavRef.current) searchNavRef.current.scrollTop = saved.scrollTop;
      const element = searchResultRefs.current.get(saved.resultId);
      (element ?? searchInputRef.current)?.focus();
      saved.focusPending = false;
    });
  };

  const handleSave = () => {
    setHasChanges(false);
  };

  const handleReset = async () => {
    if (await modal.confirm(t("settings.resetAllConfirm"))) {
      setHasChanges(false);
    }
  };

  const clearSearch = () => {
    setSearchQuery("");
    setSearchRequest(null);
    searchReturnRef.current = null;
    window.requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  /**
   * Compact hierarchical back reveals the menu (the existing back path). Once
   * it is visible again, restore the result-list scroll and focus the result
   * the user opened. No query is persisted outside this Settings instance.
   */
  useEffect(() => {
    if (!isMobile || !showMobileMenu) return;
    const saved = searchReturnRef.current;
    if (!saved?.focusPending) return;
    const frame = window.requestAnimationFrame(() => {
      if (searchNavRef.current) searchNavRef.current.scrollTop = saved.scrollTop;
      const element = searchResultRefs.current.get(saved.resultId);
      element?.focus();
      saved.focusPending = false;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isMobile, showMobileMenu, searchQuery, searchResults]);

  // Current tab config
  const currentTabConfig = tabsList.find((t) => t.id === activeTab) || tabsList[0];

  return (
    <SettingsSearchNavigationProvider
      request={searchRequest}
      activeSection={activeTab}
    >
    <div className="flex h-full min-w-0 bg-background" data-responsive-surface="settings">
      {/* Sidebar / Mobile Menu */}
      <div
        className={cn(
          "flex-shrink-0 border-r border-border bg-muted/30 text-foreground h-full flex flex-col overflow-hidden",
          isMobile ? (showMobileMenu ? "w-full" : "hidden") : "w-64"
        )}
      >
        {/* Header */}
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2 mb-4">
            <SettingsIcon className="w-5 h-5" />
            <h1 className="text-lg font-semibold">{t("settings.title")}</h1>
          </div>

          <button
            type="button"
            onClick={() => requestApplicationBackIntent("leave-view")}
            className="mb-4 flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={appReturnLabel}
          >
            <ArrowLeft className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">{appReturnLabel}</span>
          </button>

          {/* Search Bar */}
          <div
            className={cn(
              "relative transition-all",
              isSearchFocused && "ring-2 ring-primary rounded-lg"
            )}
          >
            <MagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchQueryChange(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              placeholder={t("settings.searchPlaceholder")}
              aria-label={t("settings.searchLabel")}
              autoComplete="off"
              className="w-full pl-9 pr-8 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label={t("settings.clearSearch")}
                title={t("settings.clearSearch")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="w-3 h-3 text-muted-foreground" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation */}
        <nav ref={searchNavRef} className="p-2 space-y-1 flex-1 overflow-y-auto">
          {searchQuery.trim() ? (
            // Ranked search results: settings, groups, and categories in one list.
            searchResults && searchResults.length > 0 ? (
              <>
                <div className="px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  {t("settings.searchResults")}
                </div>
                <div role="status" aria-live="polite" className="sr-only">
                  {t("settings.searchResultsCount", { count: searchResults.length })}
                </div>
                {searchResults.map((result) => {
                  const entry = result.entry.entry;
                  const Icon = SETTINGS_TAB_ICONS[entry.section];
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      ref={(element) => {
                        if (element) searchResultRefs.current.set(entry.id, element);
                        else searchResultRefs.current.delete(entry.id);
                      }}
                      onClick={() => activateSearchResult(result)}
                      data-settings-search-result={entry.id}
                      aria-label={`${result.entry.label}, ${
                        result.entry.breadcrumb || t("settings.searchCategoryResult")
                      }`}
                      className={cn(
                        "w-full rounded-lg px-3 py-2.5 text-left text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        "min-h-[44px]",
                      )}
                    >
                      <span className="flex items-start gap-2.5">
                        <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{result.entry.label}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {entry.kind === "section" && (
                              <span className="mr-1 rounded bg-muted px-1 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                                {t("settings.searchCategoryResult")}
                              </span>
                            )}
                            {result.entry.breadcrumb}
                          </span>
                          {result.entry.description && result.entry.description !== result.entry.label && (
                            <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                              {result.entry.description}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </>
            ) : (
              <div className="px-3 py-8 text-center text-muted-foreground" role="status" aria-live="polite">
                <MagnifyingGlass className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">{t("settings.noSettingsFound", { query: searchQuery })}</p>
                <p className="text-xs mt-1 opacity-70">{t("settings.searchNoResultsHint")}</p>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="mt-3 min-h-[44px] rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t("settings.clearSearch")}
                </button>
              </div>
            )
          ) : (
            tabsList.map((tab) => {
              return (
                <SettingsMenuItem
                  key={tab.id}
                  icon={tab.icon}
                  label={t(tab.label)}
                  isActive={activeTab === tab.id}
                  isMobile={isMobile}
                  onClick={() => handleTabChange(tab.id)}
                />
              );
            })
          )}
        </nav>
      </div>

      {/* Main content */}
      <div
        className={cn(
          "flex-1 flex flex-col overflow-hidden",
          isMobile && showMobileMenu ? "hidden" : "flex"
        )}
      >
        <AdaptiveContentHeader
          className="settings-content-header border-b border-border py-3 md:py-4"
          title={
            <span className="flex items-center gap-2">
              {currentTabConfig && <currentTabConfig.icon className="h-5 w-5 text-muted-foreground" />}
              {currentTabConfig ? t(currentTabConfig.label) : ""}
            </span>
          }
          description={currentTabConfig?.description}
          status={hasChanges ? <span className="text-sm text-muted-foreground">{t("settings.unsavedChanges")}</span> : undefined}
          secondaryActions={
            isMobile ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => requestApplicationBackIntent("hierarchy")}
                  className="adaptive-icon-button"
                  aria-label={t("settings.backToMenu")}
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => requestApplicationBackIntent("leave-view")}
                  className="adaptive-icon-button"
                  aria-label={appReturnLabel}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            ) : undefined
          }
          primaryAction={
            hasChanges ? (
              <button
                onClick={handleSave}
                className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                {t("common.save")}
              </button>
            ) : undefined
          }
        />

        {/* Search target recovery/status, announced politely without stealing focus */}
        <SettingsSearchNotice onReturnToResults={returnToSearchResults} />

        {/* Content */}
        <SafeScrollContainer className="flex-1 p-4 md:p-6" data-settings-search-scroller>
          <SettingsSearchTarget
            id={`section.${activeTab}`}
            label={currentTabConfig ? t(currentTabConfig.label) : t("settings.title")}
          >
          <Suspense fallback={<SectionLoadingFallback />}>
          {activeTab === SettingsTab.Account && isPlethoraCloudAvailable() && (
            <SettingsSearchTarget id="account.profile" label={t("settings.account")}>
              <UserProfilePanel />
            </SettingsSearchTarget>
          )}
          {activeTab === SettingsTab.General && (
            <GeneralSettings onChange={() => setHasChanges(true)} />
          )}
          {activeTab === SettingsTab.LanguageLearning && <LanguageLearningSettings />}
          {activeTab === SettingsTab.Appearance && (
            <AppearanceSettings onChange={() => setHasChanges(true)} />
          )}
           {activeTab === SettingsTab.Learning && <LearningSettings />}
          {activeTab === SettingsTab.SmartQueue && <SmartQueuesSettings />}
          {activeTab === SettingsTab.Documents && <DocumentsSettings />}
          {activeTab === SettingsTab.RSS && <RSSSettings />}
          {activeTab === SettingsTab.Shortcuts && (
            <ShortcutSettings onChange={() => setHasChanges(true)} />
          )}
          {activeTab === SettingsTab.AI && <AISettings onChange={() => setHasChanges(true)} />}
          {activeTab === SettingsTab.AudioTranscription && <AudioTranscriptionSettings />}
          {activeTab === SettingsTab.MediaPlayback && <MediaPlaybackSettings />}
          {activeTab === SettingsTab.TTS && <TTSSettings />}
          {activeTab === SettingsTab.Embeddings && (
            <div className="space-y-8">
              <EmbeddingSettings />
              <AiIndexPanel />
            </div>
          )}
          {activeTab === SettingsTab.Integrations && <IntegrationSettings />}
          {activeTab === SettingsTab.CloudStorage && (
            <CloudStorageSettings onChange={() => setHasChanges(true)} />
          )}
          {activeTab === SettingsTab.ImportExport && (
            <ImportExportSettings onChange={() => setHasChanges(true)} />
          )}
          {activeTab === SettingsTab.Notifications && (
            <NotificationSettings onChange={() => setHasChanges(true)} />
          )}
          {activeTab === SettingsTab.Privacy && (
            <PrivacySettings onChange={() => setHasChanges(true)} />
          )}
          {activeTab === SettingsTab.Diagnostics && <DiagnosticsSettingsPanel />}
          {activeTab === SettingsTab.Handbook && <HandbookSettings />}
          {activeTab === SettingsTab.Help && <HelpSettings />}
          </Suspense>
          </SettingsSearchTarget>
        </SafeScrollContainer>

        {/* Footer */}
        <StickyActionBar className="justify-between bg-muted/30">
          <button
            onClick={handleReset}
            className="text-sm text-muted-foreground hover:text-destructive transition-colors"
          >
            {t("settings.resetToDefault")}
          </button>
          <p className="text-xs text-muted-foreground">{t("settings.autoSaved")}</p>
        </StickyActionBar>
      </div>
    </div>
    </SettingsSearchNavigationProvider>
  );
}

/**
 * Search reveal status/recovery. Rendered inside the target provider, so it
 * reports only this Settings instance's pending request.
 */
function SettingsSearchNotice({
  onReturnToResults,
}: {
  onReturnToResults: () => void;
}) {
  const { phase, missingLabel, retry, dismiss } = useSettingsSearchNavigation();
  const { t } = useI18n();
  if (phase !== "navigating" && phase !== "missing") return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-border bg-muted/40 px-4 py-2 text-sm text-foreground md:px-6"
    >
      {phase === "navigating" ? (
        <span className="text-muted-foreground">{t("settings.searchOpening")}</span>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">
            {missingLabel ? `${missingLabel}: ` : ""}
            {t("settings.searchTargetMissing")}
          </span>
          <button
            type="button"
            onClick={retry}
            className="min-h-[44px] rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("settings.searchRetry")}
          </button>
          <button
            type="button"
            onClick={() => {
              dismiss();
              onReturnToResults();
            }}
            className="min-h-[44px] rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("settings.searchReturnToResults")}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Settings section wrapper
 */
export function SettingsSection({
  title,
  description,
  children,
  searchId,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  /** Stable Settings-search target id; registers a named focus container. */
  searchId?: string;
}) {
  const searchRef = useSettingsSearchTarget(searchId, { label: title });
  return (
    <div
      ref={searchId ? searchRef : undefined}
      data-settings-search-target={searchId}
      tabIndex={searchId ? -1 : undefined}
      className="mb-8"
    >
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>
        {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

/**
 * Settings row component - Mobile optimized
 */
export function SettingsRow({
  label,
  description,
  children,
  searchId,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
  /** Stable Settings-search target id; registers a named focus container. */
  searchId?: string;
}) {
  const searchRef = useSettingsSearchTarget(searchId, { label });
  return (
    <div
      ref={searchId ? searchRef : undefined}
      data-settings-search-target={searchId}
      tabIndex={searchId ? -1 : undefined}
      className="flex flex-col sm:flex-row sm:items-start justify-between py-4 border-b border-border last:border-0 gap-3 sm:gap-4"
    >
      <div className="flex-1">
        <p className="text-sm font-medium text-foreground">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-1">{description}</p>}
      </div>
      <div className="sm:ml-4 flex-shrink-0">{children}</div>
    </div>
  );
}

/**
 * General Settings Component
 */
function GeneralSettings({ onChange }: { onChange: () => void }) {
  const general = useSettingsStore((state) => state.settings.general);
  const updateSettingsCategory = useSettingsStore((state) => state.updateSettingsCategory);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [dataLocation, setDataLocation] = useState<string | null>(null);
  const [isOpeningDataFolder, setIsOpeningDataFolder] = useState(false);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const isDesktop = isTauri();
  const platform = resolveCurrentAppPlatform();
  const isMobilePlatform = platform === "android" || platform === "ios";
  // §2.2: the updater / check-for-updates row is gated through the platform
  // capability registry — real desktop (and Android sideload) only, never the
  // iOS webview where `isTauri()` alone would wrongly expose self-update
  // (App Review guideline 2.5.2; matches storeReleaseReadiness policy).
  const appUpdaterAvailable = usePlatformCapability("app_updater").available;
  const toast = useToast();
  const { t } = useI18n();

  const handleCheckForUpdates = async () => {
    setIsCheckingUpdates(true);
    try {
      const result = await checkForUpdates(true);
      if (result) {
        // Mark this version seen so the startup auto-check won't re-nag about
        // it after the user has manually viewed it here.
        setSkippedVersion(result.latestVersion);
        setUpdateInfo(result);
      } else {
        toast.success("You're on the latest version");
      }
    } catch {
      toast.error("Update check failed", "Could not reach GitHub. Please try again later.");
    } finally {
      setIsCheckingUpdates(false);
    }
  };

  useEffect(() => {
    if (!isDesktop) return;
    let cancelled = false;

    (async () => {
      const { getVersion } = await import("@tauri-apps/api/app");
      const version = await getVersion();
      if (!cancelled) {
        setAppVersion(version);
      }
    })().catch((error) => {
      console.warn("Failed to load app version:", error);
    });

    (async () => {
      const { appDataDir } = await import("@tauri-apps/api/path");
      const path = await appDataDir();
      if (!cancelled) {
        setDataLocation(path);
      }
    })().catch((error) => {
      console.warn("Failed to load app data directory:", error);
    });

    return () => {
      cancelled = true;
    };
  }, [isDesktop]);

  const handleOpenDataFolder = async () => {
    if (!isDesktop) return;

    setIsOpeningDataFolder(true);
    try {
      const resolvedPath = dataLocation ?? (await (await import("@tauri-apps/api/path")).appDataDir());
      const { openPath } = await import("@tauri-apps/plugin-opener");
      await openPath(resolvedPath);
      setDataLocation(resolvedPath);
    } catch (error) {
      console.error("Failed to open data folder:", error);
      toast.error("Failed to open folder", error instanceof Error ? error.message : String(error));
    } finally {
      setIsOpeningDataFolder(false);
    }
  };

  return (
    <>
      <SettingsSection title={t("settings.application")} description={t("settings.applicationDesc")} searchId="general.application">
        <SettingsRow label={t("settings.language")} description={t("settings.languageHelp")} searchId="general.language">
          <select
            className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm min-h-[44px]"
            value={general.language}
            onChange={(e) => {
              updateSettingsCategory("general", { language: e.target.value });
              onChange();
            }}
          >
            <option value="en">English</option>
            <option value="zh">中文</option>
            <option value="es">Español</option>
            <option value="fr">Français</option>
            <option value="de">Deutsch</option>
            <option value="ja">日本語</option>
          </select>
        </SettingsRow>

        <SettingsRow label={t("settings.defaultView")} description={t("settings.defaultViewDesc")} searchId="general.defaultView">
          <select
            className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm min-h-[44px]"
            value={general.defaultView}
            onChange={(e) => {
              updateSettingsCategory("general", {
                defaultView: e.target.value as DefaultStartupView,
              });
              onChange();
            }}
          >
            <option value="queue">{t("settings.viewQueue")}</option>
            <option value="review">{t("settings.viewReview")}</option>
            <option value="documents">{t("settings.viewDocuments")}</option>
            <option value="analytics">{t("settings.viewAnalytics")}</option>
          </select>
        </SettingsRow>

        {/* Not implemented: there is no autosave interval to configure — the app
            persists on change. Rendered disabled rather than silently discarding
            the user's choice. */}
        <SettingsRow
          label={t("settings.autoSaveInterval")}
          description={t("settings.notAvailableYet")}
        >
          <select
            className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg text-sm min-h-[44px] opacity-50 cursor-not-allowed"
            value="30"
            disabled
            aria-label={t("settings.autoSaveInterval")}
            onChange={() => {}}
          >
            <option value="30">{t("settings.autoSaveIntervalSeconds", { count: 30 })}</option>
          </select>
        </SettingsRow>

        <SettingsRow
          label={t("settings.restoreSession")}
          description={t("settings.restoreSessionDesc")}
          searchId="general.restoreSession"
        >
          <Switch
          checked={general.restoreSession}
          aria-label={t("settings.restoreSession")}
          touchTarget
          onCheckedChange={(checked) => {
        updateSettingsCategory("general", { restoreSession: checked });
        onChange();
          }}
        />
        </SettingsRow>

        <SettingsRow
          label={t("settings.residentTabCap")}
          description={t("settings.residentTabCapDesc")}
          searchId="general.residentTabCap"
        >
          <select
            className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg text-sm min-h-[44px]"
            value={String(general.residentTabCap ?? 8)}
            aria-label={t("settings.residentTabCap")}
            onChange={(e) => {
              updateSettingsCategory("general", { residentTabCap: Number(e.target.value) });
              onChange();
            }}
          >
            <option value="4">4</option>
            <option value="8">8</option>
            <option value="12">12</option>
            <option value="20">20</option>
            <option value="0">{t("settings.residentTabCapUnlimited")}</option>
          </select>
        </SettingsRow>

        <SettingsRow
          label={t("settings.readerTabCap")}
          description={t("settings.readerTabCapDesc")}
          searchId="general.readerTabCap"
        >
          <select
            className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg text-sm min-h-[44px]"
            value={String(general.readerTabCap ?? 2)}
            aria-label={t("settings.readerTabCap")}
            onChange={(e) => {
              updateSettingsCategory("general", { readerTabCap: Number(e.target.value) });
              onChange();
            }}
          >
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
            <option value="5">5</option>
            <option value="0">{t("settings.readerTabCapUnlimited")}</option>
          </select>
        </SettingsRow>

        <SettingsRow
          label={t("settings.featurePopups")}
          description={t("settings.featurePopupsDesc")}
          searchId="general.featurePopups"
        >
          <Switch
          checked={general.showFeaturePopups ?? true}
          aria-label="Feature Popups"
          touchTarget
          onCheckedChange={(checked) => {
        updateSettingsCategory("general", { showFeaturePopups: checked });
        onChange();
          }}
        />
        </SettingsRow>

        {isDesktop && appUpdaterAvailable && (
          <SettingsRow label={t("settings.appVersion")} description={t("settings.appVersionDesc")} searchId="general.updates">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">{appVersion ?? t("common.loading")}</span>
              <button
                type="button"
                onClick={handleCheckForUpdates}
                disabled={isCheckingUpdates}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                  "bg-background border border-border hover:bg-muted",
                  "disabled:opacity-60 disabled:cursor-not-allowed"
                )}
              >
                <ArrowsClockwise className={cn("w-3.5 h-3.5", isCheckingUpdates && "animate-spin")} />
                {isCheckingUpdates ? t("settings.checking") : t("settings.checkForUpdates")}
              </button>
            </div>
          </SettingsRow>
        )}
        {updateInfo && (
          <UpdateAvailableDialog update={updateInfo} onClose={() => setUpdateInfo(null)} />
        )}
      </SettingsSection>

      {isMobilePlatform && (
        <SettingsSection title={t("haptics.sectionTitle")} searchId="general.haptics">
          <HapticsSettingsControl />
        </SettingsSection>
      )}

      <SettingsSection title={t("settings.data")} description={t("settings.dataDesc")} searchId="general.data">
        <SettingsRow label={t("settings.dataLocation")} description={t("settings.dataLocationDesc")} searchId="general.dataLocation">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenDataFolder}
              disabled={isOpeningDataFolder}
              className="w-full sm:w-auto px-4 py-2.5 bg-background border border-border rounded-lg hover:bg-muted disabled:opacity-60 disabled:cursor-not-allowed text-sm font-medium min-h-[44px]"
            >
              {isOpeningDataFolder ? t("settings.opening") : t("settings.openFolder")}
            </button>
            {dataLocation && (
              <span className="hidden lg:block text-xs text-muted-foreground truncate max-w-[28rem]" title={dataLocation}>
                {dataLocation}
              </span>
            )}
          </div>
        </SettingsRow>

        {/* Not implemented — no backup-on-exit behavior exists. */}
        <SettingsRow
          label={t("settings.backupOnExit")}
          description={t("settings.notAvailableYet")}
        >
          <Switch checked={false} onCheckedChange={() => {}} disabled aria-label={t("settings.backupOnExit")} touchTarget />
        </SettingsRow>

        {/* Not implemented — backups are not retained by count. */}
        <SettingsRow label={t("settings.maxBackups")} description={t("settings.notAvailableYet")}>
          <input
            type="number"
            value={10}
            disabled
            readOnly
            aria-label={t("settings.maxBackups")}
            className="w-full sm:w-24 px-3 py-2 bg-background border border-border rounded-lg text-sm min-h-[44px] opacity-50 cursor-not-allowed"
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title={t("settings.about")} description={t("settings.openSourceNoticesDesc")} searchId="general.about">
        <Suspense fallback={null}>
          <ThirdPartyNoticesPanel />
        </Suspense>
      </SettingsSection>
    </>
  );
}

/**
 * Maps font family name to CSS font-family value
 */
function getFontFamilyCSS(fontFamily: string): string {
  const systemFonts: Record<string, string> = {
    "system-ui": 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    "sans-serif": 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    monospace:
      '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  };

  if (systemFonts[fontFamily]) {
    return systemFonts[fontFamily];
  }

  // For Google Fonts, use the font name directly with fallbacks
  return `"${fontFamily}", system-ui, sans-serif`;
}

/**
 * Apply font family to document
 */
function applyFontFamily(fontFamily: string): void {
  const root = document.documentElement;
  const cssValue = getFontFamilyCSS(fontFamily);
  root.style.setProperty("--font-family", cssValue);
  root.style.setProperty("--font-family-sans", cssValue);
}

/**
 * Appearance Settings Component
 */
function AppearanceSettings({ onChange }: { onChange: () => void }) {
  const settings = useSettingsStore((state) => state.settings);
  const updateSettingsCategory = useSettingsStore((state) => state.updateSettingsCategory);
  const { t } = useI18n();
  const { toolbarPosition, splitViewSpawn } = settings.interface;
  const companion = settings.interface.companion;
  const platform = resolveCurrentAppPlatform();
  const isMobilePlatform = platform === "android" || platform === "ios";

  // Apply font family when it changes
  useEffect(() => {
    applyFontFamily(settings.appearance.fontFamily);
    loadGoogleFont(settings.appearance.fontFamily);
  }, [settings.appearance.fontFamily]);

  const handleToolbarPositionChange = (value: "top" | "left" | "right") => {
    updateSettingsCategory("interface", { toolbarPosition: value });
    onChange();
  };

  const handleSplitViewSpawnChange = (updates: Partial<typeof splitViewSpawn>) => {
    updateSettingsCategory("interface", { splitViewSpawn: { ...splitViewSpawn, ...updates } });
    onChange();
  };

  return (
    <>
      <SettingsSection title={t("settings.theme")} description={t("settings.themeDesc")} searchId="appearance.theme">
        <ThemePicker />
        <SettingsRow
          label="Animation Quality Governor"
          description="Control frame rate, render scale, and battery impact for animated themes."
          searchId="appearance.performanceGovernor"
        >
          <select
            value={settings.appearance.themeQualityPreset ?? "auto"}
            aria-label="Animation Quality Governor"
            onChange={(e) => {
              updateSettingsCategory("appearance", {
                themeQualityPreset: e.target.value as typeof settings.appearance.themeQualityPreset,
              });
              onChange();
            }}
            className="px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
          >
            <option value="auto">Automatic</option>
            <option value="off">Off (Static only)</option>
            <option value="battery-saver">Battery Saver</option>
            <option value="low">Low (15 FPS)</option>
            <option value="balanced">Balanced (30 FPS)</option>
            <option value="high">High (60 FPS)</option>
            <option value="ultra">Ultra</option>
          </select>
        </SettingsRow>
        <SettingsRow
          label="Theme Backdrop Blur"
          description="Enable translucent glass blur where supported; disable for crisp opaque surfaces or lower GPU use."
          searchId="appearance.backdropBlur"
        >
          <Switch
            checked={settings.appearance.themeBackdropBlurEnabled ?? true}
            aria-label="Theme Backdrop Blur"
            touchTarget
            onCheckedChange={(checked) => {
              updateSettingsCategory("appearance", { themeBackdropBlurEnabled: checked });
              onChange();
            }}
          />
        </SettingsRow>
        <SettingsRow
          label="Ambient Theme Soundscapes"
          description="Optional local soundscapes (off by default; automatically ducks during TTS and media playback)."
          searchId="appearance.ambientSoundscape"
        >
          <Switch
            checked={settings.appearance.soundscapeEnabled ?? false}
            aria-label="Ambient Theme Soundscapes"
            touchTarget
            onCheckedChange={(checked) => {
              updateSettingsCategory("appearance", { soundscapeEnabled: checked });
              onChange();
            }}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Display Mode & E-Ink" description="Monochrome profiles and reader hardware optimizations" searchId="appearance.eink">
        <EinkSettingsPanel />
      </SettingsSection>

      <SettingsSection
        title="Plethora Companion"
        description="An optional ambient bird that occasionally reacts to your reading and study"
        searchId="appearance.companion"
      >
        <SettingsRow
          label="Show the companion bird"
          description="A small, quiet mascot that perches in the corner and sometimes comments on what you're doing. Off by default; never appears in e-ink mode and stays still under reduced motion."
          searchId="appearance.companionEnabled"
        >
          <Switch
          checked={companion?.enabled ?? false}
          aria-label="Show the companion bird"
          touchTarget
          onCheckedChange={(checked) => {
        updateSettingsCategory("interface", {
        companion: { ...companion, enabled: checked },
        });
          }}
        />
        </SettingsRow>
        {companion?.enabled && (
          <>
            <SettingsRow
              label="Speech frequency"
              description="How often the companion may speak up on its own."
              searchId="appearance.companionSpeech"
            >
              <select
                value={companion.speechFrequency}
                onChange={(e) => {
                  updateSettingsCategory("interface", {
                    companion: { ...companion, speechFrequency: e.target.value as typeof companion.speechFrequency },
                  });
                }}
                className="px-3 py-2 rounded-md border border-border bg-background text-foreground"
              >
                <option value="quiet">Quiet</option>
                <option value="normal">Normal</option>
                <option value="chatty">Chatty</option>
              </select>
            </SettingsRow>
            <SettingsRow
              label="Reading comments"
              description="Occasional contextual notes about documents and highlights."
              searchId="appearance.companionComments"
            >
              <Switch
          checked={companion.contextualComments}
          aria-label="Reading comments"
          touchTarget
          onCheckedChange={(checked) => {
        updateSettingsCategory("interface", {
        companion: { ...companion, contextualComments: checked },
        });
          }}
        />
            </SettingsRow>
            <SettingsRow
              label="Study encouragement"
              description="Small celebrations and encouragement while reviewing."
              searchId="appearance.companionEncouragement"
            >
              <Switch
          checked={companion.encouragement}
          aria-label="Study encouragement"
          touchTarget
          onCheckedChange={(checked) => {
        updateSettingsCategory("interface", {
        companion: { ...companion, encouragement: checked },
        });
          }}
        />
            </SettingsRow>
          </>
        )}
      </SettingsSection>

      <SettingsSection
        title="Startup"
        description="The branded launch moment"
        searchId="appearance.startup"
      >
        <SettingsRow
          label={t("settings.interface.startupAnimationLabel")}
          description={t("settings.interface.startupAnimationHelp")}
          searchId="appearance.startupAnimation"
        >
          <Switch
          checked={settings.interface.startupAnimationEnabled}
          aria-label={t("settings.interface.startupAnimationLabel")}
          touchTarget
          onCheckedChange={(checked) => {
        updateSettingsCategory("interface", {
        startupAnimationEnabled: checked,
        });
        onChange();
          }}
        />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title={t("settings.animatedBackdrop")}
        description="Adjust the particle animations for animated themes"
        searchId="appearance.animatedBackdrop"
      >
        <SettingsRow
          label="Enable animated themes"
          description="Show moving background animations for animated themes. Turn off to save battery and reduce CPU/GPU load, especially on laptops and mobile."
          searchId="appearance.animationsEnabled"
        >
          <Switch
          checked={settings.interface.animationsEnabled}
          aria-label="Enable animated themes"
          touchTarget
          onCheckedChange={(checked) => {
        updateSettingsCategory("interface", {
        animationsEnabled: checked,
        });
        onChange();
          }}
        />
        </SettingsRow>

        <SettingsRow
          label="Force reduced motion"
          description="Reduce movement across the app regardless of the operating system setting. Honors the operating-system preference when off."
          searchId="appearance.reducedMotionForce"
        >
          <Switch
            checked={settings.interface.reducedMotionForce}
            aria-label="Force reduced motion"
            touchTarget
            onCheckedChange={(checked) => {
              updateSettingsCategory("interface", { reducedMotionForce: checked });
              onChange();
            }}
          />
        </SettingsRow>

        <SettingsRow
          label="Quiet mode"
          description="Dismiss recognition and celebration surfaces. Learning progress remains visible; no new recognition will be shown until re-enabled."
          searchId="appearance.quietMode"
        >
          <Switch
            checked={settings.interface.quietMode}
            aria-label="Quiet mode"
            touchTarget
            onCheckedChange={(checked) => {
              updateSettingsCategory("interface", { quietMode: checked });
              onChange();
            }}
          />
        </SettingsRow>

        <SettingsRow
          label="Share usage metrics"
          description="Opt in to network reporting of local aggregate counts (sessions, independent checks, delayed reviews). Payloads contain no learner text, documents, answers or identifiers. Off by default."
          searchId="appearance.metricsOptIn"
        >
          <Switch
            checked={settings.interface.metricsOptIn}
            aria-label="Share usage metrics"
            touchTarget
            onCheckedChange={(checked) => {
              updateSettingsCategory("interface", { metricsOptIn: checked });
              onChange();
            }}
          />
        </SettingsRow>

        <div className={settings.interface.animationsEnabled ? "" : "opacity-50 pointer-events-none"}>
          <SettingsRow label="Particle Density" description="How many particles appear on screen" searchId="appearance.particleDensity">
            <div className="flex items-center gap-3">
              <input
                type="range"
                min="0.25"
                max="8"
                step="0.25"
                value={settings.interface.animationFrequency}
                onChange={(e) => {
                  updateSettingsCategory("interface", {
                    animationFrequency: parseFloat(e.target.value),
                  });
                  onChange();
                }}
                className="w-32"
                disabled={!settings.interface.animationsEnabled}
              />
              <NumericInput
                min={0.25}
                max={8}
                step={0.25}
                value={settings.interface.animationFrequency}
                onChange={(value) => {
                  updateSettingsCategory("interface", { animationFrequency: value });
                  onChange();
                }}
                className="w-20 px-2 py-1 rounded border bg-input text-sm"
                disabled={!settings.interface.animationsEnabled}
              />
              <span className="text-sm text-muted-foreground w-12">
                {Math.round(settings.interface.animationFrequency * 100)}%
              </span>
            </div>
          </SettingsRow>

          <SettingsRow label="Brightness" description="How strongly the particles glow and accumulate" searchId="appearance.brightness">
            <div className="flex items-center gap-3">
              <input
                type="range"
                min="1"
                max="100"
                step="1"
                value={settings.interface.animationBrightness}
                onChange={(e) => {
                  updateSettingsCategory("interface", {
                    animationBrightness: parseInt(e.target.value, 10),
                  });
                  onChange();
                }}
                className="w-32"
                disabled={!settings.interface.animationsEnabled}
              />
              <NumericInput
                min={1}
                max={100}
                step={1}
                value={settings.interface.animationBrightness}
                onChange={(value) => {
                  updateSettingsCategory("interface", { animationBrightness: value });
                  onChange();
                }}
                className="w-20 px-2 py-1 rounded border bg-input text-sm"
                disabled={!settings.interface.animationsEnabled}
              />
              <span className="text-sm text-muted-foreground w-12">
                {(settings.interface.animationBrightness / 10).toFixed(1)}x
              </span>
            </div>
          </SettingsRow>
        </div>

        <div className="text-xs text-muted-foreground">
          Extreme values are now allowed. High density and brightness can noticeably increase GPU usage.
        </div>
      </SettingsSection>

      <SettingsSection title={t("settings.typography")} description="Font settings" searchId="appearance.typography">
        <SettingsRow label={t("settings.fontFamily")} description={t("settings.fontFamilyDesc")} searchId="appearance.fontFamily">
          <select
            className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm min-h-[44px]"
            value={settings.appearance.fontFamily}
            onChange={(e) => {
              updateSettingsCategory("appearance", { fontFamily: e.target.value });
              onChange();
            }}
          >
            <optgroup label="Sans Serif">
              <option value="Inter">Inter</option>
              <option value="Outfit">Outfit</option>
              <option value="Nunito">Nunito</option>
              <option value="Poppins">Poppins</option>
              <option value="Open Sans">Open Sans</option>
              <option value="Lato">Lato</option>
              <option value="Rubik">Rubik</option>
              <option value="Lexend">Lexend</option>
              <option value="Sora">Sora</option>
              <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
              <option value="DM Sans">DM Sans</option>
              <option value="Manrope">Manrope</option>
              <option value="Space Grotesk">Space Grotesk</option>
              <option value="Raleway">Raleway</option>
              <option value="Josefin Sans">Josefin Sans</option>
              <option value="Quicksand">Quicksand</option>
              <option value="Montserrat">Montserrat</option>
              <option value="Work Sans">Work Sans</option>
              <option value="Barlow">Barlow</option>
              <option value="Mulish">Mulish</option>
              <option value="Karla">Karla</option>
              <option value="Urbanist">Urbanist</option>
              <option value="Albert Sans">Albert Sans</option>
              <option value="Figtree">Figtree</option>
              <option value="Syne">Syne</option>
            </optgroup>
            <optgroup label="Serif">
              <option value="Merriweather">Merriweather</option>
              <option value="Playfair Display">Playfair Display</option>
              <option value="Lora">Lora</option>
              <option value="Crimson Text">Crimson Text</option>
              <option value="Bitter">Bitter</option>
            </optgroup>
            <optgroup label="Monospace">
              <option value="JetBrains Mono">JetBrains Mono</option>
              <option value="Fira Code">Fira Code</option>
              <option value="Source Code Pro">Source Code Pro</option>
              <option value="IBM Plex Mono">IBM Plex Mono</option>
              <option value="Roboto Mono">Roboto Mono</option>
              <option value="Ubuntu Mono">Ubuntu Mono</option>
              <option value="Inconsolata">Inconsolata</option>
              <option value="Space Mono">Space Mono</option>
              <option value="Courier Prime">Courier Prime</option>
              <option value="DM Mono">DM Mono</option>
              <option value="Anonymous Pro">Anonymous Pro</option>
              <option value="PT Mono">PT Mono</option>
              <option value="Overpass Mono">Overpass Mono</option>
              <option value="Noto Sans Mono">Noto Sans Mono</option>
              <option value="Victor Mono">Victor Mono</option>
              <option value="Red Hat Mono">Red Hat Mono</option>
              <option value="Martian Mono">Martian Mono</option>
              <option value="Oxygen Mono">Oxygen Mono</option>
              <option value="Share Tech Mono">Share Tech Mono</option>
              <option value="Azeret Mono">Azeret Mono</option>
              <option value="Spline Sans Mono">Spline Sans Mono</option>
              <option value="Xanh Mono">Xanh Mono</option>
              <option value="Cutive Mono">Cutive Mono</option>
              <option value="B612 Mono">B612 Mono</option>
              <option value="Nova Mono">Nova Mono</option>
              <option value="Syne Mono">Syne Mono</option>
              <option value="Nanum Gothic Coding">Nanum Gothic Coding</option>
              <option value="Cousine">Cousine</option>
              <option value="Chivo Mono">Chivo Mono</option>
              <option value="Fira Mono">Fira Mono</option>
            </optgroup>
            <optgroup label="Display / Decorative">
              <option value="Comic Neue">Comic Neue</option>
              <option value="Major Mono Display">Major Mono Display</option>
            </optgroup>
            <optgroup label="System">
              <option value="system-ui">System UI</option>
              <option value="serif">System Serif</option>
              <option value="sans-serif">System Sans</option>
              <option value="monospace">System Mono</option>
            </optgroup>
          </select>
        </SettingsRow>

        <SettingsRow label={t("settings.fontSize")} description={t("settings.fontSizeDesc")} searchId="appearance.fontSize">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="12"
              max="20"
              value={settings.appearance.fontSize}
              onChange={(e) => {
                updateSettingsCategory("appearance", { fontSize: parseInt(e.target.value, 10) });
                onChange();
              }}
              className="w-32"
            />
            <span className="text-sm text-muted-foreground w-12">
              {settings.appearance.fontSize}px
            </span>
          </div>
        </SettingsRow>

        {/* Not implemented globally — line height is a per-reader setting. */}
        <SettingsRow label="Line Height" description="Not available yet">
          <select
            className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg text-sm min-h-[44px] opacity-50 cursor-not-allowed"
            value="1.5"
            disabled
            aria-label="Line Height"
            onChange={() => {}}
          >
            <option value="1.5">Normal</option>
          </select>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title={t("settings.display")} description="Display preferences" searchId="appearance.display">
        <SettingsRow
          label={t("settings.interfaceZoom")}
          description={t("settings.interfaceZoomDesc")}
          searchId="appearance.interfaceZoom"
        >
          <InterfaceZoomControl />
        </SettingsRow>

        <SettingsRow
          label="Toolbar Position"
          description="Position of the main toolbar (desktop only)"
          searchId="appearance.toolbarPosition"
        >
          <select
            className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm min-h-[44px]"
            value={toolbarPosition}
            onChange={(e) =>
              handleToolbarPositionChange(e.target.value as "top" | "left" | "right")
            }
          >
            <option value="top">Top</option>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </SettingsRow>

        <SettingsRow
          label="Split View Spawn Gesture"
          description="Mouse gesture to duplicate the active tab into a vertical split"
          searchId="appearance.splitView"
        >
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <select
              className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm min-h-[44px]"
              value={splitViewSpawn.button}
              onChange={(e) =>
                handleSplitViewSpawnChange({ button: Number(e.target.value) as 0 | 1 | 2 })
              }
            >
              <option value={1}>Middle Click (Wheel)</option>
              <option value={2}>Right Click</option>
              <option value={0}>Left Click</option>
            </select>

            <select
              className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm min-h-[44px]"
              value={splitViewSpawn.modifier}
              onChange={(e) =>
                handleSplitViewSpawnChange({
                  modifier: e.target.value as "none" | "ctrl" | "alt" | "shift" | "meta",
                })
              }
            >
              <option value="none">No Modifier</option>
              <option value="ctrl">Ctrl</option>
              <option value="alt">Alt</option>
              <option value="shift">Shift</option>
              <option value="meta">Meta</option>
            </select>
          </div>
        </SettingsRow>

        {isMobilePlatform && (
          <SettingsRow
            label={t("settings.volumeRockerScroll")}
            description={t("settings.volumeRockerScrollDesc")}
            searchId="appearance.volumeRocker"
          >
            <select
              className="w-full sm:w-auto px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm min-h-[44px]"
              value={settings.interface.volumeRockerScroll || "none"}
              onChange={(e) => {
                updateSettingsCategory("interface", {
                  volumeRockerScroll: e.target.value as "none" | "page" | "scroll",
                });
                onChange();
              }}
            >
              <option value="none">Disabled (System Default)</option>
              <option value="page">Page Up / Down (Next/Prev Page)</option>
              <option value="scroll">Smooth Scroll Up / Down</option>
            </select>
          </SettingsRow>
        )}

        <SettingsRow label={t("settings.compactMode")} description={t("settings.compactModeDesc")} searchId="appearance.compactMode">
          <Switch
          checked={settings.interface.compactMode}
          aria-label="Compact Mode"
          touchTarget
          onCheckedChange={(checked) => {
        updateSettingsCategory("interface", { compactMode: checked });
        onChange();
          }}
        />
        </SettingsRow>

        {/* User-configurable expanded sidebar (toolbar rail) width. The
            collapsed rail (icons only) stays fixed at 3rem; this value feeds
            `--toolbar-expanded-w`. Mobile shells don't render the desktop
            toolbar, so the setting has no effect there. */}
        <SettingsRow label={t("settings.sidebarWidth")} description={t("settings.sidebarWidthDesc")} searchId="appearance.sidebarWidth">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="128"
              max="320"
              step="8"
              value={settings.interface.sidebarWidth}
              onChange={(e) => {
                updateSettingsCategory("interface", {
                  sidebarWidth: Number(e.target.value),
                });
                onChange();
              }}
              className="w-32"
              aria-label={t("settings.sidebarWidth")}
            />
            <NumericInput
              min={128}
              max={320}
              step={8}
              value={settings.interface.sidebarWidth}
              onChange={(value) => {
                updateSettingsCategory("interface", { sidebarWidth: value });
                onChange();
              }}
              className="w-20 px-2 py-1 rounded border bg-input text-sm"
            />
            <span className="text-sm text-muted-foreground w-14">
              {(settings.interface.sidebarWidth / 16).toFixed(1)}rem
            </span>
          </div>
        </SettingsRow>
      </SettingsSection>
    </>
  );
}

/** Shown while a lazy section chunk is being fetched. */
function SectionLoadingFallback() {
  return (
    <div className="flex items-center justify-center py-16 text-muted-foreground">
      <div className="w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" aria-label="Loading section" />
    </div>
  );
}

// Wrapper components for settings
function ShortcutSettings({ onChange }: { onChange: () => void }) {
  return <KeyboardShortcutSettings onChange={onChange} />;
}

function AISettings({ onChange }: { onChange: () => void }) {
  return <AIProviderSettings onChange={onChange} />;
}

function ImportExportSettings({ onChange }: { onChange: () => void }) {
  return <ImportExportSettingsComponent onChange={onChange} />;
}

function PrivacySettings({ onChange: _onChange }: { onChange: () => void }) {
  const { isAuthenticated } = useAccountStore();
  const toast = useToast();
  const [showDeleteFlow, setShowDeleteFlow] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const token = useAccountStore.getState().tokens?.accessToken;
      const res = await fetch(`${PLETHORA_API_URL}/v1/auth/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error('Export request failed');
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `plethora-cloud-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Cloud data exported successfully');
    } catch {
      toast.info('Export unavailable — sign in and connect to Plethora cloud to export your account data');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Privacy Center — renders the full disclosure registry (Change C §4.1) */}
      <SettingsSearchTarget id="privacy.center" label="Privacy Center">
        <Suspense fallback={null}>
          <PrivacyCenter />
        </Suspense>
      </SettingsSearchTarget>

      {/* Privacy Architecture Guarantee */}
      <div className="p-6 bg-card border rounded-lg space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
            <Shield className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-foreground">Zero-Knowledge Privacy Guarantee</h3>
            <p className="text-sm text-muted-foreground">Local-first, client-side encrypted architecture</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Plethora is built around client-side privacy. Your reading habits, annotations, flashcards, and notes are never sold or trained on. Cloud sync is end-to-end encrypted with AES-256-GCM before leaving your device.
        </p>
      </div>

      {/* Retain export and deletion for existing accounts even when registration is closed. */}
      {(isAuthenticated || isPlethoraCloudAvailable()) && (
        <div className="p-6 bg-card border rounded-lg space-y-3">
          <SettingsSearchTarget id="privacy.exportCloudData" label="Machine-Readable Data Export">
            <h3 className="text-base font-semibold text-foreground">Machine-Readable Data Export</h3>
          </SettingsSearchTarget>
          <p className="text-sm text-muted-foreground">
            Download a full, unencrypted JSON archive of your cloud account data, devices, and metadata.
          </p>
          <button
            onClick={handleExportData}
            disabled={isExporting}
            className="px-4 py-2 bg-primary/10 text-primary hover:bg-primary/20 rounded-lg text-sm font-medium transition-colors"
          >
            {isExporting ? 'Exporting…' : 'Export Cloud Data (JSON)'}
          </button>
        </div>
      )}

      {/* In-App Account Deletion (hidden when Plethora Cloud is unavailable) */}
      {(isAuthenticated || isPlethoraCloudAvailable()) && (
        <div className="p-6 bg-destructive/5 border border-destructive/20 rounded-lg space-y-3">
          <SettingsSearchTarget id="privacy.deleteAccount" label="Delete Account & Wipe Cloud Storage">
            <h3 className="text-base font-semibold text-destructive">Delete Account & Wipe Cloud Storage</h3>
          </SettingsSearchTarget>
          <p className="text-sm text-muted-foreground">
            Permanently delete your user account and all cloud data (sessions, devices, tokens,
            synced data). Your local on-device library is retained; an Apple subscription is not
            cancelled by deleting your account. This action cannot be undone.
          </p>
          <button
            onClick={() => setShowDeleteFlow(true)}
            disabled={!isAuthenticated}
            className="px-4 py-2 bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors"
          >
            Delete Account & Erase Cloud Data
          </button>
        </div>
      )}

      {(isAuthenticated || isPlethoraCloudAvailable()) && showDeleteFlow && (
        <DeleteAccountFlow open onClose={() => setShowDeleteFlow(false)} />
      )}
    </div>
  );
}
