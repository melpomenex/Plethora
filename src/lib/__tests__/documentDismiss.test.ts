import { afterEach, expect, it, vi } from "vitest";
import { installFakeIndexedDb } from "../../test/fakeIndexedDb";
import { closeDatabase, createDocument, createExtract, getDocument, getExtract } from "../database";
import { browserInvoke } from "../browser-backend";

vi.mock("../database", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../database")>()),
  getDueLearningItems: async () => [],
  getDueExtracts: async () => [],
}));
afterEach(() => closeDatabase());

it("removes just the document offer and restores the same source and date", async () => {
  closeDatabase();
  installFakeIndexedDb();
  const id = "same";
  const next_reading_date = "2020-01-01T00:00:00Z";
  await createDocument({ id, next_reading_date, content: "source" });
  await createExtract({ id, document_id: id, content: "passage" });
  const child = await getExtract(id);
  for (const dismissed of [true, false]) {
    await browserInvoke("dismiss_document", { id, dismissed });
    expect(await getDocument(id)).toMatchObject({
      content: "source",
      is_dismissed: dismissed,
      next_reading_date,
    });
    expect(await getExtract(id)).toEqual(child);
    for (const cmd of ["get_queue", "get_due_queue_items", "get_due_documents_only"]) {
      const items = await browserInvoke<{ item_type: string }[]>(cmd, {});
      expect(items.some((row) => row.item_type === "document")).toBe(!dismissed);
    }
  }
});
