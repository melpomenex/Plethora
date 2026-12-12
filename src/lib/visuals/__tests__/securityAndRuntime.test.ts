import { describe, expect, it } from "vitest";
import { validateSvgGeometry } from "../svg/geometry";
import { sanitizeSvg } from "../svg/sanitizer";

describe("Universal Visual Engine — Security & Sanitization Boundary", () => {
  it("blocks <script>, event handlers, foreignObject, iframe, javascript:, and external URLs", () => {
    const payloads = [
      `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" onload="fetch('https://evil.test')"/></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" onclick="alert(1)"/></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><foreignObject width="100" height="100"><div>XSS</div></foreignObject></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><iframe src="https://evil.test"/></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><rect width="20" height="20"/></a></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><image href="https://tracker.evil/pixel.png" width="1" height="1"/></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><use href="file:///etc/passwd"/></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><style>@import url("https://evil.test/s.css");</style><rect width="10" height="10"/></svg>`,
      `<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg>&xxe;</svg>`,
    ];

    for (const payload of payloads) {
      const res = sanitizeSvg(payload);
      expect(res.sanitizedSvg).not.toMatch(/<script/i);
      expect(res.sanitizedSvg).not.toMatch(/<foreignObject/i);
      expect(res.sanitizedSvg).not.toMatch(/<iframe/i);
      expect(res.sanitizedSvg).not.toMatch(/\bonload=/i);
      expect(res.sanitizedSvg).not.toMatch(/\bonclick=/i);
      expect(res.sanitizedSvg).not.toMatch(/javascript:/i);
      expect(res.sanitizedSvg).not.toMatch(/https?:\/\//i);
      expect(res.sanitizedSvg).not.toMatch(/file:\/\//i);
      expect(res.sanitizedSvg).not.toMatch(/<!ENTITY/i);
      expect(res.issues.some((i) => i.category === "security")).toBe(true);
    }
  });

  it("rejects resource exhaustion payloads (oversized bytes, deep nesting, non-finite coordinates)", () => {
    const oversized = `<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/>${" ".repeat(270_000)}</svg>`;
    expect(sanitizeSvg(oversized).valid).toBe(false);

    let deep = `<rect width="10" height="10"/>`;
    for (let i = 0; i < 30; i++) deep = `<g>${deep}</g>`;
    expect(sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg">${deep}</svg>`).valid).toBe(false);

    const nanSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="NaN" y="0" width="20" height="20"/></svg>`;
    const nanRes = sanitizeSvg(nanSvg);
    expect(nanRes.sanitizedSvg).not.toContain("NaN");
  });

  it("performs LearnHarness-style pre-flight repair (missing xmlns, &nbsp; entity) safely", () => {
    const raw = `<svg viewBox="0 0 200 100"><rect x="10" y="10" width="80" height="40" fill="#dbeafe"/><text x="20" y="35" font-size="12">Cell&nbsp;A & B</text></svg>`;
    const res = sanitizeSvg(raw);
    expect(res.valid).toBe(true);
    expect(res.sanitizedSvg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(res.sanitizedSvg).not.toContain("&nbsp;");
  });

  it("detects geometry issues (OUT_OF_BOUNDS, LABEL_OVERLAP, UNREADABLE_TEXT) while allowing intentional Venn overlap", () => {
    const overlappingLabels = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
      <text id="label_1" x="50" y="50" font-size="14">Mitochondria</text>
      <text id="label_2" x="55" y="52" font-size="14">Chloroplast</text>
      <text id="tiny" x="10" y="180" font-size="6">Tiny</text>
      <rect id="oob" x="350" y="10" width="50" height="50"/>
    </svg>`;
    const report = validateSvgGeometry(overlappingLabels);
    expect(report.issues.some((i) => i.code === "LABEL_OVERLAP")).toBe(true);
    expect(report.issues.some((i) => i.code === "UNREADABLE_TEXT")).toBe(true);
    expect(report.issues.some((i) => i.code === "OUT_OF_BOUNDS")).toBe(true);

    const venn = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
      <g data-overlap="allow">
        <circle cx="120" cy="100" r="60" fill="#dbeafe" opacity="0.6"/>
        <circle cx="180" cy="100" r="60" fill="#ccfbf1" opacity="0.6"/>
      </g>
    </svg>`;
    const vennReport = validateSvgGeometry(venn);
    expect(vennReport.structuralValid).toBe(true);
    expect(vennReport.issues.filter((i) => i.severity === "error")).toHaveLength(0);
  });
});
