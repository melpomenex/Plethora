// Copyright 2026 Plethora
// SPDX-License-Identifier: Apache-2.0
//
// Static catalog of on-device TTS models offered by the plugin. Each entry maps
// a stable model id (used by the frontend and stored in settings) to the
// sherpa-onnx config kind and the pinned asset manifest used by TtsAssetManager.
//
// "KittenTTS Micro" (the user-facing name in the UI) maps to sherpa-onnx's
// `kitten-nano` variant — the smallest KittenTTS export. See design.md §2.

package com.plethora.androidtts

/**
 * The sherpa-onnx config kind for a model. Maps 1:1 to the OfflineTts*ModelConfig
 * type the engine constructs.
 */
enum class TtsModelKind(val serial: String) {
    KITTEN("kitten"),
    KOKORO("kokoro");

    companion object {
        fun fromSerial(s: String): TtsModelKind? = entries.firstOrNull { it.serial == s }
    }
}

/**
 * One asset file within a model download. [sha256] is verified after download;
 * [sizeBytes] drives progress and free-space preflight.
 */
data class TtsAssetFile(
    val name: String,
    val sha256: String,
    val sizeBytes: Long,
)

/**
 * The pinned manifest for one model: where to fetch it, what files it contains,
 * and the voices it exposes. URLs/digests are pinned so a manifest bump is an
 * explicit user-facing update rather than a silent break.
 *
 * NOTE: the sha256 values below are placeholders to be filled from the actual
 * published artifacts at first download. TtsAssetManager verifies against
 * whatever the manifest declares, so an unfilled placeholder simply fails
 * verification (model stays not-installed) until the real digest is shipped.
 */
data class TtsModelManifest(
    val id: String,
    val displayName: String,
    val kind: TtsModelKind,
    val description: String,
    val isDefault: Boolean,
    val baseUrl: String,
    val files: List<TtsAssetFile>,
    /** Subdirectory under the model dir that should be passed as dataDir
     * (e.g. espeak-ng-data for Kokoro). Empty if N/A. */
    val dataDir: String,
    /** Stable voice roster used by listVoices without loading the engine. */
    val voices: List<TtsVoiceDescriptor>,
)

/** A voice in a model's roster, independent of engine state. */
data class TtsVoiceDescriptor(
    val id: String,
    val name: String,
    val language: String?,
    val gender: String?,
)

object TtsModelRegistry {

    /**
     * KittenTTS Micro — the compact default. The `kitten-nano-en-v0_1-fp16`
     * package from the sherpa-onnx tts-models release. ~27 MB compressed.
     * Ships model.fp16.onnx + voices.bin + tokens.txt + espeak-ng-data.
     */
    val KITTEN_NANO = TtsModelManifest(
        id = "kitten-nano",
        displayName = "KittenTTS Micro",
        kind = TtsModelKind.KITTEN,
        description = "Compact default English voice. Smallest download, good for first run.",
        isDefault = true,
        // baseUrl is the release-tag directory; the file name is appended by
        // TtsAssetManager ("$baseUrl/$name"). Doubling the package name here used
        // to produce a 404, so baseUrl must NOT include the asset name.
        baseUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models",
        files = listOf(
            // The package is a tar.bz2 of model + voices + tokens + espeak data;
            // we fetch the tarball, verify its SHA-256, then extract. The single-
            // archive fetch is modeled as one file.
            TtsAssetFile(
                name = "kitten-nano-en-v0_1-fp16.tar.bz2",
                sha256 = "f35dac93754fe2ac97c66e1f468311d0d2130f7f0f5a89bfa1197e09a0cbdec5",
                sizeBytes = 26_855_312L,
            ),
        ),
        // Kitten needs espeak-ng-data as dataDir, same as Kokoro.
        dataDir = "espeak-ng-data",
        voices = listOf(
            TtsVoiceDescriptor("0", "Voice 1 (default)", "en", null),
            TtsVoiceDescriptor("1", "Voice 2", "en", null),
            TtsVoiceDescriptor("2", "Voice 3", "en", null),
            TtsVoiceDescriptor("3", "Voice 4", "en", null),
        ),
    )

