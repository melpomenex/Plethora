import type { StudyPlanDetail, StudyPlanVersionNode } from '../../types/learningPaths';
import { parseVisualExercise, type VisualExercise } from '../ai/tasks/definitions/visualLessonTask';
import { parseLessonVisual, type LessonVisual } from '../ai/schemas/lessonVisual';
import { recordLessonPractice } from './delayedPractice';
import { adaptivePrerequisites, type AdaptiveGraphLink } from './graph/adaptation';
import { parseLessonConceptBridge, type LessonConceptBridge } from './lessonReplanning';
import { continuityKey } from './lessonContinuity';

export type TutorVerdict = 'supported' | 'gap' | 'unclear';
export type TutorEvidence = 'gap' | 'needs-check' | 'demonstrated';
export type TutorPhase = 'predict' | 'teach' | 'transfer' | 'review';
export type TutorAttempt = {
  target: string; exercise: VisualExercise; phase: TutorPhase; note: string;
  sourceId: string | null; repairVisual?: LessonVisual; needsRepair: boolean;
  bridge?: LessonConceptBridge; bridgeAnswer?: number;
};
type EvidenceRow = { status: TutorEvidence; quote: string; sourceId: string | null; note: string };
export type TutorMemory = { evidence: Record<string, EvidenceRow>; used: string[]; attempt: TutorAttempt | null };

const empty = (): TutorMemory => ({ evidence: Object.create(null), used: [], attempt: null });
const text = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0,n) : '';
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const normalize = (v: string) => v.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const evidenceKey = (detail:StudyPlanDetail) => 'plethora.adaptive-evidence.v1:' + continuityKey(detail);
const scopedKey = (detail: StudyPlanDetail, node: string, objective: number) =>
  'plethora.adaptive-study.v1:' + JSON.stringify([continuityKey(detail), node, objective]);
export const MAX_REMEMBERED_PROMPTS = 16;

export function adaptiveSources(detail: StudyPlanDetail, node: StudyPlanVersionNode) {
  return Object.fromEntries(node.sourceRefIds.flatMap(id => {
    const source = detail.sourceRefs[id];
    return source?.status === 'current' && source.ref.excerpt?.trim() ? [[id, source] as const] : [];
  }));
}
const MAX_ADAPTIVE_PREREQUISITES = 12;

export function adaptiveTargets(detail: StudyPlanDetail, node: StudyPlanVersionNode, personalLinks?: AdaptiveGraphLink[]) {
  const byId = new Map(detail.version.nodes.filter(n => n.included).map(n => [n.nodeId,n]));
  const byDependent = new Map<string, StudyPlanVersionNode[]>();
  for (const edge of adaptivePrerequisites(detail,personalLinks)) {
    const prerequisite = byId.get(edge.prerequisiteNodeId);
    if (!prerequisite || edge.support === 'unsupported' || prerequisite.nodeId === edge.dependentNodeId) continue;
    const edges = byDependent.get(edge.dependentNodeId) ?? [];
    edges.push(prerequisite);
    byDependent.set(edge.dependentNodeId,edges);
  }
  for (const edges of byDependent.values()) edges.sort((a,b)=>a.position-b.position);
  const canUse = (n: StudyPlanVersionNode) => n.included && (detail.version.knowledgeAuthority.kind === 'model-only' ||
    (detail.version.knowledgeAuthority.kind === 'library' && Object.keys(adaptiveSources(detail,n)).length > 0));
  const visited = new Set([node.nodeId]);
  const ordered: StudyPlanVersionNode[] = [];
  // Iterative post-order keeps prerequisites ahead of what depends on them,
  // without recursing indefinitely on a cycle in an older draft.
  const stack: { node: StudyPlanVersionNode; enter: boolean }[] = (byDependent.get(node.nodeId) ?? [])
    .slice().reverse().map(prerequisite=>({node:prerequisite,enter:true}));
  while (stack.length && ordered.length < MAX_ADAPTIVE_PREREQUISITES) {
    const step = stack.pop()!;
    if (!step.enter) {
      if (canUse(step.node)) ordered.push(step.node);
      continue;
    }
    if (visited.has(step.node.nodeId)) continue;
    visited.add(step.node.nodeId);
    stack.push({...step,enter:false});
    for (const prerequisite of (byDependent.get(step.node.nodeId) ?? []).slice().reverse())
      stack.push({node:prerequisite,enter:true});
  }
  return ordered.length ? ordered : canUse(node) ? [node] : [];
}

