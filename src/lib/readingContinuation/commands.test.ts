import { describe, expect, it } from "vitest";
import { validateAssistantReadingProposal } from "./commands";

describe("typed reading continuation commands & assistant proposals", () => {
  it("refuses document grade proposals while allowing continuation actions and card/extract ratings", () => {
    const docGrade = validateAssistantReadingProposal({
      kind: "legacy_document_grade",
      documentId: "doc-1",
      rating: 3,
    });
    expect(docGrade.allowed).toBe(false);

    expect(
      validateAssistantReadingProposal({
        kind: "reading_continuation",
        documentId: "doc-1",
        action: "Continue",
      })
    ).toEqual({ allowed: true });

    expect(
      validateAssistantReadingProposal({
        kind: "rate_card",
        id: "card-1",
        rating: 3,
      })
    ).toEqual({ allowed: true });

    expect(
      validateAssistantReadingProposal({
        kind: "rate_extract",
        id: "ext-1",
        rating: 4,
      })
    ).toEqual({ allowed: true });
  });
});