    /**
     * Kokoro-82M v1.0 (INT8 multilingual) — the optional higher-quality model.
     * The `kokoro-int8-multi-lang-v1_0` package from k2-fsa/sherpa-onnx.
     * ~132 MB compressed, 54 verified voices across 9 language/accent groups, 24 kHz.
     * Speaker IDs verified against model.int8.onnx `id2speaker` metadata and
     * voices.bin (28,200,960 bytes = 54 * 510 * 256 * 4).
     */
    val KOKORO = TtsModelManifest(
        id = "kokoro-int8-multi-lang-v1_0",
        displayName = "Kokoro-82M (54 voices)",
        kind = TtsModelKind.KOKORO,
        description = "High-quality multilingual TTS with 54 verified voices across 9 languages.",
        isDefault = false,
        baseUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models",
        files = listOf(
            TtsAssetFile(
                name = "kokoro-int8-multi-lang-v1_0.tar.bz2",
                sha256 = "72c347230107ef8a31098ec4d468a605244beef5f1ed00db97efa13518800653",
                sizeBytes = 132_353_410L,
            ),
        ),
        dataDir = "espeak-ng-data",
        voices = listOf(
            TtsVoiceDescriptor("0", "af_alloy", "en-US", "female"),
            TtsVoiceDescriptor("1", "af_aoede", "en-US", "female"),
            TtsVoiceDescriptor("2", "af_bella", "en-US", "female"),
            TtsVoiceDescriptor("3", "af_heart", "en-US", "female"),
            TtsVoiceDescriptor("4", "af_jessica", "en-US", "female"),
            TtsVoiceDescriptor("5", "af_kore", "en-US", "female"),
            TtsVoiceDescriptor("6", "af_nicole", "en-US", "female"),
            TtsVoiceDescriptor("7", "af_nova", "en-US", "female"),
            TtsVoiceDescriptor("8", "af_river", "en-US", "female"),
            TtsVoiceDescriptor("9", "af_sarah", "en-US", "female"),
            TtsVoiceDescriptor("10", "af_sky", "en-US", "female"),
            TtsVoiceDescriptor("11", "am_adam", "en-US", "male"),
            TtsVoiceDescriptor("12", "am_echo", "en-US", "male"),
            TtsVoiceDescriptor("13", "am_eric", "en-US", "male"),
            TtsVoiceDescriptor("14", "am_fenrir", "en-US", "male"),
            TtsVoiceDescriptor("15", "am_liam", "en-US", "male"),
            TtsVoiceDescriptor("16", "am_michael", "en-US", "male"),
            TtsVoiceDescriptor("17", "am_onyx", "en-US", "male"),
            TtsVoiceDescriptor("18", "am_puck", "en-US", "male"),
            TtsVoiceDescriptor("19", "am_santa", "en-US", "male"),
            TtsVoiceDescriptor("20", "bf_alice", "en-GB", "female"),
            TtsVoiceDescriptor("21", "bf_emma", "en-GB", "female"),
            TtsVoiceDescriptor("22", "bf_isabella", "en-GB", "female"),
            TtsVoiceDescriptor("23", "bf_lily", "en-GB", "female"),
            TtsVoiceDescriptor("24", "bm_daniel", "en-GB", "male"),
            TtsVoiceDescriptor("25", "bm_fable", "en-GB", "male"),
            TtsVoiceDescriptor("26", "bm_george", "en-GB", "male"),
            TtsVoiceDescriptor("27", "bm_lewis", "en-GB", "male"),
            TtsVoiceDescriptor("28", "ef_dora", "es", "female"),
            TtsVoiceDescriptor("29", "em_alex", "es", "male"),
            TtsVoiceDescriptor("30", "ff_siwis", "fr", "female"),
            TtsVoiceDescriptor("31", "hf_alpha", "hi", "female"),
            TtsVoiceDescriptor("32", "hf_beta", "hi", "female"),
            TtsVoiceDescriptor("33", "hm_omega", "hi", "male"),
            TtsVoiceDescriptor("34", "hm_psi", "hi", "male"),
            TtsVoiceDescriptor("35", "if_sara", "it", "female"),
            TtsVoiceDescriptor("36", "im_nicola", "it", "male"),
            TtsVoiceDescriptor("37", "jf_alpha", "ja", "female"),
            TtsVoiceDescriptor("38", "jf_gongitsune", "ja", "female"),
            TtsVoiceDescriptor("39", "jf_nezumi", "ja", "female"),
            TtsVoiceDescriptor("40", "jf_tebukuro", "ja", "female"),
            TtsVoiceDescriptor("41", "jm_kumo", "ja", "male"),
            TtsVoiceDescriptor("42", "pf_dora", "pt-BR", "female"),
            TtsVoiceDescriptor("43", "pm_alex", "pt-BR", "male"),
            TtsVoiceDescriptor("44", "pm_santa", "pt-BR", "male"),
            TtsVoiceDescriptor("45", "zf_xiaobei", "zh", "female"),
            TtsVoiceDescriptor("46", "zf_xiaoni", "zh", "female"),
            TtsVoiceDescriptor("47", "zf_xiaoxiao", "zh", "female"),
            TtsVoiceDescriptor("48", "zf_xiaoyi", "zh", "female"),
            TtsVoiceDescriptor("49", "zm_yunjian", "zh", "male"),
            TtsVoiceDescriptor("50", "zm_yunxi", "zh", "male"),
            TtsVoiceDescriptor("51", "zm_yunxia", "zh", "male"),
            TtsVoiceDescriptor("52", "zm_yunyang", "zh", "male"),
            TtsVoiceDescriptor("53", "em_santa", "es", "male"),
        ),
    )

