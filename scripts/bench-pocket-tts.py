#!/usr/bin/env python3
"""Opt-in Linux Pocket TTS release smoke test and benchmark."""

import argparse
import array
import contextlib
import hashlib
import http.client
import json
import os
import platform
import re
import resource
import shutil
import signal
import socket
import statistics
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
RESOURCES = ROOT / "src-tauri/resources/pocket-tts"
ENGLISH_MODELS = (
    "english", "english_18m_2026-10", "english_18m_refl_2026-10",
    "english_7m_2026-10", "english_7m_refl_2026-10",
    "english_2m_2026-10", "english_2m_refl_2026-10",
)
LANGUAGE_FIXTURES = {
    "en": ("alba", "By 10:30 a.m., Dr. Morgan had read 17 pages of the report."),
    "fr": ("estelle", "Le train pour Toulouse part à dix heures et demie."),
    "de": ("juergen", "Der nächste Zug nach Berlin fährt um zehn Uhr dreißig."),
    "es": ("lola", "El próximo tren para Madrid sale a las diez y media."),
    "it": ("giovanni", "Il prossimo treno per Roma parte alle dieci e mezza."),
    "pt": ("rafael", "O próximo trem para São Paulo parte às dez e meia."),
    "nl": ("daan", "De volgende trein naar Utrecht vertrekt om half elf."),
}
PARAGRAPH = (
    "The public library measured foot traffic for six months. On Saturday, "
    "the doors opened early for a workshop on urban wildlife. Visitors used "
    "field guides, compared notes, and drew a map of nesting sites. "
    "In one survey, thirty-seven of fifty readers identified a new species. "
    "Staff published the findings and scheduled a second workshop for June."
)
ARTICLE = (
    PARAGRAPH + " The project began in a neighborhood along the river. "
    "Several schools volunteered to help and provided notebooks and pencils. "
    "One team tracked changes in water level while another counted visitors. "
    "The work will continue next year, with a grant to support local educators."
)
TEXTBOOK = (
    "A rectangular garden has a width of four meters and a length of seven meters. "
    "To find its area, multiply four by seven. The result is twenty-eight square meters. "
    "To determine the perimeter, add the width and length and then multiply by two. "
    "This gives a perimeter of twenty-two meters."
)
WORKLOADS = {
    "paragraph": PARAGRAPH,
    "article": "\n\n".join([ARTICLE, PARAGRAPH, TEXTBOOK]),
    "textbook": TEXTBOOK,
    "chapter": "\n\n".join([ARTICLE, PARAGRAPH, TEXTBOOK] * 6),
}
PCM_CHANNELS = 1
PCM_RATE = 24_000
PCM_PREVIEW_BYTES = PCM_RATE // 10 * 2
PER_TRIAL_TIMEOUT = 240


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def matches_asset(path, expected_bytes, expected_sha256):
    if not path.is_file() or path.stat().st_size != expected_bytes:
        return False
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest() == expected_sha256


def prepare_asset(path, definition, download):
    size, digest = definition["bytes"], definition["sha256"]
    if matches_asset(path, size, digest):
        return
    if not download:
        raise ValueError(f"Missing or invalid asset {path}. Run with --prepare first.")
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(path.suffix + ".partial")
    try:
        hub_dir = Path(os.environ.get("HF_HOME", Path.home() / ".cache/huggingface")) / "hub"
        cached = hub_dir / "models--kyutai--pocket-tts-without-voice-cloning/blobs" / digest
        if matches_asset(cached, size, digest):
            shutil.copyfile(cached, partial)
            partial.replace(path)
            return
        url = definition["url"]
        try:
            source = urllib.request.urlopen(url, timeout=60)
        except urllib.error.HTTPError as error:
            if error.code != 403:
                raise
            # Refresh an expired CDN redirect without changing the identified asset.
            source = urllib.request.urlopen(f"{url}?download=true&request={time.time_ns()}", timeout=60)
        with source, partial.open("wb") as file:
            size_written = 0
            while chunk := source.read(1024 * 1024):
                size_written += len(chunk)
                if size_written > size:
                    raise ValueError(f"Larger than expected: {definition['url']}")
                file.write(chunk)
        if not matches_asset(partial, size, digest):
            raise ValueError(f"Asset verification failed: {definition['url']}")
        partial.replace(path)
    finally:
        partial.unlink(missing_ok=True)


