# Pocket TTS benchmark and platform qualification

On a Ryzen 9 5900X, the pinned native English model delivered its first 100 ms of PCM in 500 ms and completed the sentence in 2.163 s. The previous bundled Pocket TTS 3.1.0 Python runtime delivered a completed WAV in 6.137 s. Peak RSS fell from 1,379 MiB to 647 MiB. Native int8 used 436 MiB and completed in 1.217 s. The two runtimes used their respective default English weight revisions, giving an end-to-end comparison of the old and new configurations.

## Reproduce the measurements

Use Linux x86-64-v3 or ARM64 with glibc, Python 3.11+ for the benchmark harness, and user network namespaces. The native inference executable runs independently of the benchmark interpreter. Each invocation records individual trials and medians in JSON and writes local WAV samples to the specified working directory. Default model preparation downloads about 669 MB of public weights and the matching tokenizer and voice files. Model downloads are explicit and the harness verifies each asset against the repository manifest.

Download and verify the native archive using the pinned platform entry. The example uses the Linux x86-64 artifact. The harness also checks the extracted executable's digest and reported version before launching it. [Native runtime manifest](../src-tauri/resources/pocket-tts/runtime.json) · [Benchmark harness](../scripts/bench-pocket-tts.py)

```sh
bench_dir=$(mktemp -d)
release_url=https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.1
archive=pocket-tts-3.3.0-x86_64-unknown-linux-gnu.tar.gz
sha=$(jq -r --arg name "$archive" '.artifacts[] | select(.filename == $name) | .sha256' src-tauri/resources/pocket-tts/runtime.json)
curl -fL "$release_url/$archive" -o "$bench_dir/$archive"
printf '%s  %s\n' "$sha" "$bench_dir/$archive" | sha256sum -c - &&
  tar -xzf "$bench_dir/$archive" -C "$bench_dir"
native="$bench_dir/${archive%.tar.gz}/pocket-tts"
python scripts/bench-pocket-tts.py --prepare --work-dir "$bench_dir"
unshare -Urn bash -c 'ip link set lo up && exec python "$@"' benchmark \
  scripts/bench-pocket-tts.py --work-dir "$bench_dir" --native "$native" --server \
  > "$bench_dir/report.json"
```

Add `--legacy /path/to/pocket-tts` to the inference command to compare an already-installed legacy runtime. Run one legacy synthesis with its default English model and Alba before isolation, so the legacy runtime has the matching model files cached. Use repeatable `--model` and `--workload` options to select models, short prompts, paragraphs, article and textbook passages, or a long chapter. The optional `--server` mode requires a private network namespace with only the loopback interface enabled. It exercises upstream's stock HTTP server for measurement. The native CLI can be checked faster with `--model english --workload sentence --trials 1`.

```sh
unshare -Urn python scripts/bench-pocket-tts.py \
  --evaluate "$bench_dir/report.json" --work-dir "$bench_dir" \
  --whisper /path/to/whisper-cli --whisper-model /path/to/ggml-distil-small.en.bin \
  > "$bench_dir/quality.json"
```

The optional speech-recognition check uses a local English whisper.cpp model and FFmpeg. Its word error rate reports edits after case and punctuation normalization, including common abbreviations in the fixture. Use the generated WAV files for listening comparisons. They remain in the benchmark directory.

## English matrix

Three trials per combination on Linux x86-64, glibc 2.44, and a Ryzen 9 5900X with its performance governor. The benchmark set Rayon, OpenMP, and MKL thread limits to four. Assets were local before timing and the benchmark ran inside an isolated network namespace. Each fresh CLI process loaded the model. The standard output path measured time to 100 ms of received audio. The completed-file path measured time to process exit. Audio throughput is seconds of emitted audio per second of elapsed time.

| Model and mode | First playable ms | Complete ms | Peak RSS MiB | Audio per wall second |
| --- | ---: | ---: | ---: | ---: |
| Legacy Python English f32 file | 6,137 | 6,137 | 1,379 | 0.75 |
| Native English f32 file | 2,081 | 2,081 | 647 | 2.52 |
| Native English f32 pipe | 500 | 2,163 | 647 | 2.42 |
| Native English int8 pipe | 442 | 1,217 | 436 | 4.37 |
| Native 18M f32 pipe | 161 | 503 | 224 | 10.41 |
| Native 18M int8 pipe | 144 | 404 | 189 | 12.77 |
| Native 18M REFL f32 pipe | 147 | 468 | 225 | 11.20 |
| Native 18M REFL int8 pipe | 155 | 496 | 189 | 10.56 |
| Native 7M f32 pipe | 112 | 578 | 184 | 9.63 |
| Native 7M int8 pipe | 121 | 508 | 166 | 10.95 |
| Native 7M REFL f32 pipe | 100 | 511 | 190 | 11.35 |
| Native 7M REFL int8 pipe | 114 | 530 | 172 | 10.79 |
| Native 2M f32 pipe | 59 | 164 | 116 | 27.05 |
| Native 2M REFL f32 pipe | 63 | 179 | 125 | 25.65 |

