//! App-owned voice profiles and model-specific embeddings.

use super::models::Model;
use super::native::{check_cancel, hash_file};
use super::{
    check_install_disk_space, root, run_cli, wav_info, PocketTTSInstallState, PROCESS_TIMEOUT,
};
use anyhow::{bail, ensure, Context, Result};
use base64::Engine;
use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_fs::FsExt;
use tokio_util::sync::CancellationToken;

const MAX_REFERENCE_BYTES: u64 = 32 * 1024 * 1024;
const MAX_EMBEDDING_BYTES: u64 = 128 * 1024 * 1024;

#[derive(Clone, Deserialize, Serialize)]
pub struct VoiceProfile {
    pub id: String,
    pub name: String,
    pub language: String,
    pub model: String,
    // Public catalog revision identifies the model this profile is available for.
    pub revision: String,
    pub profile_revision: String,
    weight_revision: String,
    source_sha256: String,
    embedding_format: u32,
    created_at: chrono::DateTime<chrono::Utc>,
}

fn profile_key(id: &str) -> Result<uuid::Uuid> {
    id.strip_prefix("custom:")
        .context("Expected a Pocket TTS custom voice ID")?
        .parse()
        .context("Invalid custom voice ID")
}

fn profile_dir(root: &Path, id: &str) -> Result<PathBuf> {
    Ok(root.join("voices").join(profile_key(id)?.to_string()))
}

pub(super) fn load(root: &Path, id: &str) -> Result<VoiceProfile> {
    let data = std::fs::read(profile_dir(root, id)?.join("profile.json"))
        .context("Pocket TTS custom voice is unavailable")?;
    let profile: VoiceProfile = serde_json::from_slice(&data)?;
    ensure!(
        profile.id == id && profile.embedding_format == 1,
        "Unsupported Pocket TTS voice profile"
    );
    Ok(profile)
}

fn clean_name(name: &str) -> Result<String> {
    let name = name.trim();
    ensure!(
        !name.is_empty() && name.chars().count() <= 80 && !name.chars().any(char::is_control),
        "Enter a voice name from 1 to 80 characters."
    );
    Ok(name.to_string())
}

fn selected_file(app: &AppHandle, path: &Path, ext: &str, max_size: u64) -> Result<PathBuf> {
    ensure!(
        path.is_absolute(),
        "Select a local file in the file picker."
    );
    let scope = app.fs_scope();
    let canonical = path
        .canonicalize()
        .context("The selected file could not be opened")?;
    ensure!(
        scope.is_allowed(&canonical) || scope.is_allowed(path),
        "Choose the file using the Plethora file picker first."
    );
    ensure!(
        canonical
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| extension.eq_ignore_ascii_case(ext)),
        "Expected a .{ext} file."
    );
    let info = std::fs::metadata(&canonical)?;
    ensure!(
        info.is_file() && info.len() <= max_size,
        "The selected file exceeds the supported size or is not a regular file."
    );
    Ok(canonical)
}

fn voice_reference(app: &AppHandle, path: &Path) -> Result<PathBuf> {
    let path = selected_file(app, path, "wav", MAX_REFERENCE_BYTES)?;
    validate_reference(&path)?;
    Ok(path)
}

fn validate_reference(path: &Path) -> Result<()> {
    let (_, length) = wav_info(path).context("Select a mono or stereo PCM WAV recording")?;
    ensure!(
        (0.5..=30.0).contains(&length),
        "Select a recording between 0.5 and 30 seconds."
    );
    Ok(())
}

fn cloning_path(root: &Path, model: &Model) -> PathBuf {
    root.join("cloning-weights")
        .join(&model.id)
        .join(&model.voice_cloning_weights.revision)
        .join("model.safetensors")
}

fn lfs_pointer_sha1(sha256: &str, bytes: u64) -> String {
    let pointer =
        format!("version https://git-lfs.github.com/spec/v1\noid sha256:{sha256}\nsize {bytes}\n");
    let mut digest = Sha1::new();
    digest.update(format!("blob {}\0", pointer.len()));
    digest.update(pointer);
    format!("{:x}", digest.finalize())
}

async fn verify_cloning_weights(
    path: &Path,
    model: &Model,
    cancel: &CancellationToken,
) -> Result<()> {
    let metadata = tokio::fs::symlink_metadata(path).await?;
    let expected = &model.voice_cloning_weights;
    ensure!(
        metadata.is_file() && metadata.len() == expected.bytes,
        "The cloning weights have the wrong size."
    );
    let digest = hash_file(path, cancel).await?;
    ensure!(
        lfs_pointer_sha1(&digest, expected.bytes) == expected.pointer_git_sha1,
        "The supplied cloning weights do not match Kyutai's pinned model revision."
    );
    Ok(())
}

