import { resolveDerived } from "./derived.ts";
import { demos } from "./demos.ts";
import { construct, checkFrame } from "./geometry.ts";
import { schema, patchSchema, read, inspect, check } from "./schema.ts";
import type { Scene, Params, Patch, Control, Frame } from "./types.ts";

export const demoFor = (s: Scene) => demos.find((d) => d.id === s.template);
export const controls = (s: Scene): Control[] => demoFor(s)?.controls ?? s.controls ?? [];
export const duration = (s: Scene) => demoFor(s)?.duration ?? s.duration ?? 0;

export function template(id: string, params: Params = {}): Scene {
  const demo = demos.find((d) => d.id === id);
  check(demo, "Unknown template " + id);
  return validate({
    version: 1,
    id,
    revision: 0,
    title: demo.title,
    template: id,
    params,
    objects: [],
  });
}

/** Accept the prototype v0 template envelope, then validate every field as v1. */
export function validate(input: unknown): Scene {
  const raw = read(input);
  if (raw?.version === 0 && typeof raw.template === "string") {
    raw.version = 1;
    raw.revision ??= 0;
    raw.id ??= raw.template;
    raw.title ??= raw.template;
    raw.objects ??= [];
  }
  // Normalize only synonyms with identical geometric semantics, on the private
  // copy returned by read. Other unsupported shapes must fail schema validation.
  const kindSynonyms: Record<string, string> = {
    segment: "line",
    ball: "sphere",
    vector: "arrow",
    cube: "box",
    ring: "torus",
    rod: "cylinder",
    stalk: "cylinder",
    pillar: "cylinder",
    shaft: "cylinder",
    pipe: "tube",
    hose: "tube",
    conduit: "tube",
  };
  if (Array.isArray(raw?.objects)) {
    for (const object of raw.objects) {
      if (!object || typeof object !== "object") continue;
      if (typeof object.kind === "string" && Object.hasOwn(kindSynonyms, object.kind)) {
        object.kind = kindSynonyms[object.kind];
      }
      if (typeof object.opacity === "number" && Number.isFinite(object.opacity)) {
        object.opacity = Math.max(0.04, Math.min(1, object.opacity));
      }
      if (typeof object.label === "string" && object.label.length > 80) {
        object.label = object.label.slice(0, 77) + "...";
      }
    }
  }
  if (Array.isArray(raw?.controls)) {
    for (const control of raw.controls) {
      if (control && typeof control === "object") {
        if (control.unit === undefined) control.unit = "";
        // Default assemblies to assembled (explode = 0) instead of pre-exploded.
        if (
          typeof control.key === "string" &&
          /^explode/i.test(control.key) &&
          typeof control.min === "number" &&
          typeof control.max === "number" &&
          control.min <= 0 &&
          control.max >= 0
        ) {
          control.initial = 0;
        }
      }
    }
  }
  inspect(raw, schema);
  const s = raw as Scene;
  if (s.template)
    check(demoFor(s) && !s.controls && !s.duration && !s.derived, "Invalid template or control override");
  check(s.start===undefined||s.start<=duration(s),"Start outside animation");
  const names = new Set<string>();
  for (const c of controls(s)) {
    check(
      !names.has(c.key) && !Object.hasOwn(Object.prototype, c.key) && c.key !== "prototype",
      "Unsafe or duplicate control"
    );
    if (!s.template)
      check(
        /^[A-Za-z][A-Za-z0-9_]*$/.test(c.key) && !["i", "t", "u", "v", "pi", "e"].includes(c.key),
        "Reserved variable"
      );
    names.add(c.key);
    check(
      c.min < c.max && c.step > 0 && c.initial >= c.min && c.initial <= c.max,
      "Invalid control " + c.key
    );
    const value = (s.params[c.key] ??= c.initial);
    check(
      c.unit !== "count" || [c.min, c.max, c.initial, c.step, value].every(Number.isInteger),
      "Expected a whole number"
    );
    check(value >= c.min && value <= c.max, "Outside range for " + c.key + " (" + c.unit + ")");
  }
  for (const k in s.params) check(names.has(k), "Unknown parameter " + k);
  const first = compile(s);
  if (s.hidden || s.focus)
    for (const id of [...(s.hidden ?? []), ...(s.focus ?? [])])
      check(
        first.parts.some((p) => p.id === id),
        "Missing part " + id
      );
  return s;
}

/** The caller supplies a validated scene. Scientific state never depends on camera or visibility. */
export function compile(s: Scene, time = 0, signal?: AbortSignal): Frame {
  signal?.throwIfAborted();
  check(Number.isFinite(time) && time >= 0 && time <= 120, "Invalid time");
  const frame = demoFor(s)?.sample(s.params, time) ?? { parts: [], values: {}, checks: {} };
  if (s.objects.length) {
    const derived = s.derived && resolveDerived(s.derived, s.params, time);
    const additions = construct(s.objects, derived ? { ...s.params, ...derived } : s.params, time, signal);
    if (derived) Object.assign(frame.values, derived);
    frame.parts.push(...additions.parts);
    Object.assign(frame.values, additions.values);
    Object.assign(frame.checks, additions.checks);
  }
  return checkFrame(frame);
}

export function patch(s: Scene, p: Patch): Scene {
  const op = read(p) as Patch;
  inspect(op, patchSchema);
  check((op.value === undefined) === (op.param === undefined), "Incomplete parameter edit");
  const next = structuredClone(s);
  if (op.param) {
    check(Object.hasOwn(next.params, op.param), "Missing parameter");
    next.params[op.param] = op.value!;
  }
  for (const k of ["grid", "axes"] as const) if (op[k] !== undefined) next[k] = op[k];
  if (op.toggle) {
    const hidden = new Set(next.hidden);
    if (!hidden.delete(op.toggle)) hidden.add(op.toggle);
    next.hidden = [...hidden];
  }
  if (op.remove || op.replace) {
    const id = op.remove ?? op.replace!.id;
    const index = next.objects.findIndex((o) => o.id === id);
    check(index >= 0 && !(op.remove && op.replace), "Invalid object edit");
    if (op.remove) {
      next.objects.splice(index, 1);
      if (next.focus) next.focus = next.focus.filter((k) => k !== id);
      if (next.hidden) next.hidden = next.hidden.filter((k) => k !== id);
    } else next.objects[index] = op.replace!;
  }
  if (op.add) next.objects.push(op.add);
  next.revision++;
  // A parameter can eliminate a previously hidden part, e.g. a zero normal.
  if (op.param && !op.toggle && (next.hidden?.length || next.focus?.length)) {
    const { hidden, focus, ...rest } = next;
    const ids = new Set(compile(validate(rest)).parts.map((p) => p.id));
    if (focus) next.focus = focus.filter((id) => ids.has(id));
    if (hidden) next.hidden = hidden.filter((id) => ids.has(id));
  }
  return validate(next);
}
