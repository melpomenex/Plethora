//! Release identity, verified downloads and extraction for the Kyutai CLI.

use anyhow::{anyhow, bail, ensure, Context, Result};
use flate2::read::GzDecoder;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio_util::sync::CancellationToken;

const MANIFEST: &str = include_str!("../../resources/pocket-tts/runtime.json");

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Release {
    pub schema_version: u32,
    pub release: String,
    pub executable_version: String,
    pub artifacts: Vec<Artifact>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Artifact {
    target: String,
    filename: String,
    url: String,
    sha256: String,
    bytes: u64,
    pub executable_sha256: String,
    executable_bytes: u64,
}

#[derive(Clone, Deserialize)]
pub(super) struct Asset {
    pub url: String,
    pub sha256: String,
    pub bytes: u64,
}

pub(super) static RELEASE: LazyLock<Release> =
    LazyLock::new(|| serde_json::from_str(MANIFEST).expect("valid Pocket TTS release manifest"));

pub(super) fn platform_artifact() -> Result<&'static Artifact> {
    let target = super::current_target_triple();
    let artifact = RELEASE
        .artifacts
        .iter()
        .find(|item| item.target == target)
        .ok_or_else(|| anyhow!("Pocket TTS has no native release for this platform."))?;
    #[cfg(target_arch = "x86_64")]
    {
        use std::is_x86_feature_detected as has;
        ensure!(
            has!("avx2")
                && has!("bmi1")
                && has!("bmi2")
                && has!("f16c")
                && has!("fma")
                && has!("lzcnt")
                && has!("movbe")
                && has!("popcnt")
                && has!("sse4.2"),
            "This CPU does not support the x86-64-v3 instructions required by Pocket TTS."
        );
    }
    Ok(artifact)
}

impl Artifact {
    fn directory_name(&self) -> &str {
        self.filename
            .trim_end_matches(".tar.gz")
            .trim_end_matches(".zip")
    }