async fn stage_cloning_weights(
    app: &AppHandle,
    root: &Path,
    model: &Model,
    from: Option<&Path>,
    cancel: &CancellationToken,
) -> Result<PathBuf> {
    let destination = cloning_path(root, model);
    if verify_cloning_weights(&destination, model, cancel)
        .await
        .is_ok()
    {
        return Ok(destination);
    }
    check_cancel(cancel)?;
    let source = if let Some(path) = from {
        selected_file(app, path, "safetensors", model.voice_cloning_weights.bytes)?
    } else {
        let cache = super::models::hf_snapshot_for_url(&model.voice_cloning_weights.url)
            .and_then(|path| path.canonicalize().ok());
        cache.context(
            "Accept Kyutai's terms and choose the authorized cloning weights for this model.",
        )?
    };
    verify_cloning_weights(&source, model, cancel).await?;
    check_install_disk_space(root, model.voice_cloning_weights.bytes)?;
    let dir = destination
        .parent()
        .context("Missing cloning model directory")?;
    std::fs::create_dir_all(dir)?;
    let staged = tempfile::NamedTempFile::new_in(dir)?;
    let copied = tokio::select! {
        _ = cancel.cancelled() => bail!("Pocket TTS operation cancelled"),
        result = tokio::fs::copy(&source, staged.path()) => result?,
    };
    ensure!(
        copied == model.voice_cloning_weights.bytes,
        "The cloning weights copy was incomplete."
    );
    verify_cloning_weights(staged.path(), model, cancel).await?;
    staged.as_file().sync_all()?;
    check_cancel(cancel)?;
    staged.persist(&destination)?;
    Ok(destination)
}

pub(super) async fn prepare_custom(
    root: &Path,
    model: &Model,
    profile: &VoiceProfile,
    cancel: &CancellationToken,
) -> Result<(String, PathBuf)> {
    ensure!(
        profile.model == model.id
            && profile.revision == model.revision
            && profile.weight_revision == model.voice_cloning_weights.revision,
        "This custom voice was created for a different Pocket TTS model or revision."
    );
    let weights = cloning_path(root, model);
    ensure!(
        tokio::fs::metadata(&weights)
            .await
            .is_ok_and(|meta| meta.is_file() && meta.len() == model.voice_cloning_weights.bytes),
        "The verified cloning weights are missing. Import the voice with the appropriate weights."
    );
    let path = profile_dir(root, &profile.id)?.join("voice.safetensors");
    let meta = tokio::fs::symlink_metadata(&path).await?;
    ensure!(
        meta.is_file() && meta.len() > 0 && meta.len() <= MAX_EMBEDDING_BYTES,
        "Invalid Pocket TTS voice embedding"
    );
    ensure!(
        hash_file(&path, cancel).await? == profile.profile_revision,
        "Pocket TTS voice embedding verification failed"
    );
    let config = model.local_config(&weights, &model.tokenizer_path(root))?;
    Ok((config, path))
}

#[tauri::command]
pub async fn pocket_tts_preview_voice(
    app_handle: AppHandle,
    path: PathBuf,
) -> std::result::Result<String, String> {
    let result: Result<String> = async {
        let path = voice_reference(&app_handle, &path)?;
        let data = tokio::fs::read(path).await?;
        ensure!(
            data.len() as u64 <= MAX_REFERENCE_BYTES,
            "The selected voice recording changed during preview."
        );
        Ok(format!(
            "data:audio/wav;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(data)
        ))
    }
    .await;
    result.map_err(|error| format!("{error:#}"))
}

