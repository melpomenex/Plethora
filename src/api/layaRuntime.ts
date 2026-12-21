import { invokeCommand, isTauri } from "../lib/tauri";

export const LAYA_VEGA_BASE_URL = "http://127.0.0.1:8001";

export const QWEN_RERANK_BASE_URL = "http://127.0.0.1:8002";

export type LayaServerVariant = "classic" | "vega" | "qwen";

export interface LayaServerStatus {
  variant?: LayaServerVariant;
  device?: "gpu" | "cpu" | null;
  phase: "stopped" | "preparing-model" | "installing-runtime" | "starting" | "running" | "error";
  running: boolean;
  managed: boolean;
  endpoint: string;
  detail: string | null;
}

const stopped: LayaServerStatus = {
  phase: "stopped",
  running: false,
  managed: false,
  endpoint: "http://127.0.0.1:8000",
  detail: null,
};

export function getLayaServerStatus(variant?: LayaServerVariant): Promise<LayaServerStatus> {
  if (!isTauri()) return Promise.resolve(stopped);
  return invokeCommand<LayaServerStatus>("laya_server_status", variant && variant !== "classic" ? { variant } : undefined);
}

export function startLayaServer(variant?: LayaServerVariant): Promise<LayaServerStatus> {
  if (!isTauri()) return Promise.reject(new Error("The local Laya server requires the desktop app."));
  return invokeCommand<LayaServerStatus>("laya_server_start", variant && variant !== "classic" ? { variant } : undefined);
}

export function stopLayaServer(variant?: LayaServerVariant): Promise<LayaServerStatus> {
  if (!isTauri()) return Promise.reject(new Error("The local Laya server requires the desktop app."));
  return invokeCommand<LayaServerStatus>("laya_server_stop", variant && variant !== "classic" ? { variant } : undefined);
}

/** Vega context must never go to an unmanaged listener on the fixed port. */
export function isManagedVegaReady(status: LayaServerStatus | null | undefined): boolean {
  return status?.running === true && status.managed === true && status.phase === "running" &&
    status.variant === "vega" && status.endpoint === LAYA_VEGA_BASE_URL;
}

/** Do not send document context to an unmanaged listener. */
export function isManagedQwenReady(status: LayaServerStatus | null | undefined): boolean {
  return status?.running === true && status.managed === true && status.phase === "running" &&
    status.variant === "qwen" && status.endpoint === QWEN_RERANK_BASE_URL &&
    (status.device === "gpu" || status.device === "cpu");
}

/** The classic startup preference does not start Queue-only managed models. */
export function shouldAutoStartClassicLaya(daqe: {
  autoStartLaya?: boolean;
  decisionModelProviderId?: string | null;
} | null | undefined): boolean {
  return daqe?.autoStartLaya === true && daqe.decisionModelProviderId !== "laya-vega" &&
    daqe.decisionModelProviderId !== "qwen-rerank";
}
