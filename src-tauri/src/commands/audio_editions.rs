//! Audio Edition and Listening Session Tauri commands

use crate::database::{AudioEditionRepository, Repository};
use crate::error::{PlethoraError, Result};
use crate::models::audio_edition::{
    AudioEdition, AudioEditionAnchor, AudioEditionSection, AudioEditionWithSections,
    ListeningSession, ListeningSessionItem, ListeningSessionItemUpdate, ListeningSessionWithItems,
};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{ipc, Manager, State};

const POCKET_EDITION_AUDIO_DIR: &str = "pocket-audio-editions";
const MAX_SECTION_WAV_BYTES: usize = 64 * 1024 * 1024;

#[tauri::command]
pub async fn create_audio_edition(
    edition: AudioEdition,
    sections: Vec<AudioEditionSection>,
    source_texts: Option<HashMap<String, String>>,
    repo: State<'_, Repository>,
) -> Result<AudioEditionWithSections> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .create_audio_edition(&edition, &sections, source_texts.as_ref())
        .await
}

#[tauri::command]
pub async fn get_pocket_audio_edition_source(
    edition_id: String,
    repo: State<'_, Repository>,
) -> Result<HashMap<String, String>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .get_pocket_audio_edition_source(&edition_id)
        .await
}

fn pocket_audio_edition_path(edition_id: &str) -> PathBuf {
    Path::new(POCKET_EDITION_AUDIO_DIR).join(format!("{:x}", Sha256::digest(edition_id.as_bytes())))
}

fn ensure_managed_audio_directory(app_data: &Path, relative: &Path) -> Result<PathBuf> {
    let mut directory = app_data.to_path_buf();
    for component in relative.components() {
        directory.push(component);
        match std::fs::create_dir(&directory) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                if !std::fs::symlink_metadata(&directory)?.file_type().is_dir() {
                    return Err(PlethoraError::Validation(
                        "Invalid Audio Edition media directory".into(),
                    ));
                }
            }
            Err(error) => return Err(error.into()),
        }
    }
    Ok(directory)
}

// Native Pocket TTS and the legacy Python CLI emit canonical PCM WAV files.
// Requiring the finalized RIFF and PCM lengths also rejects streaming headers.
fn completed_wav_duration(audio: &[u8]) -> Option<f64> {
    let header = audio.get(..44)?;
    let riff_len = u32::from_le_bytes(header[4..8].try_into().ok()?) as usize;
    let data_len = u32::from_le_bytes(header[40..44].try_into().ok()?) as usize;
    let sample_rate = u32::from_le_bytes(header[24..28].try_into().ok()?);
    let byte_rate = u32::from_le_bytes(header[28..32].try_into().ok()?);
    if audio.len() > MAX_SECTION_WAV_BYTES
        || &header[..4] != b"RIFF"
        || &header[8..16] != b"WAVEfmt "
        || header[16..24] != [16, 0, 0, 0, 1, 0, 1, 0]
        || header[32..36] != [2, 0, 16, 0]
        || &header[36..40] != b"data"
        || sample_rate == 0
        || sample_rate.checked_mul(2)? != byte_rate
        || riff_len.checked_add(8)? != audio.len()
        || data_len != audio.len() - 44
        || data_len == 0
        || data_len % 2 != 0
    {
        return None;
    }
    Some(data_len as f64 / (f64::from(sample_rate) * 2.0))
}

