import { getDocumentPrivacy } from '../documentPrivacy';
import { passageReasoningTask } from '../ai/tasks/definitions/passageReasoningTask';
import { visualLessonTask } from '../ai/tasks/definitions/visualLessonTask';
import { performStudyAiPreflight, type StudyPreflightResult } from './generation/preflight';
import { prepareLessonHelp } from './lessonHelp';
import {
  matchesPassagePracticeApproval, passagePracticeApprovalFingerprint,
  matchesPassageReasoningApproval, savePassageReasoningApproval,
  PASSAGE_PRACTICE_EXCERPT_LIMIT, savePassagePracticeApproval,
} from './passagePracticeApproval';

export type VisualApproval={
  route:StudyPreflightResult['route']; transfer:boolean; cost:boolean; signal?:AbortSignal;
  passage?: { disclosed: StudyPreflightResult; remember: boolean; signal: AbortSignal };
};
export type VisualSourcePreparation=StudyPreflightResult & {excerpts:string[]};
export type ReasoningApproval = { disclosed: VisualSourcePreparation; transfer: boolean; cost: boolean; remember: boolean; signal: AbortSignal };
export type PreparePassageReasoning = (approval?: ReasoningApproval) => Promise<VisualSourcePreparation>;
export type PrepareVisualSource = ((approval?:VisualApproval)=>Promise<VisualSourcePreparation>) & {
  prepareReasoning?: PreparePassageReasoning;
};

function reasoningRouteIdentity({preflight,route}:StudyPreflightResult): string {
  const provider = route.provider as { baseUrl?: string | null };
  const policy = route.provider.getRequestPolicy?.();
  return JSON.stringify([
    preflight.providerId, preflight.model, provider.baseUrl ?? null,
    preflight.generationDestination, preflight.billable, preflight.maximumModelCalls,
    preflight.modelClass, preflight.reasoningFallback, policy?.configuredContextTokens, policy?.maxOutputTokens,
  ]);
}

export function prepareReaderVisual(documentId:string,passage:string):PrepareVisualSource {
  const prepare: PrepareVisualSource = async approval=>{
    const excerpt = passage.trim().slice(0, PASSAGE_PRACTICE_EXCERPT_LIMIT);
    if (!documentId || !excerpt) throw new Error('Select a passage from an open document first.');
    const liveDocument = async () => ({id: documentId, ...await getDocumentPrivacy(documentId)});
    const request = {primaryTask: visualLessonTask, sourceExcerptCount: 1, plannedModelSteps: 1};
    // Resolve the current model, never a previously stored destination. Inspection
    // still enforces all the document and local-only privacy rules.
    const inspected = await performStudyAiPreflight({
      ...request, documents: [await liveDocument()], inspectOnly: true,
    });
    const inspectedResult = {...inspected, excerpts: [excerpt]};
    const fingerprint = passagePracticeApprovalFingerprint(inspected);
    const explicit = approval?.passage;
    const approvedFingerprint = explicit && passagePracticeApprovalFingerprint(explicit.disclosed);
    const sameRoute = explicit && (fingerprint
      ? approvedFingerprint === fingerprint
      : !approvedFingerprint && explicit.disclosed.route.provider === inspected.route.provider &&
        explicit.disclosed.preflight.sendsSourceOffDevice === inspected.preflight.sendsSourceOffDevice &&
        explicit.disclosed.preflight.billable === inspected.preflight.billable &&
        explicit.disclosed.preflight.maximumModelCalls === inspected.preflight.maximumModelCalls);
    if (inspected.preflight.featureAllowed) return inspectedResult;
    if (explicit && !sameRoute) return inspectedResult;
    const remembered = !!fingerprint && matchesPassagePracticeApproval(fingerprint);
    if (!remembered && !sameRoute) return inspectedResult;

    // Pass the live document restrictions a second time, then execute only on
    // the freshly disclosed, pinned route. Fingerprints never bypass preflight.
    const authorized = await performStudyAiPreflight({
      ...request, documents: [await liveDocument()], routeOverride: inspected.route,
      cloudDisclosureAccepted: remembered || (approval?.transfer ?? false),
      costConsentAccepted: remembered || (approval?.cost ?? false),
    });
    if (explicit?.remember && !explicit.signal.aborted && fingerprint && sameRoute && authorized.preflight.featureAllowed) {
      savePassagePracticeApproval(fingerprint);
    }
    return {...authorized, excerpts: [excerpt]};
  };
  prepare.prepareReasoning = async approval => {
    const excerpt = passage.trim().slice(0, PASSAGE_PRACTICE_EXCERPT_LIMIT);
    if (!documentId || !excerpt) throw new Error('Select a passage from an open document first.');
    const liveDocument = async () => ({id: documentId, ...await getDocumentPrivacy(documentId)});
    const request = {primaryTask: passageReasoningTask, sourceExcerptCount: 1, plannedModelSteps: 1};
    const inspected = await performStudyAiPreflight({
      ...request, documents: [await liveDocument()], inspectOnly: true,
    });
    const asReasoning = (result: StudyPreflightResult, forceDisclosure = false): VisualSourcePreparation => ({
      ...result,
      excerpts: [excerpt],
      preflight: {
        ...result.preflight,
        sendsAnswersOffDevice: result.preflight.sendsSourceOffDevice,
        featureAllowed: !forceDisclosure && result.preflight.featureAllowed,
      },
    });
    const fingerprint = passagePracticeApprovalFingerprint(inspected, true);
    const remembered = !!fingerprint && matchesPassageReasoningApproval(fingerprint);
    if (!approval && !remembered) return asReasoning(inspected);
    if (approval && reasoningRouteIdentity(approval.disclosed) !== reasoningRouteIdentity(inspected)) {
      return asReasoning(inspected, true);
    }
    // No remembered passage approval: the learner's answer has a different scope.
    const authorized = await performStudyAiPreflight({
      ...request, documents: [await liveDocument()], routeOverride: inspected.route,
      cloudDisclosureAccepted: remembered || !!approval?.transfer,
      costConsentAccepted: remembered || !!approval?.cost,
    });
    if (approval?.remember && !approval.signal.aborted && fingerprint && authorized.preflight.featureAllowed) {
      savePassageReasoningApproval(fingerprint);
    }
    return asReasoning(authorized);
  };
  return prepare;
}
export function preparePlanVisual(
  version: Parameters<typeof prepareLessonHelp>[0],
  sources: Parameters<typeof prepareLessonHelp>[1]
):PrepareVisualSource {
  return approval=>prepareLessonHelp(version,sources,approval,visualLessonTask);
}
