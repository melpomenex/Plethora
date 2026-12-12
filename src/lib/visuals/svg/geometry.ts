import type {
  BoundingBox,
  GeometryConnectorSummary,
  GeometryObjectSummary,
  GeometrySummary,
  ValidationIssue,
  ValidationReport,
} from "../types";

interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

interface Transform2D {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
}

const IDENTITY_TRANSFORM: Transform2D = { tx: 0, ty: 0, sx: 1, sy: 1 };

function parseSimpleXml(svg: string): XmlNode | null {
  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  let pos = 0;

  while (pos < svg.length) {
    const lt = svg.indexOf("<", pos);
    if (lt === -1) {
      if (stack.length > 0) {
        stack[stack.length - 1].text += svg.slice(pos);
      }
      break;
    }
    if (lt > pos && stack.length > 0) {
      stack[stack.length - 1].text += svg.slice(pos, lt);
    }
    if (svg.startsWith("<!--", lt)) {
      const end = svg.indexOf("-->", lt + 4);
      if (end === -1) return null;
      pos = end + 3;
      continue;
    }
    if (svg.startsWith("<!", lt) || svg.startsWith("<?", lt)) {
      const end = svg.indexOf(">", lt + 2);
      if (end === -1) return null;
      pos = end + 1;
      continue;
    }
    const gt = svg.indexOf(">", lt + 1);
    if (gt === -1) return null;
    const body = svg.slice(lt + 1, gt).trim();
    pos = gt + 1;

    if (body.startsWith("/")) {
      stack.pop();
      continue;
    }

    const selfClosing = body.endsWith("/");
    const clean = selfClosing ? body.slice(0, -1).trim() : body;
    const spaceIdx = clean.search(/\s/);
    const tag = spaceIdx === -1 ? clean : clean.slice(0, spaceIdx);
    const rawAttrs = spaceIdx === -1 ? "" : clean.slice(spaceIdx + 1);

    const attrs: Record<string, string> = {};
    const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m: RegExpExecArray | null;
    while ((m = attrRegex.exec(rawAttrs)) !== null) {
      attrs[m[1]] = m[2] ?? m[3] ?? "";
    }

    const node: XmlNode = { tag, attrs, children: [], text: "" };
    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else {
      root = node;
    }
    if (!selfClosing) {
      stack.push(node);
    }
  }

  return root;
}