#[tauri::command]
pub async fn pocket_tts_import_voice(
    app_handle: AppHandle,
    path: PathBuf,
    name: String,
    language: String,
    model: String,
    consent: bool,
    weights_path: Option<PathBuf>,
    request_id: Option<uuid::Uuid>,
) -> std::result::Result<VoiceProfile, String> {
    let result: Result<VoiceProfile> = async {
        ensure!(
            consent,
            "Confirm that you have permission to clone this voice."
        );
        let name = clean_name(&name)?;
        let model = super::models::model(Some(&model))?;
        ensure!(
            language == model.language,
            "Choose a model that matches the recording language."
        );
        let source = voice_reference(&app_handle, &path)?;
        let root = root(&app_handle)?;
        let state = app_handle.state::<PocketTTSInstallState>();
        let _queue = state
            .admission
            .try_acquire()
            .context("Pocket TTS is busy.")?;
        let cancel = state.shutdown.child_token();
        let id = request_id.unwrap_or_else(uuid::Uuid::new_v4);
        {
            let mut jobs = state.jobs.lock().unwrap_or_else(|error| error.into_inner());
            ensure!(!jobs.contains_key(&id), "Duplicate Pocket TTS request ID");
            jobs.insert(id, cancel.clone());
        }
        let _job = super::JobGuard { state: &state, id };
        let _assets = tokio::select! {
            _ = cancel.cancelled() => bail!("Pocket TTS operation cancelled"),
            lock = state.assets.write() => lock,
        };
        let artifact = super::native::platform_artifact()?;
        let executable = artifact.executable_path(&root);
        artifact
            .check_executable(&executable, &cancel)
            .await
            .context("Install the verified native runtime before importing a voice")?;
        model.prepare_tokenizer(&root, &cancel).await?;
        let weights =
            stage_cloning_weights(&app_handle, &root, model, weights_path.as_deref(), &cancel)
                .await?;

        let profiles = root.join("voices");
        std::fs::create_dir_all(&profiles)?;
        let stage = tempfile::Builder::new()
            .prefix(".import-")
            .tempdir_in(&profiles)?;
        let recording = stage.path().join("reference.wav");
        let original = tokio::fs::File::open(source).await?;
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let mut input = original.take(MAX_REFERENCE_BYTES + 1);
        let mut staged_wav = tokio::fs::File::create(&recording).await?;
        let bytes = tokio::select! {
            _ = cancel.cancelled() => bail!("Pocket TTS operation cancelled"),
            result = tokio::io::copy(&mut input, &mut staged_wav) => result?,
        };
        ensure!(
            bytes <= MAX_REFERENCE_BYTES,
            "The selected recording changed during import."
        );
        staged_wav.shutdown().await?;
        drop(staged_wav);
        validate_reference(&recording)?;

        let config = model.local_config(&weights, &model.tokenizer_path(&root))?;
        let config_path = stage.path().join("cloning.yaml");
        let embedding = stage.path().join("voice.safetensors");
        tokio::fs::write(&config_path, &config).await?;
        let args: Vec<OsString> = vec![
            "export-voice".into(),
            recording.as_os_str().into(),
            embedding.as_os_str().into(),
            "--quiet".into(),
            "--config".into(),
            config_path.as_os_str().into(),
        ];
        run_cli(&executable, &args, None, None, &cancel, PROCESS_TIMEOUT).await?;
        let size = tokio::fs::metadata(&embedding).await?.len();
        ensure!(
            size > 0 && size <= MAX_EMBEDDING_BYTES,
            "Pocket TTS returned an invalid voice embedding."
        );
        super::native_wav(
            &executable,
            &config,
            &embedding,
            model.preview_text(),
            stage.path(),
            super::Quantization::Standard,
            None,
            &cancel,
        )
        .await
        .context("The cloned voice could not synthesize a preview")?;

        let profile = VoiceProfile {
            id: format!("custom:{}", uuid::Uuid::new_v4()),
            name,
            language,
            model: model.id.clone(),
            revision: model.revision.clone(),
            profile_revision: hash_file(&embedding, &cancel).await?,
            weight_revision: model.voice_cloning_weights.revision.clone(),
            source_sha256: hash_file(&recording, &cancel).await?,
            embedding_format: 1,
            created_at: chrono::Utc::now(),
        };
        for name in ["cloning.yaml", "model.yaml", "speech.wav"] {
            tokio::fs::remove_file(stage.path().join(name)).await?;
        }
        write_profile(stage.path(), &profile)?;
        check_cancel(&cancel)?;
        std::fs::rename(stage.path(), profile_dir(&root, &profile.id)?)?;
        Ok(profile)
    }
    .await;
    result.map_err(|error| format!("{error:#}"))
}

fn write_profile(dir: &Path, profile: &VoiceProfile) -> Result<()> {
    use std::io::Write;
    let mut file = tempfile::NamedTempFile::new_in(dir)?;
    file.write_all(&serde_json::to_vec(profile)?)?;
    file.as_file().sync_all()?;
    file.persist(dir.join("profile.json"))?;
    Ok(())
}

