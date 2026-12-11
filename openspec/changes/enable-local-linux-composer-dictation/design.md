## Setup

In **Settings → Audio Transcription**, install a local Whisper model. **English Fast (Distil)** supports English. **Multilingual Fast** (base) and **Multilingual Balanced** (small) allow other Whisper-supported composer locales. The app does not download a model automatically. The desktop needs a running local PipeWire session and its system `pw-record` utility. No additional service credentials are used.

## Data and limits

The renderer requests capability without starting any capture. Explicit start on the main surface holds the shared recorder lease and opens one native capture, which reads up to one minute of mono audio into memory. The native command chooses fixed system/packaged executable paths and fixed flags; the renderer cannot provide arbitrary executable paths or audio source arguments. Stop releases capture and passes a WAV stream to the existing packaged Whisper CLI over stdin. Its bounded stdout returns final text into the unchanged draft. Audio is never written to a file or sent over a network. Process ownership, time limits and cancellation prevent stale audio/transcripts from attaching to the next step. No saved model settings are changed.

## Verification boundary

Frontend IPC and dictation tests and an offline synthetic WAV passed. This does not qualify a physical microphone, driver, or a user's preferred device/routing configuration. The final packaged capability uses an isolated fixture; it deliberately does not capture the person's audio.
