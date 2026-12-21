// A small JSON Schema subset. Only trusted, statically constructed schemas are
// interpreted. This keeps imported data away from dynamic code generation.
type Rule = {
  type?: string;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  properties?: Record<string, Rule>;
  required?: string[];
  additionalProperties?: false | Rule;
  propertyNames?: Rule;
  items?: Rule;
  minItems?: number;
  maxItems?: number;
  anyOf?: Rule[];
  maxProperties?: number;
  minProperties?: number;
};
const text = (maxLength: number): Rule => ({ type: "string", maxLength });
const id: Rule = { ...text(64), pattern: "^[A-Za-z][A-Za-z0-9_-]*$" };
const num = (minimum = -10000, maximum = 10000): Rule => ({ type: "number", minimum, maximum });
const integer = (a: number, b: number): Rule => ({ ...num(a, b), type: "integer" });
const bool: Rule = { type: "boolean" };
const scalar: Rule = { anyOf: [num(), { ...text(256), minLength: 1 }] };
const array = (items: Rule, maxItems: number, minItems = 0): Rule => ({
  type: "array",
  items,
  minItems,
  maxItems,
});
const vec = array(scalar, 3, 3);
const record = (properties: Record<string, Rule>, required: string[] = []): Rule => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const control = record(
  {
    key: id,
    label: text(80),
    unit: text(24),
    min: num(),
    max: num(),
    step: num(1e-8),
    initial: num(),
    hint: text(240),
  },
  ["key", "label", "unit", "min", "max", "step", "initial"]
);
const item = record(
  {
    id,
    kind: {
      enum: [
        "sphere",
        "box",
        "cylinder",
        "cone",
        "torus",
        "arrow",
        "line",
        "tube",
        "parallel",
        "perpendicular",
        "between",
        "coordination",
        "cross",
        "add",
        "project",
        "curve",
        "surface",
        "revolve",
        "extrude",
        "group",
        "distance",
        "bond",
        "angle",
        "polygon",
        "plane",
        "implicit",
        "contour",
        "normal",
        "tangent",
        "streamline",
        "vectorField",
        "gravity",
        "electric",
        "wire",
        "transform",
        "particle",
        "reflect",
        "refract",
        "mirror",
      ],
    },
    at: vec,
    parent: id,
    vertices: array(vec, 32, 3),
    matrix: array(vec, 3, 3),
    grid: array(integer(1, 64), 3, 3),
    field: scalar,
    strength: scalar,
    ratio: scalar,
    velocity: vec,
    acceleration: vec,
    end: vec,
    size: vec,
    rotate: vec,
    radius: scalar,
    thickness: scalar,
    color: { ...text(7), pattern: "^#[a-fA-F0-9]{6}$" },
    label: text(80),
    opacity: num(0.04, 1),
    ref: id,
    length: scalar,
    fraction: scalar,
    degrees: scalar,
    arrangement: { enum: ["linear", "bent", "trigonalPlanar", "trigonalPyramidal", "tetrahedral", "trigonalBipyramidal", "octahedral"] },
    refs: array(id, 2, 2),
    repeat: integer(1, 64),
    step: vec,
    radial: bool,
    point: vec,
    visible: scalar,
  },
  ["id", "kind"]
);
export const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  ...record(
    {
      version: { enum: [1] },
      id,
      revision: integer(0, 1000000),
      title: { ...text(140), minLength: 1 },
      template: id,
      params: {
        type: "object",
        additionalProperties: num(-1e12, 1e12),
        propertyNames: id,
        maxProperties: 24,
      },
      derived: { type: "object", propertyNames: id, additionalProperties: text(256), maxProperties: 12 },
      objects: array(item, 96),
      controls: array(control, 16),
      source: text(8000),
      objective: text(1000),
      grid: bool,
      axes: bool,
      duration: num(0.1, 120),
      start:num(0,120),
      hidden: array(id, 160),
      focus: array(id, 16),
    },
    ["version", "id", "revision", "title", "params", "objects"]
  ),
};
export const patchSchema = {
  ...record({
    param: id,
    value: num(-1e12, 1e12),
    grid: bool,
    axes: bool,
    replace: item,
    remove: id,
    add: item,
    toggle: id,
  }),
  minProperties: 1,
};
export function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason);
}
export function inspect(data: unknown, r: Rule, path = "$") {
  const error = "Invalid " + path;
  if (r.anyOf) {
    check(
      r.anyOf.some((rule) => {
        try {
          inspect(data, rule, path);
          return true;
        } catch {
          return false;
        }
      }),
      error
    );
    return;
  }
  if (r.enum) {
    check(r.enum.includes(data), error);
    return;
  }
  if (r.type === "array") {
    check(Array.isArray(data) && data.length >= r.minItems! && data.length <= r.maxItems!, error);
    data.forEach((v, i) => inspect(v, r.items!, path + "[" + i + "]"));
  } else if (r.type === "object") {
    check(data && typeof data === "object" && !Array.isArray(data), error);
    const keys = Object.keys(data);
    check(keys.length >= (r.minProperties ?? 0) && keys.length <= (r.maxProperties ?? 1000), error);
    for (const k of r.required ?? []) check(Object.hasOwn(data, k), "Missing " + path + "." + k);
    for (const [k, v] of Object.entries(data)) {
      if (r.propertyNames) inspect(k, r.propertyNames, path + " key");
      const next = Object.hasOwn(r.properties ?? {}, k) ? r.properties![k] : r.additionalProperties;
      check(next, "Unknown field " + path + "." + k);
      inspect(v, next, path + "." + k);
    }
  } else if (r.type === "string") {
    check(
      typeof data === "string" &&
        data.length <= r.maxLength! &&
        data.length >= (r.minLength ?? 0) &&
        (!r.pattern || new RegExp(r.pattern).test(data)),
      error
    );
  } else if (r.type === "boolean") check(typeof data === "boolean", error);
  else
    check(
      typeof data === "number" &&
        Number.isFinite(data) &&
        data >= r.minimum! &&
        data <= r.maximum! &&
        (r.type !== "integer" || Number.isInteger(data)),
      error
    );
}
export const MAX_BYTES = 65536;
export function read(input: unknown) {
  if (typeof input === "string") {
    check(
      input.length <= MAX_BYTES && new TextEncoder().encode(input).length <= MAX_BYTES,
      "Input too large"
    );
    input = JSON.parse(input);
  }
  let left = 10000;
  function visit(v: unknown, depth: number) {
    check(--left >= 0 && depth <= 12, "Input too complex");
    if (v && typeof v === "object") {
      check(
        [Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(v)),
        "Invalid prototype"
      );
      for (const [k, child] of Object.entries(v)) {
        check(!Object.hasOwn(Object.prototype, k) && k !== "prototype", "Unsafe key");
        visit(child, depth + 1);
      }
    } else
      check(
        typeof v === "boolean" ||
          (typeof v === "number" && Number.isFinite(v)) ||
          (typeof v === "string" && v.length <= MAX_BYTES),
        "Invalid data"
      );
  }
  visit(input, 0);
  const serialized = JSON.stringify(input);
  check(new TextEncoder().encode(serialized).length <= MAX_BYTES, "Input too large");
  return JSON.parse(serialized);
}