#[tauri::command]
pub async fn pocket_tts_list_voices(
    app_handle: AppHandle,
) -> std::result::Result<Vec<VoiceProfile>, String> {
    let root = root(&app_handle).map_err(|error| error.to_string())?;
    let mut profiles = Vec::new();
    for entry in std::fs::read_dir(root.join("voices"))
        .into_iter()
        .flatten()
        .flatten()
    {
        if let Ok(id) = uuid::Uuid::parse_str(&entry.file_name().to_string_lossy()) {
            if let Ok(profile) = load(&root, &format!("custom:{id}")) {
                profiles.push(profile);
            }
        }
    }
    profiles.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(profiles)
}

#[tauri::command]
pub async fn pocket_tts_rename_voice(
    app_handle: AppHandle,
    id: String,
    name: String,
) -> std::result::Result<(), String> {
    let result: Result<()> = async {
        let root = root(&app_handle)?;
        let state = app_handle.state::<PocketTTSInstallState>();
        let _assets = state.assets.write().await;
        let mut profile = load(&root, &id)?;
        profile.name = clean_name(&name)?;
        write_profile(&profile_dir(&root, &id)?, &profile)
    }
    .await;
    result.map_err(|error| format!("{error:#}"))
}

#[tauri::command]
pub async fn pocket_tts_delete_voice(
    app_handle: AppHandle,
    id: String,
) -> std::result::Result<(), String> {
    let path = root(&app_handle)
        .and_then(|root| profile_dir(&root, &id))
        .map_err(|error| error.to_string())?;
    super::remove_managed(&app_handle, &path).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_uuid_voice_identifiers_are_allowed() {
        assert!(profile_key("custom:../../somewhere").is_err());
        assert!(profile_key(&uuid::Uuid::new_v4().to_string()).is_err());
        assert!(profile_key(&format!("custom:{}", uuid::Uuid::new_v4())).is_ok());
    }

    #[test]
    fn pointer_identity_matches_git_blob_hash() {
        let hash = "a".repeat(64);
        assert_eq!(
            lfs_pointer_sha1(&hash, 4096),
            "c36f235bf7fc319c029cea416a59f1ff96ae39c7"
        );
    }
}

#[tauri::command]
pub async fn pocket_tts_export_embedding(
    app_handle: AppHandle,
    id: String,
    path: PathBuf,
) -> std::result::Result<(), String> {
    let result: Result<()> = async {
        use std::io::Write;
        ensure!(
            path.is_absolute() && app_handle.fs_scope().is_allowed(&path),
            "Choose an export target using the Plethora file picker first."
        );
        ensure!(
            path.extension()
                .is_some_and(|extension| extension == "pocketvoice"),
            "Choose a .pocketvoice filename."
        );
        let root = root(&app_handle)?;
        let state = app_handle.state::<PocketTTSInstallState>();
        let _assets = state.assets.read().await;
        let profile = load(&root, &id)?;
        let embedding = profile_dir(&root, &id)?.join("voice.safetensors");
        let meta = tokio::fs::symlink_metadata(&embedding).await?;
        ensure!(
            meta.is_file() && meta.len() > 0 && meta.len() <= MAX_EMBEDDING_BYTES,
            "Invalid Pocket TTS voice embedding"
        );
        ensure!(
            hash_file(&embedding, &state.shutdown).await? == profile.profile_revision,
            "Pocket TTS voice embedding verification failed"
        );
        let parent = path.parent().context("Missing voice export directory")?;
        let mut staged = tempfile::NamedTempFile::new_in(parent)?;
        {
            let mut zip = zip::ZipWriter::new(staged.as_file_mut());
            let store = zip::write::FileOptions::default()
                .compression_method(zip::CompressionMethod::Stored);
            zip.start_file("profile.json", store)?;
            zip.write_all(&serde_json::to_vec(&profile)?)?;
            zip.start_file("voice.safetensors", store)?;
            std::io::copy(&mut std::fs::File::open(embedding)?, &mut zip)?;
            zip.finish()?;
        }
        staged.as_file().sync_all()?;
        staged
            .persist_noclobber(path)
            .context("Could not save the voice profile to a new file")?;
        Ok(())
    }
    .await;
    result.map_err(|error| format!("{error:#}"))
}

