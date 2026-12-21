import { chromium } from "playwright";
import { createServer } from "vite";
import { join } from "node:path";
import assert from "node:assert/strict";

const server = await createServer({ configFile: join(import.meta.dirname,"vite.config.ts"),
  server: { port: 5291, hmr: false, watch: null }, logLevel:"error" });
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch({ executablePath: process.env.PLETHORA_TEST_CHROMIUM || "/usr/bin/chromium",
    args: ["--enable-unsafe-swiftshader","--use-angle=swiftshader"] });
  const p = await browser.newPage({ viewport: {width:1450,height:1020} });
  const calls = [], errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.route("**/*", async r => {
    const request = r.request(), url = request.url();
    if (url.startsWith(origin)) return r.continue();
    if (url === "https://openrouter.ai/api/v1/models") {
      assert.equal(request.headers().authorization, undefined);
      return r.fulfill({json:{ data:[{
        id:"mock/flash",name:"Mock Flash",supported_parameters:["max_tokens","response_format"],
        architecture:{input_modalities:["text","image"],output_modalities:["text"]},
        pricing:{prompt:"0.0000001",completion:"0.0000005"},
      },{id:"mock/text",name:"Text only",supported_parameters:["max_tokens"],architecture:{input_modalities:["text"],output_modalities:["text"]}}] }});
    }
    if (url === "https://openrouter.ai/api/v1/chat/completions") {
      assert.equal(request.headers().authorization, "Bearer mock-session-key-not-real");
      const body = request.postDataJSON();
      calls.push(body);
      const question = JSON.stringify(body.messages[1].content);
      let answer = '{"template":"cross","params":{}}';
      if (typeof body.messages[1].content !== "string") answer=JSON.stringify({
        verdict:"accept",scores:{science:98,spatial:98,education:98,readability:98,composition:98,interaction:98},issues:[]
      });
      if (question.includes("four groups myself")) answer = JSON.stringify({
        answer:"The handedness differs, so rotation won’t superimpose the labeled groups.",
        representation:"3d",scene:{title:"Mirror-image comparison (mock)",objects:[
          {id:"left",kind:"sphere",at:[-2,0,0],radius:0.4},
          {id:"right",kind:"sphere",at:[2,0,0],radius:0.4},
        ]}
      });
      if (question.includes("summer in Australia")) answer = JSON.stringify({
        answer:"Earth’s tilt points the Southern Hemisphere toward the Sun during Australian summer.",
        representation:"3d", template:"seasons"
      });
      if (question.includes("hypothesis and a theory")) answer = JSON.stringify({
        answer:"A hypothesis is a testable proposed explanation. A theory is a broad explanation supported by evidence.",
        representation:"text"
      });
      if (question.includes("Quantum tunneling mock test")) {
        const request = JSON.parse(body.messages[1].content);
        answer = JSON.stringify(request.validationError ? {
          answer:"The wavefunction decays inside the barrier and can be nonzero beyond it.",
          representation:"3d",scene:{title:"Tunneling barrier (mock)",objects:[{id:"barrier",kind:"box",size:[1,2,1]}]},
        } : {
          answer:"The wavefunction decays inside the barrier. The 3D scene shows the barrier.",
          representation:"3d",scene:{title:"Rejected barrier",height:2,objects:[]},
        });
      }
      return r.fulfill({json:{choices:[{message:{content:answer},finish_reason:"stop"}],
        usage:{prompt_tokens:30,completion_tokens:14,cost:0.00001}}});
    }
    return r.abort();
  });
  await p.goto(origin);
  await p.getByText("Hosted benchmarks · OpenRouter", { exact:true }).click();
  await p.getByLabel("OpenRouter API key").fill("mock-session-key-not-real");
  await p.getByRole("button",{ name:"Refresh models" }).click();
  await p.getByLabel("Benchmark model").selectOption("mock/flash");
  assert.equal(await p.getByLabel("Revision passes").inputValue(), "0");
  await p.getByLabel("Revision passes").selectOption("1");
  await p.getByLabel("Output token limit").fill("128");
  const run = p.getByRole("button", {name:"Run benchmark preset",exact:true});
  assert.equal(await run.isEnabled(),false);
  await p.getByRole("checkbox",{ name:/Allow OpenRouter to receive/ }).check();
  await run.click();
  await p.getByText("Stopped at the run output budget.").waitFor();
  assert.equal(calls.length,2);
  assert.equal(calls.reduce((n,r)=>n+r.max_tokens,0),128);
  assert.equal(typeof calls[0].messages[1].content,"string");
  const png = calls[1].messages[1].content[1].image_url.url;
  assert.match(png,/^data:image\/png;base64,/);
  const ink=await p.evaluate(async url=>{
    const img=new Image();img.src=url;await img.decode();
    const canvas=document.createElement("canvas"); canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);
    const count=x=>{const px=ctx.getImageData(x,35,320,285).data;let n=0;for(let i=0;i<px.length;i+=4) if(Math.min(px[i],px[i+1],px[i+2])<210)n++;return n;};
    return [count(0),count(320)];
  },png);
  assert.ok(ink.every(n=>n>35),"Both scene snapshots contain rendered geometry.");
  assert.equal(JSON.stringify(calls).includes("mock-session-key-not-real"),false);
  await p.getByRole("button",{ name:"Open result" }).first().click();
  await p.getByLabel("Generation settings").click();
  await p.getByLabel("Use vetted study diagrams before calling a model").uncheck();
  const customPrompt = "Show me two mirror-image molecules with a central carbon bonded to H, F, Cl, and Br. Let me rotate them so I can try lining up the four groups myself.";
  await p.getByLabel("Prompt",{exact:true}).fill(customPrompt);
  await p.getByLabel("Revision passes").selectOption("0");
  const limit = p.getByLabel("Output token limit");
  await limit.press("Control+a");
  await limit.press("Backspace");
  assert.equal(await limit.inputValue(),"");
  await limit.pressSequentially("50000");
  assert.equal(await limit.inputValue(),"50000");
  await limit.fill("050000");
  assert.equal(await limit.inputValue(),"50000");
  await p.getByRole("button",{name:"Generate with OpenRouter",exact:true}).click();
  await p.getByRole("heading",{name:"Mirror-image comparison (mock)",exact:true}).waitFor();
  assert.equal(calls.length,3);
  assert.equal(calls[2].model,"mock/flash");
  assert.equal(calls[2].max_tokens,50000);
  assert.equal(JSON.parse(calls[2].messages[1].content).request,customPrompt);
  assert.equal(await p.getByLabel("Prompt",{exact:true}).inputValue(), customPrompt);
  const prompt = p.getByLabel("Prompt",{exact:true});
  await prompt.fill("Why is it summer in Australia when it's winter in Canada?");
  await p.getByRole("button",{name:"Generate with OpenRouter",exact:true}).click();
  await p.getByRole("region",{name:"Study answer"}).getByText(/tilt points the Southern Hemisphere/).waitFor();
  await p.getByRole("heading",{name:"Axial tilt and seasons",exact:true}).waitFor();
  assert.equal(await p.getByLabel("Time",{exact:true}).inputValue(),"6");
  assert.equal(await p.locator(".stage canvas").count(),1);

  await prompt.fill("What's the difference between a hypothesis and a theory?");
  await p.getByRole("button",{name:"Generate with OpenRouter",exact:true}).click();
  await p.getByRole("region",{name:"Study answer"}).getByText(/A hypothesis is a testable/).waitFor();
  assert.equal(await p.locator(".stage canvas").count(),0);
  assert.equal(calls.length,5);
  const tunneling = "Quantum tunneling mock test";
  const generate = p.getByRole("button",{name:"Generate with OpenRouter",exact:true});
  await prompt.fill(tunneling);
  await generate.click();
  await p.getByText(/scene didn’t validate.*Unknown field/).waitFor();
  assert.equal(await p.locator(".stage canvas").count(),0);
  assert.doesNotMatch(await p.getByRole("region",{name:"Study answer"}).innerText(), /scene shows/);
  assert.equal(calls.length,6);
  await p.getByLabel("Revision passes").selectOption("1");
  await generate.click();
  await p.getByRole("heading",{name:"Tunneling barrier (mock)",exact:true}).waitFor();
  assert.equal(calls.length,8);
  const repair = JSON.parse(calls[7].messages[1].content);
  assert.equal(repair.validationError,"Unknown field $.scene.height");
  assert.equal(repair.request,tunneling);
  assert.match(repair.failedAttempt,/Rejected barrier/);
  assert.equal(calls[7].max_tokens,49986);
  await p.getByLabel("Benchmark model").selectOption("mock/text");
  await p.getByLabel("Vision critic",{exact:true}).selectOption("mock/flash");
  await p.getByLabel(/Custom list/).fill("Teach me cross products with two adjustable vectors and the area they span");
  await p.getByLabel("Benchmark mode",{exact:true}).selectOption("sweep");
  await run.click();
  await p.getByText(/Run finished/).waitFor();
  assert.deepEqual(calls.slice(8).map(c=>c.model),["mock/text","mock/text","mock/flash","mock/text","mock/flash","mock/text","mock/flash"]);
  for(const c of calls.slice(8))assert.equal(Array.isArray(c.messages[1].content),c.model==="mock/flash");
  const [runFile] = await Promise.all([p.waitForEvent("download"),p.getByRole("button",{name:"Export run JSON"}).click()]);
  const contents=await (await import("node:fs/promises")).readFile(await runFile.path(),"utf8");
  assert.doesNotMatch(contents,/mock-session-key-not-real/);
  const matrix=JSON.parse(contents);
  assert.deepEqual(matrix.attempts.map(a=>a.rounds),[0,1,3,5]);
  assert.equal(matrix.paired.length,6);
  assert.ok(Math.abs(matrix.attempts[1].candidates[0].score-98)<1e-6);
  await p.reload();
  await p.getByText("Study diagnostics · 2 failures",{exact:true}).click();
  assert.equal(await p.getByText(/Attempt 1 · scene: Unknown field/).count(),2);
  const [file] = await Promise.all([p.waitForEvent("download"),p.getByRole("button",{name:"Export diagnostics JSON"}).click()]);
  const {readFile} = await import("node:fs/promises");
  const data = await readFile(await file.path(),"utf8");
  assert.equal(JSON.parse(data).failures.length,2);
  assert.doesNotMatch(data, /mock-session-key-not-real|Quantum tunneling mock test|Rejected barrier/);
  await p.getByText("Hosted benchmarks · OpenRouter", { exact:true }).click();
  assert.equal(await p.getByLabel("OpenRouter API key").inputValue(),"");
  assert.deepEqual(errors,[]);
  console.log("Hosted browser flow passed: refresh, consent, preset budget, four-view PNG review, independent critic and 0/1/3/5 matrix, exact custom prompt, optional seasons 3D, text-only control, session-only key.");
} finally {
  await browser?.close();
  await server.close();
}