#[tauri::command]
pub async fn publish_pocket_audio_edition_section(
    request: ipc::Request<'_>,
    repo: State<'_, Repository>,
    app: tauri::AppHandle,
) -> Result<()> {
    let section_id = request
        .headers()
        .get("x-plethora-section")
        .and_then(|value| value.to_str().ok())
        .filter(|value| !value.is_empty() && value.len() <= 128)
        .ok_or_else(|| PlethoraError::InvalidInput("Missing Audio Edition section ID".into()))?;
    let ipc::InvokeBody::Raw(audio) = request.body() else {
        return Err(PlethoraError::InvalidInput(
            "Expected a completed WAV".into(),
        ));
    };
    let duration_sec = completed_wav_duration(audio)
        .ok_or_else(|| PlethoraError::InvalidInput("Invalid or oversized Pocket TTS WAV".into()))?;
    let repository = AudioEditionRepository::new(repo.pool().clone());
    let section = repository
        .get_audio_edition_section(section_id)
        .await?
        .ok_or_else(|| PlethoraError::NotFound("Audio Edition section".into()))?;
    if section.generation_status != "generating" {
        return Err(PlethoraError::Validation(
            "Audio Edition section is no longer generating".into(),
        ));
    }
    let app_data = app.path().app_data_dir().map_err(|error| {
        PlethoraError::Internal(format!("Could not locate Audio Edition storage: {error}"))
    })?;
    let relative = pocket_audio_edition_path(&section.edition_id);
    let file_name = format!("{}.wav", uuid::Uuid::new_v4());
    let path = relative.join(&file_name);
    let bytes = audio.clone();
    let asset = tokio::task::spawn_blocking(move || -> Result<PathBuf> {
        let directory = ensure_managed_audio_directory(&app_data, &relative)?;
        let mut temporary = tempfile::NamedTempFile::new_in(&directory)?;
        temporary.write_all(&bytes)?;
        temporary.as_file().sync_all()?;
        let asset = directory.join(file_name);
        temporary
            .persist_noclobber(&asset)
            .map_err(|error| error.error)?;
        Ok(asset)
    })
    .await
    .map_err(|error| {
        PlethoraError::Internal(format!("Could not stage Audio Edition audio: {error}"))
    })??;

    match repository
        .publish_pocket_audio_edition_audio(section_id, &path.to_string_lossy(), duration_sec)
        .await
    {
        Ok(true) => Ok(()),
        outcome => {
            let _ = tokio::fs::remove_file(asset).await;
            outcome?;
            Err(PlethoraError::Validation(
                "Audio Edition section is no longer generating".into(),
            ))
        }
    }
}

pub(crate) fn remove_pocket_audio_edition_files(app: &tauri::AppHandle, edition_id: &str) {
    let Ok(base) = app.path().app_data_dir() else {
        return;
    };
    let root = base.join(POCKET_EDITION_AUDIO_DIR);
    if std::fs::symlink_metadata(root).is_ok_and(|meta| meta.file_type().is_dir()) {
        let _ = std::fs::remove_dir_all(base.join(pocket_audio_edition_path(edition_id)));
    }
}

#[tauri::command]
pub async fn export_pocket_audio_edition(
    edition_id: String,
    destination: PathBuf,
    repo: State<'_, Repository>,
    app: tauri::AppHandle,
) -> Result<()> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    let edition = repository
        .get_audio_edition(&edition_id)
        .await?
        .ok_or_else(|| PlethoraError::NotFound("Audio Edition".into()))?;
    let base = app.path().app_data_dir().map_err(|error| {
        PlethoraError::Internal(format!("Could not locate Audio Edition storage: {error}"))
    })?;
    tokio::task::spawn_blocking(move || write_pocket_edition_archive(&base, &destination, &edition))
        .await
        .map_err(|error| {
            PlethoraError::Internal(format!("Could not export Audio Edition: {error}"))
        })?
}

