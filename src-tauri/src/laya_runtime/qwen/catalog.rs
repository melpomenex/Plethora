//! Official public Qwen reranker safetensors pinned to the benchmarked Hub revision.
use super::Artifact;
pub(super) const QWEN_REVISION: &str = "e61197ed45024b0ed8a2d74b80b4d909f1255473";
const REPO: &str = "Qwen/Qwen3-Reranker-0.6B";
#[rustfmt::skip]
pub(super) const QWEN_ARTIFACTS: &[Artifact] = &[
    Artifact { repo: REPO, revision: QWEN_REVISION, remote: "config.json", local: "config.json", size: 727, sha256: "d479c427a9ca5295218063d4f9aca4f297ab4ac27487cca7af42c84643d51ef0" },
    Artifact { repo: REPO, revision: QWEN_REVISION, remote: "generation_config.json", local: "generation_config.json", size: 214, sha256: "81051cd3f6e77013827148d0b8a6ead93f8ac390d5ab805f849199f0af6a08db" },
    Artifact { repo: REPO, revision: QWEN_REVISION, remote: "tokenizer.json", local: "tokenizer.json", size: 11422654, sha256: "aeb13307a71acd8fe81861d94ad54ab689df773318809eed3cbe794b4492dae4" },
    Artifact { repo: REPO, revision: QWEN_REVISION, remote: "tokenizer_config.json", local: "tokenizer_config.json", size: 9706, sha256: "253153d0738ceb4c668d2eff957714dd2bea0b56de772a9fdccd96cbf517e6a0" },
    Artifact { repo: REPO, revision: QWEN_REVISION, remote: "vocab.json", local: "vocab.json", size: 2776833, sha256: "ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910" },
    Artifact { repo: REPO, revision: QWEN_REVISION, remote: "merges.txt", local: "merges.txt", size: 1671853, sha256: "8831e4f1a044471340f7c0a83d7bd71306a5b867e95fd870f74d0c5308a904d5" },
    Artifact { repo: REPO, revision: QWEN_REVISION, remote: "model.safetensors", local: "model.safetensors", size: 1191588280, sha256: "27cd75a405b9c1b46b59abfd88aaa209e6fed2a1972cde9b70e7659537c5e65b" },
];
