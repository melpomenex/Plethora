import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../lib/i18n";
import { compile, controls, demoFor, duration, template } from "../../lib/visuals/three/core";
import { viewer, type Viewer } from "../../lib/visuals/three/render";
import type { Params, Scene } from "../../lib/visuals/three/types";

export default function InlineSpatialViewer({
  demoId,
  customScene,
}: {
  demoId?: string;
  customScene?: Scene;
}) {
  const scene = useMemo(() => customScene ?? template(demoId!), [customScene, demoId]);
  // A new baseline must discard the previous camera and all exploration state.
  const identity = JSON.stringify(scene);
  return <Session key={identity} scene={scene} />;
}

function Session({ scene }: { scene: Scene }) {
  const { t } = useI18n();
  const spec = demoFor(scene);
  const [adjusted, setAdjusted] = useState<Params>({});
  const params = useMemo(() => ({ ...scene.params, ...adjusted }), [scene, adjusted]);
  const [time, setTime] = useState(scene.start??0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [explode, setExplode] = useState(0);
  const [visible, setVisible] = useState(true);
  const [labels, setLabels] = useState(false);
  const [selected, select] = useState("");
  const [isolated, setIsolated] = useState(false);
  const [hidden, hide] = useState<string[]>([]);
  const [expanded, expand] = useState(false);
  const [dark, setDark] = useState(document.documentElement.dataset.theme === "dark");
  const [step, advance] = useState(0);
  const [prediction, predict] = useState("");
  const [checked, check] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const resetPending = useRef(false);
  const active = useRef<Viewer | undefined>(undefined);
  const end = duration(scene);
  const frame = useMemo(() => {
    try {
      return compile({ ...scene, params }, time);
    } catch {
      return undefined;
    }
  }, [scene, params, time]);

  useEffect(() => {
    if (!playing || !end || !visible) return;
    let animation = 0,
      last = performance.now();
    const tick = (now: number) => {
      const elapsed = now - last;
      if (elapsed >= 1000 / 30 - 1) {
        last = now;
        setTime((value) => Math.min(end, value + Math.min(0.15, elapsed / 1000) * speed));
      }
      animation = requestAnimationFrame(tick);
    };
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [playing, end, speed, visible]);

  useEffect(() => {
    if (unavailable || !frame || time >= end) setPlaying(false);
  }, [unavailable, frame, end, time]);

  useEffect(() => {
    const stage = host.current!;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(stage);
    const theme = new MutationObserver(() =>
      setDark(document.documentElement.dataset.theme === "dark")
    );
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const recovered = () => setUnavailable(false);
    try {
      active.current = viewer(
        stage,
        select,
        () => setUnavailable(true),
        () => {}
      );
      active.current.canvas.addEventListener("webglcontextrestored", recovered);
      setUnavailable(false);
    } catch {
      setUnavailable(true);
    }
    return () => {
      observer.disconnect();
      theme.disconnect();
      active.current?.canvas.removeEventListener("webglcontextrestored", recovered);
      active.current?.close();
      active.current = undefined;
    };
  }, []);
  useEffect(() => {
    if (!frame || unavailable) return;
    const isolatedHidden =
      isolated && selected
        ? frame.parts.filter((p) => p.id !== selected).map((p) => p.id)
        : [];
    try {
      active.current?.update(
        frame,
        {
          axes: scene.axes ?? false,
          grid: scene.grid ?? false,
          hidden: [...(scene.hidden ?? []), ...hidden, ...isolatedHidden],
          labels,
          dark,
          clip: 1,
          explode,
          selected,
        },
        resetPending.current,
        scene
      );
      resetPending.current = false;
    } catch {
      setUnavailable(true);
    }
  }, [frame, scene, hidden, isolated, labels, dark, selected, explode, unavailable]);
  const part = frame?.parts.find((p) => p.id === selected);
  const lesson = spec?.lesson;
  const prompts = lesson ? [lesson.predict, lesson.explore, lesson.explain, lesson.try] : [];
  const reset = () => {
    setAdjusted({});
    setPlaying(false);
    setTime(scene.start ?? 0);
    select("");
    setIsolated(false);
    hide([]);
    setSpeed(1);
    setExplode(0);
    setLabels(false);
    // Refit once the reset parameters and visibility have reached the renderer.
    resetPending.current = true;
  };
  return (
    <figure
      className="uv-inline-spatial"
      data-expanded={expanded}
      onKeyDown={(event) => {
        if (expanded && event.key === "Escape") {
          event.stopPropagation();
          expand(false);
        }
      }}
    >
      <figcaption>{scene.title}{(Object.keys(adjusted).length>0||time!==(scene.start??0)||explode!==0||hidden.length>0) && <small> · {t("assistant.visualExploring","Exploring changed values")}</small>}</figcaption>
      {spec && <p>{spec.description}</p>}
      <div
        ref={host}
        className="uv-inline-spatial-stage"
        aria-label={scene.title}
        role="img"
        hidden={unavailable || !frame}
        tabIndex={0}
        onKeyDown={(event) => {
          const v = active.current;
          if (!v) return;
          if (event.key === "+" || event.key === "-") {
            const pose = v.pose();
            v.restore({
              ...pose,
              zoom: Math.max(0.1, Math.min(10, pose.zoom * (event.key === "+" ? 1.2 : 1 / 1.2))),
            });
          } else if (event.key.startsWith("Arrow")) {
            event.preventDefault();
            v.fit(
              event.key === "ArrowUp"
                ? "Top"
                : event.key === "ArrowRight"
                  ? "Side"
                  : event.key === "ArrowLeft"
                    ? "Front"
                    : "Auto"
            );
          }
        }}
      />
      <div className="uv-inline-spatial-controls">
        <button type="button" aria-pressed={expanded} onClick={() => expand(!expanded)}>
          {t(expanded ? "common.close" : "common.expand")}
        </button>
        <button type="button" onClick={() => active.current?.fit()}>
          {t("assistant.spatialResetView")}
        </button>
        <button type="button" aria-pressed={labels} onClick={() => setLabels(!labels)}>
          {t("assistant.spatialLabels")}
        </button>
        <button type="button" onClick={reset}>
          {t("focusTimer.reset")}
        </button>
        {frame && (
          <select
            aria-label={t("assistant.spatialObjects")}
            value={part?.id ?? ""}
            onChange={(event) => {
              const next = event.target.value;
              select(next);
              if (!next) setIsolated(false);
            }}
          >
            <option value="">{t("assistant.spatialObjects")}</option>
            {frame.parts
              .filter((p) => !scene.hidden?.includes(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label ?? p.id}
                </option>
              ))}
          </select>
        )}
        {part && (
          <>
            <button
              type="button"
              aria-pressed={isolated}
              onClick={() => setIsolated((prev) => !prev)}
            >
              {isolated ? "Show all" : "Isolate"}
            </button>
            <button
              type="button"
              onClick={() =>
                hide((prev) =>
                  prev.includes(selected) ? prev.filter((id) => id !== selected) : [...prev, selected]
                )
              }
            >
              {t(hidden.includes(selected) ? "learningCards.show" : "learningCards.hide")}{" "}
              {part.label ?? part.id}
            </button>
          </>
        )}
      </div>
      {part && (
        <p className="uv-inline-spatial-part-desc" role="status">
          <strong>{part.label ?? part.id}</strong> — {part.kind}
          {part.end ? " (directional connector/flow)" : ""}
        </p>
      )}
      {(unavailable || !frame) && <p role="status">{t("assistant.spatialUnavailable")}</p>}
      <div className="uv-inline-spatial-controls">
        {frame && frame.parts.length > 1 && (
          <label>
            Explode ({Math.round(explode * 100)}%)
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={explode}
              onChange={(event) => setExplode(+event.target.value)}
            />
          </label>
        )}
        {controls(scene).map((control) => (
          <label key={control.key} title={control.hint}>
            {control.label} ({params[control.key]}
            {control.unit ? " " + control.unit : ""})
            <input
              type="range"
              min={control.min}
              max={control.max}
              step={control.step}
              value={params[control.key]}
              onChange={(event) => {
                const value = +event.target.value;
                setAdjusted((prev) => ({ ...prev, [control.key]: value }));
                check(false);
              }}
            />
          </label>
        ))}
        {end > 0 && (
          <>
            <button
              type="button"
              disabled={unavailable || !frame}
              onClick={() => {
                // On phones the playback controls can scroll the stage entirely off screen.
                if (!playing && !visible) host.current?.scrollIntoView({block: "nearest", behavior: "instant"});
                if (time >= end) setTime(0);
                setPlaying((value) => !value);
              }}
            >
              {t(playing ? "audio.pause" : "audio.play")}
            </button>
            <label>
              {t("audio.speed")} ({speed.toFixed(1)}×)
              <input
                type="range"
                min={0.1}
                max={2}
                step={0.1}
                value={speed}
                onChange={(e) => setSpeed(+e.target.value)}
              />
            </label>
            <label>
              {t("assistant.spatialTime")} ({time.toFixed(2)} s)
              <input
                type="range"
                min={0}
                max={end}
                step={0.01}
                value={time}
                onChange={(event) => {
                  setPlaying(false);
                  setTime(+event.target.value);
                }}
              />
            </label>
          </>
        )}
      </div>
      {frame && (
        <div className="uv-inline-spatial-values">
          {Object.entries(frame.values).map(([name, n]) => (
            <span key={name}>
              {name} <b>{typeof n === "number" ? +n.toPrecision(4) : n}</b>
            </span>
          ))}
        </div>
      )}
      {lesson && frame && (
        <details>
          <summary>{t("assistant.spatialExplore")}</summary>
          <p>{prompts[step]}</p>
          {step === 0 ? (
            <textarea
              aria-label={lesson.predict}
              value={prediction}
              maxLength={512}
              onChange={(e) => predict(e.target.value)}
            />
          ) : (
            prediction && <blockquote>{prediction}</blockquote>
          )}
          <div className="uv-inline-spatial-controls">
            {step > 0 && (
              <button type="button" onClick={() => advance(step - 1)}>
                {t("common.back")}
              </button>
            )}
            {step < 3 ? (
              <button type="button" onClick={() => advance(step + 1)}>
                {t("common.next")}
              </button>
            ) : (
              <button type="button" onClick={() => check(true)}>
                {t("assistant.spatialCheck")}
              </button>
            )}
          </div>
          {step === 3 && checked && (
            <p role="status">{lesson.assess(params, frame) ? lesson.success : lesson.retry}</p>
          )}
        </details>
      )}
    </figure>
  );
}
