import { useSessionCheckpoint } from "../../lib/learning-runtime/useSessionSurface";
import { textAnnotationTargetsAtPoint, type ReaderContextMenuPayload } from "./annotationContextMenu";
import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { clampMenuPosition } from "../../lib/contextMenus";
import { Document } from "../../types";
import { renderMarkdown } from "../../utils/markdown";
import { useI18n } from "../../lib/i18n";
import { Sparkle } from "@phosphor-icons/react";
import type { SelectionContext } from "../../types/selection";
import { applyAnchoredTextHighlights, buildTextSelectionContext, type AnchoredTextHighlight } from "../../utils/textHighlights";
import { useBreakoutOverlay } from "./BreakoutOverlayModal";
import { attachEmbeddedImageViewer, type EmbeddedImageOpenDetails } from "./embeddedImageDom";

interface MarkdownViewerProps {
  document: Document;
  content?: string;
  /** Initial scroll percent to restore (0-100) */
  initialScrollPercent?: number;
  highlightQuery?: string;
  initialSearchTextQuote?: string;
  searchQuery?: string;
  activeSearchMatchIndex?: number;
  onSearchResultsChange?: (totalMatches: number, activeMatchIndex: number) => void;
  /** Callback when scroll position changes */
  onScrollPositionChange?: (scrollPercent: number) => void;
  highlights?: AnchoredTextHighlight[];
  onSelectionChange?: (text: string, context?: SelectionContext | null) => void;
  onCreateFlashcard?: (excerpt: string) => void;
  /** Callback when user right-clicks on selected text */
  onContextMenu?: (event: ReaderContextMenuPayload) => void;
  onContentRoot?: (root: HTMLDivElement | null) => void;
  onImageOpen?: (image: EmbeddedImageOpenDetails) => void;
}

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeMatchIndex(index: number, total: number): number {
  if (total <= 0) return -1;
  return ((index % total) + total) % total;
}

