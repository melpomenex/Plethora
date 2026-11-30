import { useLayoutEffect, type RefObject } from "react";
import { bottomDockClearance, type BottomControlsGeometry } from "../mobile/BottomControlsGeometry";

/** Use the overlay's own box to convert viewport rectangles into local CSS offsets. */
export function useRatingDockBounds(frame: RefObject<HTMLDivElement | null>, header: RefObject<HTMLDivElement | null>,
  footer: RefObject<HTMLDivElement | null>, geometry: BottomControlsGeometry | null, enabled: boolean,
  mobileRatingFooter?: HTMLDivElement | null) {
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element || !enabled) return;
    const read = () => {
      const box = element.getBoundingClientRect();
      const start = Math.max(box.top + 112, (header.current?.getBoundingClientRect().bottom ?? box.top) + 8);
      const chromeBottom = geometry ? geometry.viewportTop + geometry.viewportHeight - bottomDockClearance(geometry)
        : Math.min(box.bottom - 12, (footer.current?.getBoundingClientRect().top ?? box.bottom) - 8);
      const end = mobileRatingFooter ? Math.min(chromeBottom, mobileRatingFooter.getBoundingClientRect().top - 8) : chromeBottom;
      element.style.setProperty("--queue-chrome-top", `${Math.max(68, start - box.top)}px`);
      element.style.setProperty("--queue-chrome-bottom", `${Math.max(92, box.bottom - end)}px`);
      element.style.setProperty("--rating-dock-bottom", `${Math.max(0, box.bottom - end)}px`);
      element.style.setProperty("--rating-dock-start", `${start - box.top}px`);
      element.style.setProperty("--rating-dock-center", `${(start + end) / 2 - box.top}px`);
      element.style.setProperty("--rating-dock-max-height", `${Math.max(44, end - start)}px`);
    };
    read();
    const observer = new ResizeObserver(read);
    for (const target of [element, header.current, footer.current, mobileRatingFooter]) if (target) observer.observe(target);
    window.addEventListener("resize", read);
    return () => { observer.disconnect(); window.removeEventListener("resize", read); };
  }, [frame, header, footer, geometry, enabled, mobileRatingFooter]);
}
