import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CaptureInboxManager, LocalScanSession } from "../captureInbox";

describe("08 route-pwa-captures: multipart share inbox, file_handlers, and local scan", () => {
  it("declares the text and URL share target handled by the application", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "public/manifest.json"), "utf8")
    );
    expect(manifest.id).toBe("/");
    expect(manifest.share_target).toMatchObject({
      action: "/share-target",
      method: "GET",
      params: { title: "title", url: "url", text: "text" },
    });
    expect(manifest.file_handlers).toBeUndefined();
  });

  it("2.1/2.3 F32 & F34: deduplicates repeated mixed shares within 10 min and isolates by profile", async () => {
    const mgr = new CaptureInboxManager();
    const img = new File(["png-bytes"], "shot.png", { type: "image/png" });
    const first = await mgr.stageSharePayload("profile-a", {
      title: "Study Note",
      text: "Important paragraph",
      files: [img],
    });
    expect(first.deduplicated).toBe(false);

    const second = await mgr.stageSharePayload("profile-a", {
      title: "Study Note",
      text: "Important paragraph",
      files: [img],
    });
    expect(second.deduplicated).toBe(true);
    expect(second.item.inboxId).toBe(first.item.inboxId);
    expect(mgr.listForProfile("profile-a").length).toBe(1);
    expect(mgr.listForProfile("profile-b").length).toBe(0);

    const committed = mgr.commitInboxItem(first.item.inboxId, "profile-a", "doc-99");
    expect(committed.state).toBe("committed");
    expect(committed.committedTargetId).toBe("doc-99");
  });

  it("2.4/2.6 F35: denied camera falls back to picker and retains local OCR crop for editing", async () => {
    const scan = new LocalScanSession();
    const cam = await scan.startCamera(async () => {
      throw new DOMException("Permission denied", "NotAllowedError");
    });
    expect(cam).toEqual({ active: false, fallbackPicker: true });

    scan.acceptLocalCropAndOcr(1200, 800, "Raw OCR text");
    expect(scan.editRecognizedText("Corrected OCR text")).toBe("Corrected OCR text");
  });
});
