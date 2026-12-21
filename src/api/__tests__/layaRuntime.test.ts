import { beforeEach, describe, expect, it, vi } from "vitest";
import { getLayaServerStatus, isManagedQwenReady, isManagedVegaReady, shouldAutoStartClassicLaya, startLayaServer, stopLayaServer, type LayaServerStatus } from "../layaRuntime";
import { invokeCommand, isTauri } from "../../lib/tauri";

vi.mock("../../lib/tauri", () => ({ invokeCommand: vi.fn(), isTauri: vi.fn() }));

describe("managed Laya variant routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isTauri).mockReturnValue(true);
  });

  it("passes the Vega variant only on Vega calls", async () => {
    await startLayaServer();
    await startLayaServer("vega");
    await getLayaServerStatus("vega");
    await stopLayaServer("vega");
    expect(invokeCommand).toHaveBeenNthCalledWith(1, "laya_server_start", undefined);
    expect(invokeCommand).toHaveBeenNthCalledWith(2, "laya_server_start", { variant: "vega" });
    expect(invokeCommand).toHaveBeenNthCalledWith(3, "laya_server_status", { variant: "vega" });
    expect(invokeCommand).toHaveBeenNthCalledWith(4, "laya_server_stop", { variant: "vega" });
  });

  it("never auto-downloads Vega and preserves the classic launch preference", () => {
    expect(shouldAutoStartClassicLaya({ autoStartLaya: true, decisionModelProviderId: "laya-vega" })).toBe(false);
    expect(shouldAutoStartClassicLaya({ autoStartLaya: true, decisionModelProviderId: "laya" })).toBe(true);
    expect(shouldAutoStartClassicLaya({ autoStartLaya: false, decisionModelProviderId: "laya" })).toBe(false);
    expect(shouldAutoStartClassicLaya(undefined)).toBe(false);
  });

  it("rejects impostor, wrong variant, wrong port, and transitional states", () => {
    const ready: LayaServerStatus = { running: true, managed: true, variant: "vega",
      endpoint: "http://127.0.0.1:8001", phase: "running", detail: null };
    expect(isManagedVegaReady(ready)).toBe(true);
    expect(isManagedVegaReady({ ...ready, variant: "classic" })).toBe(false);
    expect(isManagedVegaReady({ ...ready, managed: false })).toBe(false);
    expect(isManagedVegaReady({ ...ready, endpoint: "http://127.0.0.1:8000" })).toBe(false);
    expect(isManagedVegaReady({ ...ready, phase: "starting" })).toBe(false);
  });
  it("only accepts a managed Qwen health check with a confirmed execution device", async () => {
    const running: LayaServerStatus = { variant: "qwen", phase: "running", managed: true,
      running: true, device: "gpu", endpoint: "http://127.0.0.1:8002", detail: null };
    expect(isManagedQwenReady(running)).toBe(true);
    expect(isManagedQwenReady({ ...running, device: "cpu" })).toBe(true);
    expect(isManagedQwenReady({ ...running, device: undefined })).toBe(false);
    expect(isManagedQwenReady({ ...running, endpoint: "http://127.0.0.1:8001" })).toBe(false);
    expect(isManagedQwenReady({ ...running, managed: false })).toBe(false);
    expect(shouldAutoStartClassicLaya({ autoStartLaya: true, decisionModelProviderId: "qwen-rerank" })).toBe(false);
    await startLayaServer("qwen");
    expect(invokeCommand).toHaveBeenCalledWith("laya_server_start", { variant: "qwen" });
  });
});
