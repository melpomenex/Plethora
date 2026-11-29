## Context

The v4.0.1 tag embeds 27 named [YAML configurations](https://github.com/kyutai-labs/pocket-tts/tree/v4.0.1/pocket_tts/config). The public `english` model aliases `english_2026-10`. Dated English 24-layer variants use their exact configuration names. The [Rust catalog](https://github.com/kyutai-labs/pocket-tts/blob/v4.0.1/rust/src/defaults.rs) also includes the Dutch voice Daan. PR [#398](https://github.com/kyutai-labs/pocket-tts/pull/398) changed English and small-model weights, but the tagged binary uses an older embedding revision for bare voice names. PRs [#360](https://github.com/kyutai-labs/pocket-tts/pull/360) and [#388](https://github.com/kyutai-labs/pocket-tts/pull/388) describe the small-model architecture and Rust integration.

## Decisions

- Keep a single typed catalog consumed directly by Rust and TypeScript. Store upstream weight, tokenizer and voice revisions independently. Validate combinations by verifying the pinned embedding belongs to the selected model. Preserve the English full-size migration default. Advanced selection includes all canonical variants and the six small English models.
- Pin known public weights, tokenizer and voice assets. Download on demand and store them under managed, versioned paths, using compatible verified cached files where practical. Rewrite only the pinned configuration's asset paths to managed local files before passing it to native inference. Expose actual disk usage, download cancellation, repair and deletion with active-use protection.
- Offer local voice import and export through the existing voice-profile layer. Resolve custom identifiers to owned paths, require consent, bound size and duration, and key cached embeddings by profile, model revision and source hash. [Kyutai's cloning weights](https://huggingface.co/kyutai/pocket-tts) require license acceptance and authorization for initial acquisition. Local speech with official embeddings uses public weights.
- Permit advanced community models through an explicit authorization flow, revision pins, verified asset bytes and a schema-validated configuration with references restricted to managed files. The generator receives local paths. Community candidates require separate compatibility and licensing checks.
- Reuse Settings search targets, favorites, recents and voice previews. Combine language, model and verified voice compatibility. The [voice source catalog](https://huggingface.co/kyutai/tts-voices) provides per-recording attribution.
- Depends on the runtime contract from `modernize-pocket-tts-native-runtime`.

## Risks

An embedding can match the tensor shape of another model and still produce degraded speech. Treat model identity and revision as part of voice compatibility. Test authorized real cloning and public offline inference separately.
