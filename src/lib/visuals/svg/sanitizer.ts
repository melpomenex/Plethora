import type { ValidationIssue, VisualDimensions } from "../types";

export const DEFAULT_MAX_SVG_BYTES = 256 * 1024;
export const MAX_SVG_ELEMENTS = 1500;
export const MAX_SVG_NESTING_DEPTH = 24;
export const MAX_SVG_PATH_COMMANDS = 4000;
export const MAX_SVG_COORD = 100_000;
export const MIN_SVG_COORD = -100_000;
export const DEFAULT_VIEWBOX_WIDTH = 600;
export const DEFAULT_VIEWBOX_HEIGHT = 400;

export const ALLOWED_SVG_ELEMENTS = new Set([
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "marker",
  "clipPath",
  "mask",
  "linearGradient",
  "radialGradient",
  "stop",
  "pattern",
  "filter",
  "feBlend",
  "feColorMatrix",
  "feComposite",
  "feDropShadow",
  "feFlood",
  "feGaussianBlur",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "style",
  "title",
  "desc",
  "path",
  "line",
  "polyline",
  "polygon",
  "rect",
  "circle",
  "ellipse",
  "text",
  "tspan",
  "textPath",
]);

const RENDERABLE_MARK_ELEMENTS = new Set([
  "path",
  "line",
  "polyline",
  "polygon",
  "rect",
  "circle",
  "ellipse",
  "text",
  "use",
]);

const FORBIDDEN_ELEMENTS = new Set([
  "script",
  "foreignObject",
  "iframe",
  "object",
  "embed",
  "audio",
  "video",
  "animate",
  "animateMotion",
  "animateTransform",
  "animateColor",
  "set",
  "handler",
]);

const ALLOWED_ATTRIBUTES = new Set([
  "id",
  "class",
  "style",
  "xmlns",
  "xmlns:xlink",
  "viewBox",
  "width",
  "height",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "dx",
  "dy",
  "d",
  "points",
  "transform",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-miterlimit",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "alignment-baseline",
  "letter-spacing",
  "word-spacing",
  "marker-start",
  "marker-mid",
  "marker-end",
  "markerWidth",
  "markerHeight",
  "refX",
  "refY",
  "orient",
  "markerUnits",
  "clip-path",
  "clip-rule",
  "clipPathUnits",
  "mask",
  "maskUnits",
  "maskContentUnits",
  "gradientUnits",
  "gradientTransform",
  "spreadMethod",
  "offset",
  "stop-color",
  "stop-opacity",
  "patternUnits",
  "patternContentUnits",
  "patternTransform",
  "preserveAspectRatio",
  "href",
  "xlink:href",
  "fx",
  "fy",
  "fr",
  "filter",
  "stdDeviation",
  "in",
  "in2",
  "result",
  "mode",
  "values",
  "type",
  "flood-color",
  "flood-opacity",
  "operator",
  "k1",
  "k2",
  "k3",
  "k4",
  "startOffset",
  "method",
  "spacing",
  "vector-effect",
  "shape-rendering",
  "text-rendering",
  "paint-order",
  "baseline-shift",
  "role",
  "aria-label",
  "aria-hidden",
  "data-overlap",
  "data-semantic-role",
  "data-object-id",
  "data-from",
  "data-to",
]);

const COORD_ATTRIBUTES = new Set([
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "dx",
  "dy",
  "refX",
  "refY",
  "markerWidth",
  "markerHeight",
]);

export interface SanitizedSvgStats {
  byteLength: number;
  elementCount: number;
  maxDepth: number;
  pathCommandCount: number;
  renderableMarkCount: number;
}

export interface SanitizedSvgResult {
  valid: boolean;
  sanitizedSvg: string;
  dimensions: VisualDimensions;
  issues: ValidationIssue[];
  stats: SanitizedSvgStats;
}

interface ParsedSvgNode {
  tag: string;
  attrs: Map<string, string>;
  children: ParsedSvgNode[];
  textContent: string;
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: "\u00A0",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  bull: "•",
  hellip: "…",
  times: "×",
  divide: "÷",
  minus: "−",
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
};

