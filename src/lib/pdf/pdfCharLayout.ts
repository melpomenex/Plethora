/**
 * SumatraPDF-style geometric character layout & selection engine for PDF pages.
 *
 * Instead of relying on Chromium/WebKit's DOM `Selection` over PDF.js's
 * absolutely-positioned `.textLayer` spans (which breaks on OCR PDFs with
 * `/Suspect` marked-content `display: contents` wrappers, font-fallback
 * `scaleX` mismatches, overlapping spans, and synthetic micro-spaces), this
 * module builds an exact per-character geometric index directly from PDF.js's
 * `page.getTextContent()` in PDF user space.
 *
 * All coordinates are in unrotated PDF user space (matching
 * `viewport.convertToPdfPoint` and `viewport.convertToViewportRectangle`).
 */

import type { PdfRect } from "../../types/selection";

export interface PdfTextStyleLike {
  ascent?: number;
  descent?: number;
  vertical?: boolean;
  fontFamily?: string;
}

export interface PdfTextItemLike {
  str: string;
  transform: readonly number[];
  width: number;
  height: number;
  dir?: string;
  fontName?: string;
  hasEOL?: boolean;
}

export interface PdfTextContentLike {
  items: ReadonlyArray<unknown>;
  styles?: Record<string, PdfTextStyleLike | undefined>;
}

export interface PdfCharBox {
  /** Single Unicode character (code point). */
  char: string;
  /** Exact PDF user-space bounding box (x0 <= x1, y0 <= y1). */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Visual line index in `layout.lines`. */
  lineIndex: number;
  /** Character index in `layout.chars` (visual reading order). */
  index: number;
  /** Font height in PDF user units. */
  fontHeight: number;
  /** Whether a word space should be emitted after this character on the same line. */
  spaceAfter: boolean;
}

export interface PdfCharLine {
  lineIndex: number;
  /** Inclusive start index in `layout.chars`. */
  startChar: number;
  /** Exclusive end index in `layout.chars`. */
  endChar: number;
  /** Unified line bounding box in PDF user space. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Representative baseline Y in PDF user space. */
  baselineY: number;
  /** Median font height on this line. */
  fontHeight: number;
  /** Non-horizontal runs such as rotated figure credits do not connect body lines. */
  horizontal?: boolean;
  /** True when a paragraph break follows this line. */
  paragraphBreakAfter: boolean;
}

export interface PdfPageCharLayout {
  pageNumber: number;
  chars: PdfCharBox[];
  lines: PdfCharLine[];
}

/**
 * A caret boundary between characters on a page: `charIndex` is in
 * `[0 .. layout.chars.length]`. A selection between `anchor` and `focus`
 * covers characters `[min .. max)` (half-open), matching native text editors
 * and SumatraPDF.
 */
export interface PdfCaretPosition {
  pageNumber: number;
  charIndex: number;
  /** Visual line hit by the pointer, including at a shared caret boundary. */
  lineIndex?: number;
}

export interface PdfSelectionPageRects {
  pageNumber: number;
  pdfRects: PdfRect[];
}

export interface PdfResolvedGeometricSelection {
  text: string;
  pages: PdfSelectionPageRects[];
  start: PdfCaretPosition;
  end: PdfCaretPosition;
}

