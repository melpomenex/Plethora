import { useEffect } from "react";
import { guidedSessionController as controller } from "../../lib/learning-runtime/guidedSessionController";
import { isTauri, listen } from "../../lib/tauri";
import type { FocusTimerState } from "../../types/focus-timer";
import type { AppLifecyclePayload } from "../../types/externalOpen";

export function GuidedSessionHost() {
  useEffect(() => {
    const stop = controller.startMonitoring();
    const interact = () => controller.interact();
    const visibility = () => controller.suspend();
    const disposers: Array<() => void> = [];
    let disposed = false;

    for (const type of ["pointerdown", "keydown", "wheel", "touchstart", "reader-interaction"]) {
      window.addEventListener(type, interact, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", visibility);
    window.addEventListener("blur", visibility);
    if (isTauri()) {
      const handleFocusTimer = ({ payload }: { payload: FocusTimerState }) => {
        controller.setFocusBreak(payload.phase !== "work" && payload.state === "running");
      };
      const listeners = [
        ...["started", "paused", "reset", "phase-changed", "completed"].map(event =>
          listen<FocusTimerState>(`focus-timer-${event}`, handleFocusTimer)),
        listen<AppLifecyclePayload>("app-lifecycle", () => controller.suspend()),
        listen<{ kind: string }>("audio-lifecycle", event => {
          if (["suspend", "wake", "appExiting"].includes(event.payload.kind)) controller.suspend();
        }),
      ];
      for (const listener of listeners) void listener.then(dispose => {
        if (disposed) dispose();
        else disposers.push(dispose);
      }).catch(() => {});
    }

    return () => {
      disposed = true;
      stop();
      disposers.forEach(dispose => dispose());
      for (const type of ["pointerdown", "keydown", "wheel", "touchstart", "reader-interaction"]) {
        window.removeEventListener(type, interact, true);
      }
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", visibility);
      window.removeEventListener("blur", visibility);
    };
  }, []);
  return null;
}
