import type {
  BoundingBox,
  SceneConnection,
  SceneConstraint,
  SceneGraphSpec,
  SceneObject,
  ScenePort,
} from "../types";
import {
  getVisualDesignTokens,
  type VisualDesignTokens,
  type VisualThemeMode,
} from "../designTokens";

export interface Point {
  x: number;
  y: number;
}

export type ResolvedPortMap = Record<string, Point>;

export interface ResolvedSceneObject {
  id: string;
  object: SceneObject;
  bbox: BoundingBox;
  ports: ResolvedPortMap;
  children?: ResolvedSceneObject[];
  subfigureLayout?: ResolvedSceneLayout;
}

export interface ResolvedConnector {
  id: string;
  connection: SceneConnection;
  fromPoint: Point;
  toPoint: Point;
  pathD: string;
  labelPosition?: Point;
  labelBBox?: BoundingBox;
  bounds: BoundingBox;
}

export interface ResolvedSceneLayout {
  objects: ResolvedSceneObject[];
  objectMap: Record<string, ResolvedSceneObject>;
  connectors: ResolvedConnector[];
  viewBox: BoundingBox;
  viewBoxString: string;
  width: number;
  height: number;
  tokens: VisualDesignTokens;
}

export type SubfigureResolver = (
  obj: SceneObject,
  tokens: VisualDesignTokens,
  depth: number
) => { width: number; height: number; layout: ResolvedSceneLayout } | undefined;

export interface LayoutOptions {
  theme?: VisualThemeMode;
  depth?: number;
  resolveSubfigure?: SubfigureResolver;
}

const DEFAULT_GAP = 36;
const DEFAULT_INSIDE_PADDING = 16;
const LAYER_GAP = 80;
const NODE_GAP = 40;

export function estimateTextSize(
  label?: string,
  sublabel?: string,
  fontSize = 14
): { width: number; height: number } {
  const mainLines = label ? label.split("\n") : [];
  const subLines = sublabel ? sublabel.split("\n") : [];

  const maxMainChars = mainLines.reduce((m, l) => Math.max(m, l.length), 0);
  const maxSubChars = subLines.reduce((m, l) => Math.max(m, l.length), 0);

  const mainW = maxMainChars * fontSize * 0.58;
  const subW = maxSubChars * Math.max(10, fontSize - 2) * 0.55;
  const width = Math.max(mainW, subW, 24);

  const lineH = fontSize * 1.35;
  const subLineH = Math.max(10, fontSize - 2) * 1.35;
  const height =
    Math.max(mainLines.length, 1) * lineH +
    subLines.length * subLineH +
    (subLines.length > 0 ? 4 : 0);

  return { width: Math.ceil(width), height: Math.ceil(height) };
}

