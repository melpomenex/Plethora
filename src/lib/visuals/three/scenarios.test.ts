import { describe, expect, it } from "vitest";
import { Box3, PerspectiveCamera, Vector3 } from "three";
import { validateInlineCustomScene } from "./inlineScene";
import { compile } from "./core";
import { computeFitDistance, projectSilhouette, place, type Rect } from "./composition";
import { compileSceneGraph } from "../scene/compiler";

const scenarios = [
  {
    name: "ATP synthase proton gradient -> ATP cutaway",
    scene: {
      title: "ATP Synthase Cutaway",
      duration: 6,
      controls: [
        { key: "explode", label: "Explode", unit: "", min: 0, max: 1, step: 0.05, initial: 0.35 },
      ],
      objects: [
        { id: "membrane", kind: "box", at: [0, 0, 0], size: [4.2, 0.5, 2.2], color: "#64748b", opacity: 0.45, label: "Inner membrane" },
        { id: "cRing", kind: "ring", at: [0, 0, 0], radius: 0.65, thickness: 0.16, color: "#3b82f6", label: "F0 c-ring" },
        { id: "stator", kind: "stalk", at: [0.95, -0.25, 0], end: [0.95, 2.1, 0], radius: 0.12, color: "#475569", label: "Stator arm" },
        { id: "rotor", kind: "stalk", at: [0, -0.1, 0], end: [0, 2.1, 0], radius: 0.15, color: "#14b8a6" },
        { id: "f1", kind: "sphere", at: [0, 2.2, 0], size: [1.9, 1.3, 1.9], color: "#f59e0b", label: "F1 head (O/L/T)" },
        { id: "hPlus", kind: "arrow", at: [-0.35, -1.4, 0], end: [-0.35, 0.7, 0], color: "#06b6d4", label: "H+ in" },
        { id: "atpOut", kind: "arrow", at: [0.5, 2.2, 0.5], end: [1.6, 2.9, 0.8], color: "#22c55e", label: "ATP out" },
        { id: "adpIn", kind: "arrow", at: [-1.6, 2.9, 0.8], end: [-0.5, 2.2, 0.5], color: "#ef4444", label: "ADP+Pi in" },
      ],
    },
  },
  {
    name: "Earth layers & plate tectonics",
    scene: {
      title: "Earth Layers Cutaway",
      objects: [
        { id: "innerCore", kind: "sphere", at: [0, 0, 0], radius: 0.6, color: "#facc15", label: "Inner core" },
        { id: "outerCore", kind: "ring", at: [0, 0, 0], radius: 1.0, thickness: 0.25, color: "#f97316", label: "Outer core" },
        { id: "mantle", kind: "ring", at: [0, 0, 0], radius: 1.75, thickness: 0.45, color: "#dc2626", label: "Mantle" },
        { id: "crust", kind: "ring", at: [0, 0, 0], radius: 2.25, thickness: 0.14, color: "#3b82f6", label: "Crust" },
        { id: "convUp", kind: "arrow", at: [0.3, 0.9, 0], end: [0.5, 1.9, 0], color: "#fb923c", label: "Upwelling" },
        { id: "subduct", kind: "arrow", at: [-2.0, 1.2, 0], end: [-1.1, 0.4, 0], color: "#60a5fa", label: "Subduction" },
      ],
    },
  },
  {
    name: "Four-stroke car engine",
    scene: {
      title: "Four-Stroke Engine Cutaway",
      duration: 8,
      objects: [
        { id: "cylinder", kind: "cylinder", at: [0, 1.0, 0], radius: 0.9, size: [1.8, 2.2, 1.8], color: "#64748b", opacity: 0.35, label: "Cylinder" },
        { id: "piston", kind: "cylinder", at: [0, "0.6+0.4*sin(t)", 0], radius: 0.82, size: [1.64, 0.5, 1.64], color: "#94a3b8", label: "Piston" },
        { id: "rod", kind: "rod", at: [0, "0.6+0.4*sin(t)", 0], end: [0, -0.8, 0], radius: 0.12, color: "#475569", label: "Connecting rod" },
        { id: "crank", kind: "ring", at: [0, -0.9, 0], radius: 0.65, thickness: 0.14, color: "#334155", label: "Crankshaft" },
        { id: "intake", kind: "arrow", at: [-0.55, 2.9, 0], end: [-0.55, 1.8, 0], color: "#3b82f6", label: "Intake" },
        { id: "exhaust", kind: "arrow", at: [0.55, 1.8, 0], end: [0.55, 2.9, 0], color: "#ef4444", label: "Exhaust" },
      ],
    },
  },
  {
    name: "Neuron action potential across membrane",
    scene: {
      title: "Action Potential Cutaway",
      duration: 6,
      objects: [
        { id: "bilayer", kind: "box", at: [0, 0, 0], size: [4.5, 0.45, 2.0], color: "#64748b", opacity: 0.4, label: "Membrane" },
        { id: "naChannel", kind: "cylinder", at: [-1.0, 0, 0], radius: 0.35, size: [0.7, 0.9, 0.7], color: "#3b82f6", label: "Na+ channel" },
        { id: "kChannel", kind: "cylinder", at: [1.0, 0, 0], radius: 0.35, size: [0.7, 0.9, 0.7], color: "#a855f7", label: "K+ channel" },
        { id: "naIn", kind: "arrow", at: [-1.0, 1.3, 0], end: [-1.0, -1.2, 0], color: "#06b6d4", label: "Na+ in" },
        { id: "kOut", kind: "arrow", at: [1.0, -1.2, 0], end: [1.0, 1.3, 0], color: "#f97316", label: "K+ out" },
      ],
    },
  },
  {
    name: "Total solar eclipse",
    scene: {
      title: "Total Solar Eclipse",
      objects: [
        { id: "sun", kind: "sphere", at: [-3.2, 0, 0], radius: 1.1, color: "#facc15", label: "Sun" },
        { id: "moon", kind: "sphere", at: [0.6, 0, 0], radius: 0.32, color: "#94a3b8", label: "Moon" },
        { id: "earth", kind: "sphere", at: [2.6, 0, 0], radius: 0.65, color: "#3b82f6", label: "Earth" },
        { id: "umbra", kind: "cone", at: [1.6, 0, 0], end: [2.4, 0, 0], radius: 0.32, color: "#1e293b", opacity: 0.5, label: "Umbra" },
        { id: "orbit", kind: "ring", at: [2.6, 0, 0], radius: 2.0, thickness: 0.03, rotate: [0.09, 0, 0], color: "#cbd5e1", label: "5 deg tilted orbit" },
      ],
    },
  },
];

