import { useResolvedThemeAppearance } from '../../themes/appearanceContext';
import { useRegisterMobileAssistant } from "../assistant/mobile/MobileAssistantContext";
import { buildRssAssistantContext } from "./rssAssistantContext";
import { rssReadingStyle, filterRssArticles, sortRssArticles } from "../../types/rssCustomization";
import { emitUserInteraction } from "../../lib/feedback/orchestrator";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowLeft,
  ArrowsClockwise,
  ArrowSquareIn,
  ArrowSquareOut,
  BookmarkSimple,
  Brain,
  CheckCircle,
  CheckSquare,
  DotsSixVertical,
  DotsThreeVertical,
  Download,
  Eye,
  EyeSlash,
  Folder,
  Gear,
  Globe,
  GraduationCap,
  Graph,
  Keyboard,
  Link,
  ListChecks,
  MagnifyingGlass,
  Newspaper,
  Plus,
  Rss,
  Scroll,
  Star,
  Tag,
  TextT,
  Trash,
  X,
} from "@phosphor-icons/react";
import {
  Feed,
  FeedItem,
  getSubscribedFeeds,
  getSubscribedFeedsAuto,
  fetchFeed,
  subscribeToFeed,
  subscribeToFeedAuto,
  unsubscribeFromFeedAuto,
  markItemReadAuto,
  markFeedReadAuto,
  toggleItemFavoriteAuto,
  getFeedFolders,
  importOpmlAuto,
  importOPML,
  exportOpmlAuto,
  syncFeedToTauri,
  formatFeedDate,
  setRssPreferencesAuto,
  getRssPreferencesAuto,
  fetchArticleFullContent,
  type RssUserPreference,
  cleanupOldRssArticlesAuto,
  getFeedIcon,
  mapWithConcurrency,
} from "../../api/rss";
import { type ScrollFeedScope, ALL_FEEDS_SCOPE, feedsScope } from "../../api/rss-scroll-scope";
import {
  type ReadingList,
  getReadingListsAuto,
  createReadingListAuto,
  updateReadingListAuto,
  deleteReadingListAuto,
  duplicateReadingListAuto,
} from "../../api/rss-reading-lists";
import { CreateEditReadingListDialog } from "./readingLists/CreateEditReadingListDialog";
import { ReadingListPanel } from "./readingLists/ReadingListPanel";
import {
  getArticleSmartFeedMemberships,
  getSmartFeedArticles,
  type CreateSmartFeedInput,
  type SmartFeedArticleItem,
  type SmartFeedArticlesResponse,
  type SmartFeedBadge,
  type SmartFeedClusterMember,
  type SmartFeedFeedbackType,
  type SmartFeedMatchDecision,
  type SmartFeedSortOrder,
  type SmartFeedWithStats,
  type UpdateSmartFeedInput,
} from "../../api/rss-smart-feeds";
import { useSmartFeedsStore } from "../../stores/smartFeedsStore";
import { SmartFeedsSidebarSection } from "./smartFeeds/SmartFeedsSidebarSection";
import { SmartFeedDialog } from "./smartFeeds/SmartFeedDialog";
import { SmartFeedHeaderBar } from "./smartFeeds/SmartFeedHeaderBar";
import { SmartFeedArticleExtras } from "./smartFeeds/SmartFeedArticleExtras";
import { useSettingsStore } from "../../stores/settingsStore";
import { RSSCustomizationPanel, RSSUserPreferenceUpdate } from "./RSSCustomizationPanel";
import { NewsletterDirectory } from "../newsletter/NewsletterDirectory";
import { NewsletterUrlImporter } from "../newsletter/NewsletterUrlImporter";
import { RSSScrollMode } from "./RSSScrollMode";
import { RSSFullContentView } from "./RSSFullContentView";
import { FeedSettingsDialog } from "./FeedSettingsDialog";
import { MagazineLayout, GridLayout } from "./ArticleLayouts";
import { RSSListArticleCard } from "./RSSListArticleCard";
import { iconButtonVariants } from "../md3/IconButton";
import { useI18n } from "../../lib/i18n";
import { isTauri, openExternal } from "../../lib/tauri";
import { sanitizeHtml } from "../common/RichContentRenderer";
import { useMobileShell } from "../../hooks/useMobileShell";
import { useToast } from "../common/Toast";
import { TrainingMenu } from "./TrainingMenu";
import { KeyboardShortcutProvider } from "./KeyboardShortcutProvider";
import { usePaletteActionListener, usePaletteContextProvider } from "../../commandPalette/paletteActionEvents";
import { useDestinationAction } from "../../commandPalette/destinationActions";
import { KeyboardHelpOverlay } from "./KeyboardHelpOverlay";
import { AnnotationsPanel } from "./AnnotationsPanel";
import { RSSDashboard } from "./RSSDashboard";
import { ContextMenu, ContextMenuItemType, type ContextMenuItem } from "../common/ContextMenu";
import { useSurfaceMenu } from "../../hooks/useSurfaceMenu";
import {
  rssArticleMenuItemIds,
  rssFeedMenuItemIds,
} from "../../lib/contextMenus";
import { useRssSelectionMenu } from "./useRssSelectionMenu";
import { useEmbeddedImageViewer } from "../viewer/useEmbeddedImageViewer";
import { SearchResults } from "./SearchResults";
import { OriginalView } from "./OriginalView";
import { StoryView } from "./StoryView";
import { StoryViewModeSwitcher, type StoryViewMode } from "./StoryViewModeSwitcher";
import { ManageTrainingView } from "./ManageTrainingView";
import { DiscoverSitesPanel } from "./DiscoverSitesPanel";
import { TagInput } from "./TagInput";
import { TagManagementView } from "./TagManagementView";
import { searchArticlesAuto, type RssSearchResult } from "../../api/rss-search";
import { markArticleUnreadAuto, migrateFoldersFromLocalStorageAuto } from "../../api/rss-folders";
import { useClassifiersStore } from "../../stores/classifiersStore";
import { useTagsStore } from "../../stores/tagsStore";
import { useCollectionStore } from "../../stores/collectionStore";
import { useRssStudyStore } from "../../stores/rssStudyStore";
import { useQueueStore } from "../../stores/queueStore";
import { useTabsStore } from "../../stores/tabsStore";
import { useIsActiveTab } from "../common/Tabs";
import { cn } from "../../utils";
import { SemanticGraphPanel } from "../review/SemanticGraphPanel";
import { PullToRefresh } from "../mobile/PullToRefresh";
import {
  coalesceRssRefresh,
  refreshFeedsWithConcurrency,
  summarizeRssRefresh,
  type RssBulkRefreshResult,
} from "./rssBulkRefresh";
import { useDocumentStore } from "../../stores/documentStore";
import { useToastExtract } from "../../hooks/useToastExtract";
import { CreateExtractDialog } from "../extracts/CreateExtractDialog";
import { FlashcardStudioModal } from "../review/FlashcardStudioModal";
import { LearnThisProposalSheet } from "../learn/LearnThisProposalSheet";
import { ensureRssArticleDocument } from "./rssArticleDocument";
import { usePassageScoring } from "../viewer/passageScoring/usePassageScoring";
import { PassageScoreOverlay } from "../viewer/passageScoring/PassageScoreOverlay";
import { DomBlockPassageAdapter } from "../viewer/passageScoring/adapters/domBlocks";
import { buildRenderedSourceText } from "../viewer/passageScoring/adapters/sourceText";
import { sha256Short } from "../viewer/passageScoring/hash";
import type { PassageActionHandlers } from "../viewer/passageScoring/usePassageScoring";
import type { PassageAdapter, PassageLocator } from "../viewer/passageScoring/types";

type ViewMode = "all" | "unread" | "favorites" | "search";

// Default auto-refresh interval in milliseconds (5 minutes)
const DEFAULT_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

