import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Part, V, Frame, Scene } from "./types.ts";

import {
  compose,
  computeFitDistance,
  projectSilhouette,
  styleFor,
  type Landmark,
} from "./composition.ts";
import { annotations } from "./annotations.ts";
import { compile, demoFor, duration } from "./core.ts";

export type Pose = { eye: V; target: V; zoom: number; ortho: boolean };
export type ViewOptions = {
  grid: boolean;
  axes: boolean;
  dark: boolean;
  labels: boolean;
  hidden: string[];
  selected?: string;
  clip: number;
  explode?: number;
};
const point = (v: V = [0, 0, 0]) => new T.Vector3(...v);
const yAxis = point([0, 1, 0]);
export const views: Record<string, V> = {
  Iso: [4, 2.8, 5.5],
  Front: [0, 0, 1],
  Side: [1, 0, 0],
  Top: [0, 1, 0.0001],
};
// At most one set of unit meshes per detail level per viewer. Share vertex
// buffers across parts and animation frames, releasing them with the context.
function primitivePool() {
  const entries = new Map<string, T.BufferGeometry>();
  const shared = new Set<T.BufferGeometry>();
  function get(kind: "sphere" | "cone" | "cylinder" | "box", n: number) {
    const key = kind + n;
    let geometry = entries.get(key);
    if (!geometry) {
      geometry =
        kind === "box"
          ? new T.BoxGeometry()
          : kind === "sphere"
            ? new T.SphereGeometry(1, n, n === 10 ? 7 : 16)
            : new T.CylinderGeometry(kind === "cone" ? 0 : 1, 1, 1, n);
      entries.set(key, geometry);
      shared.add(geometry);
    }
    return geometry;
  }
  function dispose(group: T.Object3D) {
    group.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        if (!shared.has(o.geometry)) o.geometry.dispose();
        for (const material of [o.material].flat()) material.dispose();
      }
    });
    group.clear();
  }
  return {
    get,
    dispose,
    close() {
      for (const geometry of shared) geometry.dispose();
      entries.clear();
      shared.clear();
    },
  };
}
function object(
  pool: ReturnType<typeof primitivePool>,
  p: Part,
  low: boolean,
  accent: boolean,
  style: ReturnType<typeof styleFor>
) {
  const root = new T.Group();
  root.name = p.id;
  const n = low ? 10 : 24;
  const radius = p.radius ?? 0.35;
  const mat = new T.MeshStandardMaterial({
    color: p.color ?? style.color,
    emissive: accent ? "#896025" : "#000000",
    roughness: style.roughness,
    side: T.DoubleSide,
    transparent: (p.opacity ?? 1) < 1,
    opacity: p.opacity ?? 1,
    depthWrite: (p.opacity ?? 1) === 1,
  });
  const put = (g: T.BufferGeometry) => {
    const mesh = new T.Mesh(g, mat);
    root.add(mesh);
    return mesh;
  };
  root.position.copy(point(p.at));
  const delta = p.end && point(p.end).sub(root.position);
  const span = delta?.length() ?? p.size?.[1] ?? 1;
  if (p.rotate) root.rotation.set(...p.rotate);
  if (delta && span > 1e-8) root.quaternion.setFromUnitVectors(yAxis, delta.normalize());
  switch (p.kind) {
    case "box":
      put(pool.get("box", n)).scale.copy(point(p.size ?? [1, 1, 1]));
      break;
    case "sphere": {
      const sphere = put(pool.get("sphere", n));
      if (p.size) sphere.scale.copy(point(p.size)).multiplyScalar(0.5);
      else sphere.scale.setScalar(radius);
      break;
    }
    case "torus":
      put(new T.TorusGeometry(radius, p.thickness ?? radius * 0.16, low ? 6 : 12, low ? 20 : 48));
      break;
    case "mesh": {
      const g = new T.BufferGeometry().setFromPoints(p.points!.map(point));
      g.setIndex(p.indices!);
      g.computeVertexNormals();
      put(g);
      break;
    }
    case "path":
    case "tube": {
      const points = p.points!.map(point);
      if (p.kind === "path" && low) {
        mat.dispose();
        root.add(
          new T.Line(
            new T.BufferGeometry().setFromPoints(points),
            new T.LineBasicMaterial({ color: accent ? "#ffa533" : (p.color ?? style.color) })
          )
        );
      } else {
        const curve = new T.CatmullRomCurve3(points);
        put(
          new T.TubeGeometry(
            curve,
            Math.min(low ? 64 : 160, Math.max(8, points.length - 1)),
            p.thickness ?? 0.02,
            low ? 5 : 8
          )
        );
      }
      break;
    }
    case "arrow":
    case "line": {
      if (span < 1e-8) {
        put(new T.SphereGeometry(0.015, 8, 6));
        break;
      }
      const r = p.thickness ?? (p.kind === "line" ? 0.012 : Math.min(0.054, span * 0.019));
      const head = p.kind === "arrow" ? Math.min(r * 7, span * 0.25) : 0;
      const shaft = put(pool.get("cylinder", n));
      shaft.scale.set(r, span - head, r);
      shaft.position.y = (span - head) / 2;
      if (head) {
        const tip = put(pool.get("cone", n));
        tip.scale.set(r * 2.8, head, r * 2.8);
        tip.position.y = span - head / 2;
      }
      break;
    }
    case "cylinder":
    case "cone": {
      const mesh = put(pool.get(p.kind, n));
      mesh.scale.set(radius, span, radius);
      mesh.position.y = delta ? span / 2 : 0;
    }
  }
  return root;
}
let active = 0;
export function viewer(
  host: HTMLDivElement,
  select: (id: string) => void,
  lost: () => void,
  onPose: (p: Pose) => void
) {
  if (active >= 2) throw Error("Two active views allowed");
  const mobile = matchMedia("(max-width: 760px)").matches;
  const budget = mobile ? 40000 : 150000;
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
    preserveDrawingBuffer: true,
  });
  active++;
  const pool = primitivePool();
  const { dispose } = pool;
  const canvas = renderer.domElement;
  host.append(canvas);
  const scene = new T.Scene(),
    world = new T.Group(),
    guides = new T.Group();
  const sun = new T.DirectionalLight(0xfff9f3, 2.1);
  sun.position.set(4, 7, 5);
  const rim = new T.DirectionalLight(0xb1d4ff, 1.45);
  rim.position.set(-5, 3, -6);
  scene.add(new T.HemisphereLight(0xffffff, 0xb2c2df, 1.6), sun, rim, world, guides);
  let camera: T.PerspectiveCamera | T.OrthographicCamera = new T.PerspectiveCamera(
    38,
    1,
    0.001,
    100000
  );
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = false;
  orbit.zoomToCursor = true;
  let labels: {
    id: string;
    label: string;
    color: string;
    pos: T.Vector3;
    start?: T.Vector3;
    priority: number;
  }[] = [];
  const overlay = annotations(host, select);
  let landmarks: Landmark[] = [],
    style = styleFor(),
    dark = false;
  let visible = true,
    silent = false,
    disposed = false,
    first = true;
  let radius = 1,
    center = point(),
    restBox = new T.Box3(point([-1, -1, -1]), point([1, 1, 1])),
    builtAt = 0;
  const stats = {
    ms: 0,
    triangles: 0,
    calls: 0,
    geometries: 0,
    frames: 0,
    labels: 0,
    hiddenLabels: 0,
    low: mobile,
  };
  function draw() {
    if (disposed || !visible || document.hidden || renderer.getContext().isContextLost()) return;
    const start = performance.now();
    // Tighten the depth range while retaining guides and close-up views.
    const range = Math.max(
      0,
      center.clone().sub(camera.position).dot(camera.getWorldDirection(point()))
    );
    camera.near = Math.max(0.0001, range - 3 * radius);
    camera.far = range + 3 * radius;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const silhouette = labels.length
      ? projectSilhouette(
          restBox,
          camera,
          Math.max(1, host.clientWidth),
          Math.max(1, host.clientHeight),
          10
        )
      : undefined;
    const used = overlay.layout(labels, camera, dark, silhouette);
    Object.assign(stats, {
      labels: used,
      hiddenLabels: labels.length - used,
      frames: stats.frames + 1,
      ms: performance.now() - start + builtAt,
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
      geometries: renderer.info.memory.geometries,
    });
    builtAt = 0;
  }
  let fitted = false;
  function resize() {
    const w = Math.max(1, host.clientWidth),
      h = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 1.75, 2048 / Math.max(w, h)));
    renderer.setSize(w, h, false);
    if (camera instanceof T.PerspectiveCamera) camera.aspect = w / h;
    else {
      camera.left = (-radius * w) / h;
      camera.right = (radius * w) / h;
      camera.top = radius;
      camera.bottom = -radius;
    }
    camera.updateProjectionMatrix();
    draw();
  }
  const pose = (): Pose => ({
    eye: camera.position.toArray(),
    target: orbit.target.toArray(),
    zoom: camera.zoom,
    ortho: camera instanceof T.OrthographicCamera,
  });
  function change() {
    if (!silent) {
      fitted = false;
      draw();
      onPose(pose());
    }
  }
  orbit.addEventListener("change", change);
  function restore(p: Pose, quiet = false) {
    fitted = false;
    silent = true;
    if (p.ortho !== pose().ortho) {
      camera = p.ortho
        ? new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 100000)
        : new T.PerspectiveCamera(38, 1, 0.001, 100000);
      orbit.object = camera;
    }
    camera.position.copy(point(p.eye));
    orbit.target.copy(point(p.target));
    camera.zoom = p.zoom;
    orbit.update();
    resize();
    silent = false;
    if (!quiet) onPose(pose());
  }
  function fit(view = "Auto") {
    const aspect = Math.max(0.001, host.clientWidth / Math.max(1, host.clientHeight));
    const fill = host.classList.contains("webgl") && host.clientWidth < 490 ? 0.62 : 0.7;
    const direction =
      view === "Auto"
        ? compose(landmarks, center, radius, aspect, style.view)
        : views[view]
          ? point(views[view])
          : camera.position.clone().sub(orbit.target);
    const normDir =
      direction.lengthSq() > 1e-8 ? direction.normalize() : point(views.Iso).normalize();
    const fovDeg = camera instanceof T.PerspectiveCamera ? camera.fov : 38;
    const { distance, projW, projH } = computeFitDistance(restBox, normDir, fovDeg, aspect, fill);
    const orthoZoom = Math.min(
      (radius * 2) / Math.max(0.08, projH / fill),
      (radius * 2 * aspect) / Math.max(0.08, projW / fill)
    );
    restore({
      eye: center.clone().addScaledVector(normDir, distance).toArray(),
      target: center.toArray(),
      zoom: pose().ortho ? Math.max(0.1, Math.min(10, orthoZoom)) : 1,
      ortho: pose().ortho,
    });
    fitted = true;
  }
  function update(frame: Frame, options: ViewOptions, reset = false, sceneSpec?: Scene) {
    dark = options.dark;
    style = styleFor(sceneSpec && demoFor(sceneSpec)?.subject);
    sun.intensity = style.key;
    rim.intensity = style.rim;
    const start = performance.now();
    const group = new T.Group();
    let triangles = 0;
    function build(low: boolean) {
      stats.low = low;
      for (const p of frame.parts) {
        const o = object(pool, p, low, options.selected === p.id, style);
        group.add(o);
        o.traverse((child) => {
          if (child instanceof T.Mesh)
            triangles += (child.geometry.index ?? child.geometry.attributes.position).count / 3;
        });
        if (triangles > budget) return false;
      }
      return true;
    }
    if (!build(mobile || frame.parts.length > 75)) {
      dispose(group);
      triangles = 0;
      if (!build(true)) {
        dispose(group);
        throw Error("Triangle budget exceeded");
      }
    }
    const measuredRest = new T.Box3().setFromObject(group, true);
    const envelope = measuredRest.clone();
    // Sample the motion envelope only to detect invalid frames; frame camera to the rest assembly.
    if ((first || reset) && sceneSpec && duration(sceneSpec)) {
      try {
        for (const t of [0.25, 0.5, 0.75, 1]) {
          for (const p of compile(sceneSpec, t * duration(sceneSpec)).parts) {
            const base = point(p.at);
            envelope.expandByPoint(base);
            if (p.end) envelope.expandByPoint(point(p.end));
            for (const v of p.points ?? [])
              envelope.expandByPoint(
                point(v)
                  .applyEuler(new T.Euler(...(p.rotate ?? [0, 0, 0])))
                  .add(base)
              );
          }
        }
      } catch (error) {
        dispose(group);
        throw error;
      }
    }
    const fitTarget = measuredRest.isEmpty() ? envelope : measuredRest;
    const bounds = fitTarget.getBoundingSphere(new T.Sphere());
    if (!Number.isFinite(bounds.radius)) {
      dispose(group);
      throw Error("Invalid bounds");
    }
    restBox = fitTarget.clone();
    radius = Math.max(0.08, bounds.radius);
    center = fitTarget.getCenter(point());
    const explode = Math.max(0, Math.min(1, options.explode ?? 0));
    dispose(world);
    dispose(guides);
    landmarks = [];
    labels = [];
    const visibleBounds =
      options.hidden.length || explode || frame.parts.some((p) => p.opacity === 0)
        ? new T.Box3()
        : undefined;
    for (const [i, p] of frame.parts.entries()) {
      const child = group.children[i];
      child.visible = !options.hidden.includes(p.id);
      if (!child.visible) continue;
      if (explode > 0 && frame.parts.length > 1) {
        const partBox = new T.Box3().setFromObject(child);
        const partCenter = partBox.getCenter(point());
        const offset = partCenter.sub(center);
        if (offset.lengthSq() > 1e-6) {
          child.position.addScaledVector(offset, explode * 0.85);
        }
      }
      const box = new T.Box3().setFromObject(child);
      if (p.opacity === 0) continue;
      visibleBounds?.expandByObject(child, true);
      const anchor = p.end
        ? point(p.end).sub(point(p.at)).add(child.position)
        : box.getCenter(point());
      const order = sceneSpec?.focus?.indexOf(p.id) ?? -1;
      const priority =
        options.selected === p.id ? 25 : order >= 0 ? 20 - order : p.label ? 3 : p.end ? 2 : 1;
      landmarks.push({
        anchor,
        start: p.end ? child.position.clone() : undefined,
        priority,
        radius: p.end ? 0.0 : box.getSize(point()).length() / 3,
      });
      if (options.labels && p.label)
        labels.push({
          id: p.id,
          label: p.label,
          color: p.color ?? style.color,
          pos: anchor,
          start: p.end ? child.position.clone() : undefined,
          priority,
        });
    }
    if (visibleBounds && !visibleBounds.isEmpty()) {
      restBox = visibleBounds;
      center = restBox.getCenter(point());
      radius = Math.max(0.08, restBox.getBoundingSphere(new T.Sphere()).radius);
    }
    labels.sort((a, b) => b.priority - a.priority);
    canvas.setAttribute(
      "aria-label",
      labels.map((l) => l.label).join(", ") || sceneSpec?.title || "3D"
    );
    world.add(group);
    if (options.grid) {
      const color = options.dark ? 0x52607a : 0xb7c8da;
      const grid = new T.GridHelper(radius * 2.6, 12, color, color);
      grid.material.transparent = true;
      grid.material.opacity = 0.22;
      grid.position.set(center.x, restBox.min.y - 0.02, center.z);
      guides.add(grid);
    }
    if (options.axes) guides.add(new T.AxesHelper(radius));
    renderer.clippingPlanes =
      options.clip < 1 ? [new T.Plane(point([-1, 0, 0]), center.x + radius * options.clip)] : [];
    builtAt = performance.now() - start;
    if (first || reset) {
      first = false;
      fit();
    } else draw();
  }
  function composite() {
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = dark ? "#101827" : "#f0f4fa";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);
    ctx.scale(out.width / host.clientWidth, out.height / host.clientHeight);
    overlay.paint(ctx);
    return out;
  }
  let down = [0, 0];
  const press = (e: PointerEvent) => {
    down = [e.clientX, e.clientY];
  };
  function pick(e: PointerEvent) {
    if (Math.hypot(down[0] - e.clientX, down[1] - e.clientY) > 5) return;
    const rect = canvas.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2
      ),
      camera
    );
    const hit = ray.intersectObject(world).find((h) => h.object.parent?.visible);
    select(hit?.object.parent?.name ?? "");
  }
  const observer = new ResizeObserver(() => {
    if (fitted && host.clientWidth && host.clientHeight) fit("Current");
    else resize();
  });
  observer.observe(host);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) draw();
  });
  intersection.observe(host);
  canvas.addEventListener("pointerdown", press);
  canvas.addEventListener("pointerup", pick);
  canvas.addEventListener("webglcontextlost", lost);
  document.addEventListener("visibilitychange", draw);
  resize();
  return {
    composite,
    update,
    fit,
    pose,
    restore,
    stats,
    canvas,
    async glb() {
      const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
      return (await new GLTFExporter().parseAsync(world, { binary: true })) as ArrayBuffer;
    },
    close() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", draw);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("pointerdown", press);
      canvas.removeEventListener("pointerup", pick);
      orbit.dispose();
      dispose(scene);
      pool.close();
      overlay.close();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      active--;
    },
  };
}
export type Viewer = ReturnType<typeof viewer>;
