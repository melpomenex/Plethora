import { describe, expect, it } from "vitest";
import { scanForForbiddenStoreArtifacts } from "../storeProfileGuard";

describe("scanForForbiddenStoreArtifacts", () => {
  it("flags dev server and loopback endpoints", () => {
    const code = `
      const api = fetch("http://localhost:3000/v1/billing");
      const ws = new WebSocket("ws://127.0.0.1:15173");
      const v6 = "http://[::1]:8080/";
    `;
    const violations = scanForForbiddenStoreArtifacts(code);
    expect(violations.length).toBeGreaterThanOrEqual(3);
    expect(violations.every((v) => /loopback/.test(v))).toBe(true);
  });

  it("flags https loopback too", () => {
    expect(scanForForbiddenStoreArtifacts(`fetch("https://localhost/x")`).length).toBe(1);
  });

  it("passes clean production code", () => {
    const code = `
      const api = fetch("https://api.example.org/test");
      const xmlns = "http://www.w3.org/1999/xhtml";
      const secure = "wss://example.org";
    `;
    expect(scanForForbiddenStoreArtifacts(code)).toEqual([]);
  });

  it("reports file name and line numbers", () => {
    const violations = scanForForbiddenStoreArtifacts("a\nb\nfetch('http://localhost')", "chunk-abc.js");
    expect(violations[0]).toMatch(/^chunk-abc\.js:3: .+ \(http:\/\/localhost\)$/);
  });

  it("allows only the reviewed managed Vega address on its runtime chunk", () => {
    const file = "assets/layaRuntime-AbCd1234.js";
    expect(scanForForbiddenStoreArtifacts('const u="http://127.0.0.1:8001";', file)).toEqual([]);
    expect(scanForForbiddenStoreArtifacts('const u="http://127.0.0.1:8001";', "assets/other-AbCd1234.js")).toHaveLength(1);
    expect(scanForForbiddenStoreArtifacts('const u="http://127.0.0.1:8001/debug";', file)).toHaveLength(1);
    expect(scanForForbiddenStoreArtifacts('fetch("http://127.0.0.1:8001")', file)).toHaveLength(1);
  });

  it("rejects reviewedLoopback bypasses outside exact Rollup chunk names or inside fetch()", () => {
    // Non-matching filename (not assets/<name>-<8chars>.js) must NOT be exempted
    expect(
      scanForForbiddenStoreArtifacts('const u="http://127.0.0.1:11434";', "AIProviderSettings.js").length
    ).toBe(1);
    // Direct fetch("http://127.0.0.1:...") must NOT be exempted even in a matching chunk name
    expect(
      scanForForbiddenStoreArtifacts('fetch("http://127.0.0.1:11434/api")', "assets/AIProviderSettings-AbCd1234.js").length
    ).toBe(1);
    // Unexpected port in a matching chunk name must NOT be exempted
    expect(
      scanForForbiddenStoreArtifacts('const u="http://127.0.0.1:9999";', "assets/AIProviderSettings-AbCd1234.js").length
    ).toBe(1);
    // Same-name chunk with unexpected path must NOT be exempted
    expect(
      scanForForbiddenStoreArtifacts('const u="http://127.0.0.1:11434/evil";', "assets/AIProviderSettings-AbCd1234.js").length
    ).toBe(1);
  });
});