    /**
     * Legacy Kokoro-82M English-only model (`kokoro-en-v0_19`). Retained for
     * `byId()` backward compatibility with already-installed devices.
     */
    val KOKORO_LEGACY_V0_19 = TtsModelManifest(
        id = "kokoro-en-v0_19",
        displayName = "Kokoro-82M (Legacy English)",
        kind = TtsModelKind.KOKORO,
        description = "Legacy English-only model with 11 speakers.",
        isDefault = false,
        baseUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models",
        files = listOf(
            TtsAssetFile(
                name = "kokoro-en-v0_19.tar.bz2",
                sha256 = "912804855a04745fa77a30be545b3f9a5d15c4d66db00b88cbcd4921df605ac7",
                sizeBytes = 319_625_534L,
            ),
        ),
        dataDir = "espeak-ng-data",
        voices = listOf(
            TtsVoiceDescriptor("0", "af", "en-US", "female"),
            TtsVoiceDescriptor("1", "af_bella", "en-US", "female"),
            TtsVoiceDescriptor("2", "af_nicole", "en-US", "female"),
            TtsVoiceDescriptor("3", "af_sarah", "en-US", "female"),
            TtsVoiceDescriptor("4", "af_sky", "en-US", "female"),
            TtsVoiceDescriptor("5", "am_adam", "en-US", "male"),
            TtsVoiceDescriptor("6", "am_michael", "en-US", "male"),
            TtsVoiceDescriptor("7", "bf_emma", "en-GB", "female"),
            TtsVoiceDescriptor("8", "bf_isabella", "en-GB", "female"),
            TtsVoiceDescriptor("9", "bm_george", "en-GB", "male"),
            TtsVoiceDescriptor("10", "bm_lewis", "en-GB", "male"),
        ),
    )

    /** All models, in display order (default first). */
    val ALL: List<TtsModelManifest> = listOf(KITTEN_NANO, KOKORO)

    /** Resolve current or legacy model IDs. */
    fun byId(id: String): TtsModelManifest? =
        ALL.firstOrNull { it.id == id } ?: if (id == KOKORO_LEGACY_V0_19.id) KOKORO_LEGACY_V0_19 else null

    /** The manifest to prefer when the active model is missing. */
    val fallbackDefault: TtsModelManifest get() = KITTEN_NANO
}
