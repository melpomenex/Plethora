import { UNTRUSTED_CONTAINMENT_CLAUSE, wrapUntrustedBlock } from '../containment';
import type { AITaskDefinition } from '../types';
import { compactRecall, isUncuedFreshRecall, parseRecallQuestion, PRACTICE_ANSWER_LIMIT, recallText, type RecallQuestion } from '../../../study-plans/delayedPractice';

export type RecallInput = { topic:string; objective:string; excerpts:string[]; modelOnly:boolean; variation:number; cueTerms:string[]; seenPrompts:string[] };
type GeneratedRecall = RecallQuestion | { insufficient:true };
const recallSchema = {name:'DelayedRecall',json:JSON.stringify({prompt:'standalone problem',expected:'private answer criteria',sourceIndex:0,quote:'literal supporting quote'})};
export const delayedRecallTask:AITaskDefinition<RecallInput,GeneratedRecall> = {
  id:'study-delayed-recall',taskType:'prompt',modelClass:'full',requirement:'prompt',outputKind:'structured',
  schema:recallSchema,streaming:false,maxOutputTokens:950,timeoutMs:75000,fixedRepairBudget:true,
  systemInstruction:[UNTRUSTED_CONTAINMENT_CLAUSE,
    'Write one brief, standalone, open-answer practice problem in the learner’s language. Present a concrete situation in which the target idea is useful. Do not name the target idea, topic, governing rule, or method in the visible problem; do not give options, a hint, or any answer. Ask for a prediction or decision and a reason.',
    'The visible prompt is the real-life scene itself, not a request to describe a situation or demonstrate a named idea. Bad: Use the Pythagorean theorem to solve this. Good: A ladder sits 3 m from a wall and reaches 4 m up. How long is it, and how do you know?',
    'Put only the necessary observable criteria for a good answer in expected. For source-backed review copy a short exact quote that supports those criteria from the numbered excerpts. Return {"insufficient":true} if you cannot ground it. For model-only input use sourceIndex -1 and quote "". Avoid medical advice.',
  ].join('\n'),
  buildInput:input=>({text:[
    input.modelOnly?'Model-only, unverified authority.':'Source-backed authority only.',
    'Scenario seed: '+input.variation,
    wrapUntrustedBlock('private target for examiner only',input.topic.slice(0,180)),
    wrapUntrustedBlock('objective',input.objective.slice(0,240)),
    ...input.excerpts.map((value,i)=>wrapUntrustedBlock('excerpt-'+i,value)),
  ].join('\n')}),
  validate:(raw,input)=>{
    if(raw&&typeof raw==='object'&&'insufficient' in raw&&raw.insufficient===true)return {ok:true,value:{insufficient:true}};
    const parsed=parseRecallQuestion(raw);
    if(!parsed)return {ok:false,errors:['Invalid open-answer recall exercise']};
    // The local history and cue terms are inputs to validation only. Keep
    // them out of the model prompt, including the correction.
    if(!isUncuedFreshRecall(parsed,input.cueTerms,input.seenPrompts))
      return {ok:false,errors:['Rewrite the visible problem as a new concrete scenario. Remove all names of the target idea and do not repeat a previous question.']};
    const source=input.excerpts[parsed.sourceIndex];
    const normalized=(value:string)=>value.replace(/\s+/g,' ').trim();
    if(input.modelOnly ? parsed.sourceIndex!==-1 : !source || !normalized(source).includes(normalized(parsed.quote)))
      return {ok:false,errors:['Use a short literal quote from the given excerpt index, or sourceIndex -1 only for model-only mode.']};
    return {ok:true,value:parsed};
  },
};

export type RecallGradeInput = { topic:string; question:RecallQuestion; answer:string; modelOnly:boolean };
export type RecallGrade = { verdict:'supported'|'gap'|'unclear'; reasoningQuote:string; feedback:string };
/** Number the learner's text locally. A small model selects a real part rather
 * than being trusted to reproduce text from the correct speaker verbatim. */
export function learnerAnswerParts(answer:string):string[] {
  return answer.slice(0,PRACTICE_ANSWER_LIMIT).split(/(?<=[.!?])\s+|(?<=[。！？])|\n+/u)
    .map(part=>part.trim()).filter(part=>!!compactRecall(part)).slice(0,8);
}

export function parseRecallGrade(raw:unknown,answer:string):RecallGrade|null {
  if(!raw || typeof raw!=='object')return null;
  const r=raw as Record<string,unknown>, verdict=r.verdict;
  const index=typeof r.evidenceIndex==='number'?r.evidenceIndex:
    typeof r.evidenceIndex==='string'&&/^[0-7]$/.test(r.evidenceIndex)?Number(r.evidenceIndex):-1;
  const feedback=recallText(r.feedback,450);
  const parts=learnerAnswerParts(answer);
  const reasoningQuote=Number.isInteger(index)&&index>=0?parts[index]:undefined;
  if((verdict!=='supported'&&verdict!=='gap'&&verdict!=='unclear')||!feedback||!reasoningQuote)return null;
  return {verdict,reasoningQuote,feedback};
}
export const delayedRecallGradeTask:AITaskDefinition<RecallGradeInput,RecallGrade> = {
  id:'study-delayed-recall-grade',taskType:'prompt',modelClass:'full',requirement:'prompt',outputKind:'structured',
  schema:{name:'DelayedRecallGrade',json:'{"verdict":"supported | gap | unclear","evidenceIndex":0,"feedback":"specific short teaching feedback"}'},
  streaming:false,maxOutputTokens:750,timeoutMs:55000,fixedRepairBudget:true,
  systemInstruction:[UNTRUSTED_CONTAINMENT_CLAUSE,
    'Evaluate the submitted application of this idea, not the learner. Give supported only when the answer independently applies the principle and the conclusion fits the problem. Paraphrases without reasoning are unclear. Accept equivalent ways of expressing a correct principle. A substantive error is a gap. Set evidenceIndex to the zero-based index of a numbered part of the learner answer that supports your verdict. It must be a number, not a quote. If there is only one answer part, use 0. Explain the reason briefly. For library-backed review do not go beyond its evidence. Do not grade or provide medical advice.',
  ].join('\n'),
  buildInput:input=>({text:[
    input.modelOnly?'Model-only, unverified authority.':'Source-backed authority only.',
    wrapUntrustedBlock('idea',input.topic.slice(0,180)),
    wrapUntrustedBlock('problem',input.question.prompt),
    wrapUntrustedBlock('answer criteria',input.question.expected),
    wrapUntrustedBlock('verified quote',input.question.quote),
    ...learnerAnswerParts(input.answer).map((part,index)=>wrapUntrustedBlock('learner-answer-'+index,part)),
  ].join('\n')}),
  validate:(raw,input)=>{
    const parsed=parseRecallGrade(raw,input.answer);
    return parsed?{ok:true,value:parsed}:{ok:false,errors:['Set evidenceIndex to a valid numbered learner-answer part']};
  },
};
