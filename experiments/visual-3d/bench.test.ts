import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, appendFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { corpus } from "./corpus.ts";
import { initial, evaluate } from "./bench-evaluate.ts";
import { generate } from "../../src/lib/visuals/three/generation.ts";
import { template, validate } from "../../src/lib/visuals/three/core.ts";
import type { Scene } from "../../src/lib/visuals/three/types.ts";
import { report } from "./report.ts";

const byId = (id: string) => corpus.find((c) => c.id === id)!;
const assess = (id: string, scene: Scene) =>
  evaluate(byId(id), { representation: "3d", strategy: "fixture", scene, message: "Test fixture" });
test("distinct tasks, family floors, metadata, valid anchors and nonspatial controls", () => {
  assert.ok(corpus.length >= 530);
  for (const key of ["prompt", "id"] as const)
    assert.equal(new Set(corpus.map((c) => c[key])).size, corpus.length);
  assert.equal(new Set(corpus.map((c) => c.subject)).size, 17);
  const minimum = [70, 45, 35, 30, 25, 20, 40, 35, 40, 30, 20, 25, 20, 25, 10, 15, 15];
  let index = 0;
  for (const name of new Set(corpus.map((c) => c.subject))) {
    const tasks = corpus.filter((c) => c.subject === name);
    assert.ok(tasks.length >= minimum[index++], name);
    assert.equal(new Set(tasks.map((c) => c.difficulty)).size, 5, name);
  }
  assert.ok(corpus.filter((c) => c.split === "held-out").length >= 90);
  assert.ok(corpus.filter((c) => c.expected !== "3d").length >= 90);
  assert.equal(new Set(corpus.map((c) => c.expected)).size, 8);
  for (const c of corpus) {
    assert.ok(
      c.criterion && c.subdiscipline && c.forbidden && c.classification && c.rubric.length > 1,
      c.id
    );
    if (c.anchor) template(c.anchor);
  }
});
test("route, schema, kernel and semantic judgments stay separate", () => {
  assert.equal(assess("vectors-5", template("dot")).category, "wrong-route");
  assert.equal(assess("vectors-4", template("dot")).category, "failed-check");
  const invalid = assess("vectors-4", { ...template("cross"), version: 7 } as unknown as Scene);
  assert.equal(invalid.category, "failed-check");
  assert.ok("schema" in invalid && !invalid.schema);
  assert.equal(assess("vectors-4", template("cross")).category, "needs-review");
  assert.equal(assess("arrays-2", template("cross")).category, "failed-check");
  assert.equal(assess("passage-2", template("spring")).category, "failed-check");
});
test("every offline edit and measured source reproduces its target", async () => {
  for (const c of corpus.filter((c) => c.previous || (c.source && c.params))) {
    const previous = initial(c);
    const result = await generate({
      prompt: c.prompt,
      previous,
      source: c.source,
      provider: "offline",
    });
    const assessment = evaluate(c, result, previous);
    assert.equal(assessment.category, "needs-review", c.id + " " + assessment.problems.join(" "));
  }
});
test("rings require geometric rather than just cardinal agreement", () => {
  const s = validate({
    version: 1,
    id: "study",
    revision: 0,
    title: "Fixture",
    params: {},
    objects: [
      { kind: "sphere", at: [1, 0, 0], repeat: 6, radial: true, color: "#ffee00", id: "vertex" },
    ],
  });
  assert.equal(assess("arrays-2", s).category, "needs-review");
  s.objects[0].radial = false;
  s.objects[0].step = [1, 0, 0];
  assert.equal(assess("arrays-2", s).category, "failed-check");
});
test("CLI covers subjects, resumes torn writes and keeps settings separate", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "plethora-3d-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (...args: string[]) =>
    execFileSync(
      process.execPath,
      [
        join(import.meta.dirname, "bench.ts"),
        "--report-directory",
        dir,
        "--limit",
        "34",
        "--offline",
        ...args,
      ],
      { stdio: "pipe" }
    );
  const file = join(dir, "results.jsonl");
  const rows = () =>
    readFileSync(file, "utf8")
      .trim()
      .split("\n")
      .map((s) => JSON.parse(s));
  run();
  assert.equal(rows().length, 34);
  for (const subject of new Set(corpus.map((c) => c.subject)))
    assert.equal(rows().filter((r) => r.case.subject === subject).length, 2);
  appendFileSync(file, '{"incomplete":');
  run("--resume");
  assert.equal(rows().length, 34);
  assert.equal(readFileSync(file + ".partial", "utf8"), '{"incomplete":');
  run("--resume", "--repair-attempts", "2");
  assert.equal(rows().length, 68);
  assert.throws(() => run("--resume", "--provider", "ollama", "--model", "example"));
  assert.throws(() => run("--resume", "--provider", "paid", "--max-cost", "100"));
  assert.throws(() => run("--resume", "--strategy", "code"));
});
test("reviews cannot promote failed checks and markup is escaped", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "plethora-3d-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const c = byId("vectors-4");
  const row = {
    key: "fixture",
    case: c,
    engine: "test",
    provider: "offline",
    model: "fixture",
    strategy: "scene",
    evidence: "synthetic",
    settings: {},
    result: { message: "<script>alert('hello')</script>" },
    ms: 1,
    rss: 0,
    assessment: assess(c.id, template("dot")),
  };
  writeFileSync(join(dir, "results.jsonl"), JSON.stringify(row));
  writeFileSync(
    join(dir, "reviews.jsonl"),
    JSON.stringify({
      key: "fixture",
      rendered: true,
      science: true,
      interaction: true,
      visual: 5,
      education: 5,
    })
  );
  report(dir);
  assert.ok(!readFileSync(join(dir, "index.html"), "utf8").includes("<script>alert("));
  const metrics = JSON.parse(readFileSync(join(dir, "report.json"), "utf8")).by.evidence.synthetic;
  assert.equal(metrics.usable.hits, 0);
  assert.equal(metrics.scientificCorrectness.hits, 0);
});

test("expanded benchmark keeps investigation siblings together and routes labels independently",()=>{
 assert.equal(corpus.length,1000);
 assert.equal(corpus.filter(c=>c.previous).length,50);
 const families=new Map<string,Set<string>>();
 for(const c of corpus.filter(c=>c.subdiscipline.startsWith("investigation"))){
   const splits=families.get(c.subdiscipline)??new Set<string>();
   splits.add(c.split);families.set(c.subdiscipline,splits);
 }
 assert.equal(families.size,85);
 assert.ok([...families.values()].every(group=>group.size===1));
});
