import { template,patch,validate } from "./core.ts";
import { requestedArrangement } from "./planning.ts";
import { demos } from "./demos.ts";
import { grounded,matchDemo,alternative,edit,simpleCoordination } from "./generationIntent.ts";
import { validateInlineCustomScene } from "./inlineScene.ts";
import { check, read } from "./schema.ts";
import type { Scene } from "./types.ts";
import { refineScene, type ReviewOptions } from "./refinement.ts";


const MAX_INLINE_SCENE_BYTES=32768;
const NON_AXIS_KINDS=new Set(["sphere","box","torus","particle","mirror","between"]);
const CONNECTOR_KINDS=new Set(["arrow","line","cylinder","cone","bond","distance"]);
const ZERO_LENGTH_RE=/^\$\.objects\[\d+\] \(([A-Za-z][A-Za-z0-9_-]*)\): Zero-length vector or axis \1$/;

function numericVec(v:unknown):[number,number,number]|undefined{
  if(!Array.isArray(v)||v.length!==3)return undefined;
  return v.every(n=>typeof n==="number"&&Number.isFinite(n))?v as [number,number,number]:undefined;
}

function isReferencedId(objects:Record<string,unknown>[],scene:Record<string,unknown>,id:string):boolean{
  if(Array.isArray(scene.hidden)&&scene.hidden.includes(id))return true;
  if(Array.isArray(scene.focus)&&scene.focus.includes(id))return true;
  return objects.some(o=>o&&typeof o==="object"&&(o.parent===id||o.ref===id||(Array.isArray(o.refs)&&o.refs.includes(id))));
}

/**
 * Conservatively repair minor LLM JSON syntax slips (trailing commas, JS comments,
 * raw control characters in strings, and missing/mismatched closing braces/brackets).
 * Output is still strictly checked by `read()` and the scene schema validator.
 */
function repairSpatialJson(raw:string):string{
  const stack:("{"|"[")[]=[];
  let out="";
  let inString=false;
  let escape=false;
  const trimTrailingComma=()=>{
    out=out.replace(/,\s*$/,"");
  };
  for(let i=0;i<raw.length;i++){
    const ch=raw[i];
    if(inString){
      if(escape){out+=ch;escape=false;}
      else if(ch==="\\"){out+=ch;escape=true;}
      else if(ch==='"'){out+=ch;inString=false;}
      else if(ch==="\n"){out+="\\n";}
      else if(ch==="\r"){out+="\\r";}
      else if(ch==="\t"){out+="\\t";}
      else{out+=ch;}
      continue;
    }
    if(ch==="/"&&raw[i+1]==="/"){
      const nl=raw.indexOf("\n",i+2);
      if(nl<0)break;
      i=nl;
      out+="\n";
      continue;
    }
    if(ch==="/"&&raw[i+1]==="*"){
      const end=raw.indexOf("*/",i+2);
      if(end<0)break;
      i=end+1;
      continue;
    }
    if(ch==='"'){inString=true;out+=ch;continue;}
    if(ch==="{"||ch==="["){stack.push(ch);out+=ch;continue;}
    if(ch==="}"||ch==="]"){
      const opener=ch==="}"?"{":"[";
      const matchIdx=stack.lastIndexOf(opener);
      if(matchIdx<0)continue;
      trimTrailingComma();
      while(stack.length-1>matchIdx){
        const top=stack.pop();
        out+=top==="{"?"}":"]";
      }
      stack.pop();
      out+=ch;
      continue;
    }
    out+=ch;
  }
  if(inString){
    if(escape)out=out.slice(0,-1);
    out+='"';
  }
  trimTrailingComma();
  while(stack.length){
    const top=stack.pop();
    out+=top==="{"?"}":"]";
  }
  return out;
}

