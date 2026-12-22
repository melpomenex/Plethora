# Third-Party Notices

Plethora itself is licensed under the **Apache License 2.0** (see [`LICENSE`](../LICENSE)).
The notices below apply to third-party open-source components vendored in this
repository or bundled with release builds. See each project's repository for
full license texts.

---

## Bundled Copyleft Components (GPL / LGPL)

Desktop release bundles may include separately executable FFmpeg binaries and
(in the Linux AppImage) GStreamer plugins licensed under GPL-3.0 / LGPL-2.1+ /
LGPL-3.0. They are distributed as separate binaries/shared libraries alongside
Plethora and are **not** statically linked into the Apache-2.0 application binary.

### FFmpeg
- **Component:** External media transcoding / decoding sidecar (`ffmpeg`)
- **Upstream Source:** https://ffmpeg.org/download.html
- **Build Sources:**
  - Linux: https://github.com/BtbN/FFmpeg-Builds, https://johnvansickle.com/ffmpeg/
  - Windows: https://github.com/BtbN/FFmpeg-Builds, https://www.gyan.dev/ffmpeg/builds/
- **License:** GPL-3.0 (GPL builds) / LGPL-2.1+ (where applicable)
- **Full License Text:** https://www.gnu.org/licenses/gpl-3.0.txt

### GStreamer & Media Plugins (Linux AppImage)
- **Components:** `gstreamer1.0-plugins-ugly`, `libgstlibav`, `libgstde265`, `libavcodec`, `libavformat`, `libpostproc`, `libde265`, `libdca`
- **Upstream Sources:**
  - GStreamer: https://gstreamer.freedesktop.org/src/
  - libde265: https://github.com/strukturag/libde265
  - libdca: https://www.videolan.org/developers/libdca.html
- **License:** LGPL-2.1+ / GPL-2.0+ / GPL-3.0 (per plugin/library)
- **Full License Text:** https://www.gnu.org/licenses/gpl-3.0.txt and https://www.gnu.org/licenses/old-licenses/lgpl-2.1.txt

### Written Offer for Corresponding Source Code
For at least three (3) years from the date of distribution of any Plethora
release containing these GPL/LGPL binaries, the complete corresponding source
code for the distributed binary versions is available on request by opening an
issue at https://github.com/melpomenex/plethora/issues specifying the release
tag and platform artifact.

---

## Vendored Rust Crates (`vendor/`)

### FSRS (`fsrs-rs`)
- **Component:** FSRS-7 spaced repetition scheduler
- **Source:** https://github.com/open-spaced-repetition/fsrs-rs
- **Vendored at:** `vendor/fsrs-rs-fsrs7/` (commit `47fb3af98d434dceda9cdd9c4f28d3dc10237054`, PR #426)
- **License:** BSD-3-Clause
- **Copyright:** Copyright (c) 2023, Open Spaced Repetition

```
BSD 3-Clause License

Copyright (c) 2023, Open Spaced Repetition

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### `burn-ndarray` (0.17.1)
- **Source:** https://github.com/tracel-ai/burn
- **Vendored at:** `vendor/burn-ndarray-0.17.1/`
- **License:** MIT OR Apache-2.0

### `macerator` (0.2.10)
- **Source:** https://github.com/tracel-ai/macerator
- **Vendored at:** `vendor/macerator-0.2.10/`
- **License:** MIT OR Apache-2.0

### `tauri-codegen` (2.6.3) & `wry` (0.55.1)
- **Source:** https://github.com/tauri-apps/tauri & https://github.com/tauri-apps/wry
- **Vendored at:** `vendor/tauri-codegen-2.6.3/`, `vendor/wry-0.55.1/`
- **License:** Apache-2.0 OR MIT

---

## Bundled / Downloaded Native Runtimes & Sidecars

| Component | Source | License |
|---|---|---|
| `whisper.cpp` | https://github.com/ggml-org/whisper.cpp | MIT |
| `sherpa-onnx` | https://github.com/k2-fsa/sherpa-onnx | Apache-2.0 |
| `onnxruntime` | https://github.com/microsoft/onnxruntime | MIT |
| Cactus (`needle` / `libcactus`) | https://huggingface.co/Cactus-Compute/cactus | See upstream repository license |
| `notebooklm-py` / Playwright / Chromium (optional bundle) | https://pypi.org/project/notebooklm-py/ | See upstream package licenses (MIT / Apache-2.0) |

---

## Frontend Libraries, Fonts & Media Assets

- **GIF decoder (`gif` 0.13.3):** Apache-2.0 OR MIT — see `src/themes/animatedImage/decoder/licenses/`.
- **Ebook-audiobook alignment (`@storyteller-platform/align`):** MIT — see `src/lib/ebookAudiobookAlignment/ATTRIBUTION.md`.
- **Legal-pad paper material (`Paper006`):** CC0-1.0 (ambientCG) — see `public/theme-materials/legal-pad/v1/LICENSE.txt`.
- **Fonts (`@fontsource/*`):** 60+ webfont packages declared in `package.json`; primarily licensed under SIL Open Font License 1.1, MIT, or Apache-2.0 (see each package's `LICENSE` in `node_modules/@fontsource/*`).
- **UI Sound Effects (`public/sounds/*`):** Audio effects including Kenney / GameSynth `.ogg` assets (CC0 / GameSynth terms) and generated `.wav`/`.mp3` UI cues.
