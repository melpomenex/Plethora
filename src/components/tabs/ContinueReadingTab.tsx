/**
 * Continue Reading Tab (Tauri + tabbed UI)
 *
 * Mirrors the web ContinueReadingPage, but opens documents in tabs instead of
 * navigating routes.
 */

import { useEffect, useMemo } from "react";
import {
  type DocumentWithProgress,
  getProgressGroup,
  PROGRESS_GROUPS,
  type ProgressGroup,
} from "../../types/position";
import { useTabsStore } from "../../stores";
import { useDocumentStore } from "../../stores/documentStore";
import { useI18n } from "../../lib/i18n";
import { formatRelativeTime } from "../../utils/relativeTime";
import { useIsActiveTab } from "../common/Tabs";
import { useStartupStore } from "../../stores/startupStore";
import { useCollectionStore } from "../../stores/collectionStore";
import { openDocumentAtLocation } from "../../utils/openDocumentAtLocation";
import type { StartupProgressItem } from "../../types/startup";

interface GroupedDocuments {
  group: ProgressGroup;
  info: (typeof PROGRESS_GROUPS)[ProgressGroup];
  documents: DocumentWithProgress[];
}

const EMPTY_STARTUP_PROGRESS: StartupProgressItem[] = [];

export function ContinueReadingTab() {
  const addTab = useTabsStore((state) => state.addTab);
  const { t } = useI18n();
  const documentsInStore = useDocumentStore((state) => state.documents);
  const activeCollectionId = useCollectionStore((state) => state.activeCollectionId);

  const isActiveTab = useIsActiveTab();
  const ensureStartup = useStartupStore((state) => state.ensureStartup);
  const startupStatus = useStartupStore((state) => state.status);
  const startupError = useStartupStore((state) => state.error);
  const documents = useStartupStore((state) => state.snapshot?.continueReading ?? EMPTY_STARTUP_PROGRESS)
    .filter((doc) => doc.progress < 100);
  const loading = isActiveTab && (startupStatus === "idle" || startupStatus === "loading");
  const error = startupStatus === "error" ? startupError : null;

  useEffect(() => {
    if (!isActiveTab) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryDelay = 3_000;

    const attempt = () => {
      if (cancelled) return;
      void ensureStartup("continue-reading").then((snapshot) => {
        if (cancelled) return;
        const status = useStartupStore.getState().status;
        if (snapshot == null && status !== "ready" && status !== "error") {
          retryTimer = setTimeout(attempt, retryDelay);
          retryDelay = Math.min(retryDelay * 2, 15_000);
        }
      });
    };

    attempt();
    return () => {
      cancelled = true;
      if (retryTimer !== undefined) clearTimeout(retryTimer);
    };
  }, [activeCollectionId, ensureStartup, isActiveTab]);

  const groups: GroupedDocuments[] = useMemo(() => {
    const grouped = documents.reduce<Record<ProgressGroup, DocumentWithProgress[]>>((acc, doc) => {
      const group = getProgressGroup(doc.progress);
      if (!acc[group]) acc[group] = [];
      acc[group].push(doc);
      return acc;
    }, {} as Record<ProgressGroup, DocumentWithProgress[]>);

    return Object.entries(grouped)
      .filter(([group]) => group !== "completed")
      .map(([group, docs]) => ({
        group: group as ProgressGroup,
        info: PROGRESS_GROUPS[group as ProgressGroup],
        documents: docs.sort((a, b) => (b.date_modified ?? 0) - (a.date_modified ?? 0)),
      }))
      .sort((a, b) => {
        const priority = { "not-started": 0, "just-started": 1, halfway: 2, "almost-done": 3 } as const;
        return priority[a.group] - priority[b.group];
      });
  }, [documents]);

  const openDocument = (doc: DocumentWithProgress) => {
    const full = documentsInStore.find((d) => d.id === doc.id);
    const fileType = full?.fileType;
    const icon = fileType === "pdf"
      ? "📕"
      : fileType === "epub"
        ? "📖"
        : fileType === "youtube"
          ? "📺"
          : fileType === "image"
            ? "🖼️"
            : "📄";

    void openDocumentAtLocation(
      doc.id,
      {
        resolvedDocument: full,
        openedFrom: "continue-reading",
        titleOverride: doc.title,
        iconOverride: icon,
      },
      addTab
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">{t("continueReading.loading")}</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <div className="text-destructive mb-4">{t("continueReading.failed")}</div>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90"
        >
          {t("common.retry")}
        </button>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
        <div className="text-6xl mb-4">📚</div>
        <div className="text-lg font-medium text-foreground">{t("continueReading.noItems")}</div>
        <div className="text-sm mt-2">{t("continueReading.addDocuments")}</div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto bg-background">
      <div className="max-w-6xl mx-auto p-4 md:p-6 lg:p-8 pb-24 md:pb-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">{t("continueReading.title")}</h1>
        <p className="text-muted-foreground mt-1">{t("continueReading.subtitle")}</p>
      </div>

      {groups.map(({ group, info, documents }) => (
        documents.length > 0 ? (
          <div key={group} className="mb-8">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-2xl">{info.icon}</span>
              <h2 className="text-lg font-semibold text-foreground">{info.label}</h2>
              <span className="text-sm text-muted-foreground">({documents.length})</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => openDocument(doc)}
                  aria-label={`Open ${doc.title || "document"}`}
                  className="text-left p-4 bg-card rounded-lg shadow-sm hover:shadow-md transition-shadow border border-border"
                >
                  <div className="flex items-start justify-between mb-2 gap-2">
                    <h3 className="font-medium text-foreground line-clamp-2 flex-1">
                      {doc.title}
                    </h3>
                    <span
                      className="text-xs text-muted-foreground whitespace-nowrap"
                      title={t("continueReading.lastUpdated", {
                        relative: formatRelativeTime(doc.date_modified),
                      })}
                      aria-label={t("continueReading.lastUpdated", {
                        relative: formatRelativeTime(doc.date_modified),
                      })}
                    >
                      {formatRelativeTime(doc.date_modified)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="relative h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="absolute top-0 left-0 h-full bg-primary rounded-full transition-all"
                        style={{ width: `${Math.min(doc.progress, 100)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {Math.round(doc.progress)}% {t("continueReading.complete")}
                      </span>
                      <span className="text-primary font-medium">{t("continueReading.resume")} →</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : null
      ))}
      </div>
    </div>
  );
}
