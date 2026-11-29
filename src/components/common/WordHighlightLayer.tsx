import { useEffect, useMemo } from "react";
import { WordHighlighter } from "../../utils/wordHighlighter";
import type { TTSChunk } from "../../utils/readerSpeechIndex";

interface WordHighlightLayerProps {
  enabled: boolean;
  /** Anchored chunk (words carry source anchors + section offsets). */
  chunk?: TTSChunk | null;
  /** Legacy flat chunk text (anchor-less callers). */
  chunkText: string;
  wordOffset: number;
  /** Whether the active word's timing is synthesized (approximate). */
  timingApproximate?: boolean;
  /** Container element where text lives (for Markdown/PDF/EPUB) */
  container?: HTMLElement | null;
  /** Use chunk-level highlighting instead of word-level */
  useChunkLevel?: boolean;
  /**
   * Section-keyed containers (EPUB iframe bodies per spine section). When the
   * chunk's section maps to a container, highlighting resolves there —
   * duplicate text in other sections can never match.
   */
  sectionContainers?: Map<string, HTMLElement> | null;
}

export function WordHighlightLayer({
  enabled,
  chunk,
  chunkText,
  wordOffset,
  timingApproximate = false,
  container,
  useChunkLevel = false,
  sectionContainers,
}: WordHighlightLayerProps) {
  const sectionKey = chunk?.words[wordOffset]?.sectionKey ?? chunk?.sectionKey;
  const root = sectionContainers ? sectionContainers.get(sectionKey ?? "") : container;
  const highlighter = useMemo(() => new WordHighlighter(), [root]);

  useEffect(() => {
    if (!root) return;
    highlighter.init(root);
    highlighter.setEnabled(true);
    return () => highlighter.destroy();
  }, [root, highlighter]);

  useEffect(() => {
    if (!enabled || !root) {
      highlighter.clear();
    } else if (useChunkLevel && !root.hasAttribute("data-pdf-reflow-page")) {
      const words = chunk?.words.filter((word) => (word.sectionKey ?? chunk.sectionKey) === sectionKey);
      highlighter.highlightChunk(words?.map((word) => word.text).join(" ") ?? chunkText);
    } else if (chunk) {
      highlighter.highlightAnchoredWord(chunk, wordOffset, timingApproximate);
    } else {
      highlighter.highlightWord(chunkText, wordOffset);
    }
  }, [enabled, root, highlighter, chunk, chunkText, wordOffset, timingApproximate, useChunkLevel, sectionKey]);

  return null;
}
