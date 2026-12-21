import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  reconcileFeedEpisodes,
  retrieveWithConsent,
  validateInertFeedXml,
  validatePublicHttpsUrl,
} from "../privateRetrieval";

describe("07 fix-pwa-podcast-import: private retrieval, SSRF guard, and feed reconciliation", () => {
  it("1.4: zero public third-party CORS proxy domains remain in src/", () => {
    const filesToCheck = [
      "src/lib/podcastFeedParser.ts",
      "src/utils/documentImport.ts",
      "src/utils/articleImport/fetchClient.ts",
      "src/components/import/WebArticleImportDialog.tsx",
      "src/api/rss.ts",
      "src/lib/browser-backend.ts",
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      expect(content).not.toContain("allorigins.win");
      expect(content).not.toContain("corsproxy.io");
      expect(content).not.toContain("api.codetabs.com");
    }
  });

  it("1.2/2.1 F23: blocks private/loopback/metadata/non-HTTPS URLs and requires consent before first-party relay", async () => {
    expect(validatePublicHttpsUrl("http://example.com/feed.xml").ok).toBe(false);
    expect(validatePublicHttpsUrl("https://127.0.0.1/admin").ok).toBe(false);
    expect(validatePublicHttpsUrl("https://169.254.169.254/latest/meta-data").ok).toBe(false);
    expect(validatePublicHttpsUrl("https://user:pass@example.com/feed").ok).toBe(false);
    expect(validatePublicHttpsUrl("https://intranet.local/secret").ok).toBe(false);

    let firstPartyCalled = false;
    const blocked = await retrieveWithConsent("https://example.com/article", "article", {
      consentFirstPartyRelay: false,
      directFetch: async () => {
        throw new TypeError("CORS blocked");
      },
      firstPartyFetch: async () => {
        firstPartyCalled = true;
        return new Response("{}", { status: 200 });
      },
    });
    expect(firstPartyCalled).toBe(false);
    expect(blocked).toEqual({
      ok: false,
      code: "consent_required",
      pasteFallbackAvailable: true,
      reason: "direct_cors_blocked_consent_required",
    });
  });

  it("1.5/2.2/2.4 F24 & F26: rejects XXE DOCTYPE/ENTITY XML and deduplicates episodes by GUID preserving played/position", () => {
    const xxe = '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><rss/>';
    expect(validateInertFeedXml(xxe)).toMatchObject({
      ok: false,
      code: "invalid_content",
      reason: "xml_dtd_entity_forbidden",
    });

    const reconciled = reconcileFeedEpisodes(
      [{ guid: "ep-1", title: "Episode 1", played: true, positionSec: 420 }],
      [
        { guid: "ep-1", title: "Episode 1 (Updated Title)" },
        { guid: "ep-2", title: "Episode 2" },
      ]
    );
    expect(reconciled.length).toBe(2);
    expect(reconciled[0].played).toBe(true);
    expect(reconciled[0].positionSec).toBe(420);
  });
});
