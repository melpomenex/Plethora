export const GOAL_MAX = 220;
export const GOAL_MATERIAL_MAX = 2400;
export const GOAL_REVISION_MAX = 380;
export const GOAL_ANSWER_MAX = 1200;
export type GoalStep = {
  title: string; depends: number[]; explanation: string; quote: string;
  prompt: string; solution: string;
};
export type GoalRoute = { title: string; steps: GoalStep[] };
export type GoalSession = {
  goal: string; material: string; route: GoalRoute; step: number;
  answer: string; revealed: boolean; completedWork: string[];
};
const obj=(x: unknown): x is Record<string,unknown>=>!!x && typeof x==='object' && !Array.isArray(x);
const plain=(x:unknown,n:number)=>typeof x==='string'&&x.length<=n&&!/[<>]/u.test(x)?x.trim():'';
const compact=(x:string)=>x.replace(/\s+/gu,' ').trim();
const normalized=(x:string)=>compact(x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' '));

export function parseGoalRoute(raw:unknown, material:string):GoalRoute|null {
  if(!obj(raw)||!Array.isArray(raw.steps)||raw.steps.length<2||raw.steps.length>5)return null;
  const title=plain(raw.title,100);
  if(!title)return null;
  const titles=new Set<string>(),prompts=new Set<string>();
  const steps:GoalStep[]=[];
  for(const [index,rawStep] of raw.steps.entries()){
    if(!obj(rawStep)||!Array.isArray(rawStep.depends))return null;
    const {depends}=rawStep;
    if(depends.length>3||new Set(depends).size!==depends.length||depends.some(j=>typeof j!=='number'||!Number.isInteger(j)||j<0||j>=index))return null;
    const stepTitle=plain(rawStep.title,80),explanation=plain(rawStep.explanation,380);
    const prompt=plain(rawStep.prompt,260),solution=plain(rawStep.solution,330);
    const quote=typeof rawStep.quote==='string'&&rawStep.quote.length<=140?rawStep.quote.trim():null;
    if(!stepTitle||!explanation||!prompt||!solution||quote===null||titles.has(normalized(stepTitle))||
      !normalized(prompt)||prompts.has(normalized(prompt))||normalized(prompt)===normalized(solution)||
      (material.trim()?compact(quote).length<16||!compact(material).includes(compact(quote)):quote!==''))return null;
    titles.add(normalized(stepTitle));prompts.add(normalized(prompt));
    steps.push({title:stepTitle,depends,explanation,prompt,solution,quote});
  }
  return {title,steps};
}

/** Accept a revision only when its named completed prefix can be preserved. */
export function restoreCompletedGoalSteps(raw:unknown, previous:GoalRoute|undefined, completed:number):unknown {
  if(!completed || !previous)return raw;
  if(!obj(raw)||!Array.isArray(raw.steps)||raw.steps.length<=completed||completed>previous.steps.length)return null;
  const steps=raw.steps.slice();
  for(let index=0;index<completed;index++){
    const proposed=steps[index],prior=previous.steps[index];
    if(!obj(proposed)||proposed.title!==prior.title||JSON.stringify(proposed.depends)!==JSON.stringify(prior.depends))return null;
    steps[index]=prior;
  }
  return {...raw,steps};
}

const stepKey=(step:GoalStep)=>JSON.stringify([step.title,step.depends,step.explanation,step.quote,step.prompt,step.solution]);

export function reviseGoalSession(current:GoalSession|null, goal:string, material:string, route:GoalRoute):GoalSession {
  let step=0,answer='',revealed=false;
  if(current?.goal===goal&&current.material===material) {
    for(;step<current.step&&step<route.steps.length;step++){
      if(stepKey(current.route.steps[step])!==stepKey(route.steps[step]))break;
    }
    if(step===current.step&&route.steps[step]&&stepKey(current.route.steps[step])===stepKey(route.steps[step])){
      answer=current.answer;revealed=current.revealed;
    }
  }
  return {goal,material,route,step,answer,revealed,completedWork:current?.completedWork.slice(0,step)??[]};
}

const storageKey=(scope:string)=>'plethora.goal-teaching.v1:'+scope;
export function readGoalSession(scope:string):GoalSession|null {
  try {
    const row:unknown=JSON.parse(localStorage.getItem(storageKey(scope))??'null');
    if(!obj(row)||typeof row.goal!=='string'||row.goal.length>GOAL_MAX||!row.goal.trim()||
      typeof row.material!=='string'||row.material.length>GOAL_MATERIAL_MAX||typeof row.answer!=='string'||
      row.answer.length>GOAL_ANSWER_MAX||typeof row.step!=='number'||!Number.isInteger(row.step)||row.step<0)return null;
    const route=parseGoalRoute(row.route,row.material);
    if(!route||row.step>route.steps.length)return null;
    return {goal:row.goal,material:row.material,route,step:row.step,answer:row.answer,revealed:row.revealed===true&&!!row.answer.trim(),
      completedWork:Array.isArray(row.completedWork)?row.completedWork.slice(0,row.step).map(value=>
        typeof value==='string'?value.slice(0,GOAL_ANSWER_MAX):''):[]};
  }catch{return null;}
}
export function saveGoalSession(scope:string, session:GoalSession|null):boolean {
  try {
    if(session)localStorage.setItem(storageKey(scope),JSON.stringify(session));
    else localStorage.removeItem(storageKey(scope));
    return true;
  }catch{return false;}
}
