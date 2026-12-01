/**
 * Lightweight, feature-detected JavaScript responsiveness monitor and
 * backend-independent frontend heartbeat sender.
 */

import { emitDiagnostic } from "./client";

let installed = false;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let lastLagMs = 0;
let currentView = "unknown";
let currentMediaType: string | null = null;
let rafId: number | null = null;
let lastRafTime = 0;

const HEARTBEAT_INTERVAL_MS = 1500;
const LONG_TASK_WARN_MS = 120;
const EVENT_LOOP_LAG_WARN_MS = 250;

export function setActiveDiagnosticContext(view: string, mediaType?: string | null): void {
  currentView = view;
  if (mediaType !== undefined) {
    currentMediaType = mediaType;
  }
}

export function getLastMeasuredMainThreadLagMs(): number {
  return lastLagMs;
}

async function sendHeartbeat(): Promise<void> {
  if (typeof window === "undefined") return;
  const internals = (window as unknown as {
    __TAURI_INTERNALS__?: { invoke?: (c: string, a?: Record<string, unknown>) => Promise<unknown> };
  }).__TAURI_INTERNALS__;
  if (typeof internals?.invoke !== "function") return;

  try {
    await internals.invoke("diagnostics_frontend_heartbeat", {
      payload: {
        monotonic_ms: Math.round(performance.now()),
        session_id: "frontend",
        active_view: currentView,
        document_or_media_type: currentMediaType,
        main_thread_lag_ms: Math.round(lastLagMs),
        visibility: typeof document !== "undefined" ? document.visibilityState : "visible",
      },
    });
  } catch {
    // Never throw from heartbeat.
  }
}

export function installJsResponsivenessMonitor(): boolean {
  if (installed || typeof window === "undefined") return installed;
  installed = true;

  // 1. Feature-detected Long Task API (Chromium/WebView2; gracefully skipped on WebKitGTK/WKWebView).
  if (typeof PerformanceObserver !== "undefined") {
    try {
      const supported = PerformanceObserver.supportedEntryTypes ?? [];
      if (supported.includes("longtask")) {
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration >= LONG_TASK_WARN_MS) {
              lastLagMs = Math.max(lastLagMs, entry.duration);
              emitDiagnostic({
                level: entry.duration >= 500 ? "warn" : "debug",
                subsystem: "frontend_rendering",
                component: "longtask_observer",
                event: "long_js_task",
                duration_ms: Math.round(entry.duration),
                metadata: { view: currentView },
              });
            }
          }
        });
        observer.observe({ entryTypes: ["longtask"] });
      }
    } catch {
      // Unsupported entry type; fall back to timer lag below.
    }
  }

  // 2. Timer drift + periodic heartbeat (works on all WebViews: WebKitGTK, WKWebView, WebView2, mobile).
  let expectedAt = performance.now() + HEARTBEAT_INTERVAL_MS;
  heartbeatTimer = setInterval(() => {
    const now = performance.now();
    const drift = Math.max(0, now - expectedAt);
    expectedAt = now + HEARTBEAT_INTERVAL_MS;
    lastLagMs = drift;

    if (
      drift >= EVENT_LOOP_LAG_WARN_MS &&
      (typeof document === "undefined" || document.visibilityState === "visible")
    ) {
      emitDiagnostic({
        level: drift >= 1000 ? "warn" : "info",
        subsystem: "frontend_rendering",
        component: "event_loop",
        event: "event_loop_lag",
        duration_ms: Math.round(drift),
        metadata: { view: currentView, main_thread_lag_ms: Math.round(drift) },
      });
    }

    void sendHeartbeat();
  }, HEARTBEAT_INTERVAL_MS);

  // 3. Visibility / pagehide lifecycle notifications to prevent false hang alarms.
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      void sendHeartbeat();
    });
  }

  // Initial heartbeat immediately after mount.
  void sendHeartbeat();
  return true;
}

export function measureFrameJitterOnce(): Promise<number> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function") {
      resolve(0);
      return;
    }
    lastRafTime = performance.now();
    rafId = requestAnimationFrame(() => {
      const delta = performance.now() - lastRafTime;
      rafId = null;
      resolve(Math.round(delta));
    });
  });
}

export function stopJsResponsivenessMonitorForTests(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (rafId !== null && typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  installed = false;
  lastLagMs = 0;
}
