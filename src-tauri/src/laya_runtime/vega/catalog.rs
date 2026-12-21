//! Public Apache-2.0 weights and support files, pinned to immutable Hub revisions.
//! Hub LFS SHA-256 pins for large blobs; ordinary upstream blobs are also verified.
pub(super) const VEGA_REVISION: &str = "0086015d15fcb924d8d734deaecefa85dec5457e";
const READER_REVISION: &str = "2fc06364715b967f1860aea9cf38778875588b17";
const VEGA_REPO: &str = "nandakishorm/vega-U";
const READER_REPO: &str = "Qwen/Qwen3.5-0.8B";
pub(crate) struct Artifact {
    pub repo: &'static str,
    pub revision: &'static str,
    pub remote: &'static str,
    pub local: &'static str,
    pub sha256: &'static str,
    pub size: u64,
}
#[rustfmt::skip]
pub(super) const VEGA_ARTIFACTS: &[Artifact] = &[
    Artifact { repo: VEGA_REPO, revision: VEGA_REVISION, remote: "engine.safetensors", local: "engine.safetensors", size: 57433776, sha256: "78f96be7c6a06abb873e573fcf9e43ef467010a30c72cd6cac32538cd7078db8" },
    Artifact { repo: VEGA_REPO, revision: VEGA_REVISION, remote: "port.safetensors", local: "port.safetensors", size: 8397120, sha256: "398ae79d5e3956a3ed809d500fbdf57982d303c719e464bb81ba12a5ee7d23bd" },
    Artifact { repo: VEGA_REPO, revision: VEGA_REVISION, remote: "stats.npz", local: "stats.npz", size: 58314, sha256: "f891292bb7cb2a7616bb925a3c2fe182c72b2899f36c16494445229bed1d3a12" },
    Artifact { repo: VEGA_REPO, revision: VEGA_REVISION, remote: "vega_config.json", local: "vega_config.json", size: 2552, sha256: "000461315c798b6eca62323476360c14cf31b4e1adcba21ab8266fca41d3fcf8" },
    Artifact { repo: VEGA_REPO, revision: VEGA_REVISION, remote: "config.json", local: "config.json", size: 68, sha256: "0c062ce4ea8634e56e51914e52eeb49bec4d85caeff7d2c76272bad4fafc8d62" },
    Artifact { repo: VEGA_REPO, revision: VEGA_REVISION, remote: "README.md", local: "README.md", size: 4844, sha256: "185dae6286dbf5ddf117eb866e72780e7a2cafbdadd6418313304dd16919612b" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "model.safetensors-00001-of-00001.safetensors", local: "backbone/model.safetensors-00001-of-00001.safetensors", size: 1746942600, sha256: "04b1c301231dd422b8860db31311ab2721511346a32cb1e079c4c4e5f1fe4696" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "model.safetensors.index.json", local: "backbone/model.safetensors.index.json", size: 50900, sha256: "d8a08838a613b025eb7952ed9db11696213e57e76a375661ef5c12f9dd5dcf4e" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "config.json", local: "backbone/config.json", size: 2907, sha256: "b90b86f35c8e6925ef74ee04d0e758f0a845c83a42089ad82bbaa948de9b4204" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "tokenizer.json", local: "backbone/tokenizer.json", size: 12807982, sha256: "5f9e4d4901a92b997e463c1f46055088b6cca5ca61a6522d1b9f64c4bb81cb42" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "tokenizer_config.json", local: "backbone/tokenizer_config.json", size: 16709, sha256: "49e2b6e395f959f077f1e992b338919c0d4a9732fc6e613995e06557f843500c" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "merges.txt", local: "backbone/merges.txt", size: 3353259, sha256: "a9d356d7bdf1ef4949e3e748e95b8e10ad9d4e2e838eddc38a0a7b6b94d1db8d" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "vocab.json", local: "backbone/vocab.json", size: 6722759, sha256: "ce99b4cb2983d118806ce0a8b777a35b093e2000a503ebde25853284c9dfa003" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "chat_template.jinja", local: "backbone/chat_template.jinja", size: 7755, sha256: "273d8e0e683b885071fb17e08d71e5f2a5ddfb5309756181681de4f5a1822d80" },
    Artifact { repo: READER_REPO, revision: READER_REVISION, remote: "LICENSE", local: "backbone/LICENSE", size: 11544, sha256: "bbedc3fda3305820b977265f01b8619d87570a6739de3a5582c3464840f1e57a" },
];