function snapshot(detail: StudyPlanDetail, node: StudyPlanVersionNode, targets: StudyPlanVersionNode[]) {
  return JSON.stringify([detail.version.knowledgeAuthority, [node, ...targets].map(n => [
    n.nodeId,n.title,n.learningObjectives,n.sourceRefIds.map(id => [id,detail.sourceRefs[id]?.status,
      detail.sourceRefs[id]?.ref.revision,detail.sourceRefs[id]?.ref.excerptSha256])]),
    detail.version.sourceScope?.resolvedDocuments.map(d => [d.documentId, d.revision])]);
}
function sharedRows(detail: StudyPlanDetail) {
  const saved: unknown = JSON.parse(localStorage.getItem(evidenceKey(detail)) ?? 'null');
  return Array.isArray(saved) ? saved.filter((row):row is [string,string,unknown,string[]] =>
    Array.isArray(row)&&typeof row[0]==='string'&&typeof row[1]==='string'&&Array.isArray(row[3])).slice(-64) : [];
}
export function nextAdaptiveTarget(targets: StudyPlanVersionNode[], memory: TutorMemory) {
  return targets.find(t => memory.evidence[t.nodeId]?.status === 'gap') ??
    targets.find(t => !Object.hasOwn(memory.evidence,t.nodeId)) ??
    targets.find(t => memory.evidence[t.nodeId]?.status === 'needs-check') ?? targets[0];
}
export type AdaptiveNextStep =
  | { kind: 'practice' | 'check-next'; target: StudyPlanVersionNode }
  | { kind: 'continue' };

/** Called only after transfer. Evidence belongs to this version and its sources. */
export function adaptiveNextStep(targets: StudyPlanVersionNode[], memory: TutorMemory): AdaptiveNextStep {
  const checked = targets.find(n=>n.nodeId === memory.attempt?.target);
  if (checked && memory.evidence[checked.nodeId]?.status !== 'demonstrated') {
    return {kind:'practice',target:checked};
  }
  const remaining = targets.filter(n=>memory.evidence[n.nodeId]?.status !== 'demonstrated');
  const next = nextAdaptiveTarget(remaining,memory);
  return next ? {kind:'check-next',target:next} : {kind:'continue'};
}

export function isFreshExercise(exercise: VisualExercise, prior: string[]) {
  const known = new Set(prior.map(normalize));
  const a = normalize(exercise.question.prompt), b = normalize(exercise.transfer.prompt);
  return !!a && !!b && a !== b && !known.has(a) && !known.has(b);
}
export function assessTransfer(correct: boolean, verdict: TutorVerdict, hadGap: boolean): TutorEvidence {
  if (!correct || verdict === 'gap') return 'gap';
  return verdict === 'supported' ? 'demonstrated' : hadGap ? 'gap' : 'needs-check';
}
export function withoutReasoning(correct: boolean): TutorVerdict {
  return correct ? 'unclear' : 'gap';
}

export function readAdaptiveMemory(detail: StudyPlanDetail, node: StudyPlanVersionNode, objective: number,
  targets = adaptiveTargets(detail,node)): TutorMemory {
  const memory = empty();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(scopedKey(detail,node.nodeId,objective)) ?? 'null');
    const row = object(saved) && saved.scope===snapshot(detail,node,targets) && object(saved.memory) ? saved.memory : {};
    const shared = new Map(sharedRows(detail).map(entry=>[entry[0],entry]));
    const prior: string[] = [];
    const modelOnly = detail.version.knowledgeAuthority.kind === 'model-only';
    function validSource(target: StudyPlanVersionNode, id: unknown, quote: string) {
      if (modelOnly) return id === null && quote === '';
      return typeof id === 'string' && Object.hasOwn(adaptiveSources(detail,target),id) && quote.length >= 16 &&
        detail.sourceRefs[id].ref.excerpt.replace(/\s+/g,' ').includes(quote.replace(/\s+/g,' '));
    }
    const evidence = object(row.evidence) ? row.evidence : {};
    for (const target of targets) {
      const common=shared.get(target.nodeId);
      const sameScope=common && common[1]===snapshot(detail,target,[]);
      if(sameScope) prior.push(...common[3].slice(-MAX_REMEMBERED_PROMPTS).map(p=>text(p,420)).filter(Boolean));
      const item = sameScope ? common[2] : Object.hasOwn(evidence,target.nodeId) && evidence[target.nodeId];
      if (!object(item)) continue;
      const { status, sourceId } = item, quote = text(item.quote,340);
      if ((status === 'gap' || status === 'needs-check' || status === 'demonstrated') && validSource(target,sourceId,quote)) {
        memory.evidence[target.nodeId] = {status, quote, sourceId: sourceId as string | null, note:text(item.note,500)};
      }
    }
    memory.used = [...new Set([...prior,...(Array.isArray(row.used)?row.used.slice(-MAX_REMEMBERED_PROMPTS).map(p=>text(p,420)).filter(Boolean):[])])].slice(-MAX_REMEMBERED_PROMPTS);
    const a = row.attempt;
    if (object(a)) {
      const target = targets.find(n=>n.nodeId === a.target);
      const exercise = parseVisualExercise(a.exercise);
      const {phase, sourceId} = a;
      if (target && exercise && !('insufficient' in exercise) && validSource(target,sourceId,exercise.quote) &&
        (phase==='predict'||phase==='teach'||phase==='transfer'||phase==='review')) {
        const bridge = !modelOnly && (phase==='teach'||phase==='review')
          ? parseLessonConceptBridge(a.bridge,exercise.quote,[exercise.question.prompt,exercise.transfer.prompt])
          : undefined;
        const bridgeAnswer = bridge && typeof a.bridgeAnswer==='number' && Number.isInteger(a.bridgeAnswer) &&
          a.bridgeAnswer>=0 && a.bridgeAnswer<bridge.question.options.length ? a.bridgeAnswer : undefined;
        memory.attempt = {target:target.nodeId, exercise, phase, sourceId:sourceId as string|null, note:text(a.note,500),
          repairVisual:parseLessonVisual(a.repairVisual), needsRepair:a.needsRepair===true, bridge, bridgeAnswer};
      }
    }
  } catch { /* Unavailable or malformed local state is never used for routing. */ }
  return memory;
}

