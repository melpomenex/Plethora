import { validateSvgGeometry } from "../svg/geometry";
import { renderSvgToPng } from "../svg/runtime";
import { sanitizeSvg } from "../svg/sanitizer";
import {
  DEFAULT_VISUAL_BUDGET,
  type BoundingBox,
  type GeometrySummary,
  type ModelVisualCapabilities,
  type ValidationReport,
  type VisualBudget,
} from "../types";

export interface LocalVisualRepairResult {
  svg: string;
  repaired: boolean;
  actions: string[];
}

const HTML_ENTITY_REPLACEMENTS: Record<string, string> = {
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  times: "×",
  divide: "÷",
  plusmn: "±",
  deg: "°",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  theta: "θ",
  lambda: "λ",
  mu: "μ",
  pi: "π",
  sigma: "σ",
  phi: "φ",
  omega: "ω",
  Delta: "Δ",
  Sigma: "Σ",
  Omega: "Ω",
  le: "≤",
  ge: "≥",
  ne: "≠",
  approx: "≈",
  rarr: "→",
  larr: "←",
  harr: "↔",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
};

const MIN_READABLE_FONT_SIZE = 9;
const CLAMPED_FONT_SIZE = 10;

function repairXmlEntities(svg: string): { svg: string; changed: boolean } {
  let changed = false;
  let next = svg.replace(/&([a-zA-Z]+);/g, (full, name: string) => {
    if (name === "amp" || name === "lt" || name === "gt" || name === "quot" || name === "apos") {
      return full;
    }
    const replacement = HTML_ENTITY_REPLACEMENTS[name];
    if (replacement !== undefined) {
      changed = true;
      return replacement;
    }
    changed = true;
    return `&amp;${name};`;
  });

  // Escape bare ampersands not starting a valid XML entity
  const escapedBare = next.replace(
    /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g,
    () => {
      changed = true;
      return "&amp;";
    }
  );
  next = escapedBare;

  return { svg: next, changed };
}

function repairMissingXmlns(svg: string): { svg: string; changed: boolean } {
  const openMatch = /<svg\b([^>]*)>/i.exec(svg);
  if (!openMatch) return { svg, changed: false };
  if (/\bxmlns\s*=/i.test(openMatch[1])) {
    return { svg, changed: false };
  }
  const patched = svg.replace(
    /<svg\b([^>]*)>/i,
    `<svg$1 xmlns="http://www.w3.org/2000/svg">`
  );
  return { svg: patched, changed: patched !== svg };
}

