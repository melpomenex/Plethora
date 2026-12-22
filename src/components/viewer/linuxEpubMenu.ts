import { useEffect, type RefObject } from "react";
import { invoke, nativePlatform } from "../../lib/tauri";

export const NATIVE_EPUB_MENU_EVENT = "plethora:native-epub-menu";
export const NATIVE_EPUB_READING_KEY_EVENT = "plethora:native-epub-reading-key";
export const NATIVE_READER_POINTER_MOVE_EVENT = "plethora:native-reader-pointer-move";
let nextOwner = 0;

/**
 * Resolve an <img> element from a DOM event target, handling both HTML
 * uppercase `IMG` and XHTML lowercase `img` (common in EPUB sections), as well
 * as the `.document-image-viewer-wrap` span created around embedded images.
 */
export function resolveHoveredImageElement(
  target: EventTarget | null,
  doc?: Document | null,
): HTMLImageElement | null {
  if (!target || typeof target !== "object") return null;
  const el = target as Element;
  if (typeof el.tagName === "string" && el.tagName.toUpperCase() === "IMG") {
    return el as HTMLImageElement;
  }
  const view = doc?.defaultView;
  const isElement = typeof el.closest === "function" && (!view || target instanceof view.Element);
  if (isElement) {
    const wrapped = el.closest("[data-embedded-image-viewer-wrap]")?.querySelector("img");
    if (wrapped) return wrapped as HTMLImageElement;
  }
  return null;
}

/**
 * Read a native pointer-move event emitted by Linux WebKitGTK for
 * script-disabled iframes (EPUB / HTML), checking that the given iframe is
 * actually under the pointer in the top-level document.
 */
export function readNativeReaderPointerPoint(
  event: Event,
  frame: HTMLIFrameElement,
): { x: number; y: number; inside: boolean } | null {
  const detail = (event as CustomEvent<{ x?: number; y?: number; inside?: boolean }>).detail;
  if (
    typeof detail?.x !== "number" ||
    typeof detail?.y !== "number" ||
    !Number.isFinite(detail.x) ||
    !Number.isFinite(detail.y)
  ) {
    return null;
  }
  if (!detail.inside) {
    return { x: detail.x, y: detail.y, inside: false };
  }
  const topDoc = frame.ownerDocument;
  const hit = topDoc.elementFromPoint?.(detail.x, detail.y);
  // If the pointer is over the floating ImageSaveOverlay itself, keep it visible.
  if (hit && hit.closest?.("[data-image-save-overlay='true']")) {
    return null;
  }
  return { x: detail.x, y: detail.y, inside: hit === frame };
}

export function useLinuxEpubMenuRegion(root: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useEffect(() => {
    const element = root.current;
    if (!element || !enabled || nativePlatform() !== "linux") return;
    const owner = ++nextOwner;
    let published = "";
    let frame = 0;
    let closed = false;
    let pending = Promise.resolve<unknown>(undefined);
    const publish = () => {
      frame = 0;
      const r = element.getBoundingClientRect();
      const rect = {
        left: Math.max(0, r.left),
        top: Math.max(0, r.top),
        right: Math.min(window.innerWidth, r.right),
        bottom: Math.min(window.innerHeight, r.bottom),
      };
      const visible = element.isConnected && rect.right > rect.left && rect.bottom > rect.top &&
        element.getClientRects().length > 0;
      const value = visible ? rect : null;
      const key = JSON.stringify(value);
      if (key === published) return;
      published = key;
      pending = pending.then(() => {
        if (!closed) return invoke("set_epub_menu_region", { owner, rect: value });
      }).catch(() => {});
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(publish);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(element);
    const intersection = new IntersectionObserver(schedule);
    intersection.observe(element);
    window.addEventListener("resize", schedule);
    document.addEventListener("scroll", schedule, true);
    publish();
    return () => {
      closed = true;
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      intersection.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("scroll", schedule, true);
      void pending.then(() => invoke("set_epub_menu_region", { owner, rect: null })).catch(() => {});
    };
  }, [root, enabled]);
}

/** Native coordinates are in the top page; only its actual hit iframe responds. */
export function readNativeEpubMenuPoint(event: Event, frame: HTMLIFrameElement) {
  const point = (event as CustomEvent<{ x?: number; y?: number }>).detail;
  if (typeof point?.x !== "number" || typeof point.y !== "number" ||
      !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  if (frame.ownerDocument.elementFromPoint(point.x, point.y) !== frame) return null;
  return { x: point.x, y: point.y };
}
