import { Box3, Matrix4, Quaternion, Vector3 } from "three";
function check(ok: unknown, what = "geometry"): asserts ok {
  if (!ok) throw Error("Invalid or over-budget GLB " + what);
}
function vector(v: number[], n: number, limit = 1e6) {
  check(
    Array.isArray(v) &&
      v.length === n &&
      v.every((x) => Number.isFinite(x) && Math.abs(x) <= limit),
    "vector"
  );
  return v;
}
export const limits = {
  bytes: 16 << 20,
  nodes: 2048,
  depth: 48,
  meshes: 1024,
  vertices: 500000,
  triangles: 800000,
  materials: 256,
  extent: 1e5,
};
export function decode(buffer: ArrayBuffer, budget = limits) {
  const data = new DataView(buffer),
    u = (i: number) => data.getUint32(i, true);
  check(
    buffer.byteLength >= 32 &&
      buffer.byteLength <= budget.bytes &&
      u(0) === 0x46546c67 &&
      u(4) === 2 &&
      u(8) === buffer.byteLength &&
      u(16) === 0x4e4f534a,
    "header"
  );
  const off = 20 + u(12);
  check(
    off % 4 === 0 &&
      off <= 2 << 20 &&
      off + 8 <= buffer.byteLength &&
      u(off + 4) === 0x004e4942 &&
      off + 8 + u(off) === buffer.byteLength,
    "chunks"
  );
  const doc = JSON.parse(
    new TextDecoder("utf8", { fatal: true }).decode(new Uint8Array(buffer, 20, off - 20)),
    (key, value) => {
      check(
        ![
          "uri",
          "extensionsRequired",
          "images",
          "textures",
          "animations",
          "skins",
          "sparse",
          "targets",
          "__proto__",
          "constructor",
          "prototype",
        ].includes(key),
        "resource or extension"
      );
      if (key === "extensionsUsed")
        check(
          Array.isArray(value) && value.length === 1 && value[0] === "KHR_materials_clearcoat",
          "extension"
        );
      if (key === "extensions") {
        check(Object.keys(value).length === 1 && value.KHR_materials_clearcoat, "extension");
        for (const [k, f] of Object.entries(value.KHR_materials_clearcoat))
          check(
            ["clearcoatFactor", "clearcoatRoughnessFactor"].includes(k) &&
              typeof f === "number" &&
              f >= 0 &&
              f <= 1,
            "clearcoat"
          );
      }
      return value;
    }
  );
  const { nodes, meshes, materials = [], accessors, bufferViews, buffers } = doc;
  check(
    doc.asset.version === "2.0" &&
      buffers.length === 1 &&
      buffers[0].byteLength <= u(off) &&
      u(off) - buffers[0].byteLength < 4
  );
  check(
    [nodes, meshes, materials, accessors, bufferViews].every(Array.isArray) &&
      nodes.length <= budget.nodes &&
      meshes.length <= budget.meshes &&
      materials.length <= budget.materials,
    "scene complexity"
  );
  let vertices = 0,
    triangles = 0;
  const index = (x: number) => Number.isSafeInteger(x) && x >= 0;
  function read(id: number, positions: boolean) {
    check(index(id));
    const a = accessors[id],
      b = bufferViews[a.bufferView],
      s = b.byteOffset ?? 0,
      t = a.byteOffset ?? 0;
    check(
      index(a.bufferView) &&
        index(s) &&
        index(t) &&
        index(b.byteLength) &&
        index(a.count) &&
        a.count > 0 &&
        b.buffer === 0 &&
        s + b.byteLength <= buffers[0].byteLength &&
        b.byteStride === undefined,
      "buffer"
    );
    check(
      positions
        ? a.componentType === 5126 && a.type === "VEC3"
        : a.type === "SCALAR" && [5123, 5125].includes(a.componentType) && a.count % 3 === 0,
      "accessor"
    );
    const Type = positions ? Float32Array : a.componentType === 5123 ? Uint16Array : Uint32Array;
    const length = a.count * (positions ? 3 : 1);
    check(t + length * Type.BYTES_PER_ELEMENT <= b.byteLength, "range");
    return new Type(buffer, off + 8 + s + t, length);
  }
  const seen = new Set<number>(),
    box = new Box3();
  const parts: {
    name: string;
    path: string;
    world: number[];
    positions: Float32Array;
    indices: Uint16Array | Uint32Array;
    color: number[];
    center: number[];
    size: number[];
  }[] = [];
  function visit(id: number, parent: Matrix4, path: string[], depth: number) {
    check(index(id) && !seen.has(id) && depth <= budget.depth, "hierarchy");
    seen.add(id);
    const n = nodes[id],
      name = typeof n.name === "string" ? n.name.slice(0, 100) : "";
    check(!n.matrix && !n.skin);
    const q = new Quaternion().fromArray(vector(n.rotation ?? [0, 0, 0, 1], 4));
    check(Math.abs(q.length() - 1) < 0.001, "rotation");
    const world = parent
      .clone()
      .multiply(
        new Matrix4().compose(
          new Vector3().fromArray(vector(n.translation ?? [0, 0, 0], 3)),
          q.normalize(),
          new Vector3().fromArray(vector(n.scale ?? [1, 1, 1], 3))
        )
      );
    check(Number.isFinite(world.determinant()) && world.determinant() !== 0, "transform");
    const next = [...path, name || "#" + id + " (inferred)"];
    if (n.mesh !== undefined) {
      check(index(n.mesh));
      for (const p of meshes[n.mesh].primitives) {
        check((p.mode ?? 4) === 4 && parts.length < budget.meshes, "mesh count or topology");
        const positions = read(p.attributes.POSITION, true) as Float32Array,
          indices = read(p.indices, false) as Uint16Array | Uint32Array;
        vertices += positions.length / 3;
        triangles += indices.length / 3;
        check(
          vertices <= budget.vertices && triangles <= budget.triangles,
          "vertices or triangles"
        );
        check(
          positions.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6) &&
            indices.every((x) => x < positions.length / 3),
          "coordinates or indices"
        );
        const point = (i: number) =>
          new Vector3().fromArray(positions, indices[i] * 3).applyMatrix4(world);
        const bounds = new Box3();
        let valid = 0;
        for (let i = 0; i < indices.length; i += 3) {
          const a = point(i),
            b = point(i + 1),
            c = point(i + 2);
          bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
          if (b.sub(a).cross(c.sub(a)).lengthSq() > 0) valid++;
        }
        check(valid > 0, "degenerate mesh");
        vector(bounds.min.toArray(), 3);
        vector(bounds.max.toArray(), 3);
        box.union(bounds);
        check(p.material === undefined || (index(p.material) && p.material < materials.length));
        const color = vector(
          materials[p.material]?.pbrMetallicRoughness?.baseColorFactor ?? [0.5, 0.55, 0.7, 1],
          4,
          1
        );
        check(color.every((x) => x >= 0));
        parts.push({
          name,
          path: next.join(" / "),
          world: world.toArray(),
          positions,
          indices,
          color,
          center: bounds.getCenter(new Vector3()).toArray(),
          size: bounds.getSize(new Vector3()).toArray(),
        });
      }
    }
    for (const child of n.children ?? []) visit(child, world, next, depth + 1);
  }
  for (const root of doc.scenes[doc.scene ?? 0].nodes) visit(root, new Matrix4(), [], 1);
  const extent = box.getSize(new Vector3()).length();
  check(
    extent > 0 && extent < budget.extent && seen.size === nodes.length,
    "bounds or empty scene"
  );
  return {
    parts,
    stats: {
      bytes: buffer.byteLength,
      vertices,
      triangles,
      meshes: parts.length,
      materials: materials.length,
      named: new Set(parts.map((p) => p.name).filter(Boolean)).size,
      bounds: [box.min.toArray(), box.max.toArray()],
      extent,
    },
  };
}
