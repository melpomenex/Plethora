import type { Scene } from "./types.ts";
import type { Pose } from "./render.ts";
import { validate, duration } from "./core.ts";
import { check, MAX_BYTES } from "./schema.ts";

export interface Snapshot {
  scene: Scene;
  time: number;
  camera?: Pose;
  prediction?: string;
  stage?: number;
  prompt?: string;
  model?: string;
  provider?: string;
  strategy?: string;
  past?: Scene[];
}
export function reopen(raw: string): Snapshot {
  check(raw.length <= MAX_BYTES * 10, "File too large");
  const data = JSON.parse(raw);
  if (!data?.scene) {const scene=validate(data);return {scene,time:scene.start??0};}
  const scene = validate(data.scene);
  const time = data.time ?? scene.start ?? 0;
  check(Number.isFinite(time) && time >= 0 && time <= duration(scene), "Invalid timestamp");
  const { camera, stage } = data;
  if (camera) {
    for (const a of [camera.eye, camera.target])
      check(
        Array.isArray(a) &&
          a.length === 3 &&
          a.every((x) => Number.isFinite(x) && Math.abs(x) < 1000000),
        "Invalid camera"
      );
    check(
      typeof camera.ortho === "boolean" &&
        Number.isFinite(camera.zoom) &&
        camera.zoom > 0.0001 &&
        camera.zoom < 100000,
      "Invalid zoom"
    );
  }
  check(!data.past || (Array.isArray(data.past) && data.past.length <= 8), "Invalid history");
  const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 4000) : "");
  return {
    scene,
    time,
    camera: camera || undefined,
    prediction: text(data.prediction),
    stage: Number.isInteger(stage) && stage >= 0 && stage < 5 ? stage : 0,
    prompt: text(data.prompt),
    provider: text(data.provider),
    model: text(data.model),
    strategy: text(data.strategy),
    past: (data.past || []).map(validate),
  };
}
const prefix = "plethora.spatial-lab.v1:";
let saveSeq = 0;

function storageKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k !== null && k.startsWith(prefix)) keys.push(k);
  }
  return keys;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: string }).name;
  const code = (err as { code?: number }).code;
  return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || code === 22 || code === 1014;
}

export function save(data: Snapshot) {
  const raw = JSON.stringify(data);
  reopen(raw);
  const key = `${prefix}${Date.now()}-${String(++saveSeq).padStart(4, "0")}`;
  try {
    localStorage.setItem(key, raw);
    return key;
  } catch (err) {
    if (!isQuotaError(err)) throw err;
    const oldKeys = storageKeys().sort();
    for (const oldKey of oldKeys) {
      try {
        localStorage.removeItem(oldKey);
        localStorage.setItem(key, raw);
        return key;
      } catch (retryErr) {
        if (!isQuotaError(retryErr)) throw retryErr;
      }
    }
    throw new Error("Could not save diagram snapshot: browser storage is full.");
  }
}
export function saved() {
  const items: { key: string; data: Snapshot }[] = [];
  try {
    for (const key of storageKeys().sort().reverse()) {
      try {
        items.push({ key, data: reopen(localStorage.getItem(key)!) });
      } catch {
        /* isolate corrupt records */
      }
    }
  } catch {
    /* storage unavailable in some private webviews */
  }
  return items;
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