The two 2M variants produced valid f32 output. Their int8 loads failed on a tensor with dimensions `[320, 112]`. The int8 block width is 32. The release binary applies f32 or int8 on CPU with default thread count capped at four. Apple's artifacts include Accelerate. [Tagged Rust README](https://github.com/kyutai-labs/pocket-tts/blob/v4.0.1/rust/README.md) · [Tagged release workflow](https://github.com/kyutai-labs/pocket-tts/blob/v4.0.1/.github/workflows/rust-release.yml)

| Paragraph model, f32 | First playable ms | Complete ms | CPU seconds | Peak RSS MiB | Audio per wall second |
| --- | ---: | ---: | ---: | ---: | ---: |
| Legacy Python English file | 18,979 | 18,979 | 26.96 | 1,378 | 1.01 |
| Native English pipe | 463 | 7,124 | 30.04 | 728 | 2.80 |
| Native 18M pipe | 156 | 1,401 | 5.79 | 258 | 13.67 |
| Native 18M REFL pipe | 145 | 1,598 | 6.48 | 244 | 12.14 |
| Native 7M pipe | 116 | 1,609 | 5.25 | 270 | 11.71 |
| Native 7M REFL pipe | 110 | 1,516 | 4.76 | 256 | 12.80 |
| Native 2M pipe | 66 | 515 | 1.57 | 160 | 36.42 |
| Native 2M REFL pipe | 62 | 475 | 1.58 | 161 | 40.69 |

The native full-size paragraph completed sooner and used 30.04 CPU seconds against the legacy runtime's 26.96. This workload uses multiple cores to reduce wall time. In single-trial runs of the native 18M f32 model, an article rendered 65.64 seconds of audio in 4.22 seconds, a textbook passage rendered 16.68 seconds in 1.07 seconds, and a synthetic chapter rendered 387 seconds in 22.09 seconds. The chapter's first 100 ms of PCM arrived in 189 ms. Longer workloads can be selected independently of the default matrix.

## Output checks and listening samples

All successful sentence and paragraph outputs passed 24 kHz mono PCM16 checks, had audible signal and had zero full-scale samples. Fixed-seed native f32 file and pipe runs had the same WAV metadata and sample counts in seven English models. The maximum observed PCM difference was one least significant bit. The 18M chapter run reached full scale in six samples.

The offline Distil-Whisper English model transcribed 21 samples. The table reports word error counts in the f32 samples after case, basic punctuation and abbreviation normalization.

| Model | Sentence errors out of 13 | Paragraph errors out of 57 |
| --- | ---: | ---: |
| Legacy Python English | 3 | 3 |
| Native English | 2 | 3 |
| Native 18M | 2 | 3 |
| Native 18M REFL | 2 | 3 |
| Native 7M | 0 | 3 |
| Native 7M REFL | 2 | 3 |
| Native 2M | 4 | 4 |
| Native 2M REFL | 5 | 4 |

Writing `1030` in place of `10:30` contributes two sentence edits. Writing the numbers 37 and 50 as digits accounts for the three common paragraph edits. Both 2M variants transcribed 17 as 7 on this prompt. The 7M REFL variant transcribed `a.m.` as `A, Mem`. These fixtures capture specific number and abbreviation behavior. The local WAV samples support manual checks of voice similarity, accent, pauses, repetitions and chunk transitions.

## Warm upstream server

The benchmark started a new upstream worker for each model and recorded process launch through bind readiness. It sent three requests through the same loaded model then read the worker's RSS after the third request. The first-playable latency excludes startup. The server bound an ephemeral IPv4 loopback port inside the isolated namespace.

| Native f32 model | Launch through ready ms | Warm first playable ms | Post-request RSS MiB |
| --- | ---: | ---: | ---: |
| English | 319 | 157 | 697 |
| 18M | 103 | 45 | 224 |
| 18M REFL | 92 | 43 | 238 |
| 7M | 72 | 37 | 223 |
| 7M REFL | 62 | 45 | 155 |
| 2M | 51 | 18 | 166 |
| 2M REFL | 41 | 19 | 139 |

