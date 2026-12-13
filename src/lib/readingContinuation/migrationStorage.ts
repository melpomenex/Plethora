import type { Seed } from "./migration";

interface StagedRow {
  seed: Seed;
  rawSnapshot: string;
}
interface Run {
  key: string;
  owner: string;
  generation: string;
  manifest: string;
  cursor: number;
}

const runStore = "reading_migration_runs";
const rowStore = "reading_migration_rows";
const ownerStore = "reading_owners";
const stable = (object: unknown) =>
  JSON.stringify(object, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]])
        )
      : value
  );

function read<T>(store: IDBObjectStore, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function hash(raw: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw))
  );
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Persist a bounded migration chunk, without switching the library's epoch. */
export async function stageMigrationChunk(
  db: IDBDatabase,
  owner: string,
  generation: string,
  manifest: string,
  start: number,
  input: readonly StagedRow[]
): Promise<number> {
  const rows = structuredClone(input);
  const end = start + rows.length;
  if (
    !owner ||
    !generation ||
    !/^[a-f0-9]{64}$/.test(manifest) ||
    !Number.isSafeInteger(start) ||
    start < 0 ||
    !Number.isSafeInteger(end) ||
    !rows.length ||
    rows.length > 256
  )
    throw new Error("Invalid migration chunk");

  // Finish non-IDB awaits before the write transaction can start.
  const records = await Promise.all(
    rows.map(async ({ seed, rawSnapshot }, i) => {
      const ordinal = start + i + 1;
      if (
        !seed.id ||
        seed.ticket[0] !== "0" ||
        !seed.ticket[1] ||
        seed.ticket[2] !== String(ordinal) ||
        typeof rawSnapshot !== "string" ||
        !rawSnapshot.length
      )
        throw new Error("Invalid staged row identity");
      return {
        key: JSON.stringify([owner, generation, ordinal]),
        owner,
        generation,
        ordinal,
        document: seed.id,
        rawSnapshot,
        rawSha256: await hash(rawSnapshot),
        seed: stable(seed),
      };
    })
  );
  const tx = db.transaction([runStore, rowStore, ownerStore], "readwrite");
  const complete = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Migration transaction aborted"));
  });
  const runs = tx.objectStore(runStore);
  const staged = tx.objectStore(rowStore);
  const key = JSON.stringify([owner, generation]);
  let cursor: number;
  try {
    const account = await read<{ epoch: number }>(tx.objectStore(ownerStore), owner);
    if (account && account.epoch !== 1) throw new Error("Cannot stage for an active owner");
    const previous = await read<Run>(runs, key);
    cursor = previous?.cursor ?? 0;
    if (
      (previous && previous.manifest !== manifest) ||
      start > cursor ||
      (start < cursor && end > cursor)
    )
      throw new Error("Migration snapshot or checkpoint changed");
    for (const record of records) {
      if (end <= cursor) {
        if (stable(await read(staged, record.key)) !== stable(record))
          throw new Error("Migration replay differed");
      } else {
        staged.add(record);
      }
    }
    if (end > cursor) runs.put({ key, owner, generation, manifest, cursor: end } satisfies Run);
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* Already aborted. */
    }
    await complete.catch(() => {});
    throw error;
  }
  await complete;
  return Math.max(cursor, end);
}
