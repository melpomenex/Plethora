use super::native::{check_cancel, download, verify, Asset};
use anyhow::{anyhow, ensure, Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use tokio::io::AsyncWriteExt;
use tokio_util::sync::CancellationToken;

const CATALOG_JSON: &str = include_str!("../../../src/api/tts/pocketCatalog.json");
const EMBEDDINGS_JSON: &str = include_str!("../../resources/pocket-tts/embeddings.json");
const CONFIGS: &[(&str, &str)] = include!(concat!(env!("OUT_DIR"), "/pocket_tts_configs.rs"));

#[derive(Deserialize)]
pub(super) struct Catalog {
    pub release: String,
    pub models: Vec<Model>,
    pub voices: Vec<Voice>,
    languages: Vec<Language>,
    aliases: HashMap<String, String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Model {
    pub id: String,
    pub config_id: String,
    pub language: String,
    pub revision: String,
    pub weight: Asset,
    pub tokenizer: Asset,
    pub embedding_revision: String,
    pub supports_int8: bool,
    pub voice_cloning_weights: CloningWeight,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct CloningWeight {
    pub url: String,
    pub revision: String,
    pub bytes: u64,
    pub pointer_git_sha1: String,
}

#[derive(Deserialize)]
pub(super) struct Voice {
    pub id: String,
    pub legacy: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Language {
    id: String,
    default_voice: String,
    sample: String,
}

#[derive(Deserialize)]
struct EmbeddedVoice {
    sha256: String,
    bytes: u64,
}

pub(super) static CATALOG: LazyLock<Catalog> =
    LazyLock::new(|| serde_json::from_str(CATALOG_JSON).expect("valid Pocket TTS catalog"));

static EMBEDDINGS: LazyLock<HashMap<String, HashMap<String, EmbeddedVoice>>> =
    LazyLock::new(|| serde_json::from_str(EMBEDDINGS_JSON).expect("valid Pocket TTS embeddings"));

pub(super) fn model(id: Option<&str>) -> Result<&'static Model> {
    let id = id.unwrap_or("english");
    let id = CATALOG.aliases.get(id).map(String::as_str).unwrap_or(id);
    CATALOG
        .models
        .iter()
        .find(|model| model.id == id)
        .ok_or_else(|| {
            anyhow!(
                "Unknown Pocket TTS model. Choose an available model in Text to Speech settings."
            )
        })
}

pub(super) fn voice(id: &str) -> Result<&'static Voice> {
    CATALOG
        .voices
        .iter()
        .find(|voice| voice.id.eq_ignore_ascii_case(id))
        .ok_or_else(|| {
            anyhow!(
                "Unknown Pocket TTS voice. Choose a compatible voice in Text to Speech settings."
            )
        })
}

impl Model {
    pub fn directory(&self, root: &Path) -> PathBuf {
        root.join("models").join(&self.id)
    }

    fn revision_dir(&self, root: &Path) -> PathBuf {
        self.directory(root).join(&self.revision)
    }

    fn model_path(&self, root: &Path) -> PathBuf {
        self.revision_dir(root).join("model.safetensors")
    }

    pub fn tokenizer_path(&self, root: &Path) -> PathBuf {
        let name = if self.tokenizer.url.ends_with(".model") {
            "tokenizer.model"
        } else {
            "tokenizer.json"
        };
        self.revision_dir(root).join(name)
    }

    pub fn preview_text(&self) -> &'static str {
        CATALOG
            .languages
            .iter()
            .find(|language| language.id == self.language)
            .map(|language| language.sample.as_str())
            .expect("Pocket TTS model language")
    }

    pub async fn prepare_tokenizer(&self, root: &Path, cancel: &CancellationToken) -> Result<()> {
        let path = self.tokenizer_path(root);
        if !correct_size(&path, self.tokenizer.bytes) {
            ensure_asset(&self.tokenizer, &path, cancel, |_, _| {}).await?;
        }
        Ok(())
    }

    pub fn default_voice(&self) -> &'static str {
        CATALOG
            .languages
            .iter()
            .find(|language| language.id == self.language)
            .map(|language| language.default_voice.as_str())
            .expect("Pocket TTS model language")
    }

    fn embedding(&self, voice: &Voice) -> Result<Asset> {
        let asset = EMBEDDINGS
            .get(&self.id)
            .and_then(|voices| voices.get(&voice.id))
            .context("This voice has no embedding for the selected model")?;
        Ok(Asset {
            url: format!(
                "https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/{}/languages/{}/embeddings/{}.safetensors",
                self.embedding_revision, self.config_id, voice.id,
            ),
            sha256: asset.sha256.clone(),
            bytes: asset.bytes,
        })
    }

    pub fn voice_path(&self, root: &Path, voice: &Voice) -> PathBuf {
        self.revision_dir(root)
            .join("embeddings")
            .join(&self.embedding_revision)
            .join(format!("{}.safetensors", voice.id))
    }

    pub async fn prepare(
        &self,
        root: &Path,
        voice: &Voice,
        cancel: &CancellationToken,
        repair: bool,
        mut progress: impl FnMut(u64, u64),
    ) -> Result<()> {
        ensure!(
            CATALOG.release == super::native::RELEASE.release,
            "Pocket TTS catalog release mismatch"
        );
        let embed = self.embedding(voice)?;
        let files = [
            (&self.weight, self.model_path(root)),
            (&self.tokenizer, self.tokenizer_path(root)),
            (&embed, self.voice_path(root, voice)),
        ];
        let total = files.iter().map(|(asset, _)| asset.bytes).sum();
        let mut required = 0;
        let mut missing = Vec::new();
        for (asset, path) in &files {
            let needed = if repair {
                verify(path, asset.bytes, &asset.sha256, cancel)
                    .await
                    .is_err()
            } else {
                !correct_size(path, asset.bytes)
            };
            check_cancel(cancel)?;
            if needed {
                required += asset.bytes;
            }
            missing.push(needed);
        }
        super::check_install_disk_space(root, required)?;
        let mut completed = 0;
        for ((asset, path), needed) in files.into_iter().zip(missing) {
            if needed {
                let result = ensure_asset(asset, &path, cancel, |bytes, _| {
                    progress(completed + bytes, total);
                })
                .await;
                result.with_context(|| format!("Could not prepare Pocket TTS {}", self.id))?;
            }
            completed += asset.bytes;
            progress(completed, total);
        }
        Ok(())
    }

    pub fn public_config(&self, root: &Path) -> Result<String> {
        self.local_config(&self.model_path(root), &self.tokenizer_path(root))
    }

    pub fn local_config(&self, weights: &Path, tokenizer: &Path) -> Result<String> {
        let template = CONFIGS
            .iter()
            .find(|(name, _)| *name == self.config_id)
            .context("Pocket TTS model configuration is missing")?
            .1;
        // The checked-in upstream config is trusted. Replacing only its declared file
        // references keeps the runtime offline and makes paths with spaces safe.
        let quote = |path: &Path| -> Result<String> {
            let path = path
                .to_str()
                .context("Pocket TTS needs UTF-8 model paths")?;
            Ok(format!("'{}'", path.replace('\'', "''")))
        };
        let weights = quote(weights)?;
        let tokenizer = quote(tokenizer)?;
        let mut output = String::new();
        let mut weight_fields = 0;
        let mut tokenizer_fields = 0;
        for line in template.lines() {
            if line.starts_with("weights_path:") {
                output.push_str(&format!("weights_path: {weights}\n"));
                weight_fields += 1;
            } else if line.starts_with("weights_path_without_voice_cloning:") {
                continue;
            } else if line.starts_with("    tokenizer_path:") {
                output.push_str(&format!("    tokenizer_path: {tokenizer}\n"));
                tokenizer_fields += 1;
            } else {
                ensure!(
                    !line.trim_start().starts_with("weights_path:"),
                    "Unexpected Pocket TTS model file reference"
                );
                output.push_str(line);
                output.push('\n');
            }
        }
        ensure!(
            weight_fields == 1 && tokenizer_fields == 1 && !output.contains("hf://"),
            "Pocket TTS config did not resolve exclusively to local model assets"
        );
        Ok(output)
    }

    pub fn status(&self, root: &Path) -> Result<ModelStatus> {
        let embed = self.embedding(voice(self.default_voice())?)?;
        let path = self.revision_dir(root);
        Ok(ModelStatus {
            model: self.id.clone(),
            revision: self.revision.clone(),
            installed: correct_size(&self.model_path(root), self.weight.bytes)
                && correct_size(&self.tokenizer_path(root), self.tokenizer.bytes),
            bytes: owned_bytes(&path),
            total_bytes: self.weight.bytes + self.tokenizer.bytes + embed.bytes,
        })
    }
}

