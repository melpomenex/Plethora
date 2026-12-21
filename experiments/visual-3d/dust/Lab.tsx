import { inspect } from "./review";
import { Bench } from "./Bench";
import { evaluate } from "./evaluate";
import React, { useState, useEffect, useRef } from "react";
import { defaults, normalize, presets, profile, type Settings } from "./protocol";
import { request, list, persist, details, load, remove, type Result } from "./client";
import { Viewer, type Capture } from "./Viewer";
import { download, type Snapshot } from "../../../src/lib/visuals/three/persistence";
import Viewport from "../Viewport";
import { compile } from "../../../src/lib/visuals/three/core";
import { sanitizeSvg } from "../../../src/lib/visuals/svg/sanitizer";
import "./lab.css";
const examples = [
  "A red cube with a smaller blue sphere resting on top. Two simple solid parts.",
  "A compound microscope with three objective lenses on a rotating turret, adjustable stage, illuminator, eyepiece and distinct focusing knobs.",
  "A ball bearing with concentric inner and outer races and eight evenly spaced balls.",
  "A water molecule with oxygen between two hydrogen atoms, H-O-H angle 104.5 degrees.",
  "A centrifugal pump cutaway with housing, impeller, shaft, inlet and outlet.",
  "Create an archaeological reconstruction of an ancient Roman hypocaust heating system. Show a cutaway of a bathhouse with raised flooring supported by brick pillars, an external furnace, underfloor hot-air passages and hollow wall tiles.",
  "How does a human heart work? Show a cutaway with four chambers, four valves, aorta, pulmonary arteries, pulmonary veins and venae cavae. Distinguish oxygenated and deoxygenated blood pathways using red and blue.",
];
const read = (key: string, fallback: any) => {
  try {
    return JSON.parse(localStorage.getItem("dust:" + key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: any) => localStorage.setItem("dust:" + k, JSON.stringify(v));
export function Svg() {
  const [text, set] = useState(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"><circle cx="100" cy="60" r="45" fill="#5849d5"/></svg>'
  );
  const svg = sanitizeSvg(text);
  return (
    <section className="dust">
      <textarea aria-label="SVG source" value={text} onChange={(e) => set(e.target.value)} />
      {svg.valid ? (
        <img
          width="100%"
          height="400"
          src={"data:image/svg+xml," + encodeURIComponent(svg.sanitizedSvg)}
        />
      ) : (
        <p>SVG rejected</p>
      )}
    </section>
  );
}
export function Lab({ current }: { current: Snapshot }) {
  const [enhance, enhancement] = useState(false);
  const [critic, setCritic] = useState(""),
    [address, endpoint] = useState(defaults.base),
    [limit, attempts] = useState(3),
    [consent, allow] = useState(false);
  const stopReview = useRef(false);
  const [cfg, set] = useState<Settings>(() => read("config", defaults)),
    [key, secret] = useState(""),
    [models, discover] = useState<{ id: string; context?: number }[]>([]);
  const [retrySyntax, setRetrySyntax] = useState<boolean>();
  const retryEnabled = retrySyntax ?? (cfg.base === defaults.base && !key);
  const [prompt, edit] = useState(examples[0]),
    [history, remember] = useState<string[]>(() => read("prompts", []));
  const [state, status] = useState("Ready"),
    [doctor, health] = useState("Run preflight to verify isolation"),
    [busy, lock] = useState(false),
    [elapsed, tick] = useState(0);
  const [result, show] = useState<Result>(),
    [other, compare] = useState<Result | Snapshot>(),
    [records, index] = useState<any[]>([]),
    [filter, search] = useState(""),
    [sort, order] = useState("Date"),
    [blind, mask] = useState(false);
  const [cameras] = useState(() => new EventTarget());
  const active = useRef<AbortController | null>(null),
    raw = useRef<HTMLPreElement>(null),
    link = useRef<any>(null);
  const pending = useRef<{ resolve: (c: Capture) => void; reject: (e: Error) => void } | null>(
    null
  );
  function refresh() {
    list()
      .then(index)
      .catch(() => status("Local storage unavailable"));
  }
  useEffect(() => {
    refresh();
    return () => active.current?.abort();
  }, []);
  function change(delta: Partial<Settings>) {
    if (delta.base !== undefined) {
      secret("");
      setRetrySyntax(undefined);
      discover([]);
    }
    const v = { ...cfg, ...delta };
    set(v);
    try {
      const base = normalize(v.base);
      write("config", v);
      if (delta.base === undefined) write("profiles", { ...read("profiles", {}), [base]: v });
    } catch {}
  }
  function rememberPrompt() {
    const a = [...new Set([prompt, ...history])].slice(0, 40);
    remember(a);
    write("prompts", a);
  }
  async function save(r: Result) {
    try {
      await persist(r);
      refresh();
      status("Saved");
    } catch {
      status("Storage full or unavailable");
    }
  }
  async function run(
    action: string,
    config = cfg,
    text = prompt,
    simplify = false,
    autoRetry = false
  ) {
    if (active.current) return;
    const ac = new AbortController();
    active.current = ac;
    const start = Date.now(),
      clock = setInterval(() => tick(Date.now() - start), 200);
    const effective = simplify
      ? text +
        "\nMake a simplified classroom model using named boxes, cylinders and spheres. Use only sand3d and math, with simple functions and for loops."
      : enhance && action === "generate" && config === cfg
        ? text + "\nUse separate named solid parts, distinct colors and clear separation."
        : text;
    const row: Result = {
      id: crypto.randomUUID(),
      prompt: text,
      effective,
      config: { ...config, context: models.find((m) => m.id === config.model)?.context },
      date: new Date().toISOString(),
      raw: "",
    };
    lock(true);
    tick(0);
    status("Connecting");
    if (action === "generate") {
      show(undefined);
      if (raw.current) raw.current.textContent = "";
    }
    let frame = 0;
    try {
      const send = () =>
        request(action, config, key, row.effective!, ac.signal, (e) => {
          if (e.stage) {
            cancelAnimationFrame(frame);
            frame = 0;
            status((row.syntaxAttempt ? "Retry 1 of 1 · " : "") + e.stage);
          }
          if (e.models) {
            discover(e.models);
            status(e.models.length + " models found");
            if (!cfg.model) {
              const first = e.models.find((x: any) => /dust/i.test(x.id));
              if (first) change({ model: first.id });
            }
          }
          if (e.delta) {
            row.raw += e.delta;
            if (!frame)
              frame = requestAnimationFrame(() => {
                frame = 0;
                status(
                  (row.syntaxAttempt ? "Retry 1 of 1 · " : "") +
                    "Generating program · " +
                    row.raw.length +
                    " characters"
                );
                if (raw.current) raw.current.textContent = row.raw;
              });
          }
          for (const k of ["worker", "stats", "asset", "inference"] as const)
            if (e[k]) Object.assign(row, { [k]: e[k] });
        });
      try {
        await send();
      } catch (error) {
        if (
          !autoRetry ||
          ac.signal.aborted ||
          !(error instanceof Error) ||
          !error.message.startsWith("Python syntax error")
        )
          throw error;
        row.syntaxAttempt = {
          raw: row.raw,
          effective,
          inference: row.inference,
          error: error.message,
        };
        row.raw = "";
        row.inference = undefined;
        row.effective =
          effective +
          "\nBuild the same model with short, complete Sand3D functions. Keep all requested parts and spatial relationships. Use simple expressions, balanced parentheses and consistent indentation.";
        cancelAnimationFrame(frame);
        frame = 0;
        if (raw.current) raw.current.textContent = "";
        status("Syntax error · retrying once");
        await send();
      }
      if (action === "models") return;
      if (!row.stats) throw Error("Incomplete worker result");
      health("Verified · Sand3D 1.7 / bpy 5.2.5");
      if (action === "doctor") {
        status("Sandbox ready");
        return;
      }
      status("Rendering");
      const t = Date.now();
      row.capture = await new Promise<Capture>((resolve, reject) => {
        pending.current = { resolve, reject };
        show({ ...row });
        ac.signal.addEventListener("abort", () => reject(Error("Cancelled")), { once: true });
        AbortSignal.timeout(20000).addEventListener(
          "abort",
          () => reject(Error("Viewer timeout")),
          { once: true }
        );
      });
      row.evaluation = evaluate(row);
      row.renderMs = Date.now() - t;
      row.totalMs = Date.now() - start;
      show({ ...row });
      status(row.syntaxAttempt ? "Complete after syntax retry" : "Complete");
      return row;
    } catch (e) {
      const message = ac.signal.aborted ? "Cancelled" : (e as Error).message;
      status("Failed · " + message);
      if (action === "doctor") health(message);
      if (action === "generate") {
        row.error = message;
        row.totalMs = Date.now() - start;
        row.asset = undefined;
        row.evaluation = evaluate(row);
        show({ ...row });
        return row;
      }
    } finally {
      clearInterval(clock);
      tick(Date.now() - start);
      cancelAnimationFrame(frame);
      pending.current = null;
      active.current = null;
      lock(false);
    }
  }
  async function review(original: Result, rounds: number) {
    if (active.current || !consent || cfg.base !== original.config.base) return;
    stopReview.current = false;
    let best = original,
      prior = -1,
      candidate = original;
    try {
      await persist(original);
      for (let i = 0; i <= rounds && !stopReview.current; i++) {
        const ac = new AbortController();
        active.current = ac;
        lock(true);
        status("Evaluating · advisory vision only");
        const opinion = await inspect(candidate, address, critic, ac.signal);
        active.current = null;
        candidate = { ...candidate, review: JSON.stringify(opinion) };
        await persist(candidate);
        refresh();
        if (opinion.report.score <= prior || candidate.evaluation?.verdict === "Rejected") break;
        best = candidate;
        prior = opinion.report.score;
        if (i === rounds || prior >= 90 || stopReview.current) break;
        const next = await run(
          "generate",
          original.config,
          original.prompt + "\nRefinement: " + opinion.report.corrections.slice(0, 1000)
        );
        if (!next) break;
        candidate = { ...next, parent: original.id };
        await persist(candidate);
        refresh();
        if (candidate.error) break;
      }
      show(best);
      status("Review saved · confirm manually");
    } catch (e) {
      status(String(e));
    } finally {
      active.current = null;
      lock(false);
      refresh();
    }
  }
  const p = profile(cfg.model);
  const fields = (k: "temperature" | "tokens" | "timeout" | "seed", title: string) => (
    <label>
      {title}
      <input
        type="number"
        step="any"
        value={cfg[k] ?? ""}
        onChange={(e) => change({ [k]: e.target.value === "" ? undefined : +e.target.value })}
      />
    </label>
  );
  const fail = (s: string) => (pending.current ? pending.current.reject(Error(s)) : status(s));
  return (
    <section className="dust">
      <div className="dustForm">
        <h2>Sandflow Dust</h2>
        <fieldset disabled={busy}>
          <label>
            Endpoint
            <select
              value={Object.keys(presets).find((k) => presets[k] === cfg.base) ?? "Custom"}
              onChange={(e) =>
                change(
                  read("profiles", {})[presets[e.target.value]] ?? {
                    name: e.target.value,
                    base: presets[e.target.value] ?? "",
                    model: "",
                  }
                )
              }
            >
              {[...Object.keys(presets), "Custom"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <input
            aria-label="Base URL"
            value={cfg.base}
            onChange={(e) => change({ base: e.target.value, model: "" })}
          />
          <details>
            <summary>Profile & credentials</summary>
            <select
              aria-label="Saved profiles"
              value=""
              onChange={(e) => change(read("profiles", {})[e.target.value])}
            >
              <option value="" disabled>
                Saved endpoints
              </option>
              {Object.values(read("profiles", {}) as Record<string, Settings>).map((p) => (
                <option key={p.base} value={normalize(p.base)}>
                  {p.name} · {p.base}
                </option>
              ))}
            </select>
            <input
              aria-label="Profile name"
              value={cfg.name}
              onChange={(e) => change({ name: e.target.value })}
            />
            <input
              placeholder="API key · session only"
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => secret(e.target.value)}
            />
          </details>
          <div className="dustTools">
            <button onClick={() => run("models")}>Test connection</button>
            <button onClick={() => run("models")}>Refresh models</button>
          </div>
          <label>
            Model
            <input
              list="modelList"
              placeholder="Search or enter model ID"
              value={cfg.model}
              onChange={(e) =>
                change({ model: e.target.value, revision: undefined, sizeOverride: undefined })
              }
            />
          </label>
          <datalist id="modelList">
            {models.map((m) => (
              <option key={m.id}>{m.id}</option>
            ))}
          </datalist>
          <small>
            {[
              p.family,
              cfg.sizeOverride || p.size,
              p.quantization,
              models.find((x) => x.id === cfg.model)?.context,
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
          <details>
            <summary>Generation settings</summary>
            <label>
              Reported size override
              <select
                value={cfg.sizeOverride ?? ""}
                onChange={(e) => change({ sizeOverride: e.target.value || undefined })}
              >
                <option value="">Auto / unknown</option>
                <option>2B</option>
                <option>4B</option>
                <option>9B</option>
              </select>
            </label>
            <input
              placeholder="Revision or digest (if known)"
              value={cfg.revision ?? ""}
              onChange={(e) => change({ revision: e.target.value })}
            />
            <label>
              <input
                type="checkbox"
                checked={retryEnabled}
                onChange={(e) => setRetrySyntax(e.target.checked)}
              />{" "}
              Retry syntax errors once (one extra model request)
            </label>
            {fields("tokens", "Max tokens")}
            {fields("temperature", "Temperature")}
            {fields("seed", "Seed")}
            {fields("timeout", "Timeout (s)")}
            <label>
              <input
                type="checkbox"
                checked={cfg.stream}
                onChange={(e) => change({ stream: e.target.checked })}
              />{" "}
              Stream
            </label>
            <label>
              <input
                type="checkbox"
                checked={enhance}
                onChange={(e) => enhancement(e.target.checked)}
              />{" "}
              Emphasize named parts in manual prompts
            </label>
          </details>
          <select aria-label="Examples and history" value="" onChange={(e) => edit(e.target.value)}>
            <option disabled value="">
              Examples & saved prompts
            </option>
            {[...new Set([...history, ...examples])].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <textarea
            aria-label="Object description"
            placeholder="Ask a question or describe a model to explore"
            rows={4}
            value={prompt}
            onChange={(e) => edit(e.target.value)}
          />
          <div className="dustTools">
            <button onClick={rememberPrompt}>Save prompt</button>
            <button onClick={() => edit("")}>Clear</button>
          </div>
        </fieldset>
        <div className="dustTools">
          <button
            disabled={busy || !cfg.model || !prompt.trim()}
            className="primary"
            onClick={() => run("generate", cfg, prompt, false, retryEnabled)}
          >
            {result ? "Regenerate" : "Generate"}
          </button>
          <button
            disabled={!busy}
            onClick={() => {
              stopReview.current = true;
              active.current?.abort();
            }}
          >
            Cancel
          </button>
        </div>
        <small>Sandbox · {doctor}</small>
        <button disabled={busy} onClick={() => run("doctor")}>
          Check sandbox
        </button>
      </div>
      <div className="dustOutput">
        <div className="bar">
          <strong role="status">
            {state} · {(elapsed / 1000).toFixed(1)} s
          </strong>
          {result && (
            <button disabled={busy} className="primary" onClick={() => save(result)}>
              Save result
            </button>
          )}
        </div>
        <div className={other ? "dustPair" : ""}>
          <div>
            {result?.asset ? (
              <>
                <small>
                  {blind ? "A" : result.config.model} · {result.totalMs ?? "…"} ms ·{" "}
                  {result.inference?.tokens ?? "Unknown"} tokens ·{" "}
                  {result.evaluation?.scientific ?? "Pending"}
                  {result.fps != null && " · " + result.fps + " FPS"}
                </small>
                <Viewer
                  asset={result.asset}
                  cameras={cameras}
                  sample={
                    busy
                      ? undefined
                      : (fps) =>
                          show((current) =>
                            current?.id === result.id ? { ...current, fps } : current
                          )
                  }
                  ready={(c) => pending.current?.resolve(c)}
                  fail={fail}
                />
              </>
            ) : (
              <div className="dustEmpty">
                {!busy &&
                (result?.error?.startsWith("Program policy rejected") ||
                  result?.error?.startsWith("Python syntax error")) ? (
                  <div>
                    <h2>
                      {result.error.startsWith("Python syntax error")
                        ? "Dust generated invalid Python"
                        : "Dust generated unsupported Python"}
                    </h2>
                    <p>
                      The worker stopped before execution. Try a simpler model of the same subject
                      with named shapes.
                    </p>
                    <button
                      className="primary"
                      disabled={!cfg.model}
                      onClick={() => {
                        edit(result.prompt);
                        run("generate", cfg, result.prompt, true);
                      }}
                    >
                      Retry with simple shapes
                    </button>
                  </div>
                ) : (
                  <>
                    <h2>{busy ? state : "Object preview"}</h2>
                    <p>
                      {busy
                        ? "Source and diagnostics appear below."
                        : "Select a model and describe an object to inspect its geometry."}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
          {other && (
            <div>
              <button onClick={() => compare(undefined)}>Close comparison</button>
              {"scene" in other ? (
                <Viewport
                  scene={other.scene}
                  frame={compile(other.scene, other.time)}
                  selected=""
                  select={() => {}}
                  edit={() => {}}
                  link={link}
                  dark={false}
                  instance={0}
                />
              ) : (
                <>
                  <small>{blind ? "B" : other.config.model}</small>
                  {other.asset && <Viewer cameras={cameras} asset={other.asset} fail={fail} />}
                  <p>
                    {other.totalMs} ms · {other.inference?.tokens ?? "Unknown"} tokens ·{" "}
                    {other.evaluation?.scientific ?? "Pending"}
                  </p>
                </>
              )}
            </div>
          )}
        </div>
        <details>
          <summary>Generated source</summary>
          {result?.syntaxAttempt && (
            <details>
              <summary>First attempt · {result.syntaxAttempt.error}</summary>
              <pre>{result.syntaxAttempt.raw}</pre>
            </details>
          )}
          <pre ref={raw} hidden={!busy} />
          {!busy && <pre>{result?.raw}</pre>}
        </details>
        {result && (
          <>
            <details>
              <summary>Prompt, geometry & diagnostics</summary>
              <pre>{JSON.stringify(details(result), null, 2)}</pre>
            </details>
            <div className="dustTools">
              <button
                onClick={() =>
                  compare(
                    result.structured?.scene ? { scene: result.structured.scene, time: 0 } : current
                  )
                }
              >
                Compare structured scene
              </button>
              <button aria-pressed={blind} onClick={() => mask(!blind)}>
                Blind labels
              </button>
              <button
                onClick={() =>
                  download(
                    new Blob([JSON.stringify({ ...result, messages: details(result).messages })]),
                    "dust.json"
                  )
                }
              >
                Export bundle
              </button>
              <input
                placeholder="Review notes"
                value={result.notes ?? ""}
                onChange={(e) => show({ ...result, notes: e.target.value })}
              />
              <input
                type="number"
                placeholder="Rating / 5"
                min="1"
                max="5"
                value={result.rating ?? ""}
                onChange={(e) => show({ ...result, rating: +e.target.value })}
              />
            </div>
          </>
        )}
        {result?.capture && (
          <details>
            <summary>Optional vision review</summary>
            <input
              aria-label="Vision endpoint"
              value={address}
              onChange={(e) => {
                endpoint(e.target.value);
                allow(false);
              }}
            />
            <input
              placeholder="Vision model"
              value={critic}
              onChange={(e) => {
                setCritic(e.target.value);
                allow(false);
              }}
            />
            <label>
              Repair limit{" "}
              <input
                type="number"
                min="0"
                max="3"
                value={limit}
                onChange={(e) => attempts(Math.max(0, Math.min(3, Math.floor(+e.target.value))))}
              />
            </label>
            <p>
              <label>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => allow(e.target.checked)}
                />{" "}
                Send six views, prompt, checks and part labels to this approved local vision model.
                Save all attempts.
              </label>
            </p>
            <button
              disabled={!consent || busy || !critic || result.config.base !== cfg.base}
              onClick={() => review(result, 0)}
            >
              Review only
            </button>
            <button
              disabled={!consent || busy || !critic || !limit || result.config.base !== cfg.base}
              onClick={() => review(result, limit)}
            >
              Review & refine
            </button>
          </details>
        )}
        <Bench
          cfg={cfg}
          models={models.map((m) => m.id)}
          busy={busy}
          run={run}
          refresh={refresh}
          status={status}
        />
        <h2 id="dust-gallery">Gallery · Dust ({records.length})</h2>
        <div className="dustTools">
          <input
            placeholder="Model, Q6, success, failed…"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <select value={sort} onChange={(e) => order(e.target.value)}>
            <option>Date</option>
            <option>Duration</option>
            <option>Rating</option>
            <option>Score</option>
          </select>
        </div>
        {records
          .filter((r) =>
            (r.config.model + " " + r.prompt + " " + (r.error ? "failed" : "success"))
              .toLowerCase()
              .includes(filter.toLowerCase())
          )
          .sort((a, b) =>
            sort === "Duration"
              ? a.totalMs - b.totalMs
              : sort === "Score"
                ? (b.evaluation?.points ?? 0) - (a.evaluation?.points ?? 0)
                : sort === "Rating"
                  ? (b.rating || 0) - (a.rating || 0)
                  : b.date.localeCompare(a.date)
          )
          .map((r) => (
            <div className="dustTools" key={r.id}>
              {r.thumb && <img width="70" loading="lazy" src={r.thumb} />}
              <small>
                {r.prompt.slice(0, 60)} · {r.error || r.totalMs + " ms"} ·{" "}
                {blind ? "" : r.config.model}
              </small>
              <button
                disabled={busy}
                onClick={async () => {
                  show(await load(r.id));
                  edit(r.prompt);
                  status(r.error || "Reopened");
                }}
              >
                Open
              </button>
              <button disabled={!!r.error} onClick={async () => compare(await load(r.id))}>
                Compare
              </button>
              <button
                onClick={async () => {
                  await remove(r.id);
                  refresh();
                }}
              >
                Delete
              </button>
            </div>
          ))}
      </div>
    </section>
  );
}
