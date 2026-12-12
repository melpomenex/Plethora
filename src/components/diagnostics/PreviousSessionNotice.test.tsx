import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PreviousSessionNotice } from "./PreviousSessionNotice";
import {
  acknowledgePreviousSession,
  getPreviousSessionInterruption,
  type SessionRecord,
} from "../../lib/diagnostics/client";

vi.mock("../../lib/diagnostics/client", () => ({
  acknowledgePreviousSession: vi.fn(),
  getPreviousSessionInterruption: vi.fn(),
  exportDiagnosticBundle: vi.fn(),
}));

function session(exit_classification: string, platform: string, acknowledged = false): SessionRecord {
  return {
    session_id: "previous", app_version: "3.16.0", build_id: "test",
    platform, arch: "test", start_timestamp: "2026-01-01T00:00:00Z",
    diagnostic_mode: "standard" as SessionRecord["diagnostic_mode"],
    exit_classification, acknowledged, last_incident_id: "incident",
  };
}

afterEach(() => vi.clearAllMocks());

describe("previous session startup notice", () => {
  it.each([
    ["unexpected_termination", "android"], ["unexpected_termination", "ios"],
    ["unexpected_termination", "linux"], ["unknown_termination", "macos"],
    ["recorded_hang", "linux"], ["clean_shutdown", "windows"],
  ])("does not interrupt startup for %s on %s", async (classification, platform) => {
    vi.mocked(getPreviousSessionInterruption).mockResolvedValue(session(classification, platform));
    await act(async () => { render(<PreviousSessionNotice />); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(acknowledgePreviousSession).not.toHaveBeenCalled();
  });

  it.each(["recorded_panic", "frontend_fatal_error"])("shows a confirmed %s and persists dismissal", async (classification) => {
    vi.mocked(getPreviousSessionInterruption).mockResolvedValue(session(classification, "linux"));
    const onViewIncident = vi.fn();
    const { unmount } = render(<PreviousSessionNotice onViewIncident={onViewIncident} />);
    await screen.findByRole("status");
    fireEvent.click(screen.getByRole("button", { name: "View incident" }));
    expect(onViewIncident).toHaveBeenCalledWith("incident");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss", exact: true }));
    expect(acknowledgePreviousSession).toHaveBeenCalledOnce();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    unmount();
    vi.mocked(getPreviousSessionInterruption).mockResolvedValue(session(classification, "linux", true));
    await act(async () => { render(<PreviousSessionNotice />); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
