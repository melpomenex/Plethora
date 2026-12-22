//! Official YouTube metadata, local URL import and local transcript storage.
//! Opening a transcript never starts a downloader or contacts a provider.
use serde::{Deserialize, Serialize};
use sqlx::Row;
use tauri::{AppHandle, Manager, State};

use crate::database::Repository;
use crate::models::{Document, DocumentMetadata, FileType};

pub mod captions;
pub mod innertube;
pub use innertube::{fetch_youtube_transcript_on_device_internal, OnDeviceTranscriptResult};
/// Bump when the shape/quality of cached `segments_json` changes in a way that
/// makes previously cached rows stale (e.g. word timings were not captured yet).
pub const YOUTUBE_WORD_TIMINGS_VERSION: i32 = 1;

/// YouTube video metadata
#[derive(Default, Debug, Clone, Serialize, Deserialize)]
pub struct YouTubeVideoInfo {
    pub id: String,
    pub title: String,
    pub description: String,
    pub channel: String,
    pub channel_id: Option<String>,
    pub duration: u64,
    pub view_count: u64,
    pub upload_date: String,
    pub thumbnail: String,
    pub publish_date: String,
    pub tags: Vec<String>,
    pub category: String,
    pub live_content: bool,
}

/// Per-word timing for karaoke highlighting. Field names deliberately match the
/// podcast word-timing JSON (`{word,start_ms,end_ms}`) so the frontend's shared
/// `findActiveWordIndex` can be reused verbatim.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WordTiming {
    pub word: String,
    pub start_ms: i64,
    pub end_ms: i64,
}

/// YouTube transcript segment
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranscriptSegment {
    pub text: String,
    pub start: f64,
    pub duration: f64,
    /// Measured per-word timings. Absent (never `null`) when the caption source
    /// carried no per-word offsets, keeping legacy cached blobs byte-identical.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub words: Option<Vec<WordTiming>>,
}