function repairSmallFonts(svg: string): { svg: string; changed: boolean } {
  let changed = false;
  let next = svg.replace(
    /\bfont-size\s*=\s*(["'])(\d+(?:\.\d+)?)(px|pt)?\1/gi,
    (full, quote: string, numStr: string, unit: string | undefined) => {
      const val = Number(numStr);
      if (Number.isFinite(val) && val > 0 && val < MIN_READABLE_FONT_SIZE) {
        changed = true;
        return `font-size=${quote}${CLAMPED_FONT_SIZE}${unit ?? ""}${quote}`;
      }
      return full;
    }
  );

  next = next.replace(
    /\bfont-size\s*:\s*(\d+(?:\.\d+)?)(px|pt)?/gi,
    (full, numStr: string, unit: string | undefined) => {
      const val = Number(numStr);
      if (Number.isFinite(val) && val > 0 && val < MIN_READABLE_FONT_SIZE) {
        changed = true;
        return `font-size: ${CLAMPED_FONT_SIZE}${unit ?? "px"}`;
      }
      return full;
    }
  );

  return { svg: next, changed };
}

function repairMissingArrowMarkers(svg: string): { svg: string; changed: boolean } {
  const referencedIds = new Set<string>();
  const markerRefRe = /\bmarker-(?:start|mid|end)\s*=\s*["']url\(\s*#([^)"'\s]+)\s*\)["']/gi;
  for (const match of svg.matchAll(markerRefRe)) {
    if (match[1]) referencedIds.add(match[1]);
  }
  if (referencedIds.size === 0) return { svg, changed: false };

  const missingIds: string[] = [];
  for (const id of referencedIds) {
    const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const hasDef = new RegExp(`\\bid\\s*=\\s*["']${escapedId}["']`, "i").test(svg);
    if (!hasDef) {
      missingIds.push(id);
    }
  }
  if (missingIds.length === 0) return { svg, changed: false };

  const markerDefs = missingIds
    .map((id) => {
      const isStart = /start/i.test(id);
      const refX = isStart ? "1" : "9";
      const pathD = isStart ? "M 10 1.5 L 0 5 L 10 8.5 z" : "M 0 1.5 L 10 5 L 0 8.5 z";
      return `<marker id="${id}" viewBox="0 0 10 10" refX="${refX}" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="${pathD}" fill="#334155" /></marker>`;
    })
    .join("");

  if (/<defs\b[^>]*>/i.test(svg)) {
    const next = svg.replace(/<defs\b([^>]*)>/i, `<defs$1>${markerDefs}`);
    return { svg: next, changed: true };
  }

  const next = svg.replace(/<svg\b([^>]*)>/i, `<svg$1><defs>${markerDefs}</defs>`);
  return { svg: next, changed: next !== svg };
}

function computeExpandedViewBox(summary: GeometrySummary): BoundingBox | null {
  const vb = summary.viewBox;
  let minX = vb.x;
  let minY = vb.y;
  let maxX = vb.x + vb.width;
  let maxY = vb.y + vb.height;
  let outOfBounds = false;

  for (const obj of summary.objects) {
    const b = obj.bbox;
    if (b.x < minX) {
      minX = b.x;
      outOfBounds = true;
    }
    if (b.y < minY) {
      minY = b.y;
      outOfBounds = true;
    }
    if (b.x + b.width > maxX) {
      maxX = b.x + b.width;
      outOfBounds = true;
    }
    if (b.y + b.height > maxY) {
      maxY = b.y + b.height;
      outOfBounds = true;
    }
  }

  for (const conn of summary.connectors) {
    for (const [cx, cy] of [
      [conn.x1, conn.y1],
      [conn.x2, conn.y2],
    ]) {
      if (cx < minX) {
        minX = cx;
        outOfBounds = true;
      }
      if (cy < minY) {
        minY = cy;
        outOfBounds = true;
      }
      if (cx > maxX) {
        maxX = cx;
        outOfBounds = true;
      }
      if (cy > maxY) {
        maxY = cy;
        outOfBounds = true;
      }
    }
  }

  if (!outOfBounds) return null;

  const pad = 16;
  const x = Math.floor(minX < vb.x ? minX - pad : vb.x);
  const y = Math.floor(minY < vb.y ? minY - pad : vb.y);
  const right = Math.ceil(maxX > vb.x + vb.width ? maxX + pad : vb.x + vb.width);
  const bottom = Math.ceil(maxY > vb.y + vb.height ? maxY + pad : vb.y + vb.height);

  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
  };
}

function repairOutOfBoundsViewBox(
  svg: string,
  report?: ValidationReport
): { svg: string; changed: boolean } {
  const summary = report?.geometrySummary;
  if (!summary) return { svg, changed: false };

  const expanded = computeExpandedViewBox(summary);
  if (!expanded) return { svg, changed: false };

  const vbString = `${expanded.x} ${expanded.y} ${expanded.width} ${expanded.height}`;
  const openMatch = /<svg\b([^>]*)>/i.exec(svg);
  if (!openMatch) return { svg, changed: false };

  if (/\bviewBox\s*=\s*["'][^"']*["']/i.test(openMatch[1])) {
    const next = svg.replace(
      /(<svg\b[^>]*\bviewBox\s*=\s*)(["'])[^"']*\2/i,
      `$1"${vbString}"`
    );
    return { svg: next, changed: next !== svg };
  }

  const next = svg.replace(/<svg\b([^>]*)>/i, `<svg$1 viewBox="${vbString}">`);
  return { svg: next, changed: next !== svg };
}

/**
 * Tier 2 zero-inference local auto-repair for SVG diagrams:
 * - Fixes missing `xmlns`
 * - Fixes HTML/bare XML entities
 * - Expands out-of-bounds `viewBox` when geometry summary shows clipped marks
 * - Clamps unreadable small font sizes (< 9px -> 10px)
 * - Injects missing arrow `<marker>` definitions
 */
export function applyLocalVisualRepairs(
  svg: string,
  report?: ValidationReport
): LocalVisualRepairResult {
  if (!svg || typeof svg !== "string") {
    return { svg: "", repaired: false, actions: [] };
  }

  let current = svg.trim();
  const actions: string[] = [];

  const xmlnsRes = repairMissingXmlns(current);
  if (xmlnsRes.changed) {
    current = xmlnsRes.svg;
    actions.push("added_xmlns");
  }

  const entityRes = repairXmlEntities(current);
  if (entityRes.changed) {
    current = entityRes.svg;
    actions.push("repaired_entities");
  }

  const fontRes = repairSmallFonts(current);
  if (fontRes.changed) {
    current = fontRes.svg;
    actions.push("clamped_small_fonts");
  }

  const markerRes = repairMissingArrowMarkers(current);
  if (markerRes.changed) {
    current = markerRes.svg;
    actions.push("added_missing_marker_defs");
  }

  const viewBoxRes = repairOutOfBoundsViewBox(current, report);
  if (viewBoxRes.changed) {
    current = viewBoxRes.svg;
    actions.push("expanded_viewbox");
  }

  return {
    svg: current,
    repaired: actions.length > 0,
    actions,
  };
}

export interface VisualRevisionPrompt {
  systemPrompt: string;
  userPrompt: string;
  imageDataUrl?: string;
  maxTokens: number;
  signal?: AbortSignal;
}

export interface BoundedVisualRevisionOptions {
  svg: string;
  report: ValidationReport;
  capabilities: ModelVisualCapabilities;
  budget?: Partial<VisualBudget>;
  allowVisionPreview?: boolean;
  proseContext?: string;
  signal?: AbortSignal;
  enforcePrivacy?: () => Promise<boolean>;
  reviseWithModel: (
    prompt: VisualRevisionPrompt
  ) => Promise<{ svg?: string; text?: string; tokensUsed?: number }>;
}

export interface BoundedVisualRevisionResult {
  svg: string;
  report: ValidationReport;
  revisionsUsed: number;
  improved: boolean;
  aborted?: boolean;
  privacyBlocked?: boolean;
  error?: string;
}

function extractSvgFromResponse(response: { svg?: string; text?: string }): string | null {
  const raw = (response.svg ?? response.text ?? "").trim();
  if (!raw) return null;
  const match = raw.match(/<svg\b[\s\S]*?<\/svg>/i);
  return match ? match[0] : null;
}

function formatConciseDiagnostics(report: ValidationReport): string {
  const issueLines = report.issues.slice(0, 12).map((issue, idx) => {
    const objs = issue.objects?.length ? ` [${issue.objects.join(", ")}]` : "";
    return `${idx + 1}. (${issue.severity}/${issue.code})${objs}: ${issue.suggestion}`;
  });

  const summary = report.geometrySummary;
  const geomLine = summary
    ? `ViewBox: (${summary.viewBox.x}, ${summary.viewBox.y}, ${summary.viewBox.width}x${summary.viewBox.height}), Elements: ${summary.elementCount}, Texts: ${summary.textCount}, Objects: ${summary.objects
        .slice(0, 12)
        .map(
          (o) =>
            `${o.id}(${o.tag}@${Math.round(o.bbox.x)},${Math.round(o.bbox.y)},${Math.round(o.bbox.width)}x${Math.round(o.bbox.height)})`
        )
        .join("; ")}`
    : "No geometry summary available.";

  return [
    `Status: ${report.status}, Score: ${report.visualQualityScore}/100`,
    geomLine,
    issueLines.length > 0 ? `Issues:\n${issueLines.join("\n")}` : "No issues listed.",
  ].join("\n");
}

function isBetterReport(candidate: ValidationReport, current: ValidationReport): boolean {
  if (!current.structuralValid && candidate.structuralValid) return true;
  if (current.structuralValid && !candidate.structuralValid) return false;
  const currentErrors = current.issues.filter((i) => i.severity === "error").length;
  const candidateErrors = candidate.issues.filter((i) => i.severity === "error").length;
  if (candidateErrors < currentErrors) return true;
  if (candidateErrors > currentErrors) return false;
  return candidate.visualQualityScore > current.visualQualityScore;
}

/**
 * Tier 3 bounded model-assisted visual revision.
 * Sends concise diagnostics + geometry summary (or rasterized PNG when vision is
 * enabled & permitted), respects `VisualBudget.maxRevisions` and `AbortSignal`,
 * and preserves the prior SVG on failure.
 */
export async function runBoundedVisualRevision(
  options: BoundedVisualRevisionOptions
): Promise<BoundedVisualRevisionResult> {
  const budget: VisualBudget = {
    ...DEFAULT_VISUAL_BUDGET,
    ...options.budget,
  };

  let bestSvg = options.svg;
  const seen = new Set([bestSvg.trim()]);
  let bestReport = options.report;
  let revisionsUsed = 0;
  let improved = false;

  if (bestReport.status === "valid" || budget.maxRevisions <= 0) {
    return { svg: bestSvg, report: bestReport, revisionsUsed: 0, improved: false };
  }

  for (let attempt = 0; attempt < budget.maxRevisions; attempt++) {
    if (options.signal?.aborted) {
      return {
        svg: bestSvg,
        report: bestReport,
        revisionsUsed,
        improved,
        aborted: true,
      };
    }

    if (options.enforcePrivacy) {
      const allowed = await options.enforcePrivacy();
      if (!allowed) {
        return {
          svg: bestSvg,
          report: bestReport,
          revisionsUsed,
          improved,
          privacyBlocked: true,
        };
      }
    }

    let imageDataUrl: string | undefined;
    if (options.capabilities.vision && options.allowVisionPreview) {
      try {
        const rendered = await renderSvgToPng(bestSvg, {
          signal: options.signal,
          timeoutMs: budget.renderTimeoutMs,
        });
        imageDataUrl = rendered.dataUrl;
      } catch {
        // Headless/non-DOM or render failure: fall back cleanly to text diagnostics.
      }
    }

    const diagnostics = formatConciseDiagnostics(bestReport);
    const systemPrompt =
      "You are repairing an SVG diagram. Return only a single valid <svg>...</svg> element fixing the listed layout, overlap, clipping, or structural issues while preserving the diagram's meaning.";
    const userPrompt = [
      diagnostics,
      options.proseContext ? `Context: ${options.proseContext.slice(0, 400)}` : "",
      `Current SVG:\n${bestSvg}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    try {
      revisionsUsed++;
      const response = await options.reviseWithModel({
        systemPrompt,
        userPrompt,
        imageDataUrl,
        maxTokens: budget.maxTokens,
        signal: options.signal,
      });

      const extracted = extractSvgFromResponse(response);
      if (!extracted) continue;

      if (seen.has(extracted.trim())) break;
      seen.add(extracted.trim());
      const localFixed = applyLocalVisualRepairs(extracted);
      let sanitized = sanitizeSvg(localFixed.svg);
      if (!sanitized.valid) continue;

      let candidateReport = validateSvgGeometry(sanitized.sanitizedSvg);
      if (candidateReport.geometrySummary) {
        const postRepair = applyLocalVisualRepairs(sanitized.sanitizedSvg, candidateReport);
        if (postRepair.repaired) {
          const reSanitized = sanitizeSvg(postRepair.svg);
          if (reSanitized.valid) {
            sanitized = reSanitized;
            candidateReport = validateSvgGeometry(sanitized.sanitizedSvg);
          }
        }
      }
      if (isBetterReport(candidateReport, bestReport)) {
        bestSvg = sanitized.sanitizedSvg;
        bestReport = candidateReport;
        improved = true;
        if (bestReport.status === "valid") {
          break;
        }
      }
    } catch (err) {
      const aborted =
        options.signal?.aborted ||
        (err instanceof Error && err.name === "AbortError");
      return {
        svg: bestSvg,
        report: bestReport,
        revisionsUsed,
        improved,
        aborted,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  return {
    svg: bestSvg,
    report: bestReport,
    revisionsUsed,
    improved,
  };
}