fn extract_profile(source: &Path, embedding: &Path) -> Result<VoiceProfile> {
    use std::io::Read;
    let mut zip = zip::ZipArchive::new(std::fs::File::open(source)?)?;
    ensure!(zip.len() == 2, "Invalid Pocket TTS voice package");
    let profile = {
        let entry = zip.by_name("profile.json")?;
        ensure!(
            entry.size() <= 16 * 1024 && entry.is_file(),
            "Invalid Pocket TTS voice metadata"
        );
        let mut metadata = Vec::new();
        entry.take(16 * 1024 + 1).read_to_end(&mut metadata)?;
        ensure!(
            metadata.len() <= 16 * 1024,
            "Pocket TTS voice metadata is too large"
        );
        serde_json::from_slice::<VoiceProfile>(&metadata)?
    };
    let entry = zip.by_name("voice.safetensors")?;
    let expected = entry.size();
    ensure!(
        entry.is_file() && expected > 0 && expected <= MAX_EMBEDDING_BYTES,
        "Invalid Pocket TTS voice package embedding"
    );
    let mut output = std::fs::File::options()
        .write(true)
        .create_new(true)
        .open(embedding)?;
    let read = std::io::copy(&mut entry.take(MAX_EMBEDDING_BYTES + 1), &mut output)?;
    ensure!(
        read == expected,
        "The Pocket TTS voice package embedding has an invalid length"
    );
    output.sync_all()?;
    Ok(profile)
}

#[tauri::command]
pub async fn pocket_tts_import_embedding(
    app_handle: AppHandle,
    path: PathBuf,
    consent: bool,
    weights_path: Option<PathBuf>,
    request_id: Option<uuid::Uuid>,
) -> std::result::Result<VoiceProfile, String> {
    let result: Result<VoiceProfile> = async {
        ensure!(
            consent,
            "Confirm that you have permission to use this voice embedding."
        );
        let file = selected_file(
            &app_handle,
            &path,
            "pocketvoice",
            MAX_EMBEDDING_BYTES + 64 * 1024,
        )?;
        let root = root(&app_handle)?;
        let state = app_handle.state::<PocketTTSInstallState>();
        let _queue = state
            .admission
            .try_acquire()
            .context("Pocket TTS is busy.")?;
        let cancel = state.shutdown.child_token();
        let id = request_id.unwrap_or_else(uuid::Uuid::new_v4);
        {
            let mut jobs = state.jobs.lock().unwrap_or_else(|error| error.into_inner());
            ensure!(!jobs.contains_key(&id), "Duplicate Pocket TTS request ID");
            jobs.insert(id, cancel.clone());
        }
        let _job = super::JobGuard { state: &state, id };
        let _assets = tokio::select! {
            _ = cancel.cancelled() => bail!("Pocket TTS operation cancelled"),
            lock = state.assets.write() => lock,
        };
        let artifact = super::native::platform_artifact()?;
        let executable = artifact.executable_path(&root);
        artifact
            .check_executable(&executable, &cancel)
            .await
            .context("Install the verified native runtime before importing a voice")?;
        let profiles = root.join("voices");
        std::fs::create_dir_all(&profiles)?;
        let stage = tempfile::Builder::new()
            .prefix(".import-")
            .tempdir_in(&profiles)?;
        let embedding = stage.path().join("voice.safetensors");
        let staged_path = embedding.clone();
        let mut profile =
            tokio::task::spawn_blocking(move || extract_profile(&file, &staged_path)).await??;
        let model = super::models::model(Some(&profile.model))?;
        ensure!(
            profile.embedding_format == 1
                && profile.model == model.id
                && profile.revision == model.revision
                && profile.weight_revision == model.voice_cloning_weights.revision
                && profile.language == model.language,
            "This voice package requires a different Pocket TTS model or weight revision."
        );
        ensure!(
            hash_file(&embedding, &cancel).await? == profile.profile_revision,
            "The Pocket TTS voice package does not match its embedding checksum."
        );
        profile.name = clean_name(&profile.name)?;
        model.prepare_tokenizer(&root, &cancel).await?;
        let weights =
            stage_cloning_weights(&app_handle, &root, model, weights_path.as_deref(), &cancel)
                .await?;
        let config = model.local_config(&weights, &model.tokenizer_path(&root))?;
        super::native_wav(
            &executable,
            &config,
            &embedding,
            model.preview_text(),
            stage.path(),
            super::Quantization::Standard,
            None,
            &cancel,
        )
        .await
        .context("The imported voice failed a synthesis check")?;
        for name in ["model.yaml", "speech.wav"] {
            tokio::fs::remove_file(stage.path().join(name)).await?;
        }
        profile.id = format!("custom:{}", uuid::Uuid::new_v4());
        write_profile(stage.path(), &profile)?;
        check_cancel(&cancel)?;
        std::fs::rename(stage.path(), profile_dir(&root, &profile.id)?)?;
        Ok(profile)
    }
    .await;
    result.map_err(|error| format!("{error:#}"))
}
