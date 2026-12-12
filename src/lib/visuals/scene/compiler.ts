import type {
  BoundingBox,
  SceneConnection,
  SceneConstraint,
  SceneGraphSpec,
  SceneObject,
} from "../types";
import type { LessonVisual } from "../../ai/schemas/lessonVisual";
import {
  getVisualDesignTokens,
  type VisualDesignTokens,
  type VisualThemeMode,
} from "../designTokens";
import { composeSceneGraph } from "./composer";
import type { ResolvedConnector, ResolvedSceneObject } from "./layout";

export interface CompiledSceneResult {
  svg: string;
  width: number;
  height: number;
  viewBox: string;
  objectBounds: Record<string, BoundingBox>;
}

export type SceneObjectUpdate =
  | { id: string; patch: Partial<SceneObject> }
  | (Partial<SceneObject> & { id: string });

export interface ScenePatch {
  add_objects?: SceneObject[];
  update_objects?: SceneObjectUpdate[];
  remove_objects?: string[];
  apply_constraints?: SceneConstraint[];
  add_connections?: SceneConnection[];
  remove_connections?: string[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeSvgFragment(raw: string): string {
  let inner = raw.trim();
  // Strip outer <svg ...>...</svg> wrapper if present
  const outerMatch = inner.match(/^<svg\b[^>]*>([\s\S]*?)<\/svg>$/i);
  if (outerMatch) {
    inner = outerMatch[1].trim();
  } else {
    inner = inner.replace(/^<svg\b[^>]*>/i, "").replace(/<\/svg>$/i, "").trim();
  }
  // Remove dangerous tags and event handlers
  inner = inner
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "");
  return inner;
}

function renderMultilineText(
  x: number,
  y: number,
  label: string | undefined,
  sublabel: string | undefined,
  color: string,
  fontSize: number,
  fontFamily: string,
  fontWeight: string | number = 500,
  italic = false
): string {
  if (!label && !sublabel) return "";
  const parts: string[] = [];
  const mainLines = label ? label.split("\n") : [];
  const subLines = sublabel ? sublabel.split("\n") : [];
  const lineH = fontSize * 1.25;
  const subFontSize = Math.max(10, fontSize - 2);
  const subLineH = subFontSize * 1.25;
  const totalHeight =
    mainLines.length * lineH +
    subLines.length * subLineH +
    (mainLines.length > 0 && subLines.length > 0 ? 4 : 0);

  let cursorY = y - totalHeight / 2 + lineH * 0.78;
  const styleAttr = italic ? ` font-style="italic"` : "";

  if (mainLines.length > 0) {
    for (const line of mainLines) {
      parts.push(
        `<text x="${x.toFixed(2)}" y="${cursorY.toFixed(2)}" text-anchor="middle" fill="${escapeXml(color)}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${fontWeight}"${styleAttr}>${escapeXml(line)}</text>`
      );
      cursorY += lineH;
    }
  }

  if (subLines.length > 0) {
    if (mainLines.length > 0) cursorY += 2;
    for (const line of subLines) {
      parts.push(
        `<text x="${x.toFixed(2)}" y="${cursorY.toFixed(2)}" text-anchor="middle" fill="${escapeXml(color)}" opacity="0.78" font-family="${escapeXml(fontFamily)}" font-size="${subFontSize}" font-weight="400">${escapeXml(line)}</text>`
      );
      cursorY += subLineH;
    }
  }

  return parts.join("");
}

function renderSpecializedEmbed(
  visual: LessonVisual,
  bbox: BoundingBox,
  tokens: VisualDesignTokens
): string {
  const { x, y, width, height } = bbox;
  const pad = 12;
  const innerW = Math.max(20, width - pad * 2);
  const innerH = Math.max(20, height - pad * 2);
  const frame = `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" rx="${tokens.cornerRadius}" fill="${tokens.surface}" stroke="${tokens.border}" stroke-width="${tokens.strokeWidthBase}" />`;

  switch (visual.kind) {
    case "incline": {
      const rad = (visual.angle * Math.PI) / 180;
      const baseW = innerW * 0.72;
      const riseH = Math.min(innerH * 0.65, baseW * Math.tan(rad));
      const x0 = x + (width - baseW) / 2;
      const y0 = y + height - pad - 12;
      const riseRight = visual.rise !== "left";
      const triPts = riseRight
        ? `${x0.toFixed(1)},${y0.toFixed(1)} ${(x0 + baseW).toFixed(1)},${y0.toFixed(1)} ${(x0 + baseW).toFixed(1)},${(y0 - riseH).toFixed(1)}`
        : `${x0.toFixed(1)},${y0.toFixed(1)} ${(x0 + baseW).toFixed(1)},${y0.toFixed(1)} ${x0.toFixed(1)},${(y0 - riseH).toFixed(1)}`;
      return (
        frame +
        `<polygon points="${triPts}" fill="${tokens.surfaceElevated}" stroke="${tokens.accentPrimary}" stroke-width="2" />` +
        `<text x="${(x + width / 2).toFixed(1)}" y="${(y + 18).toFixed(1)}" text-anchor="middle" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="12" font-weight="600">Incline (${visual.angle}°, ${visual.forces})</text>`
      );
    }
    case "quadratic": {
      const cx = x + width / 2;
      const cy = y + height / 2 + 8;
      const plotW = innerW * 0.8;
      const plotH = innerH * 0.6;
      const pts: string[] = [];
      for (let i = 0; i <= 24; i++) {
        const t = -4 + (8 * i) / 24;
        const val = visual.a * t * t + visual.b * t + visual.c;
        const px = cx + (t / 4) * (plotW / 2);
        const py = cy - Math.max(-1, Math.min(1, val / 16)) * (plotH / 2);
        pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
      }
      return (
        frame +
        `<line x1="${(cx - plotW / 2).toFixed(1)}" y1="${cy.toFixed(1)}" x2="${(cx + plotW / 2).toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${tokens.border}" stroke-width="1" />` +
        `<line x1="${cx.toFixed(1)}" y1="${(cy - plotH / 2).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(cy + plotH / 2).toFixed(1)}" stroke="${tokens.border}" stroke-width="1" />` +
        `<path d="${pts.join(" ")}" fill="none" stroke="${tokens.accentPrimary}" stroke-width="2" />` +
        `<text x="${cx.toFixed(1)}" y="${(y + 18).toFixed(1)}" text-anchor="middle" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="11" font-weight="600">y = ${visual.a}x² + ${visual.b}x + ${visual.c}</text>`
      );
    }
    case "sequence": {
      const count = Math.max(1, visual.labels.length);
      const stepW = (innerW - (count - 1) * 8) / count;
      const boxY = y + height / 2 - 14;
      const items = visual.labels
        .map((lbl, idx) => {
          const bx = x + pad + idx * (stepW + 8);
          return (
            `<rect x="${bx.toFixed(1)}" y="${boxY.toFixed(1)}" width="${stepW.toFixed(1)}" height="28" rx="4" fill="${tokens.surfaceElevated}" stroke="${tokens.accentPrimary}" stroke-width="1.25" />` +
            `<text x="${(bx + stepW / 2).toFixed(1)}" y="${(boxY + 18).toFixed(1)}" text-anchor="middle" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="10">${escapeXml(lbl.slice(0, 14))}</text>`
          );
        })
        .join("");
      return frame + items;
    }
    case "graph": {
      const n = Math.max(1, visual.labels.length);
      const cx = x + width / 2;
      const cy = y + height / 2 + 4;
      const rad = Math.min(innerW, innerH) * 0.34;
      const coords = visual.labels.map((_, i) => {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        return { x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) };
      });
      const edgesSvg = visual.edges
        .map(([u, v]) => {
          const p1 = coords[u];
          const p2 = coords[v];
          if (!p1 || !p2) return "";
          return `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${tokens.textSecondary}" stroke-width="1.5" />`;
        })
        .join("");
      const nodesSvg = coords
        .map(
          (pt, idx) =>
            `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="12" fill="${tokens.surfaceElevated}" stroke="${tokens.accentSecondary}" stroke-width="1.5" />` +
            `<text x="${pt.x.toFixed(1)}" y="${(pt.y + 4).toFixed(1)}" text-anchor="middle" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="10">${escapeXml(visual.labels[idx].slice(0, 6))}</text>`
        )
        .join("");
      return frame + edgesSvg + nodesSvg;
    }
    case "molecule": {
      const cx = x + width / 2;
      const cy = y + height / 2;
      return (
        frame +
        `<polygon points="${(cx - 24).toFixed(1)},${(cy - 14).toFixed(1)} ${cx.toFixed(1)},${(cy - 28).toFixed(1)} ${(cx + 24).toFixed(1)},${(cy - 14).toFixed(1)} ${(cx + 24).toFixed(1)},${(cy + 14).toFixed(1)} ${cx.toFixed(1)},${(cy + 28).toFixed(1)} ${(cx - 24).toFixed(1)},${(cy + 14).toFixed(1)}" fill="none" stroke="${tokens.accentSecondary}" stroke-width="2" />` +
        `<text x="${cx.toFixed(1)}" y="${(y + height - 14).toFixed(1)}" text-anchor="middle" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="12" font-weight="600">${escapeXml(visual.molecule)}</text>`
      );
    }
  }
}

