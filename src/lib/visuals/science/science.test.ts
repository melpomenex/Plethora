import { it, expect, vi } from "vitest";
import { requestFor, mediumFor, incidence } from "./request";
import { decodeInline, encode } from "../three/answer";
import { compile, template } from "../three/core";
import { occupancy, studyWitness, parseStudyVerdict } from "./witness";
import { knownScienceRepair } from "./repairs";
import { publishVisual, withheld } from "./publication";
import { measureSanitized } from "./svg";
import { sanitizeSvg } from "../svg/sanitizer";
import { admitLesson } from "./lesson";
import { saveVisualArtifact } from "../persistence/repository";
import { buildVisualArtifactFromPayload } from "../agent/orchestrator";
vi.mock("../three/capture", () => ({ captureScene: () => "data:image/png;base64,iVBORw0KGgo=" }));
vi.mock("../svg/runtime", () => ({
  renderSvgToPng: async () => ({ dataUrl: "data:image/png;base64,iVBORw0KGgo=" }),
}));
const signal = new AbortController().signal;
const pass = JSON.stringify({ verdict: "pass", answerAccurate: true, issues: [] });
const repair = JSON.stringify({ verdict: "repair", answerAccurate: false, issues: ["incorrect"] });
const raw =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="40" cy="60" r="12" fill="red"/></svg>';
const svg = "Figure\n```plethora-svg\n" + raw + "\n```";
it.each([
  ["8 amps downward", -8],
  ["Eight amperes downward", -8],
  ["-4 A", -4],
  ["zero amperes", 0],
  ["1e-2 A", 0.01],
] as const)("grounds %s", (q, n) => {
  const s = decodeInline('{"template":"magnetic"}', "Show a straight wire carrying " + q);
  expect(s.params.current).toBe(n);
  expect(compile(s).parts.some((p) => p.id === "current")).toBe(n !== 0);
});
it("keeps provenance and SI dimensions", () => {
  expect(requestFor("0.5 metres", "50 cm").facts.map((f) => [f.value, f.origin])).toEqual([
    [0.5, "student"],
    [0.5, "source"],
  ]);
  expect(requestFor("A has length three, magnitude of B is 4").facts.map((f) => f.value)).toEqual([
    3, 4,
  ]);
  expect(incidence("30° from the surface")).toBe(60);
});
it.each(["text only", "explain in words", "without a picture", "define gravity", "no visuals"])(
  "omits for %s",
  async (question) => {
    expect(await publishVisual(svg, { question, signal })).toBe("Figure");
  }
);
it("distinguishes a 3D prohibition from a visual prohibition", async () => {
  expect(mediumFor("no 3D")).toBe("flat");
  expect(await publishVisual(svg, { question: "no 3D", signal })).toBe(svg);
  expect(await publishVisual(encode(template("crystal")), { question: "SVG only", signal })).toBe(
    withheld()
  );
});
it.each([1, 2, 4])("counts %s effective sites", (n) => {
  expect(occupancy(compile(template("crystal", { type: Math.log2(n) })).parts)).toBe(n);
});
it("rejects FCC for BCC and preserves FCC-first comparison", async () => {
  const fcc = encode(template("crystal", { type: 2 }));
  const review = vi.fn(async () => pass);
  expect(await publishVisual("BCC\n" + fcc, { question: "Show BCC", signal, review })).toBe(
    withheld("scientific_contradiction")
  );
  expect(review).not.toHaveBeenCalled();
  expect(await publishVisual(fcc, { question: "Compare FCC and BCC", signal, review })).toBe(fcc);
});
it("retains southern opening and perpendicular terminator", () => {
  const s = decodeInline('{"template":"seasons"}', "Show southern summer with 10° tilt");
  expect(s.params.tilt).toBe(10);
  expect(decodeInline(encode(s).split("\n")[1]).start).toBe(6);
  for (const [t, d] of [
    [0, 10],
    [3, 0],
    [6, -10],
  ]) {
    const f = compile(s, t);
    expect(f.values["Solar declination (°)"]).toBeCloseTo(d);
    const p = f.parts.find((p) => p.id === "earth")!.at!;
    for (const x of f.parts.find((p) => p.id === "terminator")!.points!)
      expect(x.reduce((v, n, i) => v + (n - p[i]) * p[i], 0)).toBeCloseTo(0);
  }
});
it("measures actual input lengths, swap and parallel endpoints", () => {
  const q = "Show cross product swap with |A| = 3 and |B| = 4 and an angle slider to parallel";
  const s = knownScienceRepair(q)!.scene!;
  const f = compile({ ...s, params: { theta: 90 } });
  expect(f.values["|ab|"]).toBeCloseTo(12);
  expect(f.parts.find((p) => p.id === "ab")!.end![1]).toBeCloseTo(
    -f.parts.find((p) => p.id === "ba")!.end![1]
  );
  expect(compile({ ...s, params: { theta: 0 } }).values["|ab|"]).toBe(0);
  expect(studyWitness(q, "", s, 0, signal).checks).toEqual([]);
  s.controls![0].min = 0.9;
  expect(studyWitness(q, "", s, 0, signal).checks.length).toBeGreaterThan(0);
});
it("retains sub-mesh magnitudes", () => {
  const s = decodeInline(
    JSON.stringify({
      scene: {
        title: "Small",
        objects: [
          { id: "a", kind: "arrow", end: [1, 0, 0] },
          { id: "b", kind: "arrow", end: [1, 1e-10, 0] },
          { id: "c", kind: "cross", refs: ["a", "b"] },
        ],
      },
    })
  );
  expect(compile(s).values["|c|"]).toBe(1e-10);
});
it.each(["60° from the normal", "30° from the surface"])("checks Snell geometry at %s", (a) => {
  const q = "Show light from air into water at " + a;
  const s = knownScienceRepair(q)!.scene!;
  const w = studyWitness(q, "", s, 0, signal);
  expect(w.checks).toEqual([]);
  expect(w.evidence.samples[0].opticalAngles!.transmittedDegrees).toBeCloseTo(40.52, 1);
  s.objects.find((o) => o.id === "incoming")!.end = [1, 0, 0];
  expect(studyWitness(q, "", s, 0, signal).checks.length).toBeGreaterThan(0);
});
it("rejects nested reflected gravity and offscreen anchors", () => {
  const result = sanitizeSvg(
    raw.replace(
      "</svg>",
      '<defs><marker id="tip" markerWidth="5" markerHeight="5"><path d="M0 0 L4 2 L0 4Z"/></marker></defs><g transform="translate(0 90)"><g transform="scale(1 -1)"><line id="gravity" x1="10" y1="10" x2="10" y2="60" marker-end="url(#tip)" stroke="red"/></g></g><text x="150" y="10">Outside</text></svg>'
    )
  );
  expect(result.valid).toBe(true);
  expect(measureSanitized(result.sanitizedSvg).findings.map((f) => f.code)).toEqual([
    "GRAVITY_DIRECTION",
    "OFFSCREEN_LABEL",
  ]);
  expect(measureSanitized(raw).scope).toBe("unsupported");
});
it("requires a fresh verdict on revision", async () => {
  const review = vi.fn().mockResolvedValueOnce(repair).mockResolvedValueOnce(pass);
  const next = svg.replace("Figure", "Corrected");
  expect(
    await publishVisual(svg, {
      signal,
      question: "SVG only",
      review,
      attempts: 1,
      replacement: () => next,
    })
  ).toBe(next);
  expect(review).toHaveBeenCalledTimes(2);
});
it("withholds after exhausted review and invalid responses", async () => {
  expect(() => parseStudyVerdict('{"verdict":"pass"}')).toThrow();
  for (const verdict of ["bad", repair])
    expect(
      await publishVisual(svg, { question: "SVG only", signal, review: async () => verdict })
    ).toBe(withheld(verdict === repair ? "repair_exhausted" : "invalid_reviewer_response"));
  expect(await publishVisual(svg, { question: "SVG only", signal, strict: true })).toBe(
    withheld("reviewer_unavailable")
  );
});
it("invalidates late approval", async () => {
  const c = new AbortController();
  await expect(
    publishVisual(svg, {
      question: "SVG only",
      signal: c.signal,
      review: async () => {
        c.abort();
        return pass;
      },
    })
  ).rejects.toThrow();
  await expect(
    publishVisual(svg, { question: "SVG only", signal, current: () => false })
  ).rejects.toThrow();
});
it("rejects unsafe storage and mismatched lesson quantities", async () => {
  const artifact = buildVisualArtifactFromPayload({
    kind: "svg",
    svg: "<svg><script>bad()</script></svg>",
  });
  await expect(saveVisualArtifact(artifact)).rejects.toThrow();
  expect(
    admitLesson({ kind: "incline", angle: 20, forces: "weight" }, "Show a 30° incline", "")
  ).toBeUndefined();
});
it("binds a 3 by 4 catalog cross product and exact antiparallel zero", () => {
  const s = decodeInline(
    '{"template":"cross"}',
    "Show perpendicular cross product |A| = 3, |B| = 4"
  );
  expect(compile(s).values.Area).toBe(12);
  expect(compile({ ...s, params: { ...s.params, angle: 180 } }).values.Area).toBe(0);
});
it("switches from transmission to total internal reflection", () => {
  const s = decodeInline(
    '{"template":"refraction"}',
    "Show a ray from water into air at 40° to the normal"
  );
  expect(compile(s).parts.some((p) => p.id === "out")).toBe(true);
  expect(
    compile({ ...s, params: { ...s.params, angle: 55 } }).parts.some((p) => p.id === "out")
  ).toBe(false);
});
it("rejects premature lens bends and checks inverted equal size", () => {
  const q = "thin converging lens at twice the focal length with principal rays";
  const s = knownScienceRepair(q)!.scene!;
  expect(studyWitness(q, "", s, 0, signal).checks).toEqual([]);
  expect(compile(s).parts.find((p) => p.id === "image")!.end).toEqual([2, -1, 0]);
  s.objects.find((o) => o.id === "parallelIn")!.end = [-0.5, 1, 0];
  expect(studyWitness(q, "", s, 0, signal).checks).toContain("RELATION");
});
it("measures mechanics after rotation", () => {
  const lines = '<line id="ramp" x2="20" y2="10"/><line id="normalForce" x2="10" y2="20"/>';
  const m = measureSanitized(
    raw.replace("</svg>", '<g transform="rotate(30)">' + lines + "</g></svg>")
  );
  expect(m.findings[0].code).toBe("NORMAL_FORCE");
});
it("sweeps the actual plot renderer and rejects disconnected controls", async () => {
  const { measureInteractive } = await import("./interactive");
  const spec = {
    kind: "function-plot" as const,
    title: "Gain",
    series: [{ id: "series", label: "Line", expression: "a*x" }],
    parameters: [{ name: "a", label: "Gain", min: 0, max: 1, step: 0.1, defaultValue: 0.5 }],
  };
  expect(measureInteractive(spec, "vary gain", signal).endpoints).toEqual([[0, 0.5, 1]]);
  spec.series[0].expression = "x";
  expect(() => measureInteractive(spec, "vary gain", signal)).toThrow("Static control");
});
it("does not carry invalid geometry through SVG model repair", async () => {
  const review = vi.fn(async () => repair);
  const out = await publishVisual(svg, {
    question: "SVG only",
    signal,
    review,
    attempts: 2,
    revise: async () =>
      JSON.stringify({ answer: "Revision", svg: "<svg><script>invalid()</script></svg>" }),
  });
  expect(out).toBe(withheld("repair_exhausted"));
  expect(review).toHaveBeenCalledTimes(1);
});
it("keeps a stable artifact for a message and invalidates it after editing", () => {
  const make = (svg: string) =>
    buildVisualArtifactFromPayload(
      { kind: "svg", svg },
      { conversationId: "chat", messageId: "turn" }
    );
  expect(make(raw).id).toEqual(make(raw).id);
  expect(make(raw).id).not.toEqual(make(raw.replace("red", "green")).id);
});
it("does not serialize model labels in measurements", () => {
  const m = measureSanitized(
    raw.replace("</svg>", '<text id="private" x="110" y="0">secret</text></svg>')
  );
  expect(JSON.stringify(m)).not.toMatch(/private|secret/);
});
it("accepts fenced JSON from model repair and re-reviews it", async () => {
  const review = vi.fn().mockResolvedValueOnce(repair).mockResolvedValueOnce(pass);
  const fixedSvg = raw.replace("red", "blue");
  const out = await publishVisual(svg, {
    question: "SVG only",
    signal,
    review,
    attempts: 1,
    revise: async () => "```json\n" + JSON.stringify({ answer: "Fixed", svg: fixedSvg }) + "\n```",
  });
  expect(out).toBe("Fixed\n\n```plethora-svg\n" + fixedSvg + "\n```");
  expect(review).toHaveBeenCalledTimes(2);
});
it("downscales oversized SVG review PNGs before failing capture", async () => {
  const runtime = await import("../svg/runtime");
  const spy = vi
    .spyOn(runtime, "renderSvgToPng")
    .mockResolvedValueOnce({
      dataUrl: "data:image/png;base64,iVBORw0KGgo=" + "A".repeat(360000),
      width: 1024,
      height: 768,
    })
    .mockResolvedValueOnce({
      dataUrl: "data:image/png;base64,iVBORw0KGgo=",
      width: 768,
      height: 576,
    });
  const review = vi.fn(async () => pass);
  const out = await publishVisual(svg, { question: "SVG only", signal, review });
  expect(out).toBe(svg);
  expect(spy).toHaveBeenCalledTimes(2);
  expect(spy).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({ width: 768, height: 576 })
  );
  spy.mockRestore();
});
