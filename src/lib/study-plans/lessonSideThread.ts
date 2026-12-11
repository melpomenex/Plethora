import type { StudyPlanDetail, StudyPlanVersionNode } from '../../types/learningPaths';
import { sha256 } from './generation/requestHash';

export type SideExchange = { question: string; reply: string; quote: string; sourceTitle: string };
const storeKey = 'plethora:study-side-questions:v1';
const maxSteps = 24;
const maxExchanges = 8;
const bounded = (v:unknown, limit:number) => typeof v==='string' ? v.trim().slice(0,limit) : '';

export function lessonSideThreadId(detail:StudyPlanDetail,node:StudyPlanVersionNode,session:string,step:string) {
  return sha256(JSON.stringify([
    detail.plan.id, detail.plan.revision, detail.version.id, detail.version.state, node.nodeId, node.title,
    detail.version.knowledgeAuthority, session, step, node.sourceRefIds.map(id=>[
      id, detail.sourceRefs[id]?.status, detail.sourceRefs[id]?.ref.revision, detail.sourceRefs[id]?.ref.excerptSha256,
    ]), detail.version.sourceScope?.resolvedDocuments.map(doc=>[doc.documentId,doc.revision,doc.isAiExcluded,doc.isLocalOnly]),
  ]));
}

function readRows(): [string, SideExchange[]][] {
  try {
    const raw:unknown=JSON.parse(localStorage.getItem(storeKey)??'[]');
    if(!Array.isArray(raw)) return [];
    return raw.slice(-maxSteps).flatMap(row=>{
      if(!Array.isArray(row)||typeof row[0]!=='string'||!/^[a-f0-9]{64}$/.test(row[0])||!Array.isArray(row[1])) return [];
      return [[row[0],row[1].slice(-maxExchanges).flatMap((item:unknown)=>{
        if(!item||typeof item!=='object')return [];
        const {question,reply,quote,sourceTitle}=item as Record<string,unknown>;
        const q=bounded(question,900),a=bounded(reply,900);
        return q&&a?[{question:q,reply:a,quote:bounded(quote,260),sourceTitle:bounded(sourceTitle,180)}]:[];
      })]];
    });
  }catch{return [];}
}

export const readLessonSideThread = (id:string) => readRows().find(row=>row[0]===id)?.[1]??[];

export function saveLessonSideThread(id:string, turns:SideExchange[]) {
  try {
    const others=readRows().filter(row=>row[0]!==id);
    const updated=turns.length?[...others,[id,turns.slice(-maxExchanges)]]:others;
    localStorage.setItem(storeKey,JSON.stringify(updated.slice(-maxSteps)));
    return true;
  }catch{return false;}
}

export const sideHistoryForModel=(history:SideExchange[])=>history.slice(-2).map(turn=>({
  question:turn.question.slice(0,400),reply:turn.reply.slice(0,440),
}));