pub fn build_transcript_text(segments: &[TranscriptSegment]) -> String {
    segments
        .iter()
        .map(|segment| segment.text.trim())
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Builds the canonical `[M:SS]` timed transcript string used across
/// `youtube_transcripts.transcript`, `documents.content`, and full-text search.
pub fn build_canonical_timed_transcript_text(segments: &[TranscriptSegment]) -> String {
    segments
        .iter()
        .filter(|s| !s.text.trim().is_empty())
        .map(|s| {
            let seconds = s.start.floor() as u64;
            format!("[{}:{:02}] {}", seconds / 60, seconds % 60, s.text.trim())
        })
        .collect::<Vec<_>>()
        .join("\n")
}

pub fn build_transcript_text_with_chapters(
    segments: &[TranscriptSegment],
    chapters: &[crate::commands::video::VideoChapter],
) -> String {
    if chapters.is_empty() {
        return build_transcript_text(segments);
    }

    let mut result = String::new();
    let mut current_chapter_index: Option<usize> = None;

    for segment in segments {
        // Find which chapter this segment belongs to
        let matched_chapter_idx = chapters
            .iter()
            .position(|ch| segment.start >= ch.start_time && segment.start < ch.end_time);

        if let Some(idx) = matched_chapter_idx {
            if current_chapter_index != Some(idx) {
                current_chapter_index = Some(idx);
                let chapter = &chapters[idx];
                if !result.is_empty() {
                    result.push_str("\n\n");
                }
                result.push_str(&format!("Chapter {}: {}\n\n", idx + 1, chapter.title));
            }
        }

        let trimmed_text = segment.text.trim();
        if !trimmed_text.is_empty() {
            if !result.is_empty() && !result.ends_with('\n') {
                result.push(' ');
            }
            result.push_str(trimmed_text);
        }
    }

    result
}

/// Parse timestamp line from VTT
pub(crate) fn parse_timestamp_line(line: &str) -> Option<(f64, f64)> {
    let parts: Vec<&str> = line.split("-->").collect();
    if parts.len() != 2 {
        return None;
    }

    let start = parse_vtt_timestamp(parts[0].trim())?;
    let end = parse_vtt_timestamp(
        parts[1]
            .split_whitespace()
            .next()
            .unwrap_or(parts[1].trim()),
    )?;

    Some((start, end))
}

/// Parse VTT timestamp (HH:MM:SS.mmm or MM:SS.mmm)
pub(crate) fn parse_vtt_timestamp(ts: &str) -> Option<f64> {
    let parts: Vec<&str> = ts.split(':').collect();
    if parts.is_empty() || parts.len() > 3 {
        return None;
    }

    let seconds_part = parts.last()?;
    let seconds: f64 = seconds_part.parse().ok()?;

    if parts.len() == 3 {
        let hours: f64 = parts[0].parse().ok()?;
        let minutes: f64 = parts[1].parse().ok()?;
        Some(hours * 3600.0 + minutes * 60.0 + seconds)
    } else if parts.len() == 2 {
        let minutes: f64 = parts[0].parse().ok()?;
        Some(minutes * 60.0 + seconds)
    } else {
        Some(seconds)
    }
}

/// Extract video ID from URL
pub fn extract_video_id(url: &str) -> Option<String> {
    // Various YouTube URL patterns
    let patterns = [
        r"(?i)youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})",
        r"(?i)youtu\.be\/([a-zA-Z0-9_-]{11})",
        r"(?i)youtube\.com\/embed\/([a-zA-Z0-9_-]{11})",
        r"(?i)youtube\.com\/v\/([a-zA-Z0-9_-]{11})",
        r"(?i)youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})",
    ];

    for pattern in patterns {
        if let Ok(re) = regex::Regex::new(pattern) {
            if let Some(caps) = re.captures(url) {
                if let Some(id) = caps.get(1) {
                    return Some(id.as_str().to_string());
                }
            }
        }
    }

    None
}

#[tauri::command]
pub async fn get_youtube_video_info(url: String) -> Result<YouTubeVideoInfo, String> {
    let id = extract_video_id(&url).ok_or("Invalid YouTube URL")?;
    let response = reqwest::Client::new()
        .get("https://www.youtube.com/oembed")
        .query(&[
            ("url", format!("https://www.youtube.com/watch?v={}", id)),
            ("format", "json".to_string()),
        ])
        .timeout(std::time::Duration::from_secs(8))
        .send()
        .await
        .map_err(|_| "YouTube metadata unavailable")?
        .error_for_status()
        .map_err(|_| "YouTube metadata unavailable")?;
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|_| "Invalid YouTube metadata")?;
    Ok(YouTubeVideoInfo {
        title: data["title"].as_str().unwrap_or("YouTube").to_owned(),
        channel: data["author_name"].as_str().unwrap_or_default().to_owned(),
        thumbnail: format!("https://i.ytimg.com/vi/{}/hqdefault.jpg", id),
        id,
        ..Default::default()
    })
}

/// Persist the canonical timed representation and searchable text together.
pub async fn persist_canonical_youtube_transcript(
    repo: &Repository,
    document_id: Option<&str>,
    video_id: &str,
    language: Option<&str>,
    segments: &[TranscriptSegment],
    app: Option<&AppHandle>,
) -> Result<(), String> {
    persist_canonical_youtube_transcript_with_source(
        repo,
        document_id,
        video_id,
        language,
        segments,
        app,
        "local-file",
        "user-confirmed",
    )
    .await
}