function renderResolvedObject(
  item: ResolvedSceneObject,
  tokens: VisualDesignTokens
): string {
  const { object: obj, bbox } = item;
  const { x, y, width, height } = bbox;
  const cx = x + width / 2;
  const cy = y + height / 2;

  const fill = obj.style?.fill ?? (obj.type === "subfigure" ? tokens.surface : tokens.surfaceElevated);
  const stroke = obj.style?.stroke ?? (obj.type === "subfigure" ? tokens.border : tokens.accentPrimary);
  const strokeWidth = obj.style?.strokeWidth ?? tokens.strokeWidthBase;
  const opacityAttr = obj.style?.opacity !== undefined ? ` opacity="${obj.style.opacity}"` : "";
  const dashAttr = obj.style?.strokeDasharray
    ? ` stroke-dasharray="${escapeXml(obj.style.strokeDasharray)}"`
    : obj.type === "subfigure"
      ? ` stroke-dasharray="6 4"`
      : "";
  const textColor = obj.style?.textColor ?? tokens.textPrimary;
  const fontSize = obj.style?.fontSize ?? 14;
  const fontWeight = obj.style?.fontWeight ?? 500;
  const rx = obj.style?.rx ?? obj.rx ?? (obj.type === "roundedRect" ? tokens.cornerRadius : 2);

  let inner = "";

  switch (obj.type) {
    case "rectangle":
    case "roundedRect": {
      inner += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" rx="${rx}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"${dashAttr}${opacityAttr} />`;
      inner += renderMultilineText(cx, cy, obj.label, obj.sublabel, textColor, fontSize, tokens.fontSans, fontWeight);
      break;
    }
    case "circle": {
      const r = Math.min(width, height) / 2;
      inner += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"${dashAttr}${opacityAttr} />`;
      inner += renderMultilineText(cx, cy, obj.label, obj.sublabel, textColor, fontSize, tokens.fontSans, fontWeight);
      break;
    }
    case "ellipse": {
      inner += `<ellipse cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="${(width / 2).toFixed(2)}" ry="${(height / 2).toFixed(2)}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"${dashAttr}${opacityAttr} />`;
      inner += renderMultilineText(cx, cy, obj.label, obj.sublabel, textColor, fontSize, tokens.fontSans, fontWeight);
      break;
    }
    case "diamond": {
      const pts = `${cx.toFixed(2)},${y.toFixed(2)} ${(x + width).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(y + height).toFixed(2)} ${x.toFixed(2)},${cy.toFixed(2)}`;
      inner += `<polygon points="${pts}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"${dashAttr}${opacityAttr} />`;
      inner += renderMultilineText(cx, cy, obj.label, obj.sublabel, textColor, fontSize, tokens.fontSans, fontWeight);
      break;
    }
    case "polygon": {
      const pts =
        obj.points && obj.points.length > 0
          ? obj.points.map(([px, py]) => `${(x + px).toFixed(2)},${(y + py).toFixed(2)}`).join(" ")
          : `${x.toFixed(2)},${(y + height).toFixed(2)} ${cx.toFixed(2)},${y.toFixed(2)} ${(x + width).toFixed(2)},${(y + height).toFixed(2)}`;
      inner += `<polygon points="${pts}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"${dashAttr}${opacityAttr} />`;
      inner += renderMultilineText(cx, cy, obj.label, obj.sublabel, textColor, fontSize, tokens.fontSans, fontWeight);
      break;
    }
    case "line": {
      const x1 = obj.points?.[0]?.[0] !== undefined ? x + obj.points[0][0] : x;
      const y1 = obj.points?.[0]?.[1] !== undefined ? y + obj.points[0][1] : cy;
      const x2 = obj.points?.[1]?.[0] !== undefined ? x + obj.points[1][0] : x + width;
      const y2 = obj.points?.[1]?.[1] !== undefined ? y + obj.points[1][1] : cy;
      inner += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"${dashAttr}${opacityAttr} />`;
      inner += renderMultilineText(cx, cy - 10, obj.label, obj.sublabel, textColor, fontSize, tokens.fontSans, fontWeight);
      break;
    }
    case "path": {
      const d = obj.d ?? `M ${x.toFixed(2)} ${y.toFixed(2)} L ${(x + width).toFixed(2)} ${(y + height).toFixed(2)}`;
      inner += `<path d="${escapeXml(d)}" fill="${escapeXml(obj.style?.fill ?? "none")}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"${dashAttr}${opacityAttr} />`;
      inner += renderMultilineText(cx, cy, obj.label, obj.sublabel, textColor, fontSize, tokens.fontSans, fontWeight);
      break;
    }
    case "text":
    case "mathLabel": {
      const isMath = obj.type === "mathLabel";
      inner += renderMultilineText(
        cx,
        cy,
        obj.label,
        obj.sublabel,
        textColor,
        fontSize,
        isMath ? tokens.fontMono : tokens.fontSans,
        fontWeight,
        isMath
      );
      break;
    }
    case "svgFragment": {
      const safeInner = obj.svgFragment ? sanitizeSvgFragment(obj.svgFragment) : "";
      inner += `<g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)})">${safeInner}</g>`;
      break;
    }
    case "specialized": {
      if (obj.specialized) {
        inner += renderSpecializedEmbed(obj.specialized, bbox, tokens);
      } else {
        inner += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" rx="${tokens.cornerRadius}" fill="${tokens.surface}" stroke="${tokens.border}" />`;
        inner += renderMultilineText(cx, cy, obj.label ?? "Specialized", obj.sublabel, textColor, fontSize, tokens.fontSans);
      }
      break;
    }
    case "group": {
      inner += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" rx="${tokens.cornerRadius}" fill="${escapeXml(obj.style?.fill ?? "none")}" stroke="${escapeXml(obj.style?.stroke ?? tokens.border)}" stroke-width="1" stroke-dasharray="4 4" />`;
      if (item.children) {
        for (const child of item.children) {
          const shifted: ResolvedSceneObject = {
            ...child,
            bbox: {
              ...child.bbox,
              x: child.bbox.x + x,
              y: child.bbox.y + y,
            },
          };
          inner += renderResolvedObject(shifted, tokens);
        }
      }
      break;
    }
    case "subfigure": {
      inner += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" rx="${tokens.cornerRadius}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"${dashAttr}${opacityAttr} />`;
      if (obj.label) {
        inner += `<text x="${(x + 12).toFixed(2)}" y="${(y + 18).toFixed(2)}" fill="${escapeXml(tokens.textSecondary)}" font-family="${escapeXml(tokens.fontSans)}" font-size="12" font-weight="600">${escapeXml(obj.label)}</text>`;
      }
      break;
    }
  }

  return `<g data-object-id="${escapeXml(item.id)}">${inner}</g>`;
}