function parseSvgFragmentDimensions(fragment: string): { width: number; height: number } | undefined {
  const vbMatch = fragment.match(/viewBox\s*=\s*["']\s*([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s*["']/i);
  if (vbMatch) {
    const w = parseFloat(vbMatch[3]);
    const h = parseFloat(vbMatch[4]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { width: w, height: h };
    }
  }
  const wMatch = fragment.match(/\bwidth\s*=\s*["']\s*([+-]?\d*\.?\d+)/i);
  const hMatch = fragment.match(/\bheight\s*=\s*["']\s*([+-]?\d*\.?\d+)/i);
  if (wMatch && hMatch) {
    const w = parseFloat(wMatch[1]);
    const h = parseFloat(hMatch[1]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { width: w, height: h };
    }
  }
  return undefined;
}

function estimatePathBounds(d: string): { width: number; height: number } | undefined {
  const nums = d.match(/[+-]?\d*\.?\d+(?:[eE][+-]?\d+)?/g);
  if (!nums || nums.length < 4) return undefined;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = parseFloat(nums[i]);
    const y = parseFloat(nums[i + 1]);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) return undefined;
  return {
    width: Math.max(24, maxX - minX),
    height: Math.max(24, maxY - minY),
  };
}

export function computeIntrinsicSize(
  obj: SceneObject,
  tokens: VisualDesignTokens,
  depth: number,
  resolveSubfigure?: SubfigureResolver
): { width: number; height: number; subfigureLayout?: ResolvedSceneLayout; children?: ResolvedSceneObject[] } {
  const fontSize = obj.style?.fontSize ?? 14;
  const textSize = estimateTextSize(obj.label, obj.sublabel, fontSize);

  if (obj.type === "subfigure" && obj.subfigure && resolveSubfigure) {
    const resolved = resolveSubfigure(obj, tokens, depth + 1);
    if (resolved) {
      return {
        width: obj.width ?? resolved.width,
        height: obj.height ?? resolved.height,
        subfigureLayout: resolved.layout,
      };
    }
  }

  if (obj.type === "circle") {
    const r = obj.r ?? (obj.width ? obj.width / 2 : Math.max(32, Math.ceil(Math.max(textSize.width, textSize.height) / 2 + 12)));
    return {
      width: obj.width ?? r * 2,
      height: obj.height ?? r * 2,
    };
  }

  if (obj.type === "ellipse") {
    const rx = obj.rx ?? (obj.width ? obj.width / 2 : Math.max(56, Math.ceil(textSize.width / 2 + 18)));
    const ry = obj.ry ?? (obj.height ? obj.height / 2 : Math.max(32, Math.ceil(textSize.height / 2 + 12)));
    return {
      width: obj.width ?? rx * 2,
      height: obj.height ?? ry * 2,
    };
  }

  if ((obj.type === "polygon" || obj.type === "line") && obj.points && obj.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [px, py] of obj.points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    return {
      width: obj.width ?? Math.max(obj.type === "line" ? 2 : 24, maxX - minX),
      height: obj.height ?? Math.max(obj.type === "line" ? 2 : 24, maxY - minY),
    };
  }

  if (obj.type === "line") {
    return {
      width: obj.width ?? 100,
      height: obj.height ?? 2,
    };
  }

  if (obj.type === "path" && obj.d) {
    const pb = estimatePathBounds(obj.d);
    return {
      width: obj.width ?? pb?.width ?? 100,
      height: obj.height ?? pb?.height ?? 60,
    };
  }

  if (obj.type === "text" || obj.type === "mathLabel") {
    return {
      width: obj.width ?? Math.max(40, textSize.width + 16),
      height: obj.height ?? Math.max(24, textSize.height + 8),
    };
  }

  if (obj.type === "svgFragment") {
    const parsed = obj.svgFragment ? parseSvgFragmentDimensions(obj.svgFragment) : undefined;
    return {
      width: obj.width ?? parsed?.width ?? 160,
      height: obj.height ?? parsed?.height ?? 100,
    };
  }

  if (obj.type === "specialized") {
    return {
      width: obj.width ?? 240,
      height: obj.height ?? 160,
    };
  }

  if (obj.type === "group" && obj.children && obj.children.length > 0) {
    const childLayout = layoutSceneGraph(
      {
        objects: obj.children,
        canvas: { padding: 12 },
      },
      { theme: tokens.mode, depth: depth + 1, resolveSubfigure }
    );
    return {
      width: obj.width ?? Math.max(80, childLayout.width),
      height: obj.height ?? Math.max(60, childLayout.height),
      children: childLayout.objects,
    };
  }

  if (obj.type === "diamond") {
    return {
      width: obj.width ?? Math.max(120, textSize.width + 48),
      height: obj.height ?? Math.max(72, textSize.height + 36),
    };
  }

  // rectangle, roundedRect, fallback
  const minW = obj.label || obj.sublabel ? Math.max(120, textSize.width + 32) : 120;
  const minH = obj.label || obj.sublabel ? Math.max(48, textSize.height + 20) : 60;
  return {
    width: obj.width ?? minW,
    height: obj.height ?? minH,
  };
}

export function computeObjectPorts(obj: SceneObject, bbox: BoundingBox): ResolvedPortMap {
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;
  const ports: ResolvedPortMap = {
    top: { x: cx, y: bbox.y },
    right: { x: bbox.x + bbox.width, y: cy },
    bottom: { x: cx, y: bbox.y + bbox.height },
    left: { x: bbox.x, y: cy },
    center: { x: cx, y: cy },
  };

  if (obj.ports) {
    for (const p of obj.ports) {
      ports[p.name] = resolvePortSpec(p, bbox);
    }
  }

  return ports;
}

function resolvePortSpec(port: ScenePort, bbox: BoundingBox): Point {
  const offset = port.offset ?? 0;
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;

  // If |offset| <= 1 and non-zero, treat as normalized fraction along the side; otherwise pixels
  const dx = Math.abs(offset) <= 1 ? offset * (bbox.width / 2) : offset;
  const dy = Math.abs(offset) <= 1 ? offset * (bbox.height / 2) : offset;

  switch (port.side) {
    case "top":
      return { x: cx + dx, y: bbox.y };
    case "bottom":
      return { x: cx + dx, y: bbox.y + bbox.height };
    case "left":
      return { x: bbox.x, y: cy + dy };
    case "right":
      return { x: bbox.x + bbox.width, y: cy + dy };
    case "center":
      return { x: cx, y: cy };
  }
}

function assignDagLayers(
  objects: SceneObject[],
  connections: SceneConnection[]
): Map<string, number> {
  const idSet = new Set(objects.map((o) => o.id));
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const o of objects) {
    adj.set(o.id, []);
    inDegree.set(o.id, 0);
  }

  for (const c of connections) {
    if (idSet.has(c.from) && idSet.has(c.to) && c.from !== c.to) {
      adj.get(c.from)!.push(c.to);
      inDegree.set(c.to, (inDegree.get(c.to) ?? 0) + 1);
    }
  }

  const layers = new Map<string, number>();
  const queue: string[] = [];

  for (const o of objects) {
    if (o.layer !== undefined) {
      layers.set(o.id, o.layer);
    }
    if ((inDegree.get(o.id) ?? 0) === 0) {
      queue.push(o.id);
      if (!layers.has(o.id)) {
        layers.set(o.id, 0);
      }
    }
  }

  const visited = new Set<string>();
  while (queue.length > 0) {
    const curr = queue.shift()!;
    visited.add(curr);
    const currLayer = layers.get(curr) ?? 0;

    for (const next of adj.get(curr) ?? []) {
      const nextObj = objects.find((o) => o.id === next);
      if (nextObj?.layer === undefined) {
        const candidate = currLayer + 1;
        if ((layers.get(next) ?? 0) < candidate) {
          layers.set(next, candidate);
        }
      }
      const deg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, deg);
      if (deg <= 0 && !visited.has(next)) {
        queue.push(next);
      }
    }
  }

  // Handle any remaining nodes in cycles
  for (const o of objects) {
    if (!layers.has(o.id)) {
      layers.set(o.id, o.layer ?? 0);
    }
  }

  return layers;
}

function autoLayoutUnpositioned(
  resolved: ResolvedSceneObject[],
  objectMap: Record<string, ResolvedSceneObject>,
  connections: SceneConnection[],
  direction: "LR" | "TB" | "RL" | "BT"
): void {
  const unpositioned = resolved.filter(
    (r) =>
      r.object.x === undefined &&
      r.object.y === undefined &&
      !r.object.position
  );
  if (unpositioned.length === 0) return;

  const layerMap = assignDagLayers(
    unpositioned.map((r) => r.object),
    connections
  );

  const buckets = new Map<number, ResolvedSceneObject[]>();
  for (const item of unpositioned) {
    const l = layerMap.get(item.id) ?? 0;
    if (!buckets.has(l)) buckets.set(l, []);
    buckets.get(l)!.push(item);
  }

  const sortedLayerKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
  const isHorizontal = direction === "LR" || direction === "RL";
  const isReversed = direction === "RL" || direction === "BT";

  if (isReversed) {
    sortedLayerKeys.reverse();
  }

  let primaryCursor = 0;

  for (const layerKey of sortedLayerKeys) {
    const items = buckets.get(layerKey)!;
    let maxPrimary = 0;
    let secondaryCursor = 0;

    for (const item of items) {
      if (isHorizontal) {
        item.bbox.x = primaryCursor;
        item.bbox.y = secondaryCursor;
        secondaryCursor += item.bbox.height + NODE_GAP;
        maxPrimary = Math.max(maxPrimary, item.bbox.width);
      } else {
        item.bbox.x = secondaryCursor;
        item.bbox.y = primaryCursor;
        secondaryCursor += item.bbox.width + NODE_GAP;
        maxPrimary = Math.max(maxPrimary, item.bbox.height);
      }
      objectMap[item.id] = item;
    }

    primaryCursor += maxPrimary + LAYER_GAP;
  }

  // Center-align each layer's cross-axis around the widest/tallest layer
  let maxCrossSpan = 0;
  const layerSpans = new Map<number, number>();
  for (const layerKey of sortedLayerKeys) {
    const items = buckets.get(layerKey)!;
    let span = 0;
    for (let i = 0; i < items.length; i++) {
      span += isHorizontal ? items[i].bbox.height : items[i].bbox.width;
      if (i > 0) span += NODE_GAP;
    }
    layerSpans.set(layerKey, span);
    if (span > maxCrossSpan) maxCrossSpan = span;
  }

  for (const layerKey of sortedLayerKeys) {
    const items = buckets.get(layerKey)!;
    const span = layerSpans.get(layerKey) ?? 0;
    const offset = (maxCrossSpan - span) / 2;
    if (offset > 0) {
      for (const item of items) {
        if (isHorizontal) {
          item.bbox.y += offset;
        } else {
          item.bbox.x += offset;
        }
      }
    }
  }
}

function resolvePositions(
  resolved: ResolvedSceneObject[],
  objectMap: Record<string, ResolvedSceneObject>
): void {
  const placed = new Set<string>();
  for (const r of resolved) {
    if (!r.object.position) {
      placed.add(r.id);
    } else if (r.object.position.at) {
      r.bbox.x = r.object.position.at[0];
      r.bbox.y = r.object.position.at[1];
      placed.add(r.id);
    }
  }

  const maxPasses = resolved.length + 2;
  for (let pass = 0; pass < maxPasses; pass++) {
    let progress = false;
    for (const r of resolved) {
      if (placed.has(r.id)) continue;
      const pos = r.object.position;
      if (!pos) {
        placed.add(r.id);
        continue;
      }

      const gap = pos.gap ?? DEFAULT_GAP;

      if (pos.rightOf && placed.has(pos.rightOf)) {
        const target = objectMap[pos.rightOf];
        if (target) {
          r.bbox.x = target.bbox.x + target.bbox.width + gap;
          if (r.object.y === undefined) {
            r.bbox.y = target.bbox.y + (target.bbox.height - r.bbox.height) / 2;
          }
          placed.add(r.id);
          progress = true;
          continue;
        }
      }

      if (pos.leftOf && placed.has(pos.leftOf)) {
        const target = objectMap[pos.leftOf];
        if (target) {
          r.bbox.x = target.bbox.x - r.bbox.width - gap;
          if (r.object.y === undefined) {
            r.bbox.y = target.bbox.y + (target.bbox.height - r.bbox.height) / 2;
          }
          placed.add(r.id);
          progress = true;
          continue;
        }
      }

      if (pos.below && placed.has(pos.below)) {
        const target = objectMap[pos.below];
        if (target) {
          if (r.object.x === undefined) {
            r.bbox.x = target.bbox.x + (target.bbox.width - r.bbox.width) / 2;
          }
          r.bbox.y = target.bbox.y + target.bbox.height + gap;
          placed.add(r.id);
          progress = true;
          continue;
        }
      }

      if (pos.above && placed.has(pos.above)) {
        const target = objectMap[pos.above];
        if (target) {
          if (r.object.x === undefined) {
            r.bbox.x = target.bbox.x + (target.bbox.width - r.bbox.width) / 2;
          }
          r.bbox.y = target.bbox.y - r.bbox.height - gap;
          placed.add(r.id);
          progress = true;
          continue;
        }
      }

      if (pos.inside && placed.has(pos.inside)) {
        const target = objectMap[pos.inside];
        if (target) {
          const pad = pos.gap ?? DEFAULT_INSIDE_PADDING;
          r.bbox.x = target.bbox.x + Math.max(pad, (target.bbox.width - r.bbox.width) / 2);
          r.bbox.y = target.bbox.y + Math.max(pad, (target.bbox.height - r.bbox.height) / 2);
          placed.add(r.id);
          progress = true;
          continue;
        }
      }
    }
    if (!progress) break;
  }
}

function applyConstraints(
  constraints: SceneConstraint[],
  objectMap: Record<string, ResolvedSceneObject>
): void {
  for (const constraint of constraints) {
    if (constraint.type === "sameSize") {
      const targets = constraint.targets
        .map((id) => objectMap[id])
        .filter((o): o is ResolvedSceneObject => Boolean(o));
      if (targets.length < 2) continue;

      const dim = constraint.dimension ?? "both";
      const maxW = Math.max(...targets.map((t) => t.bbox.width));
      const maxH = Math.max(...targets.map((t) => t.bbox.height));

      for (const t of targets) {
        if (dim === "width" || dim === "both") t.bbox.width = maxW;
        if (dim === "height" || dim === "both") t.bbox.height = maxH;
      }
    } else if (constraint.type === "align") {
      const targets = constraint.targets
        .map((id) => objectMap[id])
        .filter((o): o is ResolvedSceneObject => Boolean(o));
      if (targets.length < 2) continue;

      const anchor = targets[0].bbox;
      const anchorCx = anchor.x + anchor.width / 2;
      const anchorCy = anchor.y + anchor.height / 2;

      for (let i = 1; i < targets.length; i++) {
        const t = targets[i];
        switch (constraint.axis) {
          case "x":
            t.bbox.x = anchor.x;
            break;
          case "y":
            t.bbox.y = anchor.y;
            break;
          case "centerX":
            t.bbox.x = anchorCx - t.bbox.width / 2;
            break;
          case "centerY":
            t.bbox.y = anchorCy - t.bbox.height / 2;
            break;
        }
      }
    } else if (constraint.type === "distribute") {
      const targets = constraint.targets
        .map((id) => objectMap[id])
        .filter((o): o is ResolvedSceneObject => Boolean(o));
      if (targets.length < 2) continue;

      if (constraint.gap !== undefined) {
        const gap = constraint.gap;
        if (constraint.axis === "x") {
          let cursor = targets[0].bbox.x + targets[0].bbox.width + gap;
          for (let i = 1; i < targets.length; i++) {
            targets[i].bbox.x = cursor;
            cursor += targets[i].bbox.width + gap;
          }
        } else {
          let cursor = targets[0].bbox.y + targets[0].bbox.height + gap;
          for (let i = 1; i < targets.length; i++) {
            targets[i].bbox.y = cursor;
            cursor += targets[i].bbox.height + gap;
          }
        }
      } else {
        if (targets.length < 3) continue;
        if (constraint.axis === "x") {
          const sorted = [...targets].sort((a, b) => a.bbox.x - b.bbox.x);
          const first = sorted[0];
          const last = sorted[sorted.length - 1];
          const totalObjW = sorted.reduce((sum, t) => sum + t.bbox.width, 0);
          const totalSpan = last.bbox.x + last.bbox.width - first.bbox.x;
          const gap = (totalSpan - totalObjW) / (sorted.length - 1);
          let cursor = first.bbox.x + first.bbox.width + gap;
          for (let i = 1; i < sorted.length - 1; i++) {
            sorted[i].bbox.x = cursor;
            cursor += sorted[i].bbox.width + gap;
          }
        } else {
          const sorted = [...targets].sort((a, b) => a.bbox.y - b.bbox.y);
          const first = sorted[0];
          const last = sorted[sorted.length - 1];
          const totalObjH = sorted.reduce((sum, t) => sum + t.bbox.height, 0);
          const totalSpan = last.bbox.y + last.bbox.height - first.bbox.y;
          const gap = (totalSpan - totalObjH) / (sorted.length - 1);
          let cursor = first.bbox.y + first.bbox.height + gap;
          for (let i = 1; i < sorted.length - 1; i++) {
            sorted[i].bbox.y = cursor;
            cursor += sorted[i].bbox.height + gap;
          }
        }
      }
    } else if (constraint.type === "inside") {
      const container = objectMap[constraint.container];
      if (!container) continue;
      const targets = constraint.targets
        .map((id) => objectMap[id])
        .filter((o): o is ResolvedSceneObject => Boolean(o));
      if (targets.length === 0) continue;

      const pad = constraint.padding ?? DEFAULT_INSIDE_PADDING;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const t of targets) {
        if (t.bbox.x < minX) minX = t.bbox.x;
        if (t.bbox.y < minY) minY = t.bbox.y;
        if (t.bbox.x + t.bbox.width > maxX) maxX = t.bbox.x + t.bbox.width;
        if (t.bbox.y + t.bbox.height > maxY) maxY = t.bbox.y + t.bbox.height;
      }

      const reqX = minX - pad;
      const reqY = minY - pad;
      const reqMaxX = maxX + pad;
      const reqMaxY = maxY + pad;

      const curMaxX = container.bbox.x + container.bbox.width;
      const curMaxY = container.bbox.y + container.bbox.height;

      const newX = Math.min(container.bbox.x, reqX);
      const newY = Math.min(container.bbox.y, reqY);
      const newMaxX = Math.max(curMaxX, reqMaxX);
      const newMaxY = Math.max(curMaxY, reqMaxY);

      container.bbox.x = newX;
      container.bbox.y = newY;
      container.bbox.width = newMaxX - newX;
      container.bbox.height = newMaxY - newY;
    }
  }
}

function intersectBoundary(
  resolved: ResolvedSceneObject,
  toward: Point
): Point {
  const { bbox, object } = resolved;
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;

  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
    return { x: cx, y: cy };
  }

  if (object.type === "circle" || object.type === "ellipse") {
    const rx = bbox.width / 2;
    const ry = bbox.height / 2;
    const denom = Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
    if (denom < 1e-6) return { x: cx, y: cy };
    return {
      x: cx + dx / denom,
      y: cy + dy / denom,
    };
  }

  if (object.type === "diamond") {
    const rx = bbox.width / 2;
    const ry = bbox.height / 2;
    const scale = Math.abs(dx) / rx + Math.abs(dy) / ry;
    if (scale < 1e-6) return { x: cx, y: cy };
    return {
      x: cx + dx / scale,
      y: cy + dy / scale,
    };
  }

  // Axis-aligned bounding box ray intersection
  const halfW = bbox.width / 2;
  const halfH = bbox.height / 2;
  const tx = Math.abs(dx) > 1e-6 ? halfW / Math.abs(dx) : Infinity;
  const ty = Math.abs(dy) > 1e-6 ? halfH / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);

  return {
    x: cx + dx * t,
    y: cy + dy * t,
  };
}