pub async fn persist_canonical_youtube_transcript_with_source(
    repo: &Repository,
    document_id: Option<&str>,
    video_id: &str,
    language: Option<&str>,
    segments: &[TranscriptSegment],
    app: Option<&AppHandle>,
    source: &str,
    authorization: &str,
) -> Result<(), String> {
    if segments.iter().any(|s| {
        !s.start.is_finite() || s.start < 0.0 || !s.duration.is_finite() || s.duration < 0.0
    }) {
        return Err("Invalid transcript segment timing".into());
    }
    let text = build_canonical_timed_transcript_text(segments);
    // Store acquisition metadata beside the first cue. Older clients ignore
    // unrecognized cue fields. A legacy cue without provenance remains unknown.
    let mut cues = serde_json::to_value(segments).map_err(|e| e.to_string())?;
    if let Some(first) = cues.get_mut(0) {
        first["provenance"] =
            serde_json::json!({"source": source, "authorization": authorization});
    }
    let json = cues.to_string();
    let mut tx = repo.begin_write().await.map_err(|e| e.to_string())?;
    sqlx::query("INSERT INTO youtube_transcripts (id, document_id, video_id, transcript, segments_json, date_created, date_modified, word_timings_version, language) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?7, ?8) ON CONFLICT(video_id) DO UPDATE SET document_id=COALESCE(excluded.document_id,youtube_transcripts.document_id), transcript=excluded.transcript, segments_json=excluded.segments_json, date_modified=excluded.date_modified, word_timings_version=excluded.word_timings_version, language=COALESCE(excluded.language,youtube_transcripts.language)")
        .bind(uuid::Uuid::new_v4().to_string()).bind(document_id).bind(video_id).bind(&text).bind(json)
        .bind(chrono::Utc::now()).bind(YOUTUBE_WORD_TIMINGS_VERSION).bind(language)
        .execute(&mut *tx).await.map_err(|e| e.to_string())?;
    let ids: Vec<String> = sqlx::query_scalar(
        "SELECT id FROM documents WHERE file_type='youtube' AND instr(file_path,?1)>0",
    )
    .bind(video_id)
    .fetch_all(&mut *tx)
    .await
    .map_err(|e| e.to_string())?;
    let mut ids_to_enqueue = Vec::new();
    for id in &ids {
        let changed =
            crate::database::repository::sync_document_transcript_content(&mut *tx, id, &text)
                .await
                .map_err(|e| e.to_string())?;
        let has_chunks: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM semantic_chunks WHERE document_id = ?1)",
        )
        .bind(id)
        .fetch_one(&mut *tx)
        .await
        .map_err(|e| e.to_string())?;
        if changed || (!text.trim().is_empty() && !has_chunks) {
            ids_to_enqueue.push(id.clone());
        }
    }
    tx.commit().await.map_err(|e| e.to_string())?;
    if let Some(app) = app {
        for id in ids_to_enqueue {
            crate::commands::ai_learning::try_enqueue_document(app, &id);
        }
    }
    Ok(())
}

async fn canonical_cached_transcript(
    repo: &Repository,
    video_id: &str,
    language: Option<&str>,
    force_refresh: bool,
) -> Result<Option<Vec<TranscriptSegment>>, String> {
    if force_refresh {
        return Ok(None);
    }
    let row = sqlx::query("SELECT segments_json, word_timings_version, language, date_modified FROM youtube_transcripts WHERE video_id=?1")
        .bind(video_id).fetch_optional(repo.pool()).await.map_err(|e| e.to_string())?;
    let Some(row) = row else { return Ok(None) };
    let json: String = row.get("segments_json");
    let cached_language: Option<String> = row.get("language");
    if language.is_some()
        && cached_language.as_deref().is_some()
        && language != cached_language.as_deref()
    {
        return Ok(None);
    }
    // Legacy transcripts without word timings are still readable.
    if json.trim() == "[]" {
        let modified: chrono::DateTime<chrono::Utc> = row.get("date_modified");
        if chrono::Utc::now()
            .signed_duration_since(modified)
            .num_hours()
            >= 24
        {
            return Ok(None);
        }
    }
    Ok(serde_json::from_str(&json).ok())
}

