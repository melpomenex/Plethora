import type { StudyPlanDetail, StudyPlanVersionNode } from '../../types/learningPaths';

export const PRACTICE_DAY = 86_400_000;
export const PRACTICE_CHANGED = 'plethora:delayed-study-practice';
export const PRACTICE_ANSWER_LIMIT = 700;
type Evidence = 'gap' | 'needs-check' | 'demonstrated';
export type PracticeItem = { topicId: string; scope: string; dueAt: number; streak: number; prompts: string[] };
export type RecallQuestion = { prompt: string; expected: string; sourceIndex: number; quote: string };
export type StoredRecall = { topicId: string; scope: string; sourceId: string | null; question: RecallQuestion };
const maxRows = 128;
const key = (detail: StudyPlanDetail) => 'plethora.delayed-study.v1:' + JSON.stringify([detail.plan.id,detail.version.id]);
const isRecord = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v);
export const compactRecall = (v:string) => v.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const validTime = (v:unknown):v is number => typeof v==='number' && Number.isSafeInteger(v) && v >= 0 && v < 8.64e15;
export function recallText(v:unknown,max:number) {
  return typeof v==='string' && v.trim() && v.length<=max && !/[<>]/.test(v) ? v.trim() : '';
}

export function practiceScope(detail:StudyPlanDetail,node:StudyPlanVersionNode) {
  if(!node.included || detail.version.knowledgeAuthority.kind==='manual') return null;
  const refs=node.sourceRefIds.flatMap(id=>{
    const row=detail.sourceRefs[id];
    return row?.status==='current' && row.ref.excerpt?.trim() ? [[id,row.ref.revision,row.ref.excerptSha256]] : [];
  });
  if(detail.version.knowledgeAuthority.kind==='library' && !refs.length) return null;
  return JSON.stringify([detail.version.state,detail.version.knowledgeAuthority,node.title,node.conceptLabel,node.learningObjectives,refs]);
}

function readRaw(detail:StudyPlanDetail):{rows:unknown[]; active:unknown} {
  try {
    const parsed:unknown=JSON.parse(localStorage.getItem(key(detail))??'null');
    if(isRecord(parsed)&&Array.isArray(parsed.rows)) return {rows:parsed.rows.slice(-maxRows),active:parsed.active};
  } catch { /* Unavailable or malformed local state is not used. */ }
  return {rows:[],active:null};
}
function write(detail:StudyPlanDetail, rows:PracticeItem[], active:unknown) {
  try {
    localStorage.setItem(key(detail),JSON.stringify({rows:rows.slice(-maxRows),active}));
    window.dispatchEvent(new Event(PRACTICE_CHANGED));
    return true;
  } catch { return false; }
}

export function readPractice(detail:StudyPlanDetail):PracticeItem[] {
  const nodes=new Map(detail.version.nodes.map(n=>[n.nodeId,n]));
  return readRaw(detail).rows.flatMap(value=>{
    if(!isRecord(value)||typeof value.topicId!=='string'||typeof value.scope!=='string'||!validTime(value.dueAt)) return [];
    const node=nodes.get(value.topicId);
    if(!node||practiceScope(detail,node)!==value.scope) return [];
    const streak=typeof value.streak==='number'&&Number.isInteger(value.streak)?Math.min(4,Math.max(0,value.streak)):0;
    const prompts=Array.isArray(value.prompts)?value.prompts.filter((p):p is string=>typeof p==='string'&&p.length<=450).slice(-8):[];
    return [{topicId:value.topicId,scope:value.scope,dueAt:value.dueAt,streak,prompts}];
  });
}

/** Schedule one slot per idea. Same-day lesson attempts don't keep postponing it. */
export function recordLessonPractice(detail:StudyPlanDetail,node:StudyPlanVersionNode,status:Evidence,
  prompts:string[],now=Date.now(),legacy=false) {
  const scope=practiceScope(detail,node);
  if(!scope)return true;
  const rows=readPractice(detail);
  const previous=rows.find(x=>x.topicId===node.nodeId);
  if(legacy&&previous)return true;
  const dueAt=now+(legacy?0:status==='demonstrated'?3:1)*PRACTICE_DAY;
  const next={topicId:node.nodeId,scope,dueAt:Math.min(previous?.dueAt??dueAt,dueAt),
    streak:status==='demonstrated'?(previous?.streak??0):0,
    prompts:[...new Set([...(previous?.prompts??[]),...prompts])].slice(-8)};
  return write(detail,[...rows.filter(x=>x.topicId!==node.nodeId),next],readRaw(detail).active);
}