function renderResolvedConnector(
  conn: ResolvedConnector,
  tokens: VisualDesignTokens,
  arrowEndMarkerId: string,
  arrowStartMarkerId: string
): string {
  const { connection, pathD, labelPosition, labelBBox } = conn;
  const stroke = connection.stroke ?? tokens.textSecondary;
  const dashAttr =
    connection.style === "dashed"
      ? ` stroke-dasharray="6 4"`
      : connection.style === "dotted"
        ? ` stroke-dasharray="2 4"`
        : "";

  const markerEnd = connection.arrowEnd !== false ? ` marker-end="url(#${arrowEndMarkerId})"` : "";
  const markerStart = connection.arrowStart ? ` marker-start="url(#${arrowStartMarkerId})"` : "";

  let labelSvg = "";
  if (connection.label && labelPosition && labelBBox) {
    labelSvg =
      `<rect x="${labelBBox.x.toFixed(2)}" y="${labelBBox.y.toFixed(2)}" width="${labelBBox.width.toFixed(2)}" height="${labelBBox.height.toFixed(2)}" rx="4" fill="${tokens.background}" stroke="${tokens.border}" stroke-width="0.75" opacity="0.92" />` +
      `<text x="${labelPosition.x.toFixed(2)}" y="${(labelPosition.y + 4).toFixed(2)}" text-anchor="middle" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="11" font-weight="500">${escapeXml(connection.label)}</text>`;
  }

  return `<g data-object-id="${escapeXml(conn.id)}" data-from="${escapeXml(connection.from)}" data-to="${escapeXml(connection.to)}"><path d="${pathD}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${tokens.strokeWidthBase}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}${markerEnd}${markerStart} />${labelSvg}</g>`;
}

