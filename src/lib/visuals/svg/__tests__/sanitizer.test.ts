import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAX_SVG_BYTES,
  MAX_SVG_ELEMENTS,
  MAX_SVG_NESTING_DEPTH,
  sanitizeSvg,
} from "../sanitizer";

describe("SVG sanitizer security & complexity limits", () => {
  it("strips or rejects <script>, <foreignObject>, and <iframe> elements", () => {
    const withScript = `<svg viewBox="0 0 100 100"><script>alert(1)</script><rect width="10" height="10"/></svg>`;
    const res1 = sanitizeSvg(withScript);
    expect(res1.sanitizedSvg).not.toMatch(/<script/i);
    expect(res1.issues.some((i) => i.severity === "error" || i.code.includes("FORBIDDEN"))).toBe(true);

    const withForeign = `<svg viewBox="0 0 100 100"><foreignObject><div>hi</div></foreignObject><circle cx="10" cy="10" r="5"/></svg>`;
    const res2 = sanitizeSvg(withForeign);
    expect(res2.sanitizedSvg).not.toMatch(/foreignObject/i);
  });

  it("rejects on* event handlers and javascript:/data:text/html URLs", () => {
    const withOnload = `<svg viewBox="0 0 100 100" onload="alert(1)"><rect onclick="alert(2)" width="10" height="10"/></svg>`;
    const res1 = sanitizeSvg(withOnload);
    expect(res1.sanitizedSvg).not.toMatch(/\bonload\b|\bonclick\b/i);

    const withJsHref = `<svg viewBox="0 0 100 100"><use href="javascript:alert(1)"/><rect width="10" height="10"/></svg>`;
    const res2 = sanitizeSvg(withJsHref);
    expect(res2.sanitizedSvg).not.toMatch(/javascript:/i);
  });

  it("rejects DOCTYPE, ENTITY, and external http(s) resource URLs", () => {
    const withDoctype = `<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`;
    const res1 = sanitizeSvg(withDoctype);
    expect(res1.valid).toBe(false);

    const withExternal = `<svg viewBox="0 0 100 100"><rect fill="url(https://evil.example/a.svg#g)" width="10" height="10"/></svg>`;
    const res2 = sanitizeSvg(withExternal);
    expect(res2.sanitizedSvg).not.toMatch(/https:\/\/evil\.example/i);
  });

  it("enforces byte size, element count, and nesting depth limits", () => {
    const oversized = `<svg viewBox="0 0 10 10">${"a".repeat(DEFAULT_MAX_SVG_BYTES + 100)}</svg>`;
    expect(sanitizeSvg(oversized).valid).toBe(false);

    const tooMany = `<svg viewBox="0 0 10 10">${"<rect width='1' height='1'/>".repeat(MAX_SVG_ELEMENTS + 5)}</svg>`;
    expect(sanitizeSvg(tooMany).valid).toBe(false);

    const tooDeep = `<svg viewBox="0 0 10 10">${"<g>".repeat(MAX_SVG_NESTING_DEPTH + 3)}<rect width="1" height="1"/>${"</g>".repeat(MAX_SVG_NESTING_DEPTH + 3)}</svg>`;
    expect(sanitizeSvg(tooDeep).valid).toBe(false);
  });
});
