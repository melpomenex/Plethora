import { describe, expect, it } from "vitest";
import {
  buildUniverseModel,
  cullUniverseNodes,
  MAX_FOREGROUND_NODES,
} from "../knowledgeUniverse/universeMapper";

describe("Knowledge Universe mapper", () => {
  it("handles empty library cleanly without fabricating entities", () => {
    const model = buildUniverseModel({
      collections: [],
      documents: [],
      studyPlans: [],
      relationships: [],
    });
    expect(model.nodes).toEqual([]);
    expect(model.edges).toEqual([]);
    expect(model.totalEntities).toBe(0);
  });

  it("produces deterministic coordinates and non-punitive illumination", () => {
    const input = {
      collections: [{ id: "col-physics", name: "Physics" }],
      documents: [
        { id: "doc-1", title: "Quantum Mechanics", collectionId: "col-physics", recentActivityScore: 0 },
        { id: "doc-2", title: "Thermodynamics", collectionId: "col-physics", recentActivityScore: 0.8 },
      ],
      studyPlans: [{ id: "sp-1", title: "Core Physics", completed: true, documentIds: ["doc-1", "doc-2"] }],
      relationships: [{ fromId: "doc-1", toId: "doc-2" }],
    };
    const m1 = buildUniverseModel(input);
    const m2 = buildUniverseModel(input);
    expect(m1).toEqual(m2);
    expect(m1.edges.some((e) => e.isConstellation)).toBe(true);
    for (const node of m1.nodes) {
      expect(node.illumination).toBeGreaterThanOrEqual(0.35);
    }
  });

  it("bounds large libraries to MAX_FOREGROUND_NODES and supports viewport culling", () => {
    const docs = Array.from({ length: 1200 }, (_, i) => ({
      id: `doc-${i}`,
      title: `Document ${i}`,
    }));
    const model = buildUniverseModel({
      collections: [{ id: "c1", name: "Library" }],
      documents: docs,
      studyPlans: [],
      relationships: [],
    });
    expect(model.nodes.length).toBeLessThanOrEqual(MAX_FOREGROUND_NODES);
    expect(model.clusteredCount).toBeGreaterThan(1000);

    const culled = cullUniverseNodes(model.nodes, { minX: 0, maxX: 0.5, minY: 0, maxY: 0.5 });
    for (const n of culled) {
      expect(n.x).toBeLessThanOrEqual(0.5);
      expect(n.y).toBeLessThanOrEqual(0.5);
    }
  });
});