In a separate chapter-stream trial, reaping the native CLI after issuing cancellation took 65.6 ms. The upstream server accepts unauthenticated loopback requests and a remote voice URL. The worker protocol needs an app-controlled transport for production. [Tagged Rust server](https://github.com/kyutai-labs/pocket-tts/blob/v4.0.1/rust/src/server.rs)

## Multilingual smoke

The standard English, French, German, Spanish, Italian, Portuguese, and Dutch models each produced mono signed PCM16 at 24 kHz, including in the two streaming modes where available. The non-English tests used a localized sentence with Estelle, Juergen, Lola, Giovanni, Rafael, and Daan respectively. All 18 non-English standard-model outputs passed the WAV checks and had zero full-scale samples. The Dutch voice Daan is present in the tagged runtime catalog. [Tagged voice defaults](https://github.com/kyutai-labs/pocket-tts/blob/v4.0.1/rust/src/defaults.rs) · [Official voice embeddings](https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/tree/a7056f505a4a8ca72d8b5fb1440071d6f1a35739/languages)

## Desktop release artifacts

GitHub's latest stable release resolved to `v4.0.1` on November 29, 2026. All five archives matched the upstream SHA-256 list and GitHub API digests. The Linux x86-64 executable reported `pocket-tts 3.3.0`. The archive contained the executable and MIT license under its platform-specific directory. [Upstream release](https://github.com/kyutai-labs/pocket-tts/releases/tag/v4.0.1) · [Release API](https://api.github.com/repos/kyutai-labs/pocket-tts/releases/tags/v4.0.1) · [Upstream checksums](https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.1/SHA256SUMS)

| Target | Archive bytes | Executable bytes | Evidence |
| --- | ---: | ---: | --- |
| Linux x86-64 | 8,641,335 | 24,634,728 | Hash, layout, version, and actual inference. Dynamic GLIBC_2.34 and GLIBCXX_3.4.29 requirements. |
| Linux ARM64 | 8,172,287 | 22,301,448 | Hash and archive layout. Runtime execution pending on ARM64. |
| macOS Apple Silicon | 7,696,220 | 20,048,208 | Hash, archive layout and Mach-O load commands. macOS 11 deployment and ad-hoc code signature. Installer execution pending. |
| macOS Intel | 8,376,592 | 22,639,528 | Hash, archive layout and Mach-O load commands. macOS 11 deployment and absent code signature. Installer execution pending. |
| Windows x86-64 | 7,914,990 | 22,080,000 | Hash, ZIP layout and PE header. Empty Authenticode directory. Installer execution pending. |

The measured portable Python runtime occupied 6,010,925,157 apparent bytes excluding any model weights. Its original compressed installer size was unavailable. Native public weight files occupied 219,029,196 bytes for standard English, 111,728,528 for each 18M version, 66,482,920 for each 7M version, and 46,713,080 for each 2M version. Separate tokenizers and voice embeddings add to those figures.

## Mobile qualification

The official Kyutai release matrix covers desktop artifacts. The pinned Gradium fork includes Android NDK, iOS Core ML, and C bindings for Phonon. Those bindings consume Phonon checkpoints and config JSON. Kyutai's standalone wrapper translates Pocket TTS YAML and has its own loading and conditioning layer, so a mobile app needs that layer integrated and validated against the chosen weights. The fork's Android launch defaults assume ARM dot-product and FP16 features. Its documented generic build trades those acceleration paths for broader CPU coverage. [Pinned Android guide](https://github.com/gabrieldemarmiesse/xn-ptts/blob/7efa26973f81bba42cf2ace8da2c1eb9b605d54d/android/README.md) · [Tagged Kyutai config loader](https://github.com/kyutai-labs/pocket-tts/blob/v4.0.1/rust/src/config.rs)

Plethora's existing Android TTS plugin uses sherpa-onnx. The sherpa project ships a CPU int8 Pocket TTS ONNX export dated January 2026. It accepts a reference recording and has a separate set of model files, so supporting it would require its own pinned asset and voice compatibility contract. Pocket TTS LiteRT provides an Android GPU-oriented English export with a documented Pixel 8a sample. The community Candle iOS port is another candidate with a different runtime. The supplied sources do not establish compatibility with the new 18M, 7M, and 2M checkpoints. [Sherpa PocketTTS documentation](https://k2-fsa.github.io/sherpa/onnx/tts/pocket.html) · [Pocket-TTS LiteRT model card](https://huggingface.co/mlboydaisuke/Pocket-TTS-LiteRT) · [Candle iOS implementation](https://github.com/UnaMentis/pocket-tts-ios)

The qualification host has Android SDK 36 and NDK 27.2.12479018. ADB reported zero connected devices, and no Android emulator image or Xcode iOS SDK was present. Device inference, mobile battery use, background audio, and iOS packaging require execution on supported hardware. Plethora retains its existing mobile providers. A packaged mobile engine needs to satisfy platform requirements for bundled executable code and Android's 16 KB native library alignment. [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#software-requirements) · [Android 16 KB page sizes](https://developer.android.com/guide/practices/page-sizes)

## Interpretation and remaining measurements

Timing depends on model, quantization, thread count, CPU, prompt and app playback buffering. The first-audio benchmark measures local PCM delivery before device audio scheduling. Peak process RSS and post-request worker RSS use different sampling points. The processor's energy counter was inaccessible to the benchmark account. Thermal trends and voice embedding generation latency remain unmeasured. Upstream gated voice-cloning weights require access under Kyutai's terms, so the public-model benchmark covers built-in embeddings. [Voice-cloning model card](https://huggingface.co/kyutai/pocket-tts) · [Public model card](https://huggingface.co/kyutai/pocket-tts-without-voice-cloning)
