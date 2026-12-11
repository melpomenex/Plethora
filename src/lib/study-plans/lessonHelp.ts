import type { StudyPlanDetail } from '../../types/learningPaths';
import type { StudySourceResolution } from '../../types/studySource';
import type { AITaskDefinition } from '../ai/tasks/types';
import { tutorTurnTask } from '../ai/tasks/definitions/tutorTask';
import { verifyAssessmentSourceRevisions } from './assessments/generationCoordinator';
import { refreshCurriculumScope } from './generation/curriculumPreflight';
import { hasLessonModelApproval, lessonModelApprovalKey, saveLessonModelApproval, type LessonApprovalScope } from './lessonModelApproval';
import { performStudyAiPreflight, type StudyPreflightResult } from './generation/preflight';

export async function prepareLessonHelp(
  version: StudyPlanDetail['version'],
  sources: Record<string, StudySourceResolution>,
  approval?: { route: StudyPreflightResult['route']; transfer: boolean; cost: boolean; signal?: AbortSignal },
  primaryTask: AITaskDefinition<never, unknown> = tutorTurnTask,
  approvalScope: LessonApprovalScope = 'interactive-lesson-v1',
) {
  const {live, refs} = await verifyLessonHelpSources(version,sources);
  const documentIds = new Set(refs.map((ref) => ref.documentId));
  const request = {
    primaryTask,
    documents: (live?.resolvedDocuments ?? [])
      .filter((doc) => documentIds.has(doc.documentId))
      .map((doc) => ({ id: doc.documentId, isAiExcluded: doc.isAiExcluded, isLocalOnly: doc.isLocalOnly })),
    sourceExcerptCount: refs.length,
    plannedModelSteps: 1,
    routeOverride: approval?.route,
  };
  let prepared = await performStudyAiPreflight({ ...request, inspectOnly: true });
  const key = lessonModelApprovalKey(prepared.preflight,approvalScope);
  let approvalStored = true;
  const remembered = !!key && hasLessonModelApproval(key);
  if (approval || remembered) {
    prepared = await performStudyAiPreflight({
      ...request, routeOverride: prepared.route,
      cloudDisclosureAccepted: remembered || approval?.transfer,
      costConsentAccepted: remembered || approval?.cost,
    });
    if (key && approval?.transfer && (!prepared.preflight.billable || approval.cost) &&
      !approval.signal?.aborted && prepared.preflight.featureAllowed) {
      approvalStored = saveLessonModelApproval(key);
    }
  }
  return {
    ...prepared,
    live, approvalStored,
    excerpts: refs.slice(0, 4).map((ref) => ref.excerpt),
    sourceRefs: refs.slice(0,4),
  };
}

/** Verify the current pins without resolving or calling an AI model. */
export async function verifyLessonHelpSources(
  version: StudyPlanDetail['version'], sources: Record<string, StudySourceResolution>,
) {
  const { knowledgeAuthority, sourceScope } = version;
  const libraryBacked = knowledgeAuthority.kind === 'library';
  if (knowledgeAuthority.kind === 'manual' || (libraryBacked && !sourceScope)) {
    throw new Error('studyPlans.lesson.helpNeedsSources');
  }
  const live = sourceScope && libraryBacked ? await refreshCurriculumScope(sourceScope) : null;
  const refs = live ? await verifyAssessmentSourceRevisions(live, sources) : [];
  if (libraryBacked && refs.length === 0) throw new Error('studyPlans.lesson.helpNeedsSources');
  return {live,refs};
}
