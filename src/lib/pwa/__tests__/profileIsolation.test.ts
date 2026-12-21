import { describe, it, expect, beforeEach } from "vitest";
import { openDatabase } from "../../database";
import { storeBrowserFile, getBrowserFile, readBlobAsText } from "../../browser-file-store";
import {
  ProfileRepository,
  TemporarySessionRepository,
  exportGuestArchive,
  fencePersistentLogout,
  importGuestArchive,
  migrateV12ToV13,
  MAX_TEMP_ORIGINAL_BYTES,
} from "../profileRepository";

describe("03 isolate-pwa-libraries: profile ownership, v13 migration, export, and temporary mode", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("1.1/1.5: two files with equal filenames and different bytes never overwrite each other", async () => {
    const fileA = new File(["alpha-bytes-v1"], "book.pdf", { type: "application/pdf" });
    const fileB = new File(["beta-bytes-v2-different"], "book.pdf", { type: "application/pdf" });

    const pathA = storeBrowserFile(fileA);
    const pathB = storeBrowserFile(fileB);
    expect(pathA).not.toBe(pathB);
    expect(await readBlobAsText(getBrowserFile(pathA)!)).toBe("alpha-bytes-v1");
    expect(await readBlobAsText(getBrowserFile(pathB)!)).toBe("beta-bytes-v2-different");

    const db = await openDatabase();
    const repo = new ProfileRepository(db, "guest-test-1", 1);
    const stagedA = await repo.stageOriginal(fileA, "book.pdf");
    const stagedB = await repo.stageOriginal(fileB, "book.pdf");
    expect(stagedA.objectUUID).not.toBe(stagedB.objectUUID);
    expect(stagedA.sha256).not.toBe(stagedB.sha256);

    await repo.commit(0, {}, "op-doc-a", [
      { kind: "document", id: "doc-a", body: { title: "Book A", objectUUID: stagedA.objectUUID }, objectRefIncrement: stagedA.objectUUID },
    ]);
    await repo.commit(0, {}, "op-doc-b", [
      { kind: "document", id: "doc-b", body: { title: "Book B", objectUUID: stagedB.objectUUID }, objectRefIncrement: stagedB.objectUUID },
    ]);

    const blobA = await repo.getObjectBlob(stagedA.objectUUID);
    const blobB = await repo.getObjectBlob(stagedB.objectUUID);
    expect(await readBlobAsText(blobA!)).toBe("alpha-bytes-v1");
    expect(await readBlobAsText(blobB!)).toBe("beta-bytes-v2-different");
  });

  it("1.2/1.3: migrates v12 records into scoped v13 guest profile and is idempotent", async () => {
    const db = await openDatabase();
    expect(db.version).toBe(13);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["documents"], "readwrite");
      const req = tx.objectStore("documents").put({
        id: "legacy-doc-1",
        title: "Legacy Book",
        file_path: "legacy.pdf",
        file_type: "pdf",
        content: "legacy text",
      });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    const result = await migrateV12ToV13(db, { targetProfileId: "guest-migrated-1" });
    expect(result.status).toBe("completed");
    expect(result.migratedDocuments).toBeGreaterThanOrEqual(1);

    const second = await migrateV12ToV13(db);
    expect(second.status).toBe("already_migrated");
    expect(second.profileId).toBe("guest-migrated-1");
  });

  it("2.1 F12: exports and reimports guest archive into an empty profile with matching hashes", async () => {
    const db = await openDatabase();
    const repoA = new ProfileRepository(db, "profile-export-src", 1);
    const file = new File(["important-pdf-bytes"], "notes.pdf", { type: "application/pdf" });
    const staged = await repoA.stageOriginal(file, "notes.pdf");
    await repoA.commit(1, {}, "op-export-1", [
      { kind: "document", id: "doc-1", body: { title: "Notes", objectUUID: staged.objectUUID }, objectRefIncrement: staged.objectUUID },
      { kind: "extract", id: "ext-1", body: { documentId: "doc-1", content: "Key quote" } },
    ]);

    const archive = await exportGuestArchive(db, "profile-export-src", 1);
    expect(archive.rows.length).toBe(2);
    expect(archive.objects.length).toBe(1);
    expect(archive.objects[0].sha256).toBe(staged.sha256);

    // Tampered manifest must fail
    await expect(
      importGuestArchive(db, { ...archive, manifestSha256: "0".repeat(64) }, "profile-import-dst", 1)
    ).rejects.toMatchObject({ code: "invalid" });

    const imported = await importGuestArchive(db, archive, "profile-import-dst", 1);
    expect(imported.importedRows).toBe(2);
    expect(imported.importedObjects).toBe(1);

    const repoB = new ProfileRepository(db, "profile-import-dst", 1);
    const docsB = await repoB.listPage("document");
    expect(docsB.length).toBe(1);
    const restoredBlob = await repoB.getObjectBlob(String(docsB[0].body.objectUUID));
    expect(await readBlobAsText(restoredBlob!)).toBe("important-pdf-bytes");
  });

  it("2.4/2.5 F60: temporary session isolates in memory, locks on idle, and protects pending edits before discard", async () => {
    const temp = new TemporarySessionRepository();
    await temp.setPassphrase("secret-pass");
    temp.putRow("document", "temp-doc-1", { title: "Private Temp Note" });

    // Oversize (> 32 MiB) rejected cleanly
    const huge = new Blob([new Uint8Array(10)]);
    Object.defineProperty(huge, "size", { value: MAX_TEMP_ORIGINAL_BYTES + 1 });
    await expect(temp.stageOriginal(huge, "huge.pdf")).rejects.toMatchObject({
      code: "invalid",
      feature: "F60",
    });

    // Lock hides data
    temp.lock();
    expect(temp.isLocked()).toBe(true);
    expect(temp.listRows("document")).toEqual([]);
    expect(() => temp.putRow("document", "temp-doc-2", { title: "Blocked" })).toThrow();

    // Unlock restores access
    expect(await temp.unlock("wrong")).toBe(false);
    expect(await temp.unlock("secret-pass")).toBe(true);
    expect(temp.listRows("document").length).toBe(1);

    // Discard without confirmation preserves pending edits
    const unconfirmed = temp.discardAndClose(false);
    expect(unconfirmed.closed).toBe(false);
    expect(unconfirmed.pendingCount).toBe(1);

    const confirmed = temp.discardAndClose(true);
    expect(confirmed.closed).toBe(true);
    expect(temp.listRows("document")).toEqual([]);
  });

  it("1.8: logout fencing increments generation, sets offline barrier, and blocks stale writers", async () => {
    const db = await openDatabase();
    const control = await fencePersistentLogout(db, { isOnline: false });
    expect(control.activePersistentProfile).toBeNull();
    expect(control.offlineNoRefreshBarrier).toBe(true);
    expect(control.generation).toBeGreaterThanOrEqual(1);

    const staleRepo = new ProfileRepository(db, "stale-profile", 1);
    await expect(
      staleRepo.commit(control.generation - 1, {}, "op-stale", [
        { kind: "document", id: "doc-stale", body: { title: "Stale" } },
      ])
    ).rejects.toMatchObject({ code: "conflict" });
  });
});