function boxesOverlap(a: BoundingBox, b: BoundingBox, margin = 4): boolean {
  return !(
    a.x + a.width + margin <= b.x ||
    b.x + b.width + margin <= a.x ||
    a.y + a.height + margin <= b.y ||
    b.y + b.height + margin <= a.y
  );
}

function placeConnectorLabel(
  label: string,
  anchor: Point,
  tangent: Point,
  obstacles: BoundingBox[]
): { position: Point; bbox: BoundingBox } {
  const size = estimateTextSize(label, undefined, 12);
  const w = size.width + 10;
  const h = size.height + 4;

  const len = Math.hypot(tangent.x, tangent.y) || 1;
  const nx = -tangent.y / len;
  const ny = tangent.x / len;
  const tx = tangent.x / len;
  const ty = tangent.y / len;

  const offsets: Array<[number, number]> = [
    [0, -14],
    [0, 16],
    [nx * 16, ny * 16],
    [-nx * 16, -ny * 16],
    [nx * 28, ny * 28],
    [-nx * 28, -ny * 28],
    [tx * 24 + nx * 16, ty * 24 + ny * 16],
    [-tx * 24 + nx * 16, -ty * 24 + ny * 16],
    [nx * 42, ny * 42],
  ];

  for (const [ox, oy] of offsets) {
    const cx = anchor.x + ox;
    const cy = anchor.y + oy;
    const candidate: BoundingBox = {
      x: cx - w / 2,
      y: cy - h / 2,
      width: w,
      height: h,
    };
    const hits = obstacles.some((obs) => boxesOverlap(candidate, obs, 2));
    if (!hits) {
      return { position: { x: cx, y: cy }, bbox: candidate };
    }
  }

  const fallbackX = anchor.x;
  const fallbackY = anchor.y - 14;
  return {
    position: { x: fallbackX, y: fallbackY },
    bbox: { x: fallbackX - w / 2, y: fallbackY - h / 2, width: w, height: h },
  };
}

