// Offline tests. Provider responses below are intentionally malformed or synthetic fixtures.
import { afterEach, describe, expect, it, vi } from "vitest";
import { generate } from "./generation.ts";
import { compile, template } from "./core.ts";
import { demos } from "./demos.ts";
import { complete, listLocalModels } from "./provider.ts";

afterEach(() => vi.unstubAllGlobals());

describe("routing and immutable edits", () => {
  it("can find every reference by title without inference", async () => {
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    for (const demo of demos) {
      const result = await generate({ prompt: "Show me " + demo.title });
      expect(result.scene?.template).toBe(demo.id);
      expect(result.raw).toBeUndefined();
    }
    expect(network).not.toHaveBeenCalled();
  });
  it.each([
    ["Show a table of bond lengths", "table"],
    ["Define normality in words", "text"],
    ["An SVG flowchart", "svg"],
    ["Plot an interactive chart of prices", "chart"],
    ["Use a symbolic derivation", "equation"],
    ["Find this PDB structure", "data"],
    ["The measurements are ambiguous", "clarify"],
    ["Explain metaphor", "unsupported"],
  ])("routes %s", async (prompt, representation) => {
    expect((await generate({ prompt })).representation).toBe(representation);
  });
  it("constructs arrays, editable implicit controls and explicit height fields", async () => {
    const ring = await generate({ prompt: "eight red cylinders in a ring" });
    expect(compile(ring.scene!).parts).toHaveLength(8);
    const helix = await generate({ prompt: "Make a helix" });
    const adjusted = await generate({ prompt: "Set turns to 4", previous: helix.scene });
    expect(adjusted.scene?.params.turns).toBe(4);
    expect(compile(adjusted.scene!).parts[0].points).not.toEqual(
      compile(helix.scene!).parts[0].points
    );
    const field = await generate({ prompt: "Show the surface y=x^2+z^2" });
    expect(compile(field.scene!).parts[0].points?.[0]).toEqual([-2, 8, -2]);
  });
  it("preserves unrelated inputs, source and prior revision when editing", async () => {
    const previous = (await generate({ prompt: "Show the cross product", source: "angle = 25°" }))
      .scene!;
    const a = await generate({ prompt: "Double the red vector", previous });
    expect(a.scene?.params.a).toBe(2 * previous.params.a);
    expect(a.scene?.params.angle).toBe(25);
    expect(a.scene?.source).toBe(previous.source);
    const b = await generate({ prompt: "Remove the grid", previous: a.scene });
    expect(b.scene?.revision).toBe(2);
    expect(b.scene?.grid).toBe(false);
    const c = await generate({ prompt: "hide normal", previous: b.scene });
    expect(c.scene?.hidden).toEqual(["normal"]);
    expect((await generate({ prompt: "delete missing", previous })).scene).toBeUndefined();
    expect(previous.revision).toBe(0);
    expect(previous.hidden).toBeUndefined();
  });
});

describe("source fidelity", () => {
  it.each([
    "speed = 12",
    "angle = 1.2 rad",
    "v = 42 km/s",
    "gravity = 12 m/s",
    "v = 10 m/s, launch speed 20 m/s",
    "gravity = ",
    "v = 10 m/s or 12 m/s",
    "angle = 200°",
  ])("requests clarification for %s", async (source) => {
    const r = await generate({ prompt: "Show projectile motion", source });
    expect(r.representation).toBe("clarify");
    expect(r.scene).toBeUndefined();
  });
  it("binds quantities independently and preserves notation", async () => {
    const source = "v = 1.5e1 m/s, angle = 42 degrees, g = 9.8 m/s^2";
    const r = await generate({
      prompt: "Show projectile motion",
      source,
      objective: "Predict the range",
    });
    expect(r.scene?.params).toEqual({ speed: 15, angle: 42, gravity: 9.8 });
    expect(r.scene?.source).toBe(source);
    expect(r.scene?.objective).toBe("Predict the range");
    expect((await generate({ prompt: "Show a projectile at 50°", source })).representation).toBe(
      "clarify"
    );
    expect(
      (await generate({ prompt: "Show a projectile but set angle to 50°", source })).scene?.params
        .angle
    ).toBe(50);
  });
  it("rejects measurements without a uniquely identified control", async () => {
    expect(
      (await generate({ prompt: "Show elastic collision", source: "2 kg" })).representation
    ).toBe("clarify");
  });
});

const remote = {
  provider: "ollama",
  model: "fixture",
  prompt: "Show a projectile",
  strategy: "template",
} as const;
function nativeFixtures(...responses: object[]) {
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith("/api/tags"))
      return Response.json({
        models: [
          { name: "fixture", size: 10, details: { format: "gguf" }, capabilities: ["completion"] },
          { name: "embed", size: 10, details: { format: "gguf" }, capabilities: ["embedding"] },
          { name: "remote", size: 10, details: { format: "gguf" }, remote_host: "external" },
        ],
      });
    if (url !== "http://127.0.0.1:11434/api/chat" || !responses.length)
      throw new Error("Unexpected fixture request");
    return Response.json({
      prompt_eval_count: 11,
      eval_count: 5,
      done_reason: "stop",
      ...responses.shift(),
    });
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