fn write_pocket_edition_archive(
    app_data: &Path,
    destination: &Path,
    edition: &AudioEditionWithSections,
) -> Result<()> {
    use zip::write::FileOptions;
    if !destination.is_absolute()
        || !destination
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("zip"))
    {
        return Err(PlethoraError::InvalidInput(
            "Choose a ZIP file for the Audio Edition export".into(),
        ));
    }
    if edition.edition.provider != "pocket"
        || edition.edition.status != "ready"
        || edition.sections.is_empty()
    {
        return Err(PlethoraError::Validation(
            "Complete this Pocket TTS edition before exporting".into(),
        ));
    }
    let relative = pocket_audio_edition_path(&edition.edition.id);
    let media_directory = app_data.join(&relative).canonicalize()?;
    if media_directory != app_data.canonicalize()?.join(&relative) {
        return Err(PlethoraError::Validation(
            "Invalid Audio Edition media directory".into(),
        ));
    }
    let settings = edition
        .edition
        .generation_settings
        .as_deref()
        .map(serde_json::from_str::<serde_json::Value>)
        .transpose()?;
    let parent = destination
        .parent()
        .ok_or_else(|| PlethoraError::InvalidInput("Missing export folder".into()))?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent)?;
    let zip_error = |error: zip::result::ZipError| {
        PlethoraError::Internal(format!("Could not write Audio Edition archive: {error}"))
    };
    let mut zip = zip::ZipWriter::new(temporary.as_file_mut());
    let options = FileOptions::default().compression_method(zip::CompressionMethod::Stored);
    let mut chapters = Vec::new();
    for (index, section) in edition.sections.iter().enumerate() {
        let relative_file = section.audio_file_path.as_deref().map(Path::new);
        let relative_file = relative_file
            .filter(|path| {
                path.parent() == Some(relative.as_path()) && section.generation_status == "ready"
            })
            .ok_or_else(|| {
                PlethoraError::Validation("This edition is missing a durable audio section".into())
            })?;
        let file = app_data.join(relative_file).canonicalize()?;
        if file.parent() != Some(media_directory.as_path()) || !file.is_file() {
            return Err(PlethoraError::Validation(
                "This edition contains an invalid audio path".into(),
            ));
        }
        let file_name = format!("chapter-{:04}.wav", index + 1);
        zip.start_file(&file_name, options).map_err(zip_error)?;
        std::io::copy(&mut std::fs::File::open(&file)?, &mut zip)?;
        chapters.push(serde_json::json!({
            "file": file_name,
            "title": section.title,
            "durationSec": section.duration_sec,
        }));
    }
    zip.start_file("edition.json", options).map_err(zip_error)?;
    serde_json::to_writer_pretty(
        &mut zip,
        &serde_json::json!({
            "provider": edition.edition.provider,
            "model": edition.edition.model,
            "voice": edition.edition.voice,
            "generationSettings": settings,
            "chapters": chapters,
        }),
    )?;
    zip.finish().map_err(zip_error)?;
    drop(zip);
    temporary.as_file().sync_all()?;
    temporary
        .persist_noclobber(destination)
        .map_err(|error| error.error)?;
    Ok(())
}

#[tauri::command]
pub async fn get_audio_edition(
    id: String,
    repo: State<'_, Repository>,
) -> Result<Option<AudioEditionWithSections>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_audio_edition(&id).await
}

#[tauri::command]
pub async fn get_audio_edition_by_document(
    document_id: String,
    repo: State<'_, Repository>,
) -> Result<Option<AudioEditionWithSections>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_audio_edition_by_document(&document_id).await
}

#[tauri::command]
pub async fn list_audio_editions(
    repo: State<'_, Repository>,
) -> Result<Vec<AudioEditionWithSections>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.list_audio_editions().await
}

#[tauri::command]
pub async fn update_audio_edition_status(
    id: String,
    status: String,
    total_duration_sec: Option<f64>,
    repo: State<'_, Repository>,
) -> Result<()> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .update_audio_edition_status(&id, &status, total_duration_sec)
        .await
}

#[tauri::command]
pub async fn delete_audio_edition(
    id: String,
    repo: State<'_, Repository>,
    app: tauri::AppHandle,
) -> Result<()> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    // Imported editions own staged copies under app storage — remove them so
    // deleting the edition does not orphan media (TTS sections keep blob URLs
    // in the WebView, which cannot be removed from Rust; they are skipped).
    let existing = repository.get_audio_edition(&id).await?;
    if let Some(with_sections) = existing.as_ref() {
        if with_sections.edition.provider == "imported" {
            let Ok(base) = app.path().app_data_dir() else {
                return repository.delete_audio_edition(&id).await;
            };
            let media_root = base.join("incrementum").join("audio");
            for section in &with_sections.sections {
                if let Some(path) = section.audio_file_path.as_deref() {
                    let candidate = std::path::Path::new(path);
                    // Only delete files that live inside our own media dir —
                    // never arbitrary paths that could point elsewhere.
                    if candidate.starts_with(&media_root) {
                        let _ = std::fs::remove_file(candidate);
                    }
                }
            }
        }
    }
    repository.delete_audio_edition(&id).await?;
    if existing.is_some_and(|edition| edition.edition.provider == "pocket") {
        remove_pocket_audio_edition_files(&app, &id);
    }
    Ok(())
}

#[tauri::command]
pub async fn get_audio_edition_section(
    id: String,
    repo: State<'_, Repository>,
) -> Result<Option<AudioEditionSection>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_audio_edition_section(&id).await
}

#[tauri::command]
pub async fn get_audio_edition_sections(
    edition_id: String,
    repo: State<'_, Repository>,
) -> Result<Vec<AudioEditionSection>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_audio_edition_sections(&edition_id).await
}