    fn executable_name(&self) -> &'static str {
        if self.filename.ends_with(".zip") {
            "pocket-tts.exe"
        } else {
            "pocket-tts"
        }
    }

    pub(super) fn executable_path(&self, root: &Path) -> PathBuf {
        root.join("native")
            .join(format!(
                "{}-{}-{}",
                RELEASE.schema_version, RELEASE.release, self.executable_sha256
            ))
            .join(self.executable_name())
    }

    pub(super) fn disk_requirement(&self) -> u64 {
        self.bytes + self.executable_bytes
    }

    pub(super) async fn check_executable(
        &self,
        path: &Path,
        cancel: &CancellationToken,
    ) -> Result<()> {
        verify(path, self.executable_bytes, &self.executable_sha256, cancel)
            .await
            .context("Pocket TTS executable verification failed")
    }

    pub(super) async fn stage(
        &'static self,
        dir: &Path,
        cancel: &CancellationToken,
        progress: impl FnMut(u64, u64) + Send,
    ) -> Result<PathBuf> {
        let archive = dir.join(&self.filename);
        let asset = Asset {
            url: self.url.clone(),
            sha256: self.sha256.clone(),
            bytes: self.bytes,
        };
        download(&asset, &archive, cancel, progress)
            .await
            .context("Downloading the native Pocket TTS runtime")?;
        let stage = dir.join("runtime");
        std::fs::create_dir(&stage)?;
        let output = stage.join(self.executable_name());
        let task_output = output.clone();
        let task_cancel = cancel.clone();
        tokio::task::spawn_blocking(move || self.extract(&archive, &task_output, &task_cancel))
            .await??;
        self.check_executable(&output, cancel).await?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&output, std::fs::Permissions::from_mode(0o700))?;
        }
        Ok(output)
    }

    fn extract(&self, archive: &Path, output: &Path, cancel: &CancellationToken) -> Result<()> {
        let input = File::open(archive)?;
        let mut installed = false;
        let mut license = false;
        if self.filename.ends_with(".zip") {
            let mut zip = zip::ZipArchive::new(input)?;
            for i in 0..zip.len() {
                let mut entry = zip.by_index(i)?;
                let path = entry
                    .enclosed_name()
                    .context("Unsafe Pocket TTS zip member")?
                    .to_owned();
                let mode = entry.unix_mode().unwrap_or(0) & 0o170000;
                ensure!(
                    mode == 0 || mode == 0o100000 || (mode == 0o040000 && entry.is_dir()),
                    "Pocket TTS zip member is not a regular file or directory"
                );
                self.extract_member(
                    &path,
                    entry.is_dir(),
                    entry.size(),
                    &mut entry,
                    output,
                    &mut installed,
                    &mut license,
                    cancel,
                )?;
            }
        } else {
            let mut tar = tar::Archive::new(GzDecoder::new(input));
            for entry in tar.entries()? {
                let mut entry = entry?;
                let path = entry.path()?.into_owned();
                let kind = entry.header().entry_type();
                ensure!(
                    kind.is_file() || kind.is_dir(),
                    "Pocket TTS tar member is not a regular file or directory"
                );
                self.extract_member(
                    &path,
                    kind.is_dir(),
                    entry.size(),
                    &mut entry,
                    output,
                    &mut installed,
                    &mut license,
                    cancel,
                )?;
            }
        }
        ensure!(
            installed && license,
            "Pocket TTS archive is missing the executable or license"
        );
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    fn extract_member(
        &self,
        member: &Path,
        is_dir: bool,
        size: u64,
        mut source: impl Read,
        output: &Path,
        installed: &mut bool,
        license: &mut bool,
        cancel: &CancellationToken,
    ) -> Result<()> {
        check_cancel(cancel)?;
        let prefix = Path::new(self.directory_name());
        if is_dir && member == prefix {
            return Ok(());
        }
        if !is_dir && member == prefix.join("LICENSE") && !*license && size <= 16384 {
            *license = true;
            let mut dest = File::options()
                .write(true)
                .create_new(true)
                .open(output.with_file_name("LICENSE"))?;
            ensure!(
                io::copy(&mut source.take(16385), &mut dest)? == size,
                "Truncated Pocket TTS license"
            );
            return Ok(());
        }
        ensure!(
            !is_dir && !*installed && member == prefix.join(self.executable_name()),
            "Unexpected or duplicate Pocket TTS archive member"
        );
        ensure!(
            size == self.executable_bytes,
            "Unexpected Pocket TTS executable size"
        );
        let mut dest = File::options().write(true).create_new(true).open(output)?;
        let mut written = 0;
        let mut buffer = [0; 65536];
        while written < size {
            use std::io::Write;
            check_cancel(cancel)?;
            let n = source.read(&mut buffer)?;
            ensure!(
                n > 0 && written + n as u64 <= size,
                "Invalid Pocket TTS archive length"
            );
            dest.write_all(&buffer[..n])?;
            written += n as u64;
        }
        dest.sync_all()?;
        *installed = true;
        Ok(())
    }
}

pub(super) fn check_cancel(cancel: &CancellationToken) -> Result<()> {
    ensure!(!cancel.is_cancelled(), "Pocket TTS operation cancelled");
    Ok(())
}

pub(super) async fn verify(
    path: &Path,
    bytes: u64,
    sha256: &str,
    cancel: &CancellationToken,
) -> Result<()> {
    let info = tokio::fs::symlink_metadata(path).await?;
    ensure!(
        info.is_file() && info.len() == bytes,
        "Unexpected Pocket TTS file type or size"
    );
    ensure!(
        hash_file(path, cancel).await? == sha256,
        "Pocket TTS SHA-256 mismatch"
    );
    Ok(())
}

pub(super) async fn hash_file(path: &Path, cancel: &CancellationToken) -> Result<String> {
    let mut input = tokio::fs::File::open(path).await?;
    let mut hash = Sha256::new();
    let mut data = vec![0; 128 * 1024];
    loop {
        check_cancel(cancel)?;
        let count = input.read(&mut data).await?;
        if count == 0 {
            break;
        }
        hash.update(&data[..count]);
    }
    Ok(format!("{:x}", hash.finalize()))
}

