import { beforeEach, describe, expect, it } from 'vitest';
import { freeformGoalTask } from '../../ai/tasks/definitions/freeformGoalTask';
import {parseGoalRoute,readGoalSession,restoreCompletedGoalSteps,reviseGoalSession,saveGoalSession} from '../freeformGoalLesson';
const quote='A free-body diagram shows forces on a single isolated object.';
const base={title:'Learning force diagrams',steps:[
  {title:'Choose an object',depends:[],explanation:'Isolate one object.',quote,prompt:'Which object would you isolate on a moving ramp?',solution:'Choose the moving block.'},
  {title:'Choose forces',depends:[0],explanation:'Identify only external forces.',quote,prompt:'Which force points into the ground?',solution:'Weight points toward Earth.'}
]};
describe('free-form teaching session',()=>{
  beforeEach(()=>localStorage.clear());
  it('rejects non-DAG routes, duplicate prompts and fabricated quote source references',()=>{
    expect(parseGoalRoute(base,quote)).toEqual(base);
    expect(parseGoalRoute({...base,steps:[{...base.steps[0],depends:[1]},base.steps[1]]},quote)).toBeNull();
    expect(parseGoalRoute({...base,steps:[base.steps[0],{...base.steps[1],prompt:base.steps[0].prompt}]},quote)).toBeNull();
    expect(parseGoalRoute(base,'Different text without that passage.')).toBeNull();
    expect(parseGoalRoute(base,'')).toBeNull();
    expect(parseGoalRoute({title:base.title,steps:base.steps.map(s=>({...s,quote:''}))},'')).not.toBeNull();
  });
  it('restores a locked completed prefix or rejects a revision which would reorder it',()=>{
    const refreshed={...base,steps:[{...base.steps[0],quote:'',explanation:'',prompt:'',solution:''},{...base.steps[1],title:'Resolve force components'}]};
    const recovered=parseGoalRoute(restoreCompletedGoalSteps(refreshed,base,1),quote)!;
    expect(recovered.steps[0]).toEqual(base.steps[0]);
    expect(restoreCompletedGoalSteps({...base,steps:[base.steps[1],base.steps[0]]},base,1)).toBeNull();
    const previous={...reviseGoalSession(null,'Draw forces',quote,base),step:1,answer:'old draft',revealed:false,completedWork:['Completed answer']};
    expect(reviseGoalSession(previous,'Draw forces',quote,recovered)).toMatchObject({step:1,answer:'',completedWork:['Completed answer']});
    expect(reviseGoalSession(previous,'Draw forces',quote,base)).toEqual(previous);
  });
  it('keeps revealed solutions gated behind actual saved work and resumes locally',()=>{
    const first=reviseGoalSession(null,'Draw forces',quote,base);
    expect(saveGoalSession('fixture',{...first,revealed:true})).toBe(true);
    expect(readGoalSession('fixture')?.revealed).toBe(false);
    expect(saveGoalSession('fixture',{...first,answer:'Identify the book',revealed:true})).toBe(true);
    expect(readGoalSession('fixture')).toMatchObject({answer:'Identify the book',revealed:true});
    expect(saveGoalSession('fixture',null)).toBe(true);
    expect(readGoalSession('fixture')).toBeNull();
  });
  it('does not send previous answers, explanations or solutions on a revision',()=>{
    const payload=freeformGoalTask.buildInput({goal:'Draw forces',material:quote,revision:'Simplify the next step',previous:base,
      activeStep:base.steps[1].title,completed:1}).text;
    expect(payload).toContain(base.steps[1].title);
    expect(payload).toContain('Keep the first 1 completed steps');
    expect(payload).not.toContain(base.steps[0].solution);
    expect(payload).not.toContain(base.steps[0].explanation);
    expect(payload).not.toContain(base.steps[0].prompt);
  });
});
