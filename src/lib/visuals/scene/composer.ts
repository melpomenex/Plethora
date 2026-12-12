import type { BoundingBox, SceneGraphSpec, SceneObject } from "../types";
import type { VisualDesignTokens, VisualThemeMode } from "../designTokens";
import {
  computeObjectPorts,
  layoutSceneGraph,
  type Point,
  type ResolvedConnector,
  type ResolvedPortMap,
  type ResolvedSceneLayout,
  type ResolvedSceneObject,
  type SubfigureResolver,
} from "./layout";

const MAX_SUBFIGURE_DEPTH = 8;

function translatePoint(p: Point, dx: number, dy: number): Point {
  return { x: p.x + dx, y: p.y + dy };
}

function translateBBox(b: BoundingBox, dx: number, dy: number): BoundingBox {
  return {
    x: b.x + dx,
    y: b.y + dy,
    width: b.width,
    height: b.height,
  };
}

function translatePorts(ports: ResolvedPortMap, dx: number, dy: number): ResolvedPortMap {
  const out: ResolvedPortMap = {};
  for (const [key, pt] of Object.entries(ports)) {
    out[key] = translatePoint(pt, dx, dy);
  }
  return out;
}

function translatePathD(d: string, dx: number, dy: number): string {
  // Translates absolute M / L / Q coordinates emitted by layoutSceneGraph
  const tokens = d.trim().split(/\s+/);
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const cmd = tokens[i];
    if (cmd === "M" || cmd === "L") {
      out.push(cmd);
      const x = parseFloat(tokens[i + 1]);
      const y = parseFloat(tokens[i + 2]);
      out.push((x + dx).toFixed(2), (y + dy).toFixed(2));
      i += 3;
    } else if (cmd === "Q") {
      out.push(cmd);
      const cx = parseFloat(tokens[i + 1]);
      const cy = parseFloat(tokens[i + 2]);
      const x = parseFloat(tokens[i + 3]);
      const y = parseFloat(tokens[i + 4]);
      out.push(
        (cx + dx).toFixed(2),
        (cy + dy).toFixed(2),
        (x + dx).toFixed(2),
        (y + dy).toFixed(2)
      );
      i += 5;
    } else {
      out.push(cmd);
      i++;
    }
  }
  return out.join(" ");
}

function createSubfigureResolver(): SubfigureResolver {
  const resolveSubfigure: SubfigureResolver = (
    obj: SceneObject,
    tokens: VisualDesignTokens,
    depth: number
  ) => {
    if (!obj.subfigure || depth > MAX_SUBFIGURE_DEPTH) {
      return undefined;
    }
    const subLayout = layoutSceneGraph(obj.subfigure, {
      theme: tokens.mode,
      depth,
      resolveSubfigure,
    });
    return {
      width: subLayout.width,
      height: subLayout.height,
      layout: subLayout,
    };
  };
  return resolveSubfigure;
}

function flattenResolvedLayout(
  layout: ResolvedSceneLayout,
  prefix: string,
  offsetX: number,
  offsetY: number,
  outObjects: ResolvedSceneObject[],
  outObjectMap: Record<string, ResolvedSceneObject>,
  outConnectors: ResolvedConnector[]
): void {
  for (const item of layout.objects) {
    const qualifiedId = prefix ? `${prefix}.${item.id}` : item.id;
    const translatedBBox = translateBBox(item.bbox, offsetX, offsetY);
    const translatedPorts = translatePorts(item.ports, offsetX, offsetY);

    if (item.object.type === "subfigure" && item.subfigureLayout) {
      const subLayout = item.subfigureLayout;
      const subOffsetX = translatedBBox.x - subLayout.viewBox.x;
      const subOffsetY = translatedBBox.y - subLayout.viewBox.y;

      // Expose child ports in parent space on the subfigure's port map
      const mergedPorts: ResolvedPortMap = {
        ...computeObjectPorts(item.object, translatedBBox),
        ...translatedPorts,
      };
      for (const child of subLayout.objects) {
        const childPorts = translatePorts(child.ports, subOffsetX, subOffsetY);
        for (const [portName, pt] of Object.entries(childPorts)) {
          mergedPorts[`${child.id}.${portName}`] = pt;
        }
      }

      const containerResolved: ResolvedSceneObject = {
        id: qualifiedId,
        object: {
          ...item.object,
          allowsOverlap: item.object.allowsOverlap ?? true,
        },
        bbox: translatedBBox,
        ports: mergedPorts,
        subfigureLayout: subLayout,
      };

      outObjects.push(containerResolved);
      outObjectMap[qualifiedId] = containerResolved;

      flattenResolvedLayout(
        subLayout,
        qualifiedId,
        subOffsetX,
        subOffsetY,
        outObjects,
        outObjectMap,
        outConnectors
      );
    } else {
      const resolvedItem: ResolvedSceneObject = {
        id: qualifiedId,
        object: item.object,
        bbox: translatedBBox,
        ports: translatedPorts,
        children: item.children,
      };
      outObjects.push(resolvedItem);
      outObjectMap[qualifiedId] = resolvedItem;
    }
  }

  for (const conn of layout.connectors) {
    const qualifiedConnId = prefix ? `${prefix}.${conn.id}` : conn.id;
    const qualifiedFrom = prefix ? `${prefix}.${conn.connection.from}` : conn.connection.from;
    const qualifiedTo = prefix ? `${prefix}.${conn.connection.to}` : conn.connection.to;

    outConnectors.push({
      id: qualifiedConnId,
      connection: {
        ...conn.connection,
        id: qualifiedConnId,
        from: qualifiedFrom,
        to: qualifiedTo,
      },
      fromPoint: translatePoint(conn.fromPoint, offsetX, offsetY),
      toPoint: translatePoint(conn.toPoint, offsetX, offsetY),
      pathD: translatePathD(conn.pathD, offsetX, offsetY),
      labelPosition: conn.labelPosition
        ? translatePoint(conn.labelPosition, offsetX, offsetY)
        : undefined,
      labelBBox: conn.labelBBox
        ? translateBBox(conn.labelBBox, offsetX, offsetY)
        : undefined,
      bounds: translateBBox(conn.bounds, offsetX, offsetY),
    });
  }
}

/**
 * FigTree-style recursive subfigure composer.
 * Lays out nested `subfigure` nodes independently in local coordinate spaces,
 * computes port coordinates in parent space, and flattens/composes into resolved geometry
 * with consistent design tokens.
 */
export function composeSceneGraph(
  spec: SceneGraphSpec,
  options: { theme?: VisualThemeMode } = {}
): ResolvedSceneLayout {
  const resolveSubfigure = createSubfigureResolver();
  const rootLayout = layoutSceneGraph(spec, {
    theme: options.theme,
    depth: 0,
    resolveSubfigure,
  });

  const hasSubfigures = rootLayout.objects.some(
    (o) => o.object.type === "subfigure" && o.subfigureLayout
  );
  if (!hasSubfigures) {
    return rootLayout;
  }

  const flatObjects: ResolvedSceneObject[] = [];
  const flatObjectMap: Record<string, ResolvedSceneObject> = {};
  const flatConnectors: ResolvedConnector[] = [];

  flattenResolvedLayout(
    rootLayout,
    "",
    0,
    0,
    flatObjects,
    flatObjectMap,
    flatConnectors
  );

  return {
    objects: flatObjects,
    objectMap: flatObjectMap,
    connectors: flatConnectors,
    viewBox: rootLayout.viewBox,
    viewBoxString: rootLayout.viewBoxString,
    width: rootLayout.width,
    height: rootLayout.height,
    tokens: rootLayout.tokens,
  };
}
