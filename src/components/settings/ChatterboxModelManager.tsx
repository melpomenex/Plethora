/**
 * ChatterboxModelManager — one-click local runtime provisioning, model variant
 * selector (Chatterbox Nano 110M & Chatterbox Turbo), hardware backend badge,
 * live install progress, cancellation, repair, and uninstall controls.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isTauri } from "../../lib/tauri";
import {
  ArrowCounterClockwise,
  Check,
  CircleNotch,
  Download,
  Play,
  Sparkle,
  Stop,
  Trash,
  WarningCircle,
  Wrench,
} from "@phosphor-icons/react";
import type {
  ChatterboxRuntimeStatus,
  ChatterboxVariantId,
} from "../../api/tts/providers/chatterbox";
import { Switch } from "../common/Switch";

export type ChatterboxStatus = ChatterboxRuntimeStatus;

interface InstallProgressPayload {
  phase: string;
  variant: ChatterboxVariantId;
  bytesDownloaded: number;
  totalBytes: number;
  percentage: number | null;
  message: string;
}

interface InstallFinishedPayload {
  success: boolean;
  cancelled: boolean;
  variant: ChatterboxVariantId;
  reason: string | null;
  message: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return mb < 1024 ? `${mb.toFixed(0)} MB` : `${(mb / 1024).toFixed(1)} GB`;
}

export interface ChatterboxModelManagerProps {
  /** Currently configured model variant (`chatterbox-nano` | `chatterbox-turbo`). */
  selectedVariant?: ChatterboxVariantId;
  /** Called when the user switches model variant or finishes one-click enable. */
  onVariantChange?: (variant: ChatterboxVariantId) => void;
  /** Whether the daemon auto-starts on synthesis requests. */
  autoStart?: boolean;
  onAutoStartChange?: (enabled: boolean) => void;
  /** Called after one-click Install & Enable succeeds so the parent activates Chatterbox. */
  onActivated?: (variant: ChatterboxVariantId) => void;
}