function resolveConnectors(
  connections: SceneConnection[],
  objectMap: Record<string, ResolvedSceneObject>,
  allObjectBoxes: BoundingBox[]
): ResolvedConnector[] {
  const result: ResolvedConnector[] = [];
  const placedLabels: BoundingBox[] = [];

  for (let i = 0; i < connections.length; i++) {
    const conn = connections[i];
    const fromObj = objectMap[conn.from];
    const toObj = objectMap[conn.to];
    if (!fromObj || !toObj) continue;

    const fromCenter = fromObj.ports.center;
    const toCenter = toObj.ports.center;

    const fromPoint =
      conn.fromPort && fromObj.ports[conn.fromPort]
        ? fromObj.ports[conn.fromPort]
        : intersectBoundary(fromObj, toCenter);

    const toPoint =
      conn.toPort && toObj.ports[conn.toPort]
        ? toObj.ports[conn.toPort]
        : intersectBoundary(toObj, fromCenter);

    const curve = conn.curve ?? "straight";
    let pathD: string;
    let mid: Point;
    let tangent: Point = { x: toPoint.x - fromPoint.x, y: toPoint.y - fromPoint.y };

    let minX = Math.min(fromPoint.x, toPoint.x);
    let minY = Math.min(fromPoint.y, toPoint.y);
    let maxX = Math.max(fromPoint.x, toPoint.x);
    let maxY = Math.max(fromPoint.y, toPoint.y);

    if (curve === "curved") {
      const dx = toPoint.x - fromPoint.x;
      const dy = toPoint.y - fromPoint.y;
      const dist = Math.hypot(dx, dy) || 1;
      const offset = Math.min(44, dist * 0.22);
      const nx = -dy / dist;
      const ny = dx / dist;
      const cx = (fromPoint.x + toPoint.x) / 2 + nx * offset;
      const cy = (fromPoint.y + toPoint.y) / 2 + ny * offset;
      pathD = `M ${fromPoint.x.toFixed(2)} ${fromPoint.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${toPoint.x.toFixed(2)} ${toPoint.y.toFixed(2)}`;
      mid = {
        x: 0.25 * fromPoint.x + 0.5 * cx + 0.25 * toPoint.x,
        y: 0.25 * fromPoint.y + 0.5 * cy + 0.25 * toPoint.y,
      };
      minX = Math.min(minX, cx);
      minY = Math.min(minY, cy);
      maxX = Math.max(maxX, cx);
      maxY = Math.max(maxY, cy);
    } else if (curve === "orthogonal") {
      const dx = Math.abs(toPoint.x - fromPoint.x);
      const dy = Math.abs(toPoint.y - fromPoint.y);
      const horizontalFirst =
        conn.fromPort === "left" ||
        conn.fromPort === "right" ||
        (conn.fromPort !== "top" && conn.fromPort !== "bottom" && dx >= dy);

      if (horizontalFirst) {
        const mx = (fromPoint.x + toPoint.x) / 2;
        pathD = `M ${fromPoint.x.toFixed(2)} ${fromPoint.y.toFixed(2)} L ${mx.toFixed(2)} ${fromPoint.y.toFixed(2)} L ${mx.toFixed(2)} ${toPoint.y.toFixed(2)} L ${toPoint.x.toFixed(2)} ${toPoint.y.toFixed(2)}`;
        mid = { x: mx, y: (fromPoint.y + toPoint.y) / 2 };
        tangent = { x: 0, y: toPoint.y - fromPoint.y || 1 };
      } else {
        const my = (fromPoint.y + toPoint.y) / 2;
        pathD = `M ${fromPoint.x.toFixed(2)} ${fromPoint.y.toFixed(2)} L ${fromPoint.x.toFixed(2)} ${my.toFixed(2)} L ${toPoint.x.toFixed(2)} ${my.toFixed(2)} L ${toPoint.x.toFixed(2)} ${toPoint.y.toFixed(2)}`;
        mid = { x: (fromPoint.x + toPoint.x) / 2, y: my };
        tangent = { x: toPoint.x - fromPoint.x || 1, y: 0 };
      }
    } else {
      pathD = `M ${fromPoint.x.toFixed(2)} ${fromPoint.y.toFixed(2)} L ${toPoint.x.toFixed(2)} ${toPoint.y.toFixed(2)}`;
      mid = {
        x: (fromPoint.x + toPoint.x) / 2,
        y: (fromPoint.y + toPoint.y) / 2,
      };
    }

    let labelPosition: Point | undefined;
    let labelBBox: BoundingBox | undefined;

    if (conn.label) {
      const placed = placeConnectorLabel(conn.label, mid, tangent, [
        ...allObjectBoxes,
        ...placedLabels,
      ]);
      labelPosition = placed.position;
      labelBBox = placed.bbox;
      placedLabels.push(labelBBox);
      minX = Math.min(minX, labelBBox.x);
      minY = Math.min(minY, labelBBox.y);
      maxX = Math.max(maxX, labelBBox.x + labelBBox.width);
      maxY = Math.max(maxY, labelBBox.y + labelBBox.height);
    }

    result.push({
      id: conn.id ?? `conn-${conn.from}-${conn.to}-${i}`,
      connection: conn,
      fromPoint,
      toPoint,
      pathD,
      labelPosition,
      labelBBox,
      bounds: {
        x: minX,
        y: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
      },
    });
  }

  return result;
}

