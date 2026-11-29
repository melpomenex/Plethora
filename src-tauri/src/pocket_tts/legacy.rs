//! Compatibility discovery for existing Pocket TTS installations.

use super::{current_target_triple, executable_name, PocketTTSSource};
use anyhow::Result;
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct ExecutableCandidate {
    pub path: PathBuf,
    pub source: PocketTTSSource,
}

fn venv_bin_dir(venv_dir: &Path) -> PathBuf {
    if cfg!(target_os = "windows") {
        venv_dir.join("Scripts")
    } else {
        venv_dir.join("bin")
    }
}

/// The `pocket-tts` console script inside a provisioned venv.
pub(super) fn provisioned_executable(venv_dir: &Path) -> PathBuf {
    venv_bin_dir(venv_dir).join(executable_name())
}

/// `<app data>/pocket-tts/<triple>/.venv` — the runtime this app owns.
pub(super) fn pocket_tts_venv_dir(app: &AppHandle) -> Result<PathBuf> {
    Ok(super::root(app)?
        .join(current_target_triple())
        .join(".venv"))
}

/// Base directories a *bundled* runtime could be unpacked into. Mirrors
/// `notebooklm_runtime_base_candidates` (`notebooklm.rs:2855`): resource dir
/// first (AppImage resolves resources relatively, so it has to lead), then the
/// dev-relative locations that make `tauri dev` work.
pub(super) fn bundled_runtime_bases(app: &AppHandle) -> Vec<PathBuf> {
    let triple = current_target_triple();
    let mut bases: Vec<PathBuf> = Vec::new();
    if let Ok(resource_dir) = app.path().resource_dir() {
        bases.push(resource_dir.join("pocket-tts-runtime").join(triple));
        bases.push(
            resource_dir
                .join("bin")
                .join("pocket-tts-runtime")
                .join(triple),
        );
    }
    if cfg!(debug_assertions) {
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let bin = dir.join("bin");
        bases.push(bin.join("pocket-tts-runtime").join(triple));
    }
    bases
}

/// Dirs to search for a `pocket-tts` the *user* installed. The four named by
/// the design come first (so a predictable location wins over whatever
/// `PATH` happens to hold), then the ambient `PATH` entries.
pub(super) fn system_search_dirs() -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = Vec::new();
    if let Some(home) = dirs::home_dir() {
        dirs.push(home.join(".local").join("bin"));
    }
    for fixed in ["/usr/local/bin", "/usr/bin", "/bin"] {
        dirs.push(PathBuf::from(fixed));
    }
    if cfg!(target_os = "windows") {
        if let Some(local) = std::env::var_os("LOCALAPPDATA") {
            let programs = PathBuf::from(local).join("Programs").join("Python");
            dirs.push(programs.clone());
            dirs.push(programs.join("Scripts"));
        }
    }
    if let Some(path) = std::env::var_os("PATH") {
        dirs.extend(std::env::split_paths(&path));
    }
    dedupe_dirs(dirs)
}

fn dedupe_dirs(dirs: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut seen = BTreeSet::new();
    let mut out = Vec::new();
    for dir in dirs {
        if !dir.is_absolute() {
            continue;
        }
        if seen.insert(dir.clone()) {
            out.push(dir);
        }
    }
    out
}

/// The executable(s) a bundled runtime base can be launched through. A bundled
/// base holds a portable `python/` + `site-packages/`, not a console script,
/// so the launcher that knows how to drive it is the sibling
/// `pocket-tts-<triple>` wrapper written by `scripts/download-sidecars.js`.
/// A base that instead carries a venv-shaped `bin/pocket-tts` works too.
fn bundled_executables(base: &Path) -> Vec<PathBuf> {
    let triple = current_target_triple();
    let ext = if cfg!(target_os = "windows") {
        ".exe"
    } else {
        ""
    };
    let mut out: Vec<PathBuf> = Vec::new();
    // A venv-shaped console script inside the base is a real `pocket-tts`, so
    // it is tried first — that is the layout a provisioned runtime has, and
    // treating both tiers identically is the point.
    out.push(provisioned_executable(base));
    if let Some(parent) = base.parent() {
        if let Some(bin) = parent.parent() {
            let launcher = bin.join(format!("pocket-tts-{triple}{ext}"));
            if base.is_dir() {
                out.push(launcher);
            }
        }
    }
    out
}

/// Build the ordered candidate list. Pure, so the tier order is testable
/// without a `Tauri` app or a filesystem.
///
/// `invoked_dir` — the directory the running binary was launched from — is
/// skipped: a `pocket-tts` sitting next to the app binary is either the
/// stale copy we are trying to replace or a half-updated one, and resolving
/// back to it defeats the whole point of provisioning.
pub(super) fn pocket_tts_candidates(
    venv_dir: Option<PathBuf>,
    bundled_bases: Vec<PathBuf>,
    system_dirs: Vec<PathBuf>,
    invoked_dir: Option<PathBuf>,
) -> Vec<ExecutableCandidate> {
    let invoked = invoked_dir.map(|d| normalize_dir(&d));
    let mut out: Vec<ExecutableCandidate> = Vec::new();
    let mut seen: BTreeSet<PathBuf> = BTreeSet::new();

    let mut push = |path: PathBuf, source: PocketTTSSource, out: &mut Vec<_>| {
        let parent = path.parent().map(normalize_dir);
        if invoked.is_some() && parent.is_some() && parent == invoked {
            return;
        }
        if seen.insert(path.clone()) {
            out.push(ExecutableCandidate { path, source });
        }
    };

    if let Some(venv) = venv_dir {
        push(
            provisioned_executable(&venv),
            PocketTTSSource::Provisioned,
            &mut out,
        );
    }
    for base in bundled_bases {
        for path in bundled_executables(&base) {
            push(path, PocketTTSSource::Bundled, &mut out);
        }
    }
    for dir in system_dirs {
        push(
            dir.join(executable_name()),
            PocketTTSSource::System,
            &mut out,
        );
    }
    out
}

fn normalize_dir(dir: &Path) -> PathBuf {
    dir.canonicalize().unwrap_or_else(|_| dir.to_path_buf())
}

/// The directory the running binary lives in, if we can determine it.
pub(super) fn invoked_dir() -> Option<PathBuf> {
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
}

/// Full candidate list for this app, in tier order.
pub(super) fn pocket_tts_executable_candidates(app: &AppHandle) -> Vec<ExecutableCandidate> {
    let venv = pocket_tts_venv_dir(app).ok();
    pocket_tts_candidates(
        venv,
        bundled_runtime_bases(app),
        system_search_dirs(),
        invoked_dir(),
    )
}

/// Is `path` a file we could try to execute at all?
pub(super) fn is_executable_file(path: &Path) -> bool {
    let Ok(meta) = std::fs::metadata(path) else {
        return false;
    };
    if !meta.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        meta.permissions().mode() & 0o111 != 0
    }
    #[cfg(not(unix))]
    {
        true
    }
}

pub(super) fn candidates(app: &AppHandle) -> Vec<ExecutableCandidate> {
    let mut candidates = pocket_tts_executable_candidates(app);
    if let Some(path) = invoked_dir().map(|dir| dir.join(executable_name())) {
        if is_executable_file(&path) {
            let position = candidates
                .iter()
                .position(|candidate| candidate.source == PocketTTSSource::System)
                .unwrap_or(candidates.len());
            candidates.insert(
                position,
                ExecutableCandidate {
                    path,
                    source: PocketTTSSource::Bundled,
                },
            );
        }
    }
    candidates
}