export function ChatterboxModelManager({
  selectedVariant,
  onVariantChange,
  autoStart = true,
  onAutoStartChange,
  onActivated,
}: ChatterboxModelManagerProps = {}) {
  const [status, setStatus] = useState<ChatterboxRuntimeStatus | null>(null);
  const [localVariant, setLocalVariant] = useState<ChatterboxVariantId>(
    selectedVariant ?? "chatterbox-nano",
  );
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<InstallProgressPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState<
    ChatterboxVariantId | "all" | null
  >(null);
  const pendingEnableRef = useRef(false);

  const activeVariant: ChatterboxVariantId =
    selectedVariant ?? status?.selectedVariant ?? localVariant;

  const fetchStatus = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const res = await invoke<ChatterboxRuntimeStatus>("chatterbox_status");
      setStatus(res);
      if (!selectedVariant && res.selectedVariant) {
        setLocalVariant(res.selectedVariant);
      }
      if (!res.downloadInProgress) {
        setProgress(null);
      }
    } catch (e) {
      console.warn("Failed fetching chatterbox status:", e);
    }
  }, [selectedVariant]);

  useEffect(() => {
    void fetchStatus();
    const interval = setInterval(() => void fetchStatus(), 4000);

    let disposed = false;
    const unlisteners: Array<() => void> = [];
    const register = (sub: Promise<() => void>) => {
      void sub
        .then((un) => {
          if (disposed) un();
          else unlisteners.push(un);
        })
        .catch(() => {
          /* event channel unavailable in unit tests */
        });
    };

    if (isTauri()) {
      register(
        listen<InstallProgressPayload>("chatterbox://install-progress", (evt) => {
          if (!disposed) setProgress(evt.payload);
        }),
      );
      register(
        listen<InstallFinishedPayload>("chatterbox://install-finished", (evt) => {
          if (disposed) return;
          setProgress(null);
          const payload = evt.payload;
          if (!payload.success && !payload.cancelled) {
            setErrorMsg(payload.message || "Chatterbox installation failed.");
            pendingEnableRef.current = false;
          } else if (payload.success) {
            setErrorMsg(null);
            if (pendingEnableRef.current) {
              pendingEnableRef.current = false;
              void invoke<ChatterboxRuntimeStatus>("chatterbox_start")
                .then((started) => {
                  if (!disposed) {
                    setStatus(started);
                    onActivated?.(payload.variant);
                  }
                })
                .catch((err) => {
                  if (!disposed) {
                    setErrorMsg(err instanceof Error ? err.message : String(err));
                  }
                });
            }
          }
          void fetchStatus();
        }),
      );
    }

    return () => {
      disposed = true;
      clearInterval(interval);
      for (const un of unlisteners) un();
    };
  }, [fetchStatus, onActivated]);

  const handleSelectVariant = async (variant: ChatterboxVariantId) => {
    setLocalVariant(variant);
    setErrorMsg(null);
    onVariantChange?.(variant);
    if (!isTauri()) return;
    try {
      const updated = await invoke<ChatterboxRuntimeStatus>("chatterbox_set_variant", {
        variant,
      });
      setStatus(updated);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const handleOneClickInstallAndEnable = async () => {
    setErrorMsg(null);
    setLoading(true);
    pendingEnableRef.current = true;
    try {
      const variantInfo = status?.installedVariants?.find((v) => v.id === activeVariant);
      if (status?.runtimeReady && variantInfo?.ready) {
        const started = await invoke<ChatterboxRuntimeStatus>("chatterbox_start");
        setStatus(started);
        pendingEnableRef.current = false;
        onActivated?.(activeVariant);
        return;
      }
      await invoke("chatterbox_install", { variant: activeVariant });
      setProgress({
        phase: "preflight",
        variant: activeVariant,
        bytesDownloaded: 0,
        totalBytes: variantInfo?.estimatedBytes ?? 0,
        percentage: null,
        message: `Preparing ${activeVariant}...`,
      });
    } catch (e) {
      pendingEnableRef.current = false;
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    pendingEnableRef.current = false;
    try {
      await invoke("chatterbox_cancel_download");
      setProgress(null);
      void fetchStatus();
    } catch (e) {
      console.warn("Cancel install error:", e);
    }
  };

  const handleStart = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await invoke<ChatterboxRuntimeStatus>("chatterbox_start");
      setStatus(res);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await invoke<ChatterboxRuntimeStatus>("chatterbox_stop");
      setStatus(res);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleRestart = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await invoke("chatterbox_stop");
      const res = await invoke<ChatterboxRuntimeStatus>("chatterbox_start");
      setStatus(res);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleRepair = async () => {
    setErrorMsg(null);
    pendingEnableRef.current = true;
    try {
      await invoke("chatterbox_repair", { variant: activeVariant });
      setProgress({
        phase: "repair",
        variant: activeVariant,
        bytesDownloaded: 0,
        totalBytes: 0,
        percentage: null,
        message: `Repairing ${activeVariant}...`,
      });
    } catch (e) {
      pendingEnableRef.current = false;
      setErrorMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const handleConfirmRemove = async () => {
    const target = confirmRemoveTarget;
    setConfirmRemoveTarget(null);
    if (!target) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await invoke<ChatterboxRuntimeStatus>("chatterbox_uninstall", {
        variant: target === "all" ? null : target,
      });
      setStatus(res);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  if (!isTauri()) {
    return (
      <div className="rounded-lg border border-border bg-card/50 p-4 text-sm text-muted-foreground">
        One-click local Chatterbox TTS setup is available on Plethora Desktop. On Web/PWA or mobile,
        choose <span className="font-medium text-foreground">OpenAI-compatible</span> to connect to
        an external server, or select another TTS provider.
      </div>
    );
  }

  const variants = status?.installedVariants ?? [
    {
      id: "chatterbox-nano" as const,
      label: "Chatterbox Nano (110M)",
      description: "Lightweight single-step model optimized for CPU and low-VRAM hosts.",
      hfRepo: "ResembleAI/chatterbox-nano",
      ready: false,
      diskUsageBytes: 0,
      estimatedBytes: 650_000_000,
      recommended: true,
    },
    {
      id: "chatterbox-turbo" as const,
      label: "Chatterbox Turbo",
      description: "Full expressive model designed for CUDA, Metal (MPS), or ROCm GPUs.",
      hfRepo: "ResembleAI/chatterbox-turbo",
      ready: false,
      diskUsageBytes: 0,
      estimatedBytes: 2_200_000_000,
      recommended: false,
    },
  ];

  const activeVariantInfo = variants.find((v) => v.id === activeVariant) ?? variants[0];
  const isBusyInstalling = Boolean(progress || status?.downloadInProgress);
  const isSelectedReady = Boolean(status?.runtimeReady && activeVariantInfo.ready);

  return (
    <div
      data-settings-search-target="tts.chatterboxSetup"
      className="space-y-4 rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-medium text-foreground">Chatterbox Local TTS</h4>
          <p className="text-xs text-muted-foreground">
            One-click local neural speech with zero-shot voice cloning — no terminal setup required.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status?.running ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {status.modelLoaded ? "Running" : "Loading model…"}
              {status.port ? ` (:${status.port})` : ""}
            </span>
          ) : isSelectedReady ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-400">
              Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              Not installed
            </span>
          )}
          {status?.backend && (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-mono font-medium uppercase ${
                status.backend.toLowerCase() !== "cpu"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                  : "border-border bg-muted/50 text-muted-foreground"
              }`}
              title={
                status.backend.toLowerCase() !== "cpu"
                  ? `Hardware acceleration active (${status.backend.toUpperCase()})`
                  : "Running on CPU"
              }
            >
              {status.backend.toLowerCase() !== "cpu" ? `GPU: ${status.backend}` : "CPU"}
            </span>
          )}
        </div>
      </div>

      {status?.lowMemoryAdvisory && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <Sparkle size={15} className="mt-0.5 shrink-0 text-amber-400" />
          <span>{status.lowMemoryAdvisory}</span>
        </div>
      )}

      {(errorMsg || status?.error) && (
        <div className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
          <WarningCircle size={16} className="mt-0.5 shrink-0" />
          <span>{errorMsg || status?.error}</span>
        </div>
      )}

      {/* Model Variant Selector */}
      <div data-settings-search-target="tts.chatterboxVariant" className="space-y-2">
        <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Model Variant
        </span>
        <div className="grid gap-3 md:grid-cols-2">
          {variants.map((variant) => {
            const selected = variant.id === activeVariant;
            return (
              <div
                key={variant.id}
                role="radio"
                aria-checked={selected}
                tabIndex={0}
                onClick={() => void handleSelectVariant(variant.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void handleSelectVariant(variant.id);
                  }
                }}
                className={`cursor-pointer rounded-lg border p-3 transition-colors ${
                  selected
                    ? "border-primary bg-primary/5"
                    : "border-border bg-background/40 hover:border-border/80 hover:bg-muted/30"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{variant.label}</span>
                  <div className="flex items-center gap-1.5">
                    {variant.recommended && (
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                        Recommended
                      </span>
                    )}
                    {variant.ready ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-500">
                        <Check size={13} /> Installed
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        ~{formatBytes(variant.estimatedBytes)}
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{variant.description}</p>
                {variant.ready && variant.diskUsageBytes > 0 && (
                  <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{formatBytes(variant.diskUsageBytes)} on disk</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmRemoveTarget(variant.id);
                      }}
                      className="text-destructive hover:underline"
                    >
                      Remove weights
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Progress */}
      {isBusyInstalling && (
        <div className="space-y-2 rounded-lg border border-border/60 bg-background/50 p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <CircleNotch size={14} className="animate-spin text-primary" />
              {progress?.message || "Installing Chatterbox runtime and model weights…"}
            </span>
            <button
              type="button"
              onClick={() => void handleCancel()}
              className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
            >
              Cancel
            </button>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            {progress?.percentage != null ? (
              <div
                className="h-1.5 bg-primary transition-all duration-200"
                style={{ width: `${Math.max(4, Math.min(100, progress.percentage))}%` }}
              />
            ) : (
              <div className="h-1.5 w-1/3 animate-pulse rounded-full bg-primary" />
            )}
          </div>
        </div>
      )}

      {/* Auto-start toggle */}
      <div
        data-settings-search-target="tts.chatterboxAutoStart"
        className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/40 px-3 py-2.5"
      >
        <div>
          <span className="block text-sm font-medium text-foreground">
            Auto-start daemon when needed
          </span>
          <span className="text-xs text-muted-foreground">
            Automatically launches Chatterbox in the background when you play speech.
          </span>
        </div>
        <Switch
          checked={autoStart}
          onChange={(checked) => onAutoStartChange?.(checked)}
          aria-label="Auto-start Chatterbox daemon"
        />
      </div>

      {/* Confirm Removal Inline Banner */}
      {confirmRemoveTarget && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs">
          <span className="text-foreground">
            {confirmRemoveTarget === "all"
              ? "Remove the shared Chatterbox runtime and all downloaded model weights?"
              : `Remove downloaded weights for ${confirmRemoveTarget}? The shared runtime stays installed.`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleConfirmRemove()}
              className="rounded-md bg-destructive px-2.5 py-1 font-medium text-destructive-foreground"
            >
              Confirm Remove
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemoveTarget(null)}
              className="rounded-md border border-border px-2.5 py-1"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Primary One-Click Action & Lifecycle Controls */}
      <div
        data-settings-search-target="tts.chatterboxLifecycle"
        className="flex flex-wrap items-center justify-between gap-3 pt-1"
      >
        <div className="text-xs text-muted-foreground">
          {status?.diskUsageBytes ? `Disk usage: ${formatBytes(status.diskUsageBytes)}` : "Shared runtime reused across Nano & Turbo"}
          {status?.baseUrl ? ` · ${status.baseUrl}/v1` : ""}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isSelectedReady && !isBusyInstalling && (
            <button
              type="button"
              onClick={() => void handleOneClickInstallAndEnable()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {loading ? <CircleNotch size={14} className="animate-spin" /> : <Download size={14} />}
              Install &amp; Enable {activeVariant === "chatterbox-nano" ? "Nano" : "Turbo"}
            </button>
          )}

          {isSelectedReady && !status?.running && (
            <button
              type="button"
              onClick={() => void handleStart()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              {loading ? <CircleNotch size={14} className="animate-spin" /> : <Play size={14} />}
              Start
            </button>
          )}

          {status?.running && (
            <>
              <button
                type="button"
                onClick={() => void handleRestart()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
              >
                <ArrowCounterClockwise size={14} /> Restart
              </button>
              <button
                type="button"
                onClick={() => void handleStop()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
              >
                <Stop size={14} /> Stop
              </button>
            </>
          )}

          {isSelectedReady && !isBusyInstalling && (
            <button
              type="button"
              onClick={() => void handleRepair()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs hover:bg-muted"
              title="Re-verify and repair runtime and model files"
            >
              <Wrench size={14} /> Repair
            </button>
          )}

          {(status?.runtimeReady || (status?.diskUsageBytes ?? 0) > 0) && !isBusyInstalling && (
            <button
              type="button"
              onClick={() => setConfirmRemoveTarget("all")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/30 px-2.5 py-1.5 text-xs text-destructive hover:bg-destructive/10"
            >
              <Trash size={14} /> Remove All
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