#[derive(Serialize)]
pub struct ModelStatus {
    pub model: String,
    pub revision: String,
    pub installed: bool,
    pub bytes: u64,
    pub total_bytes: u64,
}

fn correct_size(path: &Path, bytes: u64) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|meta| meta.is_file() && meta.len() == bytes)
}

fn owned_bytes(path: &Path) -> u64 {
    std::fs::read_dir(path)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let metadata = std::fs::symlink_metadata(entry.path()).ok()?;
            if metadata.is_file() {
                Some(metadata.len())
            } else if metadata.is_dir() {
                Some(owned_bytes(&entry.path()))
            } else {
                None
            }
        })
        .sum()
}

pub(super) fn hf_snapshot_for_url(url: &str) -> Option<PathBuf> {
    let url = url.strip_prefix("https://huggingface.co/")?;
    let (repo, suffix) = url.split_once("/resolve/")?;
    let (revision, path) = suffix.split_once('/')?;
    let base = std::env::var_os("HF_HUB_CACHE")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HF_HOME").map(|path| PathBuf::from(path).join("hub")))
        .or_else(|| dirs::cache_dir().map(|path| path.join("huggingface").join("hub")))?;
    Some(
        base.join(format!("models--{}", repo.replace('/', "--")))
            .join("snapshots")
            .join(revision)
            .join(path),
    )
}

