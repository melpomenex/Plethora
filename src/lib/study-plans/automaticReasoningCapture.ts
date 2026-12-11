import type { StudyPlanDetail, StudyPlanVersionNode } from '../../types/learningPaths';
import { verifyLessonHelpSources } from './lessonHelp';
import { authorizedDocument, capturePreference, saveReasoning } from './reasoningMemory';

type Demonstration = {
  verdict:'supported'|'gap'|'unclear';
  sourceId:string|null; quote:string;
  evidence:string; answer:string;
};
const compact=(text:string)=>text.replace(/\s+/gu,' ').trim();

/**
 * Called after a fresh, independently reasoned transfer or practice grade.
 * The proposition is the exact source passage and the sole premise is a short
 * verbatim passage from the demonstrated answer. We never save the full input.
 */
export async function recordDemonstratedReasoning(
  detail:StudyPlanDetail, topic:StudyPlanVersionNode, objectiveIndex:number, demonstration:Demonstration,
) {
  const {verdict,sourceId,quote,answer}=demonstration;
  const premise=compact(demonstration.evidence);
  const proposition=compact(quote);
  if (verdict!=='supported' || detail.version.knowledgeAuthority.kind!=='library' ||
      !capturePreference(detail.plan.id).enabled || !sourceId || !topic.sourceRefIds.includes(sourceId) ||
      premise.length<12 || premise.length>180 || proposition.length<16 || proposition.length>480 ||
      !compact(answer).includes(premise) || premise===proposition) return false;
  const source=detail.sourceRefs[sourceId];
  if(source?.status!=='current')return false;
  try {
    const {refs,live}=await verifyLessonHelpSources(detail.version,{[sourceId]:source});
    const verified=refs.find(ref=>ref.id===sourceId && authorizedDocument(live,ref));
    const preference=capturePreference(detail.plan.id);
    if (!live || !verified || !preference.enabled) return false;
    return saveReasoning(detail,topic,objectiveIndex,verified,live,{
      claim:proposition,premises:[premise],allowOtherPlans:preference.otherPlans,
    },proposition,'automatic');
  } catch {return false;}
}
