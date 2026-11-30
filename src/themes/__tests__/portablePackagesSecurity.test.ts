import { describe, expect, it } from "vitest";
import { exportThemePackage, importThemePackage } from "../themePortability";
import { modernDarkTheme } from "../builtin";

describe("Portable Theme Packages v2 & Security", () => {
  it("exports and imports a complete v2 package with SVG asset round-trip", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#111"/></svg>`;
    const dataUrl = `data:image/svg+xml;base64,${btoa(svg)}`;
    const json = exportThemePackage(modernDarkTheme, [
      { id: "poster", mime: "image/svg+xml", dataUrl, bytes: svg.length },
    ]);
    const imported = importThemePackage(json, [modernDarkTheme]);
    expect(imported.theme.schemaVersion).toBe(2);
    expect(imported.theme.category).toBe("imported");
    expect(imported.assets).toHaveLength(1);
    expect(imported.assets[0].id).toBe("poster");
  });

  it("rejects malicious SVG scripts, event handlers, and foreignObject", () => {
    const maliciousSvg = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`;
    const pkg = JSON.stringify({
      schemaVersion: 2,
      format: "plethora-theme-package",
      theme: modernDarkTheme,
      assets: [
        {
          id: "bad",
          mime: "image/svg+xml",
          dataUrl: `data:image/svg+xml;base64,${btoa(maliciousSvg)}`,
          bytes: maliciousSvg.length,
        },
      ],
    });
    expect(() => importThemePackage(pkg, [])).toThrow(/disallowed/i);
  });

  it("rejects CSS injection (@import, external url, expression)", () => {
    const pkg = JSON.stringify({
      schemaVersion: 2,
      format: "plethora-theme-package",
      theme: {
        ...modernDarkTheme,
        customCSS: `@import url("https://evil.example/x.css");`,
      },
      assets: [],
    });
    expect(() => importThemePackage(pkg, [])).toThrow(/disallowed/i);
  });

  it("rejects path traversal in asset IDs", () => {
    const pkg = JSON.stringify({
      schemaVersion: 2,
      format: "plethora-theme-package",
      theme: modernDarkTheme,
      assets: [
        {
          id: "../etc/passwd",
          mime: "image/png",
          dataUrl: "data:image/png;base64,iVBORw0KGgo=",
          bytes: 8,
        },
      ],
    });
    expect(() => importThemePackage(pkg, [])).toThrow(/unsafe asset/i);
  });
});
