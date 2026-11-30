import type { Theme } from "../types/theme";
import { normalizeThemeSchema } from "./themeSchema";
import { findEffect } from "../components/common/ambient/renderer/effects";

const MAX_THUMBNAIL_BYTES = 32 * 1024;
export const MAX_PACKAGE_BYTES = 4 * 1024 * 1024;
export const MAX_PACKAGE_ASSET_BYTES = 2 * 1024 * 1024;
export const MAX_PACKAGE_ASSETS = 8;
let importedThemeIdCounter = 0;

type ExportableTheme = Theme & {
  plethoraExport?: { version: 1; background: "colors-only" };
};

export function isAnimatedImageTheme(theme: Theme | undefined): boolean {
  const imageId = theme?.effects?.backgroundImage?.imageId;
  return Boolean(
    theme?.effects?.imageAnimation ||
    (typeof imageId === "string" && /^media:v1:anim-[a-z0-9-]{8,64}:poster$/.test(imageId))
  );
}

export function serializeThemeForExport(theme: Theme): string {
  const exported = JSON.parse(JSON.stringify(theme)) as ExportableTheme;
  if (isAnimatedImageTheme(theme)) {
    if (exported.effects) {
      delete exported.effects.backgroundImage;
      delete exported.effects.imageAnimation;
      if (Object.keys(exported.effects).length === 0) delete exported.effects;
    }
    exported.plethoraExport = { version: 1, background: "colors-only" };
  }
  return JSON.stringify(exported, null, 2);
}

/** Strip every imported local media handle; keep only a validated tiny swatch. */
export function sanitizeImportedTheme(value: unknown, existingThemes: Theme[]): Theme {
  if (!isRecord(value)) throw new Error("Invalid theme structure");
  const imported = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  const id = imported.id;
  if (typeof id !== "string" || !id.trim() || typeof imported.name !== "string" || !isRecord(imported.colors)) {
    throw new Error("Invalid theme structure");
  }

  const effects = isRecord(imported.effects) ? { ...imported.effects } : null;
  if (effects && isRecord(effects.backgroundImage)) {
    const backgroundImage = effects.backgroundImage;
    const imageId = typeof backgroundImage.imageId === "string" ? backgroundImage.imageId.trim() : "";
    if (imageId && isExternalMediaReference(imageId)) {
      throw new Error("Remote image references are not supported in theme JSON");
    }
    const thumbnailDataUrl = sanitizeThumbnailDataUrl(backgroundImage.thumbnailDataUrl);
    if (thumbnailDataUrl) {
      effects.backgroundImage = { imageId: "", thumbnailDataUrl };
    } else {
      delete effects.backgroundImage;
    }
  }
  if (effects) {
    delete effects.imageAnimation;
    if (Object.keys(effects).length === 0) delete imported.effects;
    else imported.effects = effects;
  } else if ("effects" in imported) {
    delete imported.effects;
  }
  delete imported.plethoraExport;

  const normalized = imported as unknown as Theme;
  if (existingThemes.some((theme) => theme.id === id && isAnimatedImageTheme(theme))) {
    normalized.id = createFreshImportedThemeId(id, existingThemes);
  }
  return normalized;
}

export function isExternalMediaReference(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (/^media:v1:anim-[a-z0-9-]{8,64}:(poster|pack)$/.test(normalized)) return false;
  return (
    normalized.startsWith("//") ||
    /^[a-z][a-z0-9+.-]*:/.test(normalized)
  );
}

export function sanitizeThumbnailDataUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > Math.ceil(MAX_THUMBNAIL_BYTES * 4 / 3) + 64) {
    return null;
  }
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!match) return null;
  let decoded: string;
  try {
    if (typeof atob !== "function") return null;
    decoded = atob(match[2]);
  } catch {
    return null;
  }
  if (decoded.length <= 0 || decoded.length > MAX_THUMBNAIL_BYTES) return null;
  const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  const mime = match[1].toLowerCase();
  if (mime === "png") {
    return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
      bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
      ? value
      : null;
  }
  if (mime === "jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      ? value
      : null;
  }
  return bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    ? value
    : null;
}

function createFreshImportedThemeId(originalId: string, existingThemes: Theme[]): string {
  const occupied = new Set(existingThemes.map((theme) => theme.id));
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const suffix = createImportSuffix();
    const candidate = `${originalId.slice(0, 96)}-import-${suffix}`;
    if (!occupied.has(candidate)) return candidate;
  }
  throw new Error("A unique theme identifier could not be created");
}