function num(val: string | undefined, fallback = 0): number {
  if (!val) return fallback;
  const parsed = Number.parseFloat(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseTransform(raw: string | undefined, parent: Transform2D): Transform2D {
  if (!raw) return parent;
  let { tx, ty, sx, sy } = parent;

  const translateMatch = /translate\(\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(?:[\s,]+([+-]?\d*\.?\d+(?:e[+-]?\d+)?))?\s*\)/i.exec(raw);
  if (translateMatch) {
    tx += Number(translateMatch[1]) * sx;
    ty += Number(translateMatch[2] ?? 0) * sy;
  }

  const scaleMatch = /scale\(\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(?:[\s,]+([+-]?\d*\.?\d+(?:e[+-]?\d+)?))?\s*\)/i.exec(raw);
  if (scaleMatch) {
    const nsx = Number(scaleMatch[1]);
    const nsy = scaleMatch[2] !== undefined ? Number(scaleMatch[2]) : nsx;
    sx *= nsx;
    sy *= nsy;
  }

  return { tx, ty, sx, sy };
}

function applyTransform(bbox: BoundingBox, t: Transform2D): BoundingBox {
  const x1 = bbox.x * t.sx + t.tx;
  const y1 = bbox.y * t.sy + t.ty;
  const x2 = (bbox.x + bbox.width) * t.sx + t.tx;
  const y2 = (bbox.y + bbox.height) * t.sy + t.ty;
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

function bboxFromPoints(pts: Array<[number, number]>): BoundingBox | null {
  if (pts.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return null;
  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

function parsePointsAttr(raw: string | undefined): Array<[number, number]> {
  if (!raw) return [];
  const nums = raw.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi);
  if (!nums) return [];
  const pts: Array<[number, number]> = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pts.push([Number(nums[i]), Number(nums[i + 1])]);
  }
  return pts;
}

function computePathBBox(d: string): { bbox: BoundingBox | null; endpoints?: [number, number, number, number]; cmdCount: number } {
  const tokens = d.match(/[a-zA-Z]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/g);
  if (!tokens || tokens.length === 0) {
    return { bbox: null, cmdCount: 0 };
  }

  const pts: Array<[number, number]> = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let startPt: [number, number] | null = null;
  let cmd = "";
  let cmdCount = 0;
  let i = 0;

  const nextNum = (): number => {
    const val = Number(tokens[i++]);
    return Number.isFinite(val) ? val : 0;
  };

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      cmdCount += 1;
      if (cmd === "Z" || cmd === "z") {
        cx = sx;
        cy = sy;
        pts.push([cx, cy]);
        continue;
      }
    }

    const isRel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === "M" || upper === "L" || upper === "T") {
      if (i + 1 >= tokens.length) break;
      const nx = nextNum() + (isRel ? cx : 0);
      const ny = nextNum() + (isRel ? cy : 0);
      cx = nx;
      cy = ny;
      if (upper === "M") {
        sx = cx;
        sy = cy;
        if (!startPt) startPt = [cx, cy];
        cmd = isRel ? "l" : "L";
      }
      pts.push([cx, cy]);
    } else if (upper === "H") {
      const nx = nextNum() + (isRel ? cx : 0);
      cx = nx;
      pts.push([cx, cy]);
    } else if (upper === "V") {
      const ny = nextNum() + (isRel ? cy : 0);
      cy = ny;
      pts.push([cx, cy]);
    } else if (upper === "C") {
      if (i + 5 >= tokens.length) break;
      const x1 = nextNum() + (isRel ? cx : 0);
      const y1 = nextNum() + (isRel ? cy : 0);
      const x2 = nextNum() + (isRel ? cx : 0);
      const y2 = nextNum() + (isRel ? cy : 0);
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      pts.push([x1, y1], [x2, y2], [x, y]);
      cx = x;
      cy = y;
    } else if (upper === "S" || upper === "Q") {
      if (i + 3 >= tokens.length) break;
      const x1 = nextNum() + (isRel ? cx : 0);
      const y1 = nextNum() + (isRel ? cy : 0);
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      pts.push([x1, y1], [x, y]);
      cx = x;
      cy = y;
    } else if (upper === "A") {
      if (i + 6 >= tokens.length) break;
      const rx = Math.abs(nextNum());
      const ry = Math.abs(nextNum());
      nextNum(); // rot
      nextNum(); // largeArc
      nextNum(); // sweep
      const x = nextNum() + (isRel ? cx : 0);
      const y = nextNum() + (isRel ? cy : 0);
      pts.push([cx, cy], [x, y], [cx - rx, cy - ry], [cx + rx, cy + ry]);
      cx = x;
      cy = y;
    } else {
      i += 1;
    }
  }

  const bbox = bboxFromPoints(pts);
  const endpoints: [number, number, number, number] | undefined = startPt
    ? [startPt[0], startPt[1], cx, cy]
    : undefined;
  return { bbox, endpoints, cmdCount };
}

function collectTextRecursive(node: XmlNode): string {
  let out = node.text ?? "";
  for (const child of node.children) {
    out += collectTextRecursive(child);
  }
  return out.replace(/\s+/g, " ").trim();
}

function parseFontSize(attrs: Record<string, string>, inherited = 14): number {
  const raw = attrs["font-size"] ?? extractStyleProp(attrs.style, "font-size");
  if (!raw) return inherited;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : inherited;
}

function extractStyleProp(style: string | undefined, prop: string): string | undefined {
  if (!style) return undefined;
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, "i");
  const m = re.exec(style);
  return m ? m[1].trim() : undefined;
}

