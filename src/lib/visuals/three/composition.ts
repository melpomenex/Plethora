import { Box3, Vector3, PerspectiveCamera, type Camera } from "three";
import type { V } from "./types.ts";

export interface Landmark {
  anchor: Vector3;
  start?: Vector3;
  priority: number;
  radius: number;
}

/**
 * Compute camera distance along `direction` so the 3D bounding box fills
 * `fill` fraction (default 0.70, ~65-75%) of the viewport height/width.
 */
export function computeFitDistance(
  box: Box3,
  direction: Vector3,
  fovDeg: number,
  aspect: number,
  fill = 0.7
): { distance: number; projW: number; projH: number; projD: number } {
  const forward = direction.clone().normalize();
  // Match Three's default lookAt up vector even for nearly vertical views.
  if (!forward.lengthSq()) forward.set(0, 0, 1);
  if (!forward.x && !forward.z) forward.setZ(0.0001).normalize();
  const worldUp = new Vector3(0, 1, 0);
  const right = new Vector3().crossVectors(worldUp, forward).normalize();
  const up = new Vector3().crossVectors(forward, right).normalize();

  const corners = [
    new Vector3(box.min.x, box.min.y, box.min.z),
    new Vector3(box.min.x, box.min.y, box.max.z),
    new Vector3(box.min.x, box.max.y, box.min.z),
    new Vector3(box.min.x, box.max.y, box.max.z),
    new Vector3(box.max.x, box.min.y, box.min.z),
    new Vector3(box.max.x, box.min.y, box.max.z),
    new Vector3(box.max.x, box.max.y, box.min.z),
    new Vector3(box.max.x, box.max.y, box.max.z),
  ];

  const center = box.getCenter(new Vector3());
  const safeAspect = Math.max(0.001, aspect);
  const safeFill = Math.max(0.35, Math.min(0.9, fill));
  const slope = safeFill * Math.tan((fovDeg * Math.PI) / 360);
  let distance = 0.04 / (slope * Math.min(1, safeAspect));
  let maxX = 0,
    maxY = 0,
    maxZ = 0;
  for (const c of corners) {
    const rel = c.sub(center);
    const x = Math.abs(rel.dot(right)),
      y = Math.abs(rel.dot(up)),
      z = rel.dot(forward);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, Math.abs(z));
    // Solve both frustum inequalities at this corner's actual depth.
    distance = Math.max(distance, z + Math.max(x / safeAspect, y, 0.04) / slope);
  }

  const projW = Math.max(0.08, maxX * 2);
  const projH = Math.max(0.08, maxY * 2);
  const projD = Math.max(0.04, maxZ * 2);

  return { distance, projW, projH, projD };
}

/** Project a 3D bounding box into a padded 2D screen-space silhouette rectangle. */
export function projectSilhouette(
  box: Box3,
  camera: Camera,
  w: number,
  h: number,
  pad = 8
): Rect | undefined {
  if (box.isEmpty()) return undefined;
  const corners = [
    new Vector3(box.min.x, box.min.y, box.min.z),
    new Vector3(box.min.x, box.min.y, box.max.z),
    new Vector3(box.min.x, box.max.y, box.min.z),
    new Vector3(box.min.x, box.max.y, box.max.z),
    new Vector3(box.max.x, box.min.y, box.min.z),
    new Vector3(box.max.x, box.min.y, box.max.z),
    new Vector3(box.max.x, box.max.y, box.min.z),
    new Vector3(box.max.x, box.max.y, box.max.z),
  ];
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let visible = false;
  for (const c of corners) {
    c.project(camera);
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || Math.abs(c.z) > 1.2) continue;
    visible = true;
    const sx = ((1 + c.x) * w) / 2;
    const sy = ((1 - c.y) * h) / 2;
    minX = Math.min(minX, sx);
    minY = Math.min(minY, sy);
    maxX = Math.max(maxX, sx);
    maxY = Math.max(maxY, sy);
  }
  if (!visible) return undefined;
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  const right = Math.min(w, maxX + pad);
  const bottom = Math.min(h, maxY + pad);
  if (right <= left || bottom <= top) return undefined;
  return { left, top, width: right - left, height: bottom - top };
}