function createImportSuffix(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  importedThemeIdCounter += 1;
  return `${Date.now().toString(36)}-${importedThemeIdCounter.toString(36)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export interface PortableThemeAsset {
  id: string;
  mime: "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml";
  dataUrl: string;
  bytes: number;
}

export interface PortableThemePackageV2 {
  schemaVersion: 2;
  format: "plethora-theme-package";
  theme: Theme;
  assets: PortableThemeAsset[];
}

const SAFE_ASSET_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const UNSAFE_CSS_RE = /(@import\b|expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|<script|<\/script)/i;
const EXTERNAL_CSS_URL_RE = /url\(\s*['"]?\s*(?:https?:|file:|\/\/)/i;

export function sanitizeCustomCss(css: unknown): string | undefined {
  if (typeof css !== "string") return undefined;
  const trimmed = css.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 32 * 1024) {
    throw new Error("Custom CSS exceeds 32 KB safety limit");
  }
  if (UNSAFE_CSS_RE.test(trimmed) || EXTERNAL_CSS_URL_RE.test(trimmed)) {
    throw new Error("Custom CSS contains disallowed directives or external URLs");
  }
  return trimmed;
}

export function sanitizeSvgContent(svgText: string): string {
  if (
    /<script\b/i.test(svgText) ||
    /<foreignObject\b/i.test(svgText) ||
    /\bon[a-z]+\s*=/i.test(svgText) ||
    /(?:href|xlink:href)\s*=\s*['"]?\s*(?:https?:|javascript:|file:|\/\/)/i.test(svgText)
  ) {
    throw new Error("SVG asset contains disallowed scripts, event handlers, or external references");
  }
  return svgText;
}

export function validatePortableAsset(asset: unknown): PortableThemeAsset {
  if (!isRecord(asset)) throw new Error("Invalid package asset entry");
  const id = typeof asset.id === "string" ? asset.id.trim() : "";
  if (!id || !SAFE_ASSET_ID_RE.test(id) || id.includes("..") || id.includes("/") || id.includes("\\")) {
    throw new Error(`Invalid or unsafe asset identifier: ${id}`);
  }
  const dataUrl = typeof asset.dataUrl === "string" ? asset.dataUrl.trim() : "";
  if (dataUrl.length > Math.ceil(MAX_PACKAGE_ASSET_BYTES * 1.4) + 128) {
    throw new Error(`Asset ${id} exceeds maximum size limit`);
  }
  const match = /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(dataUrl);
  if (!match) {
    throw new Error(`Asset ${id} has unsupported or malformed data URL`);
  }
  const mime = match[1].toLowerCase() as PortableThemeAsset["mime"];
  let decoded = "";
  try {
    decoded = atob(match[2]);
  } catch {
    throw new Error(`Asset ${id} contains invalid base64 payload`);
  }
  if (decoded.length === 0 || decoded.length > MAX_PACKAGE_ASSET_BYTES) {
    throw new Error(`Asset ${id} decoded size is out of bounds`);
  }
  if (mime === "image/svg+xml") {
    sanitizeSvgContent(decoded);
  }
  return { id, mime, dataUrl, bytes: decoded.length };
}

export function exportThemePackage(theme: Theme, assets: PortableThemeAsset[] = []): string {
  const normalized = normalizeThemeSchema(theme);
  const pkg: PortableThemePackageV2 = {
    schemaVersion: 2,
    format: "plethora-theme-package",
    theme: {
      ...normalized,
      category: normalized.category ?? "custom",
    },
    assets: assets.slice(0, MAX_PACKAGE_ASSETS),
  };
  return JSON.stringify(pkg, null, 2);
}

export function importThemePackage(
  rawJson: string,
  existingThemes: Theme[]
): { theme: Theme; assets: PortableThemeAsset[] } {
  if (typeof rawJson !== "string" || rawJson.length > MAX_PACKAGE_BYTES) {
    throw new Error("Theme package exceeds maximum 4 MB size limit");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid theme package JSON");
  }
  if (!isRecord(parsed)) throw new Error("Invalid theme package structure");

  // Support both v2 package wrapper and legacy v1 Theme JSON
  const isV2 = parsed.format === "plethora-theme-package" && parsed.schemaVersion === 2;
  const rawTheme = isV2 ? parsed.theme : parsed;
  const sanitizedTheme = sanitizeImportedTheme(rawTheme, existingThemes);

  if (sanitizedTheme.customCSS !== undefined) {
    sanitizedTheme.customCSS = sanitizeCustomCss(sanitizedTheme.customCSS);
  }
  if (sanitizedTheme.effects?.backgroundAnimation) {
    const allowed = findEffect(sanitizedTheme.effects.backgroundAnimation);
    if (!allowed) {
      delete sanitizedTheme.effects.backgroundAnimation;
    }
  }
  if (sanitizedTheme.effects?.staticPosterUrl && isExternalMediaReference(sanitizedTheme.effects.staticPosterUrl)) {
    throw new Error("Remote poster URLs are not allowed in imported themes");
  }
  if (sanitizedTheme.effects?.backdropAssetUrl && isExternalMediaReference(sanitizedTheme.effects.backdropAssetUrl)) {
    throw new Error("Remote backdrop URLs are not allowed in imported themes");
  }

  const assets: PortableThemeAsset[] = [];
  if (isV2 && Array.isArray(parsed.assets)) {
    if (parsed.assets.length > MAX_PACKAGE_ASSETS) {
      throw new Error(`Theme package exceeds maximum ${MAX_PACKAGE_ASSETS} assets`);
    }
    for (const rawAsset of parsed.assets) {
      assets.push(validatePortableAsset(rawAsset));
    }
  }

  const normalized = normalizeThemeSchema({
    ...sanitizedTheme,
    category: "imported",
  });
  return { theme: normalized, assets };
}