interface RawChar {
  char: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  baselineY: number;
  fontHeight: number;
  rtl: boolean;
  horizontal: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isTextItem(raw: unknown): raw is PdfTextItemLike {
  if (!raw || typeof raw !== "object") return false;
  const item = raw as Partial<PdfTextItemLike>;
  return (
    typeof item.str === "string" &&
    Array.isArray(item.transform) &&
    item.transform.length >= 6 &&
    typeof item.width === "number" &&
    typeof item.height === "number"
  );
}

/**
 * True for CJK ideographs, kana, hangul, CJK punctuation, and fullwidth forms
 * (including `，`, `；`, `：`, `！`, `？`, `（`, `）` in U+FF00..U+FFEF).
 */
export function isCjkOrFullwidth(ch: string): boolean {
  const cp = ch.codePointAt(0);
  if (cp === undefined) return false;
  return (
    (cp >= 0x2e80 && cp <= 0x2fff) || // CJK radicals
    (cp >= 0x3000 && cp <= 0x30ff) || // CJK punctuation, Hiragana, Katakana
    (cp >= 0x3100 && cp <= 0x31ff) || // Bopomofo, Hangul Compat
    (cp >= 0x3200 && cp <= 0x4dbf) || // Enclosed CJK, Extension A
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK Unified Ideographs
    (cp >= 0xac00 && cp <= 0xd7af) || // Hangul Syllables
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK Compatibility Ideographs
    (cp >= 0xfe30 && cp <= 0xfe4f) || // CJK Compatibility Forms
    (cp >= 0xff00 && cp <= 0xffef) || // Halfwidth and Fullwidth Forms
    (cp >= 0x20000 && cp <= 0x2fa1f) // CJK Extensions B-F
  );
}

/** Relative visual advance weight for proportional splitting inside multi-char PDF items. */
function charVisualWeight(ch: string): number {
  if (isCjkOrFullwidth(ch)) return 2.0;
  if (ch === " " || ch === "\t") return 0.55;
  if ("ilIjtf1.,:;!|'\"()[]`".includes(ch)) return 0.55;
  if ("mwMW@%".includes(ch)) return 1.4;
  return 1.0;
}

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Build a per-character geometric layout for a single PDF page from PDF.js's
 * `getTextContent()` result.
 */
export function buildPdfPageCharLayout(
  pageNumber: number,
  textContent: PdfTextContentLike,
): PdfPageCharLayout {
  const styles = textContent.styles ?? {};
  const rawChars: RawChar[] = [];

  for (const raw of textContent.items) {
    if (!isTextItem(raw)) continue;
    const { str, transform, width, height, fontName, dir } = raw;
    if (!str || str.trim().length === 0) continue;
    if (
      !Number.isFinite(transform[0]) ||
      !Number.isFinite(transform[1]) ||
      !Number.isFinite(transform[2]) ||
      !Number.isFinite(transform[3]) ||
      !Number.isFinite(transform[4]) ||
      !Number.isFinite(transform[5]) ||
      !Number.isFinite(width) ||
      !Number.isFinite(height)
    ) {
      continue;
    }

    const scaleX = Math.hypot(transform[0], transform[1]);
    const scaleY = Math.hypot(transform[2], transform[3]);
    const fontHeight = scaleY > 1e-3 ? scaleY : (scaleX > 1e-3 ? scaleX : (height > 1e-3 ? height : 10));

    const style = fontName ? styles[fontName] : undefined;
    const ascentRatio = clamp(style?.ascent ?? 0.85, 0.55, 1.15);
    const descentRatio = clamp(Math.abs(style?.descent ?? -0.18), 0.1, 0.45);
    const ascent = fontHeight * ascentRatio;
    const descent = fontHeight * descentRatio;

    const codePoints = Array.from(str);
    const weights = codePoints.map(charVisualWeight);
    const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

    const advanceLen = width > 1e-3 ? width : fontHeight * 0.5 * totalWeight;
    const advLen = Math.hypot(transform[0], transform[1]);
    const advX = advLen > 1e-9 ? transform[0] / advLen : 1;
    const advY = advLen > 1e-9 ? transform[1] / advLen : 0;
    const upLen = Math.hypot(transform[2], transform[3]);
    const upX = upLen > 1e-9 ? transform[2] / upLen : 0;
    const upY = upLen > 1e-9 ? transform[3] / upLen : 1;

    const ox = transform[4];
    const oy = transform[5];
    const isSimpleHorizontal = Math.abs(advY) < 1e-4 && Math.abs(upX) < 1e-4 && advX > 0 && upY > 0;
    const rtl = (dir ?? "").toLowerCase() === "rtl";

    let cumWeight = 0;
    for (let i = 0; i < codePoints.length; i += 1) {
      const ch = codePoints[i];
      const w = weights[i];
      const startFrac = cumWeight / totalWeight;
      const endFrac = (cumWeight + w) / totalWeight;
      cumWeight += w;

      // Skip whitespace characters; spaces are reconstructed geometrically from
      // inter-character gaps so synthetic 0.1–0.9pt OCR spaces never pollute
      // selection or hit-testing.
      if (ch.trim().length === 0) continue;

      let x0: number;
      let y0: number;
      let x1: number;
      let y1: number;

      if (isSimpleHorizontal) {
        x0 = ox + startFrac * advanceLen;
        x1 = ox + endFrac * advanceLen;
        y0 = oy - descent;
        y1 = oy + ascent;
      } else {
        const ax = ox + advX * startFrac * advanceLen;
        const ay = oy + advY * startFrac * advanceLen;
        const bx = ox + advX * endFrac * advanceLen;
        const by = oy + advY * endFrac * advanceLen;
        const c1x = ax - upX * descent;
        const c1y = ay - upY * descent;
        const c2x = ax + upX * ascent;
        const c2y = ay + upY * ascent;
        const c3x = bx - upX * descent;
        const c3y = by - upY * descent;
        const c4x = bx + upX * ascent;
        const c4y = by + upY * ascent;
        x0 = Math.min(c1x, c2x, c3x, c4x);
        x1 = Math.max(c1x, c2x, c3x, c4x);
        y0 = Math.min(c1y, c2y, c3y, c4y);
        y1 = Math.max(c1y, c2y, c3y, c4y);
      }

      if (x1 - x0 <= 1e-4 || y1 - y0 <= 1e-4) continue;

      rawChars.push({
        char: ch,
        x0,
        y0,
        x1,
        y1,
        baselineY: oy,
        fontHeight,
        rtl,
        horizontal: Math.abs(advY) < 0.15,
      });
    }
  }

  if (rawChars.length === 0) {
    return { pageNumber, chars: [], lines: [] };
  }

  // Group characters into visual lines by baseline proximity (tolerant of OCR
  // vertical jitter like 308.7..309.2 on the same line).
  const sortedByY = [...rawChars].sort((a, b) => b.baselineY - a.baselineY || a.x0 - b.x0);
  const rawLines: Array<{ baselineY: number; fontHeight: number; chars: RawChar[]; horizontal: boolean }> = [];

  for (const ch of sortedByY) {
    let matched: { baselineY: number; fontHeight: number; chars: RawChar[] } | null = null;
    let bestDist = Infinity;
    for (let i = rawLines.length - 1; i >= Math.max(0, rawLines.length - 6); i -= 1) {
      const candidate = rawLines[i];
      if (candidate.horizontal !== ch.horizontal) continue;
      // A drop cap or heading can be several body lines tall, but only
      // belongs at its own baseline. Using the larger size collapsed nearby
      // rows (including the column on the other side of an illustration).
      const tol = Math.min(candidate.fontHeight, ch.fontHeight) * 0.45;
      const dist = Math.abs(ch.baselineY - candidate.baselineY);
      if (dist <= tol && dist < bestDist) {
        bestDist = dist;
        matched = candidate;
      }
    }
    if (matched) {
      matched.chars.push(ch);
      // Running mean keeps baseline anchored even if first char was slightly jittered.
      const n = matched.chars.length;
      matched.baselineY = matched.baselineY + (ch.baselineY - matched.baselineY) / n;
      matched.fontHeight = Math.max(matched.fontHeight, ch.fontHeight);
    } else {
      rawLines.push({
        baselineY: ch.baselineY,
        fontHeight: ch.fontHeight,
        chars: [ch],
        horizontal: ch.horizontal,
      });
    }
  }

  // Sort characters within each line and deduplicate faux-bold overlapping glyphs.
  const cleanedLines = rawLines.map((line) => {
    const rtlCount = line.chars.reduce((acc, c) => acc + (c.rtl ? 1 : 0), 0);
    const isRtlLine = rtlCount > line.chars.length / 2;
    line.chars.sort((a, b) => (isRtlLine ? b.x0 - a.x0 : a.x0 - b.x0));

    const deduped: RawChar[] = [];
    for (const ch of line.chars) {
      const prev = deduped[deduped.length - 1];
      if (
        prev &&
        prev.char === ch.char &&
        Math.abs(prev.x0 - ch.x0) < ch.fontHeight * 0.15 &&
        Math.abs(prev.baselineY - ch.baselineY) < ch.fontHeight * 0.15
      ) {
        continue;
      }
      deduped.push(ch);
    }
    return {
      baselineY: line.baselineY,
      fontHeight: median(deduped.map((c) => c.fontHeight), line.fontHeight),
      horizontal: line.horizontal,
      chars: deduped,
    };
  });

  // Detect 2-column layouts: if a consistent vertical gutter separates segments
  // on >= 40% of lines, split those lines at the gutter and order left column
  // top-to-bottom before right column top-to-bottom.
  const orderedSegments = orderColumnSegments(cleanedLines);

  // Compute median line step for paragraph break detection.
  const lineSteps: number[] = [];
  for (let i = 1; i < orderedSegments.length; i += 1) {
    const step = orderedSegments[i - 1].baselineY - orderedSegments[i].baselineY;
    if (step > 0 && step < orderedSegments[i].fontHeight * 4) {
      lineSteps.push(step);
    }
  }
  const medianLineStep = median(lineSteps, 14);

  const chars: PdfCharBox[] = [];
  const lines: PdfCharLine[] = [];

  for (let lineIdx = 0; lineIdx < orderedSegments.length; lineIdx += 1) {
    const seg = orderedSegments[lineIdx];
    if (seg.chars.length === 0) continue;

    const startChar = chars.length;
    const lineY0 = Math.min(...seg.chars.map((c) => c.y0));
    const lineY1 = Math.max(...seg.chars.map((c) => c.y1));
    const lineX0 = Math.min(...seg.chars.map((c) => c.x0));
    const lineX1 = Math.max(...seg.chars.map((c) => c.x1));

    for (let i = 0; i < seg.chars.length; i += 1) {
      const curr = seg.chars[i];
      const next = seg.chars[i + 1];
      let spaceAfter = false;
      if (next) {
        const gap = next.x0 - curr.x1;
        const fh = Math.max(curr.fontHeight, next.fontHeight, 1);
        const currCjk = isCjkOrFullwidth(curr.char);
        const nextCjk = isCjkOrFullwidth(next.char);
        if (currCjk && nextCjk) {
          // CJK characters never have word spaces unless there is an explicit wide gap.
          spaceAfter = gap > fh * 0.55;
        } else if (currCjk || nextCjk) {
          // Mixed CJK + ASCII/digits (e.g. "从1791年"): only add space for a clear gap.
          spaceAfter = gap > fh * 0.28;
        } else {
          // Standard Latin/numeric word spacing.
          spaceAfter = gap > fh * 0.16;
        }
      }

      chars.push({
        char: curr.char,
        x0: curr.x0,
        y0: curr.y0,
        x1: curr.x1,
        y1: curr.y1,
        lineIndex: lines.length,
        index: chars.length,
        fontHeight: curr.fontHeight,
        spaceAfter,
      });
    }

    const nextSeg = orderedSegments[lineIdx + 1];
    let paragraphBreakAfter = false;
    if (nextSeg) {
      const step = seg.baselineY - nextSeg.baselineY;
      // Positive large vertical gap or column wrap (nextSeg is higher on page).
      if (step < 0 || step > medianLineStep * 1.45) {
        paragraphBreakAfter = true;
      }
    }

    lines.push({
      lineIndex: lines.length,
      startChar,
      endChar: chars.length,
      x0: lineX0,
      y0: lineY0,
      x1: lineX1,
      y1: lineY1,
      baselineY: seg.baselineY,
      fontHeight: seg.fontHeight,
      horizontal: seg.horizontal,
      paragraphBreakAfter,
    });
  }

  return { pageNumber, chars, lines };
}

type CharSegment = { baselineY: number; fontHeight: number; horizontal: boolean; chars: RawChar[] };

/** Split visible gutters before assigning whole segments to reading columns.
 *  A page-wide column boundary must never cut through a caption or body run. */
function orderColumnSegments(lines: CharSegment[]): CharSegment[] {
  const rows = lines.map(line => {
    const groups: RawChar[][] = [];
    for (const ch of line.chars) {
      const last = groups.at(-1);
      const prev = last?.at(-1);
      const gap = prev ? Math.max(ch.x0 - prev.x1, prev.x0 - ch.x1) : 0;
      if (!prev || gap > Math.max(12, Math.max(prev.fontHeight, ch.fontHeight) * 1.65)) groups.push([ch]);
      else last!.push(ch);
    }
    return groups.map(chars => ({
      baselineY: median(chars.map(ch => ch.baselineY), line.baselineY),
      horizontal: line.horizontal,
      fontHeight: median(chars.map(ch => ch.fontHeight), line.fontHeight),
      chars,
      left: Math.min(...chars.map(ch => ch.x0)),
      right: Math.max(...chars.map(ch => ch.x1)),
    })).sort((a,b) => a.left - b.left);
  });
  const ordered = rows.flat();
  const visualOrder = (a: typeof ordered[number], b: typeof ordered[number]) => b.baselineY - a.baselineY || a.left - b.left;
  const mids = rows.flatMap(row => {
    let bestGap = 0;
    let midpoint = 0;
    for (let i=1;i<row.length;i++) {
      const gap = row[i].left - row[i-1].right;
      if (gap > bestGap) {
        bestGap = gap;
        midpoint = (row[i].left + row[i-1].right) / 2;
      }
    }
    return bestGap >= Math.max(18, median(row.map(seg=>seg.fontHeight),10)*2.5) ? [midpoint] : [];
  });
  const threshold = Math.max(3, Math.floor(lines.length * 0.35));
  if (mids.length < threshold) return ordered.sort(visualOrder);
  const gutter = median(mids, 0);
  const splitRows = rows.filter(row => row.some(seg=>seg.right<=gutter) &&
    row.some(seg=>seg.left>=gutter) && !row.some(seg=>seg.left<gutter&&seg.right>gutter));
  if (splitRows.length < threshold) return ordered.sort(visualOrder);
  const splitYs = splitRows.map(row=>row[0].baselineY);
  const topY = Math.max(...splitYs), bottomY = Math.min(...splitYs);
  const top: typeof ordered = [], left: typeof ordered = [], right: typeof ordered = [], bottom: typeof ordered = [];
  for (const seg of ordered) {
    if (seg.right<=gutter) left.push(seg);
    else if (seg.left>=gutter) right.push(seg);
    else if (seg.baselineY>=topY) top.push(seg);
    else if (seg.baselineY<=bottomY) bottom.push(seg);
    else left.push(seg);
  }
  return [top,left,right,bottom].flatMap(group=>group.sort(visualOrder));
}

/**
 * Hit-test a PDF-space point `(pdfX, pdfY)` against a page's character layout,
 * returning the nearest caret boundary `[0 .. layout.chars.length]`.
 */
export function hitTestPdfChar(
  layout: PdfPageCharLayout,
  pdfX: number,
  pdfY: number,
): PdfCaretPosition | null {
  if (layout.lines.length === 0 || layout.chars.length === 0) return null;

  // Step 1: find the best matching visual line.
  // First prefer lines whose vertical band contains pdfY (choosing the closest
  // horizontally if multiple column lines share the same Y band).
  let bestLine: PdfCharLine | null = null;
  let bestScore = Infinity;

  for (const line of layout.lines) {
    const padY = line.fontHeight * 0.35;
    const dy =
      pdfY < line.y0 - padY
        ? line.y0 - padY - pdfY
        : pdfY > line.y1 + padY
          ? pdfY - (line.y1 + padY)
          : 0;
    const dx =
      pdfX < line.x0
        ? line.x0 - pdfX
        : pdfX > line.x1
          ? pdfX - line.x1
          : 0;
    // Vertical proximity dominates; horizontal distance breaks ties (columns).
    const score = dy * 100 + dx;
    if (score < bestScore) {
      bestScore = score;
      bestLine = line;
    }
  }

  if (!bestLine) return null;

  // Step 2: find the caret boundary within the matched line.
  const firstChar = layout.chars[bestLine.startChar];
  const lastChar = layout.chars[bestLine.endChar - 1];

  if (pdfX <= firstChar.x0) {
    return { pageNumber: layout.pageNumber, charIndex: bestLine.startChar, lineIndex: bestLine.lineIndex };
  }
  if (pdfX >= lastChar.x1) {
    return { pageNumber: layout.pageNumber, charIndex: bestLine.endChar, lineIndex: bestLine.lineIndex };
  }

  let closestChar = firstChar;
  let closestDist = Infinity;
  for (let i = bestLine.startChar; i < bestLine.endChar; i += 1) {
    const ch = layout.chars[i];
    if (pdfX >= ch.x0 && pdfX <= ch.x1) {
      const mid = (ch.x0 + ch.x1) / 2;
      return {
        pageNumber: layout.pageNumber,
        lineIndex: bestLine.lineIndex,
        charIndex: pdfX < mid ? ch.index : ch.index + 1,
      };
    }
    const center = (ch.x0 + ch.x1) / 2;
    const dist = Math.abs(pdfX - center);
    if (dist < closestDist) {
      closestDist = dist;
      closestChar = ch;
    }
  }

  const mid = (closestChar.x0 + closestChar.x1) / 2;
  return {
    pageNumber: layout.pageNumber,
    lineIndex: bestLine.lineIndex,
    charIndex: pdfX < mid ? closestChar.index : closestChar.index + 1,
  };
}

/**
 * Check if a PDF-space point is close enough to any text line on the page to
 * begin a text selection (used to distinguish text clicks from margin clicks).
 */
export function isPointNearPdfText(
  layout: PdfPageCharLayout,
  pdfX: number,
  pdfY: number,
  toleranceMultiplier = 1.5,
): boolean {
  for (const line of layout.lines) {
    const padY = Math.max(line.fontHeight * toleranceMultiplier, 12);
    const padX = Math.max(line.fontHeight * toleranceMultiplier, 18);
    if (
      pdfY >= line.y0 - padY &&
      pdfY <= line.y1 + padY &&
      pdfX >= line.x0 - padX &&
      pdfX <= line.x1 + padX
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Compute the `[start, end)` word range containing `caretIndex` (for double-click).
 * Uses `Intl.Segmenter` when available for CJK/Japanese/Thai word segmentation.
 */
export function wordRangeAtPdfCaret(
  layout: PdfPageCharLayout,
  caretIndex: number,
): { start: number; end: number } | null {
  if (layout.chars.length === 0) return null;
  const charIdx = clamp(
    caretIndex >= layout.chars.length ? layout.chars.length - 1 : caretIndex,
    0,
    layout.chars.length - 1,
  );
  const targetChar = layout.chars[charIdx];
  const line = layout.lines[targetChar.lineIndex];
  if (!line) return null;

  // Build line string and map UTF-16 code unit offsets → layout char indices.
  let lineText = "";
  const offsetToCharIdx: number[] = [];
  const charIdxToOffset = new Map<number, number>();

  for (let i = line.startChar; i < line.endChar; i += 1) {
    const c = layout.chars[i];
    charIdxToOffset.set(i, lineText.length);
    for (let k = 0; k < c.char.length; k += 1) {
      offsetToCharIdx.push(i);
    }
    lineText += c.char;
    if (c.spaceAfter && i < line.endChar - 1) {
      offsetToCharIdx.push(-1);
      lineText += " ";
    }
  }

  const targetOffset = charIdxToOffset.get(charIdx) ?? 0;

  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    try {
      const segmenter = new (Intl as any).Segmenter(undefined, { granularity: "word" });
      for (const seg of segmenter.segment(lineText)) {
        const segStart = seg.index as number;
        const segEnd = segStart + (seg.segment as string).length;
        if (targetOffset >= segStart && targetOffset < segEnd) {
          let start = charIdx;
          let end = charIdx + 1;
          for (let pos = segStart; pos < segEnd; pos += 1) {
            const idx = offsetToCharIdx[pos];
            if (idx !== undefined && idx >= 0) {
              start = Math.min(start, idx);
              end = Math.max(end, idx + 1);
            }
          }
          return { start, end };
        }
      }
    } catch {
      // Fall through to simple word boundary heuristic.
    }
  }

  // Fallback: expand across contiguous word characters without spaces.
  const isWordChar = (ch: string) => /[\p{L}\p{N}_]/u.test(ch);
  let start = charIdx;
  let end = charIdx + 1;
  if (isWordChar(targetChar.char)) {
    while (start > line.startChar && !layout.chars[start - 1].spaceAfter && isWordChar(layout.chars[start - 1].char)) {
      start -= 1;
    }
    while (end < line.endChar && !layout.chars[end - 1].spaceAfter && isWordChar(layout.chars[end].char)) {
      end += 1;
    }
  }
  return { start, end };
}

/**
 * Compute the `[start, end)` line segment containing `caretIndex`, stopping at
 * wide horizontal gaps (e.g. column gutters or diagrams) so selection never
 * jumps across columns.
 */
export function lineRangeAtPdfCaret(
  layout: PdfPageCharLayout,
  caretIndex: number,
): { start: number; end: number } | null {
  if (layout.chars.length === 0) return null;
  const charIdx = clamp(
    caretIndex >= layout.chars.length ? layout.chars.length - 1 : caretIndex,
    0,
    layout.chars.length - 1,
  );
  const line = layout.lines[layout.chars[charIdx].lineIndex];
  if (!line) return null;

  let start = charIdx;
  while (start > line.startChar) {
    const prev = layout.chars[start - 1];
    const curr = layout.chars[start];
    const gap = curr.x0 - prev.x1;
    const fh = Math.max(curr.fontHeight, prev.fontHeight, line.fontHeight, 1);
    if (gap > fh * 2.5) break;
    start -= 1;
  }

  let end = charIdx + 1;
  while (end < line.endChar) {
    const curr = layout.chars[end - 1];
    const next = layout.chars[end];
    const gap = next.x0 - curr.x1;
    const fh = Math.max(curr.fontHeight, next.fontHeight, line.fontHeight, 1);
    if (gap > fh * 2.5) break;
    end += 1;
  }

  return { start, end };
}

function horizontalOverlapRatio(a: PdfCharLine, b: PdfCharLine): boolean {
  const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const minWidth = Math.max(1, Math.min(a.x1 - a.x0, b.x1 - b.x0));
  return overlap / minWidth > 0.25;
}

/**
 * Compute the `[start, end)` paragraph range containing `caretIndex` (for
 * triple/quad-click, matching Chromium/EPUB behavior). Respects vertical
 * paragraph breaks, column boundaries, and first-line indentation.
 */
export function paragraphRangeAtPdfCaret(
  layout: PdfPageCharLayout,
  caretIndex: number,
): { start: number; end: number } | null {
  if (layout.chars.length === 0) return null;
  const charIdx = clamp(
    caretIndex >= layout.chars.length ? layout.chars.length - 1 : caretIndex,
    0,
    layout.chars.length - 1,
  );
  const targetLineIdx = layout.chars[charIdx].lineIndex;
  const targetLine = layout.lines[targetLineIdx];
  if (!targetLine) return null;

  // If the line itself has a wide horizontal gap (unsplit 2-column line),
  // fall back to the contiguous horizontal segment so we don't cross columns.
  const seg = lineRangeAtPdfCaret(layout, charIdx);
  if (seg && (seg.start > targetLine.startChar || seg.end < targetLine.endChar)) {
    return seg;
  }

  let firstLineIdx = targetLineIdx;
  while (firstLineIdx > 0) {
    const prev = layout.lines[firstLineIdx - 1];
    const curr = layout.lines[firstLineIdx];
    if (prev.paragraphBreakAfter) break;
    if (!horizontalOverlapRatio(prev, curr)) break;
    const fh = Math.max(curr.fontHeight, prev.fontHeight, 1);
    // First-line indent: current line starts noticeably to the right of prev line.
    if (curr.x0 - prev.x0 > fh * 0.6) break;
    // Font size jump (e.g. heading above body).
    if (Math.abs(curr.fontHeight - prev.fontHeight) > fh * 0.35) break;
    firstLineIdx -= 1;
  }

  let lastLineIdx = targetLineIdx;
  while (lastLineIdx + 1 < layout.lines.length) {
    const curr = layout.lines[lastLineIdx];
    const next = layout.lines[lastLineIdx + 1];
    if (curr.paragraphBreakAfter) break;
    if (!horizontalOverlapRatio(curr, next)) break;
    const fh = Math.max(curr.fontHeight, next.fontHeight, 1);
    if (next.x0 - curr.x0 > fh * 0.6) break;
    if (Math.abs(curr.fontHeight - next.fontHeight) > fh * 0.35) break;
    lastLineIdx += 1;
  }

  return {
    start: layout.lines[firstLineIdx].startChar,
    end: layout.lines[lastLineIdx].endChar,
  };
}

function compareCarets(a: PdfCaretPosition, b: PdfCaretPosition): number {
  if (a.pageNumber !== b.pageNumber) return a.pageNumber - b.pageNumber;
  return a.charIndex - b.charIndex;
}

type VisualSlice = { from: number; to: number; paragraphBreakAfter?: boolean };

/**
 * Follow local line-to-line continuity rather than a fixed left/right edge.
 * Wrapped text can move sideways around a figure and finish on a short,
 * centered line. Rows in another column can be between these rows in the
 * page's flat order but have no overlapping continuation in this lane.
 */
function contiguousVisualRun(
  layout: PdfPageCharLayout,
  a: PdfCaretPosition,
  b: PdfCaretPosition,
): VisualSlice[] | null {
  if (a.lineIndex === undefined || b.lineIndex === undefined || a.lineIndex === b.lineIndex) return null;
  const lineA = layout.lines[a.lineIndex], lineB = layout.lines[b.lineIndex];
  if (!lineA || !lineB || lineA.horizontal === false || lineB.horizontal === false) return null;
  const [top, bottom] = lineA.baselineY > lineB.baselineY ? [lineA, lineB] : [lineB, lineA];
  const [start, end] = top === lineA ? [a, b] : [b, a];
  const font = Math.max(top.fontHeight, bottom.fontHeight, 1);
  if (Math.abs(top.fontHeight - bottom.fontHeight) > font * 0.3 ||
      top.baselineY - bottom.baselineY < font * 0.45) return null;

  const rows = [top, ...layout.lines.filter(line =>
    line.horizontal !== false && line.baselineY < top.baselineY &&
    line.baselineY > bottom.baselineY && Math.abs(line.fontHeight - font) <= font * 0.3
  ).sort((x, y) => y.baselineY - x.baselineY), bottom];
  const costs = rows.map(() => Infinity);
  const previous = rows.map(() => -1);
  costs[0] = 0;

  for (let i = 1; i < rows.length; i++) {
    const line = rows[i];
    for (let j = i - 1; j >= 0; j--) {
      const prior = rows[j];
      const step = (prior.baselineY - line.baselineY) / font;
      if (step > 3.2) break;
      if (step < 0.45 || !Number.isFinite(costs[j]) || !horizontalOverlapRatio(prior, line)) continue;
      const edgeShift = Math.min(Math.abs(prior.x0 - line.x0), Math.abs(prior.x1 - line.x1)) / font;
      const centerShift = Math.abs(prior.x0 + prior.x1 - line.x0 - line.x1) / (2 * font);
      // Allow a paragraph gap only when the next run is still in this lane.
      if (step > 1.95 && Math.min(edgeShift, centerShift) > 1.05) continue;
      // Penalize skipped rows and sharply shifted edges; modest local shifts
      // are normal around an illustration. Prefer following real baselines.
      const score = costs[j] + 1.4 + step * step +
        Math.min(edgeShift, centerShift) * 0.12 +
        Math.abs(line.fontHeight - prior.fontHeight) / font;
      if (score < costs[i]) {
        costs[i] = score;
        previous[i] = j;
      }
    }
  }
  if (previous.at(-1) === -1) return null;

  const chain: PdfCharLine[] = [];
  for (let i = rows.length - 1; i >= 0; i = previous[i]) chain.push(rows[i]);
  chain.reverse();
  const steps = chain.slice(1).map((line, i) => chain[i].baselineY - line.baselineY);
  const typicalStep = median(steps.filter(step => step <= 1.95 * font), font * 1.3);
  return chain.map((line, i) => ({
    from: i === 0 ? clamp(start.charIndex, line.startChar, line.endChar) : line.startChar,
    to: i === chain.length - 1 ? clamp(end.charIndex, line.startChar, line.endChar) : line.endChar,
    paragraphBreakAfter: steps[i] > typicalStep * 1.45,
  })).filter(range => range.to > range.from);
}

/**
 * Resolve a geometric selection between `anchor` and `focus` across one or more
 * pages into clean SumatraPDF-style per-line PDF rects and accurately formatted text.
 */
export function resolveGeometricSelection(
  layoutsByPage: ReadonlyMap<number, PdfPageCharLayout>,
  anchor: PdfCaretPosition,
  focus: PdfCaretPosition,
): PdfResolvedGeometricSelection | null {
  if (compareCarets(anchor, focus) === 0) return null;

  const [start, end] = compareCarets(anchor, focus) <= 0 ? [anchor, focus] : [focus, anchor];
  const pageResults: PdfSelectionPageRects[] = [];
  const pageTexts: string[] = [];

  for (let pageNum = start.pageNumber; pageNum <= end.pageNumber; pageNum += 1) {
    const layout = layoutsByPage.get(pageNum);
    if (!layout || layout.chars.length === 0) continue;

    const fromIdx = pageNum === start.pageNumber ? clamp(start.charIndex, 0, layout.chars.length) : 0;
    const toIdx = pageNum === end.pageNumber ? clamp(end.charIndex, 0, layout.chars.length) : layout.chars.length;
    if (fromIdx >= toIdx) continue;

    const visualRun = anchor.pageNumber===focus.pageNumber ? contiguousVisualRun(layout,anchor,focus) : null;
    const ranges: VisualSlice[] = visualRun ?? [{ from: fromIdx, to: toIdx }];
    const pdfRects: PdfRect[] = [];
    const lineChunks: Array<{
      lineIndex: number;
      text: string;
      firstChar: string;
      lastChar: string;
      paragraphBreakAfter: boolean;
    }> = [];

    for (const { from, to, paragraphBreakAfter } of ranges) {
      let idx = from;
      while (idx < to) {
        const lineIdx = layout.chars[idx].lineIndex;
        const line = layout.lines[lineIdx];
        let minX = Infinity;
        let maxX = -Infinity;
        let chunkText = "";
        const firstChar = layout.chars[idx].char;
        let lastChar = firstChar;

        while (idx < to && layout.chars[idx].lineIndex === lineIdx) {
          const ch = layout.chars[idx];
          minX = Math.min(minX, ch.x0);
          maxX = Math.max(maxX, ch.x1);
          chunkText += ch.char;
          lastChar = ch.char;
          const nextIdx = idx + 1;
          if (ch.spaceAfter && nextIdx < to && layout.chars[nextIdx].lineIndex === lineIdx) {
            chunkText += " ";
          }
          idx = nextIdx;
        }

        if (minX < maxX && line) {
          // Unified per-line height (y0..y1) produces crisp, non-overlapping
          // SumatraPDF-style highlight bars.
          pdfRects.push({
            x1: minX,
            y1: line.y0,
            x2: maxX,
            y2: line.y1,
          });
          lineChunks.push({
            lineIndex: lineIdx,
            text: chunkText,
            firstChar,
            lastChar,
            paragraphBreakAfter: paragraphBreakAfter ?? line.paragraphBreakAfter,
          });
        }
      }
    }

    if (pdfRects.length === 0) continue;

    // Join lines cleanly with CJK awareness and Latin de-hyphenation.
    let pageText = "";
    for (let i = 0; i < lineChunks.length; i += 1) {
      const chunk = lineChunks[i];
      if (i === 0) {
        pageText += chunk.text;
        continue;
      }
      const prev = lineChunks[i - 1];
      if (prev.paragraphBreakAfter) {
        pageText += `\n${chunk.text}`;
      } else if (
        prev.lastChar === "-" &&
        prev.text.length >= 2 &&
        /[a-zA-Z]/.test(prev.text[prev.text.length - 2]) &&
        /^[a-z]/.test(chunk.firstChar)
      ) {
        // Soft line-break hyphenation in Latin text: strip trailing hyphen.
        pageText = pageText.slice(0, -1) + chunk.text;
      } else if (isCjkOrFullwidth(prev.lastChar) || isCjkOrFullwidth(chunk.firstChar)) {
        // CJK lines wrap without inserting spaces.
        pageText += chunk.text;
      } else {
        pageText += ` ${chunk.text}`;
      }
    }

    pageResults.push({ pageNumber: pageNum, pdfRects });
    pageTexts.push(pageText);
  }

  const text = pageTexts.join("\n").trim();
  if (!text || pageResults.length === 0) return null;

  return {
    text,
    pages: pageResults,
    start,
    end,
  };
}