// Score projected landmarks instead of rendering every candidate. Screen-space
// discs approximate occlusion, with extra clearance for text and arrow tips.
export function compose(
  points: Landmark[],
  center: Vector3,
  radius: number,
  aspect: number,
  preferred: V,
  count = points.length < 4 ? 8 : 32
) {
  const camera = new PerspectiveCamera(38, aspect, 0.001, 100000);
  const distance = (radius * 3.4) / Math.min(1, aspect);
  let best = -Infinity;
  let direction = new Vector3(...preferred).normalize();
  const landmarks = points
    .slice()
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 32);
  const n = Math.min(48, Math.max(1, count));
  for (let i = 0; i < n; i++) {
    const theta = i * 2.39996323,
      y = (i / n) * 1.15 - 0.3,
      r = Math.sqrt(1 - y * y);
    const eye = i === 0 ? direction : new Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
    camera.position.copy(center).addScaledVector(eye, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const projected = landmarks.map((p) => p.anchor.clone().project(camera));
    // A pair of arrows seen edge-on can look parallel despite well-separated tips.
    const vectors = landmarks.flatMap((p, j) =>
      p.start && p.priority >= 3
        ? [
            {
              screen: projected[j].clone().sub(p.start.clone().project(camera)),
              axis: p.anchor.clone().sub(p.start).normalize(),
            },
          ]
        : []
    );
    let score = (i === 0 ? 0.15 : 0) + 0.1 * eye.y;
    for (const [j, a] of vectors.entries()) {
      for (const b of vectors.slice(0, j)) {
        const u = a.screen,
          v = b.screen;
        const area = Math.abs(u.x * v.y - u.y * v.x) * aspect;
        score += 3 * Math.min(0.5, area);
        // Avoid flattening distinct directions into a single projected line,
        // even if a third long arrow dominates the projected area.
        if (Math.abs(a.axis.dot(b.axis)) < 0.95) {
          const scale = Math.hypot(u.x * aspect, u.y) * Math.hypot(v.x * aspect, v.y);
          score -= 5 * Math.max(0, 0.45 - area / Math.max(1e-10, scale));
        }
      }
    }
    for (const [j, p] of landmarks.entries()) {
      const a = projected[j];
      let clearance = 1;
      for (const [k, b] of projected.entries()) {
        // A bond and its endpoint share a world anchor at every viewing angle.
        // Counting them as occluders masks actual overlaps between distinct sites.
        if (j === k || p.anchor.distanceToSquared(landmarks[k].anchor) < 1e-16) continue;
        const gap = Math.hypot((a.x - b.x) * aspect, a.y - b.y);
        const occluder = b.z < a.z ? (landmarks[k].radius / distance) * 2.9 : 0;
        clearance = Math.min(clearance, (gap - occluder) / 0.32);
      }
      const length = p.start ? p.start.clone().project(camera).sub(a) : null;
      const readable = length ? Math.min(1, Math.hypot(length.x * aspect, length.y) / 0.4) : 0;
      const edge = Math.max(Math.abs(a.x), Math.abs(a.y));
      score +=
        p.priority *
        (Math.max(-1, clearance) + readable + Math.min(0.6, edge) - Math.max(0, edge - 0.78) * 4);
    }
    if (score > best) {
      best = score;
      direction = eye;
    }
  }
  return direction;
}

export type Rect = { left: number; top: number; width: number; height: number };

function overlaps(a: Rect, b: Rect, gap = 3): boolean {
  return (
    a.left < b.left + b.width + gap &&
    a.left + a.width + gap > b.left &&
    a.top < b.top + b.height + gap &&
    a.top + a.height + gap > b.top
  );
}

