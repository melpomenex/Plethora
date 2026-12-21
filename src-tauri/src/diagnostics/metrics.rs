//! Bounded runtime performance metrics collector using sysinfo.

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::Mutex;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};

pub const METRICS_RING_CAP: usize = 3600; // 1 hour at 1s or 5 hours at 5s

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum MetricValue<T> {
    Available { value: T },
    Unavailable { reason: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimeMetricSample {
    pub timestamp: String,
    pub monotonic_ms: u64,
    pub process_cpu_percent: f32,
    pub process_rss_bytes: u64,
    pub process_rss_delta_bytes: i64,
    pub thread_count: MetricValue<usize>,
    pub child_process_count: usize,
    pub child_webview_cpu_percent: MetricValue<f32>,
    pub system_cpu_percent: f32,
    pub system_memory_used_bytes: u64,
    pub system_memory_total_bytes: u64,
    pub gpu_utilization_percent: MetricValue<f32>,
    pub gpu_memory_used_bytes: MetricValue<u64>,
    pub frontend_lag_ms: u64,
    pub backend_lag_ms: u64,
    pub active_tasks: usize,
    pub queued_tasks: usize,
    pub pending_ipc: usize,
    pub avg_ipc_latency_ms: f64,
    pub avg_db_latency_ms: f64,
    pub diagnostic_storage_bytes: u64,
}

pub struct RuntimeMetricsCollector {
    sys: Mutex<System>,
    ring: Mutex<VecDeque<RuntimeMetricSample>>,
    baseline_rss: Mutex<Option<u64>>,
    pid: Pid,
}

impl RuntimeMetricsCollector {
    pub fn new() -> Self {
        let mut sys = System::new();
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let pid = Pid::from_u32(std::process::id());
        Self {
            sys: Mutex::new(sys),
            ring: Mutex::new(VecDeque::with_capacity(METRICS_RING_CAP)),
            baseline_rss: Mutex::new(None),
            pid,
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn sample(
        &self,
        monotonic_ms: u64,
        frontend_lag_ms: u64,
        backend_lag_ms: u64,
        active_tasks: usize,
        queued_tasks: usize,
        pending_ipc: usize,
        avg_ipc_latency_ms: f64,
        avg_db_latency_ms: f64,
        diagnostic_storage_bytes: u64,
        gpu_util: MetricValue<f32>,
        gpu_mem: MetricValue<u64>,
    ) -> RuntimeMetricSample {
        let mut sys = self.sys.lock().unwrap_or_else(|e| e.into_inner());
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_cpu().with_memory(),
        );

        let (proc_cpu, rss) = sys
            .process(self.pid)
            .map(|p| (p.cpu_usage(), p.memory()))
            .unwrap_or((0.0, 0));

        let mut base_guard = self.baseline_rss.lock().unwrap_or_else(|e| e.into_inner());
        let base = *base_guard.get_or_insert(rss);
        let rss_delta = rss as i64 - base as i64;

        let mut child_count = 0usize;
        let mut child_cpu = 0.0f32;
        for proc_ in sys.processes().values() {
            if proc_.parent() == Some(self.pid) {
                child_count += 1;
                child_cpu += proc_.cpu_usage();
            }
        }

        let child_webview_cpu_percent = if cfg!(any(target_os = "android", target_os = "ios")) {
            MetricValue::Unavailable {
                reason: "platform_sandbox_unsupported".to_string(),
            }
        } else {
            MetricValue::Available { value: child_cpu }
        };

        let thread_count = read_linux_thread_count()
            .map(|v| MetricValue::Available { value: v })
            .unwrap_or_else(|| MetricValue::Unavailable {
                reason: "not_exposed_on_platform".to_string(),
            });

        let sample = RuntimeMetricSample {
            timestamp: chrono::Utc::now().to_rfc3339(),
            monotonic_ms,
            process_cpu_percent: proc_cpu,
            process_rss_bytes: rss,
            process_rss_delta_bytes: rss_delta,
            thread_count,
            child_process_count: child_count,
            child_webview_cpu_percent,
            system_cpu_percent: sys.global_cpu_usage(),
            system_memory_used_bytes: sys.used_memory(),
            system_memory_total_bytes: sys.total_memory(),
            gpu_utilization_percent: gpu_util,
            gpu_memory_used_bytes: gpu_mem,
            frontend_lag_ms,
            backend_lag_ms,
            active_tasks,
            queued_tasks,
            pending_ipc,
            avg_ipc_latency_ms,
            avg_db_latency_ms,
            diagnostic_storage_bytes,
        };

        if let Ok(mut ring) = self.ring.lock() {
            if ring.len() >= METRICS_RING_CAP {
                ring.pop_front();
            }
            ring.push_back(sample.clone());
        }

        sample
    }

    pub fn history(
        &self,
        max_age_ms: Option<u64>,
        current_monotonic_ms: u64,
    ) -> Vec<RuntimeMetricSample> {
        let Ok(ring) = self.ring.lock() else {
            return Vec::new();
        };
        match max_age_ms {
            Some(age) => {
                let cutoff = current_monotonic_ms.saturating_sub(age);
                ring.iter()
                    .filter(|s| s.monotonic_ms >= cutoff)
                    .cloned()
                    .collect()
            }
            None => ring.iter().cloned().collect(),
        }
    }

    pub fn latest(&self) -> Option<RuntimeMetricSample> {
        self.ring.lock().ok().and_then(|r| r.back().cloned())
    }
}

fn read_linux_thread_count() -> Option<usize> {
    #[cfg(target_os = "linux")]
    {
        let status = std::fs::read_to_string("/proc/self/status").ok()?;
        for line in status.lines() {
            if let Some(rest) = line.strip_prefix("Threads:") {
                return rest.trim().parse::<usize>().ok();
            }
        }
        None
    }
    #[cfg(not(target_os = "linux"))]
    {
        None
    }
}