export function saveAdaptiveMemory(detail: StudyPlanDetail,node: StudyPlanVersionNode, objective: number,
  targets: StudyPlanVersionNode[], memory: TutorMemory, rememberTarget?: string): boolean {
  try {
    localStorage.setItem(scopedKey(detail,node.nodeId,objective),JSON.stringify({scope:snapshot(detail,node,targets),memory}));
    const target=rememberTarget&&targets.find(t=>t.nodeId===rememberTarget);
    if(target){
      const scope=snapshot(detail,target,[]);
      const rows=sharedRows(detail);
      const prior=rows.find(row=>row[0]===target.nodeId&&row[1]===scope);
      const active=memory.attempt?.target===target.nodeId?memory.attempt:null;
      const prompts=[...new Set([...(prior?.[3]??[]),...(active?[active.exercise.question.prompt,active.exercise.transfer.prompt]:[])])]
        .slice(-MAX_REMEMBERED_PROMPTS);
      const evidence=memory.evidence[target.nodeId]??prior?.[2]??null;
      localStorage.setItem(evidenceKey(detail),JSON.stringify(
        [...rows.filter(row=>row[0]!==target.nodeId),[target.nodeId,scope,evidence,prompts]].slice(-64)));
    }
    return true;
  } catch { return false; }
}

export function applyAdaptiveAnswer(attempt: TutorAttempt, correct: boolean, verdict: TutorVerdict, note: string,
  repairVisual?: LessonVisual, bridge?: LessonConceptBridge): { attempt: TutorAttempt; evidence: EvidenceRow } {
  const prediction = attempt.phase === 'predict';
  const status = prediction ? (!correct || verdict === 'gap' || attempt.needsRepair ? 'gap' : 'needs-check')
    : assessTransfer(correct,verdict,attempt.needsRepair);
  return {
    attempt:{...attempt,phase:prediction?'teach':'review', note, needsRepair:status==='gap',
      repairVisual:prediction?repairVisual:undefined, bridge:status==='gap'?bridge:undefined, bridgeAnswer:undefined},
    evidence:{ status, quote:attempt.exercise.quote, sourceId:attempt.sourceId, note },
  };
}


/** Old local evidence had no date. Seed it as already due once per unchanged topic. */
export function seedDelayedPracticeFromLessons(detail:StudyPlanDetail) {
  try {
    const nodes=new Map(detail.version.nodes.map(node=>[node.nodeId,node]));
    for (const [id,scope] of sharedRows(detail)) {
      const node=nodes.get(id);
      if(!node||!node.included||scope!==snapshot(detail,node,[]))continue;
      const memory=readAdaptiveMemory(detail,node,0,[node]);
      const entry=memory.evidence[id];
      if(entry)recordLessonPractice(detail,node,entry.status,memory.used,Date.now(),true);
    }
  } catch { /* Older or unavailable storage cannot seed a review. */ }
}