export function place(
  x: number,
  y: number,
  w: number,
  h: number,
  width: number,
  used: Rect[],
  previous?: number,
  inset = 10,
  silhouette?: Rect
) {
  const height = 23;
  const padX = Math.max(10, Math.min(24, Math.round(w * 0.03)));
  const padY = Math.max(inset, 10);
  const minLeft = padX;
  const maxLeft = Math.max(minLeft, w - width - padX);
  const minTop = padY;
  const maxTop = Math.max(minTop, h - height - padY);

  // If the silhouette fills nearly the whole viewport, only avoid colliding with
  // other labels rather than dropping every label.
  const useSilhouette =
    silhouette &&
    (silhouette.left >= minLeft + width + 6 ||
      silhouette.left + silhouette.width + 6 <= maxLeft ||
      silhouette.top >= minTop + height + 6 ||
      silhouette.top + silhouette.height + 6 <= maxTop);
  const silCx = silhouette ? silhouette.left + silhouette.width / 2 : w / 2;
  const silCy = silhouette ? silhouette.top + silhouette.height / 2 : h / 2;

  const baseDirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [1, -1],
    [-1, -1],
    [1, 1],
    [-1, 1],
    [0, -1],
    [0, 1],
  ];
  // Prefer directions that push away from the object's silhouette center.
  const dirX = x >= silCx ? 1 : -1;
  const dirY = y >= silCy ? 1 : -1;
  const orderedDirs = [...baseDirs].sort((a, b) => {
    const sa = a[0] * dirX + a[1] * dirY * 0.45;
    const sb = b[0] * dirX + b[1] * dirY * 0.45;
    return sb - sa;
  });

  const rings = [18, 46, 78];
  const candidates: Array<{ dx: number; dy: number; gap: number }> = [];
  for (const gap of rings) {
    for (const [dx, dy] of baseDirs) candidates.push({ dx, dy, gap });
  }
  // Store the absolute offset index, not its changing rank as an anchor
  // crosses the center of the silhouette during orbit or animation.
  const order = rings.flatMap((_, ring) =>
    orderedDirs.map((dir) => ring * baseDirs.length + baseDirs.indexOf(dir))
  );
  if (previous !== undefined && previous >= 0 && previous < candidates.length) {
    order.unshift(previous);
  }

  const attempt = (cx: number, cy: number, index: number, enforceSilhouette: boolean) => {
    const left = Math.max(minLeft, Math.min(maxLeft, Math.round(cx - width / 2)));
    const top = Math.max(minTop, Math.min(maxTop, Math.round(cy - height / 2)));
    if (left + width > w || top + height > h) return;
    const candidate: Rect = { left, top, width, height };
    if (enforceSilhouette && silhouette && overlaps(candidate, silhouette, 6)) return;
    if (used.some((b) => overlaps(candidate, b, 4))) return;
    const rect = { ...candidate, index };
    used.push(rect);
    return rect;
  };

  // 1) Try local radial offsets strictly outside the silhouette.
  for (const i of order) {
    const { dx, dy, gap } = candidates[i];
    const result = attempt(
      x + dx * (width / 2 + gap),
      y + dy * (height / 2 + gap),
      i,
      Boolean(useSilhouette)
    );
    if (result) return result;
  }

  // Portrait displays often only have room above and below the model.
  if (useSilhouette && silhouette) {
    const above = silhouette.top - 6 - height / 2;
    const below = silhouette.top + silhouette.height + 6 + height / 2;
    for (const cy of y < silCy ? [above, below] : [below, above]) {
      const result = attempt(x, cy, -1, true);
      if (result) return result;
    }
  }

  // 2) Same-side margin column ordered by vertical proximity to the anchor `y`
  //    (never dumping labels into the extreme opposite top corner).
  const preferredSideLeft = x < w / 2 ? minLeft + width / 2 : maxLeft + width / 2;
  const fallbackSideLeft = x < w / 2 ? maxLeft + width / 2 : minLeft + width / 2;
  const rows: number[] = [];
  for (let row = minTop; row <= maxTop; row += 28) rows.push(row);
  rows.sort((a, b) => Math.abs(a + height / 2 - y) - Math.abs(b + height / 2 - y));

  for (const row of rows) {
    const result = attempt(preferredSideLeft, row + height / 2, -1, Boolean(useSilhouette));
    if (result) return result;
  }
  for (const row of rows) {
    if (Math.abs(row + height / 2 - y) > h * 0.45) continue;
    const result = attempt(fallbackSideLeft, row + height / 2, -1, Boolean(useSilhouette));
    if (result) return result;
  }

  // 3) If silhouette exclusion prevented any valid slot on a very tight viewport,
  //    fall back to a non-overlapping local spot near the anchor.
  if (useSilhouette) {
    for (const i of order) {
      const { dx, dy, gap } = candidates[i];
      const result = attempt(x + dx * (width / 2 + gap), y + dy * (height / 2 + gap), i, false);
      if (result) return result;
    }
  }
}

const preset = (
  color: string,
  roughness: number,
  key: number,
  rim: number,
  view: V = [4, 2.8, 5.5]
) => ({ color, roughness, key, rim, view });
const styles: Record<string, ReturnType<typeof preset>> = {
  Mathematics: preset("#267acc", 0.65, 1.9, 1.3),
  Mechanics: preset("#197fad", 0.59, 2, 1.4),
  "Fields and optics": preset("#5577cc", 0.65, 2, 1.5, [0, 0, 1]),
  Chemistry: preset("#4586c5", 0.31, 2, 1.65),
  Biology: preset("#299b89", 0.52, 2, 1.3),
  Engineering: preset("#52769b", 0.38, 2.2, 1.65),
  "Earth and space": preset("#568add", 0.8, 2.45, 1),
  "Computer science": preset("#655ccc", 0.6, 2, 1.3, [1, 2, 6]),
};
export const styleFor = (subject?: string) =>
  styles[subject ?? ""] ?? preset("#428ee8", 0.54, 2.1, 1.45);
