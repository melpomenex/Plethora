import { useCallback, useEffect, useRef } from "react";
import { useTabId } from "../../components/common/Tabs/TabContent";
import { guidedSessionController as controller, useGuidedSessionClock, type SessionPlayback } from "./guidedSessionController";

export function useSessionCheckpoint(checkpoint: () => Promise<void>): void {
  const tabId = useTabId();
  const running = useGuidedSessionClock(state => state.phase === "running");
  const save = useRef(checkpoint);
  save.current = checkpoint;
  useEffect(() => {
    if (tabId && running) return controller.bindCheckpoint(tabId, () => save.current());
  }, [tabId, running]);
}

export function useSessionPlayback(background = false) {
  const tabId = useTabId();
  const binding = useRef<{ detach: () => void; key: string } | null>(null);
  const value = useRef({ playing: false, finished: false });

  useEffect(() => () => {
    binding.current?.detach();
    binding.current = null;
    value.current = { playing: false, finished: false };
  }, [tabId]);

  return useCallback((
    playing: boolean,
    checkpoint: () => Promise<void>,
    sourceId?: string | readonly string[],
    position?: SessionPlayback["position"],
    finished = false,
  ) => {
    controller.tick();
    value.current = { playing, finished };
    if (binding.current && tabId && controller.matchesPlaybackScope(tabId, binding.current.key)) {
      controller.tick();
      return;
    }
    binding.current?.detach();
    binding.current = null;
    if (!playing || !tabId) return;
    const key = controller.capturePlaybackScope(tabId, sourceId);
    if (!key) return;
    const detach = controller.bindPlayback(tabId, {
      background,
      position,
      playing: () => value.current.playing,
      finished: () => value.current.finished,
      checkpoint,
    });
    if (detach) binding.current = { detach, key };
  }, [tabId, background]);
}

export function useSessionStudyWait(waiting: boolean): void {
  const tabId = useTabId();
  const running = useGuidedSessionClock(state => state.phase === "running");
  useEffect(() => {
    if (tabId && running) controller.reportSurface(tabId, waiting ? "waiting" : "reading");
  }, [tabId, running, waiting]);
}
