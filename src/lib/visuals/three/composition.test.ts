import { expect, test } from "vitest";
import { Box3, PerspectiveCamera, Vector3 } from "three";
import { compose, computeFitDistance, place, projectSilhouette, type Rect } from "./composition";
import { samples } from "./capture";
import { template } from "./core";

test("a camera aligned with a teaching vector is rejected", () => {
  const arrow = { start: new Vector3(), anchor: new Vector3(0, 0, 1), priority: 5, radius: 0 };
  const pick = () => compose([arrow], new Vector3(), 1, 1, [0, 0, 1]);
  expect(Math.abs(pick().z)).toBeLessThan(0.9);
  expect(pick().toArray()).toEqual(pick().toArray());
});

test("coincident labels find stable non-overlapping alternatives on narrow screens", () => {
  const used: Rect[] = [];
  for (let i = 0; i < 8; i++) {
    const result = place(125, 100, 250, 200, 65, used);
    expect(result).toBeDefined();
    expect(result!.left).toBeGreaterThanOrEqual(0);
    expect(result!.left + result!.width).toBeLessThanOrEqual(250);
    expect(result!.top + result!.height).toBeLessThanOrEqual(200);
    for (const earlier of used.slice(0, -1)) {
      expect(
        Math.abs(earlier.left - result!.left) >= 65 || Math.abs(earlier.top - result!.top) >= 23
      ).toBe(true);
    }
  }
});

test("computeFitDistance frames an elongated assembly to ~65-75% viewport height", () => {
  const box = new Box3(new Vector3(-1, -2.5, -1), new Vector3(1, 2.5, 1));
  const dir = new Vector3(4, 2.8, 5.5).normalize();
  const fov = 38;
  const aspect = 16 / 9;
  const { distance, projH } = computeFitDistance(box, dir, fov, aspect, 0.7);
  const cam = new PerspectiveCamera(fov, aspect, 0.01, 1000);
  cam.position.copy(dir.clone().multiplyScalar(distance));
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  const sil = projectSilhouette(box, cam, 800, 450, 0)!;
  const heightFraction = sil.height / 450;
  expect(projH).toBeGreaterThan(4.5);
  expect(heightFraction).toBeGreaterThanOrEqual(0.58);
  expect(heightFraction).toBeLessThanOrEqual(0.82);
});

test("labels are pushed outside the 3D silhouette and stay on the anchor's side", () => {
  const silhouette: Rect = { left: 220, top: 90, width: 200, height: 220 };
  const used: Rect[] = [];
  const rightLabel = place(390, 200, 640, 400, 90, used, undefined, 12, silhouette);
  const leftLabel = place(250, 200, 640, 400, 90, used, undefined, 12, silhouette);
  expect(rightLabel).toBeDefined();
  expect(leftLabel).toBeDefined();
  // Neither label overlaps the silhouette horizontally.
  expect(rightLabel!.left).toBeGreaterThanOrEqual(silhouette.left + silhouette.width);
  expect(leftLabel!.left + leftLabel!.width).toBeLessThanOrEqual(silhouette.left);
  // Overflow stays near the anchor Y instead of pinning to the extreme top corner.
  expect(Math.abs(rightLabel!.top - 188)).toBeLessThan(80);
});

test("sampling changes a valid control without mutating the original", () => {
  const scene = template("cross");
  const original = structuredClone(scene.params);
  expect(samples(scene)[3].scene.params).not.toEqual(original);
  expect(scene.params).toEqual(original);
  expect(new Set(samples(template("projectile")).map((s) => s.time)).size).toBe(4);
});

test.each([0.42, 1, 2])("fits each corner tightly in perspective at aspect %f", (aspect) => {
  const box = new Box3(new Vector3(-10, 1, -2), new Vector3(4, 4, 0.5));
  const center = box.getCenter(new Vector3());
  for (const direction of [
    new Vector3(3, 2, 4),
    new Vector3(0.11, 1, 0.04),
    new Vector3(0, 1, 0.0001),
  ]) {
    const { distance } = computeFitDistance(box, direction, 38, aspect);
    const camera = new PerspectiveCamera(38, aspect, 0.001, 1000);
    camera.position.copy(center).addScaledVector(direction.normalize(), distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    let extent = 0;
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const p = new Vector3(x, y, z).project(camera);
          expect(Math.abs(p.z)).toBeLessThan(1);
          extent = Math.max(extent, Math.abs(p.x), Math.abs(p.y));
        }
    expect(extent).toBeCloseTo(0.7, 6);
  }
});

test("wide objects leave portrait labels in the top or bottom margin", () => {
  const silhouette = { left: 0, top: 100, width: 300, height: 300 };
  const label = place(150, 180, 300, 500, 120, [], undefined, 12, silhouette)!;
  expect(label.top + label.height).toBeLessThan(silhouette.top);
  expect(label.left).toBe(90);
});

test("orbit across the center keeps a clear label on its original side", () => {
  const previous = place(199, 150, 400, 300, 65, [])!;
  const next = place(201, 150, 400, 300, 65, [], previous.index)!;
  expect(next.left - previous.left).toBe(2);
});

test("bond endpoints sharing site anchors do not mask ligand overlap", () => {
  const center = new Vector3();
  const sites = [
    new Vector3(0, 1, 0),
    new Vector3(0, -1, 0),
    ...[0, 1, 2].map(
      (i) => new Vector3(Math.cos((i * 2 * Math.PI) / 3), 0, Math.sin((i * 2 * Math.PI) / 3))
    ),
  ];
  const marks = sites.flatMap((anchor) => [
    { anchor, priority: 1, radius: 0.15 },
    { anchor, priority: 2, radius: 0, start: center },
  ]);
  const eye = compose(marks, center, 1.7, 1.52, [0.7, 0.5, 1]);
  const camera = new PerspectiveCamera(38, 1.52, 0.01, 100);
  camera.position.copy(eye).multiplyScalar(5.78);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  const projected = [...sites, center].map((p) => p.clone().project(camera));
  for (const [i, p] of projected.entries())
    for (const q of projected.slice(i + 1))
      expect(Math.hypot((p.x - q.x) * 1.52, p.y - q.y)).toBeGreaterThan(0.15);
});