/**
 * Compiles a SceneGraphSpec into a theme-aware SVG with stable data-object-id attributes.
 */
export function compileSceneGraph(
  spec: SceneGraphSpec,
  options: { theme?: VisualThemeMode } = {}
): CompiledSceneResult {
  const layout = composeSceneGraph(spec, options);
  const { tokens, viewBox, viewBoxString, width, height } = layout;

  const arrowEndId = "scene-arrow-end";
  const arrowStartId = "scene-arrow-start";

  const defs =
    `<defs>` +
    `<marker id="${arrowEndId}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="${tokens.textSecondary}" />` +
    `</marker>` +
    `<marker id="${arrowStartId}" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M 10 1.5 L 0 5 L 10 8.5 z" fill="${tokens.textSecondary}" />` +
    `</marker>` +
    `</defs>`;

  const bgRect = `<rect x="${viewBox.x}" y="${viewBox.y}" width="${width}" height="${height}" fill="${tokens.background}" />`;

  const objectsSvg = layout.objects
    .map((item) => renderResolvedObject(item, tokens))
    .join("");

  const connectorsSvg = layout.connectors
    .map((conn) => renderResolvedConnector(conn, tokens, arrowEndId, arrowStartId))
    .join("");

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBoxString}" role="img" aria-label="${escapeXml(spec.title ?? "Scene diagram")}">` +
    defs +
    bgRect +
    `<g class="scene-connectors">${connectorsSvg}</g>` +
    `<g class="scene-objects">${objectsSvg}</g>` +
    `</svg>`;

  const objectBounds: Record<string, BoundingBox> = {};
  for (const item of layout.objects) {
    objectBounds[item.id] = item.bbox;
  }

  return {
    svg,
    width,
    height,
    viewBox: viewBoxString,
    objectBounds,
  };
}

