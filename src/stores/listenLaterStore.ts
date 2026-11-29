/**
 * Listen Later Queue Store & Auto-Advancing Audio Playlist
 * 
 * Manages an ordered queue of readable documents/articles for continuous playback
 * with lazy vs. immediate synthesis scheduling.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Document } from "../types/document";
import { useAudioEditionGenerationStore } from "./audioEditionGenerationStore";
import { useSettingsStore } from "./settingsStore";
import { getAudioEditionByDocument, createAudioEdition } from "../api/audioEditions";
import { getDocument } from "../api/documents";
import { extractArticleSemanticSections, extractEpubSemanticSections, extractPdfSemanticSections } from "../utils/sectionIndex";
import { extractPdfData } from "../utils/pdfTextExtractor";
import { getPocketEditionDefaults, preparePocketEditionSettings } from "../utils/pocketAudioEdition";
import { getProviderSettings } from "../utils/ttsSettings";

export interface ListenLaterItem {
  id: string;
  documentId: string;
  title: string;
  author?: string;
  fileType: string;
  characterCount: number;
  durationSec: number;
  editionId?: string;
  isSynthesized: boolean;
  addedAt: number;
}

export type SynthesisSchedulerMode = "lazy" | "immediate";

interface ListenLaterState {
  queue: ListenLaterItem[];
  currentIndex: number;
  isPlaying: boolean;
  schedulerMode: SynthesisSchedulerMode;

  // Actions
  addItem: (doc: Document) => Promise<void>;
  removeItem: (id: string) => void;
  clearQueue: () => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  setCurrentIndex: (index: number) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  setPlaying: (playing: boolean) => void;
  setSchedulerMode: (mode: SynthesisSchedulerMode) => void;
  ensureItemSynthesized: (item: ListenLaterItem) => Promise<string | undefined>;
}

export const useListenLaterStore = create<ListenLaterState>()(
  persist(
    (set, get) => ({
      queue: [],
      currentIndex: 0,
      isPlaying: false,
      schedulerMode: "lazy",

      addItem: async (doc: Document) => {
        const existing = get().queue.find((item) => item.documentId === doc.id);
        if (existing) return;

        const rawContent = doc.content || "";
        const charCount = rawContent.length;
        const estDuration = Math.max(10, Math.ceil(charCount / 15));

        const newItem: ListenLaterItem = {
          id: `ll-${doc.id}-${Date.now()}`,
          documentId: doc.id,
          title: doc.title || "Untitled Document",
          author: doc.metadata?.author,
          fileType: doc.fileType,
          characterCount: charCount,
          durationSec: estDuration,
          isSynthesized: false,
          addedAt: Date.now(),
        };

        set((state) => ({
          queue: [...state.queue, newItem],
        }));

        if (get().schedulerMode === "immediate") {
          void get().ensureItemSynthesized(newItem);
        }
      },

      removeItem: (id: string) => {
        set((state) => {
          const filtered = state.queue.filter((item) => item.id !== id);
          const nextIndex = Math.min(state.currentIndex, Math.max(0, filtered.length - 1));
          return {
            queue: filtered,
            currentIndex: nextIndex,
          };
        });
      },

      clearQueue: () => {
        set({ queue: [], currentIndex: 0, isPlaying: false });
      },

      reorderQueue: (fromIndex: number, toIndex: number) => {
        set((state) => {
          const next = [...state.queue];
          const [moved] = next.splice(fromIndex, 1);
          next.splice(toIndex, 0, moved);
          return { queue: next };
        });
      },

      setCurrentIndex: (index: number) => {
        const len = get().queue.length;
        if (index >= 0 && index < len) {
          set({ currentIndex: index });
          const item = get().queue[index];
          if (item) {
            void get().ensureItemSynthesized(item);
          }
        }
      },

      nextTrack: () => {
        const { queue, currentIndex } = get();
        if (currentIndex < queue.length - 1) {
          get().setCurrentIndex(currentIndex + 1);
        } else {
          set({ isPlaying: false });
        }
      },

      prevTrack: () => {
        const { currentIndex } = get();
        if (currentIndex > 0) {
          get().setCurrentIndex(currentIndex - 1);
        }
      },

      setPlaying: (playing: boolean) => {
        set({ isPlaying: playing });
      },

      setSchedulerMode: (mode: SynthesisSchedulerMode) => {
        set({ schedulerMode: mode });
        if (mode === "immediate") {
          // Trigger immediate synthesis for all unsynthesized queued items
          get().queue.forEach((item) => {
            if (!item.isSynthesized) {
              void get().ensureItemSynthesized(item);
            }
          });
        }
      },

      ensureItemSynthesized: async (item: ListenLaterItem): Promise<string | undefined> => {
        try {
          const existingEd = await getAudioEditionByDocument(item.documentId);
          if (existingEd) {
            set((state) => ({
              queue: state.queue.map((q) =>
                q.id === item.id ? { ...q, editionId: existingEd.id, isSynthesized: existingEd.status === "ready" } : q
              ),
            }));
            return existingEd.id;
          }

          const document = await getDocument(item.documentId);
          if (!document) return undefined;
          const content = document.content ?? "";
          const sections = (await (async () => {
            if (document.fileType === "epub") {
              const metadata = document.metadata as { toc?: Parameters<typeof extractEpubSemanticSections>[0] } | undefined;
              return extractEpubSemanticSections(metadata?.toc ?? [], undefined, undefined, content);
            }
            if (document.fileType === "pdf" && document.filePath) {
              const pdf = await extractPdfData(document.filePath).catch(() => null);
              return extractPdfSemanticSections(pdf?.outline ?? [], pdf?.pageContents, pdf?.fullText || content);
            }
            return extractArticleSemanticSections(content);
          })()).filter((section) => section.content.trim());
          if (sections.length === 0) return undefined;
          const appSettings = useSettingsStore.getState().settings;
          const narration = getPocketEditionDefaults(getProviderSettings(appSettings.tts, "pocket"), document.metadata?.language);
          const generationSettings = await preparePocketEditionSettings(appSettings, narration, narration.language);
          const editionId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `ed-${Date.now()}`;
          const audioSections = sections.map((s, idx) => ({
            id: `sec-${editionId}-${idx}`,
            editionId,
            sectionIndex: idx,
            title: s.title,
            characterCount: s.characterCount,
            sourceSectionId: s.sourceSectionId,
            sourceStartAnchor: s.sourceStartAnchor,
            sourceEndAnchor: s.sourceEndAnchor,
            audioMimeType: "audio/wav",
            durationSec: 0,
            generationStatus: "queued" as const,
            retryCount: 0,
            cacheKey: `k-${editionId}-${idx}`,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          }));
          const textMap = Object.fromEntries(
            audioSections.map((section, index) => [section.id, sections[index].content])
          );

          const newEd = await createAudioEdition(
            {
              id: editionId,
              sourceDocumentId: item.documentId,
              sourceRevisionHash: document.contentHash || `rev-${Date.now()}`,
              provider: "pocket",
              model: narration.model,
              voice: narration.voice,
              generationSettings,
              totalDurationSec: item.durationSec,
              status: "draft",
              createdAt: Date.now(),
              updatedAt: Date.now(),
            },
            audioSections,
            textMap,
          );

          set((state) => ({
            queue: state.queue.map((q) =>
              q.id === item.id ? { ...q, editionId: newEd.id } : q
            ),
          }));

          await useAudioEditionGenerationStore.getState().startJob(editionId);
          return editionId;
        } catch (err) {
          console.warn("Failed to synthesize listen-later item:", err);
          return undefined;
        }
      },
    }),
    {
      name: "plethora-listen-later-store",
      partialize: (state) => ({
        queue: state.queue,
        currentIndex: state.currentIndex,
        schedulerMode: state.schedulerMode,
      }),
    }
  )
);

// Prefetch/synthesis completes outside the enqueue action. Mark the item ready
// so the controller queue projection can include the next prepared edition.
useAudioEditionGenerationStore.subscribe((state, previous) => {
  if (state.jobs === previous.jobs) return;
  const queue = useListenLaterStore.getState().queue;
  let changed = false;
  const nextQueue = queue.map((item) => {
    if (!item.editionId || item.isSynthesized) return item;
    const job = state.jobs[item.editionId];
    if (!job || job.totalSections <= 0 || job.completedSections < job.totalSections) return item;
    changed = true;
    return { ...item, isSynthesized: true };
  });
  if (changed) useListenLaterStore.setState({ queue: nextQueue });
});
