//! Bounded non-blocking diagnostic writer, ring buffer, rate limiter, and log rotation.

use crate::diagnostics::redaction::{redact_string, sanitize_metadata};
use crate::diagnostics::schema::{DiagnosticEvent, DiagnosticLevel, DiagnosticSubsystem};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::fs::{self, File, OpenOptions};
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};

pub const IN_MEMORY_EVENT_CAP: usize = 2000;
pub const WRITER_QUEUE_CAP: usize = 1024;
pub const SINGLE_LOG_FILE_CAP_BYTES: u64 = 10 * 1024 * 1024; // 10 MB per file, up to 50 MB total
pub const RATE_LIMIT_WINDOW_MS: u64 = 1000;
pub const RATE_LIMIT_BURST: u32 = 5;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageUsage {
    pub logs_bytes: u64,
    pub incidents_bytes: u64,
    pub sessions_bytes: u64,
    pub total_bytes: u64,
    pub dropped_events: u64,
    pub writer_errors: u64,
    pub writer_healthy: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct EventQuery {
    pub search: Option<String>,
    pub min_level: Option<DiagnosticLevel>,
    pub subsystem: Option<DiagnosticSubsystem>,
    pub session_id: Option<String>,
    pub correlation_id: Option<String>,
    pub since_timestamp: Option<String>,
    pub until_timestamp: Option<String>,
    pub offset: Option<usize>,
    pub limit: Option<usize>,
}

#[derive(Debug, Clone, Serialize)]
pub struct EventQueryResult {
    pub events: Vec<DiagnosticEvent>,
    pub total_matched: usize,
    pub has_more: bool,
}

#[derive(Debug, Clone, Hash, PartialEq, Eq)]
struct RateKey {
    subsystem: DiagnosticSubsystem,
    component: String,
    event: String,
    level: DiagnosticLevel,
}

struct RateEntry {
    window_start: Instant,
    count_in_window: u32,
    suppressed: u64,
}

pub struct DiagnosticWriter {
    logs_dir: PathBuf,
    ring: Arc<Mutex<VecDeque<DiagnosticEvent>>>,
    tx: mpsc::SyncSender<DiagnosticEvent>,
    rate_limiter: Mutex<HashMap<RateKey, RateEntry>>,
    dropped_events: Arc<AtomicU64>,
    writer_errors: Arc<AtomicU64>,
    max_log_bytes: Arc<AtomicU64>,
}

impl DiagnosticWriter {
    pub fn new(logs_dir: PathBuf, max_log_bytes: u64) -> Self {
        let _ = create_private_dir(&logs_dir);
        let ring = Arc::new(Mutex::new(VecDeque::with_capacity(IN_MEMORY_EVENT_CAP)));
        let (tx, rx) = mpsc::sync_channel::<DiagnosticEvent>(WRITER_QUEUE_CAP);
        let dropped_events = Arc::new(AtomicU64::new(0));
        let writer_errors = Arc::new(AtomicU64::new(0));
        let max_log_bytes = Arc::new(AtomicU64::new(max_log_bytes.max(1024 * 1024)));

        let dir_clone = logs_dir.clone();
        let err_clone = Arc::clone(&writer_errors);
        let cap_clone = Arc::clone(&max_log_bytes);
        let _ = std::thread::Builder::new()
            .name("plethora-diag-writer".to_string())
            .spawn(move || {
                writer_loop(dir_clone, rx, err_clone, cap_clone);
            });

        Self {
            logs_dir,
            ring,
            tx,
            rate_limiter: Mutex::new(HashMap::with_capacity(128)),
            dropped_events,
            writer_errors,
            max_log_bytes,
        }
    }

    pub fn set_max_log_bytes(&self, bytes: u64) {
        self.max_log_bytes.store(bytes.max(1024 * 1024), Ordering::Relaxed);
    }

    pub fn record(&self, mut event: DiagnosticEvent) {
        event.event = redact_string(&event.event);
        event.component = redact_string(&event.component);
        event.metadata = sanitize_metadata(&event.metadata);

        // Rate limit identical noisy events (never rate-limit Error unless extreme burst > 50/s).
        if let Ok(mut rl) = self.rate_limiter.lock() {
            if rl.len() > 512 {
                rl.clear();
            }
            let key = RateKey {
                subsystem: event.subsystem,
                component: event.component.clone(),
                event: event.event.clone(),
                level: event.level,
            };
            let now = Instant::now();
            let burst_cap = if event.level == DiagnosticLevel::Error {
                50
            } else {
                RATE_LIMIT_BURST
            };
            let entry = rl.entry(key).or_insert(RateEntry {
                window_start: now,
                count_in_window: 0,
                suppressed: 0,
            });
            if now.duration_since(entry.window_start) >= Duration::from_millis(RATE_LIMIT_WINDOW_MS)
            {
                if entry.suppressed > 0 {
                    event.suppressed_count = Some(entry.suppressed);
                }
                entry.window_start = now;
                entry.count_in_window = 1;
                entry.suppressed = 0;
            } else {
                entry.count_in_window += 1;
                if entry.count_in_window > burst_cap {
                    entry.suppressed += 1;
                    return;
                }
            }
        }

        // Push to bounded in-memory ring with priority preservation.
        if let Ok(mut ring) = self.ring.try_lock() {
            if ring.len() >= IN_MEMORY_EVENT_CAP {
                // Try evicting an older low-priority event first.
                if let Some(pos) = ring
                    .iter()
                    .position(|e| matches!(e.level, DiagnosticLevel::Trace | DiagnosticLevel::Debug))
                {
                    ring.remove(pos);
                } else {
                    ring.pop_front();
                }
            }
            ring.push_back(event.clone());
        }

        // Non-blocking send to background writer thread.
        if self.tx.try_send(event).is_err() {
            self.dropped_events.fetch_add(1, Ordering::Relaxed);
        }
    }

    pub fn recent_events(&self, limit: usize) -> Vec<DiagnosticEvent> {
        let Ok(ring) = self.ring.try_lock() else {
            return Vec::new();
        };
        let skip = ring.len().saturating_sub(limit);
        ring.iter().skip(skip).cloned().collect()
    }

    pub fn events_since_monotonic(&self, min_monotonic_ms: u64) -> Vec<DiagnosticEvent> {
        let Ok(ring) = self.ring.try_lock() else {
            return Vec::new();
        };
        ring.iter()
            .filter(|e| e.monotonic_ms >= min_monotonic_ms)
            .cloned()
            .collect()
    }

    pub fn query(&self, q: &EventQuery) -> EventQueryResult {
        let mut all = self.recent_events(IN_MEMORY_EVENT_CAP);
        // If searching older sessions or offset exceeds ring, also scan rotated log files.
        if q.session_id.is_some() || q.offset.unwrap_or(0) >= all.len() {
            let disk = self.read_disk_events(2000);
            if !disk.is_empty() {
                all = disk;
            }
        }

        let search_lower = q.search.as_deref().map(|s| s.to_ascii_lowercase());
        let mut filtered: Vec<DiagnosticEvent> = all
            .into_iter()
            .filter(|e| {
                if let Some(min_lvl) = q.min_level {
                    if !min_lvl.allows(e.level) {
                        return false;
                    }
                }
                if let Some(sub) = q.subsystem {
                    if e.subsystem != sub {
                        return false;
                    }
                }
                if let Some(ref sid) = q.session_id {
                    if &e.session_id != sid {
                        return false;
                    }
                }
                if let Some(ref cid) = q.correlation_id {
                    if e.correlation_id.as_deref() != Some(cid.as_str()) {
                        return false;
                    }
                }
                if let Some(ref since) = q.since_timestamp {
                    if &e.timestamp < since {
                        return false;
                    }
                }
                if let Some(ref until) = q.until_timestamp {
                    if &e.timestamp > until {
                        return false;
                    }
                }
                if let Some(ref needle) = search_lower {
                    let hay = format!(
                        "{} {} {} {}",
                        e.subsystem.as_str(),
                        e.component,
                        e.event,
                        serde_json::to_string(&e.metadata).unwrap_or_default()
                    )
                    .to_ascii_lowercase();
                    if !hay.contains(needle) {
                        return false;
                    }
                }
                true
            })
            .collect();

        // Newest first for UI pagination.
        filtered.reverse();
        let total_matched = filtered.len();
        let offset = q.offset.unwrap_or(0);
        let limit = q.limit.unwrap_or(100).min(500);
        let page: Vec<DiagnosticEvent> =
            filtered.into_iter().skip(offset).take(limit).collect();
        let has_more = offset + page.len() < total_matched;
        EventQueryResult {
            events: page,
            total_matched,
            has_more,
        }
    }

    pub fn read_disk_events(&self, max_events: usize) -> Vec<DiagnosticEvent> {
        let mut files = list_log_files(&self.logs_dir);
        files.sort();
        let mut out = Vec::new();
        for path in files {
            if let Ok(file) = File::open(path) {
                let reader = BufReader::new(file);
                for line in reader.lines().map_while(Result::ok) {
                    if let Ok(ev) = serde_json::from_str::<DiagnosticEvent>(&line) {
                        out.push(ev);
                        if out.len() > max_events {
                            out.remove(0);
                        }
                    }
                }
            }
        }
        out
    }

    pub fn enforce_retention(&self, retention_days: u32) {
        let cutoff = chrono::Utc::now() - chrono::Duration::days(retention_days as i64);
        for path in list_log_files(&self.logs_dir) {
            if path.file_name().and_then(|n| n.to_str()) == Some("application.jsonl") {
                continue;
            }
            if let Ok(meta) = fs::metadata(&path) {
                if let Ok(modified) = meta.modified() {
                    let modified_dt: chrono::DateTime<chrono::Utc> = modified.into();
                    if modified_dt < cutoff {
                        let _ = fs::remove_file(path);
                    }
                }
            }
        }
    }

    pub fn clear_logs(&self) {
        if let Ok(mut ring) = self.ring.lock() {
            ring.clear();
        }
        for path in list_log_files(&self.logs_dir) {
            let _ = fs::remove_file(path);
        }
    }

    pub fn logs_dir(&self) -> &Path {
        &self.logs_dir
    }

    pub fn dropped_events(&self) -> u64 {
        self.dropped_events.load(Ordering::Relaxed)
    }

    pub fn writer_errors(&self) -> u64 {
        self.writer_errors.load(Ordering::Relaxed)
    }

    pub fn logs_size_bytes(&self) -> u64 {
        dir_size_bytes(&self.logs_dir)
    }
}

fn writer_loop(
    logs_dir: PathBuf,
    rx: mpsc::Receiver<DiagnosticEvent>,
    writer_errors: Arc<AtomicU64>,
    max_log_bytes: Arc<AtomicU64>,
) {
    let active_path = logs_dir.join("application.jsonl");
    let mut current_file = open_append(&active_path).ok().map(BufWriter::new);
    let mut current_bytes = fs::metadata(&active_path).map(|m| m.len()).unwrap_or(0);
    let mut since_flush = 0usize;

    loop {
        match rx.recv_timeout(Duration::from_millis(500)) {
            Ok(ev) => {
                if current_file.is_none() {
                    current_file = open_append(&active_path).ok().map(BufWriter::new);
                }
                if let Some(ref mut writer) = current_file {
                    if let Ok(line) = serde_json::to_string(&ev) {
                        if writeln!(writer, "{line}").is_ok() {
                            current_bytes += line.len() as u64 + 1;
                            since_flush += 1;
                        } else {
                            writer_errors.fetch_add(1, Ordering::Relaxed);
                            current_file = None;
                        }
                    }
                } else {
                    writer_errors.fetch_add(1, Ordering::Relaxed);
                }

                if since_flush >= 16 {
                    if let Some(ref mut writer) = current_file {
                        let _ = writer.flush();
                    }
                    since_flush = 0;
                }

                if current_bytes >= SINGLE_LOG_FILE_CAP_BYTES {
                    if let Some(ref mut writer) = current_file {
                        let _ = writer.flush();
                    }
                    current_file = None;
                    rotate_logs(&logs_dir, max_log_bytes.load(Ordering::Relaxed));
                    current_bytes = 0;
                }
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if let Some(ref mut writer) = current_file {
                    if writer.flush().is_err() {
                        writer_errors.fetch_add(1, Ordering::Relaxed);
                        current_file = None;
                    }
                }
                since_flush = 0;
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => {
                if let Some(ref mut writer) = current_file {
                    let _ = writer.flush();
                }
                break;
            }
        }
    }
}

fn rotate_logs(logs_dir: &Path, max_log_bytes: u64) {
    let active = logs_dir.join("application.jsonl");
    if !active.exists() {
        return;
    }
    let ts = chrono::Utc::now().format("%Y%m%d-%H%M%S-%3f");
    let rotated = logs_dir.join(format!("application-{ts}.jsonl"));
    let _ = fs::rename(&active, rotated);

    // Enforce total log directory cap by deleting oldest rotated files.
    let mut total = dir_size_bytes(logs_dir);
    if total > max_log_bytes {
        let mut files = list_log_files(logs_dir);
        files.sort();
        for path in files {
            if total <= max_log_bytes {
                break;
            }
            if path.file_name().and_then(|n| n.to_str()) == Some("application.jsonl") {
                continue;
            }
            if let Ok(meta) = fs::metadata(&path) {
                let len = meta.len();
                if fs::remove_file(&path).is_ok() {
                    total = total.saturating_sub(len);
                }
            }
        }
    }
}

pub fn list_log_files(dir: &Path) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .filter_map(Result::ok)
        .map(|e| e.path())
        .filter(|p| p.extension().and_then(|e| e.to_str()) == Some("jsonl"))
        .collect()
}

pub fn dir_size_bytes(dir: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    entries
        .filter_map(Result::ok)
        .filter_map(|e| e.metadata().ok())
        .filter(|m| m.is_file())
        .map(|m| m.len())
        .sum()
}

pub fn create_private_dir(path: &Path) -> std::io::Result<()> {
    fs::create_dir_all(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o700));
    }
    Ok(())
}

fn open_append(path: &Path) -> std::io::Result<File> {
    let file = OpenOptions::new().create(true).append(true).open(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = file.set_permissions(fs::Permissions::from_mode(0o600));
    }
    Ok(file)
}
