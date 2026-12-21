import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  CURATED_DEMO_EXAMPLES,
  copySelectedDemoCards,
  createJustReadRecent,
  detectDocumentContent,
  promoteRecentToLibrary,
  sanitizeImportedMarkup,
} from "../instantReader";

describe("06 add-demo-mode-with-onboarding: Instant Reader, sniffing, and curated demos", () => {
  it("1.2: main.tsx does not auto-seed demo content on startup or use Math.random UUID fallback", () => {
    const mainSrc = fs.readFileSync(path.resolve(process.cwd(), "src/main.tsx"), "utf8");
    expect(mainSrc).not.toContain("checkAndImportDemoContent(null, null)");
    expect(mainSrc).not.toContain("Math.random()");
  });

  it("2.1 F01: Just Read saves locally as recent_only outside queue/cloud, then promotes same UUID to library", () => {
    const recent = createJustReadRecent("doc-1", "obj-uuid-1", "My Book", "pdf");
    expect(recent.scope).toBe("recent_only");
    expect(recent.inQueue).toBe(false);
    expect(recent.uploadApproved).toBe(false);
    expect(recent.statusBanner).toBe("Saved on this device");

    const promoted = promoteRecentToLibrary(recent, {
      collectionId: "col-default",
      enrollInQueue: true,
      approveUpload: false,
    });
    expect(promoted.objectUUID).toBe("obj-uuid-1");
    expect(promoted.scope).toBe("library");
    expect(promoted.inQueue).toBe(true);
    expect(promoted.uploadApproved).toBe(false);
  });

  it("1.4/2.4/2.5 F03-F06: sniffs PDF/encrypted PDF/DRM EPUB/JSON/HTML and strips active markup", () => {
    const pdfBytes = new TextEncoder().encode("%PDF-1.7\n1 0 obj << /Encrypt 2 0 R >>");
    expect(detectDocumentContent(pdfBytes, "renamed.bin")).toEqual({
      canonicalType: "pdf",
      isEncryptedPdf: true,
      valid: true,
    });

    const drmEpub = new TextEncoder().encode("PK\x03\x04...META-INF/encryption.xml...");
    expect(detectDocumentContent(drmEpub, "book.epub")).toMatchObject({
      canonicalType: "epub",
      hasDrm: true,
      valid: false,
      reason: "epub_drm_unsupported",
    });

    const badJson = new TextEncoder().encode("{not valid json");
    expect(detectDocumentContent(badJson, "notes.json")).toMatchObject({
      canonicalType: "other",
      valid: false,
      reason: "malformed_json",
    });

    const dirtyHtml = '<p onclick="fetch(\'https://evil.test\')">Hello</p><script>alert(1)</script><a href="javascript:steal()">link</a>';
    const clean = sanitizeImportedMarkup(dirtyHtml);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<p>Hello</p>");
  });

  it("2.13/2.14 F55: curated demos copy only selected cards and preserve existing guest samples", () => {
    expect(CURATED_DEMO_EXAMPLES.length).toBe(3);
    const existing = [{ id: "demo-phys-1", front: "Old custom card", back: "Old answer" }];
    const copied = copySelectedDemoCards(CURATED_DEMO_EXAMPLES[0], ["demo-phys-1"], existing);
    expect(copied.length).toBe(1);
    expect(copied[0].id).toBe("demo-phys-1-copy");
    expect(existing[0].front).toBe("Old custom card");
  });
});
