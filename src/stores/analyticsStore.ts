import { create } from "zustand";
import {
  dismissLearningInsight,
  getActivityData,
  getCategoryStats,
  getComprehensiveAnalytics,
  getDashboardStats,
  getLearningInsightPreferences,
  getLeechDashboard,
  getMemoryStats,
  listDismissedLearningInsights,
  updateLearningInsightPreferences,
  type ActivityDay,
  type AnalyticsQueryFilter,
  type CategoryStats,
  type ComprehensiveAnalyticsReport,
  type DashboardStats,
  type LearningInsightPreferences,
  type LeechItem,
  type MemoryStats,
} from "../api/analytics";
import {
  getLearningSessionDetail,
  listLearningSessions,
  type LearningSessionDetail,
  type LearningSessionListFilter,
  type LearningSessionListPage,
} from "../api/learning-sessions";
import { isTauri } from "../lib/tauri";
import { useCollectionStore } from "./collectionStore";

export type AnalyticsSectionId =
  | "overview"
  | "sessions"
  | "memory"
  | "reading_media"
  | "study_plans"
  | "habits_goals"
  | "insights";

export type AnalyticsDatePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "year"
  | "all"
  | "custom";

export function resolveDatePresetRange(
  preset: AnalyticsDatePreset,
  customStart?: string,
  customEnd?: string,
): { startDate: string; endDate: string } {
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const today = fmt(now);

  switch (preset) {
    case "today":
      return { startDate: today, endDate: today };
    case "yesterday": {
      const y = new Date(now);
      y.setUTCDate(y.getUTCDate() - 1);
      const ys = fmt(y);
      return { startDate: ys, endDate: ys };
    }
    case "7d": {
      const s = new Date(now);
      s.setUTCDate(s.getUTCDate() - 6);
      return { startDate: fmt(s), endDate: today };
    }
    case "90d": {
      const s = new Date(now);
      s.setUTCDate(s.getUTCDate() - 89);
      return { startDate: fmt(s), endDate: today };
    }
    case "year": {
      return { startDate: `${now.getUTCFullYear()}-01-01`, endDate: today };
    }
    case "all":
      return { startDate: "2020-01-01", endDate: today };
    case "custom":
      return {
        startDate: customStart || today,
        endDate: customEnd || today,
      };
    case "30d":
    default: {
      const s = new Date(now);
      s.setUTCDate(s.getUTCDate() - 29);
      return { startDate: fmt(s), endDate: today };
    }
  }
}

interface AnalyticsState {
  dashboardStats: DashboardStats | null;
  memoryStats: MemoryStats | null;
  activityData: ActivityDay[];
  categoryStats: CategoryStats[];
  leechItems: LeechItem[];
  comprehensiveReport: ComprehensiveAnalyticsReport | null;
  sessionsPage: LearningSessionListPage;
  selectedSessionDetail: LearningSessionDetail | null;
  dismissedInsights: string[];
  insightPreferences: LearningInsightPreferences;

  activeSection: AnalyticsSectionId;
  datePreset: AnalyticsDatePreset;
  filter: AnalyticsQueryFilter;
  sessionFilter: LearningSessionListFilter;

  isLoading: boolean;
  error: string | null;

  setActiveSection: (section: AnalyticsSectionId) => void;
  setDatePreset: (preset: AnalyticsDatePreset, customStart?: string, customEnd?: string) => void;
  setFilter: (patch: Partial<AnalyticsQueryFilter>) => void;
  setSessionFilter: (patch: Partial<LearningSessionListFilter>) => void;
  openSessionDetail: (sessionId: string) => Promise<void>;
  closeSessionDetail: () => void;
  dismissInsight: (dedupeKey: string, category: string) => Promise<void>;
  updateInsightPreferences: (prefs: LearningInsightPreferences) => Promise<void>;

  loadDashboardStats: () => Promise<void>;
  loadMemoryStats: () => Promise<void>;
  loadActivityData: (days?: number) => Promise<void>;
  loadCategoryStats: () => Promise<void>;
  loadLeechDashboard: (threshold?: number) => Promise<void>;
  loadComprehensive: () => Promise<void>;
  loadSessions: () => Promise<void>;
  loadAll: () => Promise<void>;
}

const initialRange = resolveDatePresetRange("30d");