async fn ensure_asset(
    asset: &Asset,
    destination: &Path,
    cancel: &CancellationToken,
    progress: impl FnMut(u64, u64),
) -> Result<()> {
    let parent = destination
        .parent()
        .context("Missing Pocket TTS model directory")?;
    std::fs::create_dir_all(parent)?;
    if let Some(cached) = hf_snapshot_for_url(&asset.url).and_then(|path| path.canonicalize().ok())
    {
        if verify(&cached, asset.bytes, &asset.sha256, cancel)
            .await
            .is_ok()
        {
            let staged = tempfile::NamedTempFile::new_in(parent)?;
            let mut output = tokio::fs::File::from_std(staged.reopen()?);
            let mut input = tokio::fs::File::open(cached).await?;
            let copied = tokio::select! {
                _ = cancel.cancelled() => return check_cancel(cancel),
                result = tokio::io::copy(&mut input, &mut output) => result?,
            };
            ensure!(
                copied == asset.bytes,
                "Incomplete copy of cached Pocket TTS asset"
            );
            output.sync_all().await?;
            drop(output);
            verify(staged.path(), asset.bytes, &asset.sha256, cancel).await?;
            staged.persist(destination)?;
            return Ok(());
        }
    }
    check_cancel(cancel)?;
    download(asset, destination, cancel, progress).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_models_have_embedded_templates_and_all_official_voices() {
        assert_eq!(CATALOG.voices.len(), 27);
        assert_eq!(CATALOG.models.len(), 26);
        assert_eq!(CATALOG.models.len(), CONFIGS.len());
        assert_eq!(model(Some("english_2026-10")).unwrap().id, "english");
        assert_eq!(
            model(Some("english_24l")).unwrap().id,
            "english_2026-09_24l"
        );
        for model in &CATALOG.models {
            let config = model
                .local_config(
                    Path::new("/private/O'Brien/model.safetensors"),
                    Path::new("/private/tokenizer"),
                )
                .unwrap();
            assert!(config.contains("'/private/O''Brien/model.safetensors'"));
            assert!(!config.contains("hf://"));
            for voice in &CATALOG.voices {
                let embedding = model.embedding(voice).unwrap();
                assert_eq!(embedding.sha256.len(), 64);
                assert!(embedding.url.contains(&model.embedding_revision));
            }
        }
    }

    #[test]
    fn rejects_unregistered_paths_and_voices() {
        assert!(model(Some("../some/model")).is_err());
        assert!(model(Some("https://example.com/config")).is_err());
        assert!(voice("my-recording.wav").is_err());
    }
}
