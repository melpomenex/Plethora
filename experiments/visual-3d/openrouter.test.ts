import test from "node:test";
import assert from "node:assert/strict";
import { OutputBudget, routerModels, routerTransport, type RouterModel } from "./openrouter.ts";
const model: RouterModel = { id: "example/flash", name: "Flash", params: ["max_tokens", "response_format"], image: true };
const signal = new AbortController().signal;
const key = "example-key-not-real";
test("public catalog has no credentials and excludes unbounded and non-text models", async () => {
  const list = await routerModels(async (url, opts) => {
    assert.equal(url, "https://openrouter.ai/api/v1/models");
    assert.equal(opts?.headers, undefined);
    return Response.json({ data: [
      { id: model.id, name: model.name, architecture: { input_modalities: ["image"], output_modalities: ["text"] }, supported_parameters: ["max_tokens"] },
      { id: "example/auto", architecture: { output_modalities: ["text"] }, supported_parameters: ["max_tokens"] },
      { id: "example/unbounded", architecture: { output_modalities: ["text"] } },
      { id: "example/audio", architecture: { output_modalities: ["audio"] }, supported_parameters: ["max_tokens"] },
    ] });
  });
  assert.deepEqual(list.map(x => [x.id,x.image]), [[model.id,true]]);
});
test("revision counts toward the same output cap and attaches inline PNG without tools", async () => {
  const budget = new OutputBudget(250, 128, signal);
  const requests: any[] = [];
  const transport = routerTransport(key, model, budget, async (url, opts) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(opts?.redirect, "error");
    const body = JSON.parse(String(opts?.body));
    assert.equal(JSON.stringify(body).includes(key), false);
    requests.push(body);
    return Response.json({ choices: [{ message: { content: "{}" } }], usage: { completion_tokens: 12, cost: 0.001 } });
  });
  const req = { prompt: "synthetic", provider: "openrouter", model: model.id };
  await transport(req, "system", "request");
  await transport({ ...req, image: "data:image/png;base64,AAAA" }, "system", "revision");
  await assert.rejects(() => transport(req, "system", "more"), /budget exhausted/);
  assert.deepEqual(requests.map(x => x.max_tokens), [128,122]);
  assert.equal(requests[1].messages[1].content[1].type, "image_url");
  assert.equal(requests[1].tools, undefined);
  assert.equal(budget.billed, 0.002);
});
test("transport rejects context from the library and does not send a screenshot to a text-only model", async () => {
  const budget = new OutputBudget(128, 128, signal);
  const transport = routerTransport(key, { ...model, image: false }, budget, async () => {
    throw Error("must not fetch");
  });
  const req = { prompt: "synthetic", provider: "openrouter", model: model.id };
  await assert.rejects(() => transport({ ...req, source: "private" }, "system", "request"), /only accept/);
  await assert.rejects(() => transport({ ...req, image: "data:image/png;base64,AAAA" }, "system", "request"), /vision/);
  assert.equal(budget.calls, 0);
});


test("custom prompt can use the full limit and an optional revision gets only unspent reported output", async () => {
  const budget = new OutputBudget(50000, 50000, signal, true);
  const window: number[] = [];
  const transport = routerTransport(key, model, budget, async (_url, opts) => {
    window.push(JSON.parse(String(opts?.body)).max_tokens);
    return Response.json({ choices: [{ message: { content: "{}" } }],
      usage: { completion_tokens: 1010, completion_tokens_details: { reasoning_tokens: 900 }, cost: 0.001 } });
  });
  const req = { prompt: "synthetic", provider: "openrouter", model: model.id };
  await transport(req, "system", "request");
  await transport(req, "system", "revision");
  assert.deepEqual(window, [50000, 48990]);
  assert.equal(budget.reported, 2020);
});
test("never request more than a model's advertised maximum", () => {
  const budget = new OutputBudget(50000, 50000, signal);
  assert.equal(budget.reserve(32000), 32000);
});