#[tauri::command]
pub async fn save_youtube_transcript_segments(
    app: AppHandle,
    repo: State<'_, Repository>,
    video_id: String,
    document_id: Option<String>,
    language: Option<String>,
    segments: Vec<TranscriptSegment>,
    authorized: bool,
) -> Result<(), String> {
    if !authorized
        || segments.is_empty()
        || segments.iter().any(|s| s.text.trim().is_empty())
        || video_id.len() != 11
        || !video_id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
    {
        return Err("An authorized local transcript and valid video ID are required".into());
    }
    if let Some(id) = document_id.as_deref() {
        let path: Option<String> = sqlx::query_scalar(
            "SELECT file_path FROM documents WHERE id=?1 AND file_type='youtube'",
        )
        .bind(id)
        .fetch_optional(repo.pool())
        .await
        .map_err(|e| e.to_string())?;
        if path.as_deref().and_then(extract_video_id).as_deref() != Some(video_id.as_str()) {
            return Err("The document does not match this video".into());
        }
    }
    persist_canonical_youtube_transcript(
        repo.inner(),
        document_id.as_deref(),
        &video_id,
        language.as_deref(),
        &segments,
        Some(&app),
    )
    .await
}

#[tauri::command]
pub async fn get_youtube_transcript(
    app: AppHandle,
    url: String,
    language: Option<String>,
    document_id: Option<String>,
    repo: State<'_, Repository>,
) -> Result<Vec<TranscriptSegment>, String> {
    let id = extract_video_id(&url).ok_or("Invalid YouTube URL")?;
    get_youtube_transcript_by_id(app, id, language, document_id, repo).await
}

#[tauri::command]
pub async fn get_youtube_transcript_by_id(
    app: AppHandle,
    video_id: String,
    language: Option<String>,
    document_id: Option<String>,
    repo: State<'_, Repository>,
) -> Result<Vec<TranscriptSegment>, String> {
    if let Some(segments) =
        canonical_cached_transcript(repo.inner(), &video_id, language.as_deref(), false).await?
    {
        if !segments.is_empty() {
            return Ok(segments);
        }
        return Err("No captions available".to_string());
    }
    match innertube::fetch_youtube_transcript_on_device_internal(&video_id, language.as_deref())
        .await
    {
        innertube::OnDeviceTranscriptResult::Ok {
            segments,
            language: fetched_language,
        } => {
            persist_canonical_youtube_transcript_with_source(
                repo.inner(),
                document_id.as_deref(),
                &video_id,
                Some(&fetched_language),
                &segments,
                Some(&app),
                "on-device",
                "public-captions",
            )
            .await?;
            Ok(segments)
        }
        innertube::OnDeviceTranscriptResult::Err { kind, detail } if kind == "NoCaptions" => {
            let _ = persist_canonical_youtube_transcript_with_source(
                repo.inner(),
                document_id.as_deref(),
                &video_id,
                language.as_deref(),
                &[],
                Some(&app),
                "on-device",
                "public-captions",
            )
            .await;
            Err(format!("NoCaptions: {}", detail))
        }
        innertube::OnDeviceTranscriptResult::Err { kind, detail } => {
            Err(format!("{}: {}", kind, detail))
        }
    }
}