export function MarkdownViewer({
  document,
  content,
  initialScrollPercent,
  highlightQuery,
  initialSearchTextQuote,
  searchQuery,
  activeSearchMatchIndex,
  onSearchResultsChange,
  onScrollPositionChange,
  highlights = [],
  onSelectionChange,
  onCreateFlashcard,
  onContextMenu,
  onContentRoot,
  onImageOpen,
}: MarkdownViewerProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const attachContent = useCallback((root: HTMLDivElement | null) => {
    contentRef.current = root;
    onContentRoot?.(root);
  }, [onContentRoot]);
  const { breakoutTrigger, breakoutModal } = useBreakoutOverlay(contentRef);
  const isRestoringRef = useRef(false);
  const hasRestoredRef = useRef(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; selectedText: string } | null>(null);
  const onImageOpenRef = useRef(onImageOpen);
  onImageOpenRef.current = onImageOpen;

  const html = useMemo(() => {
    if (!content) return "";

    const hasBundleImages = document.metadata?.hasBundleImages;
    const imageManifest = document.metadata?.bundleImages;

    return renderMarkdown(content, {
      docId: hasBundleImages ? document.id : undefined,
      imageManifest,
    });
  }, [content, document.id, document.metadata?.hasBundleImages, document.metadata?.bundleImages]);

  // Restore scroll position on mount
  useEffect(() => {
    if (
      !containerRef.current ||
      hasRestoredRef.current ||
      initialScrollPercent === undefined ||
      initialScrollPercent === null
    ) {
      return;
    }

    hasRestoredRef.current = true;
    isRestoringRef.current = true;

    // Use requestAnimationFrame to ensure content is rendered
    requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;

      const scrollHeight = container.scrollHeight;
      const clientHeight = container.clientHeight;
      const maxScroll = Math.max(0, scrollHeight - clientHeight);
      const targetScroll = (initialScrollPercent / 100) * maxScroll;

      container.scrollTop = targetScroll;

      // Reset restoration flag after a short delay
      setTimeout(() => {
        isRestoringRef.current = false;
      }, 100);
    });
  }, [initialScrollPercent]);

  // Track scroll position with debouncing
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container || isRestoringRef.current || !onScrollPositionChange) return;
    const maxScroll = container.scrollHeight - container.clientHeight;
    if (maxScroll > 0) onScrollPositionChange(Math.round(container.scrollTop / maxScroll * 10_000) / 100);
  }, [onScrollPositionChange]);

  const handleScroll = useCallback(() => {
    if (isRestoringRef.current || !onScrollPositionChange) return;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(flushScroll, 150);
  }, [flushScroll, onScrollPositionChange]);

  useSessionCheckpoint(async () => flushScroll());

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    applyAnchoredTextHighlights({
      root: contentRef.current,
      highlights,
      signature: `${document.id}:${content ?? ""}`,
    });
  }, [content, document.id, highlights, html]);

  const genericImageDescription = t("viewer.genericImageDescription");
  useEffect(() => {
    const root = contentRef.current;
    if (!root || !onImageOpenRef.current) return;
    return attachEmbeddedImageViewer({
      root,
      genericLabel: genericImageDescription,
      open: (image) => onImageOpenRef.current?.(image),
    });
  }, [genericImageDescription, html]);

  // Store callback in a ref so the highlighting effect doesn't re-run when
  // the parent re-renders with a new inline function reference.
  const onSearchResultsChangeRef = useRef(onSearchResultsChange);
  onSearchResultsChangeRef.current = onSearchResultsChange;

  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;

    // Tear down every search mark from a previous run *surgically* before
    // (re-)matching: unwrap mark → text node, then normalize() to merge the
    // adjacent text nodes back together. No innerHTML reassignment, so live
    // selections anchored in surviving text survive (and the empty-query
    // branch below leaves a pristine DOM — previously stale amber marks
    // persisted, re-searches nested marks inside marks, and any later
    // highlight/content change baked the marks into the "original" cache).
    const browserDocument = window.document;
    const staleMarks = root.querySelectorAll("mark[data-search-highlight='true']");
    for (const mark of staleMarks) {
      const text = mark.textContent ?? "";
      const parent = mark.parentNode;
      if (!parent) continue;
      parent.replaceChild(browserDocument.createTextNode(text), mark);
      parent.normalize();
    }

    const query = searchQuery?.trim() || highlightQuery?.trim();
    if (!query) {
      onSearchResultsChangeRef.current?.(0, -1);
      return;
    }

    const terms = Array.from(new Set(query.split(/\s+/).map((term) => term.trim()).filter(Boolean))).slice(0, 8);
    if (terms.length === 0) {
      onSearchResultsChangeRef.current?.(0, -1);
      return;
    }

    const escaped = terms.map(escapeRegex);
    const regex = new RegExp(`(${escaped.join("|")})`, "gi");
    const walker = browserDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];

    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      if (node.parentElement?.closest("[data-highlight-wrapper='true']")) continue;
      textNodes.push(node);
    }

    for (const node of textNodes) {
      const value = node.nodeValue ?? "";
      if (!regex.test(value)) continue;
      regex.lastIndex = 0;
      const frag = browserDocument.createDocumentFragment();
      let last = 0;
      let match: RegExpExecArray | null;

      while ((match = regex.exec(value)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        if (start > last) frag.append(value.slice(last, start));
        const mark = browserDocument.createElement("mark");
        mark.setAttribute("data-search-highlight", "true");
        mark.style.background = "rgba(245, 158, 11, 0.35)";
        mark.style.borderRadius = "2px";
        mark.textContent = value.slice(start, end);
        frag.append(mark);
        last = end;
      }

      if (last < value.length) frag.append(value.slice(last));
      node.parentNode?.replaceChild(frag, node);
    }

    const marks = Array.from(root.querySelectorAll("mark[data-search-highlight='true']")) as HTMLElement[];
    if (marks.length === 0) {
      onSearchResultsChangeRef.current?.(0, -1);
      return;
    }

    const normalizedQuote = initialSearchTextQuote?.trim().toLowerCase();
    const quoteMatchIndex = normalizedQuote
      ? marks.findIndex((mark) => (mark.textContent ?? "").trim().toLowerCase() === normalizedQuote)
      : -1;
    const quotePartialMatchIndex =
      quoteMatchIndex >= 0 || !normalizedQuote
        ? -1
        : marks.findIndex((mark) => (mark.textContent ?? "").trim().toLowerCase().includes(normalizedQuote));

    const defaultActiveIndex =
      quoteMatchIndex >= 0 ? quoteMatchIndex : quotePartialMatchIndex >= 0 ? quotePartialMatchIndex : 0;
    const resolvedActiveIndex = normalizeMatchIndex(activeSearchMatchIndex ?? defaultActiveIndex, marks.length);
    const activeMark = marks[resolvedActiveIndex];

    marks.forEach((mark, index) => {
      const isActive = index === resolvedActiveIndex;
      mark.setAttribute("data-search-active", isActive ? "true" : "false");
      mark.style.background = isActive ? "rgba(249, 115, 22, 0.55)" : "rgba(245, 158, 11, 0.35)";
      mark.style.borderRadius = "2px";
      mark.style.boxShadow = isActive ? "0 0 0 1px rgba(194, 65, 12, 0.35)" : "none";
    });

    onSearchResultsChangeRef.current?.(marks.length, resolvedActiveIndex);
    activeMark?.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
  }, [
    activeSearchMatchIndex,
    content,
    document.id,
    highlightQuery,
    highlights.length,
    initialSearchTextQuote,
    searchQuery,
  ]);

  useEffect(() => {
    const container = contentRef.current;
    if (!container || !onSelectionChange) return;

    const publishSelection = () => {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        onSelectionChange("", null);
        return;
      }

      const range = selection.getRangeAt(0);
      const context = buildTextSelectionContext({
        root: container,
        range,
        documentId: document.id,
        surface: "markdown",
      });
      onSelectionChange(context?.selectedText ?? "", context);
    };

    container.addEventListener("mouseup", publishSelection);
    container.addEventListener("keyup", publishSelection);
    return () => {
      container.removeEventListener("mouseup", publishSelection);
      container.removeEventListener("keyup", publishSelection);
    };
  }, [document.id, onSelectionChange]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    const annotations = contentRef.current
      ? textAnnotationTargetsAtPoint(contentRef.current, highlights, e.clientX, e.clientY) : [];
    if (annotations.length && onContextMenu) {
      e.preventDefault();
      // Do not let the opening event dismiss the menu as it reaches document.
      e.stopPropagation();
      onContextMenu({ x: e.clientX, y: e.clientY, selectedText: "", annotations });
      return;
    }
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) return;
    e.preventDefault();
    const selectedText = selection.toString().trim();
    if (onContextMenu) {
      onContextMenu({ x: e.clientX, y: e.clientY, selectedText });
    } else if (onCreateFlashcard) {
      setContextMenu({ x: e.clientX, y: e.clientY, selectedText });
    }
  }, [onContextMenu, onCreateFlashcard, highlights]);

  return (
    <>
    <div
      ref={containerRef}
      data-document-scroll-container
      data-paper-surface="reading"
      className="markdown-viewer prose prose-sm max-w-none dark:prose-invert reading-prose overflow-y-auto overflow-x-hidden h-full"
      onScroll={handleScroll}
      onContextMenu={handleContextMenu}
      // Context menu overlay below uses role=menu; this div is a scroll container
      role="document"
    >
      <h1 className="reading-title">{document.title}</h1>
      {content ? (
        <div ref={attachContent} data-language-content-root="true" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <div className="text-muted-foreground italic">{t("viewer.noContentAvailable")}</div>
      )}
      {breakoutTrigger}
      {breakoutModal}

      {contextMenu && onCreateFlashcard && createPortal(
        (() => {
          const clampedPos = clampMenuPosition(
            contextMenu.x,
            contextMenu.y,
            { w: 200, h: 60 },
            { w: window.innerWidth, h: window.innerHeight },
          );
          return (
        <>
          <div className="fixed inset-0 z-[9999]" onClick={() => setContextMenu(null)} onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }} />
          <div
            className="fixed z-[10000] bg-card border border-border rounded-lg shadow-xl py-1 min-w-[180px]"
            style={{ left: clampedPos.x, top: clampedPos.y }}
          >
            <button
              className="w-full text-left px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors flex items-center gap-2"
              onClick={(e) => {
                e.stopPropagation();
                setContextMenu(null);
                onCreateFlashcard(contextMenu.selectedText);
              }}
            >
              <Sparkle className="w-4 h-4 text-muted-foreground" />
              {t("extractScrollItem.createFlashcard")}
            </button>
          </div>
        </>
          );
        })(),
        globalThis.document.body,
      )}
    </div>
    </>
  );
}
