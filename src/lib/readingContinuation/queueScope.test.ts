import { describe, expect, it } from "vitest";
import { DEFAULT_COLLECTION_ID } from "../../types/collection";
import { canonicalReadingScope } from "./queueScope";

describe("stable continuation scope", () => {
  it("normalizes default collection aliases, deduplicates sets, and keeps sort/run out", () => {
    const first = {
      collections: [DEFAULT_COLLECTION_ID, "biology"],
      tags: ["RNA", "cells", "RNA"],
      search: "Biology",
      sortBy: "name",
      cursor: "two",
    };
    const second = {
      collections: ["biology", "default", ""],
      tags: ["cells", "RNA"],
      search: "biology",
      sortBy: "date",
      cursor: "something else",
    };
    expect(canonicalReadingScope(first)).toBe(canonicalReadingScope(second));
  });

  it("doesn't collapse distinct scopes, collections, case-sensitive tags, or new-only mode", () => {
    const all = canonicalReadingScope({ collections: null });
    expect(all).not.toBe(canonicalReadingScope({ collections: ["default"] }));
    expect(all).not.toBe(canonicalReadingScope({ collections: [] }));
    const settings = { collections: ["biology"], tags: ["RNA"] };
    expect(canonicalReadingScope(settings)).not.toBe(
      canonicalReadingScope({ ...settings, tags: ["rna"] })
    );
    expect(canonicalReadingScope(settings)).not.toBe(
      canonicalReadingScope({ ...settings, availability: "new" })
    );
    expect(canonicalReadingScope(settings)).not.toBe(
      canonicalReadingScope({ ...settings, savedQueueId: "explicit" })
    );
  });
});
