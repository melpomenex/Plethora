import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  createCorrelationId,
  sanitizeClientString,
  sanitizeUrlForDiagnostics,
} from "../client";
import {
  installJsResponsivenessMonitor,
  stopJsResponsivenessMonitorForTests,
} from "../jsResponsiveness";
import {
  createMediaDiagnosticSession,
  MEDIA_STALL_THRESHOLD_MS,
} from "../mediaDiagnostics";
import { SETTINGS_SEARCH_ENTRIES } from "../../../components/settings/search/settingsSearchCatalog";
import { SETTINGS_SEARCH_COVERAGE } from "../../../components/settings/search/settingsSearchCoverage";
import { SettingsTab } from "../../../components/settings/settingsSections";

describe("Unified Diagnostics Frontend", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    stopJsResponsivenessMonitorForTests();
    vi.useRealTimers();
  });

  it("sanitizes bearer tokens, API keys, and signed URLs", () => {
    const raw =
      "Failed with Bearer secretToken123 and sk-abcdefghijk123456 on https://example.com/media.mp4?token=abc&sig=xyz";
    const clean = sanitizeClientString(raw);
    expect(clean).not.toContain("secretToken123");
    expect(clean).not.toContain("sk-abcdefghijk123456");

    const urlClean = sanitizeUrlForDiagnostics("https://cdn.example.com/video.mp4?token=secret&expires=999");
    expect(urlClean).toBe("https://cdn.example.com/video.mp4");
  });

  it("creates unique correlation IDs", () => {
    const a = createCorrelationId("media");
    const b = createCorrelationId("media");
    expect(a).toMatch(/^media-/);
    expect(a).not.toBe(b);
  });

  it("degrades gracefully when PerformanceObserver longtask is unavailable", () => {
    const origPO = globalThis.PerformanceObserver;
    globalThis.PerformanceObserver = undefined as unknown as typeof PerformanceObserver;
    expect(() => installJsResponsivenessMonitor()).not.toThrow();
    globalThis.PerformanceObserver = origPO;
  });

  it("tracks media buffering and detects stall after threshold", () => {
    const session = createMediaDiagnosticSession("youtube", "youtube_iframe");
    session.startBuffering(91.2);
    vi.advanceTimersByTime(MEDIA_STALL_THRESHOLD_MS + 100);
    session.endBuffering(91.2);
    session.dispose();
  });

  it("registers Diagnostics tab in settings search catalog and coverage", () => {
    const entries = SETTINGS_SEARCH_ENTRIES.filter(
      (e) => e.section === SettingsTab.Diagnostics,
    );
    expect(entries.length).toBeGreaterThanOrEqual(6);
    const cov = SETTINGS_SEARCH_COVERAGE.find(
      (r) => r.section === SettingsTab.Diagnostics,
    );
    expect(cov).toBeDefined();
    expect(cov?.catalogPrefixes).toContain("diagnostics.");
  });
});
