import { wrapUntrustedBlock, UNTRUSTED_CONTAINMENT_CLAUSE } from '../containment';
import { runTask } from '../runTask';
import type { AITaskDefinition, AITaskRunOptions } from '../types';
import { GOAL_MAX, GOAL_MATERIAL_MAX, GOAL_REVISION_MAX, parseGoalRoute, restoreCompletedGoalSteps, type GoalRoute } from '../../../study-plans/freeformGoalLesson';
type GoalInput={goal:string;material:string;revision?:string;previous?:GoalRoute;activeStep?:string;completed?:number};
const schema={name:'FreeformGoalRoute',json:'{"title":"route title","steps":[{"title":"step title","depends":[],"explanation":"brief teaching","quote":"exact provided material quote or empty string","prompt":"unanswered application exercise","solution":"reference explanation"}]}'};
export const freeformGoalTask:AITaskDefinition<GoalInput,GoalRoute>={
  id:'study-freeform-goal',taskType:'prompt',requirement:'prompt',modelClass:'full',outputKind:'structured',
  schema,streaming:false,fixedRepairBudget:true,maxOutputTokens:1550,timeoutMs:100_000,
  systemInstruction:[UNTRUSTED_CONTAINMENT_CLAUSE,
    'Build a teaching route from a specific goal: 2–5 concise distinct ordered steps, prefer three. List at most three zero-based prerequisite step indices, earlier steps only; no circular dependencies. Start with foundational reasoning and build to the goal.',
    'For each step provide title (80 chars), concrete teaching explanation (380 chars), unique application problem (260 chars) and concealed reference solution (330 chars). Do not reveal the solution in the problem. Do not provide personalized medical or other professional recommendations.',
    'For pasted material require a literal quote of 16–140 characters in every step supporting its explanation and problem. Don’t use outside knowledge to fill gaps. Without material set quote to an empty string. Return JSON only.'].join('\n'),
  buildInput:input=>({text:[
    wrapUntrustedBlock('learning goal',input.goal.slice(0,GOAL_MAX)),
    ...(input.material?[wrapUntrustedBlock('pasted learning material',input.material.slice(0,GOAL_MATERIAL_MAX))]:[]),
    ...(input.revision?[wrapUntrustedBlock('revision request',input.revision.slice(0,GOAL_REVISION_MAX))]:[]),
    ...(input.completed?[`Keep the first ${input.completed} completed steps. Copy their titles and dependency arrays exactly in order. In their explanation, quote, prompt and solution fields use empty placeholders; Plethora restores the original completed steps. Include at least one new or revised unfinished step.`]:[]),
    ...(input.activeStep?[wrapUntrustedBlock('current active step title',input.activeStep.slice(0,80))]:[]),
    ...(input.previous?[wrapUntrustedBlock('previous route titles and dependencies',JSON.stringify(input.previous.steps.map(step=>[step.title,step.depends])))]:[]),
  ].join('\n')}),
  validate:(raw,input)=>{const value=parseGoalRoute(restoreCompletedGoalSteps(raw,input.previous,input.completed??0),input.material);return value?{ok:true,value}:{ok:false,errors:['Invalid route order, practice, or source quotes']};}
};
export function runFreeformGoal(input:GoalInput,options:AITaskRunOptions){return runTask(freeformGoalTask,input,options);}