export function duePractice(rows:PracticeItem[],now=Date.now()):PracticeItem[] {
  // Each topic occurs at most once; older due concepts come first. Show the
  // number due, not their names, so reviewing a mixed set doesn't cue answers.
  return [...new Map(rows.filter(x=>x.dueAt<=now).map(x=>[x.topicId,x])).values()]
    .sort((a,b)=>a.dueAt-b.dueAt||a.topicId.localeCompare(b.topicId));
}

export function parseRecallQuestion(v:unknown):RecallQuestion|null {
  if(!isRecord(v))return null;
  const prompt=recallText(v.prompt,450),expected=recallText(v.expected,350);
  const sourceIndex=v.sourceIndex, quote=v.quote===''?'':recallText(v.quote,340);
  if(!prompt||!expected||typeof sourceIndex!=='number'||!Number.isInteger(sourceIndex)||sourceIndex< -1||sourceIndex>3||
    (sourceIndex===-1?quote!=='':quote.length<16))return null;
  return {prompt,expected,sourceIndex,quote};
}

export function isUncuedFreshRecall(question:RecallQuestion, terms:string[], seen:string[]) {
  const prompt=compactRecall(question.prompt);
  // Reject verbatim topic/concept cues, including adjacent CJK characters;
  // don't discard ordinary English words inside larger words.
  const hasCue=terms.map(compactRecall).filter(term=>term.length>=2)
    .some(term=>/[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]/u.test(term)
      ? prompt.includes(term) : ` ${prompt} `.includes(` ${term} `));
  return !!prompt && !hasCue && !seen.some(previous=>compactRecall(previous)===prompt)
    && prompt!==compactRecall(question.expected);
}

export function readActiveRecall(detail:StudyPlanDetail,now=Date.now()):StoredRecall|null {
  const value=readRaw(detail).active;
  if(!isRecord(value)||typeof value.scope!=='string'||typeof value.topicId!=='string'||
    !(value.sourceId===null||typeof value.sourceId==='string'))return null;
  const row=duePractice(readPractice(detail),now).find(x=>x.topicId===value.topicId && x.scope===value.scope);
  const question=parseRecallQuestion(value.question);
  if(!row||!question)return null;
  const sourceId=value.sourceId as string|null;
  if(question.sourceIndex===-1 ? sourceId!==null||detail.version.knowledgeAuthority.kind!=='model-only'
    : !sourceId||!detail.version.nodes.find(n=>n.nodeId===row.topicId)?.sourceRefIds.includes(sourceId))return null;
  return {topicId:row.topicId,scope:row.scope,sourceId,question};
}

export function saveActiveRecall(detail:StudyPlanDetail, recall:StoredRecall|null) {
  const rows=readPractice(detail);
  if(!recall)return write(detail,rows,null);
  if(!rows.some(row=>row.topicId===recall.topicId&&row.scope===recall.scope))return false;
  return write(detail,rows.map(row=>row.topicId===recall.topicId?
    {...row,prompts:[...row.prompts,recall.question.prompt].slice(-8)}:row),recall);
}

export function completeDelayedPractice(detail:StudyPlanDetail,recall:StoredRecall,supported:boolean,now=Date.now()) {
  const active=readActiveRecall(detail,now);
  // Reject a stale result if another window already changed the active exercise.
  if(!active||JSON.stringify(active)!==JSON.stringify(recall))return null;
  const rows=readPractice(detail);
  const item=rows.find(x=>x.topicId===recall.topicId)!;
  const streak=supported?Math.min(4,item.streak+1):0;
  const dueAt=now+[1,3,7,14,30][streak]*PRACTICE_DAY;
  return write(detail,rows.map(row=>row.topicId===item.topicId?{...row,dueAt,streak}:row),null)?dueAt:null;
}


/** A learner may defer a blocked item without claiming success or losing its history. */
export function deferDelayedPractice(detail:StudyPlanDetail,item:PracticeItem,now=Date.now()) {
  const rows=readPractice(detail);
  if(!duePractice(rows,now).some(row=>row.topicId===item.topicId&&row.scope===item.scope)) return false;
  const active=readActiveRecall(detail,now);
  return write(detail,rows.map(row=>row.topicId===item.topicId
    ? {...row,dueAt:now+PRACTICE_DAY}:row),active?.topicId===item.topicId?null:active);
}
