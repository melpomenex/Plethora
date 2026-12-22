export interface ThirdPartyNotice {
  readonly name: string;
  readonly license: string;
  readonly copyright: string;
  readonly homepage: string;
  readonly description: string;
}

/** Notices for open-source components shipped or bundled with Plethora. */
export const THIRD_PARTY_NOTICES: readonly ThirdPartyNotice[] = [
  {
    name: "fsrs-rs (FSRS-7)",
    license: "BSD-3-Clause",
    copyright: "Copyright (c) 2023, Open Spaced Repetition",
    homepage: "https://github.com/open-spaced-repetition/fsrs-rs",
    description:
      "Free Spaced Repetition Scheduler — production flashcard and document scheduling algorithm.",
  },
  {
    name: "FFmpeg (separate sidecar binary)",
    license: "GPL-3.0 / LGPL-2.1+",
    copyright: "Copyright (c) FFmpeg developers",
    homepage: "https://ffmpeg.org/",
    description:
      "External media transcoding and decoding sidecar. Corresponding source is available upstream and on written request for 3 years per release.",
  },
  {
    name: "GStreamer Media Plugins (Linux AppImage)",
    license: "LGPL-2.1+ / GPL-2.0+ / GPL-3.0",
    copyright: "Copyright (c) GStreamer, libde265, and libdca contributors",
    homepage: "https://gstreamer.freedesktop.org/",
    description:
      "Separately distributed media codec plugins bundled in Linux AppImage builds. Corresponding source is available upstream and on written request for 3 years.",
  },
  {
    name: "whisper.cpp",
    license: "MIT",
    copyright: "Copyright (c) Georgi Gerganov and contributors",
    homepage: "https://github.com/ggml-org/whisper.cpp",
    description: "Local speech-to-text transcription runtime.",
  },
  {
    name: "sherpa-onnx",
    license: "Apache-2.0",
    copyright: "Copyright (c) Xiaomi Corporation / k2-fsa contributors",
    homepage: "https://github.com/k2-fsa/sherpa-onnx",
    description: "Local speech synthesis and recognition runtime.",
  },
  {
    name: "onnxruntime",
    license: "MIT",
    copyright: "Copyright (c) Microsoft Corporation",
    homepage: "https://github.com/microsoft/onnxruntime",
    description: "Cross-platform ONNX inference runtime.",
  },
  {
    name: "burn-ndarray & macerator",
    license: "MIT OR Apache-2.0",
    copyright: "Copyright (c) Tracel AI contributors",
    homepage: "https://github.com/tracel-ai/burn",
    description: "Vendored Rust tensor computation crates.",
  },
  {
    name: "tauri-codegen & wry",
    license: "Apache-2.0 OR MIT",
    copyright: "Copyright (c) Tauri Programme within The Commons Conservancy",
    homepage: "https://github.com/tauri-apps/tauri",
    description: "Vendored desktop/mobile WebView and codegen crates.",
  },
  {
    name: "@storyteller-platform/align",
    license: "MIT",
    copyright: "Copyright (c) Storyteller contributors",
    homepage: "https://gitlab.com/storyteller-platform/storyteller",
    description: "Ebook-to-audiobook alignment logic.",
  },
  {
    name: "ambientCG Paper006 & @fontsource/*",
    license: "CC0-1.0 / SIL OFL 1.1",
    copyright: "Copyright (c) respective authors",
    homepage: "https://ambientcg.com/",
    description:
      "Legal-pad paper texture material and bundled webfont families.",
  },
] as const;
