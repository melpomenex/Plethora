import { foldForMatch } from "./readerSpeechIndex";
import type { TTSChunk } from "./readerSpeechIndex";

const HIGHLIGHT_CLASS = "tts-word-highlight";
const APPROX_HIGHLIGHT_CLASS = "tts-word-highlight tts-word-highlight--approx";
const CHUNK_HIGHLIGHT_CLASS = "tts-chunk-highlight";

function hashString(str: string): number {
  let h = 5381;
  for (let i = 0; i < Math.min(str.length, 400); i++) {
    h = ((h << 5) + h) ^ str.charCodeAt(i);
  }
  return h >>> 0;
}

interface HighlightRange {
  node: Node;
  startOffset: number;
  endOffset: number;
}

interface IndexedTextChar {
  node: Text;
  offset: number;
  normalizedIndex: number;
}

interface IndexedText {
  chars: IndexedTextChar[];
  /** Every distinct Text node backing `chars`, for connectivity validation. */
  nodes: Text[];
  normalizedText: string;
}

export class WordHighlighter {
  private container: HTMLElement | null = null;
  private enabled = false;
  private useChunkLevel = false;
  private styleElement: HTMLStyleElement | null = null;
  private marks: HTMLElement[] = [];
  private cachedIndexedText: IndexedText | null = null;
  private cachedSignature: string | null = null;
  private cachedCharOffset = new Map<string, number>();

