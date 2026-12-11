import type { StudyPlanDetail, StudyPlanVersionNode } from '../../types/learningPaths';
import type { StudySourceRefV1, StudySourceResolution, StudySourceScopeV1 } from '../../types/studySource';

export const REASONING_MEMORY_KEY = 'plethora.reasoning-memory.v1';
export const REASONING_CAPTURE_KEY = 'plethora.reasoning-capture.v1';
export const REASONING_MEMORY_CHANGE = 'plethora:reasoning-memory-change';
export const CLAIM_LIMIT = 480;
export const STEPS_LIMIT = 6;
export const STEP_LIMIT = 360;
const MAX_RECORDS = 160;

export interface ReasoningRecord {
  id: string;
  originPlanId: string;
  originVersionId: string;
  originTopicId: string;
  originTopicTitle: string;
  objectiveIndex: number;
  claim: string;
  premises: string[];
  source: { documentId: string; revision: string; revisionKind: 'content-hash' | 'modified-at'; extractId: string | null; quote: string; localOnly: boolean };
  allowOtherPlans: boolean;
  savedAt: number;
  method?: 'automatic';
}

const compact = (text: string) => text.replace(/\s+/gu, ' ').trim();
const clean = (value: unknown, limit: number) =>
  typeof value === 'string' && value.length <= limit && value.trim() ? value.trim() : null;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function parseRecord(value: unknown): ReasoningRecord | null {
  if (!isRecord(value) || !isRecord(value.source) || !Array.isArray(value.premises)) return null;
  const id = clean(value.id, 200), originPlanId = clean(value.originPlanId, 200);
  const originVersionId = clean(value.originVersionId, 200), originTopicId = clean(value.originTopicId, 200);
  const originTopicTitle = clean(value.originTopicTitle, 240), claim = clean(value.claim, CLAIM_LIMIT);
  const premises = value.premises.map(step => clean(step, STEP_LIMIT)).filter((step): step is string => !!step);
  const { source } = value;
  const documentId = clean(source.documentId, 200), revision = clean(source.revision, 300);
  const extractId = source.extractId === null ? null : clean(source.extractId, 200);
  const quote = clean(source.quote, 480), revisionKind = source.revisionKind;
  if (!id || !originPlanId || !originVersionId || !originTopicId || !originTopicTitle || !claim ||
    !premises.length || premises.length !== value.premises.length || premises.length > STEPS_LIMIT ||
    !documentId || !revision || (source.extractId !== null && !extractId) || !quote || compact(quote).length < 16 ||
    (revisionKind !== 'content-hash' && revisionKind !== 'modified-at') || typeof source.localOnly !== 'boolean' || typeof value.allowOtherPlans !== 'boolean' ||
    typeof value.objectiveIndex !== 'number' || !Number.isInteger(value.objectiveIndex) || value.objectiveIndex < 0 ||
    typeof value.savedAt !== 'number' || !Number.isFinite(value.savedAt) || value.savedAt <= 0 || value.savedAt > 8_640_000_000_000_000) return null;
  return {
    id, originPlanId, originVersionId, originTopicId, originTopicTitle, objectiveIndex: value.objectiveIndex,
    claim, premises, source: { documentId, revision, revisionKind, extractId, quote, localOnly: source.localOnly },
    allowOtherPlans: value.allowOtherPlans, savedAt: value.savedAt,
    ...(value.method === 'automatic' ? { method: 'automatic' as const } : {}),
  };
}

function checkedRead(): ReasoningRecord[] {
  const stored = JSON.parse(localStorage.getItem(REASONING_MEMORY_KEY) ?? '[]') as unknown;
  if (!Array.isArray(stored)) throw new Error('Invalid local reasoning memory');
  return stored.slice(0, MAX_RECORDS).map(parseRecord).filter((value): value is ReasoningRecord => !!value);
}

export function readReasoningRecords() {
  try { return checkedRead(); } catch { return []; }
}

function replaceRecords(update: (rows: ReasoningRecord[]) => ReasoningRecord[]) {
  try {
    localStorage.setItem(REASONING_MEMORY_KEY, JSON.stringify(update(checkedRead()).slice(0, MAX_RECORDS)));
    window.dispatchEvent(new Event(REASONING_MEMORY_CHANGE));
    return true;
  } catch { return false; }
}

export function forgetReasoning(id: string) {
  return replaceRecords(rows => rows.filter(row => row.id !== id));
}