test("Gemini 4 Hydrogen uses low reasoning within the same output cap and privacy policy", async () => {
  const gemini = { ...model, id: "google/gemini-4-hydrogen", params: ["max_tokens", "reasoning"] };
  const budget = new OutputBudget(2048, 2048, signal);
  const transport = routerTransport(key, gemini, budget, async (_url, opts) => {
    const body = JSON.parse(String(opts?.body));
    assert.deepEqual(body.reasoning, { effort: "low", exclude: true });
    assert.equal(body.max_tokens, 2048);
    assert.equal(body.provider.data_collection, "deny");
    assert.equal(body.provider.allow_fallbacks, false);
    return Response.json({ choices: [{ message: { content: "{}" } }], usage: { completion_tokens: 12 } });
  });
  await transport({prompt:"synthetic",provider:"openrouter",model:gemini.id}, "system", "request");
  assert.equal(budget.calls,1);
});

test("400 errors classify known rejection reasons without surfacing upstream secrets", async () => {
  const budget = new OutputBudget(128, 128, signal);
  const transport = routerTransport(key, model, budget, async () =>
    Response.json({ error: { message: "Provider returned error", metadata: { raw: "Invalid thinking level; " + key } } }, { status: 400 }));
  await assert.rejects(() => transport({prompt:"synthetic",provider:"openrouter",model:model.id}, "system", "request"),
    { message: "OpenRouter HTTP 400. The provider rejected the reasoning settings." });
  assert.equal(budget.calls, 1);
});

test("MiniMax M4 and Muse Ember 1.1 use low effort, including dated routes", async () => {
  for (const id of ["minimax/minimax-m4", "minimax/minimax-m4-20261203",
    "meta/muse-ember-1.1", "meta/muse-ember-1.1-20261208"]) {
    const budget = new OutputBudget(3072, 3072, signal);
    const transport = routerTransport(key, { ...model, id, params: [...model.params, "reasoning"] }, budget, async (_url, opts) => {
      const body = JSON.parse(String(opts?.body));
      assert.deepEqual(body.reasoning, { effort: "low", exclude: true });
      assert.equal(body.max_tokens, 3072);
      assert.deepEqual(body.provider, { allow_fallbacks: false, require_parameters: true, data_collection: "deny" });
      return Response.json({ choices: [{ message: { content: "{}" } }], usage: { completion_tokens: 12 } });
    });
    await transport({ prompt: "synthetic", provider: "openrouter", model: id }, "system", "request");
    assert.equal(budget.calls, 1);
  }
});

test("missing prompt usage stays unknown and review deadlines cancel the transport",async()=>{
 const budget=new OutputBudget(300,100,signal);
 const transport=routerTransport(key,model,budget,async (_,opts)=>{
   if (budget.calls===1) return Response.json({choices:[{message:{content:"{}"}}]});
   return new Promise<Response>((_,reject)=>{
     opts!.signal!.addEventListener("abort",()=>reject(opts!.signal!.reason),{once:true});
   });
 });
 const request={prompt:"Synthetic",provider:"openrouter",model:model.id};
 assert.deepEqual((await transport(request,"system","text")).usage,{});
 assert.equal(budget.reserved,100);
 assert.equal(budget.missingUsage,true);
 assert.equal(budget.missingCost,true);
 const controller=new AbortController();
 const pending=transport({...request,signal:controller.signal},"system","text");
 controller.abort(new DOMException("Exceeded review budget","TimeoutError"));
 await assert.rejects(pending,{name:"TimeoutError"});
 await assert.rejects(()=>transport({...request,signal:controller.signal},"system","text"),{name:"TimeoutError"});
 assert.equal(budget.calls,2);
});

test("a mistakenly pasted key is rejected before network or reservation",async()=>{
  const budget=new OutputBudget(300,100,signal);
  const transport=routerTransport(key,model,budget,async()=>{throw Error("must not fetch")});
  await assert.rejects(transport({prompt:"study",model:model.id,provider:"openrouter"},"system","study "+key),/Remove credentials/);
  assert.equal(budget.calls,0);
});
