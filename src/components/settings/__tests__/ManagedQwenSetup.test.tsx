import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ManagedQwenSetup } from "../ManagedQwenSetup";
import { useLayaServerStatus } from "../../../hooks/useLayaServerStatus";
import { useSettingsStore } from "../../../stores/settingsStore";
import type { LayaServerStatus } from "../../../api/layaRuntime";

vi.mock("../../../hooks/useLayaServerStatus", () => ({ useLayaServerStatus: vi.fn() }));

const managed: LayaServerStatus = {
  phase: "running", running: true, managed: true, variant: "qwen", device: "gpu",
  endpoint: "http://127.0.0.1:8002", detail: null,
};
const start = vi.fn().mockResolvedValue(managed);
const stop = vi.fn();
const configure = (status: LayaServerStatus | null = null, starting = false, supported = true) => {
  vi.mocked(useLayaServerStatus).mockReturnValue({
    status, supported, starting, busy: starting, start, stop, error: null, refresh: vi.fn(),
  });
};

describe("Qwen setup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configure();
    useSettingsStore.getState().updateSettingsCategory("daqe", { decisionModelProviderId: "qwen-rerank" });
  });

  it("does not contact the runtime until the user chooses Download & start", async () => {
    const onReady = vi.fn();
    render(<ManagedQwenSetup onReady={onReady} />);
    expect(useLayaServerStatus).toHaveBeenCalledWith(true, "qwen");
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Download & start" }));
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(start).toHaveBeenCalledWith({ selectProvider: false });
  });

  it("does not change the Queue when the user selects another model during startup", async () => {
    const onReady = vi.fn();
    render(<ManagedQwenSetup onReady={onReady} />);
    fireEvent.click(screen.getByRole("button", { name: "Download & start" }));
    useSettingsStore.getState().updateSettingsCategory("daqe", { decisionModelProviderId: "laya" });
    await start.mock.results.at(-1)?.value;
    expect(onReady).not.toHaveBeenCalled();
  });

  it("reports setup status, and does not treat an unrelated listener as ready", () => {
    configure({ ...managed, phase: "preparing-model", running: false, detail: "Fetching model weights" }, true);
    const { rerender } = render(<ManagedQwenSetup />);
    expect(screen.getByRole("status")).toHaveTextContent("Starting the Qwen reranker");
    expect(screen.getByText("Fetching model weights")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download & start" })).toBeDisabled();
    configure({ ...managed, managed: false });
    rerender(<ManagedQwenSetup />);
    expect(screen.getByRole("status")).toHaveTextContent("Qwen is not running");
    expect(screen.getByRole("button", { name: "Download & start" })).toBeEnabled();
  });
  it("shows an accessible CPU warning only when CPU is actually in use", () => {
    configure(managed);
    const { rerender } = render(<ManagedQwenSetup />);
    expect(screen.getByRole("status")).toHaveTextContent("Qwen is ready on your GPU.");
    expect(screen.queryByText(/may take a while/)).not.toBeInTheDocument();
    configure({ ...managed, device: "cpu" });
    rerender(<ManagedQwenSetup />);
    expect(screen.getByRole("status")).toHaveTextContent("Qwen is ready on your CPU.");
    expect(screen.getByRole("status")).toHaveTextContent("CPU ranking may take a while.");
    expect(screen.getByRole("status")).toHaveTextContent("You can keep using the Queue");
  });
});