pub(super) async fn download(
    asset: &Asset,
    destination: &Path,
    cancel: &CancellationToken,
    mut progress: impl FnMut(u64, u64),
) -> Result<()> {
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(45))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.url().scheme() == "https" && attempt.previous().len() < 6 {
                attempt.follow()
            } else {
                attempt.error("Pocket TTS download requires HTTPS and at most six redirects")
            }
        }))
        .build()?;
    ensure!(
        asset.url.starts_with("https://"),
        "Pocket TTS download requires HTTPS"
    );
    let mut response = tokio::select! {
        _ = cancel.cancelled() => bail!("Pocket TTS operation cancelled"),
        reply = client.get(&asset.url).send() => reply.context("Cannot connect to the Pocket TTS download host. Check your connection and retry.")?.error_for_status()?,
    };
    if let Some(size) = response.content_length() {
        ensure!(size == asset.bytes, "Unexpected Pocket TTS download size");
    }
    let file = tempfile::NamedTempFile::new_in(
        destination.parent().context("Missing download directory")?,
    )?;
    let mut output = tokio::fs::File::from_std(file.reopen()?);
    let mut received = 0;
    let mut digest = Sha256::new();
    progress(0, asset.bytes);
    loop {
        let chunk = tokio::select! {
            _ = cancel.cancelled() => bail!("Pocket TTS operation cancelled"),
            value = response.chunk() => value?,
        };
        let Some(chunk) = chunk else { break };
        received += chunk.len() as u64;
        ensure!(
            received <= asset.bytes,
            "Pocket TTS download exceeded its verified size"
        );
        digest.update(&chunk);
        output.write_all(&chunk).await?;
        progress(received, asset.bytes);
    }
    ensure!(
        received == asset.bytes && format!("{:x}", digest.finalize()) == asset.sha256,
        "Pocket TTS download failed its size or SHA-256 verification"
    );
    output.sync_all().await?;
    drop(output);
    check_cancel(cancel)?;
    file.persist(destination)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_identity_and_targets_are_independent() {
        assert_eq!(RELEASE.release, "v4.0.1");
        assert_eq!(RELEASE.executable_version, "3.3.0");
        assert_eq!(RELEASE.artifacts.len(), 5);
        for artifact in &RELEASE.artifacts {
            assert_ne!(artifact.sha256, artifact.executable_sha256);
            assert!(artifact.filename.contains(&artifact.target));
            assert!(artifact.url.contains(&RELEASE.release));
        }
    }

    #[tokio::test]
    async fn executable_verification_refuses_changed_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("pocket-tts");
        std::fs::write(&path, b"verified").unwrap();
        let cancel = CancellationToken::new();
        let digest = hash_file(&path, &cancel).await.unwrap();
        assert!(verify(&path, 8, &digest, &cancel).await.is_ok());
        std::fs::write(&path, b"modified").unwrap();
        assert!(verify(&path, 8, &digest, &cancel).await.is_err());
        cancel.cancel();
        assert!(hash_file(&path, &cancel).await.is_err());
    }

    #[test]
    fn extraction_rejects_traversal_and_duplicate_executables() {
        let artifact = &RELEASE.artifacts[0];
        let dir = tempfile::tempdir().unwrap();
        let output = dir.path().join("pocket-tts");
        let cancel = CancellationToken::new();
        let mut installed = false;
        let mut license = false;
        for member in ["../pocket-tts", "/pocket-tts", "somewhere/pocket-tts"] {
            assert!(artifact
                .extract_member(
                    Path::new(member),
                    false,
                    0,
                    &[][..],
                    &output,
                    &mut installed,
                    &mut license,
                    &cancel
                )
                .is_err());
        }
        installed = true;
        assert!(artifact
            .extract_member(
                &Path::new(artifact.directory_name()).join(artifact.executable_name()),
                false,
                0,
                &[][..],
                &output,
                &mut installed,
                &mut license,
                &cancel
            )
            .is_err());
        assert!(!output.exists());
    }
}
