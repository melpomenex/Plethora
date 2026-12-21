import { useEffect, type RefObject } from "react";
import { invoke, nativePlatform } from "../../lib/tauri";

export const NATIVE_EPUB_MENU_EVENT = "plethora:native-epub-menu";
export const NATIVE_EPUB_READING_KEY_EVENT = "plethora:native-epub-reading-key";
let nextOwner = 0;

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
