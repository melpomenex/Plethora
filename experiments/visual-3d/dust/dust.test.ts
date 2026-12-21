import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { normalize, messages, profile, extract, defaults, inference } from "./protocol.ts";
import { execute, probe, unpack } from "./sandbox.ts";
import { decode } from "./geometry.ts";
import { score, evaluate } from "./evaluate.ts";
import { cases, suites } from "./corpus.ts";
import { nextJob, planJobs } from "./queue.ts";
const signal = () => new AbortController().signal;
test("exact prompt, common aliases, no scene instructions", () => {
  assert.equal(
    messages("test")[1].content,
    '{"task":"generate","lang":"sand3d","version":"1.x.x","form":"parts","joints":false}\n\ntest'
  );
  assert.equal(messages("test")[0].content, "You are a Sandflow 3D model.");
  for (const size of [2, 4, 9])
    assert.equal(profile("dust-v1-" + size + "b.Q6_K.gguf").size, size + "b");
  assert.equal(profile("custom").family, "manual / unknown");
  assert.equal(profile("dust-4b.Q6_K.gguf").quantization, "Q6_K");
});
test("preserve prefixes and reject authority tricks", () => {
  assert.equal(normalize(defaults.base + "//"), defaults.base);
  for (const url of [
    "file:///etc",
    "http://user@127.0.0.1",
    "http://169.254.169.254",
    "http://0xa9fea9fe",
    "http://127.0.0.1/?key=123",
    "http://metadata.google.internal",
    "http://100.100.100.200",
  ])
    assert.throws(() => normalize(url));
});
test("only complete unambiguous source", () => {
  assert.equal(extract("```python\n" + probe + "\n```", "stop"), probe);
  for (const input of ["", "<think>x", "```python\nx", "text\n```python\nx\n```"])
    assert.throws(() => extract(input, "stop"));
  assert.throws(() => extract(probe, "length"));
});
test("mock discovery, JSON, SSE across chunks, redirection, echo and timeout", async (t) => {
  const server = createServer((req, res) => {
    if (req.url === "/models") return res.end('{"data":[{"id":"alias"}]}');
    if (req.url?.startsWith("/redirect")) return res.writeHead(302, { location: "/models" }).end();
    if (req.url?.startsWith("/hang")) return;
    if (req.url?.startsWith("/echo"))
      return res.end(
        JSON.stringify({
          choices: [{ message: { content: "secretsecret" }, finish_reason: "stop" }],
        })
      );
    if (req.url?.startsWith("/stream")) {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write('data: {"choices":[{"delta":{"con');
      return res.end(
        'tent":"def "}}]}\n\ndata: {"choices":[{"delta":{"content":"x"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n'
      );
    }
    res.end(JSON.stringify({ choices: [{ message: { content: probe }, finish_reason: "stop" }] }));
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const events: object[] = [];
  const call = (path: string, prompt = "test") =>
    inference(
      {
        ...defaults,
        timeout: 1,
        base: "http://127.0.0.1:" + (server.address() as any).port + path,
      },
      "secretsecret",
      prompt,
      signal(),
      (e) => events.push(e)
    );
  await call("", "");
  assert.match(JSON.stringify(events), /alias/);
  assert.equal(await call(""), probe);
  assert.equal(await call("/stream"), "def x");
  for (const route of ["/redirect", "/echo", "/hang"]) await assert.rejects(call(route));
  assert(!JSON.stringify(events).includes("secretsecret"));
});
test("worker manifest bounds and types", () => {
  for (const payload of ["{}\nx", "[1,2,-1]\nx", '["x",0,1]\n', "[1,2,3]"])
    assert.throws(() => unpack(Buffer.from(payload)));
});
test("real isolated export and hostile GLB rejection", async () => {
  const r = await execute(probe, signal());
  const b = Uint8Array.from(r.glb).buffer;
  const { parts, stats } = decode(b);
  assert.equal(stats.triangles, 12);
  assert.equal(parts[0].name, "test");
  const header = r.glb.readUInt32LE(12),
    json = JSON.parse(r.glb.subarray(20, 20 + header).toString());
  function mutate(fn: (x: any) => void) {
    const x = structuredClone(json);
    fn(x);
    const text = Buffer.from(JSON.stringify(x)),
      padding = Buffer.alloc((4 - (text.length % 4)) % 4, 32);
    const out = Buffer.concat([r.glb.subarray(0, 20), text, padding, r.glb.subarray(20 + header)]);
    out.writeUInt32LE(out.length, 8);
    out.writeUInt32LE(text.length + padding.length, 12);
    return Uint8Array.from(out).buffer;
  }
  for (const bad of [
    mutate((x) => (x.buffers[0].uri = "https://invalid.invalid")),
    mutate((x) => (x.nodes[0].children = [0])),
    mutate((x) => (x.extensionsUsed = ["bad"])),
    mutate((x) => (x.accessors[0].count = 999999999)),
    mutate((x) => (x.nodes[0].scale = [0, 1, 1])),
    b.slice(0, 100),
  ])
    assert.throws(() => decode(bad));
  const corrupt = b.slice(0);
  new DataView(corrupt).setFloat32(28 + header, NaN, true);
  assert.throws(() => decode(corrupt));
});
test("filesystem, process, network and introspection rejected before execution", async () => {
  for (const s of [
    "import os",
    'open("test")',
    "import socket",
    "import subprocess",
    "import bpy",
    "().__class__",
    "while True: pass",
    'eval("1")',
  ])
    await assert.rejects(execute(s, signal()), /policy/);
  await assert.rejects(execute("def x(:", signal()), /syntax/);
  await assert.rejects(execute(" ".repeat(262145) + "x", signal()), /size/);
});
test("cancel and time bound actual worker, then reuse", async () => {
  const c = new AbortController(),
    run = execute(probe, c.signal);
  setTimeout(() => c.abort(), 30);
  await assert.rejects(run, /Cancelled/);
  await assert.rejects(
    execute(probe, signal(), () => {}, 5),
    /timeout/
  );
  assert((await execute(probe, signal())).glb.length);
});
test("distinct corpus, checkpoint and failed gates", () => {
  assert.equal(new Set(cases.map((c) => c.prompt)).size, 200);
  assert.equal(new Set(cases.map((c) => c.id)).size, 200);
  assert.deepEqual([suites.smoke.length, suites.quick.length, suites.medium.length], [10, 20, 50]);
  const p = planJobs(defaults, "smoke", ["a", "b"], false);
  assert.equal(p.jobs.length, 20);
  p.jobs[0].result = "saved";
  assert.equal(nextJob(JSON.parse(JSON.stringify(p)))?.model, "b");
  assert.equal(score({ visual: 1 }, false).points, 10);
  assert.equal(score({ accuracy: 1 }, true).verdict, "Rejected");
  assert.equal(
    evaluate({ prompt: "water molecule", capture: { parts: [] } } as any).scientific,
    "Unverifiable"
  );
});

test("absent runtime fails closed", async () => {
  const { spawnSync } = await import("node:child_process");
  const result = spawnSync(process.execPath, ["sandbox.ts"], {
    cwd: import.meta.dirname,
    env: { HOME: "/nonexistent/plethora-dust-test" },
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Sandbox unavailable/);
});
test("mislabeled or missing atoms cannot earn a scientific pass", () => {
  const part = (name: string, x: number, y: number) => ({ name, center: [x, y, 0] });
  const grade = (angle: number) =>
    evaluate({
      prompt: "Water molecule",
      capture: {
        parts: [
          part("O", 0, 0),
          part("H1", 1, 0),
          part("H2", Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)),
        ],
      },
    } as any);
  assert.equal(grade(104.5).scientific, "Partially verified");
  assert.equal(grade(180).verdict, "Rejected");
});

test("Dust math imports work without exposing the NumPy package", async () => {
  const source = `import sand3d as s3d
import random
import numpy as np
from numpy import linspace

def hypocaust():
    pillars = [s3d.at(s3d.box("brick_pier", w=1, d=1, h=2), x=float(x))
               for x in linspace(-2, 2, 3)]
    floor = s3d.at(s3d.box("floor", w=6, d=2, h=float(np.sqrt(0.25))), z=2)
    return s3d.assembly("bathhouse", floor, *pillars)`;
  const result = await execute(source, signal());
  assert.equal(decode(Uint8Array.from(result.glb).buffer).stats.meshes, 4);
  for (const source of [
    "import numpy as np\nnp.load('file')",
    "import numpy as x\nx.ctypeslib",
    "from numpy import memmap",
    "import numpy.lib",
    "from numpy import *",
    "import numpy as np\nnp.ones(1).tofile('file')",
  ]) {
    await assert.rejects(execute(source, signal()), /policy rejected line [12]/);
  }
  await assert.rejects(
    execute("import sand3d as s3d\nimport os", signal()),
    /line 2 \(unsupported import\)/
  );
});

test("invalid programs fail before Blender with bounded syntax diagnostics", async () => {
  const stages: string[] = [];
  for (const [source, pattern] of [
    ["import sand3d as s3d\nx = (", /syntax error on line 2, column 5 .*unfinished/],
    ["def build():\nreturn 1", /syntax error on line 2.*indentation/],
    [
      "def build(secretToken, secretToken):\n    pass",
      /Python syntax error on line 1, column \d+$/,
    ],
    ["# no program", /Python syntax error$/],
  ] as const)
    await assert.rejects(
      execute(source, signal(), (stage) => stages.push(stage)),
      pattern
    );
  assert.deepEqual(stages, []);
});
