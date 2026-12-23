import {
  NATIVE_EPUB_READING_KEY_EVENT,
  NATIVE_EPUB_MENU_EVENT,
  NATIVE_READER_POINTER_MOVE_EVENT,
  readNativeEpubMenuPoint,
  readNativeReaderPointerPoint,
  resolveHoveredImageElement,
  useLinuxEpubMenuRegion,
} from "./linuxEpubMenu";
import { buildEpubSpeechSection, type EpubSpeechSection } from "../../utils/ttsTextExtraction";
import { useSessionCheckpoint } from "../../lib/learning-runtime/useSessionSurface";
import { useResolvedThemeAppearance } from '../../themes/appearanceContext';
import { paperReaderCss } from '../../themes/paperMaterialCss';
import { preserveEpubPublisherStyles, restoreEpubPublisherStyles, epubUsesPublisherAppearance, setEpubDefaultStyleEnabled } from './epubAppearance';
import { epubAnnotationTargetsAtPoint, type ReaderContextMenuPayload, type PersistedEpubHighlight } from "./annotationContextMenu";
import { useBreakoutOverlay } from "./BreakoutOverlayModal";
import { isSecondaryContextMenuClick } from "./selectionInteraction/adapters";
import { useEffect, useImperativeHandle, useRef, useState, useCallback, type MouseEvent, type ReactNode, type Ref } from "react";
import type { EpubSelectionContext, SelectionContext } from "../../types/selection";
import type { DocumentMetadata, Document } from "../../types/document";
import ePub from "epubjs";
import { ReaderNavigationOwner, observeReaderInput, announceReaderNavigation } from "../../lib/readerNavigation";
import { alignEpubFragment, guardEpubDisplay, guardEpubResize, resolveEpubTocTarget, waitForEpubAnchorLayout } from "./epubNavigation";
import { cn } from "../../utils";
import { useTheme } from "../../contexts/ThemeContext";
import { useSettingsStore } from "../../stores/settingsStore";
import { useVimModeStore } from "../../stores/vimModeStore";
import { useMobileShell } from "../../hooks/useMobileShell";
import { getDocumentAuto, updateDocumentProgressAuto } from "../../api/documents";
import { saveDocumentPosition, cfiPosition, getDocumentPosition } from "../../api/position";
import {
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  Gear,
  List,
} from "@phosphor-icons/react";
import { useI18n } from "../../lib/i18n";
import { normalizeHighlightColor } from "../../utils/highlightColors";
import { useDocumentOutlineStore } from "../../stores/documentOutlineStore";
import { buildSegmentCfiMap, findActiveSegment, type SyncSegment } from "../../utils/epubSync";
import {
  charOffsetFromClick,
  clearWordHighlight,
  highlightWordAtOffset,
  hrefMatchesChapter,
  scrollActiveSyncWordIntoView,
} from "../../utils/epubWordHighlight";
import { dispatchCommandPaletteOpen, isCommandPaletteOpenShortcut } from "../../utils/commandPaletteShortcut";
import { getShortcutCombo, eventMatchesCombo } from "../common/KeyboardShortcuts";
import { tolerantPhraseRegex, collectSectionCfiMatches } from "../../utils/epubQuoteSearch";
import { handleVolumeRockerNavigation } from "../../utils/volumeRockerNavigation";
import { useReaderVolumeNavigation } from "../../hooks/useReaderVolumeNavigation";
import { ReaderTapZones } from "./ReaderTapZones";
import { loadSavedDisplayMode, loadSavedEinkSettings, resolveEffectiveEinkMode } from "../../lib/displayMode";
import { attachIframePointerActivityForwarder } from "../../utils/iframePointerActivity";
import { attachInterfaceZoomToWindow } from "../../lib/interfaceZoom/iframeForwarding";
import { attachMouseNavigationToWindow } from "../../hooks/useMouseNavigation";
import { canElementScrollHorizontally, createHorizontalWheelPageTurner } from "../../lib/horizontalWheelNavigation";
import type { EpubVimRuntime } from "../../utils/vim/readerRuntimes";
import { attachEmbeddedImageViewer, type EmbeddedImageOpenDetails } from "./embeddedImageDom";

// Define outside component to keep a stable reference across renders
const FONT_FAMILY_MAP: Record<string, string> = {
  serif: "\"Iowan Old Style\", \"Charter\", \"Source Serif 4\", \"Palatino Linotype\", Palatino, Georgia, \"Times New Roman\", serif",
  "sans-serif": "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  monospace: "\"JetBrains Mono\", \"Fira Code\", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};

function getEpubFontFamily(preference: string, appFont?: string | null, themeFont?: string | null): string {
  if (preference === "monospace") {
    return FONT_FAMILY_MAP.monospace;
  }
  if (preference === "serif") {
    return FONT_FAMILY_MAP.serif;
  }
  const resolved = appFont || themeFont;
  if (resolved && resolved !== "serif" && resolved !== "monospace") {
    if (resolved === "sans-serif" || resolved === "system-ui") {
      return FONT_FAMILY_MAP["sans-serif"];
    }
    return `"${resolved}", ${FONT_FAMILY_MAP["sans-serif"]}`;
  }
  return FONT_FAMILY_MAP["sans-serif"];
}

// ---------------------------------------------------------------------------
// epub.js insertRule crash guard.
//
// epub.js's Contents.addStylesheetRules() (used by Themes.add/select and the
// pre-paginated fit path) does roughly:
//     styleSheet = this._getStylesheetNode(key).sheet;
//     styleSheet.insertRule(...);
// On Android WebView a <style> element that was just appended to an iframe
// document can have `sheet` undefined synchronously, so the reader crashes
// with "Cannot read properties of undefined (reading 'insertRule')" whenever
// the rendition theme is applied or updated (themes.default() -> update() ->
// add() -> addStylesheetRules()). We patch the method so that:
//   - the style node is created up front (same id epub.js uses), so `sheet`
//     is only queried on an attached node;
//   - when the sheet is still unavailable, the rules are serialized to CSS
//     text and assigned to the node's textContent — the same mechanism
//     epub.js's addStylesheetCss() uses, which works in every engine without
//     a CSSStyleSheet object;
//   - a single rule whose insertRule() throws cannot abort theming — the
//     fallback re-serializes the whole set.
// The Themes.add wrapper installs the guard on the Contents prototype before
// the first content injection (Themes.inject runs before our content hook),
// and the content hook installs it again on every new Contents instance so
// non-Themes callers (e.g. the pre-paginated fit path) are covered too.
// ---------------------------------------------------------------------------
const EPUB_INSERT_RULE_GUARD_FLAG = "__plethoraInsertRuleGuard";

export function serializeEpubRules(rules: unknown): string {
  if (Array.isArray(rules)) {
    return (rules as any[])
      .map((rule) => {
        const selector = String(rule?.[0] ?? "");
        const definition = Array.isArray(rule?.[1]?.[0]) ? rule[1] : [rule?.[1]];
        const body = (definition as any[])
          .map((item) => (item as any[]).map((pair: any) => `${pair[0]}:${pair[1]}`).join(";"))
          .join(";");
        return `${selector}{${body}}`;
      })
      .join("\n");
  }
  const rulesObj = rules as Record<string, unknown>;
  return Object.keys(rulesObj)
    .map((selector) => {
      const definition = rulesObj[selector] as any;
      const defs = Array.isArray(definition) ? definition : [definition];
      const body = defs
        .map((item: any) => Object.keys(item).map((prop) => `${prop}:${item[prop]}`).join(";"))
        .join(";");
      return `${selector}{${body}}`;
    })
    .join("\n");
}

export function patchContentsInsertRuleGuard(contents: unknown): void {
  if (!contents || typeof (contents as any)?.constructor !== "function") return;
  const proto = (contents as any).constructor.prototype as any;
  if (!proto || Object.prototype.hasOwnProperty.call(proto, EPUB_INSERT_RULE_GUARD_FLAG)) return;
  const original = proto.addStylesheetRules as ((rules: unknown, key?: string) => void) | undefined;
  proto[EPUB_INSERT_RULE_GUARD_FLAG] = true;
  proto.addStylesheetRules = function (this: any, rules: unknown, key?: string) {
    const doc = this?.document as globalThis.Document | undefined;
    if (!doc || !rules) return;
    const styleId = `epubjs-inserted-css-${key || ""}`;
    let styleEl = doc.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = doc.createElement("style");
      styleEl.id = styleId;
      const head = doc.head || doc.documentElement;
      if (head) head.appendChild(styleEl);
    }
    const sheet = styleEl.sheet;
    if (!sheet) {
      // No stylesheet object (Android WebView quirk) — serialized CSS works
      // without one and is how addStylesheetCss injects styles anyway.
      styleEl.textContent = serializeEpubRules(rules);
      return;
    }
    if (typeof original === "function") {
      try {
        original.call(this, rules, key);
        return;
      } catch {
        // A partially applied rule set must not leave the reader un-themed —
        // fall back to the serialized form.
      }
    }
    styleEl.textContent = serializeEpubRules(rules);
  };
}

export function patchThemesInsertRuleGuard(rendition: unknown): void {
  try {
    const themesProto = (rendition as any)?.themes?.constructor?.prototype as any;
    if (!themesProto || Object.prototype.hasOwnProperty.call(themesProto, EPUB_INSERT_RULE_GUARD_FLAG)) return;
    const originalAdd = themesProto.add as ((name: string, contents: unknown) => void) | undefined;
    if (typeof originalAdd !== "function") return;
    themesProto[EPUB_INSERT_RULE_GUARD_FLAG] = true;
    themesProto.add = function (this: any, name: string, contents: unknown) {
      try {
        patchContentsInsertRuleGuard(contents);
      } catch {
        // The guard must never break theming.
      }
      return originalAdd.call(this, name, contents);
    };
  } catch {
    // Ignore — patching is best-effort hardening.
  }
}

/**
 * Detect whether an EPUB section represents a cover page based on spine index,
 * file naming conventions, EPUB metadata, and DOM structure.
 */
export function isEpubCoverSection(contents: any, context?: any): boolean {
  if (!contents) return false;
  const doc = contents.document as globalThis.Document | undefined;
  const sectionIndex = Number(contents.section?.index ?? contents.sectionIndex ?? -1);

  // Attempt to resolve spine item if contents.section is not populated by epub.js
  const spine =
    context?.book?.spine ??
    context?.spine ??
    contents.book?.spine ??
    (contents.window as any)?.book?.spine;
  const section =
    contents.section ??
    (spine && sectionIndex >= 0 ? spine.get(sectionIndex) : undefined);

  const href = String(
    section?.href ??
    doc?.querySelector?.('link[rel="canonical"]')?.getAttribute("href") ??
    doc?.querySelector?.("base")?.getAttribute("href") ??
    ""
  ).toLowerCase();

  const idref = String(
    section?.idref ??
    doc?.querySelector?.('meta[name="dc.identifier"]')?.getAttribute("content") ??
    ""
  ).toLowerCase();

  const index = Number(section?.index ?? sectionIndex ?? -1);
  const properties = section?.properties;

  const hasExplicitCoverMeta = !!(
    doc?.querySelector?.('meta[name="calibre:cover"]') ||
    doc?.querySelector?.('meta[name="cover"]') ||
    doc?.querySelector?.('meta[name="dc.identifier"][content*="cover" i]') ||
    doc?.querySelector?.('link[rel="canonical"][href*="cover" i]')
  );
  if (hasExplicitCoverMeta) return true;

  const hasCoverProperty = Array.isArray(properties)
    ? properties.some((p: string) => typeof p === "string" && p.toLowerCase().includes("cover"))
    : typeof properties === "string" && properties.toLowerCase().includes("cover");
  if (hasCoverProperty) return true;

  const matchesCoverName =
    /(^|\/|_|-)(cover|titlepage|title_page)(\.|$)/i.test(href) ||
    /(^|_|-)(cover|titlepage|title_page)($|_|-)/i.test(idref);

  const body = doc?.body;
  const hasImgOrSvg = !!(body && body.querySelector("img, svg, image"));
  const textLength = body?.textContent?.trim().length ?? 0;

  if (matchesCoverName && hasImgOrSvg) {
    return true;
  }

  if (body) {
    if (body.classList?.contains("cover") || body.id === "cover") return true;
    if (body.querySelector?.('[epub\\:type~="cover"], [role="doc-cover"]')) return true;
  }

  // Visual-only or illustration-dominant section at spine index 0
  if (hasImgOrSvg) {
    if (index === 0 && textLength < 100) {
      return true;
    }
    if (textLength === 0 && (body?.querySelectorAll("img, svg").length ?? 0) === 1) {
      return true;
    }
    if (index === 0 && (body?.querySelectorAll("img, svg").length ?? 0) === 1 && textLength < 250) {
      return true;
    }
  }

  return false;
}

const XLINK_NS = "http://www.w3.org/1999/xlink";

/**
 * Rewrites relative resource URLs (images, SVG `<image>`, media, stylesheets)
 * in an EPUB section document to absolute URLs against `sectionUrl`.
 *
 * When opening an EPUB via `/epub-entries/<token>/` (`openAs: "directory"`),
 * epub.js skips blobUrl replacement and relies on `<base href>` inside an
 * `<iframe srcdoc>`. Resolving resource attributes directly ensures images load
 * reliably even when WebViews restrict or ignore `<base>` in `srcdoc` frames.
 */
