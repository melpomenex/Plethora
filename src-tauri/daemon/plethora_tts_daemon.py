#!/usr/bin/env python3
"""
Plethora TTS Daemon - Standardized Local OpenAI-Compatible Speech API
Supports real neural inference for Chatterbox Nano and Chatterbox Turbo.

Serving:
  - GET  /health
  - GET  /v1/models
  - GET  /v1/audio/voices
  - POST /v1/audio/voices  (Reference Audio Persistence & Voice Cloning)
  - POST /v1/audio/speech  (24 kHz Mono WAV / Streaming PCM Synthesis)
"""

import argparse
import base64
import http.server
import io
import json
import logging
import math
import os
import platform
import re
import shutil
import socketserver
import struct
import subprocess
import sys
import threading
import time
import uuid
import wave

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("plethora-tts-daemon")

SAMPLE_RATE = 24000
MAX_INPUT_CHARS = 500
VARIANT_NANO = "chatterbox-nano"
VARIANT_TURBO = "chatterbox-turbo"
SUPPORTED_VARIANTS = (VARIANT_NANO, VARIANT_TURBO)

STARTER_VOICES_BASE_URL = "https://raw.githubusercontent.com/devnen/Chatterbox-TTS-Server/main/voices"
STARTER_VOICE_NAMES = (
    "Abigail", "Adrian", "Alexander", "Alice", "Austin", "Axel", "Connor",
    "Cora", "Elena", "Eli", "Emily", "Everett", "Gabriel", "Gianna",
    "Henry", "Ian", "Jade", "Jeremiah", "Jordan", "Julian", "Layla",
    "Leonardo", "Michael", "Miles", "Olivia", "Ryan", "Taylor", "Thomas",
)


# ─────────────────────────────────────────────────────────────────────────────
# Hardware Acceleration Detection
# ─────────────────────────────────────────────────────────────────────────────

def detect_hardware(preferred_device=None):
    backend = preferred_device if preferred_device in ("cuda", "mps", "rocm", "cpu") else "cpu"
    vram_bytes = 0
    ram_bytes = 0

    try:
        if os.path.exists("/proc/meminfo"):
            with open("/proc/meminfo", "r") as f:
                for line in f:
                    if line.startswith("MemAvailable:") or line.startswith("MemTotal:"):
                        parts = line.split()
                        if len(parts) >= 2:
                            ram_bytes = int(parts[1]) * 1024
                            break
    except Exception as e:
        logger.debug("Failed reading /proc/meminfo: %s", e)

    try:
        import torch
        if torch.cuda.is_available():
            backend = "cuda"
            try:
                vram_bytes = torch.cuda.mem_get_info()[0]
            except Exception:
                pass
        elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
            backend = "mps"
            vram_bytes = ram_bytes
        elif hasattr(torch.version, "hip") and torch.version.hip:
            backend = "rocm"
    except ImportError:
        pass

    if backend == "cpu" and not preferred_device:
        if os.path.exists("/dev/nvidia0") or os.environ.get("CUDA_VISIBLE_DEVICES") or shutil.which("nvidia-smi"):
            backend = "cuda"
        elif sys.platform == "darwin" and platform.machine() in ("arm64", "aarch64"):
            backend = "mps"
            vram_bytes = ram_bytes
        elif os.path.exists("/dev/kfd") or shutil.which("rocm-smi"):
            backend = "rocm"

    logger.info("Hardware detected: backend=%s, vram_bytes=%d, ram_bytes=%d", backend, vram_bytes, ram_bytes)
    return {
        "backend": backend,
        "vram_free_bytes": vram_bytes,
        "ram_free_bytes": ram_bytes,
        "quantization": "int8" if backend == "cpu" else "fp16",
    }


def resolve_torch_device(backend):
    if backend == "cuda" or backend == "rocm":
        return "cuda"
    if backend == "mps":
        return "mps"
    return "cpu"


# ─────────────────────────────────────────────────────────────────────────────
# Audio Helpers
# ─────────────────────────────────────────────────────────────────────────────