#[tauri::command]
pub async fn update_audio_edition_section_status(
    id: String,
    generation_status: String,
    audio_file_path: Option<String>,
    duration_sec: Option<f64>,
    failure_reason: Option<String>,
    repo: State<'_, Repository>,
) -> Result<()> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .update_audio_edition_section_status(
            &id,
            &generation_status,
            audio_file_path,
            duration_sec,
            failure_reason,
        )
        .await
}

#[tauri::command]
pub async fn save_audio_edition_anchors(
    section_id: String,
    anchors: Vec<AudioEditionAnchor>,
    repo: State<'_, Repository>,
) -> Result<()> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .save_audio_edition_anchors(&section_id, &anchors)
        .await
}

#[tauri::command]
pub async fn get_audio_edition_anchors(
    section_id: String,
    repo: State<'_, Repository>,
) -> Result<Vec<AudioEditionAnchor>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_audio_edition_anchors(&section_id).await
}

#[tauri::command]
pub async fn get_anchors_for_edition(
    edition_id: String,
    repo: State<'_, Repository>,
) -> Result<Vec<AudioEditionAnchor>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_anchors_for_edition(&edition_id).await
}

#[tauri::command]
pub async fn find_anchor_by_audio_time(
    section_id: String,
    timestamp_sec: f64,
    repo: State<'_, Repository>,
) -> Result<Option<AudioEditionAnchor>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .find_anchor_by_audio_time(&section_id, timestamp_sec)
        .await
}

#[tauri::command]
pub async fn find_anchor_by_source(
    edition_id: String,
    source_anchor: String,
    repo: State<'_, Repository>,
) -> Result<Option<AudioEditionAnchor>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .find_anchor_by_source(&edition_id, &source_anchor)
        .await
}

// --- Listening Sessions ---

#[tauri::command]
pub async fn create_listening_session(
    session: ListeningSession,
    repo: State<'_, Repository>,
) -> Result<ListeningSession> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.create_listening_session(&session).await
}

#[tauri::command]
pub async fn get_listening_session(
    id: String,
    repo: State<'_, Repository>,
) -> Result<Option<ListeningSessionWithItems>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_listening_session(&id).await
}

#[tauri::command]
pub async fn get_active_listening_session(
    edition_id: String,
    repo: State<'_, Repository>,
) -> Result<Option<ListeningSessionWithItems>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_active_listening_session(&edition_id).await
}

#[tauri::command]
pub async fn end_listening_session(
    id: String,
    ended_at: i64,
    duration_seconds: i32,
    extract_count: i32,
    repo: State<'_, Repository>,
) -> Result<()> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .end_listening_session(&id, ended_at, duration_seconds, extract_count)
        .await
}

#[tauri::command]
pub async fn mark_listening_session_reviewed(
    id: String,
    is_reviewed: bool,
    repo: State<'_, Repository>,
) -> Result<()> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .mark_listening_session_reviewed(&id, is_reviewed)
        .await
}

#[tauri::command]
pub async fn list_unreviewed_listening_sessions(
    repo: State<'_, Repository>,
) -> Result<Vec<ListeningSessionWithItems>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.list_unreviewed_listening_sessions().await
}

/// List listening sessions; `unreviewed_only = false` returns every session.
#[tauri::command]
pub async fn list_listening_sessions(
    unreviewed_only: bool,
    repo: State<'_, Repository>,
) -> Result<Vec<ListeningSessionWithItems>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.list_listening_sessions(unreviewed_only).await
}

#[tauri::command]
pub async fn add_listening_session_item(
    item: ListeningSessionItem,
    repo: State<'_, Repository>,
) -> Result<ListeningSessionItem> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.add_listening_session_item(&item).await
}

#[tauri::command]
pub async fn get_listening_session_items(
    session_id: String,
    repo: State<'_, Repository>,
) -> Result<Vec<ListeningSessionItem>> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.get_listening_session_items(&session_id).await
}

#[tauri::command]
pub async fn delete_listening_session_item(id: String, repo: State<'_, Repository>) -> Result<()> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository.delete_listening_session_item(&id).await
}