export function computeTightViewBox(
  objects: ResolvedSceneObject[],
  connectors: ResolvedConnector[],
  padding: number,
  minWidth?: number,
  minHeight?: number
): BoundingBox {
  if (objects.length === 0 && connectors.length === 0) {
    const w = minWidth ?? 320;
    const h = minHeight ?? 200;
    return { x: 0, y: 0, width: w, height: h };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    if (obj.bbox.x < minX) minX = obj.bbox.x;
    if (obj.bbox.y < minY) minY = obj.bbox.y;
    if (obj.bbox.x + obj.bbox.width > maxX) maxX = obj.bbox.x + obj.bbox.width;
    if (obj.bbox.y + obj.bbox.height > maxY) maxY = obj.bbox.y + obj.bbox.height;
  }

  for (const conn of connectors) {
    if (conn.bounds.x < minX) minX = conn.bounds.x;
    if (conn.bounds.y < minY) minY = conn.bounds.y;
    if (conn.bounds.x + conn.bounds.width > maxX) maxX = conn.bounds.x + conn.bounds.width;
    if (conn.bounds.y + conn.bounds.height > maxY) maxY = conn.bounds.y + conn.bounds.height;
  }

  const vx = minX - padding;
  const vy = minY - padding;
  const vw = Math.max(minWidth ?? 1, maxX - minX + padding * 2);
  const vh = Math.max(minHeight ?? 1, maxY - minY + padding * 2);

  return {
    x: Number(vx.toFixed(2)),
    y: Number(vy.toFixed(2)),
    width: Number(vw.toFixed(2)),
    height: Number(vh.toFixed(2)),
  };
}

