import {expect,it,vi} from "vitest";
import {refineScene,parseReview,applyRepair} from "./refinement";
import {template,validate} from "./core";
import {spatialAnswer,decodeInline} from "./answer";
import {catalog} from "./catalog.generated";
import {demos} from "./demos";
import {generate} from "./generation";
import {splitInlineVisualsV2} from "../agent/protocol";

const question="How does the angle affect the cross product?";
const capture=()=> "data:image/png;base64,AAAA";
const score=(n:number,science=n)=>JSON.stringify({verdict:n>=90?"accept":"revise",scores:{science,spatial:n,education:n,readability:n,composition:n,interaction:n},issues:[]});
const repair=async()=>JSON.stringify({operations:[{grid:false}]});
it("retains the better geometry even if a valid later scene scores higher but loses scientific integrity",async()=>{
 const critic=vi.fn().mockResolvedValueOnce(score(82,94)).mockResolvedValueOnce(score(100,90));
 const initial=template("cross");
 const r=await refineScene(initial,{question,capture,critic,repair});
 expect(r.history).toHaveLength(2);
 expect(r.history[1].accepted).toBe(false);
 expect(r.scene).toEqual(initial);
 expect(r.stop).toBe("Repeated geometry");
});
it("uses an independent critic, stops early and records the parent",async()=>{
 const critic=vi.fn().mockResolvedValueOnce(score(60)).mockResolvedValueOnce(score(91));
 const r=await refineScene(template("cross"),{question,capture,critic,repair});
 expect(r.scene.grid).toBe(false);
 expect(r.stop).toBe("Accepted");
 expect(r.history[1].parent).toBe(r.history[0].id);
 expect(critic.mock.calls[1][1]).toBe(capture());
});
it("does not split JSON or send private source text",async()=>{
 const objects=Array.from({length:30},(_,i)=>({id:"p"+i,kind:"sphere",at:[i,0,0],label:"sample ".repeat(7)}));
 const initial=validate({version:1,revision:0,id:"s",title:"Objects",objects,params:{},source:"SECRET"});
 const critic=vi.fn().mockResolvedValue(score(100));
 await refineScene(initial,{question,capture,critic});
 const prompt=critic.mock.calls[0][0];
 expect(prompt).not.toContain("SECRET");
 expect(JSON.parse(prompt.split("\n").at(-1)).spec.objects).toEqual(objects);
});
it("rejects malformed reviews and atomic patch failures",()=>{
 const s=template("cross");
 expect(()=>parseReview(score(101))).toThrow();
 expect(()=>parseReview('{"verdict":"accept"}')).toThrow();
 expect(()=>applyRepair(s,'{"operations":[{"grid":false},{"remove":"missing"}]}')).toThrow(/operation 2/);
 expect(()=>applyRepair(s,'{"operations":[{"__proto__":true}]}')).toThrow();
 expect(s.grid).toBeUndefined();
});
it("ignores late callbacks and rejects excessive review budgets",async()=>{
 const controller=new AbortController();
 await expect(refineScene(template("cross"),{question,capture,signal:controller.signal,critic:async()=>{controller.abort();return score(100);}})).rejects.toThrow();
 await expect(refineScene(template("cross"),{question,rounds:9})).rejects.toThrow();
});
it("does not call the reviewer or builder on explicit prose requests",async()=>{
 const critic=vi.fn(),build=vi.fn();
 expect(await spatialAnswer("Answer",{question:"Text-only cross product",critic,build,capture})).toBe("Answer");
 expect(critic).not.toHaveBeenCalled();expect(build).not.toHaveBeenCalled();
});
it("recovers a supported alternate spelling and rejects an unrelated template",async()=>{
 const raw=JSON.stringify({scene:{title:"Object",objects:[{kind:"ball",position:[0,0,0],id:"a"}]}});
 expect(decodeInline(raw).objects[0].kind).toBe("sphere");
 expect(()=>decodeInline('{"template":"water"}',question)).toThrow();
 expect(()=>decodeInline('{"template":"cross","params":{"angle":500}}')).toThrow();
});
it("grounds and replays an implicit request through both answer and lab paths",async()=>{
 const q="What happens if I throw a ball at 90 km/h at a 60 degree angle on Mars?";
 const answer=await spatialAnswer("Explanation",{question:q,infer:true});
 const block=splitInlineVisualsV2(answer).find(p=>p.type==="spatial-demo");
 if(!block||!("rawScene" in block))throw Error(answer);
 const scene=decodeInline(block.rawScene);
 expect(scene.params).toEqual({speed:25,angle:60,gravity:3.71});
 expect((await generate({prompt:q})).scene).toEqual(scene);
});
it("keeps the generated registry synchronized with the runtime",()=>{
 expect(Object.keys(catalog)).toEqual(demos.map(d=>d.id));
 for(const d of demos){
  expect(catalog[d.id].controls).toEqual(d.controls.map(({key,min,max,unit})=>({key,min,max,unit})));
  expect(decodeInline(JSON.stringify({template:d.id,params:{}}))).toEqual(template(d.id));
 }
});
it("replays a season, applies a bounded follow-up and supports undo",async()=>{
 const first=await spatialAnswer("Tilt",{question:"Explain seasons in December",infer:true});
 expect(first).toContain('"start":6');
 const second=await spatialAnswer("Updated",{question:"Hide the grid",infer:true,previous:first});
 expect(second).toContain('"grid":false');
 const last=await spatialAnswer("Restored",{question:"Undo",infer:true,previous:second,undo:first});
 expect(last).toContain('"start":6');
 expect(last).not.toContain('"grid":false');
});
it("compiles retrieved examples and validates plans against their geometry",async()=>{
 const {examples,parsePlan,fitsPlan}=await import("./planning");
 for(const {when,...scene} of examples){
   const compiled=decodeInline(JSON.stringify({scene}));
   const plan=parsePlan(JSON.stringify({objective:scene.title,representation:"3d",accuracy:"illustrative",relationships:[],quantities:[],requiredObjects:scene.objects.map(o=>o.id),interactions:[],annotations:[],views:[],assumptions:[]}));
   expect(fitsPlan(compiled,plan)).toBe(true);
   expect(fitsPlan(compiled,{...plan,requiredObjects:["missing"]})).toBe(false);
 }
});
it("withholds a scene whose control crosses a singularity",async()=>{
 const scene={
   title:"Thresholded lobe",
   controls:[{key:"threshold",label:"Density threshold",unit:"",min:0,max:2,step:0.1,initial:0.5}],
   objects:[{id:"lobe",kind:"sphere",at:[0,0,0],radius:"1/(1-threshold)"}],
 };
 const answer="Explanation.\n\n```plethora-3d\n"+JSON.stringify({scene})+"\n```";
 const out=await spatialAnswer(answer,{question:"Draw a 3D orbital visualization",rounds:0});
 expect(out).not.toContain("```plethora-3d");
 expect(out).toContain("Explanation.");
 expect(splitInlineVisualsV2(out).some(p=>p.type==="spatial-demo")).toBe(false);
});
it("accepts modulo expressions and defaults omitted control units to empty string",()=>{
 const scene={
   title:"Modulo proton",
   duration:4,
   controls:[{key:"speed",label:"Animation speed",min:0,max:2,step:0.1,initial:1}],
   objects:[{id:"proton1",kind:"sphere",at:[0,"(t*speed)%2",0],radius:0.2}],
 };
 const compiled=decodeInline(JSON.stringify({scene}));
 expect(compiled.controls?.[0].unit).toBe("");
 expect(compiled.objects[0].at).toEqual([0,"(t*speed)%2",0]);
});
it("recovers an unfenced scene JSON and strips a hallucinated sibling template envelope",async()=>{
 const raw=[
   "I'll create an interactive 3D model of a trigonal bipyramidal molecule.",
   "",
   JSON.stringify({template:"trigonalBipyramidal",params:{centralAtom:"P",ligandAtom:"Cl",bondLength:2,showLonePairs:false}},null,2),
   "",
   JSON.stringify({scene:{title:"Trigonal Bipyramidal Geometry",objects:[{id:"center",kind:"sphere",at:[0,0,0],size:[0.6,0.6,0.6],color:"#ff6b35"},{id:"ax1",kind:"sphere",at:[0,2,0],size:[0.5,0.5,0.5],color:"#3a86ff"}]}},null,2),
 ].join("\n");
 const q="Show me an ideal trigonal bipyramidal molecule with five identical ligands in interactive 3D. Explain the difference between axial and equatorial positions.";
 const out=await spatialAnswer(raw,{question:q,infer:true,rounds:0});
 expect(out).toContain("```plethora-3d");
 expect(out).not.toContain('"template"');
 expect(out).not.toContain('"centralAtom"');
 const block=splitInlineVisualsV2(out).find(p=>p.type==="spatial-demo");
 expect(block&&"rawScene" in block).toBe(true);
});
it("falls back to ideal coordination geometry and strips truncated raw JSON when asked to explain positions",async()=>{
 const raw=[
   "I'll create an interactive 3D model of a trigonal bipyramidal molecule.",
   "",
   JSON.stringify({template:"trigonalBipyramidal",params:{centralAtom:"P"}},null,2),
   "",
   '{\n  "scene": {\n    "title": "Trigonal Bipyramidal",\n    "objects": [\n      {"id": "center"',
 ].join("\n");
 const q="Show me an ideal trigonal bipyramidal molecule with five identical ligands in interactive 3D. Explain the difference between axial and equatorial positions.";
 const out=await spatialAnswer(raw,{question:q,infer:true,rounds:0});
 expect(out).toContain("```plethora-3d");
 expect(out).toContain('"arrangement":"trigonalBipyramidal"');
 expect(out).not.toContain('"centralAtom"');
 expect(out).not.toContain('{\n  "scene":');
});
it("leaves ordinary non-scene JSON code blocks untouched",async()=>{
 const raw="Example JSON:\n```json\n{\"name\":\"Alice\",\"role\":\"student\"}\n```";
 const out=await spatialAnswer(raw,{question:"Show me a JSON example",rounds:0});
 expect(out).toBe(raw);
});
it("recovers non-axis solids with spurious end vectors and skips unreferenced zero-length connectors",()=>{
 const sphereWithEnd=JSON.stringify({scene:{title:"Metalloprotein",objects:[
  {id:"s0",kind:"sphere",at:[0,0,0],end:[0,0,0],radius:0.5,color:"#e11d48"},
  {id:"s1",kind:"sphere",at:[1.5,0,0],radius:0.3,color:"#3b82f6"},
  {id:"b0",kind:"cylinder",from:[0,0,0],to:[1.5,0,0],radius:0.06,color:"#94a3b8"},
 ]}});
 const decoded=decodeInline(sphereWithEnd);
 expect(decoded.objects).toHaveLength(3);
 expect(decoded.objects[0].end).toBeUndefined();
 expect(decoded.objects[2].at).toEqual([0,0,0]);
 expect(decoded.objects[2].end).toEqual([1.5,0,0]);

 const withZeroBond=JSON.stringify({scene:{title:"Metalloprotein",objects:[
  {id:"s0",kind:"cylinder",at:[0,0,0],end:[0,0,0],radius:0.06},
  {id:"metal",kind:"sphere",at:[0,0,0],radius:0.5,color:"#e11d48"},
  {id:"lig",kind:"sphere",at:[1,0,0],radius:0.3,color:"#3b82f6"},
  {id:"b1",kind:"bond",refs:["metal","lig"]},
 ]}});
 const recovered=decodeInline(withZeroBond);
 expect(recovered.objects.map(o=>o.id)).toEqual(["metal","lig","b1"]);

 const sizedCyl=JSON.stringify({scene:{title:"Sized cylinder",objects:[
  {id:"c0",kind:"cylinder",at:[0,0,0],end:[0,0,0],size:[0.4,1.2,0.4],radius:0.2},
 ]}});
 expect(decodeInline(sizedCyl).objects[0].end).toBeUndefined();

 expect(()=>decodeInline(JSON.stringify({scene:{title:"Solo zero",objects:[{id:"a0",kind:"arrow",end:[0,0,0]}]}}))).toThrow(/Zero-length vector or axis a0/);
 expect(()=>decodeInline(JSON.stringify({scene:{title:"Ref zero",objects:[
  {id:"s0",kind:"arrow",at:[0,0,0],end:[0,0,0]},
  {id:"s1",kind:"sphere",parent:"s0",at:[1,0,0],radius:0.2},
 ]}}))).toThrow(/Zero-length vector or axis s0/);
});
it("repairs minor JSON syntax slips in plethora-3d blocks",()=>{
 const missingBrace='{\n  "scene": {\n    "title": "Saddle",\n    "objects": [\n      {"id": "s", "kind": "sphere", "at": [0,0,0], "radius": 0.4,}, // trailing comma\n    ]\n  }';
 const decoded=decodeInline(missingBrace);
 expect(decoded.title).toBe("Saddle");
 expect(decoded.objects).toHaveLength(1);

 const missingBracket='{"scene":{"title":"Saddle","objects":[{"id":"s","kind":"sphere","at":[0,0,0],"radius":0.4}}';
 const decoded2=decodeInline(missingBracket);
 expect(decoded2.title).toBe("Saddle");
 expect(decoded2.objects[0].at).toEqual([0,0,0]);
});