/// Apply a partial update to a listening-session item (Inbox triage: notes,
/// keep/confirm, snippet corrections).
#[tauri::command]
pub async fn update_listening_session_item(
    id: String,
    updates: ListeningSessionItemUpdate,
    repo: State<'_, Repository>,
) -> Result<ListeningSessionItem> {
    let repository = AudioEditionRepository::new(repo.pool().clone());
    repository
        .update_listening_session_item(&id, &updates)
        .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tts::wav::encode_wav_mono_i16;

    #[test]
    fn validates_completed_mono_pcm_wave_and_rejects_streaming_headers() {
        let mut wav = encode_wav_mono_i16(&[0.25; 240], 24_000);
        assert_eq!(completed_wav_duration(&wav), Some(0.01));
        assert_eq!(completed_wav_duration(&wav[..100]), None);
        wav[40..44].copy_from_slice(&2_000_000_000u32.to_le_bytes());
        assert_eq!(completed_wav_duration(&wav), None);
        assert_eq!(completed_wav_duration(b"not wave"), None);
    }

    #[test]
    fn hashes_original_identifiers_into_managed_directories() {
        let path = pocket_audio_edition_path("../../private");
        assert_eq!(path.parent(), Some(Path::new(POCKET_EDITION_AUDIO_DIR)));
        assert_eq!(path.file_name().unwrap().len(), 64);
    }

    #[cfg(unix)]
    #[test]
    fn does_not_publish_into_a_linked_directory() {
        let app_data = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(
            outside.path(),
            app_data.path().join(POCKET_EDITION_AUDIO_DIR),
        )
        .unwrap();
        let relative = pocket_audio_edition_path("edition");
        assert!(ensure_managed_audio_directory(app_data.path(), &relative).is_err());
        assert_eq!(outside.path().read_dir().unwrap().count(), 0);
    }

    #[test]
    fn exports_wav_and_provenance_without_overwriting_files() {
        let data = tempfile::tempdir().unwrap();
        let relative = pocket_audio_edition_path("edition");
        let dir = ensure_managed_audio_directory(data.path(), &relative).unwrap();
        let file = relative.join("1.wav");
        let wav = encode_wav_mono_i16(&[0.0; 240], 24_000);
        std::fs::write(dir.join("1.wav"), &wav).unwrap();
        let mut edition = AudioEditionWithSections {
            edition: AudioEdition {
                id: "edition".into(),
                source_document_id: "document".into(),
                source_revision_hash: "document-revision".into(),
                provider: "pocket".into(),
                model: "english".into(),
                voice: "alba".into(),
                quality_preset: None,
                generation_settings: Some(
                    r#"{"pocketProvenance":{"runtimeRelease":"v4.0.1"}}"#.into(),
                ),
                total_duration_sec: 0.01,
                status: "ready".into(),
                created_at: 0,
                updated_at: 0,
            },
            sections: vec![AudioEditionSection {
                id: "section".into(),
                edition_id: "edition".into(),
                section_index: 0,
                title: "First chapter".into(),
                source_section_id: None,
                source_start_anchor: None,
                source_end_anchor: None,
                character_count: 10,
                audio_file_path: Some(file.to_string_lossy().into_owned()),
                audio_mime_type: "audio/wav".into(),
                duration_sec: 0.01,
                generation_status: "ready".into(),
                failure_reason: None,
                retry_count: 0,
                cache_key: "asset".into(),
                created_at: 0,
                updated_at: 0,
            }],
        };
        let destination = data.path().join("edition.zip");
        write_pocket_edition_archive(data.path(), &destination, &edition).unwrap();
        assert!(write_pocket_edition_archive(data.path(), &destination, &edition).is_err());

        let mut zip = zip::ZipArchive::new(std::fs::File::open(destination).unwrap()).unwrap();
        let mut exported_audio = Vec::new();
        std::io::Read::read_to_end(
            &mut zip.by_name("chapter-0001.wav").unwrap(),
            &mut exported_audio,
        )
        .unwrap();
        assert_eq!(exported_audio, wav);
        let manifest: serde_json::Value =
            serde_json::from_reader(zip.by_name("edition.json").unwrap()).unwrap();
        assert_eq!(
            manifest["generationSettings"]["pocketProvenance"]["runtimeRelease"],
            "v4.0.1"
        );
        assert_eq!(manifest["chapters"][0]["title"], "First chapter");

        edition.sections[0].audio_file_path = Some("../secret.wav".into());
        let rejected = data.path().join("rejected.zip");
        assert!(write_pocket_edition_archive(data.path(), &rejected, &edition).is_err());
        assert!(!rejected.exists());
    }
}
