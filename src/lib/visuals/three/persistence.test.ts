import { describe, expect, it, vi, beforeEach } from "vitest";
import { save, saved, type Snapshot } from "./persistence";
import { validateInlineCustomScene } from "./inlineScene";

const scene = validateInlineCustomScene(
  JSON.stringify({
    scene: {
      title: "Spheres at different depths",
      controls: [{ key: "depth", label: "Depth", unit: "", min: -2, max: 2, initial: 0, step: 1 }],
      objects: [{ id: "marker", kind: "sphere", at: [0, 0, "depth"], radius: 0.4 }],
    },
  })
);

function makeSnapshot(prompt = "test"): Snapshot {
  return {
    scene,
    time: 0,
    prompt,
    provider: "local",
    model: "test-model",
    strategy: "single",
    past: [],
  };
}

describe("spatial persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("generates distinct keys for same-millisecond saves", () => {
    vi.spyOn(Date, "now").mockReturnValue(1700000000000);
    const k1 = save(makeSnapshot("first"));
    const k2 = save(makeSnapshot("second"));
    expect(k1).not.toBe(k2);
    expect(saved().length).toBe(2);
  });

  it("evicts oldest snapshot when localStorage throws QuotaExceededError", () => {
    const oldKey = save(makeSnapshot("oldest"));
    const origSetItem = Storage.prototype.setItem;
    let thrownOnce = false;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (!thrownOnce) {
        thrownOnce = true;
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }
      return origSetItem.call(this, k, v);
    });

    const newKey = save(makeSnapshot("newest"));
    expect(newKey).not.toBe(oldKey);
    expect(localStorage.getItem(oldKey)).toBeNull();
    expect(localStorage.getItem(newKey)).not.toBeNull();
  });
});
