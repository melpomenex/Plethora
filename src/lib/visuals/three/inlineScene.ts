import { compile, duration, validate } from "./core";
import { check, read } from "./schema";
import type { Scene } from "./types";

const allowed = new Set(["title", "objects", "controls", "duration", "grid", "axes","focus","hidden","params","derived","start"]);

const MAX_INLINE_SCENE_BYTES = 32768;

/** Accept data only. Keep built-in geometry overrides, file inputs and lab-only fields out of chat. */
export function validateInlineCustomScene(raw: string): Scene {
  check(raw.length <= MAX_INLINE_SCENE_BYTES, "Inline scene is too large (" + raw.length + " > " + MAX_INLINE_SCENE_BYTES + ")");
  const input = read(raw);
  check(input && Object.keys(input).length === 1 && Object.hasOwn(input, "scene"), "Expected a single scene");
  const data = input.scene;
  check(data && typeof data === "object" && !Array.isArray(data), "Expected a scene");
  check(Object.keys(data).every(key => allowed.has(key)), "Unknown scene field");
  check(Array.isArray(data.objects) && data.objects.length > 0 && data.objects.length <= 32, "Invalid object count");
  check(!data.controls || (Array.isArray(data.controls) && data.controls.length <= 6), "Too many controls");
  check(data.duration === undefined || data.duration <= 20, "Inline animation is too long");
  const scene = validate({ ...data, version: 1, id: "inline", revision: 0, params: data.params??{} });
  const time = duration(scene);
  for (const fraction of time ? [0, 0.25, 0.5, 0.75, 1] : [0]) {
    check(compile(scene, time * fraction).parts.length > 0, "Empty scene");
  }
  return scene;
}
