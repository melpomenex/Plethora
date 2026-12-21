import { Hybrid } from "./Hybrid";
import React, { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { decode } from "./geometry";
const directions: Record<string, number[]> = {
  Isometric: [1, 0.72, 1],
  Front: [0, 0, 1],
  Back: [0, 0, -1],
  Left: [-1, 0, 0],
  Right: [1, 0, 0],
  Top: [0, 1, 0],
  Bottom: [0, -1, 0],
};
export type Capture = {
  views: string[];
  parts: ReturnType<typeof decode>["parts"] extends (infer U)[]
    ? Omit<U, "positions" | "indices">[]
    : never;
};
// Inspection only. Require a horizontal ring of equally sized parts between
// two concentric named races before showing the axial separation control.
function canSeparate(parts: Capture["parts"]) {
  const inner = parts.find((p) => p.name === "inner"),
    outer = parts.find((p) => p.name === "outer");
  const balls = parts.filter((p) => /^ball[._ ]?\d+$/i.test(p.name));
  if (!inner || !outer || balls.length !== 8 || parts.length !== 10) return false;
  const [x, , z] = outer.center;
  const radius = outer.size[0] / 2;
  if (radius <= 0 || Math.hypot(inner.center[0] - x, inner.center[2] - z) > radius * 0.01)
    return false;
  if (
    ![inner, outer].every(
      (p) => Math.abs(p.size[0] - p.size[2]) < radius * 0.02 && p.size[1] < p.size[0]
    )
  )
    return false;
  const diameter = balls[0].size[1];
  const angles = balls
    .map((p) => Math.atan2(p.center[2] - z, p.center[0] - x))
    .sort((a, b) => a - b);
  return (
    angles.every(
      (a, i) => Math.abs((angles[i + 1] ?? angles[0] + Math.PI * 2) - a - Math.PI / 4) < 0.035
    ) &&
    balls.every((p) => {
      const r = Math.hypot(p.center[0] - x, p.center[2] - z);
      return (
        Math.abs(p.center[1] - balls[0].center[1]) < radius * 0.01 &&
        p.size.every((d) => Math.abs(d - diameter) < diameter * 0.02) &&
        r < radius &&
        r + diameter / 2 > inner.size[0] / 2
      );
    })
  );
}
export function Viewer({
  asset,
  cameras,
  sample,
  ready,
  fail,
}: {
  asset: string;
  cameras: EventTarget;
  sample?: (fps: number) => void;
  ready?: (c: Capture) => void;
  fail: (s: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    api = useRef<any>(null);
  const [selected, pick] = useState(-1),
    [wire, setWire] = useState(false),
    [grid, setGrid] = useState(false),
    [explode, setDistance] = useState(0),
    [light, setLight] = useState(2),
    [bg, setBg] = useState("#edf1f8");
  const [lift, setLift] = useState(0),
    [moving, move] = useState(false);
  const [parsed, loaded] = useState<ReturnType<typeof decode> | null>(null);
  useEffect(() => {
    loaded(null);
    move(false);
    setLift(0);
    pick(-1);
    setDistance(0);
    const worker = new Worker(new URL("./decode.worker.ts", import.meta.url), { type: "module" });
    const timer = setTimeout(() => {
      worker.terminate();
      fail("Geometry validation timeout");
    }, 15000);
    worker.onmessage = ({ data }) => {
      clearTimeout(timer);
      worker.terminate();
      if (data) loaded(data);
      else fail("Invalid saved asset");
    };
    worker.onerror = () => {
      clearTimeout(timer);
      worker.terminate();
      fail("Geometry worker unavailable");
    };
    worker.postMessage(asset);
    return () => {
      clearTimeout(timer);
      worker.terminate();
    };
  }, [asset]);
  useEffect(() => {
    if (!parsed) return;
    const el = host.current!,
      scene = new T.Scene(),
      camera = new T.PerspectiveCamera(40, 1, 0.001, 100);
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      fail("WebGL unavailable");
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    const canvas = renderer.domElement;
    el.append(canvas);
    const orbit = new OrbitControls(camera, canvas);
    orbit.minDistance = 0.03;
    orbit.maxDistance = 40;
    const sun = new T.DirectionalLight(0xffffff, 2),
      fill = new T.HemisphereLight(0xffffff, 0x9eaac5, 1.8);
    sun.position.set(4, 7, 5);
    scene.add(sun, fill);
    const helpers = new T.Group();
    helpers.add(new T.AxesHelper(1), new T.GridHelper(3, 12));
    helpers.visible = false;
    scene.add(helpers);
    const { parts, stats } = parsed;
    const center = new T.Vector3()
      .fromArray(stats.bounds[0])
      .lerp(new T.Vector3().fromArray(stats.bounds[1]), 0.5);
    const group = new T.Group();
    scene.add(group);
    group.scale.setScalar(2 / stats.extent);
    group.position.copy(center).multiplyScalar(-2 / stats.extent);
    const meshes = parts.map((p) => {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(p.positions, 3));
      g.setIndex(new T.BufferAttribute(p.indices, 1));
      g.computeVertexNormals();
      const mesh = new T.Mesh(
        g,
        new T.MeshStandardMaterial({ color: new T.Color().fromArray(p.color), side: T.DoubleSide })
      );
      mesh.matrixAutoUpdate = false;
      mesh.matrix.fromArray(p.world);
      group.add(mesh);
      return mesh;
    });
    function render() {
      renderer.render(scene, camera);
    }
    orbit.addEventListener("change", render);
    function view(key: string) {
      orbit.target.set(0, 0, 0);
      camera.position
        .fromArray(directions[key])
        .normalize()
        .multiplyScalar(3.3 / Math.min(camera.aspect, 1));
      orbit.update();
      render();
    }
    function resize() {
      const w = Math.max(1, el.clientWidth),
        h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    }
    renderer.setClearColor(bg);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    let down = 0;
    canvas.onpointerdown = (e) => {
      down = e.clientX;
    };
    canvas.onclick = (e) => {
      if (Math.abs(down - e.clientX) > 3) return;
      const rect = canvas.getBoundingClientRect(),
        ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - rect.left) * 2) / rect.width - 1,
          1 - ((e.clientY - rect.top) * 2) / rect.height
        ),
        camera
      );
      const hit = ray.intersectObjects(meshes.filter((m) => m.visible))[0];
      if (hit) pick(meshes.findIndex((m) => m === hit.object));
    };
    api.current = { view, render, meshes, helpers, sun, renderer, center };
    if (ready) {
      const thumb = document.createElement("canvas");
      thumb.width = 320;
      thumb.height = Math.round(320 / Math.max(0.5, camera.aspect));
      const ctx = thumb.getContext("2d", { willReadFrequently: true })!;
      let visible = false;
      const views = ["Front", "Back", "Left", "Right", "Top", "Isometric"].map((k) => {
        view(k);
        ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
        const pixels = ctx.getImageData(0, 0, thumb.width, thumb.height).data;
        visible ||= pixels.some((x, i) => Math.abs(x - pixels[i % 4]) > 6);
        return thumb.toDataURL("image/jpeg", 0.8);
      });
      if (visible) ready({ views, parts: parts.map(({ positions, indices, ...p }) => p) });
      else fail("Empty rendering");
    } else view("Isometric");
    // Both groups are normalized to the same world extent.
    let receiving = false;
    const publish = () => {
      if (!receiving)
        cameras.dispatchEvent(
          new CustomEvent("pose", { detail: { camera, target: orbit.target } })
        );
    };
    function receive(event: Event) {
      const pose = (event as CustomEvent).detail;
      if (pose.camera === camera) return;
      receiving = true;
      camera.position.copy(pose.camera.position);
      orbit.target.copy(pose.target);
      orbit.update();
      receiving = false;
    }
    cameras.addEventListener("pose", receive);
    orbit.addEventListener("change", publish);
    let animation = 0;
    api.current.measure = (done: (fps: number) => void) => {
      cancelAnimationFrame(animation);
      let frames = 0;
      const start = performance.now();
      function tick() {
        render();
        frames++;
        const dt = performance.now() - start;
        if (dt < 1000) animation = requestAnimationFrame(tick);
        else done(Math.round((1000 * frames) / dt));
      }
      animation = requestAnimationFrame(tick);
    };
    return () => {
      cancelAnimationFrame(animation);
      cameras.removeEventListener("pose", receive);
      orbit.removeEventListener("change", publish);
      observer.disconnect();
      orbit.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Line) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      api.current = null;
    };
  }, [parsed, cameras]);
  useEffect(() => {
    const a = api.current;
    if (!a || !parsed) return;
    a.meshes.forEach((m: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, i: number) => {
      const p = parsed.parts[i];
      m.material.wireframe = wire;
      m.material.emissive.setHex(i === selected ? 0x755205 : 0);
      m.matrix.fromArray(p.world);
      const shift = new T.Vector3().fromArray(p.center).sub(a.center).multiplyScalar(explode);
      m.matrix.elements[12] += shift.x;
      m.matrix.elements[13] +=
        shift.y + (/^ball/i.test(p.name) ? lift * parsed.stats.extent * 0.32 : 0);
      m.matrix.elements[14] += shift.z;
      m.matrixWorldNeedsUpdate = true;
    });
    a.helpers.visible = grid;
    a.sun.intensity = light;
    a.renderer.setClearColor(bg);
    a.render();
  }, [parsed, selected, wire, grid, explode, light, bg, lift]);
  useEffect(() => {
    if (!moving) return;
    let frame = 0;
    const start = performance.now();
    function tick() {
      const t = Math.min(1, (performance.now() - start) / 1800);
      setLift(Math.sin(t * Math.PI) ** 2);
      if (t < 1) frame = requestAnimationFrame(tick);
      else {
        setLift(0);
        move(false);
      }
    }
    tick();
    return () => cancelAnimationFrame(frame);
  }, [moving]);
  function show(mode: string) {
    const a = api.current;
    a.meshes.forEach((m: T.Mesh, i: number) => {
      m.visible = mode === "all" || (mode === "only" ? selected === i : selected !== i);
    });
    a.render();
  }
  if (!parsed) return <p>Loading geometry…</p>;
  const s = parsed.stats;
  return (
    <div className="dustViewer">
      <div className="dustStage" ref={host} />
      <div className="dustTools">
        <select
          aria-label="Camera"
          defaultValue=""
          onChange={(e) => {
            api.current.view(e.target.value);
            e.target.value = "";
          }}
        >
          <option disabled value="">
            Camera
          </option>
          {Object.keys(directions).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button onClick={() => api.current.view("Isometric")}>Fit</button>
        <button aria-pressed={wire} onClick={() => setWire(!wire)}>
          Wireframe
        </button>
        <button aria-pressed={grid} onClick={() => setGrid(!grid)}>
          Grid & axes
        </button>
        <button onClick={() => host.current?.parentElement?.requestFullscreen()}>Fullscreen</button>
        <button
          onClick={() => {
            const a = document.createElement("a");
            a.href = api.current.renderer.domElement.toDataURL();
            a.download = "view.png";
            a.click();
          }}
        >
          Snapshot
        </button>
        {sample && <button onClick={() => api.current.measure(sample)}>Measure FPS</button>}
        <a download="dust.glb" href={"data:model/gltf-binary;base64," + asset}>
          GLB ↓
        </a>
      </div>
      <small>
        {s.meshes} meshes · {s.vertices} vertices · {s.triangles} triangles · {s.materials}{" "}
        materials · {s.bytes} bytes
      </small>
      {canSeparate(parsed.parts) && (
        <button
          aria-pressed={moving}
          onClick={() => {
            setLift(0);
            setDistance(0);
            move(!moving);
          }}
        >
          {moving ? "Stop inspection" : "Lift bearing balls for inspection"}
        </button>
      )}
      <Hybrid names={parsed.parts.map((p) => p.name)} highlight={pick} />
      <div className="dustTools">
        <select aria-label="Component" value={selected} onChange={(e) => pick(+e.target.value)}>
          <option value="-1">Inspect component</option>
          {parsed.parts.map((p, i) => (
            <option key={i} value={i}>
              {p.path}
            </option>
          ))}
        </select>
        <button disabled={selected < 0} onClick={() => show("only")}>
          Isolate
        </button>
        <button disabled={selected < 0} onClick={() => show("hide")}>
          Hide
        </button>
        <button
          onClick={() => {
            pick(-1);
            show("all");
            setDistance(0);
          }}
        >
          Restore all
        </button>
      </div>
      <div className="dustTools">
        {s.meshes > 1 && (
          <label>
            Explode{" "}
            <input
              type="range"
              min="0"
              max="2"
              step=".01"
              value={explode}
              onChange={(e) => setDistance(+e.target.value)}
            />
          </label>
        )}
        <label>
          Light{" "}
          <input
            type="range"
            max="6"
            step=".1"
            value={light}
            onChange={(e) => setLight(+e.target.value)}
          />
        </label>
        <input
          type="color"
          aria-label="Background"
          value={bg}
          onChange={(e) => setBg(e.target.value)}
        />
      </div>
    </div>
  );
}
