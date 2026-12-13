import { describe, expect, it, vi } from "vitest";
import {
  RendererCheckpointOwner,
  type CheckpointRecord,
  type FormatAnchor,
} from "./checkpointOwner";

function makeMemoryPersister(failCount = 0) {
  let durable: CheckpointRecord | null = null;
  let remainingFails = failCount;
  return {
    save: vi.fn(async (record: CheckpointRecord) => {
      if (remainingFails > 0) {
        remainingFails -= 1;
        throw new Error("disk busy");
      }
      durable = structuredClone(record);
    }),
    loadLastDurable: vi.fn(async () => durable),
  };
}

describe("RendererCheckpointOwner", () => {
  it("handles PDF/EPUB/article/transcript anchors, immediate jumps, and stale callbacks", async () => {
    const persister = makeMemoryPersister();
    const owner = new RendererCheckpointOwner(
      { owner: "u1", session: "s1", document: "d1", generation: "g1", revision: "rev1" },
      persister
    );

    const pdfAnchor: FormatAnchor = {
      format: "pdf",
      page: 3,
      viewport: { x: 0, y: 0.1, right: 1, bottom: 0.9 },
      rotationIndependent: true,
      reflowTextAnchor: "section-2",
    };
    const r1 = owner.recordSample(1, 1, pdfAnchor, 1000, { immediate: true });
    expect(r1.accepted && r1.shouldFlush).toBe(true);
    await owner.flush();

    // Stale sample or stale epoch callback is rejected.
    expect(owner.recordSample(1, 1, pdfAnchor, 1200).accepted).toBe(false);
    owner.transferOwnership();
    expect(owner.recordSample(1, 2, pdfAnchor, 1300).accepted).toBe(false);

    const epubAnchor: FormatAnchor = {
      format: "epub",
      spineIndex: 4,
      cfi: "epubcfi(/6/8!/4/2/1:0)",
      quote: "Chapter Four",
    };
    expect(owner.recordSample(2, 1, epubAnchor, 2000).accepted).toBe(true);

    const articleAnchor: FormatAnchor = {
      format: "article",
      blockId: "p-12",
      scalarRange: [10, 45],
      prefix: "The ",
      suffix: " end.",
    };
    expect(owner.recordSample(2, 2, articleAnchor, 7000).shouldFlush).toBe(true);
    await owner.flush();

    const transcriptAnchor: FormatAnchor = {
      format: "transcript",
      blockId: "cue-9",
      scalarRange: [0, 30],
      scrollFallbackPercent: 42,
    };
    expect(owner.recordSample(2, 3, transcriptAnchor, 7100, { immediate: true }).shouldFlush).toBe(
      true
    );
    await owner.flush();
    expect((await owner.recoverAfterCrash())?.anchor).toEqual(transcriptAnchor);
  });

  it("preserves revision on reflow, relocates or flags on revision change, and retries failed writes", async () => {
    const persister = makeMemoryPersister(1);
    const owner = new RendererCheckpointOwner(
      { owner: "u1", session: "s1", document: "d1", generation: "g1", revision: "rev1" },
      persister
    );
    const goodAnchor: FormatAnchor = {
      format: "article",
      blockId: "p-3",
      scalarRange: [0, 20],
    };
    owner.recordSample(1, 1, goodAnchor, 1000, { immediate: true });
    await owner.flush(1); // Fails once, succeeds on retry.
    expect(persister.save).toHaveBeenCalledTimes(2);

    // Reflow failure keeps revision and retains last good anchor as degradedResume.
    const reflow = owner.onLayoutReflow(2000, () => null);
    expect(reflow.record?.revision).toBe("rev1");
    expect(reflow.record?.degradedResume).toBe(true);
    expect(reflow.record?.anchor).toEqual(goodAnchor);

    // Revision change preserves old revision history separately and prompts when unmapped.
    const changed = owner.onRevisionChange("rev2", 3000);
    expect(changed?.needsRelocation).toBe(true);
    expect(owner.getHistoryForRevision("rev1")?.anchor).toEqual(goodAnchor);

    // Relocation succeeds when unique quote matches.
    const relocated = owner.onRevisionChange("rev3", 4000, {
      relocate: () => ({ format: "article", blockId: "p-5", scalarRange: [0, 20] }),
    });
    expect(relocated?.needsRelocation).toBe(false);
    expect(relocated?.anchor).toEqual({ format: "article", blockId: "p-5", scalarRange: [0, 20] });
  });
});