/**
 * Deterministic layout & constraint solver for SceneGraphSpec.
 */
export function layoutSceneGraph(
  spec: SceneGraphSpec,
  options: LayoutOptions = {}
): ResolvedSceneLayout {
  const themeMode: VisualThemeMode =
    options.theme ??
    (spec.canvas?.theme === "dark" ? "dark" : "light");
  const tokens = getVisualDesignTokens(themeMode);
  const depth = options.depth ?? 0;

  const resolved: ResolvedSceneObject[] = [];
  const objectMap: Record<string, ResolvedSceneObject> = {};

  for (const obj of spec.objects) {
    const intrinsic = computeIntrinsicSize(obj, tokens, depth, options.resolveSubfigure);
    const bbox: BoundingBox = {
      x: obj.x ?? obj.position?.at?.[0] ?? 0,
      y: obj.y ?? obj.position?.at?.[1] ?? 0,
      width: intrinsic.width,
      height: intrinsic.height,
    };
    const item: ResolvedSceneObject = {
      id: obj.id,
      object: obj,
      bbox,
      ports: {},
      children: intrinsic.children,
      subfigureLayout: intrinsic.subfigureLayout,
    };
    resolved.push(item);
    objectMap[obj.id] = item;
  }

  const connections = spec.connections ?? [];
  const direction = spec.direction ?? "LR";

  // 1. Layered DAG auto-layout for objects without explicit coordinates
  autoLayoutUnpositioned(resolved, objectMap, connections, direction);

  // 2. Relative positioning (`at`, `rightOf`, `leftOf`, `above`, `below`, `inside`)
  resolvePositions(resolved, objectMap);

  // 3. Constraint passes
  if (spec.constraints && spec.constraints.length > 0) {
    applyConstraints(spec.constraints, objectMap);
    // Re-run position resolution if sameSize changed sizes of anchors
    resolvePositions(resolved, objectMap);
  }

  // 4. Compute final ports in current coordinate space
  for (const r of resolved) {
    r.ports = computeObjectPorts(r.object, r.bbox);
  }

  // 5. Route connectors with non-overlapping label placement
  const allBoxes = resolved.map((r) => r.bbox);
  const connectors = resolveConnectors(connections, objectMap, allBoxes);

  // 6. Compute tight viewBox with padding
  const padding = spec.canvas?.padding ?? tokens.padding;
  const viewBox = computeTightViewBox(
    resolved,
    connectors,
    padding,
    spec.canvas?.width,
    spec.canvas?.height
  );

  return {
    objects: resolved,
    objectMap,
    connectors,
    viewBox,
    viewBoxString: `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`,
    width: viewBox.width,
    height: viewBox.height,
    tokens,
  };
}