  init(container: HTMLElement, useChunkLevel = false): void {
    this.container = container;
    this.useChunkLevel = useChunkLevel;
    this.cachedIndexedText = null;
    this.cachedSignature = null;
    this.cachedCharOffset.clear();
    this.injectStyles();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.clear();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setUseChunkLevel(chunkLevel: boolean): void {
    this.useChunkLevel = chunkLevel;
  }

  highlightWord(chunkText: string, wordOffset: number): void {
    if (!this.enabled || !this.container || !chunkText) return;
    this.clear();

    if (this.useChunkLevel) {
      this.applyChunkHighlight(chunkText);
      return;
    }

    const words = chunkText.split(/\s+/).filter(Boolean);
    if (wordOffset >= words.length) return;

    const targetWord = words[wordOffset];
    if (!targetWord) return;

    const charOffset = chunkText.indexOf(targetWord, this.getCharOffsetForWord(chunkText, wordOffset));
    if (charOffset < 0) {
      this.applyChunkHighlight(chunkText);
      return;
    }

    const ranges = this.findTextRanges(chunkText, charOffset, charOffset + targetWord.length);
    if (ranges.length === 0) {
      this.applyChunkHighlight(chunkText);
      return;
    }

    this.applyHighlights(ranges, HIGHLIGHT_CLASS);
  }

  /**
   * Anchored spoken-word highlighting: resolve the word's position EXACTLY
   * from its speech-index offsets (word ordinal within this container's
   * normalized text) — no document-wide string search, so duplicate text
   * elsewhere can never match. `pdf-word` anchors resolve via `[data-w]`
   * (reflow). Returns false when resolution fails so the caller can keep its
   * chunk-level fallback. Approximate (synthesized) timing renders softer.
   */
  highlightAnchoredWord(chunk: TTSChunk, wordIndex: number, approximate = false): boolean {
    if (!this.enabled || !this.container) return false;
    const word = chunk.words[wordIndex];
    this.clear();
    if (!word) return false;

    const className = approximate ? APPROX_HIGHLIGHT_CLASS : HIGHLIGHT_CLASS;
    const anchor = word.anchor;
    const flatOffset = anchor?.kind === "text" ? anchor.startOffset
      : anchor?.kind === "epub" ? anchor.flatOffset : undefined;
    if (flatOffset !== undefined) {
      const ranges = this.rangesAtTextOffset(flatOffset, word.text);
      if (ranges.length) {
        this.applyHighlights(ranges, className);
        return true;
      }
    }

    if (anchor?.kind === "pdf-word") {
      const el = this.container.querySelector(`[data-w="${CSS.escape(anchor.wordId)}"]`);
      if (el && foldForMatch(el.textContent ?? "") === foldForMatch(word.text)) {
        const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const ranges: HighlightRange[] = [];
        while (walker.nextNode()) {
          ranges.push({ node: walker.currentNode, startOffset: 0, endOffset: walker.currentNode.textContent!.length });
        }
        this.applyHighlights(ranges, className);
        return true;
      }
    }

    const indexed = this.getIndexedText();
    const sectionWords = chunk.words.filter((entry) => entry.sectionKey === word.sectionKey);
    const passage = sectionWords.length === chunk.words.length ? chunk.text : sectionWords.map((entry) => entry.text).join(" ");
    const sectionStart = sectionWords[0].sectionOffset - sectionWords[0].normStart;
    const first = sectionWords[0];
    // A hand-built/sliced chunk may omit preceding words. The offsets still
    // identify its position in this section.
    const passageOffset = sectionWords.length === chunk.words.length ? sectionStart : first.sectionOffset;
    const relativeWordOffset = word.sectionOffset - passageOffset;
    let start = passageOffset;
    if (!indexed.normalizedText.startsWith(passage, start)) {
      // Fixed PDFs can include a header omitted from the spoken reading order.
      // Relocate only when the entire passage is unique on this page.
      start = indexed.normalizedText.indexOf(passage);
      if (start < 0 || indexed.normalizedText.lastIndexOf(passage) !== start) return false;
    }
    const wordStart = start + relativeWordOffset;
    if (flatOffset === undefined && indexed.normalizedText.slice(wordStart, wordStart + word.text.length) === word.text) {
      this.applyHighlights(this.rangesForNormalizedSpan(indexed, wordStart, wordStart + word.text.length), className);
      return true;
    }
    this.applyHighlights(this.rangesForNormalizedSpan(indexed, start, start + passage.length), CHUNK_HIGHLIGHT_CLASS);
    return false;
  }

  /** DOM speech anchors count every UTF-16 code unit, including skipped chrome. */
  private rangesAtTextOffset(start: number, word: string): HighlightRange[] {
    const root = this.container!;
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const ranges: HighlightRange[] = [];
    const end = start + word.length;
    let offset = 0;
    let text = "";
    while (offset < end && walker.nextNode()) {
      const node = walker.currentNode as Text;
      const from = Math.max(0, start - offset);
      const to = Math.min(node.length, end - offset);
      if (from < to) {
        ranges.push({ node, startOffset: from, endOffset: to });
        text += node.data.slice(from, to);
      }
      offset += node.length;
    }
    return text === word ? ranges : [];
  }

  private rangesForNormalizedSpan(
    indexed: IndexedText,
    normStart: number,
    normEnd: number,
  ): HighlightRange[] {
    const rangesByNode = new Map<Text, { startOffset: number; endOffset: number }>();
    for (const entry of indexed.chars) {
      if (entry.normalizedIndex >= normStart && entry.normalizedIndex < normEnd) {
        const existing = rangesByNode.get(entry.node);
        if (!existing) {
          rangesByNode.set(entry.node, { startOffset: entry.offset, endOffset: entry.offset + 1 });
        } else {
          existing.startOffset = Math.min(existing.startOffset, entry.offset);
          existing.endOffset = Math.max(existing.endOffset, entry.offset + 1);
        }
      }
    }
    return Array.from(rangesByNode.entries()).map(([node, range]) => ({
      node,
      startOffset: range.startOffset,
      endOffset: range.endOffset,
    }));
  }

  highlightChunk(chunkText: string): void {
    if (!this.enabled || !this.container || !chunkText) return;
    this.clear();
    this.applyChunkHighlight(chunkText);
  }

  /** Apply chunk-level ranges; caller must have cleared the container. */
  private applyChunkHighlight(chunkText: string): void {
    const ranges = this.findTextRanges(chunkText, 0, chunkText.length);
    this.applyHighlights(ranges, CHUNK_HIGHLIGHT_CLASS);
  }

  clear(): void {
    if (!this.container) return;
    for (const el of this.marks) {
      const parent = el.parentNode;
      if (parent) {
        el.replaceWith(...Array.from(el.childNodes));
        parent.normalize();
      }
    }
    this.marks = [];
    // Replacing spans with text nodes + normalize() destroys Text-node
    // identity; the cached index must never survive a clear.
    this.cachedIndexedText = null;
    this.cachedSignature = null;
  }

  destroy(): void {
    this.clear();
    this.container = null;
    this.cachedIndexedText = null;
    this.cachedSignature = null;
    this.cachedCharOffset.clear();
    if (this.styleElement?.parentNode) {
      this.styleElement.parentNode.removeChild(this.styleElement);
    }
    this.styleElement = null;
  }

  private getCharOffsetForWord(text: string, wordIndex: number): number {
    const cacheKey = `${hashString(text.slice(0, 200))}:${text.length}:${wordIndex}`;
    const hit = this.cachedCharOffset.get(cacheKey);
    if (hit !== undefined) return hit;
    const words = text.split(/\s+/);
    let offset = 0;
    for (let i = 0; i < wordIndex && i < words.length; i++) {
      const idx = text.indexOf(words[i], offset);
      if (idx >= 0) offset = idx + words[i].length + 1;
    }
    if (this.cachedCharOffset.size > 200) {
      const first = this.cachedCharOffset.keys().next().value;
      if (first) this.cachedCharOffset.delete(first);
    }
    this.cachedCharOffset.set(cacheKey, offset);
    return offset;
  }

  private getContainerSignature(): string {
    if (!this.container) return "";
    return `${this.container.childNodes.length}:${this.container.textContent?.length ?? 0}`;
  }

  private getIndexedText(): IndexedText {
    const signature = this.getContainerSignature();
    const cached = this.cachedIndexedText;
    // A cached index is only reusable when its Text nodes are still connected:
    // external DOM mutations or normalization can orphan them without changing
    // the container signature. Stale/detached entries force a clean rebuild.
    if (cached && this.cachedSignature === signature && cached.nodes.every((n) => n.isConnected)) {
      return cached;
    }
    const doc = this.container?.ownerDocument || document;
    const textNodes: Text[] = [];
    const walker = doc.createTreeWalker(this.container!, NodeFilter.SHOW_TEXT, null);
    let node: Text | null;
    while ((node = walker.nextNode() as Text | null)) {
      // Keep whitespace-only nodes: they carry the word boundary between
      // block elements. Skipping them glues adjacent blocks' text together
      // ("charlie"+"second" → "charliesecond") and breaks anchored offset
      // matching against the speech index, which preserves those spaces.
      if (this.container?.hasAttribute("data-pdf-reflow-page") && node.parentElement?.closest('button, [aria-hidden="true"], [role="status"], [role="alert"]')) continue;
      if (node.textContent && node.textContent.length > 0) {
        textNodes.push(node);
      }
    }
    const indexedText = this.buildIndexedText(textNodes);
    this.cachedIndexedText = indexedText;
    this.cachedSignature = signature;
    return indexedText;
  }

  private findTextRanges(searchText: string, startChar: number, endChar: number): HighlightRange[] {
    if (!this.container) return [];

    const indexedText = this.getIndexedText();
    const normalizedSearchText = this.normalizeForMatch(searchText);
    const normalizedStartChar = this.normalizePrefixForOffset(searchText.slice(0, startChar)).length;
    const normalizedEndChar = this.normalizePrefixForOffset(searchText.slice(0, endChar)).length;
    const searchStart = this.findRelevantOffset(indexedText.normalizedText, normalizedSearchText);
    if (searchStart < 0) return [];

    const targetStart = searchStart + normalizedStartChar;
    const targetEnd = searchStart + Math.min(normalizedEndChar, normalizedSearchText.length);
    return this.rangesForNormalizedSpan(indexedText, targetStart, targetEnd);
  }

  private findRelevantOffset(fullText: string, searchText: string): number {
    const normalizedSearch = this.normalizeForMatch(searchText);
    const idx = fullText.indexOf(normalizedSearch);
    if (idx >= 0) return idx;

    const firstSentence = normalizedSearch.match(/^[^.!?]+[.!?]?/)?.[0]?.trim();
    if (firstSentence && firstSentence.length >= 16) {
      const sentenceIdx = fullText.indexOf(firstSentence);
      if (sentenceIdx >= 0) return sentenceIdx;
    }

    const firstWord = normalizedSearch.split(/\s+/)[0];
    if (!firstWord) return -1;
    return fullText.indexOf(firstWord);
  }

  private normalizeForMatch(value: string): string {
    return value.replace(/\s+/g, " ").trim();
  }

  private normalizePrefixForOffset(value: string): string {
    return value.replace(/\s+/g, " ").replace(/^ /, "");
  }

  private buildIndexedText(textNodes: Text[]): IndexedText {
    const chars: IndexedTextChar[] = [];
    let normalizedText = "";
    let pendingSpace: IndexedTextChar | null = null;

    const itemSelector = this.container?.classList.contains("textLayer") ? 'span[role="presentation"]'
      : this.container?.hasAttribute("data-pdf-reflow-page") ? "[data-pdf-reflow-block]" : null;
    let previousItem: Element | null = null;
    for (const node of textNodes) {
      // PDF.js positions each text item independently. Its extracted speech
      // text inserts a space between items even when the DOM contains none.
      if (itemSelector) {
        const item = node.parentElement?.closest(itemSelector) ?? node.parentElement;
        if (previousItem && item !== previousItem && normalizedText && !normalizedText.endsWith(" ") && !pendingSpace) normalizedText += " ";
        previousItem = item;
      }
      const value = node.textContent || "";
      for (let offset = 0; offset < value.length; offset++) {
        const char = value[offset];
        if (/\s/.test(char)) {
          pendingSpace = { node, offset, normalizedIndex: normalizedText.length };
          continue;
        }

        if (pendingSpace && normalizedText.length > 0) {
          pendingSpace.normalizedIndex = normalizedText.length;
          chars.push(pendingSpace);
          normalizedText += " ";
          pendingSpace = null;
        }

        chars.push({ node, offset, normalizedIndex: normalizedText.length });
        normalizedText += char;
        pendingSpace = null;
      }
    }

    return { chars, nodes: textNodes, normalizedText: normalizedText.trim() };
  }

  private applyHighlights(ranges: HighlightRange[], className: string): void {
    let mutated = false;
    for (const range of ranges) {
      try {
        const doc = range.node.ownerDocument || this.container?.ownerDocument || document;
        const span = doc.createElement(this.container?.classList.contains("textLayer") ? "mark" : "span");
        span.className = className;
        const textNode = range.node;
        const parent = textNode.parentNode;
        if (!parent) continue;

        const text = textNode.textContent || "";
        const before = text.slice(0, range.startOffset);
        const middle = text.slice(range.startOffset, range.endOffset);
        const after = text.slice(range.endOffset);

        span.textContent = middle;

        const fragment = doc.createDocumentFragment();
        if (before) fragment.appendChild(doc.createTextNode(before));
        fragment.appendChild(span);
        if (after) fragment.appendChild(doc.createTextNode(after));

        parent.replaceChild(fragment, textNode);
        this.marks.push(span);
        mutated = true;
      } catch (err) {
        console.warn("WordHighlighter: Failed to apply highlight", err);
      }
    }
    if (mutated) {
      // Splitting text nodes invalidates indexed node identity; drop the
      // cache so the next resolution re-indexes the mutated DOM.
      this.cachedIndexedText = null;
      this.cachedSignature = null;
    }
  }

  private injectStyles(): void {
    if (this.styleElement || !this.container) return;
    const doc = this.container.ownerDocument || document;
    this.styleElement = doc.createElement("style");
    // Karaoke vocabulary via theme tokens: primary-tinted emphasis, stronger
    // for measured timing, softer for synthesized (approximate) timing, and a
    // flat high-contrast variant for e-ink. No pulse animation per word — the
    // highlight is never conveyed solely by animation.
    this.styleElement.textContent = `
      .${HIGHLIGHT_CLASS} {
        background-color: color-mix(in srgb, var(--color-primary, #3b82f6) 22%, transparent) !important;
        color: inherit;
        border-radius: 2px !important;
        box-shadow: inset 0 -2px 0 0 color-mix(in srgb, var(--color-primary, #3b82f6) 55%, transparent);
      }
      .textLayer mark.${HIGHLIGHT_CLASS}, .textLayer mark.${CHUNK_HIGHLIGHT_CLASS} { color: transparent; }
      .tts-word-highlight--approx {
        background-color: color-mix(in srgb, var(--color-primary, #3b82f6) 12%, transparent) !important;
        box-shadow: inset 0 -1px 0 0 color-mix(in srgb, var(--color-primary, #3b82f6) 30%, transparent);
      }
      .${CHUNK_HIGHLIGHT_CLASS} {
        background-color: color-mix(in srgb, var(--color-primary, #3b82f6) 8%, transparent) !important;
        border-radius: 2px !important;
        box-shadow: none;
      }
      :root[data-display-mode="eink"] .${HIGHLIGHT_CLASS},
      :root[data-display-mode="eink"] .tts-word-highlight--approx {
        background-color: rgba(0, 0, 0, 0.18) !important;
        box-shadow: none !important;
        color: inherit !important;
      }
      @media (prefers-color-scheme: dark) {
        :root:not([data-display-mode="eink"]) .${HIGHLIGHT_CLASS} {
          background-color: color-mix(in srgb, var(--color-primary, #60a5fa) 30%, transparent) !important;
        }
      }
    `;
    doc.head?.appendChild(this.styleElement);
  }
}
