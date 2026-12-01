import React, { useEffect, useMemo, useState } from "react";
import { Pulse, X } from "@phosphor-icons/react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getDiagnosticsOverview,
  getRuntimeMetrics,
  type DiagnosticsOverview,
  type RuntimeMetricSample,
} from "../../lib/diagnostics/client";

interface PerformanceDashboardModalProps {
  open: boolean;
  onClose: () => void;
}

type TimeRangeKey = "1m" | "5m" | "15m" | "session";

const RANGE_MS: Record<TimeRangeKey, number | undefined> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  session: undefined,
};

export const PerformanceDashboardModal: React.FC<PerformanceDashboardModalProps> = ({
  open,
  onClose,
}) => {
  const [range, setRange] = useState<TimeRangeKey>("5m");
  const [samples, setSamples] = useState<RuntimeMetricSample[]>([]);
  const [overview, setOverview] = useState<DiagnosticsOverview | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const poll = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      const [m, ov] = await Promise.all([
        getRuntimeMetrics(RANGE_MS[range]),
        getDiagnosticsOverview(),
      ]);
      if (active) {
        setSamples(m);
        setOverview(ov);
      }
    };
    void poll();
    const id = setInterval(() => void poll(), 2000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [open, range]);

  const chartData = useMemo(
    () =>
      samples.map((s) => ({
        time: s.timestamp.slice(11, 19),
        plethoraCpu: Number(s.process_cpu_percent.toFixed(1)),
        systemCpu: Number(s.system_cpu_percent.toFixed(1)),
        rssMb: Math.round(s.process_rss_bytes / (1024 * 1024)),
        frontendLag: s.frontend_lag_ms,
        backendLag: s.backend_lag_ms,
        ipcMs: Number(s.avg_ipc_latency_ms.toFixed(1)),
        dbMs: Number(s.avg_db_latency_ms.toFixed(1)),
      })),
    [samples],
  );

  if (!open) return null;

  const latest = samples[samples.length - 1];
  const gpuLabel =
    latest?.gpu_utilization_percent.status === "available"
      ? `${latest.gpu_utilization_percent.value.toFixed(1)}%`
      : `Unavailable (${latest?.gpu_utilization_percent.reason ?? "not_sampled"})`;
  const vramLabel =
    latest?.gpu_memory_used_bytes.status === "available"
      ? `${Math.round(latest.gpu_memory_used_bytes.value / (1024 * 1024))} MB`
      : `Unavailable (${latest?.gpu_memory_used_bytes.reason ?? "not_sampled"})`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Performance Dashboard">
      <div className="flex h-[85vh] w-full max-w-6xl flex-col rounded-xl border border-border bg-card text-card-foreground shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Pulse className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold">Runtime Performance Monitor</h2>
          </div>
          <div className="flex items-center gap-2">
            {(["1m", "5m", "15m", "session"] as TimeRangeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  range === key ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"
                }`}
              >
                {key === "session" ? "Session" : `Last ${key}`}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close performance dashboard"
              className="rounded p-1 hover:bg-muted ml-2"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-border bg-background p-3">
              <div className="text-muted-foreground">Plethora / System CPU</div>
              <div className="text-base font-semibold mt-1">
                {latest ? `${latest.process_cpu_percent.toFixed(1)}% / ${latest.system_cpu_percent.toFixed(1)}%` : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <div className="text-muted-foreground">Resident Memory (RSS)</div>
              <div className="text-base font-semibold mt-1">
                {latest ? `${Math.round(latest.process_rss_bytes / (1024 * 1024))} MB` : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <div className="text-muted-foreground">GPU / VRAM</div>
              <div className="text-xs font-medium mt-1">{gpuLabel}</div>
              <div className="text-[11px] text-muted-foreground">{vramLabel}</div>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <div className="text-muted-foreground">Active Tasks / Pending IPC</div>
              <div className="text-base font-semibold mt-1">
                {overview ? `${overview.active_tasks.length} tasks / ${overview.ipc.pending_count} IPC` : "—"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-lg border border-border bg-background p-3">
              <h3 className="text-xs font-semibold mb-2">CPU Utilization (%) — Plethora vs System</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="plethoraCpu" name="Plethora %" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} isAnimationActive={false} />
                    <Area type="monotone" dataKey="systemCpu" name="System %" stroke="#10b981" fill="#10b981" fillOpacity={0.1} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background p-3">
              <h3 className="text-xs font-semibold mb-2">Memory RSS (MB)</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="rssMb" name="RSS MB" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.2} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background p-3">
              <h3 className="text-xs font-semibold mb-2">Frontend & Backend Responsiveness Lag (ms)</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="frontendLag" name="Frontend lag (ms)" stroke="#f59e0b" dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="backendLag" name="Backend lag (ms)" stroke="#ef4444" dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background p-3">
              <h3 className="text-xs font-semibold mb-2">IPC & Database Average Latency (ms)</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="ipcMs" name="IPC avg (ms)" stroke="#06b6d4" dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="dbMs" name="DB avg (ms)" stroke="#ec4899" dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
