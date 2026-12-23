import { useEffect, useState } from "react";

let activePillCount = 0;

/**
 * Coordinates the right-aligned mobile reading-stop split pill with the
 * bottom Assistant pill so both share a single uncluttered 48px row.
 */
export function useReadingStopPillPresence(active: boolean) {
  useEffect(() => {
    if (!active) return;
    activePillCount += 1;
    document.documentElement.dataset.readingStopPill = "true";
    return () => {
      activePillCount = Math.max(0, activePillCount - 1);
      if (activePillCount === 0) {
        delete document.documentElement.dataset.readingStopPill;
      }
    };
  }, [active]);
}

/**
 * Computes the fixed bottom offset matching `assistantPillBottom` so the
 * reading-stop split pill sits on the exact same horizontal row as the
 * Assistant pill — directly above the mobile nav bar when visible.
 */
export function useMobilePillBottomOffset(active: boolean): string {
  const [navHidden, setNavHidden] = useState(false);

  useEffect(() => {
    if (!active) return;
    const read = () => {
      const nav = document.querySelector<HTMLElement>(".mobile-bottom-nav");
      setNavHidden(!nav || nav.classList.contains("hidden") || nav.getAttribute("aria-hidden") === "true");
    };
    read();
    const observer = new MutationObserver(read);
    const nav = document.querySelector(".mobile-bottom-nav");
    if (nav) {
      observer.observe(nav, { attributes: true, attributeFilter: ["class", "aria-hidden", "hidden"] });
    }
    return () => observer.disconnect();
  }, [active]);

  return navHidden
    ? "max(12px, calc(env(safe-area-inset-bottom, 0px) + 12px))"
    : "calc(var(--shell-mobile-nav-height, 58px) + 8px)";
}