describe("local provider fixtures, not live scores", () => {
  it("rejects paid providers, arbitrary code and unrecognized model IDs", async () => {
    const fetcher = nativeFixtures();
    expect((await generate({ ...remote, provider: "openai", maxCost: 5 })).representation).toBe(
      "error"
    );
    expect((await generate({ ...remote, strategy: "code" as never })).representation).toBe("error");
    expect(fetcher).not.toHaveBeenCalled();
    expect(await listLocalModels("ollama")).toEqual(["fixture"]);
    expect((await generate({ ...remote, model: "remote" })).representation).toBe("error");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("records failed source mismatch and accepted repair separately, accounts for both calls", async () => {
    const fetcher = nativeFixtures(
      { message: { content: '{"template":"projectile","params":{"speed":21}}' } },
      { message: { content: '{"template":"projectile","params":{}}' } }
    );
    const r = await generate({ ...remote, source: "speed = 20 m/s" });
    expect(r.history).toMatchObject([
      { stage: "generate", valid: false },
      { stage: "repair", valid: true },
    ]);
    expect(r.usage).toEqual({ input: 22, output: 10, cost: 0 });
    expect(r.scene?.params.speed).toBe(20);
    expect(fetcher).toHaveBeenCalledWith(
      "http://127.0.0.1:11434/api/chat",
      expect.objectContaining({ redirect: "error", credentials: "omit" })
    );
  });
  it("unwraps JSON fences, suppresses reasoning and rejects truncated responses", async () => {
    nativeFixtures(
      { message: { content: '<think>hidden</think>\n```json\n{"template":"projectile"}\n```' } },
      { done_reason: "length", message: { content: '{"template":"projectile"}' } }
    );
    const r = await generate(remote);
    expect(r.history).toMatchObject([
      { stage: "generate", valid: false },
      { stage: "normalize", valid: true },
    ]);
    expect(JSON.stringify(r)).not.toContain("hidden");
    const fail = await generate({ ...remote, repairs: 0 });
    expect(fail.scene).toBeUndefined();
    expect(fail.history).toHaveLength(1);
  });
  it("only accepts the submit tool and subjects its arguments to schema checks", async () => {
    const arguments_ = { template: "projectile", params: {} };
    nativeFixtures(
      { message: { tool_calls: [{ function: { name: "submit", arguments: arguments_ } }] } },
      { message: { tool_calls: [{ function: { name: "eval", arguments: arguments_ } }] } }
    );
    expect((await generate({ ...remote, outputMode: "tool" })).scene?.template).toBe("projectile");
    await expect(complete({ ...remote, outputMode: "tool" }, "", "")).rejects.toThrow(
      "Unexpected tool"
    );
  });
  it("rejects unsupported patches without overwriting state", async () => {
    nativeFixtures({ message: { content: '{"remove":"nonexistent"}' } });
    const previous = template("cross");
    const r = await generate({ ...remote, prompt: "Delete missing", previous, repairs: 0 });
    expect(r.representation).toBe("error");
    expect(previous).toEqual(template("cross"));
  });
  it("cancels before model discovery", async () => {
    const fetcher = nativeFixtures();
    await expect(generate({ ...remote, signal: AbortSignal.abort() })).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("routing regression probes", () => {
  it.each([
    "Show a wave of political unrest",
    "Show water boiling",
    "Optimize the area of this cube under a volume constraint",
    "Illustrate two antiparallel charge velocities",
  ])("does not force an incidental keyword into a template: %s", async (prompt) => {
    expect((await generate({ prompt })).representation).toBe("unsupported");
  });
  it("interprets unit, refraction and angle cues", async () => {
    expect(
      (
        await generate({
          prompt: "Show projectile motion",
          source: "The launch was at 35 knots at 45 degrees.",
        })
      ).representation
    ).toBe("clarify");
    expect(
      (await generate({ prompt: "Show refraction through water n = 1.33" })).scene?.params.index
    ).toBe(1.33);
    expect(
      (await generate({ prompt: "Explore 3D cross products with a 90 degree angle" })).scene?.params
        .angle
    ).toBe(90);
  });
  it("rejects a model patch that bundles an unrelated change", async () => {
    nativeFixtures({ message: { content: '{"grid":false,"param":"angle","value":89}' } });
    const r = await generate({
      ...remote,
      prompt: "Remove the grid",
      previous: template("cross"),
      repairs: 0,
    });
    expect(r.representation).toBe("error");
    expect(r.message).toMatch(/one edit/);
  });
});