const VALID_XML_ENTITIES = new Set(["amp", "lt", "gt", "quot", "apos"]);

function preflightRepairSvg(rawSvg: string): string {
  let repaired = rawSvg.trim();

  // Strip optional UTF-8 BOM, XML declaration, and harmless <metadata> blocks
  repaired = repaired.replace(/^\uFEFF/, "");
  repaired = repaired.replace(/^<\?xml[^?]*\?>\s*/i, "");
  repaired = repaired.replace(/<metadata\b[^>]*>[\s\S]*?<\/metadata>/gi, "");

  // Normalize &nbsp; and common HTML entities to Unicode characters, plus bare &
  repaired = repaired.replace(
    /&([a-zA-Z][a-zA-Z0-9]*|#\d+|#x[0-9a-fA-F]+);|&/g,
    (match, entityName?: string) => {
      if (!entityName) {
        return "&amp;";
      }
      if (entityName.startsWith("#") || VALID_XML_ENTITIES.has(entityName)) {
        return match;
      }
      const mapped = NAMED_HTML_ENTITIES[entityName];
      return mapped ?? `&amp;${entityName};`;
    }
  );

  // Escape bare '<' in text (e.g. "ΔG < 0" or "x <5") that cannot start an XML tag
  repaired = repaired.replace(/<(?=\s|[\d=])/g, "&lt;");

  return repaired;
}

function parseNumericLength(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px)?$/i.exec(trimmed);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function isFiniteCoordInRange(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value >= MIN_SVG_COORD &&
    value <= MAX_SVG_COORD
  );
}

function parseViewBox(raw: string | undefined): {
  valid: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
} | null {
  if (!raw) return null;
  const parts = raw
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length !== 4 || parts.some((n) => !isFiniteCoordInRange(n))) {
    return { valid: false, x: 0, y: 0, width: 0, height: 0 };
  }
  const [x, y, width, height] = parts;
  if (width <= 0 || height <= 0) {
    return { valid: false, x, y, width, height };
  }
  return { valid: true, x, y, width, height };
}