describe("Flash/Nano baseline scenarios", () => {
  for (const { name, scene } of scenarios) {
    it(`frames and labels cleanly: ${name}`, () => {
      const validated = validateInlineCustomScene(JSON.stringify({ scene }));
      expect(validated.params.explode ?? 0).toBe(0);
      expect(validated.grid ?? false).toBe(false);

      const frame = compile(validated, 0);
      const box = new Box3();
      for (const p of frame.parts) {
        const a = new Vector3(...(p.at ?? [0, 0, 0]));
        const r = p.radius ?? 0.5;
        box.expandByPoint(a.clone().addScalar(r));
        box.expandByPoint(a.clone().addScalar(-r));
        if (p.end) box.expandByPoint(new Vector3(...p.end));
      }
      const dir = new Vector3(4, 2.8, 5.5).normalize();
      const { distance } = computeFitDistance(box, dir, 38, 16 / 9, 0.7);
      const cam = new PerspectiveCamera(38, 16 / 9, 0.01, 1000);
      cam.position.copy(box.getCenter(new Vector3()).addScaledVector(dir, distance));
      cam.lookAt(box.getCenter(new Vector3()));
      cam.updateMatrixWorld();

      const sil = projectSilhouette(box, cam, 800, 450, 8)!;
      expect(sil).toBeDefined();
      const hFill = sil.height / 450;
      expect(hFill).toBeGreaterThanOrEqual(0.5);
      expect(hFill).toBeLessThanOrEqual(0.88);

      const used: Rect[] = [];
      const labeled = frame.parts.filter((x) => x.label).slice(0, 6);
      for (const p of labeled) {
        const anchor = new Vector3(...(p.end ?? p.at ?? [0, 0, 0])).project(cam);
        const sx = ((1 + anchor.x) * 800) / 2;
        const sy = ((1 - anchor.y) * 450) / 2;
        const placed = place(sx, sy, 800, 450, 96, used, undefined, 12, sil);
        expect(placed).toBeDefined();
        expect(placed!.left).toBeGreaterThanOrEqual(10);
        expect(placed!.left + placed!.width).toBeLessThanOrEqual(790);
        expect(placed!.top).toBeGreaterThanOrEqual(12);
        expect(placed!.top + placed!.height).toBeLessThanOrEqual(438);
      }
    });
  }

  it("renders opposing SVG transport flows as separate curved arrows", () => {
    const svgRes = compileSceneGraph({
      title: "ATP Synthase Transport",
      objects: [
        { id: "ims", type: "roundedRect", label: "Intermembrane Space" },
        { id: "matrix", type: "roundedRect", label: "Matrix" },
      ],
      connections: [
        { from: "ims", to: "matrix", label: "H+ in", arrowEnd: true },
        { from: "matrix", to: "ims", label: "ATP out", arrowEnd: true },
      ],
    });
    expect(svgRes.svg.match(/data-from=/g)?.length).toBe(2);
    expect(svgRes.svg.match(/ Q /g)?.length).toBe(2);
    expect(svgRes.width).toBeGreaterThan(200);
    expect(svgRes.height).toBeGreaterThan(100);
  });
});