export interface ReasoningCapturePreference { enabled: boolean; otherPlans: boolean }
const defaultCapture = {enabled:false,otherPlans:false} as const;
export function capturePreference(planId:string): ReasoningCapturePreference {
  try {
    const rows = JSON.parse(localStorage.getItem(REASONING_CAPTURE_KEY) || '[]') as unknown;
    const row:unknown = Array.isArray(rows) ? rows.find(item=>isRecord(item) && item.id === planId) : null;
    return isRecord(row) ? {enabled:row.enabled===true,otherPlans:row.otherPlans===true} : defaultCapture;
  } catch { return defaultCapture; }
}
export function setCapturePreference(planId:string, value:ReasoningCapturePreference) {
  try {
    const existing = JSON.parse(localStorage.getItem(REASONING_CAPTURE_KEY) || '[]') as unknown;
    if (!Array.isArray(existing)) return false;
    const rows = [{id:planId,...value},...existing.filter(item=>isRecord(item) && item.id!==planId && clean(item.id,200))].slice(0,256);
    localStorage.setItem(REASONING_CAPTURE_KEY,JSON.stringify(rows));
    window.dispatchEvent(new Event(REASONING_MEMORY_CHANGE));
    return true;
  } catch { return false; }
}
export function removeCapturedReasoning(planId:string) {
  return replaceRecords(rows=>rows.filter(row=>row.originPlanId!==planId || row.method!=='automatic'));
}
export function revokeCapturedCrossPlanReuse(planId:string) {
  // Explicit/manual grants are unaffected; only auto-collected entries were covered by this setting.
  return replaceRecords(rows=>rows.map(row=>row.originPlanId===planId && row.method==='automatic'
    ? {...row,allowOtherPlans:false} : row));
}
export function setReasoningReuse(id: string, allowOtherPlans: boolean) {
  return replaceRecords(rows => rows.map(row => row.id === id ? { ...row, allowOtherPlans } : row));
}

/** Capture may persist only a checked record with an authorized pinned passage. */
export function saveReasoning(
  detail: StudyPlanDetail, node: StudyPlanVersionNode, objectiveIndex: number,
  ref: StudySourceRefV1, live: StudySourceScopeV1, input: Pick<ReasoningRecord,'claim'|'premises'|'allowOtherPlans'>,
  quote: string, method?: ReasoningRecord['method'],
) {
  const document = authorizedDocument(live, ref);
  const normalizedQuote = compact(quote);
  if (!document || !node.included || !Number.isInteger(objectiveIndex) || objectiveIndex < 0 ||
      !node.sourceRefIds.some(id => detail.sourceRefs[id]?.status === 'current' && detail.sourceRefs[id].ref.id === ref.id) ||
      !compact(ref.excerpt).includes(normalizedQuote)) return false;
  const record = parseRecord({
    ...input, method, originPlanId: detail.plan.id, originVersionId: detail.version.id, originTopicId: node.nodeId,
    originTopicTitle: node.title.slice(0,240), objectiveIndex, id: crypto.randomUUID(), savedAt: Date.now(),
    source: { documentId: ref.documentId, revision: ref.revision, revisionKind:ref.revisionKind, extractId: ref.extractId ?? null,
      quote: normalizedQuote, localOnly: document.isLocalOnly },
  });
  if (!record) return false;
  return replaceRecords(rows => {
    if (method === 'automatic') {
      // Repeating a supported exercise must not overwrite a manual card or
      // reauthorize use of an automatically saved record that was restricted.
      if (rows.some(existing => sameReasoning(existing,record) &&
        (!existing.method || existing.premises.some(p=>record.premises.some(next=>reasoningIdentity(next)===reasoningIdentity(p)))))) return rows;
      if (rows.length >= MAX_RECORDS) {
        let oldestAutomatic = rows.length - 1;
        while (oldestAutomatic >= 0 && rows[oldestAutomatic].method !== 'automatic') oldestAutomatic--;
        if (oldestAutomatic < 0) return rows;
        rows.splice(oldestAutomatic,1);
      }
      return [record,...rows];
    }
    // Manual edits keep their explicit reuse choice. Do not replace other
    // automatically captured support for the same proposition.
    const match = rows.find(existing=>!existing.method && sameReasoning(existing,record));
    return [{...record,id:match?.id??record.id},...rows.filter(existing=>existing.id!==match?.id)];
  });
}

function sameReasoning(a: ReasoningRecord, b: ReasoningRecord) {
  return a.originPlanId === b.originPlanId && a.originTopicId === b.originTopicId &&
    a.objectiveIndex === b.objectiveIndex && a.claim === b.claim &&
    a.source.documentId === b.source.documentId && a.source.revision === b.source.revision &&
    a.source.revisionKind === b.source.revisionKind && a.source.extractId === b.source.extractId && a.source.quote === b.source.quote;
}

export function authorizedDocument(scope: StudySourceScopeV1 | null | undefined, ref: StudySourceRefV1) {
  if (!scope || !ref.revision || ref.revisionKind === 'unknown') return undefined;
  return scope.resolvedDocuments.find(doc => !doc.isAiExcluded && doc.documentId === ref.documentId &&
    doc.revision === ref.revision && doc.revisionKind === ref.revisionKind &&
    (scope.selected.documentIds.includes(doc.documentId) ||
      !!ref.extractId && doc.extractIds.includes(ref.extractId)));
}

