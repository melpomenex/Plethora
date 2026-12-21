import { openDB } from "idb";
import { type Settings, messages, profile } from "./protocol";
import type { Capture } from "./Viewer";
export type Result = {
  id: string;
  prompt: string;
  effective?: string;
  config: Settings;
  date: string;
  raw: string;
  syntaxAttempt?: {
    raw: string;
    effective: string;
    error: string;
    inference?: Result["inference"];
  };
  asset?: string;
  error?: string;
  stats?: any;
  worker?: any;
  inference?: any;
  totalMs?: number;
  fps?: number;
  renderMs?: number;
  capture?: Capture;
  review?: string;
  notes?: string;
  rating?: number;
  evaluation?: any;
  parent?: string;
  caseId?: string;
  structured?: {
    scene?: import("../../../src/lib/visuals/three/types").Scene;
    ms?: number;
    message?: string;
  };
};
export async function request(
  action: string,
  cfg: Settings,
  key: string,
  prompt: string,
  signal: AbortSignal,
  update: (v: any) => void,
  images?: string[]
) {
  const headers = { "Content-Type": "application/json" };
  const session = await fetch("/__dust/session", { method: "POST", signal, headers, body: "{}" });
  if (!session.ok) throw Error("Use http://127.0.0.1:5273");
  const res = await fetch("/__dust/job", {
    method: "POST",
    signal,
    headers: { ...headers, "x-dust": (await session.json()).token },
    body: JSON.stringify({ action, cfg, key, prompt, images }),
  });
  if (!res.ok || !res.body) throw Error("Bridge unavailable");
  let pending = "";
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    pending += value ?? "";
    const lines = pending.split("\n");
    pending = done ? "" : lines.pop()!;
    for (const line of lines)
      if (line) {
        const event = JSON.parse(line);
        if (event.error) throw Error(event.error);
        update(event);
      }
    if (done) break;
  }
}
const database = () =>
  openDB("plethora-spatial-lab", 1, {
    upgrade(db) {
      db.createObjectStore("dust");
    },
  });
async function transact(
  fn: (store: import("idb").IDBPObjectStore<unknown, ["dust"], "dust", "readwrite">) => void
) {
  const db = await database();
  try {
    const tx = db.transaction("dust", "readwrite");
    fn(tx.store);
    await tx.done;
  } finally {
    db.close();
  }
}
export async function persist(r: Result) {
  const { asset, raw, capture, structured, syntaxAttempt, ...meta } = r;
  await transact((store) => {
    store.put(r, "record:" + r.id);
    store.put({ ...meta, thumb: capture?.views.at(-1) }, "index:" + r.id);
  });
}
export async function list() {
  const db = await database();
  try {
    return await db.getAll("dust", IDBKeyRange.bound("index:", "index;"));
  } finally {
    db.close();
  }
}
export async function load(id: string): Promise<Result> {
  const db = await database();
  try {
    return await db.get("dust", "record:" + id);
  } finally {
    db.close();
  }
}
export const remove = (id: string) =>
  transact((store) => {
    store.delete("index:" + id);
    store.delete("record:" + id);
  });
export const details = (r: Result) => ({
  ...r,
  asset: undefined,
  capture: undefined,
  parts: r.capture?.parts,
  profile: profile(r.config.model),
  messages: messages(r.effective ?? r.prompt),
  runtime: "Sand3D 1.7.0 · bpy 5.2.5",
});
