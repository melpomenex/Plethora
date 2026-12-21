import { describe, expect, it } from "vitest";
import { layoutSceneGraph } from "./layout";
import { compileSceneGraph } from "./compiler";
import type { SceneGraphSpec } from "../types";
import { sanitizeSvg } from "../svg/sanitizer";

describe("semantic diagram layout", () => {
  it("wraps labels before sizing nodes and keeps retry loops outside the node", () => {
    const spec: SceneGraphSpec = {
      direction: "TB",
      objects: [
        {
          id: "a",
          type: "roundedRect",
          label: "Collect measurement samples from the sensor array",
        },
        { id: "b", type: "diamond", label: "Is variance below the threshold?" },
        { id: "c", type: "roundedRect", label: "Keep sample" },
        { id: "d", type: "roundedRect", label: "Discard sample" },
      ],
      connections: [
        { from: "a", to: "a", label: "Retry" },
        { from: "a", to: "b", label: "Apply calibration coefficients" },
        { from: "b", to: "c", label: "Yes" },
        { from: "b", to: "d", label: "No" },
      ],
    };
    const { width, objects, connectors } = layoutSceneGraph(spec);
    const [loop, step] = connectors;
    expect(width).toBeLessThan(430);
    expect(objects[0].object.label!.replaceAll("\n", " ")).toBe(spec.objects[0].label);
    expect(objects[0].bbox.height).toBeGreaterThan(60);
    expect(step.connection.label).toContain("\n");
    expect(loop.fromPoint.x).toEqual(objects[0].ports.right.x);
    expect(loop.toPoint.y).toBeGreaterThan(loop.fromPoint.y);
    expect(loop.labelBBox!.x).toBeGreaterThan(loop.fromPoint.x);
    const occupied = objects.map((o) => o.bbox);
    for (const connector of connectors) {
      const a = connector.labelBBox!;
      for (const b of occupied) {
        expect(
          a.x + a.width <= b.x ||
            a.x >= b.x + b.width ||
            a.y + a.height <= b.y ||
            a.y >= b.y + b.height
        ).toBe(true);
      }
      occupied.push(a);
    }
    const { svg } = compileSceneGraph(spec, { theme: "dark" });
    expect(sanitizeSvg(svg).valid).toBe(true);
    expect(svg).toContain(">coefficients</text>");
  });

  it.each(["TB", "BT", "LR", "RL"] as const)(
    "routes a feedback cycle around intervening nodes in %s",
    (direction) => {
      const { connectors, objects } = layoutSceneGraph({
        direction,
        objects: ["a", "b", "c"].map((id) => ({ id, type: "rectangle", label: id })),
        connections: [
          { from: "a", to: "b" },
          { from: "b", to: "c" },
          { from: "c", to: "a" },
        ],
      });
      const feedback = connectors[2];
      const vertical = direction === "TB" || direction === "BT";
      const axis = vertical ? "y" : "x";
      expect(new Set(objects.map((o) => o.bbox[axis])).size).toBe(3);
      const [, lane] = feedback.pathD.split(" L ");
      const value = Number(lane.split(" ")[vertical ? 0 : 1]);
      expect(value).toBeGreaterThan(vertical ? objects[1].bbox.width : objects[1].bbox.height);
    }
  );

  it("places reciprocal curves on opposite sides of their chord", () => {
    const { connectors } = layoutSceneGraph({
      objects: ["a", "b"].map((id) => ({ id, type: "rectangle", label: id })),
      connections: [
        { from: "a", to: "b" },
        { from: "b", to: "a" },
      ],
    });
    const [a, b] = connectors.map(
      (c) => Number(c.pathD.split(" Q ")[1].split(" ")[1]) - c.fromPoint.y
    );
    expect(a * b).toBeLessThan(0);
  });
});
