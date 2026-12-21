import { invokeCommand as invoke, isTauri } from "../../tauri";
import { sanitizeSvg } from "./sanitizer";

export interface RenderedSvgPng {
  dataUrl: string;
  width: number;
  height: number;
}

export interface RenderSvgOptions {
  width?: number;
  height?: number;
  transparent?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const MAX_CACHE_ENTRIES = 32;
const DEFAULT_RENDER_TIMEOUT_MS = 12_000;
const renderCache = new Map<string, RenderedSvgPng>();

function getCached(key: string): RenderedSvgPng | undefined {
  const hit = renderCache.get(key);
  if (!hit) return undefined;
  // Refresh LRU recency
  renderCache.delete(key);
  renderCache.set(key, hit);
  return hit;
}

function setCached(key: string, value: RenderedSvgPng): void {
  if (renderCache.has(key)) {
    renderCache.delete(key);
  } else if (renderCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = renderCache.keys().next().value;
    if (oldestKey !== undefined) {
      renderCache.delete(oldestKey);
    }
  }
  renderCache.set(key, value);
}

export function clearSvgRenderCache(): void {
  renderCache.clear();
}

function withAbortAndTimeout<T>(
  promise: Promise<T>,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_RENDER_TIMEOUT_MS
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("SVG render aborted", "AbortError"));
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      if (timer !== undefined) clearTimeout(timer);
      if (signal && onAbort) signal.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException("SVG render aborted", "AbortError"));
    };

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(new DOMException(`SVG render timed out after ${timeoutMs}ms`, "TimeoutError"));
          }, timeoutMs)
        : undefined;

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    promise.then(
      (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    );
  });
}

async function renderViaCanvas2D(
  sanitizedSvg: string,
  width: number,
  height: number,
  transparent: boolean
): Promise<RenderedSvgPng> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    throw new Error("Canvas2D SVG rendering requires a browser DOM environment");
  }

  const blob = new Blob([sanitizedSvg], { type: "image/svg+xml;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode SVG in browser Image"));
      el.src = objectUrl;
    });

    const targetW = Math.min(2048, Math.max(1, Math.round(width)));
    const targetH = Math.min(2048, Math.max(1, Math.round(height)));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to acquire 2D canvas context");
    }

    if (!transparent) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const dataUrl = canvas.toDataURL("image/png");
    return { dataUrl, width: targetW, height: targetH };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function renderSvgToPng(
  svg: string,
  options?: RenderSvgOptions
): Promise<RenderedSvgPng> {
  const sanitized = sanitizeSvg(svg);
  if (!sanitized.valid) {
    const firstIssue = sanitized.issues[0];
    throw new Error(firstIssue ? firstIssue.suggestion : "Invalid SVG input");
  }

  const width = Math.min(
    2048,
    Math.max(1, Math.round(options?.width ?? sanitized.dimensions.width))
  );
  const height = Math.min(
    2048,
    Math.max(1, Math.round(options?.height ?? sanitized.dimensions.height))
  );
  const transparent = options?.transparent ?? false;
  const cacheKey = `${sanitized.sanitizedSvg}|${width}|${height}|${transparent ? 1 : 0}`;

  const cached = getCached(cacheKey);
  if (cached) {
    return cached;
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_RENDER_TIMEOUT_MS;
  const renderPromise = isTauri()
    ? invoke<RenderedSvgPng>("render_svg_diagram", {
        svg: sanitized.sanitizedSvg,
        width,
        height,
        transparent,
      })
    : renderViaCanvas2D(sanitized.sanitizedSvg, width, height, transparent);

  const result = await withAbortAndTimeout(renderPromise, options?.signal, timeoutMs);
  setCached(cacheKey, result);
  return result;
}