export function resolveEpubSectionResourceUrls(
  doc: globalThis.Document | undefined,
  sectionUrl: string | undefined,
): void {
  if (!doc || !sectionUrl || !/^https?:\/\//i.test(sectionUrl)) return;

  const epubEntriesRootMatch = sectionUrl.match(/^(https?:\/\/[^/]+\/epub-entries\/[^/]+\/)/i);
  const epubRootUrl = epubEntriesRootMatch?.[1];

  const resolveUrl = (raw: string | null): string | null => {
    const trimmed = raw?.trim();
    if (!trimmed || /^(?:data:|blob:|https?:|#|mailto:|tel:|javascript:)/i.test(trimmed)) {
      return null;
    }
    try {
      if (trimmed.startsWith("/") && !trimmed.startsWith("//") && epubRootUrl) {
        return new URL(trimmed.slice(1), epubRootUrl).toString();
      }
      return new URL(trimmed, sectionUrl).toString();
    } catch {
      return null;
    }
  };

  doc.querySelectorAll("img[src], source[src], video[src], audio[src], track[src], embed[src], input[src]").forEach((el) => {
    const resolved = resolveUrl(el.getAttribute("src"));
    if (resolved) el.setAttribute("src", resolved);
  });

  doc.querySelectorAll("video[poster]").forEach((el) => {
    const resolved = resolveUrl(el.getAttribute("poster"));
    if (resolved) el.setAttribute("poster", resolved);
  });

  doc.querySelectorAll("img[srcset], source[srcset]").forEach((el) => {
    const srcset = el.getAttribute("srcset");
    if (!srcset) return;
    const rewritten = srcset
      .split(",")
      .map((part) => {
        const trimmed = part.trim();
        if (!trimmed) return part;
        const spaceIdx = trimmed.search(/\s/);
        const urlPart = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
        const descPart = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx);
        const resolved = resolveUrl(urlPart);
        return resolved ? `${resolved}${descPart}` : trimmed;
      })
      .join(", ");
    el.setAttribute("srcset", rewritten);
  });

  doc.querySelectorAll("image").forEach((el) => {
    const resolvedHref = resolveUrl(el.getAttribute("href"));
    if (resolvedHref) el.setAttribute("href", resolvedHref);

    const xlinkNsVal = el.getAttributeNS?.(XLINK_NS, "href");
    const resolvedXlinkNs = resolveUrl(xlinkNsVal ?? null);
    if (resolvedXlinkNs && typeof el.setAttributeNS === "function") {
      el.setAttributeNS(XLINK_NS, "xlink:href", resolvedXlinkNs);
    } else {
      const resolvedXlink = resolveUrl(el.getAttribute("xlink:href"));
      if (resolvedXlink) el.setAttribute("xlink:href", resolvedXlink);
    }
  });

  doc.querySelectorAll("link[href]").forEach((el) => {
    const resolved = resolveUrl(el.getAttribute("href"));
    if (resolved) el.setAttribute("href", resolved);
  });
}



/**
 * Normalizes SVG elements inside an EPUB content document so they scale
 * cleanly within viewport bounds without distortion or cropping.
 */
export function normalizeEpubSvgElements(doc: globalThis.Document | undefined): void {
  if (!doc) return;
  const svgs = doc.querySelectorAll("svg");
  svgs.forEach((svg) => {
    const viewBox = svg.getAttribute("viewBox");
    if (!viewBox || !viewBox.trim()) {
      const widthAttr = svg.getAttribute("width");
      const heightAttr = svg.getAttribute("height");
      const width = parseFloat(widthAttr || "");
      const height = parseFloat(heightAttr || "");
      if (!isNaN(width) && !isNaN(height) && width > 0 && height > 0) {
        svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      }
    }
    if (!svg.getAttribute("preserveAspectRatio")) {
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    }
  });
}

/**
 * Wraps table elements inside an EPUB content document in a scrollable
 * container and applies responsive styling to prevent columns from collapsing
 * and letters from crushing vertically.
 */
export function wrapEpubTables(doc: globalThis.Document | undefined): void {
  if (!doc) return;
  const tables = doc.querySelectorAll("table");
  tables.forEach((table) => {
    table.style.setProperty("min-width", "max-content");
    const parent = table.parentElement;
    if (parent && parent.classList.contains("epub-table-wrapper")) {
      return;
    }
    const wrapper = doc.createElement("div");
    wrapper.className = "epub-table-wrapper";
    wrapper.style.setProperty("overflow-x", "auto");
    wrapper.style.setProperty("max-width", "100%");
    wrapper.style.setProperty("-webkit-overflow-scrolling", "touch");
    wrapper.setAttribute("role", "region");
    wrapper.setAttribute("tabindex", "0");
    wrapper.setAttribute("aria-label", "Table container");
    if (parent) {
      parent.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    }
  });
}

/**
 * Resolve effective reader viewport dimensions from host container or window.
 */
export function getViewerDimensions(viewerEl: HTMLElement | null): { height: number; width: number } {
  const height =
    viewerEl?.clientHeight && viewerEl.clientHeight > 0
      ? viewerEl.clientHeight
      : typeof window !== "undefined" && window.innerHeight > 0
        ? window.innerHeight
        : 800;
  const width =
    viewerEl?.clientWidth && viewerEl.clientWidth > 0
      ? viewerEl.clientWidth
      : typeof window !== "undefined" && window.innerWidth > 0
        ? window.innerWidth
        : 600;
  return { height, width };
}

// ---------------------------------------------------------------------------
// Reader-palette color helpers + temporary theme diagnostics.
// ---------------------------------------------------------------------------

// Extract "rgb(r, g, b)" / "rgba(r, g, b, a)" / "#rrggbb" / "#rgb" → [r,g,b].
function parseColorTriple(value: string): [number, number, number] | null {
  const v = (value || "").trim();
  const rgb = v.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const hex = v.match(/^#([0-9a-fA-F]{6})$/);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const hex3 = v.match(/^#([0-9a-fA-F]{3})$/);
  if (hex3) {
    const h = hex3[1];
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  return null;
}

function colorsMatch(a: string, b: string): boolean {
  const pa = parseColorTriple(a);
  const pb = parseColorTriple(b);
  if (!pa || !pb) return false;
  return pa.every((c, i) => Math.abs(c - pb[i]) <= 1);
}

// For transparent/glass themes, use a dark opaque background inside the iframe
// to ensure text readability. The host-side frosted glass provides the visual effect.
function makeColorOpaque(colorStr: string, fallback: string): string {
  const trimmed = (colorStr || "").trim();
  if (trimmed.startsWith("rgba(")) {
    const match = trimmed.match(/rgba\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (match) {
      return `rgb(${match[1]}, ${match[2]}, ${match[3]})`;
    }
  }
  return trimmed === "transparent" || !trimmed ? fallback : trimmed;
}

// TEMPORARY diagnostics for native mobile EPUB-theme validation (openspec
// change fix-mobile-epub-theme-regression, tasks 1.x / 16). Flip to false (or
// delete) once native QA confirms the fix; never ship enabled.
const EPUB_THEME_DIAGNOSTICS = true;
function epubDiag(...args: unknown[]): void {
  if (!EPUB_THEME_DIAGNOSTICS) return;
  // eslint-disable-next-line no-console
  console.debug("[epub-theme]", ...args);
}

function findEpubTextPoint(element: Element, requestedOffset: number): { node: Text; offset: number } {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let remaining = Math.max(0, requestedOffset);
  let last: Text | null = null;
  let node = walker.nextNode() as Text | null;
  while (node) {
    last = node;
    const length = node.data.length;
    if (remaining <= length) return { node, offset: remaining };
    remaining -= length;
    node = walker.nextNode() as Text | null;
  }
  if (last) return { node: last, offset: last.data.length };
  const fallback = element.ownerDocument.createTextNode("");
  element.appendChild(fallback);
  return { node: fallback, offset: 0 };
}

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function scoreQuoteCandidate(candidateText: string, quote: string): number {
  const candidate = normalizeSearchText(candidateText);
  const normalizedQuote = normalizeSearchText(quote);
  if (!candidate || !normalizedQuote) return 0;
  if (candidate.includes(normalizedQuote) || normalizedQuote.includes(candidate)) return 1000;

  const quoteWords = Array.from(new Set(normalizedQuote.split(/\s+/).filter((word) => word.length >= 4)));
  if (quoteWords.length === 0) return 0;

  return quoteWords.reduce((score, word) => score + (candidate.includes(word) ? 1 : 0), 0);
}

function chooseSearchResultIndex(results: any[], fallbackIndex?: number | null, quote?: string): number {
  if (results.length === 0) return -1;

  const normalizedFallback =
    typeof fallbackIndex === "number" && Number.isFinite(fallbackIndex)
      ? ((Math.trunc(fallbackIndex) % results.length) + results.length) % results.length
      : 0;

  if (!quote?.trim()) return normalizedFallback;

  let bestIndex = normalizedFallback;
  let bestScore = 0;
  results.forEach((result, index) => {
    const candidateText = [
      result?.excerpt,
      result?.text,
      result?.chapter?.label,
      result?.href,
    ]
      .filter((value) => typeof value === "string")
      .join(" ");
    const score = scoreQuoteCandidate(candidateText, quote);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });

  return bestIndex;
}

const resolveSpineIndex = (book: any, href: string): number | null => {
  if (!book || !book.spine) return null;
  const normalizeHref = (value: string) =>
    value.replace(/^\.?\//, "").split("#")[0];
  const normalizedPath = normalizeHref(href);
  const spine = book.spine;
  const spineItem = spine.get ? spine.get(normalizedPath) : null;
  if (spineItem && typeof spineItem.index === 'number') {
    return spineItem.index;
  }
  if (spine.items) {
    for (const item of spine.items) {
      const itemHref = normalizeHref(item.href || "");
      if (itemHref === normalizedPath || itemHref?.endsWith?.(normalizedPath)) {
        if (typeof item.index === 'number') return item.index;
      }
    }
  }
  return null;
};

const filterTocItems = (items: any[], book: any, start: number | undefined, end: number | undefined): any[] => {
  if (start === undefined && end === undefined) return items;
  
  return items
    .map(item => {
      const filteredSubitems = item.subitems ? filterTocItems(item.subitems, book, start, end) : undefined;
      
      const itemIndex = resolveSpineIndex(book, item.href);
      let isVisible = true;
      
      if (itemIndex !== null) {
        if (start !== undefined && itemIndex < start) isVisible = false;
        if (end !== undefined && itemIndex > end) isVisible = false;
      } else if (filteredSubitems && filteredSubitems.length > 0) {
        isVisible = true;
      } else {
        isVisible = false;
      }
      
      if (isVisible) {
        return {
          ...item,
          subitems: filteredSubitems,
        };
      }
      return null;
    })
    .filter(Boolean) as any[];
};

interface EPUBViewerProps {
  fileData?: Uint8Array | null;
  fileUrl?: string | null;
  fileName: string;
  documentId?: string;
  /** Full document, for offering a download when the local file is missing
   *  (e.g. a synced EPUB whose bytes haven't transferred yet). Optional. */
  doc?: Document;
  onLoad?: (toc: any[]) => void;
  onSelectionChange?: (text: string, context?: SelectionContext | null) => void;
  /** Callback when user right-clicks on selected text */
  onContextMenu?: (event: ReaderContextMenuPayload) => void;
  onContextTextChange?: (text: string) => void;
  /**
   * Section-structured speech text for TTS anchoring: one entry per mounted
   * spine item, fired at the same debounced cadence as onContextTextChange.
   * `text` follows the same extraction rules as the joined context text
   * (body.textContent, whitespace-trimmed) and `spineIndex`/`href` identify
   * the section so speech offsets resolve to EPUB anchors.
   */
  onSpeechSectionsChange?: (sections: EpubSpeechSection[]) => void;
  /** Full-spine speech text for alignment features that need the whole book. */
  onAllSpeechSectionsChange?: (sections: Array<{ spineIndex: number; href: string; text: string }>) => void;
  /**
   * TOC navigation settled: rendition.display resolved, `relocated` fired, and
   * a render pass completed. The host resolves the now-visible anchor for TTS
   * synchronization (never trust scroll percentages right after a jump).
   */
  onNavigationSettled?: () => void;
  initialCfi?: string;
  readingCfiRef?: Ref<() => string | null>;
  initialSearchMatchIndex?: number;
  initialSearchTextQuote?: string;
  highlightQuery?: string;
  searchQuery?: string;
  searchMatchIndex?: number | null;
  onSearchResultsChange?: (results: {
    query: string;
    total: number;
    activeIndex: number;
    activeCfi: string | null;
  }) => void;
  onProgressChange?: (progressPercent: number) => void;
  persistedHighlights?: PersistedEpubHighlight[];
  /** Increment to trigger rendition.next() for TTS chapter auto-advance */
  advanceChapterSignal?: number;
  /** Transcript segments for audiobook sync */
  syncSegments?: SyncSegment[];
  /** Current audio playback time in seconds */
  syncCurrentTime?: number;
  /** Callback when sync state changes */
  onSyncStateChange?: (state: { status: "idle" | "building" | "ready" | "error"; mappedCount: number; totalSegments: number }) => void;
  /** Increment to force sync highlight + scroll to current audio position */
  syncJumpSignal?: number;
  /** Word-level audiobook sync: active word locator from alignment map */
  syncActiveWord?: {
    chapterHref: string;
    charOffset: number;
    text: string;
    interpolated?: boolean;
  } | null;
  /** Called when user taps a sync-highlighted word */
  onSyncWordClick?: (charOffset: number, chapterHref: string) => void;
  metadata?: DocumentMetadata;
  onIframeWindowReady?: (iframeWindow: Window) => void;
  onImageOpen?: (image: EmbeddedImageOpenDetails) => void;
  onBack?: () => void;
  readingToolbarAction?: ReactNode;
  autoFocusContent?: boolean;
  isReaderActive?: boolean;
  embedded?: boolean;
  onVimRuntimeChange?: (runtime: EpubVimRuntime | null) => void;
  /**
   * Selection-interaction controller bridge (V2, overhaul-reader-selection-ux):
   * when present, selection activity inside the EPUB iframes is registered
   * here instead of notifying the parent immediately per event — the
   * controller owns suppression/settle phases. `invalidate` fires on chapter
   * turns, typography changes, and book close so stale anchored UI dies.
   */
  selectionInteractionBridge?: {
    register: (entry: {
      doc: globalThis.Document;
      win?: Window | null;
      offset?: () => { x: number; y: number } | null;
      buildSelectionContext?: (range: Range, selection: Selection) => unknown;
    }) => () => void;
    invalidate: (reason: string) => void;
  };
  /**
   * Passage extract-worthiness content registration (independent of selection
   * V2). Each rendered spine document is registered with the reader's passage
   * adapter and unregistered on teardown. No scoring happens here.
   */
  passageContentBridge?: {
    /** Typography/chapter changes invalidate in-flight passage work/geometry. */
    invalidate?: (reason: string) => void;
    register: (entry: {
      doc: globalThis.Document;
      win?: Window | null;
      offset?: () => { x: number; y: number } | null;
      buildSelectionContext?: (range: Range, selection: Selection) => unknown;
      spineIndex?: number;
      spineHref?: string;
    }) => () => void;
  };
}

export function EPUBViewer({
  fileData,
  fileUrl,
  fileName,
  documentId,
  doc,
  onLoad,
  onSelectionChange,
  onContextMenu,
  onContextTextChange,
  onSpeechSectionsChange,
  onAllSpeechSectionsChange,
  onNavigationSettled,
  initialCfi,
  readingCfiRef,
  initialSearchMatchIndex,
  initialSearchTextQuote,
  highlightQuery,
  searchQuery,
  searchMatchIndex,
  onSearchResultsChange,
  onProgressChange,
  persistedHighlights = [],
  advanceChapterSignal,
  syncSegments,
  syncCurrentTime,
  onSyncStateChange,
  syncJumpSignal,
  syncActiveWord,
  onSyncWordClick,
  metadata,
  onIframeWindowReady,
  onImageOpen,
  onBack,
  readingToolbarAction,
  autoFocusContent = true,
  isReaderActive = true,
  embedded = false,
  onVimRuntimeChange,
  selectionInteractionBridge,
  passageContentBridge,
}: EPUBViewerProps) {
  const onImageOpenRef = useRef(onImageOpen);
  onImageOpenRef.current = onImageOpen;
  const autoFocusContentRef = useRef(autoFocusContent);
  autoFocusContentRef.current = autoFocusContent;
  const viewerRef = useRef<HTMLDivElement>(null);
  const { attachToDocument: attachBreakoutToDocument, breakoutTrigger, breakoutModal } = useBreakoutOverlay(viewerRef);
  const attachBreakoutToDocumentRef = useRef(attachBreakoutToDocument);
  attachBreakoutToDocumentRef.current = attachBreakoutToDocument;
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rendition, setRendition] = useState<any>(null);
  // Authoritative rendition reference — assigned synchronously at renderTo()
  // time, never gated on the async React state (see applyRenditionTheme).
  const renditionRef = useRef<any>(null);
  useImperativeHandle(readingCfiRef, () => () => {
    try {
      const cfi = renditionRef.current?.currentLocation?.()?.start?.cfi;
      return typeof cfi === "string" && cfi ? cfi : null;
    } catch {
      return null;
    }
  }, []);
  // Readiness gate: the reader may only become visible once the initial
  // content document has been processed and its critical computed colors
  // agree with the active Plethora palette (see verifyContentThemed).
  const [initialContentThemed, setInitialContentThemed] = useState(false);
  const [book, setBook] = useState<any>(null);
  const [toc, setToc] = useState<any[]>([]);
  const tocRef = useRef<any[]>([]);
  const [showFontSizeControl, setShowFontSizeControl] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showTocDrawer, setShowTocDrawer] = useState(false);
  const [showDesktopToc, setShowDesktopToc] = useState(true);
  const [containerHasSize, setContainerHasSize] = useState(false);

  useEffect(() => {
    if (!embedded || !isReaderActive) return;
    const openToc = () => setShowTocDrawer(true);
    const openSettings = () => setShowSettingsSheet(true);
    window.addEventListener("plethora-epub-open-toc", openToc);
    window.addEventListener("plethora-epub-open-settings", openSettings);
    return () => {
      window.removeEventListener("plethora-epub-open-toc", openToc);
      window.removeEventListener("plethora-epub-open-settings", openSettings);
    };
  }, [embedded, isReaderActive]);

  // ResizeObserver to track container visibility/dimensions
  useEffect(() => {
    if (!viewerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setContainerHasSize(true);
        }
      }
    });
    observer.observe(viewerRef.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!isReaderActive) return;
    const handleOpenToc = () => {
      setShowTocDrawer(true);
    };
    const handleOpenSettings = () => {
      setShowSettingsSheet(true);
    };

    window.addEventListener("open-epub-toc", handleOpenToc);
    window.addEventListener("open-epub-settings", handleOpenSettings);

    return () => {
      window.removeEventListener("open-epub-toc", handleOpenToc);
      window.removeEventListener("open-epub-settings", handleOpenSettings);
    };
  }, [isReaderActive]);
  const [progressPercent, setProgressPercent] = useState(0);
  const [currentChapter, setCurrentChapter] = useState("");
  const selectionActiveRef = useRef(false);
  const lastEpubSelectionContextRef = useRef<EpubSelectionContext | null>(null);
  const initialDisplayCompleteRef = useRef(false);
  const flushDeferredResizeRef = useRef<((cfi: string) => boolean) | null>(null);
  const navigationOwnerRef = useRef(new ReaderNavigationOwner());
  const interruptNavigation = useCallback(() => {
    navigationOwnerRef.current.userScroll();
  }, []);
  const activeSearchHighlightsRef = useRef<string[]>([]);
  const liveSearchHighlightsRef = useRef<string[]>([]);
  const liveSearchResultsRef = useRef<string[]>([]);
  const liveSearchVersionRef = useRef(0);
  const activeLiveSearchCfiRef = useRef<string | null>(null);
  const activePersistedHighlightsRef = useRef<string[]>([]);
  const handleEPUBKeyDownRef = useRef<any>(null);
  const handlePrevPageRef = useRef<() => void>(() => {});
  const handleNextPageRef = useRef<() => void>(() => {});

  // Sync state
  const syncSegmentsRef = useRef<SyncSegment[]>([]);
  const syncMapRef = useRef<Map<number, string>>(new Map());
  const syncCurrentChapterRef = useRef<string | null>(null);
  const activeSyncHighlightRef = useRef<string | null>(null);
  const syncNavigatingRef = useRef(false);

  const { theme: committedTheme, appliedTheme } = useTheme();
  const theme = appliedTheme ?? committedTheme;
  const appearance = useResolvedThemeAppearance();
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;
  const themeRef = useRef(theme);
  const { t } = useI18n();
  const genericImageLabelRef = useRef(t("viewer.genericImageDescription"));
  genericImageLabelRef.current = t("viewer.genericImageDescription");
  const { settings, updateSettings } = useSettingsStore();
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  const isMobile = useMobileShell();
  const epubSettings = settings.documents.epubSettings;
  const fontSizeRef = useRef(epubSettings.fontSize);
  const fontFamilyRef = useRef(epubSettings.fontFamily);
  const lineHeightRef = useRef(epubSettings.lineHeight);

  // Use refs for callback props so the main loading effect doesn't re-run when they change
  const onContextTextChangeRef = useRef(onContextTextChange);
  const onSpeechSectionsChangeRef = useRef(onSpeechSectionsChange);
  const onAllSpeechSectionsChangeRef = useRef(onAllSpeechSectionsChange);
  const onNavigationSettledRef = useRef(onNavigationSettled);
  onContextTextChangeRef.current = onContextTextChange;
  onSpeechSectionsChangeRef.current = onSpeechSectionsChange;
  onAllSpeechSectionsChangeRef.current = onAllSpeechSectionsChange;
  onNavigationSettledRef.current = onNavigationSettled;
  const onSelectionChangeRef = useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;
  const selectionInteractionBridgeRef = useRef(selectionInteractionBridge);
  selectionInteractionBridgeRef.current = selectionInteractionBridge;
  const passageContentBridgeRef = useRef(passageContentBridge);
  passageContentBridgeRef.current = passageContentBridge;
  // Detachers for content-document bridge registrations (V2): cleared when
  // the rendition tears down so dead iframes drop out of the controller.
  const bridgeDetachersRef = useRef(new Set<() => void>());
  const persistedHighlightsRef = useRef(persistedHighlights);
  persistedHighlightsRef.current = persistedHighlights;
  const onContextMenuRef = useRef(onContextMenu);
  onContextMenuRef.current = onContextMenu;
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;
  const onSearchResultsChangeRef = useRef(onSearchResultsChange);
  onSearchResultsChangeRef.current = onSearchResultsChange;
  const onIframeWindowReadyRef = useRef(onIframeWindowReady);
  onIframeWindowReadyRef.current = onIframeWindowReady;
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  // Keep fontSizeRef in sync with fontSize
  useEffect(() => {
    fontSizeRef.current = epubSettings.fontSize;
    fontFamilyRef.current = epubSettings.fontFamily;
    lineHeightRef.current = epubSettings.lineHeight;
  }, [epubSettings.fontSize, epubSettings.fontFamily, epubSettings.lineHeight]);

  const saveReadingPosition = useCallback(async (cfi: string) => {
    if (!documentId || !cfi) return;

    // Always save to localStorage first (works in both Tauri and web mode)
    localStorage.setItem(`epub-position-${documentId}`, cfi);

    // Then try to save to backend (may fail in web mode if endpoint doesn't exist)
    try {
      await updateDocumentProgressAuto(documentId, null, null, cfi);
    } catch (error) {
      // Fail gracefully - localStorage already has the position saved
      console.warn("EPUBViewer: Failed to save position to backend (localStorage saved):", error);
    }

    // Also save unified position
    try {
      await saveDocumentPosition(documentId, cfiPosition(cfi));
    } catch (error) {
      console.warn("EPUBViewer: Failed to save unified position:", error);
    }
  }, [documentId]);

  const docRef = useRef(doc);
  docRef.current = doc;

  const loadReadingPosition = useCallback(async (): Promise<string | null> => {
    if (!documentId) return null;

    const propCfi = docRef.current?.currentCfi || (docRef.current as any)?.current_cfi;
    if (propCfi) {
      return propCfi;
    }

    try {
      const pos = await getDocumentPosition(documentId);
      if (pos?.type === "cfi" && pos.cfi) {
        return pos.cfi;
      }
    } catch {
      // Ignore unified position lookup failure and fall back
    }

    const localCfi = localStorage.getItem(`epub-position-${documentId}`);
    if (localCfi) {
      return localCfi;
    }

    if (!docRef.current) {
      try {
        const fetched = await getDocumentAuto(documentId);
        const remoteCfi = fetched?.current_cfi || fetched?.currentCfi;
        if (remoteCfi) {
          return remoteCfi;
        }
      } catch {
        console.warn("EPUBViewer: Failed to load position from backend");
      }
    }
    return null;
  }, [documentId]);

  useSessionCheckpoint(async () => {
    const cfi = renditionRef.current?.currentLocation?.()?.start?.cfi;
    if (cfi) await saveReadingPosition(cfi);
  });

  const loadReadingPositionRef = useRef(loadReadingPosition);
  loadReadingPositionRef.current = loadReadingPosition;
  const saveReadingPositionRef = useRef(saveReadingPosition);
  saveReadingPositionRef.current = saveReadingPosition;
  const initialCfiRef = useRef(initialCfi);
  initialCfiRef.current = initialCfi;
  const metadataRef = useRef(metadata);
  metadataRef.current = metadata;
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;

  const updateEpubSettings = useCallback((updates: Partial<typeof epubSettings>) => {
    updateSettings({
      documents: {
        ...settings.documents,
        epubSettings: { ...settings.documents.epubSettings, ...updates },
      },
    });
  }, [settings.documents, updateSettings]);

  useLinuxEpubMenuRegion(viewerRef, isReaderActive && Boolean(rendition));
  const isReaderActiveRef = useRef(isReaderActive);
  isReaderActiveRef.current = isReaderActive;
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;

  // Resolve the reader's colors from the active theme. The theme object is
  // the primary source: when a theme change re-renders the tree, this
  // component's effects run BEFORE ThemeContext's parent effect writes the
  // new CSS variables to documentElement, so reading getComputedStyle here
  // would capture the PREVIOUS theme's values and bake them into the iframe
  // with nothing left to re-trigger once the variables land — the reader
  // stayed stuck on the old (or boot-fallback light) theme. The computed
  // variable remains only as a fallback for themes with partial palettes.
  const resolveReaderPalette = useCallback(() => {
    const cs = typeof window !== "undefined" ? getComputedStyle(document.documentElement) : null;
    const currentTheme = themeRef.current;
    const rawBgColor = appearanceRef.current?.readerTokens.background ||
      currentTheme?.colors?.background ||
      cs?.getPropertyValue("--color-background").trim() ||
      "#ffffff";
    const textColor = appearanceRef.current?.readerTokens.foreground ||
      currentTheme?.colors?.onBackground ||
      currentTheme?.colors?.text ||
      cs?.getPropertyValue("--color-foreground").trim() ||
      "#000000";
    const primaryColor =
      currentTheme?.colors?.primary ||
      cs?.getPropertyValue("--color-primary").trim() ||
      "#3b82f6";
    const borderColor =
      currentTheme?.colors?.border ||
      currentTheme?.colors?.outline ||
      cs?.getPropertyValue("--color-border").trim() ||
      textColor;
    const isDark =
      currentTheme?.variant === "dark" ||
      (typeof document !== "undefined" && document.documentElement.classList.contains("dark"));
    const appFontFamily =
      settingsRef.current?.appearance?.fontFamily ||
      cs?.getPropertyValue("--font-family").trim() ||
      currentTheme?.typography?.fontFamily ||
      null;
    const fontFamily = getEpubFontFamily(fontFamilyRef.current, appFontFamily, currentTheme?.typography?.fontFamily);
    return { rawBgColor, textColor, primaryColor, borderColor, isDark, fontFamily };
  }, []);

  const applyContentOverrides = useCallback((contents: any) => {
    if (!contents || !contents.document) return;
    const doc = contents.document as globalThis.Document;
    preserveEpubPublisherStyles(doc);
    const publisher=epubUsesPublisherAppearance(contents, renditionRef.current?.book ?? book, settingsRef.current?.documents.epubSettings.appearance,
      themeRef.current?.material?.kind === "paper" && isEpubCoverSection(contents, renditionRef.current || rendition || book));
    setEpubDefaultStyleEnabled(doc,!publisher);
    if(publisher) {restoreEpubPublisherStyles(doc);return;}
    delete doc.documentElement.dataset.epubPublisherRestored;

    const { rawBgColor, textColor, primaryColor, borderColor, isDark, fontFamily } = resolveReaderPalette();

    const isTransparentTheme = rawBgColor === "transparent" || !rawBgColor;

    // For transparent/glass themes, use a dark opaque background inside the iframe
    // to ensure text readability. The host-side frosted glass provides the visual effect.
    const bgColor = isTransparentTheme
      ? makeColorOpaque(themeRef.current?.colors?.toolbar || themeRef.current?.colors?.surface || "rgba(15, 23, 42, 0.55)", "rgb(15, 23, 42)")
      : rawBgColor;

    const { height: vHeight, width: vWidth } = getViewerDimensions(viewerRef.current);
    const isCover = isEpubCoverSection(contents, renditionRef.current || rendition || book);

    normalizeEpubSvgElements(doc);
    wrapEpubTables(doc);

    if (doc.documentElement) {
      doc.documentElement.style.setProperty("--epub-viewport-height", `${vHeight}px`);
      doc.documentElement.style.setProperty("--epub-viewport-width", `${vWidth}px`);
      if (isCover) {
        doc.documentElement.classList.add("epub-cover-page");
      }
    }
    if (doc.body && isCover) {
      doc.body.classList.add("epub-cover-page");
    }

    const contentPadding = isMobileRef.current ? "1.25rem 1rem 4.5rem" : "2rem 3rem";
    const contentMaxWidth = isMobileRef.current ? "40rem" : "100%";
    const contentMargin = isMobileRef.current ? "0 auto" : "0";

    const existing = doc.getElementById("epub-override-styles");
    if (existing) {
      existing.remove();
    }

    const style = doc.createElement("style");
    style.id = "epub-override-styles";
    style.textContent = `
      :root {
        --epub-viewport-height: ${vHeight}px;
        --epub-viewport-width: ${vWidth}px;
      }
      * {
        box-sizing: border-box !important;
        font-family: ${fontFamily} !important;
      }
      html {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        height: auto !important;
        min-height: 100% !important;
        background: ${bgColor} !important;
        background-color: ${bgColor} !important;
        color: ${textColor} !important;
        color-scheme: ${isDark ? "dark" : "light"} !important;
        overflow-x: hidden !important;
        overflow-y: visible !important;
        -webkit-user-select: text;
        user-select: text;
        -webkit-touch-callout: default;
      }
      body {
        margin: ${contentMargin} !important;
        padding: ${contentPadding} !important;
        width: 100% !important;
        max-width: ${contentMaxWidth} !important;
        height: auto !important;
        min-height: 100% !important;
        line-height: ${lineHeightRef.current} !important;
        color: ${textColor} !important;
        background: ${bgColor} !important;
        background-color: ${bgColor} !important;
        font-size: ${fontSizeRef.current}px !important;
        font-family: ${fontFamily} !important;
        padding-bottom: 80px !important;
        overflow-x: hidden !important;
        overflow-y: visible !important;
        -webkit-overflow-scrolling: touch !important;
        -webkit-user-select: text;
        user-select: text;
        -webkit-touch-callout: default;
      }
      body.epub-cover-page {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        max-width: 100% !important;
        height: var(--epub-viewport-height, 100vh) !important;
        max-height: var(--epub-viewport-height, 100vh) !important;
        overflow: hidden !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: center !important;
      }
      body.epub-cover-page *,
      body.epub-cover-page div,
      body.epub-cover-page p,
      body.epub-cover-page section,
      body.epub-cover-page main,
      body.epub-cover-page figure,
      body.epub-cover-page a {
        margin: 0 !important;
        padding: 0 !important;
        max-width: 100% !important;
        max-height: 100% !important;
        width: 100% !important;
        height: 100% !important;
        min-width: 0 !important;
        min-height: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        background: transparent !important;
        overflow: hidden !important;
      }
      body.epub-cover-page img {
        max-width: 100% !important;
        max-height: var(--epub-viewport-height, 100vh) !important;
        width: auto !important;
        height: auto !important;
        object-fit: contain !important;
        margin: auto !important;
        display: block !important;
        flex-shrink: 1 !important;
      }
      body.epub-cover-page svg {
        max-width: 100% !important;
        max-height: var(--epub-viewport-height, 100vh) !important;
        width: auto !important;
        height: auto !important;
        margin: auto !important;
        display: block !important;
        flex-shrink: 1 !important;
      }
      ${themeRef.current?.material?.kind === 'paper' ? '' : `body *:not(.epub-persisted-highlight):not(.epub-search-highlight):not(.epub-search-highlight-active):not(.epub-sync-highlight):not(.tts-word-highlight):not(.tts-chunk-highlight):not(.audiobook-sync-word):not([data-study-decoration]):not([data-study-decoration] *) {
        color: ${textColor} !important;
        background-color: transparent !important;
      }` }
      .epub-persisted-highlight {
        border-radius: 0.12rem !important;
      }
      .epub-sync-highlight {
        background: rgba(59, 130, 246, 0.3) !important;
        border-radius: 2px !important;
      }
      p {
        line-height: ${lineHeightRef.current} !important;
        margin: 1em 0 !important;
        font-size: inherit !important;
        max-width: 100% !important;
        color: ${textColor} !important;
        font-family: ${fontFamily} !important;
      }
      h1, h2, h3, h4, h5, h6 {
        line-height: 1.3 !important;
        margin: 1.5em 0 0.5em 0 !important;
        font-weight: 600 !important;
        font-size: inherit !important;
        max-width: 100% !important;
        color: ${textColor} !important;
        font-family: ${fontFamily} !important;
      }
      div, section, article, nav, aside, main, header, footer {
        line-height: inherit !important;
        margin: 0 !important;
        padding: 0 !important;
        max-width: 100% !important;
        color: ${textColor} !important;
        background: transparent !important;
      }
      span {
        line-height: inherit !important;
        margin: 0 !important;
        padding: 0 !important;
        color: ${textColor} !important;
      }
      img {
        max-width: 100% !important;
        max-height: calc(var(--epub-viewport-height, 100vh) - 5rem) !important;
        width: auto !important;
        height: auto !important;
        object-fit: contain !important;
        display: block !important;
        margin: 1em auto !important;
      }
      svg {
        max-width: 100% !important;
        max-height: calc(var(--epub-viewport-height, 100vh) - 5rem) !important;
        width: auto !important;
        height: auto !important;
        margin: 1em auto !important;
        display: block !important;
      }
      .epub-table-wrapper {
        display: block !important;
        width: 100% !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        -webkit-overflow-scrolling: touch !important;
        margin: 1em 0 !important;
      }
      table {
        min-width: max-content !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        display: block !important;
        border-collapse: collapse !important;
        margin: 1em 0 !important;
      }
      .epub-table-wrapper > table {
        display: table !important;
        max-width: none !important;
        margin: 0 !important;
      }
      td, th {
        padding: 0.5em !important;
        border: 1px solid ${borderColor} !important;
        color: ${textColor} !important;
      }
      ul, ol {
        margin: 1em 0 !important;
        padding-left: 2em !important;
      }
      li {
        margin: 0.5em 0 !important;
        color: ${textColor} !important;
      }
      a {
        color: ${primaryColor} !important;
        text-decoration: underline !important;
        background-color: transparent !important;
      }
      .epub-search-highlight {
        background: rgba(245, 158, 11, 0.35) !important;
        border-radius: 2px !important;
        padding: 0 2px !important;
      }
      .epub-search-highlight-active {
        background: rgba(249, 115, 22, 0.55) !important;
        outline: 2px solid rgba(194, 65, 12, 0.45) !important;
        border-radius: 3px !important;
        padding: 0 2px !important;
      }
      * {
        text-rendering: optimizeLegibility !important;
        -webkit-font-smoothing: antialiased !important;
        -moz-osx-font-smoothing: grayscale !important;
      }
      ${isTransparentTheme ? `
      body *:not(.epub-persisted-highlight):not(.epub-search-highlight):not(.epub-search-highlight-active):not(.epub-sync-highlight):not(.tts-word-highlight):not(.tts-chunk-highlight):not(.audiobook-sync-word) {
        background-color: transparent !important;
        background-image: none !important;
      }
      ` : ""}
    `;

    style.textContent += paperReaderCss(appearanceRef.current);
    const nonce=document.querySelector<HTMLStyleElement>('#plethora-style-nonce')?.nonce;
    if(nonce) style.nonce=nonce;
    const targetHead = doc.head || doc.querySelector("head") || doc.documentElement;
    if (targetHead) {
      targetHead.appendChild(style);
    } else if (doc.body) {
      doc.body.appendChild(style);
    }

    try {
      const iframe = (contents.window?.frameElement || viewerRef.current?.querySelector("iframe")) as HTMLIFrameElement | null;
      if (iframe) {
        iframe.style.backgroundColor = bgColor;
      }
    } catch { /* ignore */ }

    // Third, independent theme layer: critical colors/typography directly on
    // the content elements with !important. The reader's basic
    // background/foreground correctness must not depend on a single
    // dynamically inserted <style> node surviving.
    try {
      const rootEl = doc.documentElement;
      const bodyEl = doc.body;
      if (rootEl) {
        rootEl.style.setProperty("background-color", bgColor, "important");
        rootEl.style.setProperty("color", textColor, "important");
      }
      if (bodyEl) {
        bodyEl.style.setProperty("background-color", appearanceRef.current?.paper ? "transparent" : bgColor, "important");
        bodyEl.style.setProperty("color", textColor, "important");
        bodyEl.style.setProperty("font-family", fontFamily, "important");
        bodyEl.style.setProperty("font-size", `${fontSizeRef.current}px`, "important");
        bodyEl.style.setProperty("line-height", String(lineHeightRef.current), "important");
        if (isCover) {
          bodyEl.style.setProperty("margin", "0px", "important");
          bodyEl.style.setProperty("padding", "0px", "important");
          bodyEl.style.setProperty("width", "100%", "important");
          bodyEl.style.setProperty("max-width", "100%", "important");
          bodyEl.style.setProperty("height", `${vHeight}px`, "important");
          bodyEl.style.setProperty("max-height", `${vHeight}px`, "important");
          bodyEl.style.setProperty("display", "flex", "important");
          bodyEl.style.setProperty("flex-direction", "column", "important");
          bodyEl.style.setProperty("align-items", "center", "important");
          bodyEl.style.setProperty("justify-content", "center", "important");
          bodyEl.style.setProperty("overflow", "hidden", "important");

          const imgs = doc.querySelectorAll("img");
          imgs.forEach((img) => {
            img.style.setProperty("max-width", "100%", "important");
            img.style.setProperty("max-height", `${vHeight}px`, "important");
            img.style.setProperty("width", "auto", "important");
            img.style.setProperty("height", "auto", "important");
            img.style.setProperty("object-fit", "contain", "important");
            img.style.setProperty("display", "block", "important");
            img.style.setProperty("margin", "auto", "important");
            img.style.setProperty("flex-shrink", "1", "important");
          });

          const svgs = doc.querySelectorAll("svg");
          svgs.forEach((svg) => {
            svg.style.setProperty("max-width", "100%", "important");
            svg.style.setProperty("max-height", `${vHeight}px`, "important");
            svg.style.setProperty("width", "auto", "important");
            svg.style.setProperty("height", "auto", "important");
            svg.style.setProperty("display", "block", "important");
            svg.style.setProperty("margin", "auto", "important");
            svg.style.setProperty("flex-shrink", "1", "important");
          });

          const wrappers = doc.querySelectorAll("body.epub-cover-page p, body.epub-cover-page div, body.epub-cover-page figure, body.epub-cover-page section, body.epub-cover-page main, body.epub-cover-page a");
          wrappers.forEach((w) => {
            const el = w as HTMLElement;
            el.style.setProperty("margin", "0", "important");
            el.style.setProperty("padding", "0", "important");
            el.style.setProperty("max-width", "100%", "important");
            el.style.setProperty("max-height", "100%", "important");
            el.style.setProperty("width", "100%", "important");
            el.style.setProperty("height", "100%", "important");
            el.style.setProperty("min-width", "0", "important");
            el.style.setProperty("min-height", "0", "important");
            el.style.setProperty("display", "flex", "important");
            el.style.setProperty("align-items", "center", "important");
            el.style.setProperty("justify-content", "center", "important");
            el.style.setProperty("overflow", "hidden", "important");
          });
        }
      }
    } catch { /* ignore */ }

    // TEMPORARY diagnostics (fix-mobile-epub-theme-regression task 1.2).
    try {
      const win = contents?.window ?? doc.defaultView ?? null;
      const frame = (contents.window?.frameElement || viewerRef.current?.querySelector("iframe")) as HTMLIFrameElement | null;
      epubDiag("content styled", {
        override: !!doc.getElementById("epub-override-styles"),
        epubjsStyle: !!doc.getElementById("epubjs-inserted-css-default"),
        htmlBg: win && typeof win.getComputedStyle === "function" ? win.getComputedStyle(doc.documentElement).backgroundColor : null,
        bodyBg: win && typeof win.getComputedStyle === "function" ? win.getComputedStyle(doc.body).backgroundColor : null,
        bodyColor: win && typeof win.getComputedStyle === "function" ? win.getComputedStyle(doc.body).color : null,
        iframeBg: frame?.style?.backgroundColor ?? null,
        inlineHtmlBg: doc.documentElement?.style.getPropertyValue("background-color") ?? null,
      });
    } catch { /* ignore */ }
  }, []);

  // Computed-style verification for the initial content document: the reader
  // may only become visible once the content's critical colors actually agree
  // with the active Plethora palette.
  const verifyContentThemed = useCallback((contents: any): boolean => {
    try {
      const doc = contents?.document as globalThis.Document | undefined;
      if (!doc?.documentElement || !doc.body) return false;
      if(epubUsesPublisherAppearance(contents,book,settingsRef.current?.documents.epubSettings.appearance,
        themeRef.current?.material?.kind === "paper" && isEpubCoverSection(contents,renditionRef.current || book))) return true;
      const win = contents?.window ?? doc.defaultView ?? null;
      if (!win || typeof win.getComputedStyle !== "function") return false;
      const { rawBgColor, textColor } = resolveReaderPalette();
      const isTransparent = rawBgColor === "transparent" || !rawBgColor;
      const bgColor = isTransparent
        ? makeColorOpaque(themeRef.current?.colors?.toolbar || themeRef.current?.colors?.surface || "rgba(15, 23, 42, 0.55)", "rgb(15, 23, 42)")
        : rawBgColor;
      const htmlBg = win.getComputedStyle(doc.documentElement).backgroundColor;
      const bodyBg = win.getComputedStyle(doc.body).backgroundColor;
      const bodyColor = win.getComputedStyle(doc.body).color;
      const ok = colorsMatch(htmlBg, bgColor) && (appearanceRef.current?.paper ? bodyBg === "rgba(0, 0, 0, 0)" : colorsMatch(bodyBg, bgColor)) && colorsMatch(bodyColor, textColor);
      epubDiag("verify", { ok, htmlBg, bodyBg, bodyColor, expectedBg: bgColor, expectedFg: textColor });
      return ok;
    } catch {
      return false;
    }
  }, [resolveReaderPalette]);

  // Apply the reader theme to a concrete rendition instance. The instance is
  // taken from the argument, then the synchronously-assigned renditionRef,
  // and only as a last resort the React state — the initialization path must
  // never wait for setRendition() to commit.
  const lastReaderAppearanceRef=useRef(epubSettings.appearance ?? 'app');
  const applyRenditionTheme = useCallback((targetRendition?: any) => {
    const r = targetRendition ?? renditionRef.current ?? rendition;
    if (!r) return;

    const { rawBgColor, textColor, isDark, fontFamily } = resolveReaderPalette();

    const isTransparent = rawBgColor === "transparent" || !rawBgColor;
    const bg = isTransparent
      ? (themeRef.current?.colors?.toolbar || themeRef.current?.colors?.surface || "rgba(15, 23, 42, 0.55)")
      : rawBgColor;

    // TEMPORARY diagnostics (fix-mobile-epub-theme-regression task 1.2).
    epubDiag("apply theme", {
      themeId: themeRef.current?.id,
      variant: themeRef.current?.variant,
      isMobileShell: isMobileRef.current,
      bg,
      fg: textColor,
      contents: (() => {
        try { return r.getContents?.()?.length ?? -1; } catch { return -1; }
      })(),
    });

    const readerAppearance=settingsRef.current?.documents.epubSettings.appearance ?? 'app';
    const restoreLocation=lastReaderAppearanceRef.current !== readerAppearance ? r.currentLocation?.()?.start?.cfi : null;
    lastReaderAppearanceRef.current=readerAppearance;
    const renditionRules = {
      html: {
        "background": `${bg} !important`,
        "background-color": `${bg} !important`,
        "color": `${textColor} !important`,
        "color-scheme": `${isDark ? "dark" : "light"} !important`,
      },
      body: {
        "font-size": `${fontSizeRef.current}px !important`,
        "line-height": `${lineHeightRef.current} !important`,
        "margin": "0 !important",
        "padding": "0 !important",
        "color": `${textColor} !important`,
        "background": `${bg} !important`,
        "background-color": `${bg} !important`,
        ...(isTransparent
          ? {
              "background-image": "none !important",
            }
          : {}),
        "font-family": `${fontFamily} !important`,
      },
      p: {
        "line-height": `${lineHeightRef.current} !important`,
        "margin": "1em 0 !important",
        "color": `${textColor} !important`,
        "font-family": `${fontFamily} !important`,
      },
      "*": {
        "color": `${textColor} !important`,
        "background-color": "transparent !important",
        "box-sizing": "border-box !important",
        "max-width": "100% !important",
        "font-family": `${fontFamily} !important`,
      },
    };
    if(themeRef.current?.material?.kind === 'paper') delete renditionRules['*'];
    r.themes.default(renditionRules);
    r.themes.select("default");

    try {
      r.getContents().forEach((contents: any) => {
        applyContentOverrides(contents);
      });
    } catch {
      // Ignore if contents are not ready yet
    }
    if(restoreLocation) {
      Promise.resolve(r.display(restoreLocation)).catch(error=>console.warn('EPUB appearance location restore failed',error));
    }
    // V2: typography/resize changes invalidate selection geometry — anchored
    // UI must reposition from fresh geometry or dismiss, never stay stale.
    selectionInteractionBridgeRef.current?.invalidate("epub-theme-changed");
  }, [applyContentOverrides, rendition]);

  const updateFontSize = useCallback((newSize: number) => {
    const clampedSize = Math.max(12, Math.min(32, newSize));
    updateEpubSettings({ fontSize: clampedSize });
  }, [updateEpubSettings]);

  const updateLineHeight = useCallback((newHeight: number) => {
    const clampedHeight = Math.max(1.2, Math.min(2.2, newHeight));
    updateEpubSettings({ lineHeight: parseFloat(clampedHeight.toFixed(2)) });
  }, [updateEpubSettings]);

  const updateFontFamily = useCallback((fontFamily: "serif" | "sans-serif" | "monospace") => {
    updateEpubSettings({ fontFamily });
  }, [updateEpubSettings]);

  // Increase font size
  const increaseFontSize = useCallback(() => {
    updateFontSize(epubSettings.fontSize + 1);
  }, [epubSettings.fontSize, updateFontSize]);

  // Decrease font size
  const decreaseFontSize = useCallback(() => {
    updateFontSize(epubSettings.fontSize - 1);
  }, [epubSettings.fontSize, updateFontSize]);

  // Reset font size
  const resetFontSize = useCallback(() => {
    updateFontSize(16);
  }, [updateFontSize]);

  // Resize only in response to actual geometry changes. Relocation is not a
  // resize signal: a 600ms correction after every scroll redisplayed old CFIs.
  useEffect(() => {
    if (!rendition || !viewerRef.current) return;
    const el = viewerRef.current;
    let frame = 0;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          try {
            const contentsList = (rendition as any)?.getContents?.() as any[] | undefined;
            if (Array.isArray(contentsList)) {
              contentsList.forEach((c) => {
                const root = c?.document?.documentElement;
                if (root?.style) {
                  root.style.setProperty("--epub-viewport-height", `${height}px`);
                  root.style.setProperty("--epub-viewport-width", `${width}px`);
                }
                const body = c?.document?.body;
                if (body?.classList?.contains("epub-cover-page")) {
                  body.style.setProperty("height", `${height}px`, "important");
                  body.style.setProperty("max-height", `${height}px`, "important");
                  const imgs = c?.document?.querySelectorAll?.("img");
                  imgs?.forEach?.((img: any) => {
                    img.style?.setProperty?.("max-height", `${height}px`, "important");
                  });
                  const svgs = c?.document?.querySelectorAll?.("svg");
                  svgs?.forEach?.((svg: any) => {
                    svg.style?.setProperty?.("max-height", `${height}px`, "important");
                  });
                }
              });
            }
          } catch { /* unmounted / error */ }
        }
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!initialDisplayCompleteRef.current) return;
        const liveCfi = (rendition as any).currentLocation?.()?.start?.cfi;
        if (!liveCfi) return;
        try { rendition.resize(undefined, undefined, liveCfi); } catch { /* unmounted */ }
      });
    });
    observer.observe(el);
    const stopInput = observeReaderInput(el, interruptNavigation);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); stopInput(); };
  }, [rendition, interruptNavigation]);

  useEffect(() => {
    if (!containerHasSize || (!fileUrl && !fileData)) return;

    let mounted = true;
    const annotationMenuDetachers: Array<() => void> = [];
    let bookInstance: any = null;
    let renditionInstance: any = null;
    let bookReadySettled = false;
    let destroyBookWhenReady = false;
    let bookDestroyed = false;
    let initialRestoreComplete = false;
    let locationsSettled = true; // tracks whether background locations.generate() has settled
    let destroyBookWhenLocationsSettled = false;
    let locationsScheduleCancel: (() => void) | null = null;
    let savePositionTimer: ReturnType<typeof setTimeout> | null = null;
    let retryCount = 0;
    const maxRetries = 10;
    const attachedImageDocuments = new WeakSet<globalThis.Document>();

    const destroyBookInstance = () => {
      if (!bookInstance || bookDestroyed) return;
      bookDestroyed = true;
      try { bookInstance.destroy(); } catch { /* ignore */ }
    };

    const loadEPUB = async () => {
      setIsLoading(true);
      setInitialContentThemed(false);
      setError(null);

      epubDiag("open", {
        themeId: themeRef.current?.id,
        variant: themeRef.current?.variant,
        isMobileShell: isMobileRef.current,
        fileUrl: !!fileUrl,
        fileData: !!fileData,
      });

      try {
        if (!fileUrl && !fileData) {
          throw new Error("No EPUB source available.");
        }
        if (fileUrl) {
        } else {
        }

        // Prefer URL source in Tauri to avoid heavy base64 decode on the renderer thread.
        // Fall back to in-memory bytes when URL is unavailable.
        // Force loopback URL sources to open as archived EPUBs. epub.js's URL
        // type inference treats our query-backed stream URL as a directory on
        // Android and otherwise requests `/epub/META-INF/container.xml`
        // instead of fetching the ZIP bytes from `/epub/book.epub`.
        const openAs = fileUrl?.includes("/epub-entries/") ? "directory" : "epub";
        const epubBook = fileUrl
          ? ePub(fileUrl, { openAs })
          : ePub(fileData!.slice().buffer);
        bookInstance = epubBook;
        setBook(epubBook);

        // epub.js mutates `loading` to undefined in Book.destroy(). Destroying
        // while its asynchronous unpack/navigation work is still pending makes
        // that work reject at `this.loading.navigation`. Defer destruction until
        // `ready` settles when the viewer unmounts during startup.
        try {
          await epubBook.ready;
        } finally {
          bookReadySettled = true;
          if (destroyBookWhenReady && locationsSettled) destroyBookInstance();
        }

        epubDiag("ready", { bookReadySettled });

        if (!mounted) return;

        if (openAs === "directory") {
          (epubBook.spine as any)?.hooks?.content?.register?.((doc: globalThis.Document, section: any) => {
            resolveEpubSectionResourceUrls(doc, section?.url);
          });
        }

        // Safe monkey-patch for epubjs Section.prototype.destroy race condition:
        // When a rendition is destroyed during a pending section fetch/load, epubjs
        // unloads the section and nulls out Section.prototype.hooks. Any pending section
        // load promises that resolve after this will throw "TypeError: undefined is not
        // an object (evaluating 'this.hooks.content')". We prevent this by keeping
        // hooks reference valid even after destruction.
        try {
          const spine = epubBook.spine as any;
          if (spine && spine.spineItems && spine.spineItems.length > 0) {
            const SectionClass = spine.spineItems[0].constructor as any;
            if (SectionClass && SectionClass.prototype && !SectionClass.prototype.__patchedForDestroy) {
              SectionClass.prototype.__patchedForDestroy = true;
              const originalDestroy = SectionClass.prototype.destroy;
              SectionClass.prototype.destroy = function() {
                const hooks = this.hooks;
                originalDestroy.apply(this, arguments);
                this.hooks = hooks; // Restore hooks reference so trigger() does not throw
              };
            }
          }
        } catch (e) {
          console.warn("EPUBViewer: Failed to apply Section.destroy patch", e);
        }

        // Patch epubjs Queue.prototype.dequeue for the teardown race that throws
        // "TypeError: undefined is not an object (evaluating 'e.deferred.resolve')".
        // Rendition.destroy() comments out `this.q.clear()` upstream, and q.stop()
        // only flips paused/running flags — it does not cancel a tick already
        // scheduled via requestAnimationFrame. A job dequeued on that final tick can
        // be a promise-only item (no `task`, hence no `deferred`), or hit the
        // function-branch after the rendition's internals are torn down. Guard both
        // branches so the queue drains harmlessly during teardown instead of throwing.
        try {
          const QueueProto = (epubBook.spine as any)?.q?.constructor?.prototype as any;
          if (QueueProto && !QueueProto.__patchedForDeferredGuard) {
            QueueProto.__patchedForDeferredGuard = true;
            const originalDequeue = QueueProto.dequeue;
            QueueProto.dequeue = function () {
              if (!this._q.length || this.paused) return originalDequeue.apply(this, arguments);
              const inwait = this._q[0];
              // Promise-only item (no task) — shift and resolve as a no-op so the
              // RAF loop in run() terminates cleanly.
              if (inwait && !inwait.task) {
                this._q.shift();
                return inwait.promise ?? Promise.resolve();
              }
              // Task item missing its deferred (shouldn't happen, but guard the
              // crash site directly) — shift and skip the resolve/reject call.
              if (inwait && !inwait.deferred) {
                this._q.shift();
                try {
                  const result = typeof inwait.task === "function" ? inwait.task.apply(this.context, inwait.args) : undefined;
                  return result && typeof result.then === "function" ? result : Promise.resolve(result);
                } catch {
                  return Promise.resolve();
                }
              }
              return originalDequeue.apply(this, arguments);
            };
          }
        } catch (e) {
          console.warn("EPUBViewer: Failed to apply Queue.dequeue patch", e);
        }

        // Load TOC/navigation concurrently so initial chapter rendering never
        // waits on nav.xhtml / toc.ncx parsing.
        void Promise.resolve(epubBook.loaded.navigation)
          .then(async (tocData: any) => {
            if (!mounted || !tocData) return;
            let filteredToc = tocData.toc;
            const startIdx = metadataRef.current?.chunkStartSpineIndex;
            const endIdx = metadataRef.current?.chunkEndSpineIndex;
            if (startIdx !== undefined || endIdx !== undefined) {
              try {
                await epubBook.loaded.spine;
                filteredToc = filterTocItems(tocData.toc, epubBook, startIdx, endIdx);
              } catch (e) {
                console.warn("EPUBViewer: Failed to filter TOC items:", e);
              }
            }
            if (!mounted) return;
            setToc(filteredToc);
            tocRef.current = filteredToc;
            onLoadRef.current?.(filteredToc);
            if (documentId) {
              try {
                useDocumentOutlineStore.getState().setOutline(documentId, { epubToc: filteredToc });
              } catch {}
            }
          })
          .catch((e: unknown) => {
            console.warn("EPUBViewer: Failed to load TOC navigation:", e);
          });

        const initializeRendition = async (): Promise<boolean> => {
          if (!mounted) return false;

          if (!viewerRef.current) {
            if (retryCount < maxRetries) {
              retryCount++;
              await new Promise(resolve => setTimeout(resolve, 100));
              return initializeRendition();
            } else {
              console.error("EPUBViewer: viewerRef never became available");
              throw new Error("Failed to initialize EPUB viewer - container not available. Please try reopening the document.");
            }
          }

          // Check if container has dimensions (required for epubjs)
          const containerRect = viewerRef.current.getBoundingClientRect();
          if (containerRect.width === 0 || containerRect.height === 0) {
            if (retryCount < maxRetries) {
              retryCount++;
              await new Promise(resolve => setTimeout(resolve, 100));
              return initializeRendition();
            } else {
              console.error("EPUBViewer: Container never got dimensions");
              throw new Error("Failed to initialize EPUB viewer - container has no size. Please try resizing the window.");
            }
          }

          const isEinkActive = resolveEffectiveEinkMode(loadSavedDisplayMode());
          const einkSettings = loadSavedEinkSettings();
          const preferPaginated = isEinkActive && einkSettings.preferPaginated;

          const rendition = epubBook.renderTo(viewerRef.current, {
            width: "100%",
            height: "100%",
            spread: "none",
            flow: preferPaginated ? "paginated" : "scrolled",
            allowScriptedContent: false,
            manager: preferPaginated ? "default" : "continuous",
          });

          navigationOwnerRef.current = new ReaderNavigationOwner();
          const owner = navigationOwnerRef.current;
          initialDisplayCompleteRef.current = false;
          renditionInstance = rendition;
          renditionRef.current = rendition;
          // renderTo returns before epub.js constructs its manager. Install
          // the ownership guards after start, before queued attachment/display.
          await (rendition as any).started;
          if (!mounted) return true;
          bridgeDetachersRef.current.add(guardEpubDisplay(rendition, owner));
          const resizeGuard = guardEpubResize(rendition, owner, () => initialDisplayCompleteRef.current);
          flushDeferredResizeRef.current = resizeGuard.flush;
          bridgeDetachersRef.current.add(() => {
            flushDeferredResizeRef.current = null;
            resizeGuard.cleanup();
          });
          setRendition(rendition);

          epubDiag("rendition created", { themeId: themeRef.current?.id });

          // Guard epub.js's insertRule-based theme injection against Android
          // WebView stylesheet races (see patchThemesInsertRuleGuard).
          patchThemesInsertRuleGuard(rendition);

          const vimRuntimeListeners = new Set<(event: { kind: "content" | "geometry" | "destroyed"; spineIndex?: number }) => void>();
          const spineItems = Array.from((epubBook.spine as any)?.spineItems ?? []) as any[];
          const vimRuntime: EpubVimRuntime = {
            documentId: documentId ?? "",
            sections: spineItems.map((section: any) => ({
              spineIndex: section.index,
              href: section.href,
              load: async (signal?: AbortSignal) => {
                if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
                await section.load(epubBook.load.bind(epubBook));
                if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
                return section.document as globalThis.Document;
              },
              cfiForElement: (element: Element, edge: "start" | "end") => {
                const range = element.ownerDocument.createRange();
                range.selectNodeContents(element);
                range.collapse(edge === "start");
                return section.cfiFromRange(range);
              },
              cfiForTextOffset: (element: Element, offset: number, edge: "start" | "end") => {
                const point = findEpubTextPoint(element, offset);
                const range = element.ownerDocument.createRange();
                range.setStart(point.node, point.offset);
                range.setEnd(point.node, point.offset);
                range.collapse(edge === "start");
                return section.cfiFromRange(range);
              },
              cfiForRange: async (startOffset: number, endOffset: number) => {
                await section.load(epubBook.load.bind(epubBook));
                const root = section.document.body ?? section.document.documentElement;
                const start = findEpubTextPoint(root, startOffset);
                const end = findEpubTextPoint(root, endOffset);
                const range = section.document.createRange();
                range.setStart(start.node, start.offset);
                range.setEnd(end.node, end.offset);
                return section.cfiFromRange(range);
              },
              cfiForDomRange: (range) => section.cfiFromRange(range),
            })),
            currentSpineIndex: () => Number((rendition.currentLocation?.() as any)?.start?.index ?? 0),
            currentCfi: () => String((rendition.currentLocation?.() as any)?.start?.cfi ?? "") || null,
            currentWindow: () => (rendition.getContents?.() as any)?.[0]?.window ?? null,
            reveal: async (cfi: string, signal?: AbortSignal) => {
              if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
              const ticket = owner.beginToc();
              const cancel = () => { if (owner.owns(ticket)) owner.userScroll(); };
              signal?.addEventListener("abort", cancel, { once: true });
              try {
                await rendition.display(cfi);
              } finally {
                signal?.removeEventListener("abort", cancel);
                if (owner.settle(ticket)) resizeGuard.flush(cfi);
              }
              if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
            },
            alignReadingStart: (range) => {
              const manager = (rendition as unknown as { manager?: {
                container?: HTMLElement; isPaginated?: boolean;
                scrollTo?: (left: number, top: number, silent: boolean) => void;
              } }).manager;
              const frame = range.startContainer.ownerDocument?.defaultView?.frameElement;
              const container = manager?.container;
              const first = Array.from(range.getClientRects()).find((rect) => rect.width > 0 && rect.height > 0);
              if (!frame || !container || !first || manager?.isPaginated) return;
              const delta = frame.getBoundingClientRect().top + first.top - container.getBoundingClientRect().top;
              const top = Math.max(0, Math.min(container.scrollTop + delta - 18, container.scrollHeight - container.clientHeight));
              manager?.scrollTo?.(container.scrollLeft, top, true);
            },
            bookRangeFromCfi: async (cfi) => {
              try { return await epubBook.getRange(cfi); } catch { return null; }
            },
            renderedSections: () => (rendition.getContents() as unknown as Array<{
              sectionIndex?: number;
              section?: { index?: number };
              document: globalThis.Document;
            }>).flatMap((contents) => {
              const idx = Number(contents.section?.index ?? contents.sectionIndex ?? -1);
              return contents.document?.body && idx >= 0
                ? [{ spineIndex: idx, root: contents.document.body }]
                : [];
            }),
            rangeFromCfi: (cfi: string) => {
              try { return rendition.getRange?.(cfi) ?? null; } catch { return null; }
            },
            cfiFromRange: (range: Range) => {
              const contents = (rendition.getContents?.() as unknown as any[])?.find((item: any) => item.document === range.startContainer.ownerDocument);
              return contents?.cfiFromRange?.(range) ?? "";
            },
            subscribe: (listener) => { vimRuntimeListeners.add(listener); return () => vimRuntimeListeners.delete(listener); },
          };
          onVimRuntimeChange?.(vimRuntime);

          // Register hooks BEFORE displaying content
          // Try multiple hook types to ensure styles are applied
          rendition.hooks.render.register((_contents: any) => {
            // This fires when each section is rendered
          });

          // Inject global styles to override EPUB internal styles
          rendition.hooks.content.register((contents: any) => {
            // Ensure epub.js's insertRule-based theming cannot crash on this
            // Contents instance (Android WebView sheet race) — see
            // patchContentsInsertRuleGuard. Installed before any destructive
            // DOM cleanup so a failure here can never leave a naked document.
            patchContentsInsertRuleGuard(contents);

            // Stamp stable section identity on the iframe body so DocumentViewer
            // can route TTS highlights by href instead of text fingerprint.
            const spineIndex = Number(contents.section?.index ?? contents.sectionIndex ?? -1);
            const spineSection = contents.section ?? (epubBook?.spine && spineIndex >= 0 ? epubBook.spine.get(spineIndex) : undefined);
            const href = String(spineSection?.href ?? contents.section?.href ?? "");
            if (contents.document?.body && spineIndex >= 0 && href) {
              contents.document.body.dataset.epubSpineIndex = String(spineIndex);
              contents.document.body.dataset.epubHref = href;
            }

            const imageDocument = contents.document as globalThis.Document | undefined;
            if (imageDocument?.body && !attachedImageDocuments.has(imageDocument)) {
              attachedImageDocuments.add(imageDocument);
              annotationMenuDetachers.push(attachEmbeddedImageViewer({
                root: imageDocument,
                genericLabel: () => genericImageLabelRef.current,
                open: (image) => onImageOpenRef.current?.(image),
                suppressReaderGestures: true,
              }));
            }

            // Install Plethora's theme layers FIRST so cleanup can never
            // leave the document naked: #epub-override-styles plus critical
            // inline styles on documentElement/body (applyContentOverrides).
            applyContentOverrides(contents);

            const publisher=epubUsesPublisherAppearance(contents,epubBook,settingsRef.current?.documents.epubSettings.appearance,
              themeRef.current?.material?.kind === "paper" && isEpubCoverSection(contents,renditionRef.current || epubBook));
            if(!publisher) {
            // Remove publisher stylesheets — but NEVER epub.js's own theme
            // layer ([id^="epubjs-inserted-css-"], e.g.
            // style#epubjs-inserted-css-default created by
            // Contents.addStylesheetRules via themes.default/select) nor
            // Plethora's override node. Not every non-Plethora <style> is
            // publisher-owned.
            const links = contents.document.querySelectorAll('link[rel="stylesheet"]');
            links.forEach((link: any) => {
              link.disabled = true;
              link.remove(); // Completely remove the stylesheet element
            });

            const styleTags = contents.document.querySelectorAll('style:not(#epub-override-styles):not(#plethora-embedded-image-viewer-styles):not([id^="epubjs-inserted-css-"]):not([data-study-decoration])');
            styleTags.forEach((tag: any) => {
              tag.remove();
            });

            // More targeted inline style cleanup - only fix specific problematic elements
            // instead of iterating through ALL elements
            const problematicTags = contents.document.querySelectorAll('div[style], p[style], span[style]');
            problematicTags.forEach((el: any) => {
              if (el.style && el.style.overflow) {
                // Preserve overflow for scrolling
                const overflow = el.style.overflow;
                el.style.overflow = overflow;
              }
            });

            // Plethora's theme layers were installed before the cleanup above
            // (applyContentOverrides is idempotent; one call per content
            // document is enough).

            // TEMPORARY diagnostics (fix-mobile-epub-theme-regression task 1.2).
            }
            wrapEpubTables(contents?.document);
            vimRuntimeListeners.forEach((listener) =>
              listener({ kind: "content", spineIndex: spineIndex >= 0 ? spineIndex : contents.section?.index }),
            );
            epubDiag("content hook", {
              spineIndex: contents.section?.index,
              override: !!contents.document.getElementById("epub-override-styles"),
              epubjsStyle: !!contents.document.getElementById("epubjs-inserted-css-default"),
              getContentsCount: (() => {
                try { return renditionInstance?.getContents?.()?.length ?? -1; } catch { return -1; }
              })(),
            });

            // Readiness: once the initial content document's critical
            // computed colors match the palette, the reader may become
            // visible. The `rendered` event is the fallback release.
            if (mounted && verifyContentThemed(contents)) {
              setInitialContentThemed(true);
            }

            // Passage extract-worthiness: register the rendered spine document
            // with the reader's passage adapter. Independent of selection V2 so
            // scoring works with either selection path. Geometry is projected
            // on demand; this registration starts no inference.
            const passageBridge = passageContentBridgeRef.current;
            if (passageBridge) {
              const classOffset = () => {
                const frame = contents.window?.frameElement as HTMLElement | null | undefined;
                if (!frame || typeof frame.getBoundingClientRect !== "function") return null;
                const frameRect = frame.getBoundingClientRect();
                return { x: frameRect.left, y: frameRect.top };
              };
              const detachPassage = passageBridge.register({
                doc: contents.document,
                win: contents.window,
                offset: classOffset,
                spineIndex: spineIndex >= 0 ? spineIndex : undefined,
                spineHref: href || undefined,
                buildSelectionContext: (range: Range) => {
                  try {
                    const cfi = contents.cfiFromRange?.(range);
                    if (!cfi) return null;
                    return { cfiRange: String(cfi) };
                  } catch {
                    return null;
                  }
                },
              });
              bridgeDetachersRef.current.add(detachPassage);
            }

            // Selection wiring (overhaul-reader-selection-ux):
            //  - V2 bridge present: register this content document with the
            //    controller. Selection activity drives selecting/settling in
            //    the machine; text+CFI are captured at settle. This listener
            //    then only maintains the local tap-zone guard — no parent
            //    notification per event, so handle drags cost nothing.
            //  - Legacy: notify the parent immediately (no settling) — the
            //    old contract the pre-V2 DocumentViewer gates on.
            const bridge = selectionInteractionBridgeRef.current;
            if (bridge) {
              const detach = bridge.register({
                doc: contents.document,
                win: contents.window,
                // Iframe-local → app-viewport transform (the context-menu
                // bridging pattern from the mouseover handler above).
                offset: () => {
                  const frame = contents.window?.frameElement as HTMLElement | null | undefined;
                  if (!frame || typeof frame.getBoundingClientRect !== "function") return null;
                  const frameRect = frame.getBoundingClientRect();
                  return { x: frameRect.left, y: frameRect.top };
                },
                buildSelectionContext: (range: Range) => {
                  try {
                    const cfi = contents.cfiFromRange?.(range);
                    const text = contents.window?.getSelection()?.toString().trim() ?? "";
                    if (!cfi) return null;
                    return {
                      type: "epub",
                      documentId: documentId ?? "",
                      cfiRange: String(cfi),
                      selectedText: text,
                    } satisfies EpubSelectionContext;
                  } catch {
                    return null;
                  }
                },
              });
              bridgeDetachersRef.current.add(detach);
            }
            const selectionHandler = () => {
              const selection = contents.window.getSelection();
              selectionActiveRef.current = Boolean(selection?.toString().trim());
              if (!bridge) handleSelectionChange(contents);
            };
            contents.document.addEventListener("selectionchange", selectionHandler);
            contents.document.addEventListener("mouseup", selectionHandler);
            contents.document.addEventListener("touchend", selectionHandler);

            // Vertical swipe paging inside the EPUB iframe.
            // Touches inside epub.js's iframe are isolated from the parent window,
            // so the queue's TikTok-style swipe handler can't see them. Handle
            // vertical swipes here instead: swipe up turns to the next page (like a
            // Kindle), swipe down to the previous page. When already on the last /
            // first page, dispatch "plethora-queue-swipe" so the parent
            // QueueScrollPage advances to the next/previous queue item — that's how
            // a long EPUB bridges into the queue without forcing the reader to
            // "scroll to the bottom" of the whole book.
            let epubTouchStartX = 0;
            let epubTouchStartY = 0;
            let epubTouchStartT = 0;
            let epubLongPressTimer: ReturnType<typeof setTimeout> | null = null;
            let epubLongPressTriggered = false;
            const EPUB_SWIPE_MIN_DIST = 45;
            const EPUB_SWIPE_MIN_VEL = 0.35;
            const dispatchQueueSwipe = (direction: "next" | "prev") => {
              try {
                contents.window.parent.dispatchEvent(
                  new CustomEvent("plethora-queue-swipe", { detail: { direction } })
                );
              } catch {
                /* parent unreachable (standalone reader) — ignore */
              }
            };
            bridgeDetachersRef.current.add(observeReaderInput(contents.document, interruptNavigation));
            contents.document.addEventListener("touchstart", (e: TouchEvent) => {
              if (e.touches.length !== 1) return;
              epubTouchStartX = e.touches[0].clientX;
              epubTouchStartY = e.touches[0].clientY;
              epubTouchStartT = Date.now();
              epubLongPressTriggered = false;
              if (epubLongPressTimer) clearTimeout(epubLongPressTimer);
              if (embedded && !(e.target as Element | null)?.closest("button, input, textarea, select, a")) {
                epubLongPressTimer = setTimeout(() => {
                  const selection = contents.window.getSelection();
                  if (selection && !selection.isCollapsed && selection.toString().trim()) return;
                  epubLongPressTriggered = true;
                  try {
                    contents.window.parent.dispatchEvent(new CustomEvent("plethora-queue-long-press"));
                  } catch {
                    /* parent unreachable — ignore */
                  }
                }, 550);
              }
            }, { passive: true });
            contents.document.addEventListener("touchmove", (e: TouchEvent) => {
              if (e.touches.length !== 1 || !epubLongPressTimer) return;
              const dx = e.touches[0].clientX - epubTouchStartX;
              const dy = e.touches[0].clientY - epubTouchStartY;
              if (Math.hypot(dx, dy) > 12) {
                clearTimeout(epubLongPressTimer);
                epubLongPressTimer = null;
              }
            }, { passive: true });
            contents.document.addEventListener("touchend", (e: TouchEvent) => {
              if (epubLongPressTimer) clearTimeout(epubLongPressTimer);
              epubLongPressTimer = null;
              if (epubLongPressTriggered) {
                epubLongPressTriggered = false;
                return;
              }
              // Continuous mode owns native vertical scrolling. Never turn a
              // chapter/page in response to the same scroll flick.
              if (!preferPaginated) return;
              const selection = contents.window.getSelection();
              if (selection && !selection.isCollapsed) return;
              if ((e.target as Element | null)?.closest("a, button, input, textarea, select")) return;
              if (e.changedTouches.length !== 1) return;
              const endX = e.changedTouches[0].clientX;
              const endY = e.changedTouches[0].clientY;
              const dx = endX - epubTouchStartX;
              const dy = endY - epubTouchStartY;
              const dt = Date.now() - epubTouchStartT;
              const adx = Math.abs(dx);
              const ady = Math.abs(dy);
              const vel = dt > 0 ? Math.hypot(dx, dy) / dt : 0;
              // Horizontal swipes are left to epub.js's own handling / selection.
              if (adx > ady) return;
              if (ady < EPUB_SWIPE_MIN_DIST && vel < EPUB_SWIPE_MIN_VEL) return;

              const r = renditionInstance;
              if (!r) return;
              // epub.js exposes atStart/atEnd on its Location object (set after each
              // navigation). currentLocation() returns only a DisplayedLocation slice,
              // so read the booleans off rendition.location instead. Guard heavily:
              // some builds surface them as methods, others as plain properties.
              const atEdge = (dir: "next" | "prev"): boolean => {
                try {
                  const loc = r.location;
                  const flag = dir === "next" ? loc?.atEnd : loc?.atStart;
                  return typeof flag === "function" ? !!flag() : Boolean(flag);
                } catch {
                  return false;
                }
              };
              try {
                if (dy < 0) {
                  // Swipe up → next page, or advance the queue at the last page.
                  if (!atEdge("next")) {
                    r.next();
                  } else {
                    dispatchQueueSwipe("next");
                  }
                } else if (dy > 0) {
                  // Swipe down → previous page, or previous queue item at first page.
                  if (!atEdge("prev")) {
                    r.prev();
                  } else {
                    dispatchQueueSwipe("prev");
                  }
                }
              } catch {
                /* ignore paging errors */
              }
            }, { passive: true });

            let hoveredEpubImg: HTMLImageElement | null = null;
            const dispatchEpubImageHover = (img: HTMLImageElement) => {
              const src = img.currentSrc || img.src || img.getAttribute("src") || "";
              if (!src) return;
              const rect = img.getBoundingClientRect();
              if (!rect.width || !rect.height) return;
              const iframe = (contents.window?.frameElement || viewerRef.current?.querySelector("iframe")) as HTMLIFrameElement | null;
              const iframeRect = iframe?.getBoundingClientRect();
              if (!iframeRect) return;
              hoveredEpubImg = img;
              window.dispatchEvent(
                new CustomEvent("image-hover", {
                  detail: {
                    src,
                    documentId,
                    sourceLabel: "EPUB figure",
                    rect: {
                      left: rect.left + iframeRect.left,
                      top: rect.top + iframeRect.top,
                      width: rect.width,
                      height: rect.height,
                    },
                  },
                })
              );
            };
            const clearEpubImageHover = () => {
              if (!hoveredEpubImg) return;
              hoveredEpubImg = null;
              window.dispatchEvent(new CustomEvent("image-leave"));
            };

            const handleEpubMouseOver = (e: globalThis.MouseEvent) => {
              const img = resolveHoveredImageElement(e.target, contents.document);
              if (img) dispatchEpubImageHover(img);
            };

            const handleEpubMouseOut = (e: globalThis.MouseEvent) => {
              const img = resolveHoveredImageElement(e.target, contents.document);
              if (img) {
                hoveredEpubImg = null;
                window.dispatchEvent(new CustomEvent("image-leave"));
              }
            };

            const handleNativePointerMove = (event: Event) => {
              const iframe = (contents.window?.frameElement || viewerRef.current?.querySelector("iframe")) as HTMLIFrameElement | null;
              if (!iframe || !isReaderActiveRef.current) {
                clearEpubImageHover();
                return;
              }
              const point = readNativeReaderPointerPoint(event, iframe);
              if (!point) return;
              if (!point.inside) {
                clearEpubImageHover();
                return;
              }
              const iframeRect = iframe.getBoundingClientRect();
              const target = contents.document.elementFromPoint?.(
                point.x - iframeRect.left,
                point.y - iframeRect.top,
              );
              const img = resolveHoveredImageElement(target ?? null, contents.document);
              if (img) {
                dispatchEpubImageHover(img);
              } else {
                clearEpubImageHover();
              }
            };

            contents.document.addEventListener("mouseover", handleEpubMouseOver);
            contents.document.addEventListener("mouseout", handleEpubMouseOut);
            window.addEventListener(NATIVE_READER_POINTER_MOVE_EVENT, handleNativePointerMove);
            annotationMenuDetachers.push(() => {
              contents.document.removeEventListener("mouseover", handleEpubMouseOver);
              contents.document.removeEventListener("mouseout", handleEpubMouseOut);
              window.removeEventListener(NATIVE_READER_POINTER_MOVE_EVENT, handleNativePointerMove);
              clearEpubImageHover();
            });

            // epub.js's debounced "selected" notification can lag behind
            // right-click. Read text and CFI from the same live range instead.
            const readMenuSelection = () => {
              const selection = contents.window.getSelection();
              const text = selection?.toString().trim();
              if (!selection || !text || !selection.rangeCount) return null;
              let context: EpubSelectionContext | null = null;
              try {
                const cfi = contents.cfiFromRange?.(selection.getRangeAt(0));
                if (cfi) context = {
                  type: "epub", documentId: documentId ?? "", cfiRange: String(cfi), selectedText: text,
                };
              } catch { /* Unanchored actions like Copy can still use the text. */ }
              return { text, context };
            };
            // WebViews can collapse the range during a secondary press.
            // Keep the pre-press range only for the current click and frame.
            let pendingMenuSelection: { x: number; y: number; at: number; selection: ReturnType<typeof readMenuSelection> } | null = null;
            const captureContextPress = (e: globalThis.MouseEvent) => {
              pendingMenuSelection = e.button === 2 ? {
                x: e.clientX, y: e.clientY, at: performance.now(), selection: readMenuSelection(),
              } : null;
            };
            const handleAnnotationContextMenu = (e: globalThis.MouseEvent) => {
              const press = pendingMenuSelection;
              pendingMenuSelection = null;
              const secondaryClick = isSecondaryContextMenuClick(e, Boolean(press));
              // Long-press uses the selection bar. A secondary click from a
              // mouse must still work when the viewport uses a mobile layout.
              if (isMobileRef.current && selectionInteractionBridgeRef.current && !secondaryClick) return;
              const iframe = (contents.window?.frameElement || viewerRef.current?.querySelector("iframe")) as HTMLIFrameElement | null;
              const openMenu = onContextMenuRef.current;
              if (!iframe || !openMenu || !isReaderActiveRef.current) return;
              const saved = secondaryClick && press && performance.now() - press.at < 1000 &&
                Math.abs(press.x - e.clientX) <= 2 && Math.abs(press.y - e.clientY) <= 2
                ? press.selection : null;
              const selected = saved ?? readMenuSelection();
              const annotations = selected ? [] : epubAnnotationTargetsAtPoint(
                persistedHighlightsRef.current,
                (cfi) => rendition.getRange(cfi), contents.document,
                e.clientX, e.clientY,
              );
              if (!selected && !annotations.length) return;
              e.preventDefault();
              e.stopImmediatePropagation();
              const iframeRect = iframe.getBoundingClientRect();
              openMenu({
                x: iframeRect.left + e.clientX,
                y: iframeRect.top + e.clientY,
                selectedText: selected?.text ?? "",
                selectionContext: selected?.context ?? null,
                annotations,
              });
            };
            // On Linux WebKit the app receives the event in the top document
            // because mouse events are suppressed in script-disabled frames.
            const handleNativeMenu = (event: Event) => {
              const iframe = contents.window?.frameElement as HTMLIFrameElement | null;
              const openMenu = onContextMenuRef.current;
              if (!iframe || !openMenu || !isReaderActiveRef.current) return;
              const point = readNativeEpubMenuPoint(event, iframe);
              if (!point) return;
              const selected = readMenuSelection();
              if (!selected) return;
              openMenu({ ...point, selectedText: selected.text, selectionContext: selected.context });
            };
            const handleNativeReadingKey = (event: Event) => {
              const digit = (event as CustomEvent<number>).detail;
              if (!Number.isInteger(digit) || digit < 1 || digit > 5 || !isReaderActiveRef.current) return;
              const frame = contents.window?.frameElement as HTMLIFrameElement | null;
              if (!frame || frame.ownerDocument.activeElement !== frame ||
                  contents.document.activeElement?.closest("input,textarea,select,[contenteditable]")) return;
              frame.dispatchEvent(new KeyboardEvent("keydown", {
                key: String(digit), code: `Digit${digit}`, altKey: true, bubbles: true, cancelable: true,
              }));
            };
            window.addEventListener(NATIVE_EPUB_READING_KEY_EVENT, handleNativeReadingKey);
            window.addEventListener(NATIVE_EPUB_MENU_EVENT, handleNativeMenu);
            contents.document.addEventListener("mousedown", captureContextPress, true);
            contents.document.addEventListener("contextmenu", handleAnnotationContextMenu, true);
            annotationMenuDetachers.push(() => {
              pendingMenuSelection = null;
              window.removeEventListener(NATIVE_EPUB_MENU_EVENT, handleNativeMenu);
              window.removeEventListener(NATIVE_EPUB_READING_KEY_EVENT, handleNativeReadingKey);
              contents.document.removeEventListener("mousedown", captureContextPress, true);
              contents.document.removeEventListener("contextmenu", handleAnnotationContextMenu, true);
            });

            const epubIframeEl = (contents.window?.frameElement || viewerRef.current?.querySelector("iframe")) as HTMLIFrameElement | null;
            annotationMenuDetachers.push(attachBreakoutToDocumentRef.current(contents.document, epubIframeEl));

            // Forward click events from EPUB iframe to parent window for overlay toggle
            contents.document.addEventListener("click", (e: MouseEvent) => {
              if ((e.target as HTMLElement).closest('a, button, input, select, textarea, .interactive')) {
                return;
              }
              const parentEvent = new MouseEvent("click", {
                bubbles: true,
                cancelable: true,
                view: window,
                clientX: e.clientX,
                clientY: e.clientY,
                screenX: e.screenX,
                screenY: e.screenY,
              });
              viewerRef.current?.dispatchEvent(parentEvent);
            });

            // Forward pointer movement from the EPUB iframe to the parent
            // window. Scroll Mode's overlay controls are driven by
            // parent-window mousemove; without this bridge they hid after the
            // idle timeout while the cursor was over the book and could only
            // be recovered from the non-iframe chrome (top bar, side rails,
            // edges) — moving the pointer to the bottom of the content did
            // nothing. In the standalone reader the parent is the same window
            // and nobody listens, so this is a harmless no-op there.
            try {
              attachIframePointerActivityForwarder(contents.document, contents.window.parent);
            } catch {
              /* parent unreachable — ignore */
            }

            const markReadingInteraction = () => window.dispatchEvent(new Event("reader-interaction"));
            for (const event of ["pointerdown", "wheel", "keydown", "touchstart"]) {
              contents.window.addEventListener(event, markReadingInteraction, { passive: true });
            }

            // Key events inside the EPUB iframe don't reliably reach the parent window.
            // Bind Cmd/Ctrl+K here so the command palette always opens while reading.
            contents.window.addEventListener("keydown", handleCommandPaletteHotkey, true);
            contents.window.addEventListener("keydown", handleExtractTextHotkey, true);
            contents.window.addEventListener("keydown", handlePriorityHotkey, true);
            const handleOverhaulIframeShortcuts = (e: KeyboardEvent) => {
              const mod = e.metaKey || e.ctrlKey;
              if (!mod || e.altKey) return;
              const lower = e.key.toLowerCase();
              const isDensity = !e.shiftKey && (e.key === "\\" || e.code === "Backslash");
              const isDockedQA = e.shiftKey && lower === "q";
              const isSocratic = !e.shiftKey && lower === "j";
              if (!isDensity && !isDockedQA && !isSocratic) return;
              const target = e.target as HTMLElement | null;
              if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
                return;
              }
              e.preventDefault();
              e.stopImmediatePropagation();
              window.dispatchEvent(
                new KeyboardEvent("keydown", {
                  key: e.key,
                  code: e.code,
                  ctrlKey: e.ctrlKey,
                  metaKey: e.metaKey,
                  shiftKey: e.shiftKey,
                  altKey: e.altKey,
                  bubbles: true,
                  cancelable: true,
                })
              );
            };
            contents.window.addEventListener("keydown", handleOverhaulIframeShortcuts, true);
            // Reserved interface-zoom chords must be claimed before the document
            // forwarders below. `rendered` can fire repeatedly for the same iframe
            // window, so the shared helper attaches at most once per window.
            attachInterfaceZoomToWindow(contents.window);
            attachMouseNavigationToWindow(contents.window);
            if (!(contents.window as Window & { __plethoraEpubWheelAttached?: boolean }).__plethoraEpubWheelAttached) {
              (contents.window as Window & { __plethoraEpubWheelAttached?: boolean }).__plethoraEpubWheelAttached = true;
              const handleIframeHorizontalWheel = createHorizontalWheelPageTurner({
                onPrev: () => handlePrevPageRef.current(),
                onNext: () => handleNextPageRef.current(),
                canConsumeNativeScroll: (event) => canElementScrollHorizontally(event.target, event.deltaX, contents.document?.documentElement),
              });
              contents.window.addEventListener("wheel", handleIframeHorizontalWheel, { passive: false });
            }
            contents.window.addEventListener("keydown", (e: KeyboardEvent) => {
              if (handleEPUBKeyDownRef.current) {
                handleEPUBKeyDownRef.current(e);
              }
            }, true);
            
            // Auto-focus the iframe window to enable immediate keyboard navigation.
            //
            // A delayed focus can scroll to a preloaded frame during a
            // guided jump or steal focus from controls outside the book.
            try {
              setTimeout(() => {
                if (!autoFocusContentRef.current || typeof document === "undefined") return;
                const active = document.activeElement as HTMLElement | null;
                if (
                  active &&
                  (active.tagName === "INPUT" ||
                    active.tagName === "TEXTAREA" ||
                    active.isContentEditable ||
                    active.closest('[data-reading-controls-dock], [role="menu"], [aria-haspopup="menu"][aria-expanded="true"]'))
                ) {
                  return;
                }
                contents.window.focus();
              }, 150);
            } catch { /* ignore */ }

            if (contents.window) {
              onIframeWindowReadyRef.current?.(contents.window);
            }
          });

          rendition.on("rendered", (_section: any, view: any) => {
            if (view?.contents) {
              applyContentOverrides(view.contents);
              if (!verifyContentThemed(view.contents)) {
                applyContentOverrides(view.contents);
              }
            }
            // The initial section has been rendered: the content hook has run
            // by construction (epub.js fires it before `rendered`), so the
            // reader is allowed to become visible. Fallback release for the
            // readiness gate — never a timeout.
            if (mounted) setInitialContentThemed(true);
            vimRuntimeListeners.forEach((listener) =>
              listener({ kind: "geometry", spineIndex: _section?.index }),
            );
            epubDiag("rendered", { spineIndex: _section?.index });
          });

          rendition.themes.register("default", {});
          // Apply the theme to the CONCRETE rendition instance before the
          // first display — the React state has not been committed yet, so a
          // state-gated call would be a no-op here.
          applyRenditionTheme(rendition);

          initialRestoreComplete = false;
          // Display the book at saved position or start
          const initialTicket = owner.ticket;
          const savedPosition = await loadReadingPositionRef.current();
          if (!mounted) return true;
          if (owner.owns(initialTicket) && owner.canRestore) {
            const startIdx = metadataRef.current?.chunkStartSpineIndex;

            let displayTarget: any = null;
            if (initialCfiRef.current) {
              displayTarget = initialCfiRef.current;
            } else if (savedPosition) {
              displayTarget = savedPosition;
            } else if (startIdx !== undefined) {
              const spine = epubBook.spine;
              if (spine) {
                const item = spine.get(startIdx);
                if (item) {
                  displayTarget = (item as any).cfi || item.href;
                }
              }
            }

            if (displayTarget) {
              lastDisplayedCfiRef.current = displayTarget;
              await rendition.display(displayTarget);
            } else {
              await rendition.display();
            }
          }
          initialRestoreComplete = true;
          if (onContextTextChangeRef.current || onSpeechSectionsChangeRef.current) {
            // Extract text from current chapter only (not entire book).
            // NOTE: in epub.js continuous-scrolled mode, `relocated` fires on
            // every section boundary crossed during scrolling, and this reads
            // body.textContent of ALL mounted iframes (continuous manager keeps
            // several sections live) — doing that per-relocate during a long
            // scroll is a big main-thread cost (measured ~17-21% JS during epub
            // scroll). Debounce so it runs once after scrolling settles, not on
            // every section transition.
            let chapterTextTimer: ReturnType<typeof setTimeout> | null = null;
            const DEBOUNCE_MS = 350;
            const extractCurrentChapterText = () => {
              try {
                const contents = rendition?.getContents?.() as unknown as any[] | undefined;
                if (contents && contents.length > 0) {
                  const sectionTexts = contents.map((content: any) =>
                    content?.document?.body?.textContent?.trim(),
                  );
                  const text = sectionTexts.filter(Boolean).join("\n\n");
                  if (text && mounted) {
                    onContextTextChangeRef.current?.(text);
                  }
                  // Section-structured variant for the anchored speech index:
                  // each mounted spine item owns its text and word offsets.
                  if (onSpeechSectionsChangeRef.current && mounted) {
                    const sections = contents.flatMap((content, i) => {
                      const body = content?.document?.body;
                      if (!body) return [];
                      const spineIndex = Number(body.dataset.epubSpineIndex ?? content.sectionIndex ?? i);
                      const href = body.dataset.epubHref ?? content.section?.href ?? "";
                      return [buildEpubSpeechSection(body, spineIndex, href)];
                    });
                    onSpeechSectionsChangeRef.current(sections.filter((section) => section.input.text));
                  }
                }
              } catch (err) {
                console.warn("EPUBViewer: Failed to extract current chapter text:", err);
              }
            };

            const scheduleExtract = () => {
              if (chapterTextTimer) clearTimeout(chapterTextTimer);
              chapterTextTimer = setTimeout(extractCurrentChapterText, DEBOUNCE_MS);
            };

            // Initial extraction (debounced so initial render work settles first).
            scheduleExtract();

            rendition.on("relocated", scheduleExtract);
            rendition.on("destroy", () => {
              if (chapterTextTimer) clearTimeout(chapterTextTimer);
            });
          }

          // The mounted-content callback above is deliberately lightweight and
          // only serves TTS/context consumers. Audiobook alignment needs a
          // stable reference for the whole book; continuous rendition only
          // keeps a window of spine items mounted, so load every linear spine
          // section once in reading order and publish it separately.
          if (onAllSpeechSectionsChangeRef.current) {
            void (async () => {
              const sections: Array<{ spineIndex: number; href: string; text: string }> = [];
              for (const section of spineItems) {
                if (!mounted) return;
                if (section?.linear === false) continue;
                try {
                  await section.load(epubBook.load.bind(epubBook));
                  const text = String(
                    section.document?.body?.textContent ??
                    section.document?.documentElement?.textContent ??
                    "",
                  ).trim();
                  if (text) {
                    sections.push({
                      spineIndex: Number.isFinite(section.index) ? section.index : sections.length,
                      href: String(section.href ?? ""),
                      text,
                    });
                  }
                } catch (err) {
                  console.warn("EPUBViewer: Failed to extract EPUB spine section:", err);
                }
              }
              if (mounted) onAllSpeechSectionsChangeRef.current?.(sections);
            })();
          }

          // display() completes after the manager has loaded and laid out the
          // section. No delayed resize is allowed to reclaim initial ownership.
          initialDisplayCompleteRef.current = true;
          owner.settle(initialTicket);

          if (!mounted) return true;

          // Restore cached locations synchronously when available, or defer
          // generation until idle after initial paint so we never scan every
          // chapter during document open.
          const locationChunkSize = isMobile ? 800 : 1200;
          const locationsCacheKey = documentId
            ? `epub-locations:${documentId}:${locationChunkSize}`
            : null;
          let restoredFromCache = false;
          if (locationsCacheKey && typeof epubBook.locations?.load === "function") {
            try {
              const cachedLocations = localStorage.getItem(locationsCacheKey);
              if (cachedLocations) {
                epubBook.locations.load(cachedLocations);
                restoredFromCache = true;
              }
            } catch {
              // Ignore corrupted cache and regenerate in idle time.
            }
          }

          if (!restoredFromCache && typeof epubBook.locations?.generate === "function") {
            const startLocationsGeneration = () => {
              locationsScheduleCancel = null;
              if (!mounted) return;
              locationsSettled = false;
              void epubBook.locations.generate(locationChunkSize).then(
                () => {
                  locationsSettled = true;
                  if (locationsCacheKey && typeof epubBook.locations?.save === "function") {
                    try {
                      const serialized = epubBook.locations.save();
                      if (typeof serialized === "string" && serialized.length > 0) {
                        localStorage.setItem(locationsCacheKey, serialized);
                      }
                    } catch {
                      // Evict older epub-locations entries on quota overflow and retry once.
                      try {
                        for (let i = localStorage.length - 1; i >= 0; i--) {
                          const k = localStorage.key(i);
                          if (k && k.startsWith("epub-locations:") && k !== locationsCacheKey) {
                            localStorage.removeItem(k);
                          }
                        }
                        const serialized = epubBook.locations.save();
                        if (typeof serialized === "string" && serialized.length > 0) {
                          localStorage.setItem(locationsCacheKey, serialized);
                        }
                      } catch {
                        // Ignore storage quota errors
                      }
                    }
                  }
                  if (destroyBookWhenLocationsSettled) destroyBookInstance();
                },
                (err: unknown) => {
                  locationsSettled = true;
                  if (destroyBookWhenLocationsSettled) destroyBookInstance();
                  console.warn("EPUBViewer: Failed to generate locations:", err);
                },
              );
            };

            const ric = (window as any).requestIdleCallback as
              | ((cb: () => void, opts?: { timeout: number }) => number)
              | undefined;
            const cic = (window as any).cancelIdleCallback as ((id: number) => void) | undefined;
            if (typeof ric === "function" && typeof cic === "function") {
              const idleId = ric(startLocationsGeneration, { timeout: 2000 });
              locationsScheduleCancel = () => cic(idleId);
            } else {
              const timerId = window.setTimeout(startLocationsGeneration, 1200);
              locationsScheduleCancel = () => window.clearTimeout(timerId);
            }
          }

          const updateProgress = (location: any) => {
            if (!location || !location.start || !epubBook.locations) return;
            try {
              const percent = epubBook.locations.percentageFromCfi(location.start.cfi);
              if (typeof percent === "number" && !Number.isNaN(percent)) {
                const rounded = Math.round(percent * 100);
                setProgressPercent(rounded);
                onProgressChangeRef.current?.(rounded);
              }
            } catch {
              // Ignore progress calculation errors
            }
          };

          const resolveChapterLabel = (href: string | undefined) => {
            if (!href) return "";
            const searchToc = (items: any[]): string | null => {
              for (const item of items) {
                if (item.href === href || item.href?.endsWith?.(href)) {
                  return item.label;
                }
                if (item.subitems) {
                  const found = searchToc(item.subitems);
                  if (found) return found;
                }
              }
              return null;
            };
            return searchToc(tocRef.current) || "";
          };

          // Save position when location changes (debounced)
          const debouncedSavePosition = () => {
            if (savePositionTimer) {
              clearTimeout(savePositionTimer);
            }
            savePositionTimer = setTimeout(() => {
              try {
                const currentLocation = rendition.currentLocation() as any;
                if (currentLocation && currentLocation.start && mounted) {
                  saveReadingPositionRef.current(currentLocation.start.cfi);
                }
              } catch { /* ignore */ }
            }, 1000); // Save 1 second after last movement
          };

          // Track location changes to save reading position
          // The UI bits (progress %, chapter label) are debounced: in epub.js
          // continuous-scrolled mode, `relocated` fires on every section
          // boundary crossed during a scroll, and each setState here would
          // trigger a React re-render mid-scroll (measured as a chunk of the
          // ~17-21% main-thread cost during epub scrolling). Only the spine
          // boundary guard + position save run immediately.
          let uiUpdateTimer: ReturnType<typeof setTimeout> | null = null;
          rendition.on("relocated", (location: any) => {
            if (!mounted) return;
            vimRuntimeListeners.forEach((listener) => listener({ kind: "geometry", spineIndex: location.start?.index }));

            // V2 (overhaul-reader-selection-ux): a chapter/page turn ends the
            // current reading context — dismiss anchored selection UI, abort
            // in-flight ops, and clear stale CFI refs so nothing re-surfaces
            // over the new page.
            try {
              selectionInteractionBridgeRef.current?.invalidate("epub-relocated");
              passageContentBridgeRef.current?.invalidate?.("epub-relocated");
              lastEpubSelectionContextRef.current = null;
            } catch { /* bridge teardown race — ignore */ }

            // Enforce spine boundaries (must be immediate — correctness)
            const currentSpineIndex = location.start?.index;
            if (typeof currentSpineIndex === 'number') {
              const startIdx = metadataRef.current?.chunkStartSpineIndex;
              const endIdx = metadataRef.current?.chunkEndSpineIndex;

              if (startIdx !== undefined && currentSpineIndex < startIdx) {
                const spine = epubBook.spine || (bookInstance ? bookInstance.spine : null);
                if (spine) {
                  const item = spine.get(startIdx);
                  if (item) {
                    rendition.display(item.cfi || item.href);
                    return;
                  }
                }
              }

              if (endIdx !== undefined && currentSpineIndex > endIdx) {
                const spine = epubBook.spine || (bookInstance ? bookInstance.spine : null);
                if (spine) {
                  const item = spine.get(endIdx);
                  if (item) {
                    rendition.display(item.cfi || item.href);
                    return;
                  }
                }
              }
            }

            if (initialRestoreComplete) {
              debouncedSavePosition();
            }

            // Debounce the UI updates so a long scroll doesn't re-render the
            // reader chrome on every section transition.
            if (uiUpdateTimer) clearTimeout(uiUpdateTimer);
            uiUpdateTimer = setTimeout(() => {
              if (!mounted) return;
              try { updateProgress(location); } catch { /* ignore */ }
              const chapter = resolveChapterLabel(location.start?.href || location.start?.page);
              if (chapter) {
                setCurrentChapter(chapter);
              }
              // Rebuild sync map when chapter changes
              const href = location.start?.href;
              if (href && href !== syncCurrentChapterRef.current && syncSegmentsRef.current.length > 0) {
                syncCurrentChapterRef.current = href;
                syncMapRef.current = new Map();
                setTimeout(() => buildSyncMapRef.current(), 300);
              }
            }, 250);
          });

          // Enable text selection
          rendition.on("selected", (cfiRange: any, contents: any) => {
            const selection = contents.window.getSelection();
            if (selection && selection.toString()) {
              selectionActiveRef.current = true;
              const ctx: EpubSelectionContext = {
                type: "epub",
                documentId: documentId ?? "",
                cfiRange: String(cfiRange),
                selectedText: selection.toString(),
              };
              lastEpubSelectionContextRef.current = ctx;
              onSelectionChangeRef.current?.(selection.toString(), ctx);
            }
          });

          rendition.on("destroy", () => {
            vimRuntimeListeners.forEach((listener) => listener({ kind: "destroyed" }));
            vimRuntimeListeners.clear();
            onVimRuntimeChange?.(null);
          });
          rendition.on("rendered", (section: any) => vimRuntimeListeners.forEach((listener) => listener({ kind: "geometry", spineIndex: section?.index })));
          rendition.on("resized", () => vimRuntimeListeners.forEach((listener) => listener({ kind: "geometry" })));

          return true;
        };

        await initializeRendition();
      } catch (err) {
        if (!mounted) return;
        console.error("EPUBViewer: Error loading EPUB:", err);
        setError(err instanceof Error ? err.message : "Failed to load EPUB");
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    loadEPUB();

    return () => {
      mounted = false;
      locationsScheduleCancel?.();
      locationsScheduleCancel = null;
      for (const detach of annotationMenuDetachers) detach();
      // V2: book close ends the reading context — detach iframe bridges and
      // invalidate (aborts in-flight selection actions, clears stale CFI refs).
      for (const detach of bridgeDetachersRef.current) {
        try { detach(); } catch { /* already torn down */ }
      }
      bridgeDetachersRef.current = new Set();
      try { selectionInteractionBridgeRef.current?.invalidate("epub-closed"); } catch { /* ignore */ }
      try { passageContentBridgeRef.current?.invalidate?.("epub-closed"); } catch { /* ignore */ }
      if (savePositionTimer) {
        clearTimeout(savePositionTimer);
      }
      if (renditionInstance) {
        try {
          if (initialRestoreComplete) {
            const location = renditionInstance.currentLocation?.();
            const cfi = location?.start?.cfi;
            if (cfi) {
              void saveReadingPositionRef.current(cfi);
            }
          }
        } catch { /* ignore */ }
        // Stop the rendition's internal task queue BEFORE destroying it.
        // epubjs schedules `_display` / navigation jobs on requestAnimationFrame
        // and rendition.destroy() leaves that queue running (its `q.clear()` is
        // commented out upstream). A job that fires after the book's Locations
        // were torn down reads `this._locations.length` against undefined — the
        // "undefined is not an object (evaluating 'this._locations.length')"
        // crash seen when leaving an EPUB mid-render. Dropping pending jobs
        // here makes teardown safe regardless of in-flight display work.
        try { renditionInstance.q?.stop?.(); } catch { /* ignore */ }
        try { renditionInstance.destroy(); } catch { /* ignore */ }
      }
      onVimRuntimeChange?.(null);
      if (bookInstance) {
        // Defer destruction until both `ready` and background location
        // generation have settled — destroying mid-flight nulls epubjs internals
        // and trips "concat" TypeErrors inside the epub-vendor chunk.
        if (bookReadySettled && locationsSettled) {
          destroyBookInstance();
        } else {
          destroyBookWhenReady = true;
          if (!locationsSettled) destroyBookWhenLocationsSettled = true;
        }
      }
    };
    // Note: onLoad, onContextTextChange, onSelectionChange, and onProgressChange are
    // intentionally excluded from deps - they use refs to avoid destroying and
    // recreating the EPUB book when parent callbacks change.
  }, [fileData, fileUrl, documentId, containerHasSize]);

  const lastDisplayedCfiRef = useRef<string | null>(null);

  useEffect(() => {
    if (rendition && initialCfi && navigationOwnerRef.current.canRestore && initialCfi !== lastDisplayedCfiRef.current) {
      lastDisplayedCfiRef.current = initialCfi;
      rendition.display(initialCfi);
    }
  }, [rendition, initialCfi]);

  // Re-apply styles when settings or theme change
  useEffect(() => {
    applyRenditionTheme();
  }, [applyRenditionTheme, epubSettings.fontFamily, epubSettings.fontSize, epubSettings.lineHeight, epubSettings.appearance, theme, appearance, settings.appearance?.fontFamily]);

  const removeSearchAnnotations = useCallback((cfis: string[]) => {
    if (!rendition || cfis.length === 0) return;
    for (const cfi of cfis) {
      try {
        rendition.annotations?.remove?.(cfi, "highlight");
      } catch {
        // ignore
      }
    }
  }, [rendition]);

  const reportLiveSearchResults = useCallback((query: string, results: string[], requestedIndex?: number | null) => {
    const total = results.length;
    const activeIndex = total === 0
      ? -1
      : typeof requestedIndex === "number" && Number.isFinite(requestedIndex)
        ? ((Math.trunc(requestedIndex) % total) + total) % total
        : 0;

    onSearchResultsChangeRef.current?.({
      query,
      total,
      activeIndex,
      activeCfi: total > 0 ? results[activeIndex] : null,
    });
  }, []);

  const searchVisibleContents = useCallback((query: string): string[] => {
    if (!rendition || !query.trim()) return [];

    const escapedQuery = escapeRegex(query.trim());
    // Match the full phrase, allowing flexible whitespace between words
    const flexibleRegex = escapedQuery.replace(/\\\s+/g, "\\s+");
    const regex = new RegExp(flexibleRegex, "gi");
    const cfis: string[] = [];
    const seen = new Set<string>();

    try {
      const contentsList = rendition.getContents?.() ?? [];
      for (const contents of contentsList) {
        const doc = contents?.document as globalThis.Document | undefined;
        const body = doc?.body;
        if (!body) continue;

        const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode as Text;
          const value = node.nodeValue ?? "";
          if (!value.trim()) continue;

          let match: RegExpExecArray | null;
          regex.lastIndex = 0;
          while ((match = regex.exec(value)) !== null) {
            try {
              const range = doc.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              const cfi = contents.cfiFromRange?.(range);
              range.detach?.();
              if (cfi && !seen.has(cfi)) {
                seen.add(cfi);
                cfis.push(String(cfi));
              }
            } catch {
              // ignore individual range failures
            }

            if (match[0].length === 0) {
              regex.lastIndex += 1;
            }
          }
        }
      }
    } catch (error) {
      console.warn("EPUBViewer: visible-content search failed:", error);
    }

    return cfis;
  }, [rendition]);

  const renderLiveSearchHighlights = useCallback(async (
    results: string[],
    requestedIndex?: number | null,
    options?: { navigate?: boolean }
  ) => {
    if (!rendition) return;

    removeSearchAnnotations(liveSearchHighlightsRef.current);
    liveSearchHighlightsRef.current = [];
    activeLiveSearchCfiRef.current = null;

    if (results.length === 0) {
      reportLiveSearchResults(searchQuery?.trim() ?? "", [], requestedIndex);
      return;
    }

    const activeIndex = typeof requestedIndex === "number" && Number.isFinite(requestedIndex)
      ? ((Math.trunc(requestedIndex) % results.length) + results.length) % results.length
      : 0;
    const activeCfi = results[activeIndex] ?? null;

    for (let i = 0; i < results.length; i++) {
      const cfi = results[i];
      const className = i === activeIndex ? "epub-search-highlight-active" : "epub-search-highlight";
      try {
        rendition.annotations?.highlight?.(cfi, {}, undefined, className);
        liveSearchHighlightsRef.current.push(cfi);
      } catch {
        // ignore
      }
    }

    activeLiveSearchCfiRef.current = activeCfi;

    if (activeCfi && options?.navigate !== false) {
      try {
        await rendition.display(activeCfi);
      } catch {
        // ignore
      }
    }

    reportLiveSearchResults(searchQuery?.trim() ?? "", results, activeIndex);
  }, [removeSearchAnnotations, rendition, reportLiveSearchResults, searchQuery]);

  /**
   * Full-book passage search. epubjs has no `Book.search` in the bundled
   * version (only per-section exact `Section.search`), so a citation jump used
   * to fall through to the visible-content search — which only scans the
   * currently displayed section — and landed on the book's title page when the
   * passage was in another chapter. Load each linear spine section and match
   * with a tolerant phrase regex (flexible whitespace + typographic
   * punctuation), stopping at the first section that matches (spine order =
   * reading order).
   */
  const searchEntireBook = useCallback(
    async (query: string): Promise<string[]> => {
      if (!book || !query.trim()) return [];
      const spine = book.spine as { each?: (fn: (s: any) => void) => void; spineItems?: any[] } | undefined;
      const sections: any[] = [];
      if (spine?.each) {
        spine.each((section: any) => sections.push(section));
      } else if (Array.isArray(spine?.spineItems)) {
        sections.push(...spine.spineItems);
      }
      if (sections.length === 0) return [];

      const regex = tolerantPhraseRegex(query);
      const cfis: string[] = [];
      for (const section of sections) {
        if (section?.linear === false) continue;
        try {
          await section.load(book.load.bind(book));
        } catch {
          continue;
        }
        cfis.push(...collectSectionCfiMatches(section, regex));
        if (cfis.length > 0) break;
      }
      return cfis;
    },
    [book]
  );

  const applySearchHighlights = useCallback(async () => {
    if (!highlightQuery || !highlightQuery.trim()) return;
    if (!rendition || !book) return;

    const navigationTicket = navigationOwnerRef.current.ticket;
    try {
      for (const cfi of activeSearchHighlightsRef.current) {
        rendition.annotations?.remove?.(cfi, "highlight");
      }
    } catch {
      // ignore
    }
    activeSearchHighlightsRef.current = [];

    const query = highlightQuery.trim();
    let results: any[] = [];
    try {
      if (typeof (book as any).search === "function") {
        results = await (book as any).search(query);
      }
    } catch (error) {
      console.warn("EPUBViewer: book.search failed:", error);
      results = [];
    }

    const indexedResults = (results || [])
      .map((result: any) => ({
        cfi: result?.cfi ? String(result.cfi) : "",
        excerpt: typeof result?.excerpt === "string" ? result.excerpt : "",
        text: typeof result?.text === "string" ? result.text : "",
      }))
      .filter((result) => result.cfi)
      .slice(0, 30);

    let cfis = indexedResults
      .map((r) => r.cfi)
      .filter(Boolean)
      .map((cfi: any) => String(cfi));

    // Fall back to a tolerant full-book search when book.search (or its
    // absence — epubjs ships no Book.search) finds nothing: the passage can be
    // in any chapter, and only scanning the visible section left the viewer on
    // the title page.
    if (cfis.length === 0) {
      try {
        cfis = await searchEntireBook(query);
      } catch (error) {
        console.warn("EPUBViewer: full-book search failed:", error);
        cfis = [];
      }
    }

    // Last resort: search the currently visible content only.
    if (cfis.length === 0) {
      cfis = searchVisibleContents(query);
    }

    if (cfis.length > 0) {
      const targetIndex =
        indexedResults.length > 0
          ? chooseSearchResultIndex(indexedResults, initialSearchMatchIndex, initialSearchTextQuote)
          : typeof initialSearchMatchIndex === "number" && Number.isFinite(initialSearchMatchIndex)
            ? ((Math.trunc(initialSearchMatchIndex) % cfis.length) + cfis.length) % cfis.length
            : 0;
      const targetCfi = cfis[targetIndex] ?? cfis[0];

      if (!initialCfi && targetCfi && navigationOwnerRef.current.owns(navigationTicket)) {
        try {
          await rendition.display(targetCfi);
        } catch {
          // ignore
        }
      }

      for (let i = 0; i < cfis.length; i++) {
        const cfi = cfis[i];
        try {
          rendition.annotations?.highlight?.(
            cfi,
            {},
            undefined,
            i === targetIndex ? "epub-search-highlight-active" : "epub-search-highlight"
          );
          activeSearchHighlightsRef.current.push(cfi);
        } catch {
          // ignore
        }
      }
    }
  }, [book, highlightQuery, initialCfi, initialSearchMatchIndex, initialSearchTextQuote, rendition, searchEntireBook, searchVisibleContents]);

  useEffect(() => {
    let cancelled = false;
    // Full-book passage searches can load many sections; give them room to
    // finish before declaring the jump failed.
    const timeout = setTimeout(() => {
      if (cancelled) return;
      console.warn("EPUBViewer: applySearchHighlights timed out, skipping exact navigation");
    }, 15000);
    applySearchHighlights().finally(() => {
      clearTimeout(timeout);
    });
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      try {
        for (const cfi of activeSearchHighlightsRef.current) {
          rendition?.annotations?.remove?.(cfi, "highlight");
        }
      } catch {
        // ignore
      }
      activeSearchHighlightsRef.current = [];
    };
  }, [applySearchHighlights, rendition]);

  useEffect(() => {
    if (!rendition || !book) return;

    const trimmedQuery = searchQuery?.trim() ?? "";
    const searchVersion = ++liveSearchVersionRef.current;

    if (!trimmedQuery) {
      liveSearchResultsRef.current = [];
      activeLiveSearchCfiRef.current = null;
      removeSearchAnnotations(liveSearchHighlightsRef.current);
      liveSearchHighlightsRef.current = [];
      reportLiveSearchResults("", [], null);
      return;
    }

    // Debounce: only run the heavy search after user stops typing
    const debounceTimer = setTimeout(async () => {
      let results: any[] = [];
      let visibleCfis: string[] = [];
      try {
        if (typeof (book as any).search === "function") {
          results = await (book as any).search(trimmedQuery);
        }
      } catch (error) {
        console.warn("EPUBViewer: live search failed:", error);
        results = [];
      }

      visibleCfis = searchVisibleContents(trimmedQuery);

      if (liveSearchVersionRef.current !== searchVersion) {
        return;
      }

      const indexedResults = (results || [])
        .map((result: any) => ({
          cfi: result?.cfi ?? result?.cfiRange,
          excerpt: result?.excerpt,
          text: result?.text,
          chapter: result?.chapter,
          href: result?.href,
        }))
        .filter((result) => result.cfi)
        .map((result) => ({ ...result, cfi: String(result.cfi) }));
      const indexedCfis = indexedResults.map((result) => result.cfi);
      const cfis = Array.from(new Set([
        ...indexedCfis,
        ...visibleCfis,
      ]));

      liveSearchResultsRef.current = cfis;
      const targetIndex =
        indexedResults.length > 0
          ? chooseSearchResultIndex(indexedResults, searchMatchIndex, initialSearchTextQuote)
          : searchMatchIndex;

      await renderLiveSearchHighlights(cfis, targetIndex, {
        navigate: cfis.length > 0,
      });
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [book, initialSearchTextQuote, rendition, removeSearchAnnotations, renderLiveSearchHighlights, reportLiveSearchResults, searchMatchIndex, searchQuery, searchVisibleContents]);

  useEffect(() => {
    if (!rendition) return;
    if (!(searchQuery?.trim())) return;
    if (liveSearchResultsRef.current.length === 0) return;

    void renderLiveSearchHighlights(liveSearchResultsRef.current, searchMatchIndex, {
      navigate: true,
    });
  }, [rendition, renderLiveSearchHighlights, searchMatchIndex, searchQuery]);

  useEffect(() => {
    if (!rendition) return;

    try {
      for (const cfi of activePersistedHighlightsRef.current) {
        rendition.annotations?.remove?.(cfi, "highlight");
      }
    } catch {
      // ignore
    }
    activePersistedHighlightsRef.current = [];

    for (const highlight of persistedHighlights) {
      try {
        // epub.js renders highlights as SVG <rect> elements, not DOM spans.
        // The color must be passed as the SVG `fill` attribute (a CSS
        // `background-color` here is a no-op on SVG, which is why every color
        // previously collapsed to epub.js's default `fill="yellow"`).
        // Override fill-opacity to 1 so the rgba's own alpha is the only
        // alpha applied (epub.js defaults fill-opacity to 0.3, which would
        // multiply with the rgba alpha and wash the colors out).
        rendition.annotations?.highlight?.(
          highlight.cfiRange,
          highlight.annotation ? { annotation: highlight.annotation } : {},
          undefined,
          "epub-persisted-highlight",
          {
            fill: normalizeHighlightColor(highlight.color),
            "fill-opacity": "1",
          }
        );
        activePersistedHighlightsRef.current.push(highlight.cfiRange);
      } catch (error) {
        console.warn("EPUBViewer: Failed to render persisted highlight", error);
      }
    }

    return () => {
      try {
        for (const cfi of activePersistedHighlightsRef.current) {
          rendition.annotations?.remove?.(cfi, "highlight");
        }
      } catch {
        // ignore
      }
      activePersistedHighlightsRef.current = [];
    };
  }, [persistedHighlights, removeSearchAnnotations, rendition]);

  useEffect(() => {
    return () => {
      removeSearchAnnotations(liveSearchHighlightsRef.current);
      liveSearchHighlightsRef.current = [];
      liveSearchResultsRef.current = [];
      activeLiveSearchCfiRef.current = null;
    };
  }, [removeSearchAnnotations]);

  const handlePrevPage = () => {
    if (rendition) {
      const startIdx = metadata?.chunkStartSpineIndex;
      if (startIdx !== undefined) {
        const location = rendition.currentLocation() as any;
        const currentSpineIndex = location?.start?.index;
        if (typeof currentSpineIndex === 'number' && currentSpineIndex <= startIdx) {
          return;
        }
      }
      rendition.prev();
    }
  };

  const handleNextPage = () => {
    if (rendition) {
      const endIdx = metadata?.chunkEndSpineIndex;
      if (endIdx !== undefined) {
        const location = rendition.currentLocation() as any;
        const currentSpineIndex = location?.start?.index;
        if (typeof currentSpineIndex === 'number' && currentSpineIndex >= endIdx) {
          return;
        }
      }
      rendition.next();
    }
  };

  useEffect(() => {
    if (!embedded || !isReaderActive) return;
    const previousPage = () => handlePrevPage();
    const nextPage = () => handleNextPage();
    window.addEventListener("plethora-epub-previous-page", previousPage);
    window.addEventListener("plethora-epub-next-page", nextPage);
    return () => {
      window.removeEventListener("plethora-epub-previous-page", previousPage);
      window.removeEventListener("plethora-epub-next-page", nextPage);
    };
  }, [embedded, rendition, metadata, isReaderActive]);

  // Watch for TTS chapter advance signal
  const chapterSignalRef = useRef(advanceChapterSignal);
  useEffect(() => {
    if (advanceChapterSignal !== undefined && advanceChapterSignal !== chapterSignalRef.current) {
      chapterSignalRef.current = advanceChapterSignal;
      handleNextPage();
    }
  }, [advanceChapterSignal]);

  const buildSyncMapForChapter = useCallback(() => {
    if (!rendition || syncSegmentsRef.current.length === 0) return;

    const contentsList = rendition.getContents?.() ?? [];
    if (contentsList.length === 0) return;

    for (const contents of contentsList) {
      const map = buildSegmentCfiMap(contents, syncSegmentsRef.current);
      if (map.size > 0) {
        syncMapRef.current = map;
        onSyncStateChange?.({
          status: "ready",
          mappedCount: map.size,
          totalSegments: syncSegmentsRef.current.length,
        });
        return;
      }
    }

    onSyncStateChange?.({
      status: "error",
      mappedCount: 0,
      totalSegments: syncSegmentsRef.current.length,
    });
  }, [rendition, onSyncStateChange]);

  // Ref so the relocated handler can call the latest version
  const buildSyncMapRef = useRef(buildSyncMapForChapter);
  buildSyncMapRef.current = buildSyncMapForChapter;

  // Keep syncSegments ref up to date
  useEffect(() => {
    syncSegmentsRef.current = syncSegments ?? [];
    syncMapRef.current = new Map();
    syncCurrentChapterRef.current = null;
    if (syncSegments && syncSegments.length > 0) {
      onSyncStateChange?.({ status: "building", mappedCount: 0, totalSegments: syncSegments.length });
      const timer = setTimeout(() => buildSyncMapRef.current(), 300);
      return () => clearTimeout(timer);
    } else {
      onSyncStateChange?.({ status: "idle", mappedCount: 0, totalSegments: 0 });
    }
  }, [syncSegments, buildSyncMapForChapter, onSyncStateChange]);

  // Audiobook sync: highlight active segment
  const lastSyncSegmentIdxRef = useRef<number | null>(null);
  const syncJumpSignalRef = useRef(syncJumpSignal);
  useEffect(() => {
    // syncJumpSignal forces re-highlight of current segment
    if (syncJumpSignal !== undefined && syncJumpSignal !== syncJumpSignalRef.current) {
      syncJumpSignalRef.current = syncJumpSignal;
      lastSyncSegmentIdxRef.current = null; // force re-process
    }
  }, [syncJumpSignal]);

  useEffect(() => {
    if (!rendition || !syncSegments || syncSegments.length === 0) return;
    if (syncCurrentTime === undefined || syncCurrentTime === null) return;
    if (syncMapRef.current.size === 0) return;

    const active = findActiveSegment(syncSegments, syncCurrentTime);
    if (!active || active.index === lastSyncSegmentIdxRef.current) return;

    const cfi = syncMapRef.current.get(active.index);
    if (!cfi) return;

    lastSyncSegmentIdxRef.current = active.index;

    if (activeSyncHighlightRef.current) {
      try { rendition.annotations?.remove?.(activeSyncHighlightRef.current, "highlight"); } catch { /* ignore */ }
    }

    // Add new highlight
    try {
      rendition.annotations?.highlight?.(cfi, {}, undefined, "epub-sync-highlight");
      activeSyncHighlightRef.current = cfi;
    } catch { /* ignore */ }

    // Auto-scroll
    try {
      syncNavigatingRef.current = true;
      rendition.display(cfi);
      setTimeout(() => { syncNavigatingRef.current = false; }, 500);
    } catch { /* ignore */ }
  }, [rendition, syncSegments, syncCurrentTime, syncJumpSignal]);

  // Word-level audiobook sync highlight
  const lastSyncWordKeyRef = useRef<string | null>(null);
  const lastSyncChapterRef = useRef<string | null>(null);
  const pendingSyncWordRef = useRef(syncActiveWord);
  pendingSyncWordRef.current = syncActiveWord;

  const applyWordSyncHighlight = useCallback(async () => {
    if (!rendition) return;

    const word = pendingSyncWordRef.current;

    if (!word) {
      lastSyncWordKeyRef.current = null;
      lastSyncChapterRef.current = null;
      for (const contents of rendition.getContents?.() ?? []) {
        const doc = contents.document as globalThis.Document | undefined;
        if (doc) clearWordHighlight(doc);
      }
      return;
    }

    const key = `${word.chapterHref}:${word.charOffset}:${word.text}`;
    const chapterChanged = lastSyncChapterRef.current !== word.chapterHref;
    const wordChanged = key !== lastSyncWordKeyRef.current;

    const contentsList = rendition.getContents?.() ?? [];
    let matchedDoc: globalThis.Document | null = null;

    for (const contents of contentsList) {
      const doc = contents.document as globalThis.Document | undefined;
      const href = contents.url ?? "";
      if (!doc?.body) continue;
      if (hrefMatchesChapter(href, word.chapterHref)) {
        matchedDoc = doc;
        break;
      }
    }

    if (!matchedDoc) {
      if (key !== lastSyncWordKeyRef.current || chapterChanged) {
        try {
          syncNavigatingRef.current = true;
          await rendition.display(word.chapterHref);
          setTimeout(() => { syncNavigatingRef.current = false; }, 500);
        } catch { /* retry on relocated */ }
      }
      return;
    }

    if (!wordChanged && !chapterChanged) return;

    const ok = highlightWordAtOffset(
      matchedDoc,
      word.charOffset,
      word.text.length,
      word.interpolated,
    );
    if (!ok) return;

    lastSyncWordKeyRef.current = key;
    lastSyncChapterRef.current = word.chapterHref;

    if (chapterChanged || wordChanged) {
      scrollActiveSyncWordIntoView(matchedDoc);
    }
  }, [rendition]);

  const syncJumpWordRef = useRef(syncJumpSignal);
  useEffect(() => {
    if (syncJumpSignal !== undefined && syncJumpSignal !== syncJumpWordRef.current) {
      syncJumpWordRef.current = syncJumpSignal;
      lastSyncWordKeyRef.current = null;
    }
  }, [syncJumpSignal]);

  useEffect(() => {
    void applyWordSyncHighlight();
  }, [rendition, syncActiveWord, syncJumpSignal, applyWordSyncHighlight]);

  useEffect(() => {
    if (!rendition) return;
    const onRelocated = () => {
      if (pendingSyncWordRef.current) {
        lastSyncWordKeyRef.current = null;
        void applyWordSyncHighlight();
      }
    };
    rendition.on("relocated", onRelocated);
    return () => rendition.off("relocated", onRelocated);
  }, [rendition, applyWordSyncHighlight]);

  // Tap-to-seek: char-offset hit test (no pre-wrapped spans required)
  useEffect(() => {
    if (!rendition || !onSyncWordClick) return;
    const cleanups: Array<() => void> = [];
    const attachedDocuments = new WeakSet<globalThis.Document>();

    const attachContents = (contents: any) => {
      const doc = contents.document as globalThis.Document | undefined;
      if (!doc?.body || attachedDocuments.has(doc)) return;
      attachedDocuments.add(doc);
      const chapterHref = contents.url?.split("#")[0] ?? "";
      const handler = (e: globalThis.MouseEvent) => {
        if (e.defaultPrevented) return;
        const offset = charOffsetFromClick(doc, e.clientX, e.clientY);
        if (offset === null) return;
        e.preventDefault();
        e.stopPropagation();
        onSyncWordClick(offset, chapterHref);
      };
      doc.body.addEventListener("click", handler);
      cleanups.push(() => doc.body.removeEventListener("click", handler));
    };

    const attachMountedContents = () => {
      for (const contents of rendition.getContents?.() ?? []) attachContents(contents);
    };
    attachMountedContents();
    const onRendered = (_section: any, view: any) => {
      attachContents(view?.contents ?? view);
      attachMountedContents();
    };
    rendition.on("rendered", onRendered);
    rendition.on("relocated", attachMountedContents);

    return () => {
      rendition.off("rendered", onRendered);
      rendition.off("relocated", attachMountedContents);
      cleanups.forEach((fn) => fn());
    };
  }, [rendition, onSyncWordClick]);

  const handleTocClick = async (href: string) => {
    if (!rendition || !book) return;
    const owner = navigationOwnerRef.current;
    const ticket = owner.beginToc();
    announceReaderNavigation((rendition as any).manager?.container ?? viewerRef.current);
    try {
      const target = await resolveEpubTocTarget(book, href);
      if (!owner.owns(ticket)) return;
      await rendition.display(target);
      if (!owner.owns(ticket)) return;
      await waitForEpubAnchorLayout(rendition, href, owner.signal);
      if (!owner.owns(ticket)) return;
      if (flushDeferredResizeRef.current?.(target)) {
        await rendition.display(target);
        if (!owner.owns(ticket)) return;
        await waitForEpubAnchorLayout(rendition, href, owner.signal);
        if (!owner.owns(ticket)) return;
      }
      if (!alignEpubFragment(rendition, href)) {
        throw new Error(`EPUB destination was not mounted: ${href}`);
      }
      if (owner.settle(ticket)) onNavigationSettledRef.current?.();
    } catch (error) {
      if (owner.owns(ticket)) {
        owner.settle(ticket);
        console.error("EPUBViewer: Error navigating to TOC item:", error);
      }
    }
  };

  const scrollEpub = useCallback((direction: "up" | "down") => {
    const step = 120;
    const target = direction === "down" ? step : -step;

    const getScrollableElement = (root: HTMLElement): HTMLElement | null => {
      // Prevent traversing inside iframes to avoid getting hijacked by sub-documents
      if (root.tagName === "IFRAME") return null;

      if (root.scrollHeight > root.clientHeight) {
        const style = window.getComputedStyle(root);
        if (style.overflowY === "auto" || style.overflowY === "scroll") {
          return root;
        }
      }
      for (let i = 0; i < root.children.length; i++) {
        const child = root.children[i] as HTMLElement;
        const found = getScrollableElement(child);
        if (found) return found;
      }
      return null;
    };

    const root = viewerRef.current;
    if (root) {
      const scrollable = getScrollableElement(root);
      if (scrollable) {
        scrollable.scrollBy({ top: target, behavior: "smooth" });
        return;
      }
    }

    const iframe = viewerRef.current?.querySelector("iframe");
    if (iframe?.contentWindow) {
      try {
        const doc = iframe.contentDocument || iframe.contentWindow.document;
        const el = doc.scrollingElement || doc.documentElement || doc.body;
        if (el) {
          el.scrollBy({ top: target, behavior: "smooth" });
        }
      } catch (e) {
        console.warn("EPUBViewer: Failed to scroll iframe:", e);
      }
    }
  }, []);

  const getFlatToc = useCallback(() => {
    const flat: any[] = [];
    const traverse = (items: any[]) => {
      for (const item of items) {
        flat.push(item);
        if (item.subitems && item.subitems.length > 0) {
          traverse(item.subitems);
        }
      }
    };
    traverse(tocRef.current || []);
    return flat;
  }, []);

  const getCurrentTocIndex = useCallback((flat: any[]) => {
    if (!rendition) return -1;
    try {
      const currentLocation = rendition.currentLocation() as any;
      const currentHref = currentLocation?.start?.href;
      if (!currentHref) return -1;

      const normalize = (h: string) => h.replace(/^\.?\//, "").split("#")[0];
      const normCurrent = normalize(currentHref);

      let index = flat.findIndex(item => item.href && normalize(item.href) === normCurrent);
      if (index !== -1) return index;

      index = flat.findIndex(item => item.href && (normalize(item.href).endsWith(normCurrent) || normCurrent.endsWith(normalize(item.href))));
      return index;
    } catch {
      return -1;
    }
  }, [rendition]);

  const handlePrevToc = useCallback(async () => {
    const flat = getFlatToc();
    if (flat.length === 0) return;
    const currentIndex = getCurrentTocIndex(flat);
    if (currentIndex > 0) {
      await handleTocClick(flat[currentIndex - 1].href);
    } else if (currentIndex === -1) {
      await handleTocClick(flat[0].href);
    }
  }, [getFlatToc, getCurrentTocIndex, handleTocClick]);

  const handleNextToc = useCallback(async () => {
    const flat = getFlatToc();
    if (flat.length === 0) return;
    const currentIndex = getCurrentTocIndex(flat);
    if (currentIndex !== -1 && currentIndex < flat.length - 1) {
      await handleTocClick(flat[currentIndex + 1].href);
    } else if (currentIndex === -1) {
      await handleTocClick(flat[0].href);
    }
  }, [getFlatToc, getCurrentTocIndex, handleTocClick]);

  const handleEPUBKeyDown = useCallback((e: KeyboardEvent) => {
    // Don't trigger if typing in input
    if ((e.target as HTMLElement).tagName === "INPUT" ||
      (e.target as HTMLElement).tagName === "TEXTAREA" ||
      (e.target as HTMLElement).isContentEditable) {
      return;
    }

    // Volume rocker scrolling/paging
    if (handleVolumeRockerNavigation(
      e,
      settings.interface.volumeRockerScroll || "none",
      {
        pageUp: () => {
          if (isMobile) {
            try {
              window.dispatchEvent(new CustomEvent("plethora-queue-hide-controls"));
            } catch { /* ignore */ }
          }
          handlePrevPage();
        },
        pageDown: () => {
          if (isMobile) {
            try {
              window.dispatchEvent(new CustomEvent("plethora-queue-hide-controls"));
            } catch { /* ignore */ }
          }
          handleNextPage();
        },
        scrollUp: () => {
          if (isMobile) {
            try {
              window.dispatchEvent(new CustomEvent("plethora-queue-hide-controls"));
            } catch { /* ignore */ }
          }
          scrollEpub("up");
        },
        scrollDown: () => {
          if (isMobile) {
            try {
              window.dispatchEvent(new CustomEvent("plethora-queue-hide-controls"));
            } catch { /* ignore */ }
          }
          scrollEpub("down");
        },
      },
    )) return;

    const lowerKey = e.key.toLowerCase();
    const hasModifier = e.ctrlKey || e.metaKey || e.altKey;

    // J / K scroll navigation (suppressed when vim reading mode is active or modifiers held)
    if (!hasModifier && lowerKey === "j") {
      if (useVimModeStore.getState().mode === "inactive") {
        e.preventDefault();
        scrollEpub("down");
      }
    } else if (!hasModifier && lowerKey === "k") {
      if (useVimModeStore.getState().mode === "inactive") {
        e.preventDefault();
        scrollEpub("up");
      }
    }

    // H / L and Arrow keys for TOC navigation (suppressed when vim mode is active)
    else if ((!hasModifier && lowerKey === "h") || e.key === "ArrowLeft") {
      if (useVimModeStore.getState().mode === "inactive") {
        e.preventDefault();
        void handlePrevToc();
      }
    } else if ((!hasModifier && lowerKey === "l") || e.key === "ArrowRight") {
      if (useVimModeStore.getState().mode === "inactive") {
        e.preventDefault();
        void handleNextToc();
      }
    }

    // Home / End boundaries
    else if (e.key === "Home") {
      e.preventDefault();
      const flat = getFlatToc();
      if (flat.length > 0) {
        void handleTocClick(flat[0].href);
      }
    } else if (e.key === "End") {
      e.preventDefault();
      const flat = getFlatToc();
      if (flat.length > 0) {
        void handleTocClick(flat[flat.length - 1].href);
      }
    }
  }, [decreaseFontSize, increaseFontSize, resetFontSize, scrollEpub, handlePrevToc, handleNextToc, getFlatToc, handleTocClick, handlePrevPage, handleNextPage, settings.interface.volumeRockerScroll]);

  // Keep ref up to date on every render
  useEffect(() => {
    handleEPUBKeyDownRef.current = handleEPUBKeyDown;
  }, [handleEPUBKeyDown]);

  handlePrevPageRef.current = handlePrevPage;
  handleNextPageRef.current = handleNextPage;

  useEffect(() => {
    if (!isReaderActive) return;
    if (isMobile && (!settings.interface.volumeRockerScroll || settings.interface.volumeRockerScroll === "none")) {
      return;
    }

    const handleHorizontalWheel = createHorizontalWheelPageTurner({
      onPrev: () => handlePrevPageRef.current(),
      onNext: () => handleNextPageRef.current(),
      canConsumeNativeScroll: (event) => canElementScrollHorizontally(event.target, event.deltaX, viewerRef.current),
    });

    const handleWheel = (e: WheelEvent) => {
      // Ctrl/Cmd + Scroll to change font size
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) {
          increaseFontSize();
        } else {
          decreaseFontSize();
        }
        return;
      }

      handleHorizontalWheel(e);
    };

    window.addEventListener("keydown", handleEPUBKeyDown);
    const viewerElement = viewerRef.current;
    if (viewerElement) {
      viewerElement.addEventListener("wheel", handleWheel, { passive: false });
    }

    return () => {
      window.removeEventListener("keydown", handleEPUBKeyDown);
      if (viewerElement) {
        viewerElement.removeEventListener("wheel", handleWheel);
      }
    };
  }, [handleEPUBKeyDown, decreaseFontSize, increaseFontSize, isMobile, isReaderActive, settings.interface.volumeRockerScroll]);

  const handleReaderTap = (event: MouseEvent<HTMLDivElement>) => {
    if (!isMobile) return;
    if ((event.target as HTMLElement).closest('[data-chrome-control="true"]')) {
      return;
    }
    if (selectionActiveRef.current) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const zone = x / rect.width;

    if (zone < 0.33) {
      handlePrevPage();
      return;
    }
    if (zone > 0.66) {
      handleNextPage();
      return;
    }

    setChromeVisible((prev) => !prev);
  };

  const handleCommandPaletteHotkey = useCallback((e: KeyboardEvent) => {
    if (isCommandPaletteOpenShortcut(e)) {
      e.preventDefault();
      dispatchCommandPaletteOpen();
    }
  }, []);

  const handleExtractTextHotkey = useCallback((e: KeyboardEvent) => {
    const combo = getShortcutCombo("edit.extract-text");
    if (combo && eventMatchesCombo(e, combo)) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent("extract-text"));
    }
  }, []);

  const handlePriorityHotkey = useCallback((e: KeyboardEvent) => {
    const combo = getShortcutCombo("doc.priority");
    if (combo && eventMatchesCombo(e, combo)) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent("doc-priority-shortcut"));
    }
  }, []);

  const handleSelectionChange = useCallback((contents: any) => {
    const selection = contents.window.getSelection();
    const selectedText = selection?.toString().trim() || "";
    const hasSelection = selectedText.length > 0;
    selectionActiveRef.current = hasSelection;

    let ctx: EpubSelectionContext | null = null;
    if (hasSelection && selection && selection.rangeCount > 0) {
      try {
        const range = selection.getRangeAt(0);
        const cfiRange = contents.cfiFromRange?.(range);
        if (cfiRange) {
          ctx = {
            type: "epub",
            documentId: documentId ?? "",
            cfiRange: String(cfiRange),
            selectedText: selectedText,
          };
          lastEpubSelectionContextRef.current = ctx;
        }
      } catch (e) {
        console.warn("EPUBViewer: Failed to generate cfiRange for selection:", e);
      }
    }

    // Always notify parent of selection changes (both selection and clearing)
    onSelectionChange?.(selectedText, ctx);
  }, [onSelectionChange, documentId]);

  return (
    <div
      className="flex flex-col h-full bg-background relative overflow-hidden"
      style={{
        // The top safe-area inset is applied once at the .app-shell wrapper so the
        // reader clears the status bar. Don't re-apply it here — that compounds the
        // inset and wastes ~1/5 of the screen. Keep the bottom inset so the reader's
        // own bottom chrome clears the gesture/nav area.
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive text-destructive rounded-lg m-4">
          {t("viewer.failedToLoadEpub", { error })}
        </div>
      )}

      {/* Loading indicator */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-50">
          <div className="text-center">
            <div className="inline-block w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mb-4"></div>
            <div className="text-muted-foreground">{t("viewer.loadingEpub")}</div>
          </div>
        </div>
      )}

      {!isMobile && (
        <>
          {/* Font size control panel */}
          <div
            className={cn(
              "absolute top-4 right-16 z-30 bg-card border border-border rounded-lg shadow-lg transition-all",
              showFontSizeControl ? "opacity-100" : "opacity-0 pointer-events-none"
            )}
          >
            <div className="p-3 space-y-2">
              <label className="block text-xs text-muted-foreground mb-3">{t('paper.readerAppearance')}
                <select aria-label="Reader appearance" className="block w-full bg-input text-foreground border border-border rounded p-2 mt-1"
                  value={epubSettings.appearance ?? 'app'} onChange={e=>updateEpubSettings({appearance:e.target.value as 'app'|'publisher'})}>
                  <option value="app">{t('paper.appTheme')}</option><option value="publisher">{t('paper.originalBook')}</option>
                </select></label>
              <div className="text-xs font-medium text-muted-foreground mb-2">{t("viewer.fontSize")}</div>
              <div className="flex items-center gap-2">
                <button
                  onClick={decreaseFontSize}
                  className="p-1 rounded hover:bg-muted transition-colors"
                  title={t("viewer.decreaseFontSize")}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                  </svg>
                </button>
                <span className="text-sm font-medium min-w-[50px] text-center">{epubSettings.fontSize}px</span>
                <button
                  onClick={increaseFontSize}
                  className="p-1 rounded hover:bg-muted transition-colors"
                  title={t("viewer.increaseFontSize")}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </button>
              </div>
              <button
                onClick={resetFontSize}
                className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {t("viewer.reset")}
              </button>
            </div>
          </div>

          {/* Floating font size toggle button */}
          <button
            onClick={() => setShowFontSizeControl(!showFontSizeControl)}
            className="absolute top-4 right-4 z-30 p-2 bg-card border border-border rounded-lg shadow-md hover:shadow-lg transition-all"
            title={t("viewer.fontSizeSettings")}
          >
            <svg className="w-5 h-5 text-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
            </svg>
          </button>
        </>
      )}

      {isMobile && (
        <>
          {/* Tap area to toggle chrome - small trigger zones at edges, not full coverage */}
          {chromeVisible ? (
            // When visible, just a small tap area to hide (top bar area already handles this)
            <div
              className="absolute inset-x-0 bottom-0 h-20 z-30 pointer-events-auto"
              onClick={() => setChromeVisible(false)}
              aria-hidden="true"
            />
          ) : (
            // When hidden, small edge triggers to show
            <>
              <div
                className="absolute inset-x-0 top-0 h-16 z-30 pointer-events-auto"
                onClick={() => setChromeVisible(true)}
                aria-hidden="true"
              />
              <div
                className="absolute inset-x-0 bottom-0 h-16 z-30 pointer-events-auto"
                onClick={() => setChromeVisible(true)}
                aria-hidden="true"
              />
            </>
          )}

          {/* Mobile chrome - Top Bar */}
          <div
            className={cn(
              "z-40 transition-all duration-300",
              readingToolbarAction && chromeVisible ? "relative shrink-0" : "absolute left-0 right-0 top-0",
              chromeVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-full pointer-events-none"
            )}
          >
              <div className="mx-3 max-sm:mx-2 mt-3 max-sm:mt-2 rounded-2xl bg-background/95 backdrop-blur border border-border shadow-lg overflow-hidden">
                <div className={cn("flex items-center justify-between px-4 py-3 max-sm:px-2.5 max-sm:py-2", readingToolbarAction && "max-sm:px-2")}>
                  <div className="flex items-center gap-2 max-sm:gap-1.5 min-w-0 flex-1 mr-2 max-sm:mr-1.5">
                    {onBack && !embedded && (
                      <button
                        type="button"
                        data-chrome-control="true"
                        onClick={onBack}
                        className="p-1.5 rounded-full border border-border bg-card text-foreground hover:bg-muted active:scale-95 transition-all min-w-[32px] min-h-[32px] flex items-center justify-center shrink-0"
                        aria-label="Back"
                      >
                        <CaretLeft className="w-4 h-4" />
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-foreground truncate">{fileName}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {currentChapter || t("viewer.reading")}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 max-sm:gap-1 flex-shrink-0">
                    {chromeVisible && readingToolbarAction}
                    <span className={cn("text-xs text-muted-foreground max-sm:hidden", readingToolbarAction && "hidden sm:inline")}>
                      {progressPercent}%
                    </span>
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={() => setShowTocDrawer(true)}
                      className="px-3 max-sm:px-2 py-1.5 text-xs rounded-full border border-border bg-card text-foreground"
                    >
                      TOC
                    </button>
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={() => setShowSettingsSheet(true)}
                      className="px-3 max-sm:px-2 py-1.5 text-xs rounded-full border border-border bg-card text-foreground"
                    >
                      Aa
                    </button>
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={handlePrevPage}
                      className="p-1.5 rounded-full border border-border bg-card text-foreground"
                      aria-label={t("viewer.prev")}
                    >
                      <CaretLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={handleNextPage}
                      className="p-1.5 rounded-full border border-border bg-card text-foreground"
                      aria-label={t("viewer.next")}
                    >
                      <CaretRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={() => setChromeVisible(false)}
                      className="p-1.5 rounded-full border border-border bg-card text-foreground"
                      aria-label={t("viewer.hideToolbar")}
                    >
                      <CaretUp className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

          {/* Floating Expand Buttons (when chrome is hidden) */}
          {!chromeVisible && (
            <>
              {/* Top-left: Show toolbar button */}
              <button
                type="button"
                onClick={() => setChromeVisible(true)}
                className="absolute top-4 left-4 z-40 p-2.5 rounded-full bg-background/95 backdrop-blur border border-border shadow-lg active:scale-95 transition-all"
                aria-label={t("viewer.showToolbar")}
              >
                <CaretDown className="w-5 h-5 text-foreground" />
              </button>

              {/* Top-right: TOC quick access */}
              <button
                type="button"
                onClick={() => setShowTocDrawer(true)}
                className="absolute top-4 right-16 z-40 p-2.5 rounded-full bg-background/95 backdrop-blur border border-border shadow-lg active:scale-95 transition-all"
                aria-label={t("viewer.openTableOfContents")}
              >
                <List className="w-5 h-5 text-foreground" />
              </button>

              {/* Top-right: Settings quick access */}
              <button
                type="button"
                onClick={() => setShowSettingsSheet(true)}
                className="absolute top-4 right-4 z-40 p-2.5 rounded-full bg-background/95 backdrop-blur border border-border shadow-lg active:scale-95 transition-all"
                aria-label={t("viewer.openSettings")}
              >
                <Gear className="w-5 h-5 text-foreground" />
              </button>

              {/* Bottom center: Show toolbar & progress (hidden when embedded in Queue mode so it never collides with Assistant / Continue later pills) */}
              {!embedded && (
                <button
                  type="button"
                  onClick={() => setChromeVisible(true)}
                  className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-background/95 backdrop-blur border border-border shadow-lg active:scale-95 transition-all flex items-center gap-2"
                  aria-label={t("viewer.showToolbar")}
                >
                  <CaretUp className="w-4 h-4 text-foreground" />
                  <span className="text-xs font-medium text-foreground">{progressPercent}%</span>
                </button>
              )}
            </>
          )}

          {/* Mobile TOC drawer */}
          {showTocDrawer && (
            <div className="fixed inset-0 z-[60] bg-background/60 backdrop-blur-sm" onClick={() => setShowTocDrawer(false)}>
              <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border border-border bg-card max-h-[85vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0">
                  <div className="text-sm font-semibold text-foreground">{t("viewer.tableOfContents")}</div>
                  <button
                    type="button"
                    data-chrome-control="true"
                    onClick={() => setShowTocDrawer(false)}
                    className="text-sm text-muted-foreground px-3 py-2 min-h-[44px]"
                  >
                    {t("viewer.close")}
                  </button>
                </div>
                <div className="overflow-y-auto flex-1">
                  {toc.map((chapter, index) => (
                    <button
                      key={index}
                      data-chrome-control="true"
                      onClick={() => {
                        handleTocClick(chapter.href);
                        setShowTocDrawer(false);
                      }}
                      className="block w-full text-left px-4 py-3 text-sm text-foreground border-b border-border/40 hover:bg-muted transition-colors min-h-[48px]"
                    >
                      {chapter.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Mobile settings sheet */}
          {showSettingsSheet && (
            <div className="fixed inset-0 z-[60] bg-background/60 backdrop-blur-sm" onClick={() => setShowSettingsSheet(false)}>
              <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border border-border bg-card p-4 space-y-4 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-foreground">{t("viewer.readingSettings")}</div>
                  <button
                    type="button"
                    data-chrome-control="true"
                    onClick={() => setShowSettingsSheet(false)}
                    className="text-sm text-muted-foreground px-3 py-2 min-h-[44px]"
                  >
                    {t("viewer.close")}
                  </button>
                </div>
                <div className="space-y-3">
                  <div className="text-xs text-muted-foreground">{t("viewer.fontSize")}</div>
                  <div className="flex items-center justify-center gap-4">
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={decreaseFontSize}
                      className="px-4 py-3 text-sm rounded-full border border-border bg-card text-foreground min-w-[60px] min-h-[44px] hover:bg-muted transition-colors"
                    >
                      A-
                    </button>
                    <div className="text-base font-medium text-foreground min-w-[60px] text-center">{epubSettings.fontSize}px</div>
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={increaseFontSize}
                      className="px-4 py-3 text-sm rounded-full border border-border bg-card text-foreground min-w-[60px] min-h-[44px] hover:bg-muted transition-colors"
                    >
                      A+
                    </button>
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="text-xs text-muted-foreground">{t("viewer.lineHeight")}</div>
                  <div className="flex items-center justify-center gap-4">
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={() => updateLineHeight(epubSettings.lineHeight - 0.1)}
                      className="px-4 py-3 text-sm rounded-full border border-border bg-card text-foreground min-w-[60px] min-h-[44px] hover:bg-muted transition-colors"
                    >
                      -
                    </button>
                    <div className="text-base font-medium text-foreground min-w-[60px] text-center">{epubSettings.lineHeight.toFixed(2)}</div>
                    <button
                      type="button"
                      data-chrome-control="true"
                      onClick={() => updateLineHeight(epubSettings.lineHeight + 0.1)}
                      className="px-4 py-3 text-sm rounded-full border border-border bg-card text-foreground min-w-[60px] min-h-[44px] hover:bg-muted transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="text-xs text-muted-foreground">{t("viewer.font")}</div>
                  <div className="flex items-center gap-2">
                    {(["serif", "sans-serif", "monospace"] as const).map((family) => (
                      <button
                        key={family}
                        type="button"
                        data-chrome-control="true"
                        onClick={() => updateFontFamily(family)}
                        className={cn(
                          "px-3 py-1.5 text-xs rounded-full border",
                          epubSettings.fontFamily === family
                            ? "border-primary text-primary"
                            : "border-border text-foreground"
                        )}
                      >
                        {family === "sans-serif" ? t("viewer.sans") : family === "serif" ? t("viewer.serif") : t("viewer.mono")}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Main content area with sidebar and viewer */}
      <div className="flex flex-1 overflow-hidden relative" onClick={handleReaderTap}>
        {/* Sidebar - Table of Contents (sibling to viewer) */}
        {!isMobile && toc.length > 0 && showDesktopToc && (
          <div className="w-64 border-r border-border bg-card overflow-y-auto z-10 flex-shrink-0">
            <div className="p-4 border-b border-border flex items-center justify-between gap-3">
              <h3 className="font-semibold text-foreground">{t("viewer.tableOfContents")}</h3>
              <button
                type="button"
                onClick={() => setShowDesktopToc(false)}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                aria-label={t("viewer.close")}
                title={t("viewer.close")}
              >
                <List className="w-3.5 h-3.5" />
                <span>{t("viewer.close")}</span>
              </button>
            </div>
            <nav className="p-2">
              {toc.map((chapter, index) => (
                <button
                  key={index}
                  onClick={() => handleTocClick(chapter.href)}
                  className="block w-full text-left px-3 py-2 text-sm text-foreground hover:bg-muted rounded-md transition-colors"
                >
                  {chapter.label}
                </button>
              ))}
            </nav>
          </div>
        )}

        {/* EPUB viewer container - epubjs renders directly into this */}
        <ReaderTapZones
          onPrevPage={handlePrevPage}
          onNextPage={handleNextPage}
          onToggleChrome={() => setChromeVisible((v) => !v)}
          className="flex-1 overflow-hidden relative"
        >
        <div className="w-full h-full overflow-hidden relative">
          {!isMobile && toc.length > 0 && !showDesktopToc && (
            <button
              type="button"
              onClick={() => setShowDesktopToc(true)}
              className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 rounded-full border border-border bg-background/95 px-3 py-2 text-sm text-foreground shadow-lg backdrop-blur-sm hover:bg-muted transition-colors"
              aria-label={t("viewer.openTableOfContents")}
              title={t("viewer.openTableOfContents")}
            >
              <List className="w-4 h-4" />
              <span>{t("viewer.tableOfContents")}</span>
            </button>
          )}
          <div
            ref={viewerRef}
            className="absolute inset-0 bg-background"
            data-epub-viewer="true"
            style={{ opacity: isLoading || !initialContentThemed ? 0 : 1 }}
          />
        </div>
        </ReaderTapZones>
      </div>

      {/* Help tooltip */}
      {!isMobile && (
        <div className="absolute bottom-4 left-4 z-20 text-xs text-muted-foreground bg-background/95 backdrop-blur-sm px-2 py-1 rounded border border-border shadow-sm">
          Ctrl +/-/+ to resize • Ctrl+Scroll to resize • Ctrl+0 to reset
        </div>
      )}
      {breakoutTrigger}
      {breakoutModal}
    </div>
  );
}