/// Tauri command: Fetch transcript on-device via YouTube InnerTube (no yt-dlp or relay)
#[tauri::command]
pub async fn fetch_youtube_transcript_on_device(
    app: AppHandle,
    video_id: String,
    language: Option<String>,
    document_id: Option<String>,
    force_refresh: Option<bool>,
    repo: State<'_, Repository>,
) -> Result<innertube::OnDeviceTranscriptResult, String> {
    if let Some(segments) = canonical_cached_transcript(
        repo.inner(),
        &video_id,
        language.as_deref(),
        force_refresh.unwrap_or(false),
    )
    .await?
    {
        if segments.is_empty() {
            return Ok(innertube::OnDeviceTranscriptResult::Err {
                kind: "NoCaptions".into(),
                detail: "No captions available".into(),
            });
        }
        return Ok(innertube::OnDeviceTranscriptResult::Ok {
            segments,
            language: language.unwrap_or_else(|| "en".into()),
        });
    }
    let result =
        innertube::fetch_youtube_transcript_on_device_internal(&video_id, language.as_deref())
            .await;
    match &result {
        innertube::OnDeviceTranscriptResult::Ok { segments, language } => {
            persist_canonical_youtube_transcript_with_source(
                repo.inner(),
                document_id.as_deref(),
                &video_id,
                Some(language),
                segments,
                Some(&app),
                "on-device",
                "public-captions",
            )
            .await?
        }
        innertube::OnDeviceTranscriptResult::Err { kind, .. } if kind == "NoCaptions" => {
            persist_canonical_youtube_transcript_with_source(
                repo.inner(),
                document_id.as_deref(),
                &video_id,
                language.as_deref(),
                &[],
                Some(&app),
                "on-device",
                "public-captions",
            )
            .await?
        }
        _ => {}
    }
    Ok(result)
}

/// Tauri command: Check if on-device InnerTube transcript fetching is available
#[tauri::command]
pub async fn on_device_transcript_available() -> Result<serde_json::Value, String> {
    #[cfg(target_os = "android")]
    let platform = "android";
    #[cfg(target_os = "ios")]
    let platform = "ios";
    #[cfg(target_os = "macos")]
    let platform = "macos";
    #[cfg(target_os = "windows")]
    let platform = "windows";
    #[cfg(target_os = "linux")]
    let platform = "linux";
    #[cfg(not(any(
        target_os = "android",
        target_os = "ios",
        target_os = "macos",
        target_os = "windows",
        target_os = "linux"
    )))]
    let platform = "unknown";

    Ok(serde_json::json!({
        "available": true,
        "platform": platform
    }))
}

/// Tauri command: Extract video ID
#[tauri::command]
pub async fn extract_youtube_video_id(url: String) -> Result<Option<String>, String> {
    Ok(extract_video_id(&url))
}

pub async fn import_youtube_video_internal(
    url: &str,
    collection_id: Option<String>,
    repo: &Repository,
) -> Result<Document, String> {
    let id = extract_video_id(url).ok_or("Invalid YouTube URL")?;
    let info = get_youtube_video_info(url.to_owned())
        .await
        .unwrap_or_else(|_| YouTubeVideoInfo {
            title: format!("YouTube: {}", id),
            thumbnail: format!("https://i.ytimg.com/vi/{}/hqdefault.jpg", id),
            id,
            ..Default::default()
        });
    let video_id = &info.id;

    let mut doc = Document::with_collection(
        info.title.clone(),
        format!("https://www.youtube.com/watch?v={}", video_id),
        FileType::Youtube,
        collection_id,
    );

    // Set YouTube-specific fields
    // Note: category is not set to avoid foreign key constraint issues
    doc.tags = vec!["youtube".to_string(), "video".to_string()];
    doc.total_pages = (info.duration > 0).then_some(info.duration as i32);
    doc.priority_score = 7.0; // YouTube videos get higher priority
    if !info.thumbnail.is_empty() {
        doc.cover_image_url = Some(info.thumbnail.clone());
        doc.cover_image_source = Some("youtube".to_string());
    }

    // Set metadata with YouTube info
    // Use current time if publish_date is not available or invalid
    let created_at = chrono::Utc::now();

    doc.metadata = Some(DocumentMetadata {
        author: Some(info.channel),
        subject: None,
        keywords: if info.tags.is_empty() {
            None
        } else {
            Some(info.tags)
        },
        created_at: Some(created_at),
        modified_at: None,
        file_size: None,
        language: Some("en".to_string()),
        page_count: None,
        word_count: None,
        source: Some("youtube".to_string()),
        fetched_at: Some(created_at),
        site_name: Some("YouTube".to_string()),
        browser_import_mode: None,
        article_html: None,
        extracted_images: None,
        ..Default::default()
    });

    let mut created = repo
        .create_document(&doc)
        .await
        .map_err(|e| format!("Failed to save document to database: {}", e))?;

    // A video can be imported after a local caption file was saved.
    if let Ok(Some(segments)) = canonical_cached_transcript(repo, video_id, None, false).await {
        if !segments.is_empty() {
            let canonical_transcript = build_canonical_timed_transcript_text(&segments);

            let content_hash = Some(crate::processor::generate_content_hash(
                &canonical_transcript,
            ));
            let mut metadata = created.metadata.clone().unwrap_or_default();
            metadata.word_count = Some(canonical_transcript.split_whitespace().count() as i32);
            metadata.source = Some("youtube".to_string());
            metadata.site_name = Some("YouTube".to_string());
            metadata.fetched_at = Some(chrono::Utc::now());

            if repo
                .update_document_content(
                    &created.id,
                    &canonical_transcript,
                    content_hash.clone(),
                    None,
                    Some(metadata.clone()),
                )
                .await
                .is_ok()
            {
                created.content = Some(canonical_transcript);
                created.content_hash = content_hash;
                created.metadata = Some(metadata);
            }
        }
    }

    Ok(created)
}