def parse_wav_samples(raw_bytes):
    try:
        with wave.open(io.BytesIO(raw_bytes), "rb") as wf:
            nchannels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            framerate = wf.getframerate()
            nframes = wf.getnframes()
            frames = wf.readframes(nframes)
            if sampwidth == 2:
                samples = list(struct.unpack(f"<{nframes * nchannels}h", frames))
                if nchannels > 1:
                    samples = [
                        sum(samples[i:i + nchannels]) // nchannels
                        for i in range(0, len(samples), nchannels)
                    ]
                return samples, framerate
    except Exception as e:
        logger.debug("Non-WAV or failed wave parsing: %s", e)
    return [], SAMPLE_RATE


def pcm_to_wav_bytes(pcm_bytes, sample_rate=SAMPLE_RATE):
    out = io.BytesIO()
    with wave.open(out, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return out.getvalue()


def tensor_to_pcm16_bytes(audio_tensor):
    """Convert a 1D or [1, N] torch/numpy float audio array in [-1, 1] to 16-bit PCM bytes."""
    import torch

    if isinstance(audio_tensor, torch.Tensor):
        wav = audio_tensor.detach().cpu().float()
        if wav.ndim > 1:
            wav = wav.squeeze(0)
        wav = wav.clamp(-1.0, 1.0)
        pcm = (wav * 32767.0).to(torch.int16).numpy().tobytes()
        return pcm
    raise ValueError(f"Unsupported audio tensor type: {type(audio_tensor)}")


def normalize_and_save_reference_wav(raw_bytes, dest_path):
    """Normalize reference audio clip to mono 16-bit WAV for Chatterbox voice conditioning."""
    samples, src_rate = parse_wav_samples(raw_bytes)
    if not samples:
        # Store raw bytes directly if caller sent a non-WAV format (e.g. m4a/mp3/ogg)
        # that torchaudio/librosa can decode at synthesis time.
        with open(dest_path, "wb") as f:
            f.write(raw_bytes)
        return 0.0

    # Trim leading/trailing silence
    threshold = 350
    start_idx = 0
    while start_idx < len(samples) and abs(samples[start_idx]) < threshold:
        start_idx += 1
    end_idx = len(samples) - 1
    while end_idx > start_idx and abs(samples[end_idx]) < threshold:
        end_idx -= 1

    trimmed = samples[start_idx:end_idx + 1] if (end_idx - start_idx) >= int(src_rate * 0.4) else samples
    sum_sq = sum(s * s for s in trimmed)
    rms = math.sqrt(sum_sq / max(1, len(trimmed)))
    target_rms = 32767.0 * 0.1
    if rms > 0:
        gain = min(5.0, target_rms / rms)
        normalized = [max(-32768, min(32767, int(s * gain))) for s in trimmed]
    else:
        normalized = trimmed

    pcm = struct.pack(f"<{len(normalized)}h", *normalized)
    with wave.open(dest_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(src_rate)
        wf.writeframes(pcm)

    return len(normalized) / float(src_rate)


# ─────────────────────────────────────────────────────────────────────────────
# Lazy Chatterbox Model Engine (Nano & Turbo)
# ─────────────────────────────────────────────────────────────────────────────

class ChatterboxEngine:
    def __init__(self, model_variant=VARIANT_NANO, model_dir=None, backend="cpu"):
        self.model_variant = model_variant if model_variant in SUPPORTED_VARIANTS else VARIANT_NANO
        self.model_dir = model_dir
        self.backend = backend
        self.device = resolve_torch_device(backend)
        self.model = None
        self.sample_rate = SAMPLE_RATE
        self.loading = False
        self.loaded = False
        self.load_error = None
        self._load_lock = threading.Lock()
        self._synth_lock = threading.Lock()

    def start_background_load(self):
        thread = threading.Thread(target=self.ensure_loaded, daemon=True)
        thread.start()

    def ensure_loaded(self):
        if self.loaded:
            return True
        with self._load_lock:
            if self.loaded:
                return True
            self.loading = True
            self.load_error = None
            try:
                logger.info(
                    "Loading Chatterbox model variant=%s device=%s model_dir=%s",
                    self.model_variant,
                    self.device,
                    self.model_dir,
                )
                model = None
                if self.model_variant == VARIANT_NANO:
                    try:
                        from chatterbox.tts_nano import ChatterboxNanoTTS as Loader
                    except ImportError:
                        try:
                            from chatterbox.tts_turbo import ChatterboxTurboTTS as Loader
                        except ImportError:
                            from chatterbox.tts import ChatterboxTTS as Loader
                else:
                    try:
                        from chatterbox.tts_turbo import ChatterboxTurboTTS as Loader
                    except ImportError:
                        from chatterbox.tts import ChatterboxTTS as Loader

                # Choose effective device: auto-fall back to CPU if free VRAM is too low
                effective_device = self.device
                if effective_device == "cuda":
                    min_vram = 3_200_000_000 if self.model_variant == VARIANT_TURBO else 1_200_000_000
                    try:
                        import torch
                        if torch.cuda.is_available():
                            free_vram, _ = torch.cuda.mem_get_info()
                            if free_vram < min_vram:
                                logger.warning(
                                    "Only %.2f GiB free VRAM (< %.2f GiB required for %s); falling back to CPU.",
                                    free_vram / (1024 ** 3),
                                    min_vram / (1024 ** 3),
                                    self.model_variant,
                                )
                                effective_device = "cpu"
                    except Exception:
                        pass

                def _load_on(dev):
                    if self.model_dir and os.path.isdir(self.model_dir) and hasattr(Loader, "from_local"):
                        return Loader.from_local(self.model_dir, device=dev)
                    return Loader.from_pretrained(device=dev)

                try:
                    model = _load_on(effective_device)
                except Exception as load_exc:
                    if effective_device != "cpu" and "out of memory" in str(load_exc).lower():
                        logger.warning("GPU out of memory loading %s; retrying on CPU...", self.model_variant)
                        try:
                            import torch
                            if torch.cuda.is_available():
                                torch.cuda.empty_cache()
                        except Exception:
                            pass
                        effective_device = "cpu"
                        model = _load_on("cpu")
                    else:
                        raise

                self.device = effective_device
                self.backend = "cpu" if effective_device == "cpu" else self.backend
                self.model = model
                self.sample_rate = int(getattr(model, "sr", SAMPLE_RATE))
                self.loaded = True
                logger.info("Chatterbox model ready (variant=%s, sr=%d)", self.model_variant, self.sample_rate)
                return True
            except Exception as e:
                self.load_error = str(e)
                logger.error("Failed loading Chatterbox model: %s", e)
                return False
            finally:
                self.loading = False

    def synthesize_pcm(self, text, audio_prompt_path=None):
        """Run real serialized neural inference and return (pcm16_bytes, sample_rate)."""
        if not self.loaded:
            raise RuntimeError("MODEL_LOADING" if self.loading else (self.load_error or "MODEL_NOT_LOADED"))

        with self._synth_lock:
            kwargs = {}
            if audio_prompt_path and os.path.isfile(audio_prompt_path):
                kwargs["audio_prompt_path"] = audio_prompt_path
            wav_tensor = self.model.generate(text, **kwargs)
            return tensor_to_pcm16_bytes(wav_tensor), self.sample_rate


# ─────────────────────────────────────────────────────────────────────────────
# Voice Registry & Reference Audio Storage
# ─────────────────────────────────────────────────────────────────────────────

class VoiceRegistry:
    def __init__(self, storage_dir):
        self.storage_dir = storage_dir
        self.starter_dir = os.path.join(self.storage_dir, "starter")
        os.makedirs(self.storage_dir, exist_ok=True)
        os.makedirs(self.starter_dir, exist_ok=True)
        self.metadata_file = os.path.join(self.storage_dir, "voices.json")
        self.lock = threading.Lock()
        self.voices = self._load()

    def _starter_entries(self):
        entries = {
            "chatterbox-default": {
                "id": "chatterbox-default",
                "name": "Chatterbox Default",
                "description": "Default neural reading voice",
                "created_at": 1728000000,
                "is_builtin": True,
            },
            "chatterbox-expressive": {
                "id": "chatterbox-expressive",
                "name": "Chatterbox Expressive",
                "description": "Dynamic expressive narration voice",
                "created_at": 1728000000,
                "is_builtin": True,
            },
        }
        for name in STARTER_VOICE_NAMES:
            vid = f"chatterbox-voice-{name.lower()}"
            entries[vid] = {
                "id": vid,
                "name": name,
                "description": f"Curated reference voice ({name}) · MIT licensed",
                "created_at": 1728000000,
                "is_builtin": True,
                "starter_file": f"{name}.wav",
                "reference_url": f"{STARTER_VOICES_BASE_URL}/{name}.wav",
                "reference_audio_path": os.path.join(self.starter_dir, f"{name}.wav"),
            }
        return entries

    def _load(self):
        merged = self._starter_entries()
        if os.path.exists(self.metadata_file):
            try:
                with open(self.metadata_file, "r") as f:
                    saved = json.load(f)
                if isinstance(saved, dict):
                    merged.update(saved)
            except Exception as e:
                logger.error("Failed loading voices.json: %s", e)
        return merged

    def ensure_reference_audio(self, voice_record):
        """Ensure a starter voice's reference WAV is downloaded and cached on disk."""
        if not voice_record:
            return None
        path = voice_record.get("reference_audio_path")
        if path and os.path.isfile(path) and os.path.getsize(path) > 1024:
            return path
        url = voice_record.get("reference_url")
        if not url or not path:
            return None
        try:
            import urllib.request
            os.makedirs(os.path.dirname(path), exist_ok=True)
            tmp_path = f"{path}.tmp"
            logger.info("Downloading starter voice reference: %s", url)
            urllib.request.urlretrieve(url, tmp_path)
            if os.path.getsize(tmp_path) > 1024:
                os.replace(tmp_path, path)
                return path
            os.remove(tmp_path)
        except Exception as e:
            logger.warning("Failed downloading starter voice %s: %s", url, e)
        return None

    def _save(self):
        with open(self.metadata_file, "w") as f:
            json.dump(self.voices, f, indent=2)

    def list_voices(self):
        with self.lock:
            return list(self.voices.values())

    def get_voice(self, voice_id):
        with self.lock:
            return self.voices.get(voice_id)

    def register_voice(self, name, description, sample_bytes):
        voice_id = f"voice_{uuid.uuid4().hex[:12]}"
        ref_path = os.path.join(self.storage_dir, f"{voice_id}_ref.wav")
        duration = normalize_and_save_reference_wav(sample_bytes, ref_path)

        voice_record = {
            "id": voice_id,
            "name": name or f"Cloned Voice {voice_id[-4:]}",
            "description": description or (
                f"Cloned from {duration:.1f}s reference audio" if duration > 0 else "Cloned voice reference"
            ),
            "created_at": int(time.time()),
            "duration_sec": round(duration, 2),
            "latent_path": ref_path,
            "reference_audio_path": ref_path,
            "is_builtin": False,
        }

        with self.lock:
            self.voices[voice_id] = voice_record
            self._save()

        logger.info("Registered cloned voice reference: %s (%s)", voice_id, voice_record["name"])
        return voice_record


# ─────────────────────────────────────────────────────────────────────────────
# HTTP Handler (OpenAI-Compatible Speech & Voice API)
# ─────────────────────────────────────────────────────────────────────────────

class PlethoraTTSHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        logger.info("%s - - [%s] %s", self.client_address[0], self.log_date_time_string(), format % args)

    @property
    def registry(self):
        return self.server.voice_registry

    @property
    def hardware(self):
        return self.server.hardware

    @property
    def engine(self):
        return self.server.engine

    def _send_json(self, status_code, payload, extra_headers=None):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/")
        if path == "/health":
            self._send_json(200, {
                "status": "healthy" if self.engine.loaded or self.engine.loading else "degraded",
                "model": self.engine.model_variant,
                "model_variant": self.engine.model_variant,
                "model_loaded": self.engine.loaded,
                "loading": self.engine.loading,
                "load_error": self.engine.load_error,
                "backend": self.engine.backend,
                "vram_free_bytes": self.hardware["vram_free_bytes"],
                "ram_free_bytes": self.hardware["ram_free_bytes"],
                "quantization": self.hardware["quantization"],
                "warm": self.engine.loaded,
            })
        elif path == "/v1/models":
            models = []
            for variant in SUPPORTED_VARIANTS:
                models.append({
                    "id": variant,
                    "object": "model",
                    "created": 1728000000,
                    "owned_by": "local",
                    "active": variant == self.engine.model_variant,
                    "loaded": variant == self.engine.model_variant and self.engine.loaded,
                    "capabilities": {
                        "voice_cloning": True,
                        "streaming": True,
                        "paralinguistic_tags": True,
                        "formats": ["pcm", "wav"],
                        "max_input_chars": MAX_INPUT_CHARS,
                    },
                })
            self._send_json(200, {"object": "list", "data": models})
        elif path in ("/v1/audio/voices", "/v1/voices"):
            self._send_json(200, {"voices": self.registry.list_voices()})
        else:
            self._send_json(404, {"error": {"message": f"Endpoint not found: {self.path}", "type": "invalid_request_error"}})

    def do_POST(self):
        path = self.path.split("?")[0].rstrip("/")
        if path in ("/v1/audio/voices", "/v1/voices"):
            self._handle_voice_cloning()
        elif path == "/v1/audio/speech":
            self._handle_audio_speech()
        else:
            self._send_json(404, {"error": {"message": f"Endpoint not found: {self.path}", "type": "invalid_request_error"}})

    def _handle_voice_cloning(self):
        content_type = self.headers.get("Content-Type", "")
        content_len = int(self.headers.get("Content-Length", 0))
        raw_body = self.rfile.read(content_len)

        name = "Custom Voice"
        description = "Cloned speaker"
        audio_bytes = b""

        if "application/json" in content_type:
            try:
                data = json.loads(raw_body.decode("utf-8"))
                name = data.get("name", name)
                description = data.get("description", description)
                if "audio_base64" in data:
                    audio_bytes = base64.b64decode(data["audio_base64"])
            except Exception as e:
                self._send_json(400, {"error": {"message": f"Invalid JSON body: {e}", "type": "invalid_request_error"}})
                return
        elif "multipart/form-data" in content_type:
            match = re.search(r"boundary=(.+)", content_type)
            if match:
                boundary = match.group(1).strip().strip('"').encode("utf-8")
                parts = raw_body.split(b"--" + boundary)
                for part in parts:
                    if b"Content-Disposition" in part:
                        headers_blob, _, body_blob = part.partition(b"\r\n\r\n")
                        body_blob = body_blob.rstrip(b"\r\n")
                        header_text = headers_blob.decode("utf-8", errors="ignore")
                        if 'name="name"' in header_text:
                            name = body_blob.decode("utf-8", errors="ignore").strip()
                        elif 'name="description"' in header_text:
                            description = body_blob.decode("utf-8", errors="ignore").strip()
                        elif 'name="file"' in header_text or 'filename=' in header_text:
                            audio_bytes = body_blob

        if not audio_bytes or len(audio_bytes) < 100:
            self._send_json(
                400,
                {"error": {"message": "A valid reference audio sample is required.", "type": "invalid_request_error"}},
            )
            return

        voice = self.registry.register_voice(name, description, audio_bytes)
        self._send_json(201, voice)

    def _handle_audio_speech(self):
        content_len = int(self.headers.get("Content-Length", 0))
        raw_body = self.rfile.read(content_len)
        try:
            req = json.loads(raw_body.decode("utf-8"))
        except Exception as e:
            self._send_json(400, {"error": {"message": f"Invalid JSON: {e}", "type": "invalid_request_error"}})
            return

        text = (req.get("input") or "").strip()
        if not text:
            self._send_json(400, {"error": {"message": "Field 'input' is required", "type": "invalid_request_error"}})
            return

        if len(text) > MAX_INPUT_CHARS:
            self._send_json(
                400,
                {
                    "error": {
                        "message": f"Input length ({len(text)}) exceeds safe Chatterbox limit of {MAX_INPUT_CHARS} characters.",
                        "type": "invalid_request_error",
                    }
                },
            )
            return

        if not self.engine.loaded:
            if self.engine.load_error and not self.engine.loading:
                self._send_json(
                    503,
                    {
                        "error": {
                            "message": f"Chatterbox model failed to load: {self.engine.load_error}",
                            "type": "service_unavailable_error",
                        }
                    },
                    extra_headers={"Retry-After": "3"},
                )
            else:
                if not self.engine.loading:
                    self.engine.start_background_load()
                self._send_json(
                    503,
                    {
                        "error": {
                            "message": f"Chatterbox model ({self.engine.model_variant}) is still loading. Please retry shortly.",
                            "type": "service_unavailable_error",
                        }
                    },
                    extra_headers={"Retry-After": "2"},
                )
            return

        response_format = (req.get("response_format") or "wav").lower()
        voice_id = req.get("voice")
        voice_record = self.registry.get_voice(voice_id) if voice_id else None
        prompt_path = self.registry.ensure_reference_audio(voice_record)

        try:
            pcm_bytes, sample_rate = self.engine.synthesize_pcm(text, audio_prompt_path=prompt_path)
        except Exception as e:
            logger.error("Synthesis failed: %s", e)
            self._send_json(
                500,
                {"error": {"message": f"Chatterbox synthesis failed: {e}", "type": "internal_server_error"}},
            )
            return

        if response_format == "pcm":
            chunk_size = 4800
            self.send_response(200)
            self.send_header("Content-Type", f"audio/pcm;rate={sample_rate};channels=1")
            self.send_header("Transfer-Encoding", "chunked")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            try:
                for offset in range(0, len(pcm_bytes), chunk_size):
                    chunk = pcm_bytes[offset:offset + chunk_size]
                    self.wfile.write(f"{len(chunk):X}\r\n".encode("ascii"))
                    self.wfile.write(chunk)
                    self.wfile.write(b"\r\n")
                    self.wfile.flush()
                self.wfile.write(b"0\r\n\r\n")
                self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                logger.info("Client disconnected during PCM stream.")
            return

        wav_data = pcm_to_wav_bytes(pcm_bytes, sample_rate=sample_rate)
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(wav_data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(wav_data)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def main():
    parser = argparse.ArgumentParser(description="Plethora Local Chatterbox TTS Daemon")
    parser.add_argument("--port", type=int, default=0, help="Port to listen on (0 for ephemeral)")
    parser.add_argument("--host", type=str, default="127.0.0.1", help="Host interface")
    parser.add_argument("--voices-dir", type=str, default=None, help="Directory to store cloned voices")
    parser.add_argument("--model-dir", type=str, default=None, help="Directory containing model weights")
    parser.add_argument(
        "--model-variant",
        type=str,
        default=VARIANT_NANO,
        choices=list(SUPPORTED_VARIANTS),
        help="Chatterbox model variant to load",
    )
    parser.add_argument("--device", type=str, default=None, help="Preferred compute device (cuda/mps/rocm/cpu)")
    parser.add_argument("--port-file", type=str, default=None, help="Path to write bound port to")
    parser.add_argument("--no-autoload", action="store_true", help="Defer model loading until first request")
    args = parser.parse_args()

    hardware = detect_hardware(preferred_device=args.device)
    voices_dir = args.voices_dir or os.path.expanduser("~/.local/share/plethora/voices")
    registry = VoiceRegistry(voices_dir)
    engine = ChatterboxEngine(
        model_variant=args.model_variant,
        model_dir=args.model_dir,
        backend=hardware["backend"],
    )

    server = ThreadingHTTPServer((args.host, args.port), PlethoraTTSHandler)
    server.hardware = hardware
    server.voice_registry = registry
    server.engine = engine

    bound_host, bound_port = server.server_address
    logger.info("Plethora Chatterbox Daemon (%s) running on http://%s:%d", engine.model_variant, bound_host, bound_port)

    if args.port_file:
        try:
            with open(args.port_file, "w") as f:
                f.write(str(bound_port))
        except Exception as e:
            logger.error("Failed writing port file: %s", e)

    discovery_event = json.dumps({
        "event": "started",
        "host": bound_host,
        "port": bound_port,
        "backend": hardware["backend"],
        "model_variant": engine.model_variant,
    })
    print(f"PLETHORA_TTS_DAEMON_READY:{discovery_event}", flush=True)

    if not args.no_autoload:
        engine.start_background_load()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        logger.info("Shutting down daemon...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