def model_inputs(directory, model, embeddings, download):
    config_id = model["configId"]
    voice, prompt = LANGUAGE_FIXTURES[model["language"]]
    public_model = model["weight"]
    tokenizer = model["tokenizer"]
    embedding = {**embeddings[config_id][voice]}
    embedding["url"] = (
        "https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/"
        f"{model['embeddingRevision']}/languages/{config_id}/embeddings/{voice}.safetensors"
    )
    weights_path = directory / (public_model["sha256"] + ".safetensors")
    tokenizer_path = directory / (tokenizer["sha256"] + Path(tokenizer["url"]).suffix)
    voice_path = directory / (embedding["sha256"] + ".safetensors")
    for path, definition in ((weights_path, public_model), (tokenizer_path, tokenizer), (voice_path, embedding)):
        prepare_asset(path, definition, download)
    config = (RESOURCES / "configs" / f"{config_id}.yaml").read_text(encoding="utf-8")
    config = re.sub(r"^weights_path: .+$", lambda _: f"weights_path: {json.dumps(str(weights_path))}", config, flags=re.M)
    config = re.sub(r"^weights_path_without_voice_cloning: .+\n", "", config, flags=re.M)
    config = re.sub(r"^( +tokenizer_path: ).+$", lambda m: m[1] + json.dumps(str(tokenizer_path)), config, flags=re.M)
    config_path = directory / f"{config_id}-offline.yaml"
    config_path.write_text(config, encoding="utf-8")
    return config_path, voice_path, prompt


def read_pcm(wav, streaming):
    if len(wav) < 46:
        raise ValueError("Empty or incomplete WAV.")
    riff, total, kind, fmt, fmt_size, codec, channels, rate, byte_rate, frame, bits, data, size = struct.unpack(
        "<4sI4s4sIHHIIHH4sI", wav[:44]
    )
    expected = (b"RIFF", b"WAVE", b"fmt ", 16, 1, PCM_CHANNELS, PCM_RATE, PCM_RATE * 2, 2, 16, b"data")
    if (riff, kind, fmt, fmt_size, codec, channels, rate, byte_rate, frame, bits, data) != expected:
        raise ValueError("Unexpected Pocket TTS WAV format.")
    samples = array.array("h", wav[44:])
    if sys.byteorder != "little":
        samples.byteswap()
    if not streaming and (len(samples) * 2 != size or size + 36 != total):
        raise ValueError("Completed WAV size does not match header.")
    return samples


def measure_pcm(samples):
    peak = max(map(abs, samples))
    if peak < 100:
        raise ValueError("Output was effectively silent.")
    frame_samples = PCM_RATE // 50
    frames = range(0, len(samples) - frame_samples + 1, frame_samples)
    silent_frames = sum(
        sum(x * x for x in samples[i:i + frame_samples]) < 100**2 * frame_samples
        for i in frames
    )
    return {
        "audio_s": round(len(samples) / PCM_RATE, 3),
        "peak_pcm": peak,
        "clipped_samples": sum(abs(sample) >= 32767 for sample in samples),
        "quiet_frame_fraction": round(silent_frames / len(frames), 4) if frames else 0,
    }


def cpu_name():
    for line in Path("/proc/cpuinfo").read_text().splitlines():
        if line.startswith("model name"):
            return line.partition(":")[2].strip()
    return platform.machine()


def ensure_private_network():
    if {name for _, name in socket.if_nameindex()} != {"lo"}:
        raise ValueError("Run inference in a private network namespace: see docs/pocket-tts-benchmarks.md.")


def cli_trial(command, stdin_text, env, output, streaming, *, cancel=False):
    with tempfile.TemporaryFile() as errors:
        start = time.perf_counter()
        stdout = subprocess.PIPE if streaming else subprocess.DEVNULL
        with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=stdout, stderr=errors, env=env) as process:
            try:
                process.stdin.write(stdin_text.encode())
                process.stdin.close()
                first_playable = None
                cancel_start = None
                if streaming:
                    prefix = process.stdout.read(44 + PCM_PREVIEW_BYTES)
                    if len(prefix) >= 44 + PCM_PREVIEW_BYTES:
                        first_playable = time.perf_counter() - start
                    if cancel and first_playable is not None:
                        cancel_start = time.perf_counter()
                        process.kill()
                    wav = prefix + process.stdout.read()
                _, status, usage = os.wait4(process.pid, 0)
                process.returncode = os.waitstatus_to_exitcode(status)
                done = time.perf_counter()
            except BaseException:
                process.kill()
                raise
        if cancel_start is not None and process.returncode == -signal.SIGKILL:
            return {
                "first_playable_s": round(first_playable, 4),
                "cancellation_s": round(done - cancel_start, 4),
            }
        if process.returncode != 0:
            errors.seek(0)
            raise ValueError(f"Exit {process.returncode}: {errors.read().decode(errors='replace').strip()}")
        if not streaming:
            wav = output.read_bytes()
            first_playable = done - start
        if first_playable is None:
            raise ValueError("Stream ended before it contained a playable buffer.")
        if cancel:
            raise ValueError("Process exited before cancellation could be measured.")
    audio = measure_pcm(read_pcm(wav, streaming))
    if streaming:
        # Save a regular WAV for local listening and ffprobe.
        fixed = wav[:4] + struct.pack("<I", len(wav) - 8) + wav[8:40] + struct.pack("<I", len(wav) - 44) + wav[44:]
        output.write_bytes(fixed)
    elapsed = done - start
    cpu = usage.ru_utime + usage.ru_stime
    return {
        "elapsed_s": round(elapsed, 4),
        "first_playable_s": round(first_playable, 4),
        "cpu_s": round(cpu, 4),
        "cpu_percent": round(100 * cpu / elapsed, 1),
        "peak_rss_kib": usage.ru_maxrss,
        "audio_per_wall_s": round(audio["audio_s"] / elapsed, 3),
        **audio,
    }


