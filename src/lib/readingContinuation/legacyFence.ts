const protectedFields = [
  "next_reading_date",
  "date_last_reviewed",
  "first_reviewed_at",
  "stability",
  "difficulty",
  "reps",
  "consecutive_count",
  "interval_modifier",
  "priority_rating",
  "priority_slider",
  "priority_explicitly_set",
  "priority_score",
  "is_archived",
  "is_dismissed",
  "_deleted",
] as const;

export const legacyFenceStores = ["reading_owners", "reading_projection"] as const;

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Run in the same read/write transaction, so a concurrent activation cannot
 * slip between an old write's check and commit. */
export async function rejectStaleDocumentMutation(
  tx: IDBTransaction,
  document: string,
  previous: object | undefined,
  next: object
): Promise<void> {
  if (!previous) return;
  const isChanged = protectedFields.some(
    (field) =>
      !Object.is(
        (previous as Record<string, unknown>)[field] ?? null,
        (next as Record<string, unknown>)[field] ?? null
      )
  );
  if (!isChanged) return;
  const owners: { key: string; epoch: number }[] = await result(
    tx.objectStore("reading_owners").getAll()
  );
  const index = tx.objectStore("reading_projection").index("by_live_document");
  for (const owner of owners) {
    // A paused or read-only migrated library must still reject legacy writers.
    if (owner.epoch !== 2) continue;
    const row = await result(index.get([owner.key, document]));
    if (row && !row.deleted)
      throw new Error(
        "Legacy scheduling is blocked for this document; use the reading-continuation command"
      );
  }
}
