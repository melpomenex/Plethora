"""Pinned Qwen local Queue scoring. Only starts after a real synthetic inference."""
import gc
import hmac
import json
import math
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

INSTRUCTION = ("Given a learner's study goal, find material that directly teaches the goal or a substantial part of it. "
               "A passing mention or shared vocabulary is not enough.")
PREFIX = ('<|im_start|>system\nJudge whether the Document meets the requirements based on the Query and the Instruct provided. '
          'Note that the answer can only be "yes" or "no".<|im_end|>\n<|im_start|>user\n')
SUFFIX = '<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'
TOKEN = os.environ.pop("PLETHORA_QWEN_KEY")
torch.set_num_threads(min(6, os.cpu_count() or 1))
torch.set_num_interop_threads(1)

tokenizer = AutoTokenizer.from_pretrained(sys.argv[1], local_files_only=True, trust_remote_code=False)
tokenizer.padding_side = 'left'
prefix = tokenizer.encode(PREFIX, add_special_tokens=False)
suffix = tokenizer.encode(SUFFIX, add_special_tokens=False)
yes, no = (tokenizer.convert_tokens_to_ids(word) for word in ("yes", "no"))
assert yes != no and yes != tokenizer.unk_token_id and no != tokenizer.unk_token_id

def source(text):
    # Keep model control tokens out of library content / user goals.
    return text.replace("<|", "‹|")

@torch.inference_mode()
def score(model, device, goal, docs):
    rows = [prefix + tokenizer.encode(f'<Instruct>: {INSTRUCTION}\n<Query>: {source(goal)}\n<Document>: {source(doc)}',
                                     add_special_tokens=False, truncation=True, max_length=3072) + suffix for doc in docs]
    scores = []
    for first in range(0, len(rows), 4):
        batch = tokenizer.pad({"input_ids": rows[first:first+4]}, return_tensors="pt").to(device)
        hidden = model.model(**batch, use_cache=False).last_hidden_state[:, -1, :]
        # Only the two yes / no logits are needed. Avoid allocating a full
        # vocabulary projection on every forward, including Transformers 4.
        weights = model.get_output_embeddings().weight[[no, yes]]
        logits = torch.nn.functional.linear(hidden, weights)
        scores.extend(torch.softmax(logits.float(), dim=1)[:, 1].cpu().tolist())
    if not all(math.isfinite(s) and 0 <= s <= 1 for s in scores):
        raise ValueError("Invalid score")
    return scores

def load(device):
    dtype = torch.float32 if device == "cpu" else torch.float16
    model = AutoModelForCausalLM.from_pretrained(sys.argv[1], torch_dtype=dtype,
        local_files_only=True, trust_remote_code=False, use_safetensors=True,
        attn_implementation="sdpa").eval().to(device)
    unrelated, related = score(model, device, "Learn how plants perform photosynthesis.", [
        "Table tennis uses games of eleven points and service rotation.",
        "Photosynthesis converts light to chemical energy, producing sugars from carbon dioxide and water."
    ])
    if related <= unrelated:
        raise RuntimeError("Local Qwen readiness inference failed")
    return model

# Backend detection is only a hint. A real forward pass decides what Plethora reports.
def accelerator_candidates():
    if torch.cuda.is_available():
        yield "cuda"
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        yield "mps"

model, device = None, "cpu"
for candidate in accelerator_candidates():
    try:
        model = load(candidate)
        device = candidate
        break
    except (RuntimeError, MemoryError, NotImplementedError, ValueError):
        # Drop the failed runtime before reclaiming any partially created tensors.
        pass
    gc.collect()
    try:
        if candidate == "cuda":
            torch.cuda.empty_cache()
        elif candidate == "mps":
            torch.mps.empty_cache()
    except RuntimeError:
        pass
if model is None:
    model = load("cpu")

kind = "cpu" if device == "cpu" else "gpu"
worker = threading.Lock()

class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 4
    slots = threading.BoundedSemaphore(4)
    def process_request(self, request, client_address):
        if not self.slots.acquire(False):
            self.shutdown_request(request)
            return
        super().process_request(request, client_address)
    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(5)
        super().setup()
    def log_message(self, *_):
        pass
    def reply(self, code, body):
        data = json.dumps(body, allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def authorized(self):
        key = self.headers.get("Authorization", "").encode("utf-8")
        return hmac.compare_digest(key, ("Bearer " + TOKEN).encode())
    def do_GET(self):
        if not self.authorized():
            return self.reply(401, {})
        if self.path != "/health":
            return self.reply(404, {})
        self.reply(200, {"model": "qwen", "ready": True, "device": kind})
    def do_POST(self):
        if not self.authorized():
            return self.reply(401, {})
        if self.path != "/v1/rerank":
            return self.reply(404, {})
        if not worker.acquire(False):
            return self.reply(429, {})
        try:
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 384 * 1024:
                    return self.reply(400, {})
                data = json.loads(self.rfile.read(length))
                goal, docs = data["goal"], data["documents"]
                assert isinstance(goal, str) and 0 < len(goal) <= 1024 and goal.strip()
                assert isinstance(docs, list) and 0 < len(docs) <= (8 if kind == "cpu" else 20)
                assert all(isinstance(doc, str) and 0 < len(doc) <= 4096 for doc in docs)
            except (ValueError, KeyError, AssertionError, TypeError):
                return self.reply(400, {})
            try:
                scores = score(model, device, goal, docs)
            except (RuntimeError, ValueError, MemoryError):
                return self.reply(503, {})
            self.reply(200, {"scores": scores})
        finally:
            worker.release()

Server(("127.0.0.1", 8002), Handler).serve_forever()