export const useAnalyticsStore = create<AnalyticsState>((set, get) => ({
  dashboardStats: null,
  memoryStats: null,
  activityData: [],
  categoryStats: [],
  leechItems: [],
  comprehensiveReport: null,
  sessionsPage: { sessions: [], totalCount: 0 },
  selectedSessionDetail: null,
  dismissedInsights: [],
  insightPreferences: {
    disabledCategories: [],
    sleepCorrelationOptIn: false,
    analyticsRetentionDays: null,
  },

  activeSection: "overview",
  datePreset: "30d",
  filter: {
    startDate: initialRange.startDate,
    endDate: initialRange.endDate,
    modeScope: "all",
    comparePrevious: true,
  },
  sessionFilter: {
    limit: 25,
    offset: 0,
  },

  isLoading: false,
  error: null,

  setActiveSection: (section) => set({ activeSection: section }),

  setDatePreset: (preset, customStart, customEnd) => {
    const range = resolveDatePresetRange(preset, customStart, customEnd);
    set((state) => ({
      datePreset: preset,
      filter: { ...state.filter, startDate: range.startDate, endDate: range.endDate },
    }));
    void get().loadComprehensive();
    void get().loadSessions();
  },

  setFilter: (patch) => {
    set((state) => ({ filter: { ...state.filter, ...patch } }));
    void get().loadComprehensive();
  },

  setSessionFilter: (patch) => {
    set((state) => ({ sessionFilter: { ...state.sessionFilter, ...patch } }));
    void get().loadSessions();
  },

  openSessionDetail: async (sessionId) => {
    try {
      const detail = await getLearningSessionDetail(sessionId);
      set({ selectedSessionDetail: detail, activeSection: "sessions" });
    } catch {
      // Keep UI resilient
    }
  },

  closeSessionDetail: () => set({ selectedSessionDetail: null }),

  dismissInsight: async (dedupeKey, category) => {
    set((state) => ({
      dismissedInsights: Array.from(new Set([...state.dismissedInsights, dedupeKey])),
    }));
    if (isTauri()) {
      await dismissLearningInsight(dedupeKey, category).catch(() => {});
    }
  },

  updateInsightPreferences: async (prefs) => {
    set({ insightPreferences: prefs });
    if (isTauri()) {
      await updateLearningInsightPreferences(prefs).catch(() => {});
    }
  },

  loadDashboardStats: async () => {
    set({ isLoading: true, error: null });
    try {
      const collectionId = useCollectionStore.getState().activeCollectionId;
      const stats = await getDashboardStats(collectionId ?? undefined);
      set({ dashboardStats: stats, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Failed to load dashboard stats",
        isLoading: false,
      });
    }
  },

  loadMemoryStats: async () => {
    set({ isLoading: true, error: null });
    try {
      const stats = await getMemoryStats();
      set({ memoryStats: stats, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Failed to load memory stats",
        isLoading: false,
      });
    }
  },

  loadActivityData: async (days = 30) => {
    set({ isLoading: true, error: null });
    try {
      const data = await getActivityData(days);
      set({ activityData: data, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Failed to load activity data",
        isLoading: false,
      });
    }
  },

  loadCategoryStats: async () => {
    set({ isLoading: true, error: null });
    try {
      const stats = await getCategoryStats();
      set({ categoryStats: stats, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Failed to load category stats",
        isLoading: false,
      });
    }
  },

  loadLeechDashboard: async (threshold = 8) => {
    set({ isLoading: true, error: null });
    try {
      const leechItems = await getLeechDashboard(threshold);
      set({ leechItems, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Failed to load leech dashboard",
        isLoading: false,
      });
    }
  },

  loadComprehensive: async () => {
    if (!isTauri()) return;
    try {
      const report = await getComprehensiveAnalytics(get().filter);
      set({ comprehensiveReport: report });
    } catch {
      // Preserve existing state on transient error
    }
  },

  loadSessions: async () => {
    if (!isTauri()) return;
    try {
      const { filter, sessionFilter } = get();
      const page = await listLearningSessions({
        ...sessionFilter,
        startDate: filter.startDate ? `${filter.startDate}T00:00:00Z` : undefined,
        endDate: filter.endDate ? `${filter.endDate}T23:59:59Z` : undefined,
      });
      set({ sessionsPage: page });
    } catch {
      // Preserve existing state
    }
  },

  loadAll: async () => {
    set({ isLoading: true, error: null });
    try {
      const collectionId = useCollectionStore.getState().activeCollectionId;
      const [dashboardStats, memoryStats, activityData, categoryStats, leechItems] =
        await Promise.all([
          getDashboardStats(collectionId ?? undefined),
          getMemoryStats(),
          getActivityData(30),
          getCategoryStats(),
          getLeechDashboard(8),
        ]);

      if (isTauri()) {
        const [comprehensiveReport, sessionsPage, dismissedInsights, insightPreferences] =
          await Promise.all([
            getComprehensiveAnalytics(get().filter).catch(() => null),
            listLearningSessions(get().sessionFilter).catch(() => ({ sessions: [], totalCount: 0 })),
            listDismissedLearningInsights().catch(() => []),
            getLearningInsightPreferences().catch(() => get().insightPreferences),
          ]);
        set({
          dashboardStats,
          memoryStats,
          activityData,
          categoryStats,
          leechItems,
          comprehensiveReport,
          sessionsPage,
          dismissedInsights,
          insightPreferences,
          isLoading: false,
        });
      } else {
        set({
          dashboardStats,
          memoryStats,
          activityData,
          categoryStats,
          leechItems,
          isLoading: false,
        });
      }
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Failed to load analytics data",
        isLoading: false,
      });
    }
  },
}));