function hasUnsafeUrlOrCss(value: string, attrName: string): string | null {
  const lower = value.toLowerCase();

  // The browser decodes character references and CSS escapes after this parser.
  // Restrict presentation syntax before handing attributes to the DOM.
  if (value.includes("\\") || value.includes("/*") || /&#(?:x[0-9a-f]+|[0-9]+);?/i.test(value)) {
    return "Encoded or escaped attribute syntax is forbidden";
  }
  if (/\b(?:image-set|image|cross-fade|var|attr)\s*\(/i.test(value)) {
    return "Dynamic CSS resources are forbidden";
  }
  if (attrName === "style") {
    for (const declaration of value.split(";")) {
      if (!declaration.trim()) continue;
      const property = declaration.split(":")[0].trim().toLowerCase();
      if (!/^(?:fill|stroke|font|text|stop|opacity|color|dominant-baseline|letter-spacing|word-spacing|alignment-baseline|baseline-shift|visibility|display|marker|vector-effect|shape-rendering|paint-order|mix-blend-mode|isolation|white-space|overflow|background|clip-path|mask|filter|user-select|pointer-events|cursor)(?:-[a-z-]+)?$/.test(property)) {
        return "Only SVG presentation styles are allowed";
      }
    }
  }

  if (/javascript\s*:/i.test(lower)) {
    return "javascript: URI is forbidden";
  }
  if (/data\s*:\s*text\/html/i.test(lower)) {
    return "data:text/html URI is forbidden";
  }
  if (/vbscript\s*:/i.test(lower)) {
    return "vbscript: URI is forbidden";
  }

  // Reject external protocols in href, xlink:href, src, or url(...)
  if (
    attrName === "href" ||
    attrName === "xlink:href" ||
    attrName === "src"
  ) {
    const trimmed = value.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      return `External or non-fragment reference "${trimmed}" is not allowed in ${attrName}`;
    }
  }

  const isStandardSvgNs =
    (attrName === "xmlns" && value.trim() === "http://www.w3.org/2000/svg") ||
    (attrName === "xmlns:xlink" && value.trim() === "http://www.w3.org/1999/xlink");

  if (!isStandardSvgNs && /(?:https?|file):\/\//i.test(lower)) {
    return `External URL reference is forbidden in ${attrName}`;
  }

  // Check url(...) occurrences
  const urlMatches = value.matchAll(/url\s*\(([^)]*)\)/gi);
  for (const m of urlMatches) {
    const inner = m[1].trim().replace(/^['"]|['"]$/g, "");
    if (!inner.startsWith("#")) {
      return `Unsafe url(${inner}) in ${attrName}; only local #id references are allowed`;
    }
  }

  // Check CSS @import and expression()
  if (attrName === "style") {
    if (/@import/i.test(lower)) {
      return "CSS @import is forbidden";
    }
    if (/expression\s*\(/i.test(lower)) {
      return "CSS expression() is forbidden";
    }
    if (/url\s*\(/i.test(lower)) {
      // Even local url() in style is checked above; reject non-#id or any external
      for (const m of value.matchAll(/url\s*\(([^)]*)\)/gi)) {
        const inner = m[1].trim().replace(/^['"]|['"]$/g, "");
        if (!inner.startsWith("#")) {
          return `Unsafe CSS url(${inner}) in style`;
        }
      }
    }
  }

  return null;
}

function countPathCommands(d: string): { count: number; outOfRange: boolean } {
  let count = 0;
  let outOfRange = false;

  const cmdMatches = d.match(/[a-zA-Z]/g);
  if (cmdMatches) {
    count = cmdMatches.length;
  }

  const numMatches = d.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi);
  if (numMatches) {
    for (const token of numMatches) {
      const n = Number(token);
      if (!isFiniteCoordInRange(n)) {
        outOfRange = true;
        break;
      }
    }
  }

  return { count, outOfRange };
}

function parseAttributes(
  rawAttrs: string,
  tag: string,
  issues: ValidationIssue[]
): Map<string, string> | null {
  const attrs = new Map<string, string>();
  const attrRegex =
    /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const between = rawAttrs.slice(lastIndex, match.index).trim();
    if (between.length > 0) {
      issues.push({
        code: "MALFORMED_XML_ATTRIBUTE",
        severity: "error",
        category: "structural",
        suggestion: `Malformed attribute syntax near "${between}" on <${tag}>.`,
      });
      return null;
    }
    lastIndex = attrRegex.lastIndex;

    const name = match[1];
    const value = match[2] ?? match[3] ?? "";
    const lowerName = name.toLowerCase();

    if (lowerName.startsWith("on")) {
      issues.push({
        code: "FORBIDDEN_EVENT_ATTRIBUTE",
        severity: "error",
        category: "security",
        suggestion: `Event handler attribute "${name}" is forbidden.`,
      });
      return null;
    }

    const unsafeReason = hasUnsafeUrlOrCss(value, lowerName);
    if (unsafeReason) {
      issues.push({
        code: "FORBIDDEN_URI_OR_CSS",
        severity: "error",
        category: "security",
        suggestion: `${unsafeReason} on <${tag}>.`,
      });
      return null;
    }

    if (!ALLOWED_ATTRIBUTES.has(name) && !name.startsWith("data-")) {
      // Strip non-allowlisted presentation/unknown attributes? Or allow harmless ones?
      // Strict allowlist: skip unknown attributes with info or reject dangerous ones.
      continue;
    }

    if (COORD_ATTRIBUTES.has(name)) {
      const num = parseNumericLength(value) ?? Number(value);
      if (
        value.trim() !== "" &&
        !/%$/.test(value.trim()) &&
        !/^auto$/i.test(value.trim()) &&
        !isFiniteCoordInRange(num)
      ) {
        issues.push({
          code: "COORDINATE_OUT_OF_RANGE",
          severity: "error",
          category: "structural",
          suggestion: `Coordinate attribute ${name}="${value}" on <${tag}> must be finite and within [${MIN_SVG_COORD}, ${MAX_SVG_COORD}].`,
        });
        return null;
      }
    }

    attrs.set(name, value);
  }

  const trailing = rawAttrs.slice(lastIndex).trim();
  if (trailing.length > 0) {
    issues.push({
      code: "MALFORMED_XML_ATTRIBUTE",
      severity: "error",
      category: "structural",
      suggestion: `Malformed trailing attribute syntax "${trailing}" on <${tag}>.`,
    });
    return null;
  }

  return attrs;
}

function parseSvgXml(
  svg: string,
  issues: ValidationIssue[]
): { root: ParsedSvgNode | null; elementCount: number; maxDepth: number } {
  const stack: ParsedSvgNode[] = [];
  let root: ParsedSvgNode | null = null;
  let elementCount = 0;
  let maxDepth = 0;

  let pos = 0;
  const len = svg.length;

  while (pos < len) {
    const lt = svg.indexOf("<", pos);
    if (lt === -1) {
      const text = svg.slice(pos).trim();
      if (text && stack.length > 0) {
        stack[stack.length - 1].textContent += svg.slice(pos);
      }
      break;
    }

    if (lt > pos && stack.length > 0) {
      const chunk = svg.slice(pos, lt);
      if (chunk.trim()) {
        stack[stack.length - 1].textContent += chunk;
      }
    }

    // Comments
    if (svg.startsWith("<!--", lt)) {
      const endComment = svg.indexOf("-->", lt + 4);
      if (endComment === -1) {
        issues.push({
          code: "MALFORMED_XML",
          severity: "error",
          category: "structural",
          suggestion: "Unterminated XML comment.",
        });
        return { root: null, elementCount, maxDepth };
      }
      pos = endComment + 3;
      continue;
    }

    // Reject DOCTYPE / ENTITY / processing instructions
    if (svg.startsWith("<!", lt) || svg.startsWith("<?", lt)) {
      issues.push({
        code: "FORBIDDEN_XML_CONSTRUCT",
        severity: "error",
        category: "security",
        suggestion: "DOCTYPE, ENTITY, CDATA, and processing instructions are forbidden in SVG.",
      });
      return { root: null, elementCount, maxDepth };
    }

    const gt = svg.indexOf(">", lt + 1);
    if (gt === -1) {
      issues.push({
        code: "MALFORMED_XML",
        severity: "error",
        category: "structural",
        suggestion: "Unterminated XML tag.",
      });
      return { root: null, elementCount, maxDepth };
    }

    const tagBody = svg.slice(lt + 1, gt).trim();
    pos = gt + 1;

    if (!tagBody) {
      issues.push({
        code: "MALFORMED_XML",
        severity: "error",
        category: "structural",
        suggestion: "Empty XML tag <>.",
      });
      return { root: null, elementCount, maxDepth };
    }

    // Closing tag
    if (tagBody.startsWith("/")) {
      const closeName = tagBody.slice(1).trim();
      const top = stack.pop();
      if (!top || top.tag !== closeName) {
        issues.push({
          code: "MALFORMED_XML",
          severity: "error",
          category: "structural",
          suggestion: `Mismatched closing tag </${closeName}>${top ? ` (expected </${top.tag}>)` : ""}.`,
        });
        return { root: null, elementCount, maxDepth };
      }
      continue;
    }

    const selfClosing = tagBody.endsWith("/");
    const cleanBody = selfClosing ? tagBody.slice(0, -1).trim() : tagBody;
    const spaceIdx = cleanBody.search(/\s/);
    const tagName = spaceIdx === -1 ? cleanBody : cleanBody.slice(0, spaceIdx);
    const rawAttrs = spaceIdx === -1 ? "" : cleanBody.slice(spaceIdx + 1);

    if (FORBIDDEN_ELEMENTS.has(tagName) || tagName.toLowerCase().startsWith("animate")) {
      issues.push({
        code: "FORBIDDEN_ELEMENT",
        severity: "error",
        category: "security",
        suggestion: `Element <${tagName}> is forbidden for security reasons.`,
      });
      return { root: null, elementCount, maxDepth };
    }

    if (!ALLOWED_SVG_ELEMENTS.has(tagName)) {
      issues.push({
        code: "DISALLOWED_ELEMENT",
        severity: "error",
        category: "security",
        suggestion: `Element <${tagName}> is not in the SVG allowlist.`,
      });
      return { root: null, elementCount, maxDepth };
    }

    elementCount += 1;
    if (elementCount > MAX_SVG_ELEMENTS) {
      issues.push({
        code: "ELEMENT_LIMIT_EXCEEDED",
        severity: "error",
        category: "structural",
        suggestion: `SVG exceeds maximum element limit of ${MAX_SVG_ELEMENTS}.`,
      });
      return { root: null, elementCount, maxDepth };
    }

    const depth = stack.length + 1;
    if (depth > maxDepth) {
      maxDepth = depth;
    }
    if (depth > MAX_SVG_NESTING_DEPTH) {
      issues.push({
        code: "NESTING_DEPTH_EXCEEDED",
        severity: "error",
        category: "structural",
        suggestion: `SVG exceeds maximum nesting depth of ${MAX_SVG_NESTING_DEPTH}.`,
      });
      return { root: null, elementCount, maxDepth };
    }

    const attrs = parseAttributes(rawAttrs, tagName, issues);
    if (!attrs) {
      return { root: null, elementCount, maxDepth };
    }

    const node: ParsedSvgNode = {
      tag: tagName,
      attrs,
      children: [],
      textContent: "",
    };

    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else if (!root) {
      root = node;
    } else {
      issues.push({
        code: "MULTIPLE_ROOT_ELEMENTS",
        severity: "error",
        category: "structural",
        suggestion: "SVG must have a single root <svg> element.",
      });
      return { root: null, elementCount, maxDepth };
    }

    if (!selfClosing) {
      stack.push(node);
    }
  }

  if (stack.length > 0) {
    issues.push({
      code: "MALFORMED_XML",
      severity: "error",
      category: "structural",
      suggestion: `Unclosed tag <${stack[stack.length - 1].tag}>.`,
    });
    return { root: null, elementCount, maxDepth };
  }

  if (!root || root.tag !== "svg") {
    issues.push({
      code: "MISSING_SVG_ROOT",
      severity: "error",
      category: "structural",
      suggestion: "Root element must be <svg>.",
    });
    return { root: null, elementCount, maxDepth };
  }

  return { root, elementCount, maxDepth };
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function serializeSvgNode(node: ParsedSvgNode): string {
  const attrParts: string[] = [];
  for (const [k, v] of node.attrs.entries()) {
    attrParts.push(`${k}="${escapeXmlAttr(v)}"`);
  }
  const attrStr = attrParts.length > 0 ? " " + attrParts.join(" ") : "";

  if (node.children.length === 0 && !node.textContent) {
    return `<${node.tag}${attrStr} />`;
  }

  const childrenStr = node.children.map(serializeSvgNode).join("");
  const textStr = node.textContent ? escapeXmlText(node.textContent) : "";
  return `<${node.tag}${attrStr}>${textStr}${childrenStr}</${node.tag}>`;
}

function checkUseCycles(root: ParsedSvgNode, issues: ValidationIssue[]): void {
  const idToNode = new Map<string, ParsedSvgNode>();
  const collectIds = (node: ParsedSvgNode) => {
    const id = node.attrs.get("id");
    if (id) idToNode.set(id, node);
    for (const child of node.children) {
      collectIds(child);
    }
  };
  collectIds(root);

  const visiting = new Set<string>();
  const visited = new Set<string>();

  const dfsUse = (node: ParsedSvgNode) => {
    if (node.tag === "use") {
      const ref = node.attrs.get("href") ?? node.attrs.get("xlink:href") ?? "";
      if (ref.startsWith("#")) {
        const targetId = ref.slice(1);
        if (visiting.has(targetId)) {
          issues.push({
            code: "USE_CYCLE_DETECTED",
            severity: "error",
            category: "structural",
            objects: [targetId],
            suggestion: `Cyclic <use> reference detected for #${targetId}.`,
          });
          return;
        }
        const target = idToNode.get(targetId);
        if (target && !visited.has(targetId)) {
          visiting.add(targetId);
          dfsUse(target);
          visiting.delete(targetId);
          visited.add(targetId);
        }
      }
    }
    for (const child of node.children) {
      dfsUse(child);
    }
  };

  dfsUse(root);
}

export function sanitizeSvg(
  rawSvg: string,
  options?: { maxBytes?: number; allowEmpty?: boolean }
): SanitizedSvgResult {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_SVG_BYTES;
  const allowEmpty = options?.allowEmpty ?? false;
  const issues: ValidationIssue[] = [];

  const defaultDims: VisualDimensions = {
    width: DEFAULT_VIEWBOX_WIDTH,
    height: DEFAULT_VIEWBOX_HEIGHT,
    viewBox: `0 0 ${DEFAULT_VIEWBOX_WIDTH} ${DEFAULT_VIEWBOX_HEIGHT}`,
  };

  if (typeof rawSvg !== "string" || !rawSvg.trim()) {
    issues.push({
      code: "EMPTY_SVG_INPUT",
      severity: "error",
      category: "structural",
      suggestion: "SVG input is empty.",
    });
    return {
      valid: false,
      sanitizedSvg: "",
      dimensions: defaultDims,
      issues,
      stats: {
        byteLength: 0,
        elementCount: 0,
        maxDepth: 0,
        pathCommandCount: 0,
        renderableMarkCount: 0,
      },
    };
  }

  const byteLength = new TextEncoder().encode(rawSvg).byteLength;
  if (byteLength > maxBytes) {
    issues.push({
      code: "SVG_TOO_LARGE",
      severity: "error",
      category: "structural",
      suggestion: `SVG size (${byteLength} bytes) exceeds limit (${maxBytes} bytes).`,
    });
    return {
      valid: false,
      sanitizedSvg: "",
      dimensions: defaultDims,
      issues,
      stats: {
        byteLength,
        elementCount: 0,
        maxDepth: 0,
        pathCommandCount: 0,
        renderableMarkCount: 0,
      },
    };
  }

  const lowerRaw = rawSvg.toLowerCase();
  if (lowerRaw.includes("<!doctype") || lowerRaw.includes("<!entity")) {
    issues.push({
      code: "FORBIDDEN_XML_CONSTRUCT",
      severity: "error",
      category: "security",
      suggestion: "<!DOCTYPE> and <!ENTITY> declarations are forbidden.",
    });
    return {
      valid: false,
      sanitizedSvg: "",
      dimensions: defaultDims,
      issues,
      stats: {
        byteLength,
        elementCount: 0,
        maxDepth: 0,
        pathCommandCount: 0,
        renderableMarkCount: 0,
      },
    };
  }

  const repaired = preflightRepairSvg(rawSvg);
  const { root, elementCount, maxDepth } = parseSvgXml(repaired, issues);

  if (!root || issues.some((i) => i.severity === "error")) {
    return {
      valid: false,
      sanitizedSvg: "",
      dimensions: defaultDims,
      issues,
      stats: {
        byteLength,
        elementCount,
        maxDepth,
        pathCommandCount: 0,
        renderableMarkCount: 0,
      },
    };
  }

  // Ensure xmlns
  if (!root.attrs.has("xmlns")) {
    root.attrs.set("xmlns", "http://www.w3.org/2000/svg");
  }

  // Normalize viewBox and dimensions
  const rawWidth = parseNumericLength(root.attrs.get("width"));
  const rawHeight = parseNumericLength(root.attrs.get("height"));
  const parsedVb = parseViewBox(root.attrs.get("viewBox"));

  if (parsedVb && !parsedVb.valid) {
    issues.push({
      code: "INVALID_VIEWBOX",
      severity: "error",
      category: "structural",
      suggestion: `Invalid viewBox="${root.attrs.get("viewBox")}".`,
    });
    return {
      valid: false,
      sanitizedSvg: "",
      dimensions: defaultDims,
      issues,
      stats: {
        byteLength,
        elementCount,
        maxDepth,
        pathCommandCount: 0,
        renderableMarkCount: 0,
      },
    };
  }

  const vbWidth = parsedVb ? parsedVb.width : rawWidth ?? DEFAULT_VIEWBOX_WIDTH;
  const vbHeight = parsedVb ? parsedVb.height : rawHeight ?? DEFAULT_VIEWBOX_HEIGHT;
  const vbX = parsedVb ? parsedVb.x : 0;
  const vbY = parsedVb ? parsedVb.y : 0;
  const normalizedViewBox = `${vbX} ${vbY} ${vbWidth} ${vbHeight}`;
  if (!parsedVb) {
    root.attrs.set("viewBox", normalizedViewBox);
  }

  const dimensions: VisualDimensions = {
    width: rawWidth ?? vbWidth,
    height: rawHeight ?? vbHeight,
    viewBox: normalizedViewBox,
  };

  // Traverse for path command limits, renderable marks, and <use> cycles
  let pathCommandCount = 0;
  let renderableMarkCount = 0;

  const walk = (node: ParsedSvgNode) => {
    if (RENDERABLE_MARK_ELEMENTS.has(node.tag)) {
      renderableMarkCount += 1;
    }
    if (node.tag === "style" && node.textContent) {
      const css = node.textContent;
      const hasExternalUrl = Array.from(css.matchAll(/url\s*\(([^)]*)\)/gi)).some((m) => {
        const inner = m[1].trim().replace(/^['"]|['"]$/g, "");
        return !inner.startsWith("#");
      });
      const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
      if (
        hasExternalUrl ||
        /@import|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|(?:https?|file):\/\/|\\/i.test(cssNoComments)
      ) {
        issues.push({
          code: "FORBIDDEN_URI_OR_CSS",
          severity: "error",
          category: "security",
          suggestion: "Unsafe CSS construct inside <style>.",
        });
      }
    }
    if (node.tag === "path") {
      const d = node.attrs.get("d") ?? "";
      const { count, outOfRange } = countPathCommands(d);
      pathCommandCount += count;
      if (outOfRange) {
        issues.push({
          code: "COORDINATE_OUT_OF_RANGE",
          severity: "error",
          category: "structural",
          objects: node.attrs.get("id") ? [node.attrs.get("id")!] : undefined,
          suggestion: `Path coordinates must be finite and within [${MIN_SVG_COORD}, ${MAX_SVG_COORD}].`,
        });
      }
    }
    if (node.tag === "polygon" || node.tag === "polyline") {
      const pts = node.attrs.get("points") ?? "";
      const nums = pts.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) ?? [];
      for (const n of nums) {
        if (!isFiniteCoordInRange(Number(n))) {
          issues.push({
            code: "COORDINATE_OUT_OF_RANGE",
            severity: "error",
            category: "structural",
            objects: node.attrs.get("id") ? [node.attrs.get("id")!] : undefined,
            suggestion: `Points on <${node.tag}> must be finite and within [${MIN_SVG_COORD}, ${MAX_SVG_COORD}].`,
          });
          break;
        }
      }
    }
    for (const child of node.children) {
      walk(child);
    }
  };
  walk(root);

  if (pathCommandCount > MAX_SVG_PATH_COMMANDS) {
    issues.push({
      code: "PATH_COMMAND_LIMIT_EXCEEDED",
      severity: "error",
      category: "structural",
      suggestion: `SVG contains ${pathCommandCount} path commands, exceeding limit of ${MAX_SVG_PATH_COMMANDS}.`,
    });
  }

  if (!allowEmpty && renderableMarkCount === 0) {
    issues.push({
      code: "EMPTY_DIAGRAM",
      severity: "error",
      category: "structural",
      suggestion: "SVG contains no renderable marks (path, rect, circle, ellipse, line, polyline, polygon, text, or use).",
    });
  }

  checkUseCycles(root, issues);

  const hasError = issues.some((i) => i.severity === "error");
  return {
    valid: !hasError,
    sanitizedSvg: hasError ? "" : serializeSvgNode(root),
    dimensions,
    issues,
    stats: {
      byteLength,
      elementCount,
      maxDepth,
      pathCommandCount,
      renderableMarkCount,
    },
  };
}