/// Import YouTube video to database
#[tauri::command]
pub async fn import_youtube_video(
    app: AppHandle,
    url: String,
    collection_id: Option<String>,
    repo: State<'_, Repository>,
) -> Result<Document, String> {
    let created = import_youtube_video_internal(&url, collection_id, repo.inner()).await?;
    if !created.content.as_deref().unwrap_or("").trim().is_empty() {
        crate::commands::ai_learning::try_enqueue_document(&app, &created.id);
    }
    Ok(created)
}

#[tauri::command]
pub async fn get_youtube_chapters(
    document_id: Option<String>,
    repo: State<'_, Repository>,
) -> Result<Vec<crate::commands::video::VideoChapter>, String> {
    match document_id {
        Some(id) => repo
            .get_video_chapters(&id)
            .await
            .map_err(|e| e.to_string()),
        None => Ok(Vec::new()),
    }
}

#[cfg(test)]
mod canonical_transcript_tests {
    use super::*;
    async fn repo() -> Repository {
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlx::query("CREATE TABLE documents (id TEXT PRIMARY KEY, file_path TEXT, file_type TEXT, content TEXT, content_hash TEXT, content_updated_at TEXT, date_modified TEXT); CREATE TABLE youtube_transcripts (id TEXT PRIMARY KEY, document_id TEXT, video_id TEXT UNIQUE, transcript TEXT NOT NULL, segments_json TEXT NOT NULL, date_created TEXT, date_modified TEXT, word_timings_version INTEGER, language TEXT); CREATE TABLE ai_index_state (document_id TEXT PRIMARY KEY, state TEXT NOT NULL); CREATE TABLE semantic_chunks (id TEXT PRIMARY KEY, document_id TEXT NOT NULL)").execute(&pool).await.unwrap();
        Repository::new(pool)
    }
    #[tokio::test]
    async fn canonical_persistence_updates_document_and_serves_cache_without_network() {
        let repo = repo().await;
        sqlx::query("INSERT INTO documents (id, file_path, file_type, content) VALUES ('doc','https://youtube.com/watch?v=video123','youtube',NULL)").execute(repo.pool()).await.unwrap();
        let segments = vec![TranscriptSegment {
            start: 7190.0,
            duration: 10.0,
            text: "Late video fact".into(),
            words: None,
        }];
        persist_canonical_youtube_transcript(
            &repo,
            Some("doc"),
            "video123",
            Some("en"),
            &segments,
            None,
        )
        .await
        .unwrap();
        let text: String = sqlx::query_scalar("SELECT content FROM documents WHERE id='doc'")
            .fetch_one(repo.pool())
            .await
            .unwrap();
        assert_eq!(text, "[119:50] Late video fact");
        let cached = canonical_cached_transcript(&repo, "video123", Some("en"), false)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(cached[0].start, 7190.0);
        assert!(
            canonical_cached_transcript(&repo, "video123", Some("en"), true)
                .await
                .unwrap()
                .is_none()
        );
        assert!(
            canonical_cached_transcript(&repo, "video123", Some("fr"), false)
                .await
                .unwrap()
                .is_none()
        );
    }
    /// A long transcript must persist every segment: no cap, no head slice.
    /// Sentinels at the first/middle/last positions prove the tail survives.
    #[tokio::test]
    async fn persist_canonical_transcript_keeps_every_segment() {
        let repo = repo().await;
        sqlx::query("INSERT INTO documents (id, file_path, file_type, content) VALUES ('doc-long','https://youtube.com/watch?v=longvideo123','youtube',NULL)")
            .execute(repo.pool())
            .await
            .unwrap();
        let segment_count = 1000u64;
        let mut segments: Vec<TranscriptSegment> = (0..segment_count)
            .map(|i| TranscriptSegment {
                start: i as f64 * 10.0,
                duration: 10.0,
                text: format!("segment {}", i),
                words: None,
            })
            .collect();
        segments[0].text = "first sentinel".into();
        segments[500].text = "middle sentinel".into();
        segments[(segment_count - 1) as usize].text = "last sentinel".into();

        persist_canonical_youtube_transcript(
            &repo,
            Some("doc-long"),
            "longvideo123",
            Some("en"),
            &segments,
            None,
        )
        .await
        .unwrap();

        let stored_json: String = sqlx::query_scalar(
            "SELECT segments_json FROM youtube_transcripts WHERE video_id='longvideo123'",
        )
        .fetch_one(repo.pool())
        .await
        .unwrap();
        let roundtripped: Vec<TranscriptSegment> = serde_json::from_str(&stored_json).unwrap();
        assert_eq!(roundtripped.len(), segments.len());
        for (stored, original) in roundtripped.iter().zip(segments.iter()) {
            assert_eq!(stored.start, original.start);
            assert_eq!(stored.text, original.text);
        }

        // The searchable text is the complete `[M:SS]` join of every non-empty
        // segment — byte-equal to both the canonical column and documents.content.
        let expected = segments
            .iter()
            .map(|s| {
                let seconds = s.start.floor() as u64;
                format!("[{}:{:02}] {}", seconds / 60, seconds % 60, s.text.trim())
            })
            .collect::<Vec<_>>()
            .join("\n");
        let stored_text: String = sqlx::query_scalar(
            "SELECT transcript FROM youtube_transcripts WHERE video_id='longvideo123'",
        )
        .fetch_one(repo.pool())
        .await
        .unwrap();
        assert_eq!(stored_text, expected);
        assert!(stored_text.ends_with("[166:30] last sentinel"));
        let document_content: String =
            sqlx::query_scalar("SELECT content FROM documents WHERE id='doc-long'")
                .fetch_one(repo.pool())
                .await
                .unwrap();
        assert_eq!(document_content, expected);
    }

    #[tokio::test]
    async fn negative_cache_expires_after_one_day() {
        let repo = repo().await;
        persist_canonical_youtube_transcript(&repo, None, "empty", None, &[], None)
            .await
            .unwrap();
        assert!(canonical_cached_transcript(&repo, "empty", None, false)
            .await
            .unwrap()
            .unwrap()
            .is_empty());
        sqlx::query("UPDATE youtube_transcripts SET date_modified=?1")
            .bind(chrono::Utc::now() - chrono::Duration::hours(25))
            .execute(repo.pool())
            .await
            .unwrap();
        assert!(canonical_cached_transcript(&repo, "empty", None, false)
            .await
            .unwrap()
            .is_none());
    }
}