/**
 * Applies a batched ScenePatch to a SceneGraphSpec without mutating the original spec.
 */
export function applyScenePatch(spec: SceneGraphSpec, patch: ScenePatch): SceneGraphSpec {
  const removeSet = new Set(patch.remove_objects ?? []);

  let objects: SceneObject[] = spec.objects
    .filter((o) => !removeSet.has(o.id))
    .map((o) => ({ ...o }));

  if (patch.update_objects) {
    const updateMap = new Map<string, Partial<SceneObject>>();
    for (const upd of patch.update_objects) {
      if ("patch" in upd && upd.patch && typeof upd.patch === "object") {
        updateMap.set(upd.id, upd.patch);
      } else {
        const { id, ...rest } = upd as Partial<SceneObject> & { id: string };
        updateMap.set(id, rest);
      }
    }

    objects = objects.map((obj) => {
      const delta = updateMap.get(obj.id);
      if (!delta) return obj;
      return {
        ...obj,
        ...delta,
        style: delta.style ? { ...obj.style, ...delta.style } : obj.style,
        position: delta.position ? { ...obj.position, ...delta.position } : obj.position,
      };
    });
  }

  if (patch.add_objects && patch.add_objects.length > 0) {
    const existingIds = new Set(objects.map((o) => o.id));
    for (const added of patch.add_objects) {
      if (!existingIds.has(added.id)) {
        objects.push({ ...added });
        existingIds.add(added.id);
      }
    }
  }

  const removeConnSet = new Set(patch.remove_connections ?? []);
  let connections = (spec.connections ?? [])
    .filter(
      (c) =>
        !removeSet.has(c.from) &&
        !removeSet.has(c.to) &&
        !(c.id && removeConnSet.has(c.id))
    )
    .map((c) => ({ ...c }));

  if (patch.add_connections && patch.add_connections.length > 0) {
    connections = [...connections, ...patch.add_connections.map((c) => ({ ...c }))];
  }

  let constraints: SceneConstraint[] = (spec.constraints ?? []).map((c) => {
    if (c.type === "inside") {
      return {
        ...c,
        targets: c.targets.filter((t) => !removeSet.has(t)),
      };
    }
    return {
      ...c,
      targets: c.targets.filter((t) => !removeSet.has(t)),
    };
  });

  if (patch.apply_constraints && patch.apply_constraints.length > 0) {
    constraints = [...constraints, ...patch.apply_constraints];
  }

  return {
    ...spec,
    objects,
    connections,
    constraints,
  };
}
