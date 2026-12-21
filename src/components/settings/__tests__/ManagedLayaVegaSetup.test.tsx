import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ManagedLayaVegaSetup } from "../ManagedLayaVegaSetup";
import { useLayaServerStatus } from "../../../hooks/useLayaServerStatus";
import { useSettingsStore } from "../../../stores/settingsStore";
import type { LayaServerStatus } from "../../../api/layaRuntime";

vi.mock("../../../hooks/useLayaServerStatus", () => ({ useLayaServerStatus: vi.fn() }));

const managed: LayaServerStatus = {
  phase: "running", running: true, managed: true, variant: "vega",
  endpoint: "http://127.0.0.1:8001", detail: null,
};
const start = vi.fn().mockResolvedValue(managed);
const stop = vi.fn();
const configure = (status: LayaServerStatus | null = null, starting = false, supported = true) => {
  vi.mocked(useLayaServerStatus).mockReturnValue({
    status, supported, starting, busy: starting, start, stop, error: null, refresh: vi.fn(),
  });
};

describe("Vega setup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configure();
    useSettingsStore.getState().updateSettingsCategory("daqe", { decisionModelProviderId: "laya-vega" });
  });

  it("does not contact the runtime until the user chooses Download & start", async () => {
    const onReady = vi.fn();
    render(<ManagedLayaVegaSetup onReady={onReady} />);
    expect(useLayaServerStatus).toHaveBeenCalledWith(true, "vega");
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Download & start" }));
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(start).toHaveBeenCalledWith({ selectProvider: false });
  });

  it("does not change the Queue when the user selects another model during startup", async () => {
    const onReady = vi.fn();
    render(<ManagedLayaVegaSetup onReady={onReady} />);
    fireEvent.click(screen.getByRole("button", { name: "Download & start" }));
    useSettingsStore.getState().updateSettingsCategory("daqe", { decisionModelProviderId: "laya" });
    await start.mock.results.at(-1)?.value;
    expect(onReady).not.toHaveBeenCalled();
  });

  it("reports setup status, and does not treat an unrelated listener as ready", () => {
    configure({ ...managed, phase: "preparing-model", running: false, detail: "Fetching model weights" }, true);
    const { rerender } = render(<ManagedLayaVegaSetup />);
    expect(screen.getByRole("status")).toHaveTextContent("Downloading model and runtime");
    expect(screen.getByText("Fetching model weights")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download & start" })).toBeDisabled();
    configure({ ...managed, managed: false });
    rerender(<ManagedLayaVegaSetup />);
    expect(screen.getByRole("status")).toHaveTextContent("did not identify");
    expect(screen.getByRole("button", { name: "Download & start" })).toBeDisabled();
  });
});
