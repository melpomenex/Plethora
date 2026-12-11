## Why
The Linux AppImage reports native composer dictation as unavailable even when local Whisper and a microphone are present.

## What Changes
- Add explicit start/stop microphone capture on Linux via the local PipeWire audio service.
- Recognize bounded audio clips using the bundled whisper.cpp sidecar and already-installed compatible local Whisper models.
- Insert the result into the originating draft only, with no automatic downloads, Cloud Speech fallback, submission, or durable recording.