export function decodeInline(raw:string,question=""):Scene {
  check(raw.length<=MAX_INLINE_SCENE_BYTES,"Inline limit ("+raw.length+" > "+MAX_INLINE_SCENE_BYTES+")");
  const wrapped = raw.trim().match(/^```(?:json|plethora-3d)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
  const candidate = wrapped?.[1] ?? raw;
  let data:any;
  try{
    data=read(candidate);
  }catch(error){
    if(!(error instanceof SyntaxError))throw error;
    data=read(repairSpatialJson(candidate));
  }
  if (Object.keys(data).length === 1 && Object.hasOwn(data,"plethora-3d")) data=data["plethora-3d"];
  if (Array.isArray(data?.objects) && !data.scene && !data.template) data={scene:data};
  const arrangement = requestedArrangement(question);
  if (arrangement && data?.template && !matchDemo({prompt:question}))
    throw new Error("Use custom coordination geometry for "+arrangement);
  // Only normalize fields that require literal numbers in the schema.
  function numbers(record:Record<string,unknown>, keys:string[]) {
    for(const k of keys) {
      const value=record[k];
      if(typeof value==="string" && /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value.trim()) && Number.isFinite(Number(value)))
        record[k]=Number(value);
    }
  }
  for(const params of [data?.params,data?.scene?.params])
    if(params && typeof params==="object") numbers(params,Object.keys(params));
  if(data?.scene && typeof data.scene==="object"){
    numbers(data.scene,["duration"]);
    if(Array.isArray(data.scene.controls)) for(const control of data.scene.controls)
      numbers(control,["min","max","initial","step"]);
    if(Array.isArray(data.scene.objects)) for(const item of data.scene.objects){
      if(item.kind==="coordination" && arrangement)
        check(item.arrangement===arrangement,"Expected coordination arrangement "+arrangement);
      if(item.kind==="arrow"||item.kind==="line"){
        if(item.start&&!Object.hasOwn(item,"at")){item.at=item.start;delete item.start;}
      }
    }
  }
  raw=JSON.stringify(data);
  if(data?.template){
    check(Object.keys(data).every(k=>k==="template"||k==="params"||k==="view"),"Unexpected template override");
    const demo=demos.find(d=>d.id===data.template);
    check(demo,"Unknown template");
    const expected=matchDemo({prompt:question});
    check(!expected||expected===demo,"Unrelated template");
    const params=data.params===undefined?{}:data.params;
    check(params&&typeof params==="object"&&!Array.isArray(params),"Invalid parameters");
    const base=template(demo.id,{...params,...grounded({prompt:question},demo)});
    const phase=demo.startFraction?.(question);
    if(phase!==undefined&&demo.duration)base.start=demo.duration*phase;
    if(data.view===undefined)return base;
    check(data.view&&typeof data.view==="object"&&!Array.isArray(data.view)&&Object.keys(data.view).every(k=>["axes","grid","focus","hidden","start"].includes(k)),"Unexpected view setting");
    return validate({...base,...data.view,...(phase!==undefined?{start:base.start}:{})});
  }
  try{return validateInlineCustomScene(raw);}
  catch(error){
    // Recover unambiguous alternate spellings, unused `end` on non-axis solids,
    // and isolated zero-length connectors in multi-object scenes.
    if(!Array.isArray(data?.scene?.objects))throw error;
    for(const item of data.scene.objects){
      if(!item||typeof item!=="object")continue;
      if(item.kind==="cube")item.kind="box";
      if(item.kind==="ball")item.kind="sphere";
      if(item.position&&!Object.hasOwn(item,"at")){item.at=item.position;delete item.position;}
      if(CONNECTOR_KINDS.has(item.kind)){
        if(item.start&&!Object.hasOwn(item,"at")){item.at=item.start;delete item.start;}
        if(item.from&&!Object.hasOwn(item,"at")){item.at=item.from;delete item.from;}
        if(item.to&&!Object.hasOwn(item,"end")){item.end=item.to;delete item.to;}
      }
      if(NON_AXIS_KINDS.has(item.kind)&&Object.hasOwn(item,"end"))delete item.end;
      if((item.kind==="cylinder"||item.kind==="cone")&&item.size&&Object.hasOwn(item,"end")){
        const end=numericVec(item.end);
        const at=item.at===undefined?[0,0,0] as [number,number,number]:numericVec(item.at);
        if(end&&at&&Math.hypot(end[0]-at[0],end[1]-at[1],end[2]-at[2])<=1e-8)delete item.end;
      }
    }
    const maxDrops=Math.min(8,Math.max(0,data.scene.objects.length-1));
    let dropped=0;
    while(true){
      try{return validateInlineCustomScene(JSON.stringify(data));}
      catch(retryError){
        if(dropped>=maxDrops||data.scene.objects.length<=1)throw retryError;
        const message=retryError instanceof Error?retryError.message:"";
        const m=message.match(ZERO_LENGTH_RE);
        if(!m)throw retryError;
        const badId=m[1];
        const idx=data.scene.objects.findIndex((o:Record<string,unknown>)=>o&&typeof o==="object"&&o.id===badId);
        if(idx<0)throw retryError;
        const target=data.scene.objects[idx];
        if(!CONNECTOR_KINDS.has(target.kind)||isReferencedId(data.scene.objects,data.scene,badId))throw retryError;
        console.warn("[spatial] dropped unreferenced zero-length connector:",badId);
        data.scene.objects.splice(idx,1);
        dropped++;
      }
    }
  }
}
const fence=/^[ \t]*```plethora-3d[ \t]*\r?\n([\s\S]*?)^[ \t]*```[ \t]*\r?$/gm;
const looseFence=/^[ \t]*```(?:json)?[ \t]*\r?\n([\s\S]*?)^[ \t]*```[ \t]*\r?$/gim;

/** Find a balanced JSON object starting at `start` (respecting strings/escapes). */
function balancedJsonEnd(text:string,start:number,maxChars=MAX_INLINE_SCENE_BYTES):number{
 let depth=0,quoted=false,escaped=false;
 const limit=Math.min(text.length,start+maxChars);
 for(let i=start;i<limit;i++){
  const ch=text[i];
  if(quoted){
   if(escaped)escaped=false;
   else if(ch==="\\")escaped=true;
   else if(ch==='"')quoted=false;
  }else if(ch==='"'){quoted=true;}
  else if(ch==="{"){depth++;}
  else if(ch==="}"&&--depth===0){return i+1;}
 }
 return -1;
}

const isSceneOrTemplateKey=(raw:string)=>/^\{\s*"(?:scene|template)"\s*:/.test(raw);

/** Remove raw scene/template JSON objects (and optional surrounding json fences) when replaced by a plethora-3d block. */
function stripRawSpatialJson(text:string):string{
 let out=text.replace(looseFence,(full,body)=>{
  const trimmed=String(body).trim();
  return isSceneOrTemplateKey(trimmed)?"":full;
 });
 let cursor=0;
 let cleaned="";
 while(cursor<out.length){
  const open=out.indexOf("{",cursor);
  if(open<0){cleaned+=out.slice(cursor);break;}
  const slice=out.slice(open,Math.min(out.length,open+64));
  if(!isSceneOrTemplateKey(slice)){cleaned+=out.slice(cursor,open+1);cursor=open+1;continue;}
  const end=balancedJsonEnd(out,open);
  if(end<0){
   // Truncated trailing raw scene/template JSON: drop it only if nothing follows that looks like prose.
   const tail=out.slice(open);
   if(!/\n\n[A-Z][a-z]/.test(tail)){cleaned+=out.slice(cursor,open);break;}
   cleaned+=out.slice(cursor,open+1);cursor=open+1;continue;
  }
  cleaned+=out.slice(cursor,open);
  cursor=end;
 }
 return cleaned.replace(/\n{3,}/g,"\n\n").trimEnd();
}

function findUnfencedSpatialScene(text:string,question:string):{scene:Scene;body:string}|undefined{
 // 1. Try fenced ```json / untagged code blocks that actually decode as a valid 3D scene/template.
 for(const m of text.matchAll(new RegExp(looseFence.source,"gim"))){
  const body=m[1]?.trim()??"";
  if(!body||!isSceneOrTemplateKey(body))continue;
  try{return {scene:decodeInline(body,question),body};}catch{/* not a valid scene */}
 }
 // 2. Try bare balanced JSON objects in prose.
 let cursor=0;
 while(cursor<text.length){
  const open=text.indexOf("{",cursor);
  if(open<0)break;
  const slice=text.slice(open,Math.min(text.length,open+64));
  if(!isSceneOrTemplateKey(slice)){cursor=open+1;continue;}
  const end=balancedJsonEnd(text,open);
  if(end<0){cursor=open+1;continue;}
  const body=text.slice(open,end);
  try{return {scene:decodeInline(body,question),body};}catch{/* try next object */}
  cursor=end;
 }
 return undefined;
}

export function encode(scene:Scene){
 const {title,objects,controls,duration,grid,axes,focus,hidden,derived,params}=scene;
 const payload=scene.template?{template:scene.template,params,view:{grid,axes,focus,hidden,start:scene.start}}:{scene:{title,objects,controls,duration,grid,axes,focus,hidden,derived,params,start:scene.start}};
 const raw=JSON.stringify(payload);
 check(raw.length<=MAX_INLINE_SCENE_BYTES&&!raw.includes("```"),"Invalid inline output");
 return "```plethora-3d\n"+raw+"\n```";
}
export async function spatialAnswer(answer:string,options:ReviewOptions & {
 compete?:boolean;enabled?:boolean; infer?:boolean; previous?:string; undo?:string; build?:(question:string,signal?:AbortSignal)=>Promise<string>;
 preview?:(answer:string)=>void;report?:(reason:string)=>void;onFailure?:(error:unknown)=>void;
}){
 const {question,signal}=options;
 const match=answer.match(new RegExp(fence.source,"m"));
 const prose=answer.replace(fence,"").trimEnd();
 if(options.enabled===false||alternative(question))return prose;
 const wrap=(scene:Scene)=>match?answer.replace(fence,(_,body,index)=>index===match.index?encode(scene):""):prose+"\n\n"+encode(scene);
 let decodeError:string|undefined;
 let recoveredRaw=false;
 const note=(reason?:unknown)=>{
   if(reason && options.onFailure){
     options.onFailure(reason);
     return prose;
   }
   return match&&reason?prose+"\n\n_3D visualization could not be rendered._":prose;
 };
 const wrapScene=(scene:Scene)=>{
  if(match)return wrap(scene);
  const cleaned=recoveredRaw?stripRawSpatialJson(prose):prose;
  return cleaned?cleaned+"\n\n"+encode(scene):encode(scene);
 };
 try{
   signal?.throwIfAborted();
   let scene:Scene|undefined;
   if(match)try{scene=decodeInline(match[1],question);}catch(error){
     decodeError=error instanceof Error?error.message:String(error);
   }
   if(!match&&!scene){
     const recovered=findUnfencedSpatialScene(answer,question);
     if(recovered){scene=recovered.scene;recoveredRaw=true;}
   }
   if(!scene&&options.infer){
     const previous=options.previous?.match(new RegExp(fence.source,"m"));
     if(previous&&!match&&/^undo(?: the (?:last|previous) change)?[.!]?$/i.test(question.trim())){
       const prior=options.undo?.match(new RegExp(fence.source,"m"));
       if(prior){
         const before=decodeInline(prior[1]),last=decodeInline(previous[1]);
         if(before.id===last.id&&before.title===last.title)scene=before;
       }
     }
     if(previous&&!match&&/^(?:please )?(?:set|change|double|halve|hide|remove|make|show (?:it|the same))\b/i.test(question)){
       const last=decodeInline(previous[1]);
       const op=edit(last,question);
       if(op)scene=patch(last,op);
     }
     const ideal = !previous && simpleCoordination(question);
     if (!scene && ideal && (!match || decodeError)){
       scene=decodeInline(JSON.stringify({scene:ideal}),question);
       if(!match)recoveredRaw=true;
     }
     const demo=matchDemo({prompt:question});
     if(!scene&&demo&&!match){
       scene=decodeInline(JSON.stringify({template:demo.id}),question);
       recoveredRaw=true;
     }
   }
   if(!scene&&options.build)scene=decodeInline(await options.build(question,signal),question);
   if(!scene)return note(decodeError);
   let verified=scene;
   try{
     verified=(await refineScene(scene,{question,signal,rounds:0})).scene;
   }catch{
     signal?.throwIfAborted();
     options.report?.("Control verification failed");
     return note("Invalid control range");
   }
   const saved=wrapScene(verified);
   if(!options.critic||!options.capture||options.rounds===0)return saved;

   let alternatives=options.alternatives;
   if(options.compete&&options.build&&!verified.template){
     try{alternatives=[decodeInline(await options.build(question,signal),question)];}
     catch{signal?.throwIfAborted();}
   }
   const result=await refineScene(verified,{...options,alternatives}).catch(()=>{
     signal?.throwIfAborted();
     options.report?.("Review unavailable");
     return undefined;
   });
   if(!result)return prose;
   options.report?.(result.stop);
   if(!result.acceptable)return prose;
   try{
     const updated=wrapScene(result.scene);
     decodeInline(encode(result.scene).split("\n")[1],question);
     return updated;
   }catch{return prose;}
 }catch(error){
   signal?.throwIfAborted();
   return note(error);
 }
}