export function RSSReader() {
  const { t } = useI18n();
  const toast = useToast();
  const { settings } = useSettingsStore();
  // Only refresh feeds while this tab is the active, foreground tab — background
  // tabs stay mounted (display:none) so without this the 5-min network refresh
  // would run forever in any open-but-inactive RSS tab, burning CPU/battery.
  const isActiveTab = useIsActiveTab();
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [selectedFeed, setSelectedFeed] = useState<Feed | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [items, setItems] = useState<Array<{ feed: Feed; item: FeedItem }>>([]);
  const [selectedItem, setSelectedItem] = useState<FeedItem | null>(null);
  useRegisterMobileAssistant(useMemo(() => buildRssAssistantContext(selectedItem), [selectedItem]), { revision: selectedItem?.id ?? "rss" });
  const [selectedItemFeed, setSelectedItemFeed] = useState<Feed | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("all");
  const [lastNonSearchViewMode, setLastNonSearchViewMode] = useState<ViewMode>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showUrlImport, setShowUrlImport] = useState(false);
  const [showCustomization, setShowCustomization] = useState(false);
  // More-options dropdown (the cog). Hover-only previously, now also click/tap-toggle
  // so the menu is reachable on touch devices and by keyboard.
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const optionsMenuRef = useRef<HTMLDivElement | null>(null);
  const [showNewsletterDirectory, setShowNewsletterDirectory] = useState(false);
  const [newFeedUrl, setNewFeedUrl] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [folders, setFolders] = useState(getFeedFolders());
  const [preferences, setPreferences] = useState<RssUserPreference | null>(null);
  const [isAutoRefreshing, setIsAutoRefreshing] = useState(false);
  const [lastAutoRefresh, setLastAutoRefresh] = useState<Date | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<"idle" | "syncing" | "success" | "error">(
    "idle"
  );
  const [scrollMode, setScrollMode] = useState(false);
  // The feed scope for the current/next scroll session. Defaults to "all".
  // Set by section scroll entry, ad-hoc select, and Reading List launch.
  const [scrollScope, setScrollScope] = useState<ScrollFeedScope>(ALL_FEEDS_SCOPE);
  // Ad-hoc select mode: lets the user pick any combination of feeds/folders
  // and either scroll them immediately or save them as a Reading List.
  const [selectMode, setSelectMode] = useState(false);
  const [selectedFeedIds, setSelectedFeedIds] = useState<Set<string>>(new Set());
  // Reading Lists: persisted saved selections, surfaced in a sidebar panel.
  const [readingLists, setReadingLists] = useState<ReadingList[]>([]);
  const [readingListDialogOpen, setReadingListDialogOpen] = useState(false);
  const [editingReadingList, setEditingReadingList] = useState<ReadingList | null>(null);
  // Pre-fill for "save current selection / section as a Reading List".
  const [dialogPrefill, setDialogPrefill] = useState<{ name: string; feedIds: string[] } | null>(null);
  // When non-null, the items list shows articles from this Reading List's
  // feeds (launch-into-list). Cleared on any sidebar navigation.
  const [activeReadingListFeeds, setActiveReadingListFeeds] = useState<{
    id: string;
    name: string;
    feedIds: Set<string>;
  } | null>(null);

  // Smart Feeds state
  const smartFeeds = useSmartFeedsStore((s) => s.smartFeeds);
  const smartFeedProgressById = useSmartFeedsStore((s) => s.progressByFeedId);
  const smartFeedCapabilities = useSmartFeedsStore((s) => s.capabilities);
  const pendingFeedbackByFeed = useSmartFeedsStore((s) => s.pendingFeedbackByFeed);
  const loadSmartFeeds = useSmartFeedsStore((s) => s.loadSmartFeeds);
  const loadSmartFeedCapabilities = useSmartFeedsStore((s) => s.loadCapabilities);
  const bindSmartFeedEvents = useSmartFeedsStore((s) => s.bindTauriEvents);
  const createSmartFeed = useSmartFeedsStore((s) => s.createSmartFeed);
  const updateSmartFeed = useSmartFeedsStore((s) => s.updateSmartFeed);
  const deleteSmartFeed = useSmartFeedsStore((s) => s.deleteSmartFeed);
  const evaluateSmartFeed = useSmartFeedsStore((s) => s.evaluateSmartFeed);
  const cancelSmartFeedEvaluation = useSmartFeedsStore((s) => s.cancelEvaluation);
  const submitSmartFeedFeedback = useSmartFeedsStore((s) => s.submitFeedback);
  const clearPendingFeedbackForFeed = useSmartFeedsStore((s) => s.clearPendingFeedbackForFeed);
  const exportSmartFeeds = useSmartFeedsStore((s) => s.exportAll);
  const importSmartFeedsPayload = useSmartFeedsStore((s) => s.importPayload);

  const [activeSmartFeedId, setActiveSmartFeedId] = useState<string | null>(null);
  const [activeSmartFeedBucket, setActiveSmartFeedBucket] =
    useState<SmartFeedMatchDecision>("INCLUDE");
  const [activeSmartFeedSort, setActiveSmartFeedSort] = useState<SmartFeedSortOrder | null>(null);
  const [activeSmartFeedGroupStories, setActiveSmartFeedGroupStories] = useState<boolean | null>(
    null,
  );
  const [activeSmartFeedData, setActiveSmartFeedData] = useState<SmartFeedArticlesResponse | null>(
    null,
  );
  const [smartFeedDialogOpen, setSmartFeedDialogOpen] = useState(false);
  const [editingSmartFeed, setEditingSmartFeed] = useState<SmartFeedWithStats | null>(null);
  const [smartFeedToast, setSmartFeedToast] = useState<{
    message: string;
    smartFeedId: string;
    articleId: string;
    canUndo: boolean;
  } | null>(null);
  const [selectedArticleSmartMemberships, setSelectedArticleSmartMemberships] = useState<
    SmartFeedBadge[]
  >([]);

  const activeSmartFeed = useMemo(
    () =>
      activeSmartFeedId
        ? smartFeeds.find((f) => f.id === activeSmartFeedId) ??
          activeSmartFeedData?.smart_feed ??
          null
        : null,
    [activeSmartFeedId, smartFeeds, activeSmartFeedData?.smart_feed],
  );

  const smartFeedArticleMetaById = useMemo(() => {
    const map = new Map<string, SmartFeedArticleItem>();
    if (activeSmartFeedData) {
      for (const art of activeSmartFeedData.articles) {
        map.set(art.article_id, art);
      }
    }
    return map;
  }, [activeSmartFeedData]);

  const refreshActiveSmartFeedArticles = useCallback(
    async (
      feedId: string,
      bucket: SmartFeedMatchDecision,
      sortOrder?: SmartFeedSortOrder | null,
      groupStories?: boolean | null,
      search?: string,
    ) => {
      try {
        const resp = await getSmartFeedArticles(feedId, {
          bucket,
          sort_order: sortOrder ?? undefined,
          group_similar_stories: groupStories ?? undefined,
          search: search?.trim() ? search.trim() : undefined,
        });
        setActiveSmartFeedData(resp);
      } catch (err) {
        console.error("Failed to load Smart Feed articles:", err);
      }
    },
    [],
  );

  useEffect(() => {
    void loadSmartFeeds();
    void loadSmartFeedCapabilities();
    void bindSmartFeedEvents();
  }, [loadSmartFeeds, loadSmartFeedCapabilities, bindSmartFeedEvents]);

  useEffect(() => {
    if (!activeSmartFeedId) {
      setActiveSmartFeedData(null);
      return;
    }
    void refreshActiveSmartFeedArticles(
      activeSmartFeedId,
      activeSmartFeedBucket,
      activeSmartFeedSort,
      activeSmartFeedGroupStories,
      searchQuery,
    );
  }, [
    activeSmartFeedId,
    activeSmartFeedBucket,
    activeSmartFeedSort,
    activeSmartFeedGroupStories,
    searchQuery,
    refreshActiveSmartFeedArticles,
  ]);

  const activeSmartFeedProgressPhase = activeSmartFeedId
    ? smartFeedProgressById[activeSmartFeedId]?.phase
    : undefined;
  useEffect(() => {
    if (activeSmartFeedId && activeSmartFeedProgressPhase === "completed") {
      void refreshActiveSmartFeedArticles(
        activeSmartFeedId,
        activeSmartFeedBucket,
        activeSmartFeedSort,
        activeSmartFeedGroupStories,
        searchQuery,
      );
    }
  }, [
    activeSmartFeedId,
    activeSmartFeedProgressPhase,
    activeSmartFeedBucket,
    activeSmartFeedSort,
    activeSmartFeedGroupStories,
    searchQuery,
    refreshActiveSmartFeedArticles,
  ]);

  useEffect(() => {
    const artId = selectedItem?.id;
    if (!artId) {
      setSelectedArticleSmartMemberships([]);
      return;
    }
    let cancelled = false;
    getArticleSmartFeedMemberships([artId])
      .then((badgesByArticle) => {
        if (!cancelled) {
          setSelectedArticleSmartMemberships(badgesByArticle[artId] ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) setSelectedArticleSmartMemberships([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedItem?.id, smartFeeds]);

  // Load reading lists on mount.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const lists = await getReadingListsAuto();
        if (!cancelled) setReadingLists(lists);
      } catch (err) {
        console.warn("Failed to load reading lists:", err);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const reloadReadingLists = useCallback(async () => {
    try {
      const lists = await getReadingListsAuto();
      setReadingLists(lists);
    } catch (err) {
      console.warn("Failed to reload reading lists:", err);
    }
  }, []);

  // ---- Select-mode helpers ----
  const toggleFeedSelected = useCallback((feedId: string) => {
    setSelectedFeedIds((prev) => {
      const next = new Set(prev);
      if (next.has(feedId)) next.delete(feedId);
      else next.add(feedId);
      return next;
    });
  }, []);

  const toggleFolderSelected = useCallback((folderFeedIds: string[]) => {
    setSelectedFeedIds((prev) => {
      const next = new Set(prev);
      const allSelected = folderFeedIds.every((id) => next.has(id));
      if (allSelected) {
        folderFeedIds.forEach((id) => next.delete(id));
      } else {
        folderFeedIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, []);

  const exitSelectMode = useCallback(() => {
    setSelectMode(false);
    setSelectedFeedIds(new Set());
  }, []);

  const handleScrollSelected = useCallback(() => {
    const ids = Array.from(selectedFeedIds);
    if (ids.length === 0) return;
    const scope = feedsScope(ids, (n) => t("rssReader.feedsCount", { count: n }));
    setScrollScope(scope);
    setScrollMode(true);
    exitSelectMode();
  }, [selectedFeedIds, exitSelectMode, t]);

  const openSaveAsDialog = useCallback((prefill: { name: string; feedIds: string[] }) => {
    setEditingReadingList(null);
    setDialogPrefill(prefill);
    setReadingListDialogOpen(true);
  }, []);

  const openEditDialog = useCallback((list: ReadingList) => {
    setEditingReadingList(list);
    setDialogPrefill({ name: list.name, feedIds: list.feed_ids });
    setReadingListDialogOpen(true);
  }, []);

  const handleSaveReadingList = useCallback(async (name: string, feedIds: string[]) => {
    try {
      if (editingReadingList) {
        await updateReadingListAuto(editingReadingList.id, { name, feedIds });
      emitUserInteraction("library.action-committed");
      } else {
        await createReadingListAuto({ name, feedIds });
      emitUserInteraction("library.action-committed");
      }
      await reloadReadingLists();
      setReadingListDialogOpen(false);
      setEditingReadingList(null);
      setDialogPrefill(null);
      // If we just saved an ad-hoc selection, exit select mode.
      if (selectMode) exitSelectMode();
    } catch (err) {
      console.error("Failed to save reading list:", err);
    }
  }, [editingReadingList, reloadReadingLists, selectMode, exitSelectMode]);

  const handleDeleteReadingList = useCallback(async (list: ReadingList) => {
    try {
      await deleteReadingListAuto(list.id);
      emitUserInteraction("library.action-committed");
      await reloadReadingLists();
    } catch (err) {
      console.error("Failed to delete reading list:", err);
    }
  }, [reloadReadingLists]);

  const handleDuplicateReadingList = useCallback(async (list: ReadingList) => {
    try {
      await duplicateReadingListAuto(list.id);
      emitUserInteraction("library.action-committed");
      await reloadReadingLists();
    } catch (err) {
      console.error("Failed to duplicate reading list:", err);
    }
  }, [reloadReadingLists]);

  const handleLaunchReadingListScroll = useCallback((list: ReadingList) => {
    setScrollScope({ kind: "readingList", readingListId: list.id, label: list.name });
    setScrollMode(true);
  }, []);

  const handleLaunchReadingListList = useCallback((list: ReadingList) => {
    // Show the combined article list for the list's feeds. We store the list's
    // feed ids in `activeReadingListFeeds` and the items memo filters to them
    // when viewMode is "all" (see the items memo branch below).
    const ids = new Set(list.feed_ids);
    const listFeeds = feeds.filter((f) => ids.has(f.id));
    if (listFeeds.length === 0) return;
    setSelectedFeed(null);
    setSelectedFolderId(null);
    setActiveSmartFeedId(null);
    setActiveReadingListFeeds({ id: list.id, name: list.name, feedIds: ids });
    handleViewModeChange("all");
  }, [feeds]);
  const [mobileView, setMobileView] = useState<"feeds" | "items" | "reader">("items");
  const [showFeedSettings, setShowFeedSettings] = useState(false);
  const [feedSettingsFeed, setFeedSettingsFeed] = useState<Feed | null>(null);
  const [showFullContent, setShowFullContent] = useState(false);

  // NewsBlur features state
  const [storyViewMode, setStoryViewMode] = useState<StoryViewMode>("feed");
  const [articleLayout, setArticleLayout] = useState<"list" | "magazine" | "grid">("list");
  const [showTrainingMenu, setShowTrainingMenu] = useState(false);
  const [trainingMenuPosition, setTrainingMenuPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showKeyboardHelp, setShowKeyboardHelp] = useState(false);
  const [showManageTraining, setShowManageTraining] = useState(false);
  const [showDiscoverSites, setShowDiscoverSites] = useState(false);
  const [showAnnotations, setShowAnnotations] = useState(false);
  const [searchResults, setSearchResults] = useState<RssSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [_showReadStories, setShowReadStories] = useState(false);
  const [draggedFeedId, setDraggedFeedId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);
  const [draggedFeedTitle, setDraggedFeedTitle] = useState<string | null>(null);
  const { intelligenceFilter, showDisliked, setIntelligenceFilter, toggleShowDisliked } = useClassifiersStore();
  const { tags, loadTags, loadArticleTags, articleTags, setTagFilter, selectedTagFilter } = useTagsStore();
  const [showTagInput, setShowTagInput] = useState(false);
  const [showTagManagement, setShowTagManagement] = useState(false);
  const [selectedArticleTags, setSelectedArticleTags] = useState<import("../../api/rss-tags").RssTag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(new Set());

  const rssStudy = useRssStudyStore();
  const [isSemanticGraphOpen, setSemanticGraphOpen] = useState(false);
  const [embeddingConfig, setEmbeddingConfig] = useState<any>(undefined);
  const [userClosedReader, setUserClosedReader] = useState(false);
  // Articles marked read during the active unread browsing session. In unread
  // view these stay in the list (shown as read) until the user switches view,
  // selects another feed/folder, or explicitly refreshes — selecting an
  // article must not yank its row out from under the cursor.
  const [sessionReadItemIds, setSessionReadItemIds] = useState<Set<string>>(new Set());

  const unreadCount = feeds.reduce((acc, feed) => acc + feed.unreadCount, 0);
  const groupedFeeds = useMemo(() => {
    const sections: Array<{ id: string; name: string; feeds: Feed[]; isFolder: boolean; folderId?: string }> = [];
    const assigned = new Set<string>();

    folders.forEach((folder) => {
      const folderFeeds = folder.feeds
        .map((feedId) => feeds.find((feed) => feed.id === feedId))
        .filter((feed): feed is Feed => Boolean(feed));
      if (folderFeeds.length > 0) {
        sections.push({ id: folder.id, name: folder.name, feeds: folderFeeds, isFolder: true, folderId: folder.id });
        folderFeeds.forEach((feed) => assigned.add(feed.id));
      }
    });

    const categoryMap = new Map<string, Feed[]>();
    feeds.forEach((feed) => {
      if (assigned.has(feed.id)) {
        return;
      }
      if (feed.category) {
        const list = categoryMap.get(feed.category) ?? [];
        list.push(feed);
        categoryMap.set(feed.category, list);
        assigned.add(feed.id);
      }
    });

    Array.from(categoryMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([category, categoryFeeds]) => {
        sections.push({
          id: `category-${category}`,
          name: category,
          feeds: categoryFeeds,
          isFolder: false,
        });
      });

    const ungrouped = feeds.filter((feed) => !assigned.has(feed.id));

    return { sections, ungrouped };
  }, [feeds, folders]);

  useEffect(() => {
    setUserClosedReader(false);
    // Fresh unread session scope: switching view mode, feed, or folder resets
    // the retained session-read list.
    setSessionReadItemIds(new Set());
  }, [selectedFeed?.id, selectedFolderId, viewMode]);

  const queueItems = useQueueStore((state) => state.items);
  const loadQueue = useQueueStore((state) => state.loadQueue);

  useEffect(() => {
    (async () => {
      try {
        const { invokeCommand } = await import("../../lib/tauri");
        const config = await invokeCommand<any>("get_embedding_config");
        setEmbeddingConfig(config ?? undefined);
      } catch (_e) { /* non-critical */ }
    })();
  }, []);

  useEffect(() => {
    if (isSemanticGraphOpen && queueItems.length === 0) {
      loadQueue(true);
    }
  }, [isSemanticGraphOpen, queueItems.length, loadQueue]);

  useEffect(() => {
    if (rssStudy.activeArticleToView && feeds.length > 0) {
      const targetId = rssStudy.activeArticleToView;
      for (const feed of feeds) {
        const found = feed.items.find(
          (i) =>
            i.id === targetId ||
            i.id.replace("rss-", "") === targetId.replace("rss-", "")
        );
        if (found) {
          setSelectedFeed(feed);
          setSelectedItem(found);
          setSelectedItemFeed(feed);
          rssStudy.setActiveArticleToView(null);
          break;
        }
      }
    }
  }, [rssStudy.activeArticleToView, feeds]);

  const isMobile = useMobileShell();

  // Close the options (cog) dropdown when clicking outside of it.
  useEffect(() => {
    if (!showOptionsMenu) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (optionsMenuRef.current && !optionsMenuRef.current.contains(e.target as Node)) {
        setShowOptionsMenu(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [showOptionsMenu]);

  // Reference to the auto-refresh interval
  const autoRefreshIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const syncFeedbackTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const rssListParentRef = useRef<HTMLDivElement | null>(null);
  const inFlightRssRefreshRef = useRef<Promise<RssBulkRefreshResult> | null>(null);

  const scheduleSyncFeedbackReset = useCallback((delayMs = 3500) => {
    if (syncFeedbackTimeoutRef.current) {
      clearTimeout(syncFeedbackTimeoutRef.current);
      syncFeedbackTimeoutRef.current = null;
    }
    syncFeedbackTimeoutRef.current = setTimeout(() => {
      setSyncFeedback("idle");
      syncFeedbackTimeoutRef.current = null;
    }, delayMs);
  }, []);

  // Apply preferences when saved
  const handleSavePreferences = async (newPreferences: RSSUserPreferenceUpdate) => {
    const saved = await setRssPreferencesAuto(newPreferences, selectedFeed?.id);
    setPreferences(saved);
  };

  useEffect(() => {
    let cancelled = false;
    setPreferences(null);
    getRssPreferencesAuto(selectedFeed?.id).then(loaded => { if (!cancelled) setPreferences(loaded); })
      .catch(error => console.error("Failed to load preferences:", error));
    return () => { cancelled = true; };
  }, [selectedFeed?.id]);

  const activeCollectionId = useCollectionStore((s) => s.activeCollectionId);
  useEffect(() => {
    (async () => {
      await loadFeeds();
    })();
  }, [activeCollectionId]);

  const applyFilterPreferences = useCallback((list: Array<{ feed: Feed; item: FeedItem }>) =>
    filterRssArticles(list, preferences ?? {}), [preferences]);
  const applySortingPreferences = useCallback((list: Array<{ feed: Feed; item: FeedItem }>) =>
    sortRssArticles(list, preferences ?? {}), [preferences]);
  useEffect(() => {
    const allFeedItems = feeds.flatMap((feed) => feed.items.map((item) => ({ feed, item })));

    // Intelligence filter: hide disliked articles (negative score) unless showDisliked is on
    const applyIntelligenceFilter = (list: Array<{ feed: Feed; item: FeedItem }>) => {
      if (showDisliked) return list;
      return list.filter(({ item }) => {
        const score = item.intelligenceScore;
        if (score == null) return true; // unscored articles pass through
        return score >= 0;
      });
    };

    let resultList: Array<{ feed: Feed; item: FeedItem }> = [];

    if (activeSmartFeedId) {
      const artFeedMap = new Map<string, Feed>();
      const artItemMap = new Map<string, FeedItem>();
      feeds.forEach((f) => {
        artFeedMap.set(f.id, f);
        f.items.forEach((it) => artItemMap.set(it.id, it));
      });
      const sfEntries = (activeSmartFeedData?.articles ?? []).map((sfArt) => {
        const nowIso = sfArt.published_date ?? sfArt.date_added;
        const liveFeed: Feed = artFeedMap.get(sfArt.feed_id) ?? {
          id: sfArt.feed_id,
          title: sfArt.feed_title || t("smartFeeds.unknownFeed"),
          description: "",
          link: sfArt.url,
          feedUrl: sfArt.url,
          lastUpdated: nowIso,
          lastFetched: nowIso,
          updateInterval: 60,
          subscribeDate: nowIso,
          items: [],
          unreadCount: 0,
        };
        const liveItem = artItemMap.get(sfArt.article_id);
        const item: FeedItem = liveItem
          ? {
              ...liveItem,
              read: sfArt.is_read || liveItem.read,
              fullContent: liveItem.fullContent ?? sfArt.full_content ?? undefined,
            }
          : {
              id: sfArt.article_id,
              feedId: sfArt.feed_id,
              title: sfArt.title,
              link: sfArt.url,
              description: sfArt.summary ?? sfArt.content ?? "",
              content: sfArt.content ?? sfArt.summary ?? "",
              fullContent: sfArt.full_content ?? undefined,
              pubDate: nowIso,
              author: sfArt.author ?? undefined,
              categories: sfArt.categories,
              read: sfArt.is_read,
              favorite: false,
              guid: sfArt.guid ?? undefined,
            };
        return { feed: liveFeed, item };
      });
      setItems(sfEntries);
      return;
    }

    if (viewMode === "all") {
      let items: Array<{ feed: Feed; item: FeedItem }> = [];
      if (selectedFeed) {
        items = selectedFeed.items.map((item) => ({ feed: selectedFeed, item }));
      } else if (selectedFolderId) {
        const targetSection = groupedFeeds.sections.find((s) => s.id === selectedFolderId);
        if (targetSection) {
          items = targetSection.feeds.flatMap((f) => f.items.map((item) => ({ feed: f, item })));
        }
      } else if (activeReadingListFeeds) {
        items = allFeedItems.filter(({ feed }) => activeReadingListFeeds.feedIds.has(feed.id));
      } else {
        items = allFeedItems;
      }
      if (intelligenceFilter === "focus") {
        items = items.filter(({ item }) => (item.intelligenceScore ?? 0) > 0);
      }
      resultList = applyIntelligenceFilter(items);
    } else if (viewMode === "unread") {
      // Keep articles read during the active session (and the current
      // selection) in the list so rows don't vanish mid-read.
      let filtered = allFeedItems.filter(
        ({ item }) =>
          !item.read || sessionReadItemIds.has(item.id) || item.id === selectedItem?.id
      );
      if (intelligenceFilter === "focus") {
        filtered = filtered.filter(({ item }) => (item.intelligenceScore ?? 0) > 0);
      }
      resultList = applyIntelligenceFilter(filtered);
    } else if (viewMode === "favorites") {
      const filtered = allFeedItems.filter(({ item }) => item.favorite);
      // Multi-tag AND filtering
      if (selectedTagIds.size > 0) {
        const tagArr = Array.from(selectedTagIds);
        const tagged = filtered.filter(({ item }) => {
          const at = articleTags.get(item.id) || [];
          return tagArr.every((tid) => at.some((t) => t.id === tid));
        });
        resultList = tagged;
      } else {
        resultList = filtered;
      }
    } else if (viewMode === "search" && searchQuery) {
      const lowerQuery = searchQuery.toLowerCase();
      resultList = allFeedItems.filter(
        ({ item }) =>
          item.title.toLowerCase().includes(lowerQuery) ||
          item.description.toLowerCase().includes(lowerQuery) ||
          item.content.toLowerCase().includes(lowerQuery)
      );
    }

    // Apply customization preferences (Filters and Sorting)
    const filteredList = applyFilterPreferences(resultList);
    const sortedList = applySortingPreferences(filteredList);

    setItems(sortedList);
  }, [viewMode, selectedFeed, selectedFolderId, groupedFeeds, feeds, searchQuery, selectedTagFilter, selectedTagIds, articleTags, intelligenceFilter, showDisliked, preferences, applyFilterPreferences, applySortingPreferences, activeReadingListFeeds, activeSmartFeedId, activeSmartFeedData, sessionReadItemIds, selectedItem?.id, t]);

  useEffect(() => {
    void loadTags();
  }, [loadTags]);

  // Load article tags when the selected article ID changes
  useEffect(() => {
    if (selectedItem?.id) {
      void loadArticleTags(selectedItem.id);
    }
  }, [selectedItem?.id, loadArticleTags]);

  // Sync selectedArticleTags with the store when selected article or store tags update
  useEffect(() => {
    if (selectedItem?.id) {
      setSelectedArticleTags(articleTags.get(selectedItem.id) || []);
    } else {
      setSelectedArticleTags([]);
    }
  }, [selectedItem?.id, articleTags]);

  useEffect(() => {
    if (items.length === 0) {
      if (selectedItem !== null) setSelectedItem(null);
      if (selectedItemFeed !== null) setSelectedItemFeed(null);
      return;
    }

    if (selectedItem) {
      const stillThere = items.find(({ item }) => item.id === selectedItem.id);
      if (stillThere) {
        if (selectedItem !== stillThere.item) {
          setSelectedItem(stillThere.item);
        }
        if (selectedItemFeed !== stillThere.feed) {
          setSelectedItemFeed(stillThere.feed);
        }
        return;
      }
    }

    if (!userClosedReader) {
      if (selectedItem !== items[0].item) {
        setSelectedItem(items[0].item);
      }
      if (selectedItemFeed !== items[0].feed) {
        setSelectedItemFeed(items[0].feed);
      }
    } else {
      if (selectedItem !== null) setSelectedItem(null);
      if (selectedItemFeed !== null) setSelectedItemFeed(null);
    }
  }, [items, selectedItem, selectedItemFeed, userClosedReader]);

  // Keep the selected feed object current when article state (read/favorite)
  // is updated in the feeds array; the items memo derives from this object.
  useEffect(() => {
    if (!selectedFeed) return;
    const updated = feeds.find((feed) => feed.id === selectedFeed.id);
    if (updated && updated !== selectedFeed) setSelectedFeed(updated);
  }, [feeds, selectedFeed]);

  // Scroll active item into view. List delegates scrolling to its virtualizer
  // so there is exactly one scroll authority while rows change height.
  useEffect(() => {
    if (articleLayout === "list") return;
    if (selectedItem?.id) {
      const activeEl = document.querySelector(`[data-article-id="${selectedItem.id}"]`);
      if (activeEl) {
        activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    }
  }, [selectedItem?.id, articleLayout]);

  const mobileSelectedFeedId = selectedFeed?.id;
  const mobileSelectedItemId = selectedItem?.id;

  useEffect(() => {
    if (!isMobile) return;
    if (!mobileSelectedFeedId && !activeSmartFeedId) {
      setMobileView("feeds");
      return;
    }
    if (!mobileSelectedItemId) {
      setMobileView("items");
    }
  }, [isMobile, mobileSelectedFeedId, activeSmartFeedId, mobileSelectedItemId]);

  const loadFeeds = useCallback(async () => {
    const feeds = await getSubscribedFeedsAuto();
    setFeeds(feeds);
    setSelectedFeed((prev) => {
      if (!prev) return prev;
      return feeds.find((feed) => feed.id === prev.id || feed.feedUrl === prev.feedUrl) ?? null;
    });
    setFolders(getFeedFolders());

    // Trigger background database article pruning if configured
    const maxAgeDays = settings?.rssQueue?.maxItemAgeDays ?? 2;
    if (maxAgeDays > 0) {
      cleanupOldRssArticlesAuto(maxAgeDays).catch((err) => {
        console.warn("[RSS] Background article cleanup failed:", err);
      });
    }

    // Migrate localStorage folders to SQLite on first launch (one-time)
    try {
      const localStorageFolders = localStorage.getItem("rss_folders");
      if (localStorageFolders) {
        const migrated = await migrateFoldersFromLocalStorageAuto(localStorageFolders);
        if (migrated > 0) {
          localStorage.removeItem("rss_folders");
        }
      }
    } catch (err) {
      console.warn("[RSS] Folder migration failed:", err);
    }
    return feeds;
  }, [settings?.rssQueue?.maxItemAgeDays]);

  const moveFeedToFolderInSidebar = useCallback((feedId: string, folderId?: string) => {
    const nextFolders = getFeedFolders().map((folder) => ({
      ...folder,
      feeds: folder.feeds.filter((existingFeedId) => existingFeedId !== feedId),
    }));

    if (folderId) {
      const target = nextFolders.find((folder) => folder.id === folderId);
      if (target && !target.feeds.includes(feedId)) {
        target.feeds.push(feedId);
      }
    }

    localStorage.setItem("rss_folders", JSON.stringify(nextFolders));
    setFolders(nextFolders);
  }, []);

  // Refresh all feeds (for auto-refresh and manual refresh all). Keep the
  // complete run in one promise so toolbar, scheduler, and gesture triggers
  // share both the fetches and the final reload.
  const refreshAllFeeds = useCallback(
    (source: "auto" | "manual" = "manual"): Promise<RssBulkRefreshResult> => {
      const existingRefresh = inFlightRssRefreshRef.current;
      if (!existingRefresh && isAutoRefreshing) {
        return Promise.resolve({
          status: "skipped",
          attempted: 0,
          succeeded: 0,
          failed: 0,
          reloadFailed: false,
        });
      }

      if (source === "manual") {
        setSyncFeedback("syncing");
        // An explicit refresh ends the unread session: previously retained
        // read rows may legitimately drop out of the unread list again.
        setSessionReadItemIds(new Set());
      }

      const refreshPromise = existingRefresh ?? coalesceRssRefresh(inFlightRssRefreshRef, async () => {
        setIsAutoRefreshing(true);
        try {
          const currentFeeds = await getSubscribedFeedsAuto();
          const counts = await refreshFeedsWithConcurrency(currentFeeds, async (feed) => {
            try {
              const updated = await fetchFeed(feed.feedUrl);
              if (updated) {
                if (isTauri()) {
                  const merged = {
                    ...updated,
                    category: feed.category ?? updated.category,
                  };
                  await syncFeedToTauri(merged, feed.items);
                } else {
                  // Preserve read/favorite status from existing items
                  const existing = getSubscribedFeeds().find((f) => f.id === feed.id);
                  if (existing) {
                    updated.items.forEach((newItem) => {
                      const existingItem = existing.items.find((i) => i.id === newItem.id);
                      if (existingItem) {
                        newItem.read = existingItem.read;
                        newItem.favorite = existingItem.favorite;
                      }
                    });
                  }
                  subscribeToFeed(updated);

                  // Auto-fetch full content for "always" mode feeds in web mode
                  if (feed.autoFetchFullContent === "always") {
                    const newItems = updated.items.filter((newItem) => {
                      const existingItem = existing?.items.find((i) => i.id === newItem.id);
                      return !existingItem; // Only new items
                    });
                    if (newItems.length > 0) {
                      newItems.forEach((item) => {
                        void fetchArticleFullContent(item.id, item.link);
                      });
                    }
                  }
                }
              }
            } catch (error) {
              console.warn(`[RSS Auto-Refresh] Failed to refresh feed ${feed.title}:`, error);
              throw error;
            }
          });

          let result = summarizeRssRefresh(counts);
          try {
            // Reload even after partial failures so successful updates and
            // unread counts are visible in the active pane.
            await loadFeeds();
            setLastAutoRefresh(new Date());
            if (!isTauri()) {
              const enabledSmartFeeds = useSmartFeedsStore
                .getState()
                .smartFeeds.filter((sf) => sf.is_enabled);
              for (const sf of enabledSmartFeeds) {
                await evaluateSmartFeed(sf.id);
              }
            }
            await loadSmartFeeds();
            if (activeSmartFeedId) {
              void refreshActiveSmartFeedArticles(
                activeSmartFeedId,
                activeSmartFeedBucket,
                activeSmartFeedSort,
                activeSmartFeedGroupStories,
                searchQuery,
              );
            }
          } catch (error) {
            console.error("[RSS Auto-Refresh] Failed to reload feeds:", error);
            result = summarizeRssRefresh(counts, true);
          }
          return result;
        } catch (error) {
          console.error("[RSS Auto-Refresh] Failed to refresh feeds:", error);
          return summarizeRssRefresh({ attempted: 0, succeeded: 0, failed: 0 }, true);
        } finally {
          setIsAutoRefreshing(false);
        }
      });

      if (source === "auto") return refreshPromise;
      return refreshPromise.then((result) => {
        const failed = result.status !== "success";
        setSyncFeedback(failed ? "error" : "success");
        scheduleSyncFeedbackReset(failed ? 5000 : 3500);
        return result;
      });
    },
    [isAutoRefreshing, loadFeeds, scheduleSyncFeedbackReset]
  );

  const handlePullRefresh = useCallback(async () => {
    const result = await refreshAllFeeds("manual");
    if (result.status !== "success") {
      throw new Error("One or more RSS subscriptions could not be refreshed.");
    }
  }, [refreshAllFeeds]);

  // Global palette command: "Refresh RSS Feeds" delivers this request through
  // the shared destination-action handoff, reusing the existing manual refresh.
  useDestinationAction("rss", () => {
    void refreshAllFeeds("manual");
  });

  // Auto-refresh interval. Paused while the tab is hidden (so backgrounded
  // windows don't keep polling) and restarted on visibility. The interval
  // duration is unchanged.
  useEffect(() => {
    // Don't poll while the tab itself is inactive.
    if (!isActiveTab) return;

    const startInterval = () => {
      if (autoRefreshIntervalRef.current) return;
      autoRefreshIntervalRef.current = setInterval(() => {
        refreshAllFeeds("auto");
      }, DEFAULT_REFRESH_INTERVAL_MS);
    };
    const stopInterval = () => {
      if (autoRefreshIntervalRef.current) {
        clearInterval(autoRefreshIntervalRef.current);
        autoRefreshIntervalRef.current = null;
      }
    };

    // Pause polling immediately when the page is hidden (backgrounded windows
    // don't keep polling), and restart on visibility.
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopInterval();
      } else {
        startInterval();
      }
    };

    if (!document.hidden) startInterval();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopInterval();
      if (syncFeedbackTimeoutRef.current) {
        clearTimeout(syncFeedbackTimeoutRef.current);
        syncFeedbackTimeoutRef.current = null;
      }
    };
  }, [refreshAllFeeds, isActiveTab]);

  const handleAddFeed = async () => {
    if (!newFeedUrl.trim()) return;

    setIsAdding(true);
    try {
      const feed = await fetchFeed(newFeedUrl);
      if (feed) {
        await subscribeToFeedAuto(feed);
      emitUserInteraction("library.action-committed");
        const updatedFeeds = await loadFeeds();
        setSelectedFeed(
          updatedFeeds.find(
            (candidate) => candidate.id === feed.id || candidate.feedUrl === feed.feedUrl
          ) ?? feed
        );
        setShowAddDialog(false);
        setNewFeedUrl("");
      } else {
        alert(t("rssReader.failedParseFeed"));
      }
    } catch (error) {
      alert(t("rssReader.errorAddingFeed", { error: (error as Error).message }));
    } finally {
      setIsAdding(false);
    }
  };

  const handleRefreshFeed = async (feed: Feed) => {
    try {
      // Manual refresh ends the unread session for retained rows.
      setSessionReadItemIds(new Set());
      const updated = await fetchFeed(feed.feedUrl);
      if (updated) {
        // Preserve read/favorite status
        updated.items.forEach((newItem) => {
          const existingItem = feed.items.find((i) => i.id === newItem.id);
          if (existingItem) {
            newItem.read = existingItem.read;
            newItem.favorite = existingItem.favorite;
          }
        });

        if (isTauri()) {
          await syncFeedToTauri(updated, feed.items);
        } else {
          await subscribeToFeedAuto(updated);
        }

        await loadFeeds();
      }
    } catch (error) {
      alert(t("rssReader.failedRefreshFeed", { error: (error as Error).message }));
    }
  };

  const handleDiscoverSiteSubscribe = useCallback(async (feed: Feed) => {
    const updatedFeeds = await loadFeeds();
    const subscribedFeed =
      updatedFeeds.find((candidate) => candidate.feedUrl === feed.feedUrl || candidate.link === feed.link) ?? null;

    if (subscribedFeed) {
      setSelectedFeed(subscribedFeed);
      if (isMobile) {
        setMobileView("items");
      }
    }

    setShowDiscoverSites(false);
  }, [isMobile]);

  const handleMoveFeedToSection = useCallback((feedId: string, folderId?: string) => {
    moveFeedToFolderInSidebar(feedId, folderId);
    setDragOverSectionId(null);
    setDraggedFeedId(null);
    setDraggedFeedTitle(null);
  }, [moveFeedToFolderInSidebar]);

  const canDropIntoSection = useCallback((section: { isFolder: boolean; folderId?: string; feeds: Feed[] }) => {
    if (!draggedFeedId || !section.isFolder || !section.folderId) return false;
    return !section.feeds.some((feed) => feed.id === draggedFeedId);
  }, [draggedFeedId]);

  const dragModeActive = draggedFeedId !== null;

  const beginSidebarDrag = useCallback((feed: Feed) => {
    setDraggedFeedId(feed.id);
    setDraggedFeedTitle(feed.title);
    setDragOverSectionId(null);
  }, []);

  const cancelSidebarDrag = useCallback(() => {
    setDraggedFeedId(null);
    setDraggedFeedTitle(null);
    setDragOverSectionId(null);
  }, []);

  useEffect(() => {
    if (!dragModeActive) return;

    const handlePointerUp = () => {
      cancelSidebarDrag();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        cancelSidebarDrag();
      }
    };

    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [cancelSidebarDrag, dragModeActive]);

  const handleRemoveFeed = async (feedId: string) => {
    if (confirm(t("delete.unsubscribeConfirm"))) {
      await unsubscribeFromFeedAuto(feedId);
      emitUserInteraction("library.action-committed");
      await loadFeeds();
      if (selectedFeed?.id === feedId) {
        setSelectedFeed(null);
      }
    }
  };

  const trackSessionRead = useCallback((itemId: string) => {
    setSessionReadItemIds((prev) => {
      if (prev.has(itemId)) return prev;
      const next = new Set(prev);
      next.add(itemId);
      return next;
    });
  }, []);

  const handleItemClick = async (feed: Feed, item: FeedItem) => {
    setUserClosedReader(false);
    trackSessionRead(item.id);
    
    // Update local state synchronously first
    setFeeds((prevFeeds) =>
      prevFeeds.map((f) => {
        if (f.id === feed.id) {
          const wasUnread = f.items.find((i) => i.id === item.id && !i.read);
          return {
            ...f,
            unreadCount: wasUnread ? Math.max(0, f.unreadCount - 1) : f.unreadCount,
            items: f.items.map((i) => (i.id === item.id ? { ...i, read: true } : i)),
          };
        }
        return f;
      })
    );
    setItems((prevItems) =>
      prevItems.map((itemObj) => {
        if (itemObj.item.id === item.id) {
          return {
            ...itemObj,
            item: { ...itemObj.item, read: true },
          };
        }
        return itemObj;
      })
    );
    setActiveSmartFeedData((prev) => {
      if (!prev) return prev;
      let changed = false;
      const nextArticles = prev.articles.map((art) => {
        if (art.article_id === item.id && !art.is_read) {
          changed = true;
          return { ...art, is_read: true };
        }
        return art;
      });
      return changed ? { ...prev, articles: nextArticles } : prev;
    });

    // Update selectedItem locally
    setSelectedItem({ ...item, read: true });
    setSelectedItemFeed(feed);

    // Call API in background
    markItemReadAuto(feed.id, item.id, true)
      .then(() => {
        if (activeSmartFeedId) void loadSmartFeeds();
      })
      .catch((err) => {
        console.error("Failed to mark item read in backend:", err);
      });

    if (isMobile) {
      setMobileView("reader");
    }
  };

  const handleToggleFavorite = async (feed: Feed, item: FeedItem) => {
    const nextFavorite = !item.favorite;

    // Update local state synchronously
    setFeeds((prevFeeds) =>
      prevFeeds.map((f) => {
        if (f.id === feed.id) {
          return {
            ...f,
            items: f.items.map((i) => (i.id === item.id ? { ...i, favorite: nextFavorite } : i)),
          };
        }
        return f;
      })
    );
    setItems((prevItems) =>
      prevItems.map((itemObj) => {
        if (itemObj.item.id === item.id) {
          return {
            ...itemObj,
            item: { ...itemObj.item, favorite: nextFavorite },
          };
        }
        return itemObj;
      })
    );
    if (selectedItem?.id === item.id) {
      setSelectedItem((prev) => (prev ? { ...prev, favorite: nextFavorite } : null));
    }

    try {
      await toggleItemFavoriteAuto(feed.id, item.id);
      emitUserInteraction("library.action-committed");
    } catch (err) {
      emitUserInteraction("action.failed");
      console.error("Failed to toggle favorite in backend:", err);
    }
  };

  const handleMarkAllRead = async (feedId: string) => {
    const msg = t("rssReader.markAllReadConfirm") || "Are you sure you want to mark all articles in this feed as read?";
    if (confirm(msg)) {
      // Mark read in database (background / async)
      await markFeedReadAuto(feedId);
      emitUserInteraction("library.action-committed");
      
      // Instantly dismiss/update the local feeds and items state so the UI updates without delay
      setFeeds((prevFeeds) =>
        prevFeeds.map((f) => {
          if (f.id === feedId) {
            return {
              ...f,
              unreadCount: 0,
              items: f.items.map((item) => ({ ...item, read: true })),
            };
          }
          return f;
        })
      );
      
      setItems((prevItems) =>
        prevItems.map((itemObj) => {
          if (itemObj.feed.id === feedId) {
            return {
              ...itemObj,
              item: { ...itemObj.item, read: true },
            };
          }
          return itemObj;
        })
      );

      // Clear selection if it belongs to this feed and is now read and not favorited
      if (selectedItem && selectedItem.feedId === feedId && !selectedItem.favorite) {
        setSelectedItem(null);
      }

      await loadFeeds();
    }
  };

  const handleOpenOriginal = useCallback(async (url?: string) => {
    if (!url) return;
    try {
      await openExternal(url);
    } catch (error) {
      console.error("Failed to open original URL:", error);
    }
  }, []);

  const handleExportOPML = async () => {
    const opml = await exportOpmlAuto();
    const blob = new Blob([opml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "feeds.opml";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportOPML = () => {
    const input = document.createElement("input");
    input.type = "file";
    // Accept both the OPML/XML MIME types and extensions. Android's document
    // picker (SAF) matches on MIME type, not extension, and .opml files in
    // Downloads often carry application/octet-stream (OPML has no registered
    // MIME type) — without those MIME types here the files appear greyed out /
    // unselectable. application/octet-stream is included so such files remain
    // pickable.
    input.accept = ".opml,.xml,text/xml,application/xml,text/x-opml,application/octet-stream";

    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      // Read the file as text, then parse + sync. Every step is wrapped so a
      // failure in any one feed (or in loadFeeds) can never silently swallow the
      // whole import — previously an unhandled rejection in reader.onload made
      // the import appear to do nothing at all (no alert, no error, no feeds).
      let content: string;
      try {
        content = await file.text();
      } catch (readErr) {
        console.error("[RSS] Failed to read OPML file:", readErr);
        toast.error(t("rssReader.importOpmlError"));
        return;
      }

      let importedFeeds: ReturnType<typeof importOPML> = [];
      let count = 0;
      try {
        const result = await importOpmlAuto(content);
        importedFeeds = result.feeds || [];
        count = result.count;
      } catch (parseErr) {
        console.error("[RSS] OPML parse failed:", parseErr);
        toast.error(t("rssReader.importOpmlError"));
        return;
      }

      if (count === 0) {
        // The file was read but no feeds could be parsed out of it — most often
        // a malformed/non-OPML file. Tell the user rather than reporting a
        // misleading "Imported 0 feeds successfully".
        toast.error(t("rssReader.importOpmlEmpty"));
        return;
      }

      // Phase 1: Immediate feed subscription & UI hydration.
      // Register all feeds to storage immediately so they become visible
      // in the sidebar and dashboard right away without waiting on network fetches.
      if (isTauri()) {
        await Promise.all(
          importedFeeds.map(async (feed) => {
            try {
              await syncFeedToTauri(feed);
            } catch (syncErr) {
              console.warn("Feed could not be registered from OPML metadata:", feed.feedUrl, syncErr);
            }
          })
        );
      } else {
        for (const feed of importedFeeds) {
          try {
            await subscribeToFeedAuto(feed);
      emitUserInteraction("library.action-committed");
          } catch (error) {
            console.warn("Failed to subscribe feed during OPML import:", feed.feedUrl, error);
          }
        }
      }

      // Immediately refresh feeds so the user sees the imported subscriptions in the UI
      try {
        await loadFeeds();
      } catch (loadErr) {
        console.warn("[RSS] loadFeeds after OPML import failed:", loadErr);
      }

      // Show immediate in-app toast feedback for the imported subscriptions
      toast.success(t("rssReader.importOpmlSuccess", { count }));

      // Phase 2: Background Concurrent Article Synchronization
      // Fetch latest articles for the imported feeds using bounded concurrency (4 parallel workers)
      // while providing visual feedback in the UI.
      if (importedFeeds.length > 0) {
        setIsAutoRefreshing(true);
        setSyncFeedback("syncing");

        (async () => {
          let hadFeedErrors = false;
          try {
            const syncOneFeed = async (feed: Feed): Promise<boolean> => {
              try {
                const updated = await fetchFeed(feed.feedUrl);
                if (updated) {
                  const merged = {
                    ...updated,
                    category: feed.category ?? updated.category,
                  };
                  if (isTauri()) {
                    await syncFeedToTauri(merged);
                  } else {
                    subscribeToFeed(merged);
                  }
                }
                return true;
              } catch (error) {
                console.warn("Failed to sync feed during OPML background sync:", feed.feedUrl, error);
                return false;
              }
            };

            const results = await mapWithConcurrency(importedFeeds, 4, syncOneFeed);
            if (results.some((ok) => !ok)) {
              hadFeedErrors = true;
            }

            // Reload feeds to update article lists and unread badges
            await loadFeeds();
            setLastAutoRefresh(new Date());
            setSyncFeedback(hadFeedErrors ? "error" : "success");
            scheduleSyncFeedbackReset(hadFeedErrors ? 5000 : 3500);
          } catch (syncErr) {
            console.error("[RSS] OPML background article sync failed:", syncErr);
            setSyncFeedback("error");
            scheduleSyncFeedbackReset(5000);
          } finally {
            setIsAutoRefreshing(false);
          }
        })();
      }
    };
    input.click();
  };

  const itemsTitle =
    viewMode === "all"
      ? selectedFeed
        ? selectedFeed.title
        : selectedFolderId
          ? (groupedFeeds.sections.find((s) => s.id === selectedFolderId)?.name || "Folder")
          : activeReadingListFeeds
            ? activeReadingListFeeds.name
            : t("rssReader.all")
      : viewMode === "unread"
        ? t("common.unread")
        : viewMode === "favorites"
          ? t("common.favorites")
          : t("common.search");
  const itemsSubtitle =
    viewMode === "all" && selectedFeed
      ? `${selectedFeed.items.length} ${t("common.items")}`
      : `${items.length} ${t("common.items")}`;
  const handleSelectSmartFeedById = useCallback(
    (id: string) => {
      clearPendingFeedbackForFeed(id);
      setSelectedFeed(null);
      setSelectedFolderId(null);
      setActiveReadingListFeeds(null);
      setSelectedTagIds(new Set());
      setActiveSmartFeedId(id);
      setActiveSmartFeedBucket("INCLUDE");
      setActiveSmartFeedSort(null);
      setActiveSmartFeedGroupStories(null);
      setSearchQuery("");
      setViewMode("all");
      setLastNonSearchViewMode("all");
      if (isMobile) {
        setMobileView("items");
      }
    },
    [clearPendingFeedbackForFeed, isMobile],
  );

  const handleOpenClusterArticle = useCallback(
    (member: SmartFeedClusterMember) => {
      const pubIso = member.published_date ?? new Date().toISOString();
      const matchFeed: Feed = feeds.find((f) => f.id === member.feed_id) ?? {
        id: member.feed_id,
        title: member.feed_title || t("smartFeeds.unknownFeed"),
        description: "",
        link: member.url,
        feedUrl: member.url,
        lastUpdated: pubIso,
        lastFetched: pubIso,
        updateInterval: 60,
        subscribeDate: pubIso,
        items: [],
        unreadCount: 0,
      };
      const matchItem: FeedItem = matchFeed.items.find((i) => i.id === member.article_id) ?? {
        id: member.article_id,
        feedId: member.feed_id,
        title: member.title,
        link: member.url,
        description: "",
        content: "",
        categories: [],
        pubDate: pubIso,
        read: false,
        favorite: false,
      };
      void handleItemClick(matchFeed, matchItem);
    },
    [feeds, t],
  );

  const handleSmartFeedFeedback = useCallback(
    async (
      smartFeedId: string,
      articleId: string,
      feedbackType: SmartFeedFeedbackType,
    ) => {
      try {
        const res = await submitSmartFeedFeedback(smartFeedId, articleId, feedbackType);
        // Preserve viewport stability: keep the row in place with updated feedback state.
        setActiveSmartFeedData((prev) => {
          if (!prev || prev.smart_feed.id !== smartFeedId) return prev;
          return {
            ...prev,
            articles: prev.articles.map((a) =>
              a.article_id === articleId
                ? {
                    ...a,
                    active_feedback: res.active_feedback ?? null,
                    is_user_override: res.is_user_override,
                    decision_reason: res.decision_reason,
                  }
                : a,
            ),
          };
        });
        setSmartFeedToast(
          feedbackType === "UNDO"
            ? {
                message: t("smartFeeds.feedbackUndone"),
                smartFeedId,
                articleId,
                canUndo: false,
              }
            : {
                message:
                  feedbackType === "SHOULD_INCLUDE"
                    ? t("smartFeeds.toastMarkedInclude")
                    : t("smartFeeds.toastMarkedExclude"),
                smartFeedId,
                articleId,
                canUndo: true,
              },
        );
      } catch (err) {
        console.error("Failed to submit Smart Feed feedback:", err);
      }
    },
    [submitSmartFeedFeedback, t],
  );

  const handleSaveSmartFeed = useCallback(
    async (
      payload: CreateSmartFeedInput | UpdateSmartFeedInput,
      editingId?: string,
    ) => {
      if (editingId) {
        const updated = await updateSmartFeed(editingId, payload as UpdateSmartFeedInput, true);
        if (!isTauri()) {
          await evaluateSmartFeed(updated.id, { forceReevaluate: true, waitForCompletion: true });
        }
        if (activeSmartFeedId === updated.id) {
          await refreshActiveSmartFeedArticles(
            updated.id,
            activeSmartFeedBucket,
            activeSmartFeedSort,
            activeSmartFeedGroupStories,
            searchQuery,
          );
        }
      } else {
        const created = await createSmartFeed(payload as CreateSmartFeedInput);
        setSelectedFeed(null);
        setSelectedFolderId(null);
        setActiveReadingListFeeds(null);
        setActiveSmartFeedId(created.id);
        setActiveSmartFeedBucket("INCLUDE");
        setActiveSmartFeedSort(null);
        setActiveSmartFeedGroupStories(null);
        setSearchQuery("");
        setViewMode("all");
        if (!isTauri()) {
          await evaluateSmartFeed(created.id, { waitForCompletion: true });
        }
        await refreshActiveSmartFeedArticles(created.id, "INCLUDE", null, null, "");
      }
    },
    [
      updateSmartFeed,
      createSmartFeed,
      evaluateSmartFeed,
      activeSmartFeedId,
      activeSmartFeedBucket,
      activeSmartFeedSort,
      activeSmartFeedGroupStories,
      searchQuery,
      refreshActiveSmartFeedArticles,
    ],
  );

  const handleRefreshSmartFeed = useCallback(
    async (sf: SmartFeedWithStats) => {
      await evaluateSmartFeed(sf.id, { waitForCompletion: !isTauri() });
      if (activeSmartFeedId === sf.id) {
        await refreshActiveSmartFeedArticles(
          sf.id,
          activeSmartFeedBucket,
          activeSmartFeedSort,
          activeSmartFeedGroupStories,
          searchQuery,
        );
      }
    },
    [
      evaluateSmartFeed,
      activeSmartFeedId,
      activeSmartFeedBucket,
      activeSmartFeedSort,
      activeSmartFeedGroupStories,
      searchQuery,
      refreshActiveSmartFeedArticles,
    ],
  );

  const handleDeleteSmartFeed = useCallback(
    async (sf: SmartFeedWithStats) => {
      await deleteSmartFeed(sf.id);
      if (activeSmartFeedId === sf.id) {
        setActiveSmartFeedId(null);
        setActiveSmartFeedData(null);
      }
      if (smartFeedToast?.smartFeedId === sf.id) {
        setSmartFeedToast(null);
      }
    },
    [deleteSmartFeed, activeSmartFeedId, smartFeedToast?.smartFeedId],
  );

  const handleViewModeChange = (mode: ViewMode) => {
    if (mode !== "search") {
      setActiveSmartFeedId(null);
    }
    setViewMode(mode);
    if (mode !== "search") {
      setLastNonSearchViewMode(mode);
      setSearchQuery("");
    }
  };
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (activeSmartFeedId) {
      return;
    }
    if (value.trim().length > 0) {
      setViewMode("search");
    } else {
      setViewMode(lastNonSearchViewMode);
    }
  };

  // Enhanced FTS5 search with debounce
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const handleFTSSearch = useCallback((query: string) => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (!query.trim()) { setSearchResults([]); setIsSearching(false); return; }
    setIsSearching(true);
    searchDebounceRef.current = setTimeout(async () => {
      try {
        const results = await searchArticlesAuto({
          query: query.trim(),
          feed_id: selectedFeed?.id,
        });
        setSearchResults(results);
      } catch (err) {
        console.error("[RSS] FTS search failed:", err);
        setSearchResults([]);
      }
      setIsSearching(false);
    }, 300);
  }, [selectedFeed?.id]);

  useEffect(() => {
    if (viewMode === "search" && searchQuery) {
      handleFTSSearch(searchQuery);
    }
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, [searchQuery, viewMode, handleFTSSearch]);

  // Keyboard shortcut action handler
  const handleKeyboardAction = useCallback((action: string) => {
    const currentItems = items;
    const currentIndex = currentItems.findIndex(
      (i) => i.item.id === selectedItem?.id
    );

    switch (action) {
      case "nextArticle":
        if (currentIndex < currentItems.length - 1) {
          const next = currentItems[currentIndex + 1];
          setSelectedItem(next.item);
          setSelectedItemFeed(next.feed);
          trackSessionRead(next.item.id);
          if (!next.item.read) {
            // Update local state synchronously first
            setFeeds((prevFeeds) =>
              prevFeeds.map((f) => {
                if (f.id === next.feed.id) {
                  return {
                    ...f,
                    unreadCount: Math.max(0, f.unreadCount - 1),
                    items: f.items.map((i) => (i.id === next.item.id ? { ...i, read: true } : i)),
                  };
                }
                return f;
              })
            );
            setItems((prevItems) =>
              prevItems.map((itemObj) => {
                if (itemObj.item.id === next.item.id) {
                  return {
                    ...itemObj,
                    item: { ...itemObj.item, read: true },
                  };
                }
                return itemObj;
              })
            );
            setSelectedItem((prev) => (prev ? { ...prev, read: true } : null));

            void markItemReadAuto(next.feed.id, next.item.id, true);
          }
        }
        break;
      case "prevArticle":
        if (currentIndex > 0) {
          const prev = currentItems[currentIndex - 1];
          setSelectedItem(prev.item);
          setSelectedItemFeed(prev.feed);
        }
        break;
      case "markRead":
        if (selectedItem && selectedItemFeed) {
          trackSessionRead(selectedItem.id);
          // Update local state synchronously
          setFeeds((prevFeeds) =>
            prevFeeds.map((f) => {
              if (f.id === selectedItemFeed.id) {
                const wasUnread = f.items.find((i) => i.id === selectedItem.id && !i.read);
                return {
                  ...f,
                  unreadCount: wasUnread ? Math.max(0, f.unreadCount - 1) : f.unreadCount,
                  items: f.items.map((i) => (i.id === selectedItem.id ? { ...i, read: true } : i)),
                };
              }
              return f;
            })
          );
          setItems((prevItems) =>
            prevItems.map((itemObj) => {
              if (itemObj.item.id === selectedItem.id) {
                return {
                  ...itemObj,
                  item: { ...itemObj.item, read: true },
                };
              }
              return itemObj;
            })
          );
          setSelectedItem((prev) => (prev ? { ...prev, read: true } : null));

          void markItemReadAuto(selectedItemFeed.id, selectedItem.id, true);
        }
        break;
      case "markUnread":
        if (selectedItem && selectedItemFeed) {
          // Update local state synchronously
          setFeeds((prevFeeds) =>
            prevFeeds.map((f) => {
              if (f.id === selectedItemFeed.id) {
                const wasRead = f.items.find((i) => i.id === selectedItem.id && i.read);
                return {
                  ...f,
                  unreadCount: wasRead ? f.unreadCount + 1 : f.unreadCount,
                  items: f.items.map((i) => (i.id === selectedItem.id ? { ...i, read: false } : i)),
                };
              }
              return f;
            })
          );
          setItems((prevItems) =>
            prevItems.map((itemObj) => {
              if (itemObj.item.id === selectedItem.id) {
                return {
                  ...itemObj,
                  item: { ...itemObj.item, read: false },
                };
              }
              return itemObj;
            })
          );
          setSelectedItem((prev) => (prev ? { ...prev, read: false } : null));

          void markArticleUnreadAuto(selectedItem.id);
        }
        break;
      case "star":
        if (selectedItem && selectedItemFeed) {
          handleToggleFavorite(selectedItemFeed, selectedItem);
        }
        break;
      case "openOriginal":
        if (selectedItem?.link) {
          void openExternal(selectedItem.link);
        }
        break;
      case "focusSearch":
        document.querySelector<HTMLInputElement>('input[placeholder*="earch"]')?.focus();
        break;
      case "showHelp":
        setShowKeyboardHelp(true);
        break;
      case "nextViewMode":
        setStoryViewMode((prev) => {
          const modes: StoryViewMode[] = ["feed", "original", "text", "story"];
          const idx = modes.indexOf(prev);
          return modes[(idx + 1) % modes.length];
        });
        break;
      case "textView":
        setStoryViewMode("text");
        break;
      case "refreshFeed":
        if (selectedFeed) void refreshAllFeeds("manual");
        break;
      case "trainLike":
        if (selectedItem && selectedItemFeed) {
          setShowTrainingMenu(true);
          setTrainingMenuPosition({ x: window.innerWidth - 200, y: 100 });
        }
        break;
      case "nextFeed": {
        if (feeds.length === 0) break;
        const currentIdx = selectedFeed
          ? feeds.findIndex((f) => f.id === selectedFeed.id)
          : -1;
        const nextIdx = (currentIdx + 1) % feeds.length;
        const nextFeed = feeds[nextIdx];
        setSelectedFeed(nextFeed);
        setViewMode("all");
        setUserClosedReader(false);
        break;
      }
      case "prevFeed": {
        if (feeds.length === 0) break;
        const currentIdx = selectedFeed
          ? feeds.findIndex((f) => f.id === selectedFeed.id)
          : -1;
        const prevIdx = currentIdx <= 0 ? feeds.length - 1 : currentIdx - 1;
        const prevFeed = feeds[prevIdx];
        setSelectedFeed(prevFeed);
        setViewMode("all");
        setUserClosedReader(false);
        break;
      }
    }
  }, [items, selectedItem, selectedItemFeed, selectedFeed, feeds, viewMode, setUserClosedReader, handleToggleFavorite, refreshAllFeeds]);

  // Contextual command-palette actions: route to the existing keyboard-action
  // dispatcher (which already centralizes next/prev, mark-read, star, etc.) and
  // the bulk handlers. Only the active RSS tab listens.
  usePaletteContextProvider(
    "rss",
    { hasTargetItem: !!selectedItem },
    { isActive: isActiveTab },
  );
  usePaletteActionListener(
    "rss",
    {
      "rss.search": () => handleKeyboardAction("focusSearch"),
      "rss.nextArticle": () => handleKeyboardAction("nextArticle"),
      "rss.prevArticle": () => handleKeyboardAction("prevArticle"),
      "rss.markRead": () => handleKeyboardAction("markRead"),
      "rss.markUnread": () => handleKeyboardAction("markUnread"),
      "rss.toggleStar": () => handleKeyboardAction("star"),
      "rss.openOriginal": () => handleKeyboardAction("openOriginal"),
      "rss.refreshFeed": () => handleKeyboardAction("refreshFeed"),
      "rss.markAllRead": () => {
        if (selectedFeed) void handleMarkAllRead(selectedFeed.id);
      },
      "rss.cycleViewMode": () => handleKeyboardAction("nextViewMode"),
    },
    { isActive: isActiveTab },
  );

  // Mark article unread handler
  const handleMarkUnread = async (feed: Feed, item: FeedItem) => {
    // No longer counts as a session-read article.
    setSessionReadItemIds((prev) => {
      if (!prev.has(item.id)) return prev;
      const next = new Set(prev);
      next.delete(item.id);
      return next;
    });
    // Update local state synchronously
    setFeeds((prevFeeds) =>
      prevFeeds.map((f) => {
        if (f.id === feed.id) {
          const wasRead = f.items.find((i) => i.id === item.id && i.read);
          return {
            ...f,
            unreadCount: wasRead ? f.unreadCount + 1 : f.unreadCount,
            items: f.items.map((i) => (i.id === item.id ? { ...i, read: false } : i)),
          };
        }
        return f;
      })
    );
    setItems((prevItems) =>
      prevItems.map((itemObj) => {
        if (itemObj.item.id === item.id) {
          return {
            ...itemObj,
            item: { ...itemObj.item, read: false },
          };
        }
        return itemObj;
      })
    );
    if (selectedItem?.id === item.id) {
      setSelectedItem((prev) => (prev ? { ...prev, read: false } : null));
    }

    try {
      await markItemReadAuto(feed.id, item.id, false);
    } catch (err) {
      console.error("[RSS] Failed to mark unread:", err);
    }
  };

  // Item-scoped mark-read WITHOUT selecting/opening the article (used by
  // the article context menu so "Mark as read" targets the right-clicked
  // row instead of yanking the reader to it).
  const markArticleRead = useCallback((feed: Feed, item: FeedItem) => {
    if (item.read) return;
    trackSessionRead(item.id);
    setFeeds((prevFeeds) =>
      prevFeeds.map((f) => {
        if (f.id === feed.id) {
          const wasUnread = f.items.find((i) => i.id === item.id && !i.read);
          return {
            ...f,
            unreadCount: wasUnread ? Math.max(0, f.unreadCount - 1) : f.unreadCount,
            items: f.items.map((i) => (i.id === item.id ? { ...i, read: true } : i)),
          };
        }
        return f;
      })
    );
    setItems((prevItems) =>
      prevItems.map((itemObj) => {
        if (itemObj.item.id === item.id) {
          return { ...itemObj, item: { ...itemObj.item, read: true } };
        }
        return itemObj;
      })
    );
    markItemReadAuto(feed.id, item.id, true).catch((err) => {
      console.error("Failed to mark item read in backend:", err);
    });
  }, [trackSessionRead]);

  // ---- App-wide context menus (change `app-wide-context-menus`) ----
  // Every item dispatches to the existing row-button handler above —
  // no duplicated logic. The right-clicked feed/article is the explicit
  // target (never the selected one).
  const articleMenu = useSurfaceMenu("rss-article-menu");
  const feedMenu = useSurfaceMenu("rss-feed-menu");
  const smartFeedMenu = useSurfaceMenu("rss-smart-feed-menu");
  const launchSmartFeedScroll = (sf: SmartFeedWithStats) => {
    setScrollScope({ kind: "smartFeed", smartFeedId: sf.id, label: sf.name });
    setScrollMode(true);
  };
  const smartFeedMenuItems = (sf: SmartFeedWithStats): ContextMenuItem[] => [{
    id: "scroll-mode",
    label: t("rssReader.scrollMode"),
    icon: <Scroll className="h-4 w-4 text-muted-foreground" />,
    onClick: () => launchSmartFeedScroll(sf),
  }];

  const buildArticleMenuItems = (feed: Feed, item: FeedItem): ContextMenuItem[] => {
    const byId: Record<string, ContextMenuItem> = {
      open: {
        id: "open",
        label: t("contextMenu.open"),
        icon: <Newspaper className="h-4 w-4 text-muted-foreground" />,
        onClick: () => void handleItemClick(feed, item),
      },
      "mark-read": {
        id: "mark-read",
        label: t("contextMenu.markRead"),
        icon: <Eye className="h-4 w-4 text-muted-foreground" />,
        onClick: () => markArticleRead(feed, item),
      },
      "mark-unread": {
        id: "mark-unread",
        label: t("contextMenu.markUnread"),
        icon: <EyeSlash className="h-4 w-4 text-muted-foreground" />,
        onClick: () => void handleMarkUnread(feed, item),
      },
      "add-favorite": {
        id: "add-favorite",
        label: t("rssReader.addFavorite"),
        icon: <Star className="h-4 w-4 text-muted-foreground" />,
        onClick: () => void handleToggleFavorite(feed, item),
      },
      "remove-favorite": {
        id: "remove-favorite",
        label: t("rssReader.removeFavorite"),
        icon: <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />,
        onClick: () => void handleToggleFavorite(feed, item),
      },
      "fetch-full": {
        id: "fetch-full",
        label: t("contextMenu.fetchFullContent"),
        icon: <Download className="h-4 w-4 text-blue-500" />,
        onClick: () => void fetchArticleFullContent(item.id, item.link),
      },
      tag: {
        id: "tag",
        label: t("contextMenu.tagArticle"),
        icon: <Tag className="h-4 w-4 text-muted-foreground" />,
        onClick: () => {
          setSelectedItem(item);
          setSelectedItemFeed(feed);
          setShowTagInput(true);
        },
      },
      "copy-link": {
        id: "copy-link",
        label: t("contextMenu.copyLink"),
        icon: <Link className="h-4 w-4 text-muted-foreground" />,
        onClick: () => {
          if (item.link) {
            void navigator.clipboard.writeText(item.link).then(
              () => toast.success(t("contextMenu.copiedToClipboard")),
              () => toast.error(t("contextMenu.copyLink"))
            );
          }
        },
      },
      "open-original": {
        id: "open-original",
        label: t("rssReader.openOriginal"),
        icon: <ArrowSquareOut className="h-4 w-4 text-muted-foreground" />,
        onClick: () => void handleOpenOriginal(item.link),
      },
      "sep:1": { id: "sep:1", type: ContextMenuItemType.Separator, label: "" },
      "mark-all-read": {
        id: "mark-all-read",
        label: t("rssReader.markAllRead"),
        icon: <ListChecks className="h-4 w-4 text-muted-foreground" />,
        onClick: () => void handleMarkAllRead(feed.id),
      },
    };
    return rssArticleMenuItemIds({
      read: item.read,
      favorite: item.favorite,
      hasFullContent: Boolean(item.fullContent),
    }).map((id) => byId[id]);
  };

  const buildFeedMenuItems = (feed: Feed): ContextMenuItem[] => {
    const byId: Record<string, ContextMenuItem> = {
      refresh: {
        id: "refresh",
        label: t("contextMenu.refreshFeed"),
        icon: <ArrowsClockwise className="h-4 w-4 text-muted-foreground" />,
        onClick: () => void handleRefreshFeed(feed),
      },
      "mark-all-read": {
        id: "mark-all-read",
        label: t("rssReader.markAllRead"),
        icon: <ListChecks className="h-4 w-4 text-muted-foreground" />,
        onClick: () => void handleMarkAllRead(feed.id),
      },
      "copy-feed-url": {
        id: "copy-feed-url",
        label: t("contextMenu.copyFeedUrl"),
        icon: <Link className="h-4 w-4 text-muted-foreground" />,
        onClick: () => {
          void navigator.clipboard.writeText(feed.feedUrl).then(
            () => toast.success(t("contextMenu.copiedToClipboard")),
            () => toast.error(t("contextMenu.copyFeedUrl"))
          );
        },
      },
      "sep:1": { id: "sep:1", type: ContextMenuItemType.Separator, label: "" },
      rename: {
        id: "rename",
        label: t("contextMenu.rename"),
        icon: <Gear className="h-4 w-4 text-muted-foreground" />,
        onClick: () => {
          setFeedSettingsFeed(feed);
          setShowFeedSettings(true);
        },
      },
      "sep:2": { id: "sep:2", type: ContextMenuItemType.Separator, label: "" },
      unsubscribe: {
        id: "unsubscribe",
        type: ContextMenuItemType.Danger,
        label: t("rssReader.unsubscribe"),
        icon: <Trash className="h-4 w-4" />,
        onClick: () => void handleRemoveFeed(feed.id),
      },
    };
    return rssFeedMenuItemIds().map((id) => byId[id]);
  };

  // ---- Text-selection menu for the reading pane (same actions as
  // document viewing: registry-driven, document-backed actions lazily
  // ensure a backing library document for the article). ----
  const rssSelection = useRssSelectionMenu(selectedItemFeed, selectedItem);
  const [rssProseRoot, setRssProseRoot] = useState<HTMLDivElement | null>(null);
  const setRssProseRef = useCallback(
    (el: HTMLDivElement | null) => {
      rssSelection.contentRef.current = el;
      setRssProseRoot(el);
    },
    [rssSelection.contentRef],
  );
  const rssImageViewer = useEmbeddedImageViewer(rssProseRoot, rssSelection.contentRef);

  // ── Passage extract-worthiness (change
  // `complete-reader-extract-worthiness-integration`) ────────────────────────
  // RSS never invents a library document id: durable actions appear only when
  // an article already has a real backing document. Otherwise the suggestion
  // offers the explicit import flow.
  const passageDocuments = useDocumentStore((state) => state.documents);
  const passageAddDocument = useDocumentStore((state) => state.addDocument);
  const passageUpdateDocument = useDocumentStore((state) => state.updateDocument);
  const { createInstantExtract: createPassageExtract } = useToastExtract();
  const [rssPassageRoot, setRssPassageRoot] = useState<HTMLElement | null>(null);
  const [rssFullContentRoot, setRssFullContentRoot] = useState<HTMLElement | null>(null);
  const [rssPassageFlashSeed, setRssPassageFlashSeed] = useState<{
    key: string;
    documentId: string;
    excerpt: string;
    draftCardType: "qa" | "cloze";
    resetDraftCards: boolean;
    autoEditDraft: boolean;
  } | null>(null);
  const [rssPassageLearn, setRssPassageLearn] = useState<{
    text: string;
    documentId: string;
  } | null>(null);
  const [rssPassageExtract, setRssPassageExtract] = useState<{
    text: string;
    documentId: string;
  } | null>(null);

  const rssArticleContent =
    selectedItem?.content || selectedItem?.description || "";
  const rssArticleFilePath = selectedItem
    ? selectedItem.link || `rss:${selectedItem.id}`
    : null;
  const rssArticleDocumentId = useMemo(
    () =>
      rssArticleFilePath
        ? passageDocuments.find((doc) => doc.filePath === rssArticleFilePath)?.id
        : undefined,
    [passageDocuments, rssArticleFilePath]
  );
  const rssPassageSourceRevision = useMemo(() => {
    if (!selectedItem) return "";
    return [
      "rss-rev1",
      selectedItem.feedId,
      selectedItem.id,
      showFullContent ? "full" : "reader",
      selectedItem.fullContentFetchedAt ?? "",
      sha256Short(rssArticleContent, 16),
    ].join(":");
  }, [
    selectedItem?.feedId,
    selectedItem?.id,
    selectedItem?.fullContentFetchedAt,
    showFullContent,
    rssArticleContent,
  ]);

  useEffect(() => {
    if (showFullContent) {
      setRssPassageRoot(null);
      return;
    }
    setRssPassageRoot(rssSelection.contentRef.current);
  }, [selectedItem?.id, showFullContent, rssArticleContent, rssSelection.contentRef]);

  const rssPassageAdapterKey = useMemo(
    () =>
      [
        "rss-passage",
        rssPassageSourceRevision,
        rssArticleDocumentId ?? "ephemeral",
        showFullContent ? "full" : "reader",
        rssPassageRoot ? "reader-root" : "no-reader-root",
        rssFullContentRoot ? "full-root" : "no-full-root",
      ].join("|"),
    [
      rssPassageSourceRevision,
      rssArticleDocumentId,
      showFullContent,
      rssPassageRoot,
      rssFullContentRoot,
    ]
  );

  const rssPassageAdapterFactory = useCallback((): PassageAdapter | null => {
    if (!selectedItem) return null;
    const root = showFullContent ? rssFullContentRoot : rssPassageRoot;
    const doc = root?.ownerDocument ?? null;
    if (!root || !doc) return null;
    const ownerToken = `rss:${selectedItemFeed?.id ?? selectedItem.feedId}:${selectedItem.id}:${
      showFullContent ? "full" : "reader"
    }`;
    return new DomBlockPassageAdapter({
      ownerToken,
      sourceRevision: rssPassageSourceRevision,
      kind: "rss",
      documentId: rssArticleDocumentId,
      articleId: selectedItem.id,
      articleRevision: rssPassageSourceRevision,
      roots: [{ doc, root }],
      sourceText: () =>
        buildRenderedSourceText(
          showFullContent
            ? (selectedItem.fullContent ?? selectedItem.content ?? selectedItem.description)
            : rssArticleContent,
          "html"
        ),
    });
  }, [
    selectedItem,
    selectedItemFeed?.id,
    showFullContent,
    rssFullContentRoot,
    rssPassageRoot,
    rssPassageSourceRevision,
    rssArticleDocumentId,
    rssArticleContent,
  ]);

  const rssPassageEnsureDocument = useCallback(async (): Promise<string | null> => {
    if (!selectedItem) return null;
    if (rssArticleDocumentId) return rssArticleDocumentId;
    try {
      const id = await ensureRssArticleDocument(selectedItemFeed, selectedItem, {
        documents: passageDocuments,
        addDocument: passageAddDocument,
        updateDocument: passageUpdateDocument,
      });
      return id;
    } catch (error) {
      toast.error(
        "Could not import article",
        error instanceof Error ? error.message : undefined
      );
      return null;
    }
  }, [
    selectedItem,
    selectedItemFeed,
    rssArticleDocumentId,
    passageDocuments,
    passageAddDocument,
    passageUpdateDocument,
    toast,
  ]);

  const rssPassageHandlers = useMemo<PassageActionHandlers>(
    () => ({
      canCreateObjects: Boolean(rssArticleDocumentId),
      learnThisEnabled: settings.features.aiLearnThis !== false,
      createExtract: ({ text }) => {
        if (!rssArticleDocumentId) return;
        setRssPassageExtract({ text, documentId: rssArticleDocumentId });
      },
      createFlashcard: ({ text }) => {
        if (!rssArticleDocumentId) return;
        setRssPassageFlashSeed({
          key: `rss-passage-card-${selectedItem?.id ?? "article"}-${Date.now()}`,
          documentId: rssArticleDocumentId,
          excerpt: text,
          draftCardType: "qa",
          resetDraftCards: true,
          autoEditDraft: true,
        });
      },
      createCloze: ({ text }) => {
        if (!rssArticleDocumentId) return;
        setRssPassageFlashSeed({
          key: `rss-passage-cloze-${selectedItem?.id ?? "article"}-${Date.now()}`,
          documentId: rssArticleDocumentId,
          excerpt: text,
          draftCardType: "cloze",
          resetDraftCards: true,
          autoEditDraft: true,
        });
      },
      learnThis: ({ text }) => {
        if (!rssArticleDocumentId) return;
        setRssPassageLearn({ text, documentId: rssArticleDocumentId });
      },
      highlight: ({ snapshot, text }) => {
        if (!rssArticleDocumentId) return;
        const locator: PassageLocator = snapshot.locator;
        const startOffset = "startOffset" in locator ? locator.startOffset : 0;
        const endOffset = "endOffset" in locator ? locator.endOffset : text.length;
        void createPassageExtract({
          documentId: rssArticleDocumentId,
          text,
          color: "yellow",
          selectionContext: {
            type: "text",
            surface: "html",
            documentId: rssArticleDocumentId,
            startOffset,
            endOffset,
            selectedText: text,
            anchor: { textQuote: { exact: text, prefix: "", suffix: "" } },
          },
        });
      },
    }),
    [rssArticleDocumentId, settings.features.aiLearnThis, selectedItem?.id, createPassageExtract]
  );

  const rssPassageScoring = usePassageScoring({
    documentId: rssArticleDocumentId,
    documentTitle: selectedItem?.title,
    sourceRevision: rssPassageSourceRevision,
    adapterFactory: rssPassageAdapterFactory,
    adapterKey: rssPassageAdapterKey,
    isForeground: isActiveTab,
    featureEnabled: settings.features.aiExtractWorthiness !== false,
    durable: Boolean(rssArticleDocumentId),
    handlers: rssPassageHandlers,
  });

  const rssPassageImport = useCallback(() => {
    void (async () => {
      const id = await rssPassageEnsureDocument();
      if (id) toast.success(t("ai.passageScoring.imported"));
    })();
  }, [rssPassageEnsureDocument, toast]);

  // Shared entry points for all three article layouts (list / magazine /
  // grid) so every layout offers the identical menu for the same article.
  const openArticleMenu = (feed: Feed, item: FeedItem, e: React.MouseEvent) => {
    articleMenu.openEvent(e, buildArticleMenuItems(feed, item));
  };
  const articleMenuKeyDown = (feed: Feed, item: FeedItem, e: React.KeyboardEvent) => {
    articleMenu.handleRowKeyDown(e, () => buildArticleMenuItems(feed, item));
  };

  const appearance = useResolvedThemeAppearance();
  const readingStyles = useMemo(() => rssReadingStyle(preferences, appearance), [preferences, appearance]);
  // Stable innerHTML object: menu-only rerenders must not replace the article
  // text nodes (React resets `innerHTML` for a fresh `{ __html }` object, which
  // collapses the native text selection).
  const articleHtml = useMemo(
    () => ({
      __html: sanitizeHtml(selectedItem?.content || selectedItem?.description || ""),
    }),
    [selectedItem?.content, selectedItem?.description],
  );

  const [isRssListScrolling, setIsRssListScrolling] = useState(false);
  const rssListItemKey = useCallback(
    (index: number) => {
      const entry = items[index];
      return entry ? JSON.stringify([entry.feed.id, entry.item.id]) : `index-${index}`;
    },
    [items],
  );
  const rssVirtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => rssListParentRef.current,
    estimateSize: () => 176,
    overscan: 10,
    getItemKey: rssListItemKey,
    onChange: (instance) => setIsRssListScrolling(instance.isScrolling),
  });
  // Instance property (not a constructor option in @tanstack/virtual-core
  // 3.13): only correct the scroll offset for rows wholly above the viewport.
  // Visible rows grow downward without pulling the reading position.
  rssVirtualizer.shouldAdjustScrollPositionOnItemSizeChange = (row, _delta, instance) =>
    row.end <= (instance.scrollOffset ?? 0);

  useEffect(() => {
    if (articleLayout !== "list") return;
    if (!selectedItem) return;
    const idx = items.findIndex(({ item }) => item.id === selectedItem.id);
    if (idx >= 0) {
      try {
        rssVirtualizer.scrollToIndex(idx, { align: "auto", behavior: "auto" });
      } catch {
        // ignore
      }
    }
  }, [selectedItem?.id, articleLayout]);

  // Presentation/scope identity: a scope change remounts local disclosure even
  // when the same article id survives in both scopes.
  const rssListScopeKey = useMemo(
    () =>
      JSON.stringify({
        activeCollectionId,
        viewMode,
        selectedFeedId: selectedFeed?.id ?? null,
        selectedFolderId,
        readingListId: activeReadingListFeeds?.id ?? null,
        activeSmartFeedId,
        activeSmartFeedBucket,
        activeSmartFeedSort,
        activeSmartFeedGroupStories,
        readingListFeeds: activeReadingListFeeds
          ? Array.from(activeReadingListFeeds.feedIds).sort()
          : [],
        selectedTagIds: Array.from(selectedTagIds).sort(),
        selectedTagFilter,
        searchQuery,
        intelligenceFilter,
        showDisliked,
        articleLayout,
        view_mode: preferences?.view_mode ?? null,
        density: preferences?.density ?? null,
        show_thumbnails: preferences?.show_thumbnails ?? null,
        thumbnail_size: preferences?.thumbnail_size ?? null,
        card_height: preferences?.card_height ?? null,
        excerpt_length: preferences?.excerpt_length ?? null,
        show_author: preferences?.show_author ?? null,
        show_date: preferences?.show_date ?? null,
        show_feed_icon: preferences?.show_feed_icon ?? null,
        sort_by: preferences?.sort_by ?? null,
        sort_order: preferences?.sort_order ?? null,
      }),
    [
      activeCollectionId,
      viewMode,
      selectedFeed?.id,
      selectedFolderId,
      activeReadingListFeeds,
      activeSmartFeedId,
      activeSmartFeedBucket,
      activeSmartFeedSort,
      activeSmartFeedGroupStories,
      selectedTagIds,
      selectedTagFilter,
      searchQuery,
      intelligenceFilter,
      showDisliked,
      articleLayout,
      preferences,
    ],
  );

  const renderListArticleActions = (feed: Feed, item: FeedItem) => (
    <>
      {!item.fullContent && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void fetchArticleFullContent(item.id, item.link);
          }}
          onKeyDown={(e) => articleMenuKeyDown(feed, item, e)}
          className={cn(iconButtonVariants({ size: "md" }), "rss-list-control")}
          title="Fetch full content"
          aria-label="Fetch full content"
        >
          <Download className="rss-list-control-icon" aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleToggleFavorite(feed, item);
        }}
        onKeyDown={(e) => articleMenuKeyDown(feed, item, e)}
        className={cn(iconButtonVariants({ size: "md" }), "rss-list-control")}
        title={item.favorite ? t("rssReader.removeFavorite") : t("rssReader.addFavorite")}
        aria-label={item.favorite ? t("rssReader.removeFavorite") : t("rssReader.addFavorite")}
        aria-pressed={item.favorite}
        data-rss-list-action="favorite"
      >
        {item.favorite ? (
          <Star className="rss-list-control-icon rss-list-star--active" aria-hidden="true" />
        ) : (
          <Star className="rss-list-control-icon" aria-hidden="true" />
        )}
      </button>
      <a
        href={item.link}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void handleOpenOriginal(item.link);
        }}
        onKeyDown={(e) => articleMenuKeyDown(feed, item, e)}
        className={cn(iconButtonVariants({ size: "md" }), "rss-list-control")}
        title={t("rssReader.openOriginal")}
        aria-label={t("rssReader.openOriginal")}
      >
        <ArrowSquareOut className="rss-list-control-icon" aria-hidden="true" />
      </a>
      {item.read && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void handleMarkUnread(feed, item);
          }}
          onKeyDown={(e) => articleMenuKeyDown(feed, item, e)}
          className={cn(iconButtonVariants({ size: "md" }), "rss-list-control")}
          title="Mark as unread"
          aria-label="Mark as unread"
        >
          <EyeSlash className="rss-list-control-icon" aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShowTrainingMenu(true);
          setTrainingMenuPosition({ x: e.clientX, y: e.clientY });
        }}
        onKeyDown={(e) => articleMenuKeyDown(feed, item, e)}
        className={cn(iconButtonVariants({ size: "md" }), "rss-list-control")}
        title={t("training.trainIntelligenceTitle")}
        aria-label={t("training.trainIntelligenceTitle")}
      >
        <GraduationCap className="rss-list-control-icon" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setSelectedItem(item);
          setSelectedItemFeed(feed);
          setShowTagInput(true);
        }}
        onKeyDown={(e) => articleMenuKeyDown(feed, item, e)}
        className={cn(iconButtonVariants({ size: "md" }), "rss-list-control")}
        title="Tag article"
        aria-label="Tag article"
      >
        <Tag className="rss-list-control-icon" aria-hidden="true" />
      </button>
    </>
  );

  // Scroll mode view - render before main layout
  if (scrollMode) {
    return (
      <RSSScrollMode
        onExit={() => {
          setScrollMode(false);
          setScrollScope(ALL_FEEDS_SCOPE);
        }}
        initialFeedId={selectedFeed?.id}
        scope={scrollScope}
        preferences={preferences}
      />
    );
  }

  const showSidebar = !isMobile || mobileView === "feeds";
  const showItemsList = !isMobile || mobileView === "items";
  const showReader = !isMobile || mobileView === "reader";

  return (
    <>
      <KeyboardShortcutProvider onAction={handleKeyboardAction} />
      <KeyboardHelpOverlay isOpen={showKeyboardHelp} onClose={() => setShowKeyboardHelp(false)} />
      {showManageTraining && (
        <div 
          className="fixed inset-0 z-50 backdrop-blur-md"
          style={{ backgroundColor: "var(--color-background)" }}
        >
          <ManageTrainingView onClose={() => setShowManageTraining(false)} />
        </div>
      )}
      {showDiscoverSites && (
        <div 
          className="fixed inset-0 z-50 backdrop-blur-md animate-tab-enter"
          style={{ backgroundColor: "var(--color-background)" }}
        >
          <DiscoverSitesPanel
            onClose={() => setShowDiscoverSites(false)}
            onSubscribe={(feed) => void handleDiscoverSiteSubscribe(feed)}
          />
        </div>
      )}
      {showTrainingMenu && selectedItem && selectedItemFeed && (
        <TrainingMenu
          article={selectedItem}
          feedId={selectedItemFeed.id}
          position={trainingMenuPosition}
          onClose={() => setShowTrainingMenu(false)}
        />
      )}
      <div className="h-full w-full bg-background">
        {isMobile && (
          <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b border-border/70">
            <div className="px-4 pt-3 pb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Rss className="w-4 h-4 text-orange-500" />
                {t("rssReader.title")}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setShowAddDialog(true)}
                  className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg mobile-density-tap"
                  title={t("common.addFeed")}
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  onClick={() => refreshAllFeeds("manual")}
                  disabled={isAutoRefreshing}
                  className={`p-2 rounded-lg mobile-density-tap disabled:opacity-50 disabled:cursor-not-allowed ${
                    syncFeedback === "error"
                      ? "text-red-600 dark:text-red-400 hover:bg-red-500/10"
                      : syncFeedback === "success"
                        ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                        : "text-green-600 dark:text-green-400 hover:bg-green-500/10"
                  }`}
                  title={
                    syncFeedback === "error"
                      ? t("rssReader.syncErrors")
                      : syncFeedback === "success"
                        ? t("rssReader.syncCompleted")
                        : t("rssReader.syncAllFeeds")
                  }
                >
                  {isAutoRefreshing ? (
                    <ArrowsClockwise className="w-4 h-4 animate-spin" />
                  ) : syncFeedback === "success" ? (
                    <CheckCircle className="w-4 h-4" />
                  ) : syncFeedback === "error" ? (
                    <X className="w-4 h-4" />
                  ) : (
                    <ArrowsClockwise className="w-4 h-4" />
                  )}
                </button>
                <button
                  onClick={() => setScrollMode(true)}
                  className="p-2 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 rounded-lg mobile-density-tap"
                  title={t("rssReader.scrollMode")}
                >
                  <Scroll className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setShowCustomization(true)}
                  className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg mobile-density-tap"
                  title={t("rssReader.customize")}
                >
                  <Gear className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="px-4 pb-3">
              <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-muted/60">
                <button
                  onClick={() => setMobileView("feeds")}
                  className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                    mobileView === "feeds"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground"
                  }`}
                >
                  {t("rssReader.feeds")}
                </button>
                <button
                  onClick={() => setMobileView("items")}
                  className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                    mobileView === "items"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground"
                  }`}
                >
                  {t("rssReader.articles")}
                </button>
                <button
                  onClick={() => selectedItem && setMobileView("reader")}
                  disabled={!selectedItem}
                  className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                    mobileView === "reader"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground"
                  } ${!selectedItem ? "opacity-50" : ""}`}
                >
                  {t("rssReader.reader")}
                </button>
              </div>
            </div>
          </div>
        )}
        <div className="h-full w-full flex flex-col lg:flex-row overflow-hidden rounded-xl border border-border/70 bg-card/60 shadow-[0_0_0_1px_rgba(15,23,42,0.04)]">
          {/* Sidebar */}
          <div
            className={`w-full lg:w-72 border-b lg:border-b-0 lg:border-r border-border/70 bg-card/60 flex-col min-h-0 min-w-0 ${showSidebar ? "flex" : "hidden"}`}
          >
            {/* Header */}
            <div className="px-4 pt-4 pb-3 border-b border-border/70 bg-gradient-to-b from-muted/30 via-muted/10 to-transparent shrink-0">
              <div className="flex items-center justify-between mb-3 gap-2 min-w-0">
                <h2 className="text-lg font-semibold text-foreground flex items-center gap-2 tracking-tight shrink-0">
                  <Rss className="w-5 h-5 text-orange-500" />
                  RSS
                </h2>
                <div className="flex flex-wrap gap-1 justify-end">
                  <button
                    onClick={() => setShowAddDialog(true)}
                    className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded transition-colors shrink-0"
                    title={t("common.addFeed")}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setShowUrlImport(true)}
                    className="p-2 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 rounded transition-colors shrink-0"
                    title={t("rssReader.importByUrl")}
                  >
                    <Link className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setShowNewsletterDirectory(true)}
                    className="p-2 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 rounded transition-colors shrink-0"
                    title={t("rssReader.browseDirectory")}
                  >
                    <Newspaper className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      setScrollScope(ALL_FEEDS_SCOPE);
                      setScrollMode(true);
                    }}
                    className="p-2 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 rounded transition-colors shrink-0"
                    title={t("rssReader.scrollMode")}
                  >
                    <Scroll className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      if (selectMode) exitSelectMode();
                      else setSelectMode(true);
                    }}
                    className={`p-2 rounded transition-colors shrink-0 ${
                      selectMode
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    }`}
                    title={t("rssReader.selectMode")}
                    aria-label={t("rssReader.selectMode")}
                    aria-pressed={selectMode}
                  >
                    <CheckSquare className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => refreshAllFeeds("manual")}
                    disabled={isAutoRefreshing}
                    className={`p-2 rounded transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                      syncFeedback === "error"
                        ? "text-red-600 dark:text-red-400 hover:bg-red-500/10"
                        : syncFeedback === "success"
                          ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                          : "text-green-600 dark:text-green-400 hover:bg-green-500/10"
                    }`}
                    title={
                      syncFeedback === "error"
                        ? t("rssReader.syncErrors")
                        : syncFeedback === "success"
                          ? t("rssReader.syncCompleted")
                          : t("rssReader.syncAllFeeds")
                    }
                  >
                    {isAutoRefreshing ? (
                      <ArrowsClockwise className="w-4 h-4 animate-spin" />
                    ) : syncFeedback === "success" ? (
                      <CheckCircle className="w-4 h-4" />
                    ) : syncFeedback === "error" ? (
                      <X className="w-4 h-4" />
                    ) : (
                      <ArrowsClockwise className="w-4 h-4" />
                    )}
                  </button>
                  {rssStudy.selectedRssItems.length > 0 && (
                    <button
                      onClick={() => rssStudy.clearBatch()}
                      title={`${rssStudy.selectedRssItems.length} article(s) batched for semantic graph — click to clear`}
                      className="flex items-center gap-1 px-1.5 h-8 rounded bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/20 hover:bg-orange-500/25 transition-colors text-[10px] font-semibold leading-none shrink-0"
                    >
                      <Brain className="w-3 h-3" />
                      <span>{rssStudy.selectedRssItems.length}</span>
                      <span className="text-orange-600 dark:text-orange-400 hover:text-red-500 font-bold">×</span>
                    </button>
                  )}
                  <div className="relative group shrink-0" ref={optionsMenuRef}>
                    <button
                      onClick={() => setShowOptionsMenu((v) => !v)}
                      aria-haspopup="menu"
                      aria-expanded={showOptionsMenu}
                      className={`p-2 rounded transition-colors shrink-0 ${
                        showOptionsMenu
                          ? "bg-muted/60 text-foreground"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      }`}
                      title={t("rssReader.moreOptions")}
                    >
                      <Gear className="w-4 h-4" />
                    </button>
                    <div
                      role="menu"
                      className={`absolute right-0 top-full mt-1 w-48 bg-card border border-border rounded-lg shadow-lg transition-all z-20 ${
                        showOptionsMenu
                          ? "opacity-100 visible"
                          : "opacity-0 invisible group-hover:opacity-100 group-hover:visible"
                      }`}
                    >
                      <button
                        onClick={() => {
                          handleImportOPML();
                          setShowOptionsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 first:rounded-t-lg flex items-center gap-2"
                      >
                        <ArrowSquareIn className="w-4 h-4" />
                        {t("rssReader.importOpml")}
                      </button>
                      <button
                        onClick={() => {
                          handleExportOPML();
                          setShowOptionsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        {t("rssReader.exportOpml")}
                      </button>
                      <div className="border-t border-border my-1" />
                      <button
                        onClick={() => {
                          setShowManageTraining(true);
                          setShowOptionsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center gap-2"
                      >
                        <GraduationCap className="w-4 h-4" />
                        Manage Training
                      </button>
                      <button
                        onClick={() => {
                          setShowDiscoverSites(true);
                          setShowOptionsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center gap-2"
                      >
                        <Globe className="w-4 h-4" />
                        Discover Sites
                      </button>
                      <button
                        onClick={() => {
                          setSemanticGraphOpen(true);
                          setShowOptionsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center gap-2"
                      >
                        <Graph className="w-4 h-4" />
                        {t("rssReader.semanticGraph")}
                      </button>
                      <button
                        onClick={() => {
                          setShowKeyboardHelp(true);
                          setShowOptionsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center gap-2"
                      >
                        <Keyboard className="w-4 h-4" />
                        Keyboard Shortcuts
                      </button>
                      <div className="border-t border-border my-1" />
                      <button
                        onClick={() => {
                          setShowCustomization(true);
                          setShowOptionsMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 last:rounded-b-lg flex items-center gap-2"
                      >
                        <Gear className="w-4 h-4" />
                        {t("rssReader.customize")}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {(syncFeedback !== "idle" || lastAutoRefresh) && (
                <div className="mt-2 text-xs text-muted-foreground">
                  {isAutoRefreshing || syncFeedback === "syncing"
                    ? t("rssReader.syncing")
                    : syncFeedback === "success"
                      ? t("rssReader.syncCompleted")
                      : syncFeedback === "error"
                        ? t("rssReader.syncFinishedErrors")
                        : t("rssReader.syncIdle")}{" "}
                  {lastAutoRefresh
                    ? `· Last sync ${lastAutoRefresh.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                    : ""}
                </div>
              )}

              {/* View mode tabs */}
              <div className="grid grid-cols-4 gap-1">
                <button
                  onClick={() => {
                    setSelectedFeed(null);
                    setSelectedFolderId(null);
                    setActiveReadingListFeeds(null);
                    setActiveSmartFeedId(null);
                    handleViewModeChange("all");
                  }}
                  className={`px-1 py-1.5 text-xs font-medium rounded-md transition-all ${
                    viewMode === "all" && !activeSmartFeedId
                      ? "bg-primary text-primary-foreground shadow-sm font-semibold"
                      : "text-muted-foreground hover:bg-muted/70"
                  }`}
                >
                  {t("rssReader.all")}
                </button>
                <button
                  onClick={() => handleViewModeChange("unread")}
                  className={`px-1 py-1.5 text-xs font-medium rounded-md transition-all relative flex items-center justify-center gap-1 ${
                    viewMode === "unread"
                      ? "bg-primary text-primary-foreground shadow-sm font-semibold"
                      : "text-muted-foreground hover:bg-muted/70"
                  }`}
                >
                  <span className="truncate">{t("rssReader.unread")}</span>
                  {unreadCount > 0 && (
                    <span
                      title={`${unreadCount} unread stories`}
                      className="px-1.5 py-0.5 bg-red-500 text-white text-[9px] font-bold rounded-full flex-shrink-0 min-w-[16px] text-center"
                    >
                      {unreadCount > 999 ? `${(unreadCount / 1000).toFixed(1)}k` : unreadCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => handleViewModeChange("favorites")}
                  className={`px-1 py-1.5 text-xs font-medium rounded-md transition-all truncate ${
                    viewMode === "favorites"
                      ? "bg-primary text-primary-foreground shadow-sm font-semibold"
                      : "text-muted-foreground hover:bg-muted/70"
                  }`}
                >
                  {t("rssReader.favorites")}
                </button>
                <button
                  onClick={() => setShowReadStories(true)}
                  className="px-1 py-1.5 text-xs font-medium rounded-md transition-all text-muted-foreground hover:bg-muted/70"
                >
                  Read
                </button>
              </div>

              {/* Intelligence filter controls */}
              <div className="flex items-center gap-1 mt-2">
                <button
                  onClick={() => setIntelligenceFilter(intelligenceFilter === "focus" ? "all" : "focus")}
                  className={`px-2 py-1 text-[10px] rounded-md transition-colors flex items-center gap-1 ${
                    intelligenceFilter === "focus"
                      ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400"
                      : "text-muted-foreground hover:bg-muted/70"
                  }`}
                  title="Focus mode: show liked stories"
                >
                  <Brain className="w-3 h-3" />
                  Focus
                </button>
                <button
                  onClick={toggleShowDisliked}
                  className={`px-2 py-1 text-[10px] rounded-md transition-colors ${
                    showDisliked
                      ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                      : "text-muted-foreground hover:bg-muted/70"
                  }`}
                  title="Show/hide disliked stories"
                >
                  <EyeSlash className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Feed list */}
            <PullToRefresh
              onRefresh={handlePullRefresh}
              disabled={!isMobile || isAutoRefreshing || feeds.length === 0 || dragModeActive}
              className="flex-1 min-h-0 overflow-hidden"
            >
            <div className="h-full min-h-0 overflow-y-auto overscroll-contain" data-scroll-container="true">
              <SmartFeedsSidebarSection
                smartFeeds={smartFeeds}
                activeSmartFeedId={activeSmartFeedId}
                progressByFeedId={smartFeedProgressById}
                onSelect={(sf) => handleSelectSmartFeedById(sf.id)}
                onScroll={launchSmartFeedScroll}
                onContextMenu={(sf, event) => smartFeedMenu.openEvent(event, smartFeedMenuItems(sf))}
                onMenuKeyDown={(sf, event) => smartFeedMenu.handleRowKeyDown(event, () => smartFeedMenuItems(sf))}
                onCreate={() => {
                  setEditingSmartFeed(null);
                  setSmartFeedDialogOpen(true);
                }}
                onEdit={(sf) => {
                  setEditingSmartFeed(sf);
                  setSmartFeedDialogOpen(true);
                }}
                onRefresh={(sf) => {
                  void handleRefreshSmartFeed(sf);
                }}
                onDelete={(sf) => {
                  void handleDeleteSmartFeed(sf);
                }}
              />
              {feeds.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  <Rss className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p className="mb-2">{t("rssReader.noFeeds")}</p>
                  <button
                    onClick={() => setShowAddDialog(true)}
                    className="text-orange-500 hover:underline text-sm"
                  >
                    {t("rssReader.addFirstFeed")}
                  </button>
                </div>
              ) : (
                <div>
                  {dragModeActive && draggedFeedTitle && (
                    <div className="px-3 py-2 border-b border-primary/20 bg-primary/10 text-primary">
                      <p className="text-xs font-medium">Moving {draggedFeedTitle}</p>
                      <p className="text-[11px] opacity-80">Release over a folder section to move it there. Press Esc to cancel.</p>
                    </div>
                  )}
                  {selectMode && (
                    <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-primary/20 bg-primary/5 px-3 py-2 backdrop-blur">
                      <span className="text-xs font-medium text-primary">
                        {t("rssReader.selectedCount", { count: selectedFeedIds.size })}
                      </span>
                      <div className="ml-auto flex items-center gap-1">
                        <button
                          onClick={handleScrollSelected}
                          disabled={selectedFeedIds.size === 0}
                          className="flex items-center gap-1 rounded-md bg-orange-500/15 px-2 py-1 text-xs font-medium text-orange-600 dark:text-orange-400 transition-colors hover:bg-orange-500/25 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={t("rssReader.scrollSelected")}
                        >
                          <Scroll className="w-3.5 h-3.5" />
                          {t("rssReader.scrollSelected")}
                        </button>
                        <button
                          onClick={() =>
                            openSaveAsDialog({
                              name: "",
                              feedIds: Array.from(selectedFeedIds),
                            })
                          }
                          disabled={selectedFeedIds.size === 0}
                          className="flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={t("rssReader.saveAsReadingList")}
                        >
                          <BookmarkSimple className="w-3.5 h-3.5" />
                          {t("rssReader.saveAsReadingList")}
                        </button>
                        <button
                          onClick={exitSelectMode}
                          className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          title={t("common.cancel")}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                  <ReadingListPanel
                    lists={readingLists}
                    feeds={feeds}
                    activeListId={activeReadingListFeeds?.id}
                    onLaunchScroll={handleLaunchReadingListScroll}
                    onLaunchList={handleLaunchReadingListList}
                    onEdit={openEditDialog}
                    onDuplicate={handleDuplicateReadingList}
                    onDelete={handleDeleteReadingList}
                  />
                  {groupedFeeds.sections.map((section) => (
                    <div
                      key={section.id}
                      onPointerEnter={() => {
                        if (!canDropIntoSection(section)) return;
                        setDragOverSectionId(section.id);
                      }}
                      onPointerLeave={(e) => {
                        const nextTarget = e.relatedTarget;
                        if (nextTarget instanceof Node && e.currentTarget.contains(nextTarget)) return;
                        if (dragOverSectionId === section.id) {
                          setDragOverSectionId(null);
                        }
                      }}
                      onPointerUp={() => {
                        if (!canDropIntoSection(section) || !draggedFeedId || !section.folderId) return;
                        handleMoveFeedToSection(draggedFeedId, section.folderId);
                      }}
                      className={`border-b border-border/70 transition-colors ${
                        dragOverSectionId === section.id
                          ? "bg-primary/5 ring-1 ring-inset ring-primary/30"
                          : dragModeActive && canDropIntoSection(section)
                            ? "bg-primary/[0.03]"
                            : ""
                      }`}
                    >
                      <div
                        onClick={() => {
                          setSelectedFeed(null);
                          setSelectedFolderId((prev) => (prev === section.id ? null : section.id));
                          setActiveReadingListFeeds(null);
                          setActiveSmartFeedId(null);
                          handleViewModeChange("all");
                        }}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-xs uppercase tracking-[0.18em] cursor-pointer transition-colors ${
                          selectedFolderId === section.id
                            ? "bg-primary/10 text-primary font-bold"
                            : dragOverSectionId === section.id
                              ? "bg-primary/10 text-primary"
                              : dragModeActive && canDropIntoSection(section)
                                ? "text-primary/80"
                                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {selectMode && (
                            <input
                              type="checkbox"
                              checked={section.feeds.every((f) => selectedFeedIds.has(f.id))}
                              ref={(el) => {
                                if (el) el.indeterminate =
                                  section.feeds.some((f) => selectedFeedIds.has(f.id)) &&
                                  !section.feeds.every((f) => selectedFeedIds.has(f.id));
                              }}
                              onChange={(e) => {
                                e.stopPropagation();
                                toggleFolderSelected(section.feeds.map((f) => f.id));
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="h-3.5 w-3.5 accent-primary cursor-pointer"
                              aria-label={t("rssReader.selectSection", { name: section.name })}
                            />
                          )}
                          <Folder className="w-3.5 h-3.5" />
                          {section.name}
                        </div>
                        <div className="flex items-center gap-1">
                          {/* Save this section as a Reading List. */}
                          {selectMode && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openSaveAsDialog({
                                  name: section.name,
                                  feedIds: section.feeds.map((f) => f.id),
                                });
                              }}
                              className="p-1 text-primary hover:bg-primary/10 rounded transition-colors normal-case tracking-normal"
                              title={t("rssReader.saveSectionAsList", { name: section.name })}
                              aria-label={t("rssReader.saveSectionAsList", { name: section.name })}
                            >
                              <BookmarkSimple className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {/* Scroll this section — opens Scroll Mode scoped to just
                              this folder/category. stopPropagation keeps the parent
                              header onClick (show combined article list) from firing. */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const scope: ScrollFeedScope = section.isFolder
                                ? { kind: "folder", folderId: section.folderId!, label: section.name }
                                : { kind: "category", category: section.name, label: section.name };
                              setScrollScope(scope);
                              setScrollMode(true);
                            }}
                            className="p-1 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 rounded transition-colors normal-case tracking-normal"
                            title={t("rssReader.scrollSection", { name: section.name })}
                            aria-label={t("rssReader.scrollSection", { name: section.name })}
                          >
                            <Scroll className="w-3.5 h-3.5" />
                          </button>
                          {dragModeActive && canDropIntoSection(section) && (
                            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium normal-case tracking-normal">
                              Drop here
                            </span>
                          )}
                        </div>
                      </div>
                      {dragOverSectionId === section.id && canDropIntoSection(section) && (
                        <div className="mx-3 mb-2 rounded-md border border-dashed border-primary/40 bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
                          Drop into {section.name}
                        </div>
                      )}
                      {section.feeds.map((feed) => (
                        <div
                          key={feed.id}
                          onContextMenu={(e) => {
                            feedMenu.openEvent(e, buildFeedMenuItems(feed));
                          }}
                          className={`group w-full ${selectMode ? "" : "cursor-grab"} px-4 py-2 text-left hover:bg-muted/70 transition-all flex items-start gap-2 border-l-2 ${
                            selectedFeed?.id === feed.id
                              ? "bg-primary/10 border-primary font-medium text-foreground"
                              : "border-transparent text-muted-foreground"
                          } ${draggedFeedId === feed.id ? "opacity-50 cursor-grabbing" : ""}`}
                        >
                          {selectMode && (
                            <input
                              type="checkbox"
                              checked={selectedFeedIds.has(feed.id)}
                              onChange={() => toggleFeedSelected(feed.id)}
                              onClick={(e) => e.stopPropagation()}
                              className="mt-1 h-3.5 w-3.5 accent-primary cursor-pointer flex-shrink-0"
                              aria-label={t("rssReader.selectFeed", { name: feed.title })}
                            />
                          )}
                          <button
                            type="button"
                            onPointerDown={(e) => {
                              if (selectMode) return;
                              e.preventDefault();
                              e.stopPropagation();
                              beginSidebarDrag(feed);
                            }}
                            className={`mt-1 rounded p-1 text-muted-foreground transition-colors ${
                              draggedFeedId === feed.id
                                ? "bg-primary/10 text-primary"
                                : "hover:bg-muted hover:text-foreground"
                            }`}
                            title={`Move ${feed.title}`}
                          >
                            <DotsSixVertical className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedFeed(feed);
                              setSelectedFolderId(null);
                              setActiveReadingListFeeds(null);
                              setActiveSmartFeedId(null);
                              handleViewModeChange("all");
                              if (isMobile) {
                                setMobileView("items");
                              }
                            }}
                            className="flex-1 flex items-start gap-2 min-w-0"
                          >
                            <div className="w-6 h-6 rounded bg-muted/80 flex items-center justify-center flex-shrink-0 mt-0.5 overflow-hidden">
                              {getFeedIcon(feed) ? (
                                <img
                                  src={getFeedIcon(feed)}
                                  alt=""
                                  className="w-6 h-6 object-cover"
                                />
                              ) : (
                                <Rss className="w-3 h-3 text-muted-foreground" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm text-foreground truncate">
                                  {feed.title}
                                </span>
                                {feed.unreadCount > 0 && (
                                  <span className="ml-1 px-1.5 bg-orange-500 text-white text-xs rounded-full">
                                    {feed.unreadCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                          {/* Feed settings button */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setFeedSettingsFeed(feed);
                              setShowFeedSettings(true);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-all"
                            title="Feed settings"
                          >
                            <DotsThreeVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}

                  {groupedFeeds.ungrouped.length > 0 && (
                    <div
                      className={`border-b border-border/70 transition-colors ${
                        dragOverSectionId === "ungrouped" ? "bg-primary/5 ring-1 ring-inset ring-primary/30" : ""
                      }`}
                      onPointerEnter={() => {
                        if (!draggedFeedId) return;
                        setDragOverSectionId("ungrouped");
                      }}
                      onPointerLeave={() => {
                        if (dragOverSectionId === "ungrouped") {
                          setDragOverSectionId(null);
                        }
                      }}
                      onPointerUp={() => {
                        if (!draggedFeedId) return;
                        handleMoveFeedToSection(draggedFeedId);
                      }}
                    >
                      {dragOverSectionId === "ungrouped" && (
                        <div className="mx-3 mt-2 rounded-md border border-dashed border-primary/40 bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
                          Remove from folder
                        </div>
                      )}
                      {groupedFeeds.ungrouped.map((feed) => (
                        <div
                          key={feed.id}
                          onContextMenu={(e) => {
                            feedMenu.openEvent(e, buildFeedMenuItems(feed));
                          }}
                          className={`group w-full cursor-grab px-3 py-2 text-left hover:bg-muted/70 transition-all flex items-start gap-2 border-l-2 ${
                            selectedFeed?.id === feed.id
                              ? "bg-primary/10 border-primary font-medium text-foreground"
                              : "border-transparent text-muted-foreground"
                          } ${draggedFeedId === feed.id ? "opacity-50 cursor-grabbing" : ""}`}
                        >
                          <button
                            type="button"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              beginSidebarDrag(feed);
                            }}
                            className={`mt-1 rounded p-1 text-muted-foreground transition-colors ${
                              draggedFeedId === feed.id
                                ? "bg-primary/10 text-primary"
                                : "hover:bg-muted hover:text-foreground"
                            }`}
                            title={`Move ${feed.title}`}
                          >
                            <DotsSixVertical className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedFeed(feed);
                              setSelectedFolderId(null);
                              setActiveReadingListFeeds(null);
                              setActiveSmartFeedId(null);
                              handleViewModeChange("all");
                              if (isMobile) {
                                setMobileView("items");
                              }
                            }}
                            className="flex-1 flex items-start gap-2 min-w-0"
                          >
                            <div className="w-6 h-6 rounded bg-muted/80 flex items-center justify-center flex-shrink-0 mt-0.5 overflow-hidden">
                              {getFeedIcon(feed) ? (
                                <img
                                  src={getFeedIcon(feed)}
                                  alt=""
                                  className="w-6 h-6 object-cover"
                                />
                              ) : (
                                <Rss className="w-3 h-3 text-muted-foreground" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm text-foreground truncate">
                                  {feed.title}
                                </span>
                                {feed.unreadCount > 0 && (
                                  <span className="ml-1 px-1.5 bg-orange-500 text-white text-xs rounded-full">
                                    {feed.unreadCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                          {/* Feed settings button */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setFeedSettingsFeed(feed);
                              setShowFeedSettings(true);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-all"
                            title="Feed settings"
                          >
                            <DotsThreeVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Tags as virtual feeds in sidebar */}
                  {tags.length > 0 && (
                    <div className="border-t border-border/70">
                      <div className="w-full px-3 py-2 flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-[0.18em]">
                        <Tag className="w-3.5 h-3.5" />
                        Tags
                        <button
                          onClick={() => setShowTagManagement(!showTagManagement)}
                          className={`ml-auto p-0.5 rounded transition-colors ${showTagManagement ? "text-primary" : "hover:text-foreground"}`}
                          title="Manage tags and prerequisites"
                        >
                          <Gear className="w-3 h-3" />
                        </button>
                      </div>
                      {tags.filter((t) => t.article_count && t.article_count > 0).map((tag) => (
                        <button
                          key={tag.id}
                          onClick={() => {
                            setActiveSmartFeedId(null);
                            setViewMode("favorites");
                            setSelectedTagIds(new Set([tag.id]));
                            setTagFilter(tag.id);
                            setSelectedFeed(null);
                            if (isMobile) setMobileView("items");
                          }}
                          className={`w-full px-4 py-2 text-left hover:bg-muted/70 transition-all flex items-center gap-2 border-l-2 ${
                            (viewMode === "favorites" && selectedTagIds.has(tag.id) && !selectedFeed)
                              ? "bg-primary/10 border-primary font-medium text-foreground"
                              : "border-transparent text-muted-foreground"
                          }`}
                        >
                          <div className="w-6 h-6 rounded bg-primary/10 flex items-center justify-center flex-shrink-0">
                            <Tag className="w-3 h-3 text-primary" />
                          </div>
                          <span className="text-sm text-foreground truncate flex-1">{tag.name}</span>
                          {tag.article_count != null && (
                            <span className="text-xs text-muted-foreground">{tag.article_count}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            </PullToRefresh>
          </div>

          {/* Main content */}
          <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
            {/* Items list */}
            <div
              className={`w-full ${
                (!isMobile && (selectedItem !== null || articleLayout === "list")) ? "lg:w-[420px]" : "lg:flex-1"
              } border-b lg:border-b-0 lg:border-r border-border/70 flex-col min-h-0 min-w-0 transition-all duration-300 ease-in-out ${showItemsList ? "flex" : "hidden"}`}
            >
              {/* Tag filter sidebar for saved stories */}
              {viewMode === "favorites" && tags.length > 0 && (
                <div className="px-3 py-2 border-b border-border/50">
                  <div className="flex items-center gap-1 mb-1.5">
                    <Tag className="w-3 h-3 text-muted-foreground" />
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Tags</span>
                    {selectedTagIds.size > 0 && (
                      <button
                        onClick={() => { setSelectedTagIds(new Set()); setTagFilter(null); }}
                        className="ml-auto text-[10px] text-muted-foreground hover:text-foreground"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {tags.filter((t) => t.article_count && t.article_count > 0).map((tag) => {
                      const isSelected = selectedTagIds.has(tag.id);
                      return (
                        <button
                          key={tag.id}
                          onClick={() => {
                            setSelectedTagIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(tag.id)) next.delete(tag.id);
                              else next.add(tag.id);
                              return next;
                            });
                            setTagFilter(selectedTagIds.has(tag.id) ? null : tag.id);
                          }}
                          className={`px-2 py-0.5 text-[11px] rounded-full transition-colors ${
                            isSelected
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted/70 text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {tag.name}
                          {tag.article_count != null && (
                            <span className="ml-1 opacity-70">{tag.article_count}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="px-5 pt-4 pb-3 border-b border-border/70 bg-gradient-to-b from-muted/20 via-muted/10 to-transparent">
                {activeSmartFeed ? (
                  <SmartFeedHeaderBar
                    feed={activeSmartFeed}
                    progress={smartFeedProgressById[activeSmartFeed.id]}
                    bucket={activeSmartFeedBucket}
                    sortOrder={activeSmartFeedSort ?? activeSmartFeed.sort_order}
                    groupSimilarStories={
                      activeSmartFeedGroupStories ?? activeSmartFeed.group_similar_stories
                    }
                    onBucketChange={(nextBucket) => {
                      clearPendingFeedbackForFeed(activeSmartFeed.id);
                      setActiveSmartFeedBucket(nextBucket);
                    }}
                    onSortOrderChange={(nextSort) => setActiveSmartFeedSort(nextSort)}
                    onToggleGroupStories={() =>
                      setActiveSmartFeedGroupStories((prev) =>
                        !(prev ?? activeSmartFeed.group_similar_stories),
                      )
                    }
                    onRefresh={() => {
                      void handleRefreshSmartFeed(activeSmartFeed);
                    }}
                    onCancel={() => {
                      void cancelSmartFeedEvaluation(activeSmartFeed.id);
                    }}
                    onEdit={() => {
                      setEditingSmartFeed(activeSmartFeed);
                      setSmartFeedDialogOpen(true);
                    }}
                    onDelete={() => {
                      void handleDeleteSmartFeed(activeSmartFeed);
                    }}
                    isMobile={isMobile}
                    onBackToFeeds={() => setMobileView("feeds")}
                  />
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-foreground truncate">
                        {itemsTitle}
                      </h3>
                      <p className="text-xs text-muted-foreground">{itemsSubtitle}</p>
                    </div>
                    {selectedFeed && (viewMode === "all" || viewMode === "unread") && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleRefreshFeed(selectedFeed)}
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg mobile-density-tap"
                          title={t("rssReader.refreshFeed")}
                        >
                          <ArrowsClockwise className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleMarkAllRead(selectedFeed.id)}
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg mobile-density-tap"
                          title={t("rssReader.markAllRead")}
                        >
                          <CheckCircle className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleRemoveFeed(selectedFeed.id)}
                          className="p-2 text-destructive hover:bg-destructive/20 rounded-lg mobile-density-tap"
                          title={t("rssReader.unsubscribe")}
                        >
                          <Trash className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 relative">
                  <MagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder={
                      activeSmartFeed
                        ? t("smartFeeds.searchPlaceholder")
                        : t("rssReader.searchArticles")
                    }
                    className="w-full pl-9 pr-3 py-2 bg-background/80 border border-border/70 rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/60"
                  />
                </div>

                {/* View mode switchers */}
                {!activeSmartFeed && (
                  <div className="mt-2 flex items-center gap-2">
                    <StoryViewModeSwitcher
                      currentMode={storyViewMode}
                      onModeChange={setStoryViewMode}
                      compact
                    />
                    <div className="flex items-center bg-muted/60 rounded-lg p-0.5">
                      {(["list", "magazine", "grid"] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => setArticleLayout(mode)}
                          className={`px-1.5 py-1 text-[10px] font-medium rounded-md capitalize transition-colors ${
                            articleLayout === mode
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {smartFeedToast && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mx-3 mt-2 px-3 py-2 rounded-lg border border-primary/30 bg-primary/10 text-xs flex items-center justify-between gap-2"
                >
                  <span className="text-foreground">{smartFeedToast.message}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {smartFeedToast.canUndo && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleSmartFeedFeedback(
                            smartFeedToast.smartFeedId,
                            smartFeedToast.articleId,
                            "UNDO",
                          );
                        }}
                        className="font-semibold text-primary hover:underline"
                      >
                        {t("smartFeeds.undoFeedback")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSmartFeedToast(null)}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label={t("common.close")}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* MagnifyingGlass results (FTS5) */}
              {viewMode === "search" && searchQuery && (
                <div className="p-3">
                  <SearchResults
                    results={searchResults}
                    query={searchQuery}
                    isLoading={isSearching}
                    onSelect={(result) => {
                      const feed = feeds.find((f) => f.id === result.feed_id);
                      if (feed) {
                        const item = feed.items.find((i) => i.id === result.id);
                        if (item) {
                          setSelectedItem(item);
                          setSelectedItemFeed(feed);
                        }
                      }
                    }}
                  />
                </div>
              )}

              <PullToRefresh
                onRefresh={handlePullRefresh}
                disabled={!isMobile || isAutoRefreshing || feeds.length === 0 || dragModeActive}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
              {items.length === 0 && !(viewMode === "search" && searchQuery) ? (
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-8 text-center text-muted-foreground mobile-density-section" data-scroll-container="true">
                  {activeSmartFeed
                    ? t("smartFeeds.emptyBucket")
                    : viewMode === "unread"
                      ? t("rssReader.noUnread")
                      : t("rssReader.noArticles")}
                </div>
              ) : !activeSmartFeed && articleLayout === "magazine" ? (
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain transition-all duration-300" data-scroll-container="true">
                  <MagazineLayout
                    preferences={preferences}
                    items={items}
                    onSelect={(feed, item) => handleItemClick(feed, item)}
                    onToggleFavorite={handleToggleFavorite}
                    onContextMenuEntry={openArticleMenu}
                    onMenuKeyDown={articleMenuKeyDown}
                    selectedItemId={selectedItem?.id}
                    showThumbnails={preferences?.show_thumbnails ?? true}
                    showAuthor={preferences?.show_author ?? true}
                    showDate={preferences?.show_date ?? true}
                    excerptLength={preferences?.excerpt_length ?? 150}
                  />
                </div>
              ) : !activeSmartFeed && articleLayout === "grid" ? (
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain transition-all duration-300" data-scroll-container="true">
                  <GridLayout
                    preferences={preferences}
                    items={items}
                    onSelect={(feed, item) => handleItemClick(feed, item)}
                    onContextMenuEntry={openArticleMenu}
                    onMenuKeyDown={articleMenuKeyDown}
                    selectedItemId={selectedItem?.id}
                    columnCount={preferences?.column_count ?? 3}
                    showThumbnails={preferences?.show_thumbnails ?? true}
                    showDate={preferences?.show_date ?? true}
                  />
                </div>
              ) : (
                <div ref={rssListParentRef} className="rss-list-viewport flex-1 min-h-0 overflow-y-auto overscroll-contain" data-scroll-container="true">
                  <div style={{ height: `${rssVirtualizer.getTotalSize()}px`, position: "relative" }} className={`mx-auto w-full ${selectedItem ? "" : "max-w-4xl"}`}>
                    {rssVirtualizer.getVirtualItems().map((virtualRow) => {
                      const entry = items[virtualRow.index];
                      if (!entry) return null;
                      const { feed, item } = entry;
                      const sfMeta = activeSmartFeedId ? smartFeedArticleMetaById.get(item.id) : undefined;
                      return (
                        <RSSListArticleCard
                          key={`${rssListScopeKey}:${feed.id}:${item.id}`}
                          feed={feed}
                          item={item}
                          preferences={preferences}
                          selected={selectedItem?.id === item.id}
                          index={virtualRow.index}
                          start={virtualRow.start}
                          isScrolling={isRssListScrolling}
                          measureElement={rssVirtualizer.measureElement}
                          actions={renderListArticleActions(feed, item)}
                          onSelect={(selectedFeedEntry, selectedItemEntry) =>
                            void handleItemClick(selectedFeedEntry, selectedItemEntry)
                          }
                          onContextMenu={(e) => openArticleMenu(feed, item, e)}
                          onMenuKeyDown={(e) => articleMenuKeyDown(feed, item, e)}
                          extraContent={
                            sfMeta && activeSmartFeedId ? (
                              <SmartFeedArticleExtras
                                article={sfMeta}
                                pendingFeedback={pendingFeedbackByFeed[activeSmartFeedId]?.[item.id]}
                                onFeedback={(type) => {
                                  void handleSmartFeedFeedback(activeSmartFeedId, item.id, type);
                                }}
                                onSelectSiblingSmartFeed={(sid) => handleSelectSmartFeedById(sid)}
                                onOpenClusterArticle={handleOpenClusterArticle}
                              />
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              )}
              </PullToRefresh>
            </div>

            {/* Article preview / Dashboard */}
            {(selectedItem || (!isMobile && articleLayout === "list")) && (
              <div
                className={`flex-1 flex flex-col min-h-0 min-w-0 bg-card/40 transition-all duration-300 ${showReader ? "flex" : "hidden"}`}
              >
                {selectedItem ? (
                  <>
                    <div className="px-6 py-4 border-b border-border/70 bg-gradient-to-r from-muted/20 via-muted/10 to-transparent flex items-center justify-between gap-3">
                      <div className="min-w-0 flex items-center gap-3">
                        {isMobile && (
                          <button
                            onClick={() => setMobileView("items")}
                            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg"
                            title={t("rssReader.backToArticles")}
                          >
                            <ArrowLeft className="w-4 h-4" />
                          </button>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground uppercase tracking-[0.18em]">
                            {selectedItemFeed?.title ?? t("rssReader.article")}
                          </p>
                          <h2 className="text-lg font-semibold text-foreground truncate">
                            {selectedItem.title}
                          </h2>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {selectedItemFeed && (
                          <button
                            onClick={() => handleToggleFavorite(selectedItemFeed, selectedItem)}
                            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg"
                            title={
                              selectedItem.favorite
                                ? t("rssReader.removeFavorite")
                                : t("rssReader.addFavorite")
                            }
                          >
                            {selectedItem.favorite ? (
                              <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                            ) : (
                              <Star className="w-4 h-4" />
                            )}
                          </button>
                        )}
                        {/* View Full Content Toggle */}
                        <button
                          onClick={() => setShowFullContent(!showFullContent)}
                          className={`p-2 rounded-lg transition-colors ${
                            showFullContent
                              ? "text-blue-600 bg-blue-100 dark:text-blue-400 dark:bg-blue-900/30"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                          }`}
                          title={showFullContent ? "Show RSS Content" : "View Full Content"}
                        >
                          <TextT className="w-4 h-4" />
                        </button>
                        {/* Add to Semantic Batch Toggle */}
                        <button
                          onClick={() => {
                            const isInBatch = rssStudy.selectedRssItems.some(i => i.id === selectedItem.id);
                            if (isInBatch) {
                              rssStudy.removeRssItemFromBatch(selectedItem.id);
                            } else {
                              rssStudy.addRssItemToBatch(selectedItem);
                            }
                          }}
                          className={`p-2 rounded-lg transition-all duration-200 ${
                            rssStudy.selectedRssItems.some(i => i.id === selectedItem.id)
                              ? "text-orange-600 bg-orange-100 dark:text-orange-400 dark:bg-orange-950/40 border border-orange-500/20"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                          }`}
                          title={
                            rssStudy.selectedRssItems.some(i => i.id === selectedItem.id)
                              ? "Remove from Semantic Study Batch"
                              : "Add to Semantic Study Batch"
                          }
                        >
                          <Brain className="w-4 h-4" />
                        </button>
                        {/* Annotations toggle */}
                        <button
                          onClick={() => setShowAnnotations(!showAnnotations)}
                          className={`p-2 rounded-lg transition-colors ${
                            showAnnotations
                              ? "text-amber-600 bg-amber-100 dark:text-amber-400 dark:bg-amber-900/30"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                          }`}
                          title="Annotations"
                        >
                          <Tag className="w-4 h-4" />
                        </button>
                        <a
                          href={selectedItem.link}
                          onClick={(e) => {
                            e.preventDefault();
                            void handleOpenOriginal(selectedItem.link);
                          }}
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg"
                          title={t("rssReader.openOriginal")}
                        >
                          <ArrowSquareOut className="w-4 h-4" />
                        </a>
                        <button
                          onClick={() => {
                            setUserClosedReader(true);
                            setSelectedItem(null);
                            setSelectedItemFeed(null);
                          }}
                          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-lg"
                          title={t("rssReader.closeArticleOpenDashboard")}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {/* Tag input bar */}
                    {selectedItem && (
                      <div className="px-4 py-2 border-b border-border/50 flex items-center gap-2">
                        <button
                          onClick={() => setShowTagInput(!showTagInput)}
                          className={`p-1 rounded transition-colors ${showTagInput ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground hover:bg-muted/70"}`}
                          title="Tags"
                        >
                          <Tag className="w-3.5 h-3.5" />
                        </button>
                        {selectedArticleTags.length > 0 && !showTagInput && (
                          <div className="flex items-center gap-1 flex-wrap">
                            {selectedArticleTags.map((tag) => (
                              <span key={tag.id} className="px-1.5 py-0.5 text-[10px] bg-primary/10 text-primary rounded-full">
                                {tag.name}
                              </span>
                            ))}
                          </div>
                        )}
                        {showTagInput && selectedItem && (
                          <div className="flex-1">
                            <TagInput
                              articleId={selectedItem.id}
                              selectedTags={selectedArticleTags}
                              onTagAdd={(tag) => {
                                setSelectedArticleTags((prev) => [...prev, tag]);
                              }}
                              onTagRemove={(tagId) => {
                                setSelectedArticleTags((prev) => prev.filter((t) => t.id !== tagId));
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                    {selectedItem &&
                      ((activeSmartFeedId && smartFeedArticleMetaById.has(selectedItem.id)) ||
                        selectedArticleSmartMemberships.length > 0) && (
                        <div className="px-6 py-2 border-b border-border/50 bg-primary/5">
                          {activeSmartFeedId && smartFeedArticleMetaById.has(selectedItem.id) ? (
                            <SmartFeedArticleExtras
                              compact
                              article={smartFeedArticleMetaById.get(selectedItem.id)!}
                              pendingFeedback={
                                pendingFeedbackByFeed[activeSmartFeedId]?.[selectedItem.id]
                              }
                              onFeedback={(type) => {
                                void handleSmartFeedFeedback(
                                  activeSmartFeedId,
                                  selectedItem.id,
                                  type,
                                );
                              }}
                              onSelectSiblingSmartFeed={(sid) => handleSelectSmartFeedById(sid)}
                              onOpenClusterArticle={handleOpenClusterArticle}
                            />
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="text-[11px] font-medium text-muted-foreground">
                                {t("smartFeeds.inSmartFeedsLabel")}
                              </span>
                              {selectedArticleSmartMemberships.map((badge) => (
                                <button
                                  key={badge.smart_feed_id}
                                  type="button"
                                  onClick={() => handleSelectSmartFeedById(badge.smart_feed_id)}
                                  className="px-2 py-0.5 rounded-full border border-primary/30 bg-background text-primary hover:bg-primary/10 text-[11px] transition-colors"
                                >
                                  {badge.smart_feed_name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    <div className="flex-1 flex min-h-0 relative overflow-hidden">
                      <div
                        className="flex-1 overflow-y-auto transition-colors duration-200"
                        style={{
                          backgroundColor: preferences?.theme_mode === "light"
                            ? "#ffffff"
                            : preferences?.theme_mode === "dark"
                            ? "#0f172a"
                            : undefined,
                          color: preferences?.theme_mode === "light"
                            ? "#0f172a"
                            : preferences?.theme_mode === "dark"
                            ? "#f8fafc"
                            : undefined
                        }}
                      >
                        {/* Conditional view rendering based on storyViewMode */}
                        {storyViewMode === "original" && selectedItem.link ? (
                          <><p className="px-4 py-2 text-sm text-muted-foreground">{t("rssCustomization.originalHint")}</p><OriginalView item={selectedItem} /></>
                        ) : storyViewMode === "story" && selectedItemFeed ? (
                          <StoryView
                            item={selectedItem}
                            feed={selectedItemFeed}
                            items={items.map((i) => i.item)}
                            onSelectItem={(item) => {
                              const match = items.find((i) => i.item.id === item.id);
                              if (match) {
                                setSelectedItem(item);
                                setSelectedItemFeed(match.feed);
                              }
                            }}
                            onToggleFavorite={handleToggleFavorite}
                            preferences={preferences}
                          />
                        ) : showFullContent ? (
                          <RSSFullContentView
                            item={selectedItem}
                            feed={selectedItemFeed}
                            preferences={preferences}
                            onSavePreferences={handleSavePreferences}
                            onContentRoot={setRssFullContentRoot}
                          />
                        ) : (
                          <div className="reading-surface" data-paper-surface={(!preferences?.theme_mode || preferences.theme_mode === "system") ? "reading" : undefined} style={readingStyles}>
                            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground mb-4 reading-meta">
                              {(preferences?.show_feed_icon ?? true) && selectedItemFeed && getFeedIcon(selectedItemFeed) && <img src={getFeedIcon(selectedItemFeed)} alt="" className="w-4 h-4 rounded-sm"/>}
                              {(preferences?.show_date ?? true) && (
                                <span>{formatFeedDate(selectedItem.pubDate)}</span>
                              )}
                              {(preferences?.show_author ?? true) && selectedItem.author && (
                                <span>by {selectedItem.author}</span>
                              )}
                            </div>
                            <div
                              ref={setRssProseRef}
                              className="prose prose-sm max-w-none text-foreground dark:prose-invert reading-prose rss-reading-prose"
                              onContextMenu={rssSelection.handleContextMenu}
                              onMouseDown={rssSelection.handleMouseDown}
                              onClick={(e) => {
                                const target = e.target as HTMLElement;
                                const link = target.closest("a[href]") as HTMLAnchorElement | null;
                                if (!link) return;
                                e.preventDefault();
                                void handleOpenOriginal(link.href);
                              }}
                              dangerouslySetInnerHTML={articleHtml}
                            />
                          </div>
                        )}
                      </div>

                      {showAnnotations && (
                        <div className="w-80 border-l border-border/70 flex-shrink-0 h-full bg-card">
                          <AnnotationsPanel
                            articleId={selectedItem.id}
                            onClose={() => setShowAnnotations(false)}
                          />
                        </div>
                      )}

                      {showTagManagement && (
                        <div className="w-80 border-l border-border/70 flex-shrink-0 h-full bg-card">
                          <TagManagementView onClose={() => setShowTagManagement(false)} />
                        </div>
                      )}
                      {rssSelection.overlays}
                      {rssImageViewer.viewerOverlay}
                      <PassageScoreOverlay
                        results={rssPassageScoring.results}
                        projectRects={rssPassageScoring.projectRects}
                        narrow={isMobile}
                        visible={rssPassageScoring.visible}
                        openPassageId={rssPassageScoring.openPassageId}
                        onOpen={rssPassageScoring.openSuggestion}
                        onClose={rssPassageScoring.closeSuggestion}
                        onAction={(action, passageId) => {
                          void rssPassageScoring.performAction(action, passageId);
                        }}
                        onDismiss={(passageId) => {
                          void rssPassageScoring.dismiss(passageId);
                        }}
                        onShowSource={rssPassageScoring.showSource}
                        statusReasonKey={rssPassageScoring.statusReasonKey}
                        canCreateObjects={Boolean(rssArticleDocumentId)}
                        learnThisEnabled={settings.features.aiLearnThis !== false}
                        importRequired={!rssArticleDocumentId}
                        onImportRequired={rssPassageImport}
                      />
                      <FlashcardStudioModal
                        isOpen={!!rssPassageFlashSeed}
                        onClose={() => setRssPassageFlashSeed(null)}
                        seed={rssPassageFlashSeed}
                      />
                      <LearnThisProposalSheet
                        open={!!rssPassageLearn}
                        text={rssPassageLearn?.text ?? ""}
                        passage={rssPassageLearn?.text ?? ""}
                        documentId={rssPassageLearn?.documentId}
                        documentTitle={selectedItem?.title}
                        onClose={() => setRssPassageLearn(null)}
                      />
                      {rssPassageExtract ? (
                        <CreateExtractDialog
                          documentId={rssPassageExtract.documentId}
                          selectedText={rssPassageExtract.text}
                          isOpen
                          onClose={() => setRssPassageExtract(null)}
                          onCreate={() => setRssPassageExtract(null)}
                        />
                      ) : null}
                    </div>
                  </>
                ) : (
                  <RSSDashboard
                    feeds={feeds}
                    selectedRssItemsCount={rssStudy.selectedRssItems.length}
                    onViewModeChange={handleViewModeChange}
                    onSelectArticle={(feed, item) => {
                      setActiveSmartFeedId(null);
                      setSelectedFeed(feed);
                      setSelectedItem(item);
                      setSelectedItemFeed(feed);
                    }}
                    onSelectFeed={(feed) => {
                      setActiveSmartFeedId(null);
                      setSelectedFeed(feed);
                      handleViewModeChange("all");
                    }}
                    onOpenDiscover={() => setShowDiscoverSites(true)}
                    onOpenAddFeed={() => setShowAddDialog(true)}
                    onImportOPML={handleImportOPML}
                    onOpenSemanticGraph={() => setSemanticGraphOpen(true)}
                    onOpenShortcutsHelp={() => setShowKeyboardHelp(true)}
                    onSyncAll={() => refreshAllFeeds("manual")}
                    isSyncing={isAutoRefreshing}
                    smartFeeds={smartFeeds}
                    smartFeedProgressById={smartFeedProgressById}
                    onSelectSmartFeed={(sf) => handleSelectSmartFeedById(sf.id)}
                    onCreateSmartFeed={() => {
                      setEditingSmartFeed(null);
                      setSmartFeedDialogOpen(true);
                    }}
                    onEditSmartFeed={(sf) => {
                      setEditingSmartFeed(sf);
                      setSmartFeedDialogOpen(true);
                    }}
                    onRefreshSmartFeed={(sf) => {
                      void handleRefreshSmartFeed(sf);
                    }}
                    onCancelSmartFeed={(sf) => {
                      void cancelSmartFeedEvaluation(sf.id);
                    }}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Add Feed Dialog */}
        {showAddDialog && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-card border border-border rounded-lg p-6 w-full max-w-md">
              <h2 className="text-xl font-semibold text-foreground mb-4">
                {t("rssReader.addRssFeed")}
              </h2>
              <input
                type="url"
                value={newFeedUrl}
                onChange={(e) => setNewFeedUrl(e.target.value)}
                placeholder="https://example.com/feed.xml"
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary mb-4"
              />
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => {
                    setShowAddDialog(false);
                    setNewFeedUrl("");
                  }}
                  className="px-4 py-2 text-muted-foreground hover:bg-muted rounded-lg transition-colors"
                >
                  {t("common.cancel")}
                </button>
                <button
                  onClick={handleAddFeed}
                  disabled={isAdding || !newFeedUrl}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 disabled:opacity-50"
                >
                  {isAdding ? t("common.adding") : t("common.addFeed")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* URL Import Modal */}
        {showUrlImport && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-card border border-border rounded-xl p-6 w-full max-w-lg shadow-xl">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Link className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold">{t("rssReader.importNewsletter")}</h2>
                    <p className="text-sm text-muted-foreground">
                      {t("rssReader.importNewsletterDesc")}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowUrlImport(false)}
                  className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <NewsletterUrlImporter
                onSuccess={(_feed) => {
                  loadFeeds();
                  setShowUrlImport(false);
                }}
                onCancel={() => setShowUrlImport(false)}
              />
            </div>
          </div>
        )}

        {/* Customization Panel */}
        <RSSCustomizationPanel
          feedId={selectedFeed?.id}
          currentPreferences={preferences}
          isOpen={showCustomization}
          onClose={() => setShowCustomization(false)}
          onSave={handleSavePreferences}
        />

        {/* Feed Settings Dialog */}
        <FeedSettingsDialog
          feed={feedSettingsFeed}
          isOpen={showFeedSettings}
          onClose={() => setShowFeedSettings(false)}
          onUpdate={(updatedFeed) => {
            setFeeds(feeds.map((f) => (f.id === updatedFeed.id ? updatedFeed : f)));
          }}
        />

        {/* Create / Edit Reading List Dialog */}
        <CreateEditReadingListDialog
          isOpen={readingListDialogOpen}
          editing={editingReadingList}
          prefill={dialogPrefill}
          feeds={feeds}
          sections={groupedFeeds.sections}
          onClose={() => {
            setReadingListDialogOpen(false);
            setEditingReadingList(null);
            setDialogPrefill(null);
          }}
          onSave={handleSaveReadingList}
        />

        {/* Create / Edit Smart Feed Dialog */}
        <SmartFeedDialog
          isOpen={smartFeedDialogOpen}
          editing={editingSmartFeed}
          feeds={feeds}
          sections={groupedFeeds.sections}
          capabilities={smartFeedCapabilities}
          onClose={() => {
            setSmartFeedDialogOpen(false);
            setEditingSmartFeed(null);
          }}
          onSave={handleSaveSmartFeed}
          onExport={exportSmartFeeds}
          onImport={importSmartFeedsPayload}
        />
      </div>

      {/* Newsletter Directory Modal */}
      {showNewsletterDirectory && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm">
          <div 
            className="h-full w-full backdrop-blur-md"
            style={{ backgroundColor: "var(--color-background)" }}
          >
            <button
              onClick={() => setShowNewsletterDirectory(false)}
              className="absolute top-4 right-4 z-10 p-2 bg-muted/80 hover:bg-muted text-foreground rounded-lg backdrop-blur-sm transition-colors"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
            <NewsletterDirectory
              onSubscribe={(_feed) => {
                // Refresh feeds after subscription
                loadFeeds();
              }}
              onClose={() => setShowNewsletterDirectory(false)}
            />
          </div>
        </div>
      )}
      {/* Semantic Graph Panel Overlay */}
      <SemanticGraphPanel
        isOpen={isSemanticGraphOpen}
        onClose={() => setSemanticGraphOpen(false)}
        items={queueItems}
        focalTopic=""
        onStartSessionWithFilter={(filteredItems) => {
          useQueueStore.getState().setCustomSubset(filteredItems);
          useTabsStore.getState().addTab({
            title: "Queue",
            icon: "📚",
            type: "queue",
            content: useTabsStore.getState().tabs.find(t => t.type === "queue")?.content || (() => null) as any,
            closable: true,
          });
        }}
        embeddingConfig={embeddingConfig}
      />
      <ContextMenu
        menuId="rss-article-menu"
        items={articleMenu.items}
        visible={articleMenu.visible}
        position={articleMenu.position}
        onClose={articleMenu.closeToTrigger}
      />
      <ContextMenu
        menuId="rss-smart-feed-menu"
        items={smartFeedMenu.items}
        visible={smartFeedMenu.visible}
        position={smartFeedMenu.position}
        onClose={smartFeedMenu.closeToTrigger}
      />
      <ContextMenu
        menuId="rss-feed-menu"
        items={feedMenu.items}
        visible={feedMenu.visible}
        position={feedMenu.position}
        onClose={feedMenu.closeToTrigger}
      />
    </>
  );
}