function parseColor(raw: string | undefined): [number, number, number] | null {
  if (!raw) return null;
  const c = raw.trim().toLowerCase();
  if (c === "none" || c === "transparent" || c.startsWith("url(") || c === "currentcolor") {
    return null;
  }
  if (c === "white" || c === "#fff" || c === "#ffffff") return [255, 255, 255];
  if (c === "black" || c === "#000" || c === "#000000") return [0, 0, 0];

  const hex6 = /^#([0-9a-f]{6})$/i.exec(c);
  if (hex6) {
    const n = Number.parseInt(hex6[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const hex3 = /^#([0-9a-f]{3})$/i.exec(c);
  if (hex3) {
    const [r, g, b] = hex3[1].split("").map((ch) => Number.parseInt(ch + ch, 16));
    return [r, g, b];
  }
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(c);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(c1: [number, number, number], c2: [number, number, number]): number {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function boxesOverlap(a: BoundingBox, b: BoundingBox, padding = 0): boolean {
  return (
    a.x + padding < b.x + b.width &&
    a.x + a.width - padding > b.x &&
    a.y + padding < b.y + b.height &&
    a.y + a.height - padding > b.y
  );
}

function pointNearBox(px: number, py: number, box: BoundingBox, margin = 24): boolean {
  return (
    px >= box.x - margin &&
    px <= box.x + box.width + margin &&
    py >= box.y - margin &&
    py <= box.y + box.height + margin
  );
}

function unionBoxes(boxes: BoundingBox[]): BoundingBox | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function validateSvgGeometry(sanitizedSvg: string): ValidationReport {
  const issues: ValidationIssue[] = [];
  const root = parseSimpleXml(sanitizedSvg);

  if (!root || root.tag !== "svg") {
    issues.push({
      code: "EMPTY_DIAGRAM",
      severity: "error",
      category: "structural",
      suggestion: "Unable to parse <svg> root element.",
    });
    return {
      status: "invalid",
      structuralValid: false,
      visualQualityScore: 0,
      scientificallyChecked: false,
      issues,
    };
  }

  const vbParts = (root.attrs.viewBox ?? "0 0 600 400")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const viewBox: BoundingBox =
    vbParts.length === 4 && vbParts.every(Number.isFinite)
      ? { x: vbParts[0], y: vbParts[1], width: vbParts[2], height: vbParts[3] }
      : { x: 0, y: 0, width: 600, height: 400 };

  const definedIds = new Set<string>();
  const collectIds = (node: XmlNode) => {
    if (node.attrs.id) definedIds.add(node.attrs.id);
    for (const child of node.children) collectIds(child);
  };
  collectIds(root);

  const objects: GeometryObjectSummary[] = [];
  const connectors: GeometryConnectorSummary[] = [];
  const objectMap = new Map<string, GeometryObjectSummary>();

  let elementCount = 0;
  let textCount = 0;
  let totalPathCommands = 0;
  let autoId = 0;

  // Determine explicit SVG-level background if provided
  const rootBg =
    parseColor(extractStyleProp(root.attrs.style, "background")) ??
    parseColor(extractStyleProp(root.attrs.style, "background-color")) ??
    parseColor(root.attrs.fill);

  const refAttrs = [
    "fill",
    "stroke",
    "clip-path",
    "mask",
    "marker-start",
    "marker-mid",
    "marker-end",
    "style",
  ];

  const walk = (
    node: XmlNode,
    transform: Transform2D,
    inheritedOverlapAllowed: boolean,
    inheritedFontSize: number,
    inDefs: boolean,
    enclosingBg: [number, number, number] | null
  ): BoundingBox | null => {
    elementCount += 1;
    const nodeInDefs = inDefs || node.tag === "defs" || node.tag === "symbol" || node.tag === "marker";
    const overlapAllowed = inheritedOverlapAllowed || node.attrs["data-overlap"] === "allow";
    const localTransform = parseTransform(node.attrs.transform, transform);
    const fontSize = parseFontSize(node.attrs, inheritedFontSize);
    const objId = node.attrs.id ?? `${node.tag}-${++autoId}`;

    // Check unresolved url(#id) and href="#id" references
    for (const attrName of refAttrs) {
      const val = node.attrs[attrName];
      if (!val) continue;
      for (const m of val.matchAll(/url\(\s*#([^)\s'"]+)\s*\)/g)) {
        const refId = m[1];
        if (!definedIds.has(refId)) {
          issues.push({
            code: "UNRESOLVED_REF",
            severity: "error",
            category: "structural",
            objects: [objId],
            suggestion: `Reference url(#${refId}) on <${node.tag}> points to a missing id.`,
          });
        }
      }
    }
    const href = node.attrs.href ?? node.attrs["xlink:href"];
    if (href && href.startsWith("#")) {
      const refId = href.slice(1);
      if (!definedIds.has(refId)) {
        issues.push({
          code: "UNRESOLVED_REF",
          severity: "error",
          category: "structural",
          objects: [objId],
          suggestion: `Reference href="#${refId}" on <${node.tag}> points to a missing id.`,
        });
      }
    }

    if (nodeInDefs) {
      for (const child of node.children) {
        walk(child, localTransform, overlapAllowed, fontSize, true, enclosingBg);
      }
      return null;
    }

    const explicitFill = parseColor(node.attrs.fill ?? extractStyleProp(node.attrs.style, "fill"));
    const nextBg = node.tag === "rect" && explicitFill ? explicitFill : enclosingBg;

    // Contrast check when both explicit foreground and background colors are present
    if (node.tag === "text" || node.tag === "tspan") {
      if (explicitFill && enclosingBg) {
        const ratio = contrastRatio(explicitFill, enclosingBg);
        if (ratio < 3.0) {
          issues.push({
            code: "LOW_CONTRAST",
            severity: "warning",
            category: "visual",
            objects: [objId],
            suggestion: `Text contrast ratio (${ratio.toFixed(2)}) is below WCAG 3.0 threshold.`,
          });
        }
      }
    }

    let rawBbox: BoundingBox | null = null;
    let isText = false;
    let label: string | undefined;

    if (node.tag === "rect") {
      const w = num(node.attrs.width);
      const h = num(node.attrs.height);
      if (w > 0 || h > 0) {
        rawBbox = { x: num(node.attrs.x), y: num(node.attrs.y), width: w, height: h };
      }
    } else if (node.tag === "circle") {
      const r = num(node.attrs.r);
      const cx = num(node.attrs.cx);
      const cy = num(node.attrs.cy);
      rawBbox = { x: cx - r, y: cy - r, width: r * 2, height: r * 2 };
    } else if (node.tag === "ellipse") {
      const rx = num(node.attrs.rx);
      const ry = num(node.attrs.ry);
      const cx = num(node.attrs.cx);
      const cy = num(node.attrs.cy);
      rawBbox = { x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2 };
    } else if (node.tag === "line") {
      const x1 = num(node.attrs.x1);
      const y1 = num(node.attrs.y1);
      const x2 = num(node.attrs.x2);
      const y2 = num(node.attrs.y2);
      rawBbox = {
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1),
      };
      const p1 = applyTransform({ x: x1, y: y1, width: 0, height: 0 }, localTransform);
      const p2 = applyTransform({ x: x2, y: y2, width: 0, height: 0 }, localTransform);
      connectors.push({
        id: objId,
        from: node.attrs["data-from"],
        to: node.attrs["data-to"],
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
      });
    } else if (node.tag === "polygon" || node.tag === "polyline") {
      const pts = parsePointsAttr(node.attrs.points);
      rawBbox = bboxFromPoints(pts);
      if (node.tag === "polyline" && pts.length >= 2 && (node.attrs["marker-end"] || node.attrs["data-from"] || node.attrs["data-to"])) {
        const p1 = applyTransform({ x: pts[0][0], y: pts[0][1], width: 0, height: 0 }, localTransform);
        const last = pts[pts.length - 1];
        const p2 = applyTransform({ x: last[0], y: last[1], width: 0, height: 0 }, localTransform);
        connectors.push({
          id: objId,
          from: node.attrs["data-from"],
          to: node.attrs["data-to"],
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
        });
      }
    } else if (node.tag === "path") {
      const { bbox, endpoints, cmdCount } = computePathBBox(node.attrs.d ?? "");
      totalPathCommands += cmdCount;
      rawBbox = bbox;
      if (endpoints && (node.attrs["marker-end"] || node.attrs["data-from"] || node.attrs["data-to"])) {
        const p1 = applyTransform({ x: endpoints[0], y: endpoints[1], width: 0, height: 0 }, localTransform);
        const p2 = applyTransform({ x: endpoints[2], y: endpoints[3], width: 0, height: 0 }, localTransform);
        connectors.push({
          id: objId,
          from: node.attrs["data-from"],
          to: node.attrs["data-to"],
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
        });
      }
    } else if (node.tag === "text") {
      isText = true;
      textCount += 1;
      label = collectTextRecursive(node);
      if (fontSize < 9) {
        issues.push({
          code: "UNREADABLE_TEXT",
          severity: "warning",
          category: "visual",
          objects: [objId],
          suggestion: `Text "${label}" has font-size ${fontSize}px (< 9px); increase font size for legibility.`,
        });
      }
      const x = num(node.attrs.x);
      const y = num(node.attrs.y);
      const estWidth = Math.max(fontSize * 0.6, label.length * fontSize * 0.56);
      const estHeight = fontSize * 1.2;
      const anchor = node.attrs["text-anchor"] ?? "start";
      const boxX = anchor === "middle" ? x - estWidth / 2 : anchor === "end" ? x - estWidth : x;
      const baseline = node.attrs["dominant-baseline"] ?? "auto";
      const boxY =
        baseline === "middle" || baseline === "central"
          ? y - estHeight / 2
          : baseline === "hanging"
            ? y
            : y - fontSize * 0.9;
      rawBbox = { x: boxX, y: boxY, width: estWidth, height: estHeight };
    } else if (node.tag === "tspan") {
      if (fontSize < 9) {
        issues.push({
          code: "UNREADABLE_TEXT",
          severity: "warning",
          category: "visual",
          objects: [objId],
          suggestion: `Text span "${collectTextRecursive(node)}" has font-size ${fontSize}px (< 9px).`,
        });
      }
    } else if (node.tag === "g" || node.tag === "svg") {
      const childBoxes: BoundingBox[] = [];
      for (const child of node.children) {
        const cb = walk(child, localTransform, overlapAllowed, fontSize, false, nextBg);
        if (cb) childBoxes.push(cb);
      }
      const groupBox = unionBoxes(childBoxes);
      if (node.tag === "g" && groupBox) {
        const summary: GeometryObjectSummary = {
          id: objId,
          tag: "g",
          bbox: groupBox,
          allowsOverlap: overlapAllowed,
        };
        objects.push(summary);
        objectMap.set(objId, summary);
      }
      return groupBox;
    }

    if (rawBbox) {
      const bbox = applyTransform(rawBbox, localTransform);
      const summary: GeometryObjectSummary = {
        id: objId,
        tag: node.tag,
        bbox,
        label,
        isText,
        allowsOverlap: overlapAllowed,
      };
      objects.push(summary);
      objectMap.set(objId, summary);

      const tolerance = 2;
      const outside =
        bbox.x < viewBox.x - tolerance ||
        bbox.y < viewBox.y - tolerance ||
        bbox.x + bbox.width > viewBox.x + viewBox.width + tolerance ||
        bbox.y + bbox.height > viewBox.y + viewBox.height + tolerance;

      if (outside) {
        issues.push({
          code: isText ? "CLIPPED_TEXT" : "OUT_OF_BOUNDS",
          severity: isText ? "error" : "warning",
          category: "visual",
          objects: [objId],
          suggestion: isText
            ? `Text "${label ?? objId}" extends outside the viewBox.`
            : `Element <${node.tag}> (${objId}) extends outside the viewBox.`,
        });
      }

      return bbox;
    }

    return null;
  };

  walk(root, IDENTITY_TRANSFORM, false, 14, false, rootBg);

  if (objects.length === 0) {
    issues.push({
      code: "EMPTY_DIAGRAM",
      severity: "error",
      category: "structural",
      suggestion: "Diagram contains no measurable geometric elements.",
    });
  }

  if (elementCount > 600 || totalPathCommands > 2000 || textCount > 120) {
    issues.push({
      code: "EXCESSIVE_COMPLEXITY",
      severity: "warning",
      category: "visual",
      suggestion: `Diagram complexity is high (${elementCount} elements, ${totalPathCommands} path commands, ${textCount} text nodes).`,
    });
  }

  // Check text label overlaps (skip if either element allows overlap)
  const textObjects = objects.filter((o) => o.isText && o.label);
  for (let i = 0; i < textObjects.length; i++) {
    for (let j = i + 1; j < textObjects.length; j++) {
      const a = textObjects[i];
      const b = textObjects[j];
      if (a.allowsOverlap || b.allowsOverlap) continue;
      if (boxesOverlap(a.bbox, b.bbox, 1)) {
        issues.push({
          code: "LABEL_OVERLAP",
          severity: "warning",
          category: "visual",
          objects: [a.id, b.id],
          suggestion: `Labels "${a.label}" and "${b.label}" overlap.`,
        });
      }
    }
  }

  // Check disconnected connectors
  const nonConnectorObjects = objects.filter((o) => o.tag !== "line" && o.tag !== "text" && o.tag !== "g");
  for (const conn of connectors) {
    if (conn.from && !objectMap.has(conn.from) && !definedIds.has(conn.from)) {
      issues.push({
        code: "DISCONNECTED_CONNECTOR",
        severity: "warning",
        category: "semantic",
        objects: conn.id ? [conn.id] : undefined,
        suggestion: `Connector references missing source "${conn.from}".`,
      });
      continue;
    }
    if (conn.to && !objectMap.has(conn.to) && !definedIds.has(conn.to)) {
      issues.push({
        code: "DISCONNECTED_CONNECTOR",
        severity: "warning",
        category: "semantic",
        objects: conn.id ? [conn.id] : undefined,
        suggestion: `Connector references missing target "${conn.to}".`,
      });
      continue;
    }

    if ((conn.from || conn.to) && nonConnectorObjects.length > 0) {
      const startConnected = nonConnectorObjects.some((o) => pointNearBox(conn.x1, conn.y1, o.bbox));
      const endConnected = nonConnectorObjects.some((o) => pointNearBox(conn.x2, conn.y2, o.bbox));
      if (!startConnected || !endConnected) {
        issues.push({
          code: "DISCONNECTED_CONNECTOR",
          severity: "warning",
          category: "semantic",
          objects: conn.id ? [conn.id] : undefined,
          suggestion: "Connector endpoint is not anchored near any diagram shape.",
        });
      }
    }
  }

  const structuralErrors = issues.filter((i) => i.category === "structural" && i.severity === "error");
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");

  const visualQualityScore = Math.max(
    0,
    Math.min(100, 100 - errors.length * 25 - warnings.length * 8)
  );

  const status: ValidationReport["status"] =
    structuralErrors.length > 0
      ? "invalid"
      : errors.length > 0 || warnings.length >= 3
        ? "revision_required"
        : "valid";

  const geometrySummary: GeometrySummary = {
    viewBox,
    elementCount,
    textCount,
    objects,
    connectors,
  };

  return {
    status,
    structuralValid: structuralErrors.length === 0,
    visualQualityScore,
    scientificallyChecked: false,
    issues,
    geometrySummary,
  };
}
