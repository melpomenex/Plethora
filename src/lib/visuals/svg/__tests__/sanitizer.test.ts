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

  it("accepts common safe SVG features (<style>, <filter>, <metadata>, HTML entities, and '<' in text)", () => {
    const realistic = `<svg viewBox="0 0 400 200" style="background: #0f172a">
      <metadata>Generated diagram</metadata>
      <defs>
        <filter id="shadow"><feDropShadow dx="1" dy="1" stdDeviation="2" flood-opacity="0.3"/></filter>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#fff"/>
        </marker>
      </defs>
      <style>.lbl { font-size: 12px; fill: #e2e8f0; }</style>
      <rect x="20" y="20" width="120" height="60" rx="8" filter="url(#shadow)" aria-label="Step 1 &ndash; Start"/>
      <path d="M 140 50 L 240 50" stroke="#fff" style="marker-end: url(#arrow); vector-effect: non-scaling-stroke"/>
      <text x="80" y="55" class="lbl">ΔG < 0 &amp; exothermic</text>
    </svg>`;
    const res = sanitizeSvg(realistic);
    expect(res.valid).toBe(true);
    expect(res.sanitizedSvg).toContain("ΔG &lt; 0");
    expect(res.sanitizedSvg).not.toMatch(/<metadata/i);
  });

  it("rejects unsafe CSS inside <style>", () => {
    const unsafeStyle = `<svg viewBox="0 0 100 100"><style>@import url("https://evil.example/a.css");</style><rect width="10" height="10"/></svg>`;
    expect(sanitizeSvg(unsafeStyle).valid).toBe(false);
  });
});
