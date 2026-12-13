import { describe, expect, it } from "vitest";
import { Calendar } from "./calendar";
import { DocumentAdmissionRegistry } from "./admission";

const cal = new Calendar(1767225600000, {
  name: "UTC",
  version: "test",
  from: -86400000,
  until: 2000000000000,
  offsets: [[-86400000, 0]],
});

describe("DocumentAdmissionRegistry", () => {
  it("preserves explicit dates across create, segmentation, notebooklm, and imports", () => {
    const reg = new DocumentAdmissionRegistry("actor-1");

    const created = reg.admit(
      { origin: "create", documentId: "d1", explicitDate: "2026-01-04", generation: "g1" },
      cal
    );
    const segmented = reg.admit(
      { origin: "segmentation", documentId: "d2", explicitDate: "2026-01-06", generation: "g1" },
      cal
    );
    const nlm = reg.admit(
      { origin: "notebooklm", documentId: "d3", explicitDate: "2026-01-07", generation: "g1" },
      cal
    );

    expect(created.state.intent.gate?.day).toBe("2026-01-04");
    expect(segmented.state.intent.gate?.day).toBe("2026-01-06");
    expect(nlm.state.intent.gate?.day).toBe("2026-01-07");
    expect(created.ticket[2]).toBe("1");
    expect(segmented.ticket[2]).toBe("2");
    expect(nlm.ticket[2]).toBe("3");
  });

  it("is idempotent on repeated ingestion and creates no extra ticket", () => {
    const reg = new DocumentAdmissionRegistry("actor-1");
    const first = reg.admit(
      {
        origin: "podcast_ingestion",
        documentId: "ep-1",
        sourceKey: "rss:ep-1",
        explicitDate: "2026-01-05",
        generation: "g1",
      },
      cal
    );
    const repeat = reg.admit(
      {
        origin: "podcast_ingestion",
        documentId: "ep-1-new",
        sourceKey: "rss:ep-1",
        explicitDate: "2026-01-12",
        generation: "g2",
      },
      cal
    );
    expect(repeat.deduplicated).toBe(true);
    expect(repeat.ticket).toEqual(first.ticket);
    expect(repeat.state.intent.gate?.day).toBe("2026-01-05");

    const next = reg.admit(
      { origin: "legacy_import", documentId: "imp-1", generation: "g1" },
      cal
    );
    expect(next.ticket[2]).toBe("2");
  });
});
