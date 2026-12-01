import { useEffect, useRef } from "react";
import {
  ActiveTimeTracker,
  type ActiveTimeSpanConfig,
} from "./activeTimeTracker";
import { useLearningSessionStore } from "../../stores/learningSessionStore";

const FLUSH_INTERVAL_MS = 30_000;

export interface ActiveLearningSpanHandle {
  setPaused: (paused: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  interact: () => void;
}

/**
 * Attaches an overlap-safe `ActiveTimeTracker` span to a React learning surface
 * (document reader, video player, podcast player, audiobook player, focus timer, etc.).
 * Automatically associates the active guided `sessionId` if one is running.
 */
export function useActiveLearningSpan(
  config: ActiveTimeSpanConfig,
  enabled = true,
): ActiveLearningSpanHandle {
  const trackerRef = useRef<ActiveTimeTracker | null>(null);
  if (!trackerRef.current) {
    trackerRef.current = new ActiveTimeTracker();
  }

  const activeSessionId = useLearningSessionStore((s) =>
    s.activeSession?.status === "active" ? s.activeSession.id : null,
  );

  useEffect(() => {
    const tracker = trackerRef.current;
    if (!enabled || !tracker) return;

    tracker.start({
      ...config,
      sessionId: config.sessionId ?? activeSessionId,
    });

    const onInteract = () => tracker.interact();
    const onVisibility = () => {
      void tracker.flush();
    };

    const interactionEvents = [
      "pointerdown",
      "keydown",
      "wheel",
      "touchstart",
      "reader-interaction",
    ] as const;

    if (typeof window !== "undefined") {
      for (const evt of interactionEvents) {
        window.addEventListener(evt, onInteract, { capture: true, passive: true });
      }
      window.addEventListener("pagehide", onVisibility);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }

    const timer = setInterval(() => {
      tracker.tick();
      void tracker.flush();
    }, FLUSH_INTERVAL_MS);

    return () => {
      clearInterval(timer);
      if (typeof window !== "undefined") {
        for (const evt of interactionEvents) {
          window.removeEventListener(evt, onInteract, true);
        }
        window.removeEventListener("pagehide", onVisibility);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      void tracker.stop();
    };
  }, [
    enabled,
    config.modality,
    config.surface,
    config.entityKind,
    config.entityId,
    config.documentId,
    config.allowBackground,
    config.sessionId,
    activeSessionId,
  ]);

  return {
    setPaused: (paused: boolean) => trackerRef.current?.setPaused(paused),
    setPlaybackRate: (rate: number) => trackerRef.current?.setPlaybackRate(rate),
    interact: () => trackerRef.current?.interact(),
  };
}