def server_sample(port, text):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=PER_TRIAL_TIMEOUT)
    data = urllib.parse.urlencode({"text": text})
    try:
        start = time.perf_counter()
        connection.request("POST", "/tts", data, {"Content-Type": "application/x-www-form-urlencoded"})
        with connection.getresponse() as response:
            if response.status != 200:
                raise ValueError(f"Unexpected /tts status {response.status}: {response.read()!r}")
            prefix = response.read(44 + PCM_PREVIEW_BYTES)
            first_playable = time.perf_counter() - start
            wav = prefix + response.read()
        elapsed = time.perf_counter() - start
    finally:
        connection.close()
    audio = measure_pcm(read_pcm(wav, streaming=True))
    return {
        "elapsed_s": round(elapsed, 4),
        "first_playable_s": round(first_playable, 4),
        "audio_per_wall_s": round(audio["audio_s"] / elapsed, 3),
        **audio,
    }


def server_trials(native, model_inputs, env, count):
    config, voice, prompt = model_inputs
    args = [
        native, "serve", "--host", "127.0.0.1", "--port", "0", "--config", config,
        "--default-voice", voice,
    ]
    start = time.perf_counter()
    with tempfile.TemporaryDirectory() as temporary:
        log = Path(temporary) / "server.log"
        with log.open("wb") as sink:
            process = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=sink, env=env)
        try:
            while True:
                current_log = log.read_text(errors="replace")
                if ready := re.search(r"Server running on http://127\.0\.0\.1:(\d+)", current_log):
                    port = int(ready[1])
                    break
                if process.poll() is not None:
                    raise ValueError(f"Private server failed to start: {current_log.strip()}")
                time.sleep(0.01)
            ready_s = time.perf_counter() - start
            samples = [server_sample(port, prompt) for _ in range(count)]
            rss = re.search(r"^VmRSS:\s+(\d+)", Path(f"/proc/{process.pid}/status").read_text(), flags=re.M)
            return {
                "model_load_s": round(ready_s, 4),
                "steady_rss_kib": int(rss[1]) if rss else None,
                "trials": samples,
            }
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


def summarize(trials):
    return {metric: round(statistics.median(trial[metric] for trial in trials), 4) for metric in trials[0]}


def words(text):
    text = re.sub(r"\b([ap])\.m\.", r"\1m", text.casefold())
    text = re.sub(r"\bdr\.", "doctor", text)
    return re.findall(r"\w+(?:'\w+)?", text)


def word_errors(reference, hypothesis):
    expected, actual = words(reference), words(hypothesis)
    distances = list(range(len(actual) + 1))
    for i, reference_word in enumerate(expected, 1):
        next_row = [i]
        for j, hypothesis_word in enumerate(actual, 1):
            next_row.append(min(
                distances[j] + 1, next_row[-1] + 1,
                distances[j - 1] + int(reference_word != hypothesis_word),
            ))
        distances = next_row
    return {"errors": distances[-1], "reference_words": len(expected), "wer": round(distances[-1] / len(expected), 4)}