export function matchesReasoningSource(record: ReasoningRecord, ref: StudySourceRefV1) {
  return record.source.documentId === ref.documentId && record.source.revision === ref.revision &&
    record.source.revisionKind === ref.revisionKind && record.source.extractId === (ref.extractId ?? null) && compact(ref.excerpt).includes(record.source.quote);
}

/** Rank pinned matches locally. No embeddings, provider calls, or payloads. */
export function reasoningCandidates(detail: StudyPlanDetail, node: StudyPlanVersionNode, rows: ReasoningRecord[]) {
  if (detail.version.knowledgeAuthority.kind !== 'library') return [];
  const authorizedRefs = new Map<string, [string, StudySourceResolution][]>();
  const seenRefs = new Set<string>();
  for (const topic of detail.version.nodes.filter(topic => topic.included)) {
    for (const id of topic.sourceRefIds) {
      if (seenRefs.has(id)) continue;
      seenRefs.add(id);
      const resolution = detail.sourceRefs[id];
      if (resolution?.status !== 'current' || !authorizedDocument(detail.version.sourceScope, resolution.ref)) continue;
      const key = resolution.ref.documentId, family = authorizedRefs.get(key) ?? [];
      family.push([id,resolution]);
      authorizedRefs.set(key,family);
    }
  }
  const currentDocs = new Set(node.sourceRefIds.map(id => detail.sourceRefs[id]?.ref.documentId));
  const currentTopic = node.nodeId;
  const prerequisites = new Set(detail.version.prerequisites.filter(edge => edge.dependentNodeId === currentTopic &&
    edge.support !== 'unsupported').map(edge => edge.prerequisiteNodeId));
  const preferences = new Map<string,ReasoningCapturePreference>();
  return rows.flatMap(record => {
    const inPlan = record.originPlanId === detail.plan.id;
    if (!inPlan && !record.allowOtherPlans) return [];
    if (!inPlan && record.method === 'automatic') {
      let preference = preferences.get(record.originPlanId);
      if (!preference) { preference = capturePreference(record.originPlanId); preferences.set(record.originPlanId,preference); }
      if (!preference.otherPlans) return [];
    }
    const found = authorizedRefs.get(record.source.documentId)?.find(([,entry]) => matchesReasoningSource(record,entry.ref));
    if (!found) return [];
    const score = (inPlan && (record.originTopicId === currentTopic || prerequisites.has(record.originTopicId)) ? 4 : 0) +
      (currentDocs.has(record.source.documentId) ? 2 : 0) + (inPlan ? 1 : 0);
    return [{ record, refId: found[0], resolution: found[1], score }];
  }).sort((a,b) => b.score-a.score || b.record.savedAt-a.record.savedAt).slice(0,24);
}

export type ReasoningCandidate = ReturnType<typeof reasoningCandidates>[number];


/** Match equal language only; don't merge paraphrases, homonyms or sets of
 * merely co-occurring terms. Preserve original text and evidence on each arc. */
export const reasoningIdentity = (text:string) => compact(text).normalize('NFC');
export function projectReasoningGraph(rows:Pick<ReasoningRecord,'id'|'claim'|'premises'>[]) {
  type GraphNode = {id:string; text:string; evidence:Set<string>; proposition:boolean};
  type GraphEdge = {from:string;to:string;evidence:Set<string>};
  const nodes = new Map<string,GraphNode>(), edges = new Map<string,GraphEdge>();
  const followers = new Map<string,Set<string>>();
  function ensure(value:string, record:string, proposition:boolean) {
    const id=reasoningIdentity(value);
    let node=nodes.get(id);
    if(!node){node={id,text:value,evidence:new Set(),proposition:false};nodes.set(id,node);}
    node.evidence.add(record);node.proposition ||= proposition;return id;
  }
  function connects(start:string,end:string) {
    const stack=[start],visited=new Set<string>();
    while(stack.length){
      const id=stack.pop()!;
      if(id===end)return true;
      if(visited.has(id))continue;
      visited.add(id);
      stack.push(...(followers.get(id)??[]));
    }
    return false;
  }
  for (const row of rows) {
    const to=ensure(row.claim,row.id,true);
    for (const premise of row.premises) {
      const from=reasoningIdentity(premise);
      if(from===to||connects(to,from))continue;
      ensure(premise,row.id,false);
      const key=JSON.stringify([from,to]);
      let edge=edges.get(key);
      if(!edge){edge={from,to,evidence:new Set()};edges.set(key,edge);}
      edge.evidence.add(row.id);
      if(!followers.has(from))followers.set(from,new Set());
      followers.get(from)!.add(to);
    }
  }
  return {nodes:[...nodes.values()],edges:[...edges.values()]};
}
