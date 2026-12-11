import type { StudyPlanDetail, StudyPlanVersionNode } from '../../types/learningPaths';
import { reasoningBridgeTask, type ReasoningBridgeInput } from '../ai/tasks/definitions/reasoningBridgeTask';
import { performStudyAiPreflight, validatePreflightUnchanged, type StudyPreflightResult } from './generation/preflight';
import { verifyLessonHelpSources } from './lessonHelp';
import { authorizedDocument, matchesReasoningSource, readReasoningRecords, reasoningCandidates } from './reasoningMemory';

type SourcePlan = Awaited<ReturnType<typeof verifyLessonHelpSources>>;
const snapshot = (plan: SourcePlan) => JSON.stringify(plan.refs.map(ref => [
  ref.id,ref.documentId,ref.revision,ref.extractId,ref.excerptSha256,
  plan.live?.resolvedDocuments.find(doc=>doc.documentId===ref.documentId)?.isLocalOnly,
  plan.live?.resolvedDocuments.find(doc=>doc.documentId===ref.documentId)?.isAiExcluded,
]));

async function inputs(detail: StudyPlanDetail, node: StudyPlanVersionNode, objectiveIndex: number, recordId: string) {
  const candidate = reasoningCandidates(detail,node,readReasoningRecords()).find(row => row.record.id === recordId);
  if (!candidate) throw new Error('study_generation.error.source_changed');
  const target = node.sourceRefIds.flatMap(id => {
    const resolution = detail.sourceRefs[id];
    return resolution?.status === 'current' && resolution.ref.excerpt.trim().length >= 16 &&
      authorizedDocument(detail.version.sourceScope,resolution.ref) ? [[id, resolution] as const] : [];
  })[0];
  if (!target) throw new Error('studyPlans.lesson.helpNeedsSources');
  const sources = { [candidate.refId]: candidate.resolution, [target[0]]: target[1] };
  const verified = await verifyLessonHelpSources(detail.version,sources);
  const docFor = (id: string) => {
    const ref = verified.refs.find(row => row.id === id);
    const doc = ref && authorizedDocument(verified.live,ref);
    if (!ref || !doc) throw new Error('study_generation.error.source_changed');
    return { ref,doc };
  };
  const prior = docFor(candidate.refId), current = docFor(target[0]);
  if (!matchesReasoningSource(candidate.record, prior.ref)) throw new Error('study_generation.error.source_changed');
  const payload: ReasoningBridgeInput = {
    claim:candidate.record.claim, premises:candidate.record.premises, priorQuote:candidate.record.source.quote,
    topic:node.title.slice(0,180), objective:node.learningObjectives[objectiveIndex]?.slice(0,260) ?? '',
    currentPassage:current.ref.excerpt.slice(0,1200),
  };
  const privacy = [
    { id:prior.doc.documentId, isAiExcluded:prior.doc.isAiExcluded, isLocalOnly:prior.doc.isLocalOnly || candidate.record.source.localOnly },
    { id:current.doc.documentId, isAiExcluded:current.doc.isAiExcluded, isLocalOnly:current.doc.isLocalOnly },
  ];
  const token = JSON.stringify([detail.plan.id,detail.version.id,node.nodeId,objectiveIndex,recordId,payload,snapshot(verified),privacy]);
  return { payload, privacy, token, recordId };
}

export type PreparedReasoningBridge = { payload: ReasoningBridgeInput; token: string; recordId: string } & StudyPreflightResult;

/** No ordinary tutor approval, remembered or otherwise, authorizes this payload. */
export async function prepareReasoningBridge(detail: StudyPlanDetail, node: StudyPlanVersionNode, objectiveIndex: number,
  recordId: string, authorization?: { prepared:PreparedReasoningBridge; transfer:boolean; cost:boolean },
): Promise<PreparedReasoningBridge> {
  const first = await inputs(detail,node,objectiveIndex,recordId);
  const request = {
    primaryTask:reasoningBridgeTask, documents:first.privacy,
    sourceExcerptCount:2, plannedModelSteps:1,
  };
  const inspected = await performStudyAiPreflight({ ...request, inspectOnly:true });
  if (!authorization) return { ...inspected, token:first.token, payload:first.payload, recordId };
  validatePreflightUnchanged(authorization.prepared.preflight,inspected.route);
  if (authorization.prepared.recordId !== first.recordId || authorization.prepared.token !== first.token) {
    throw new Error('study_generation.error.source_changed');
  }
  // Do not consume a prepared route with a different destination or pricing policy.
  const old = authorization.prepared.preflight, live = inspected.preflight;
  if (old.billable !== live.billable || old.sendsSourceOffDevice !== live.sendsSourceOffDevice ||
      old.maximumModelCalls !== live.maximumModelCalls ||
      JSON.stringify(old.generationDestination) !== JSON.stringify(live.generationDestination)) {
    throw new Error('study_generation.error.provider_changed_on_resume');
  }
  const prepared = await performStudyAiPreflight({
    ...request, routeOverride:inspected.route, cloudDisclosureAccepted:authorization.transfer, costConsentAccepted:authorization.cost,
  });
  return { ...prepared, token:first.token, payload:first.payload, recordId };
}