def evaluate(args):
    ensure_private_network()
    reports = json.loads(args.evaluate.read_text(encoding="utf-8"))
    results = []
    for row in reports["rows"]:
        if row["mode"] == "f32-file" and row["model"] != "legacy-english":
            # Use the corresponding native pipe sample for each workload.
            continue
        if row["model"] != "legacy-english" and not row["model"].startswith("english"):
            continue
        workload = row["workload"]
        reference = LANGUAGE_FIXTURES["en"][1] if workload == "sentence" else WORKLOADS[workload]
        wav = args.work_dir / "audio" / f"{row['model']}-{row['mode']}-{workload}.wav"
        with tempfile.TemporaryDirectory() as temporary:
            source = Path(temporary) / "audio.wav"
            transcript = Path(temporary) / "transcript"
            subprocess.run([
                "ffmpeg", "-v", "error", "-nostdin", "-i", wav, "-ar", "16000", "-ac", "1", source,
            ], check=True, timeout=PER_TRIAL_TIMEOUT)
            subprocess.run([
                args.whisper, "--no-gpu", "--threads", str(args.threads), "--language", "en",
                "--output-txt", "--output-file", transcript, "--model", args.whisper_model, "--file", source,
            ], check=True, timeout=PER_TRIAL_TIMEOUT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            hypothesis = transcript.with_suffix(".txt").read_text(encoding="utf-8").strip()
        results.append({
            "model": row["model"], "mode": row["mode"], "workload": workload,
            "hypothesis": hypothesis, **word_errors(reference, hypothesis),
        })
        print(f"Transcribed {wav.name}", file=sys.stderr, flush=True)
    print(json.dumps(results, indent=2))
    return 0


def select_models(args):
    catalog = read_json(ROOT / "src/api/tts/pocketCatalog.json")
    models = {model["id"]: model for model in catalog["models"]}
    return [models[id] for id in args.model or ENGLISH_MODELS]


@contextlib.contextmanager
def trial_deadline():
    def timeout(*_):
        raise TimeoutError("Pocket TTS benchmark timed out.")
    previous = signal.signal(signal.SIGALRM, timeout)
    signal.alarm(PER_TRIAL_TIMEOUT)
    try:
        yield
    finally:
        signal.alarm(0)
        signal.signal(signal.SIGALRM, previous)


def measure(args, models, inputs):
    ensure_private_network()
    runtime = read_json(RESOURCES / "runtime.json")
    arch = platform.machine()
    artifact = next(x for x in runtime["artifacts"] if x["target"] == f"{arch}-unknown-linux-gnu")
    if not matches_asset(args.native, artifact["executableBytes"], artifact["executableSha256"]):
        raise ValueError(f"Native executable does not match pinned {runtime['release']} artifact.")
    version = subprocess.check_output([args.native, "--version"], text=True).strip()
    if version != f"pocket-tts {runtime['executableVersion']}":
        raise ValueError(f"Unexpected native executable version: {version}")
    env = os.environ | {
        "RAYON_NUM_THREADS": str(args.threads), "OMP_NUM_THREADS": str(args.threads),
        "MKL_NUM_THREADS": str(args.threads), "HF_HUB_OFFLINE": "1", "FIRST_CHUNK_LENGTH_SECONDS": "0",
        "POCKET_TTS_SEED": "42",
    }
    audio_dir = args.work_dir / "audio"
    audio_dir.mkdir(exist_ok=True)
    rows, servers, errors, skipped, pcm_comparison = [], {}, [], [], {}
    load_before = os.getloadavg()

    def record(model_id, mode, workload, text, command):
        output = audio_dir / f"{model_id}-{mode}-{workload}.wav"
        streaming = mode.endswith("pipe")
        args_out = [*command, "--output-path", "-" if streaming else output]
        try:
            trials = []
            for _ in range(args.trials):
                with trial_deadline():
                    trials.append(cli_trial(args_out, text, env, output, streaming))
            rows.append({
                "model": model_id, "mode": mode, "workload": workload,
                "median": summarize(trials), "trials": trials,
            })
        except (OSError, ValueError, TimeoutError) as error:
            errors.append({"model": model_id, "mode": mode, "workload": workload, "error": str(error)})
        print(f"{model_id} {mode} {workload}", file=sys.stderr, flush=True)

    for model in models:
        id = model["id"]
        config, voice, prompt = inputs[id]
        prefix = [args.native, "generate", "--text", "-", "--config", config, "--voice", voice]
        for workload in args.workload:
            if workload != "sentence" and model["language"] != "en":
                continue
            content = prompt if workload == "sentence" else WORKLOADS[workload]
            record(id, "f32-pipe", workload, content, prefix)
            if workload == "sentence":
                if model.get("supportsInt8", True):
                    record(id, "int8-pipe", workload, content, [*prefix, "--quantize"])
                else:
                    skipped.append({"model": id, "mode": "int8-pipe", "reason": "Catalog marks int8 incompatible."})
                record(id, "f32-file", workload, content, prefix)
                successful_modes = {
                    row["mode"] for row in rows if row["model"] == id and row["workload"] == "sentence"
                }
                if {"f32-pipe", "f32-file"} <= successful_modes:
                    pipe_pcm = read_pcm((audio_dir / f"{id}-f32-pipe-sentence.wav").read_bytes(), streaming=False)
                    file_pcm = read_pcm((audio_dir / f"{id}-f32-file-sentence.wav").read_bytes(), streaming=False)
                    pcm_comparison[id] = {
                        "pipe_samples": len(pipe_pcm), "file_samples": len(file_pcm),
                        "max_sample_delta": max(abs(p - f) for p, f in zip(pipe_pcm, file_pcm)),
                    }
        if args.server:
            try:
                with trial_deadline():
                    servers[id] = server_trials(args.native, inputs[id], env, args.trials)
            except (OSError, ValueError, TimeoutError) as error:
                errors.append({"model": id, "mode": "serve", "error": str(error)})

    if args.legacy:
        for workload in args.workload:
            text = LANGUAGE_FIXTURES["en"][1] if workload == "sentence" else WORKLOADS[workload]
            # The old Plethora adapter used a new process, a built-in voice and a completed WAV.
            record("legacy-english", "f32-file", workload, "", [
                args.legacy, "generate", "--text", text, "--voice", "alba",
            ])

    cancellation = None
    if "english" in inputs:
        config, voice, _ = inputs["english"]
        command = [args.native, "generate", "--text", "-", "--config", config, "--voice", voice, "--output-path", "-"]
        try:
            with trial_deadline():
                cancellation = cli_trial(command, WORKLOADS["chapter"], env, audio_dir / "cancelled.wav", True, cancel=True)
        except (OSError, ValueError, TimeoutError) as error:
            errors.append({"model": "english", "mode": "cancellation", "error": str(error)})

    summary = {
        "runtime": runtime["release"], "native_version": version, "architecture": arch,
        "cpu": cpu_name(), "os": platform.platform(), "threads": args.threads,
        "load_before": load_before, "load_after": os.getloadavg(),
        "runtime_download_bytes": artifact["bytes"], "native_executable_bytes": artifact["executableBytes"],
        "model_assets": {
            model["id"]: {
                "weight": model["weight"], "tokenizer": model["tokenizer"],
                "voice": LANGUAGE_FIXTURES[model["language"]][0], "embedding_revision": model["embeddingRevision"],
            }
            for model in models
        },
        "network": "isolated loopback", "rows": rows, "servers": servers,
        "f32_pipe_file_pcm": pcm_comparison,
        "native_cli_cancellation": cancellation, "errors": errors, "skipped": skipped,
    }
    print(json.dumps(summary, indent=2))
    return int(bool(errors))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prepare", action="store_true", help="Download and verify only the selected public model assets.")
    parser.add_argument("--work-dir", type=lambda p: Path(p).resolve(), required=True)
    parser.add_argument("--native", type=lambda p: Path(p).resolve())
    parser.add_argument("--legacy", type=lambda p: Path(p).resolve())
    parser.add_argument("--evaluate", type=Path, help="Transcribe samples from an existing benchmark JSON report.")
    parser.add_argument("--whisper", type=Path, help="Local whisper.cpp executable used with --evaluate.")
    parser.add_argument("--whisper-model", type=Path, help="Local English whisper.cpp model used with --evaluate.")
    parser.add_argument("--model", action="append", help="Official model ID, repeat for multiple. Defaults to English and its six small variants.")
    parser.add_argument("--workload", choices=("sentence", *WORKLOADS), action="append")
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--trials", type=int, default=3)
    parser.add_argument("--server", action="store_true", help="Also exercise upstream warm HTTP inference in the private namespace.")
    args = parser.parse_args()
    if args.threads < 1 or args.trials < 1:
        parser.error("--threads and --trials must be positive.")
    if args.evaluate and (not args.whisper or not args.whisper_model):
        parser.error("--evaluate requires --whisper and --whisper-model.")
    if not args.prepare and not args.evaluate and not args.native:
        parser.error("--native is required for inference.")
    args.workload = args.workload or ["sentence", "paragraph"]
    try:
        if args.evaluate:
            return evaluate(args)
        models = select_models(args)
        embeddings = read_json(RESOURCES / "embeddings.json")
        inputs = {
            model["id"]: model_inputs(args.work_dir / "assets", model, embeddings, args.prepare)
            for model in models
        }
        return 0 if args.prepare else measure(args, models, inputs)
    except (KeyError, OSError, ValueError, StopIteration, subprocess.SubprocessError) as error:
        print(f"Pocket TTS benchmark: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
