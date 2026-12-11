import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AssistantResponseContent } from '../../../common/AssistantResponseContent';
import { AssistantAnswerStreamFilter } from '../../../../lib/ai/assistant/answerStreamFilter';
import { splitInlineVisuals } from '../../../../lib/ai/assistant/inlineVisuals';
import { parseVisualExercise, hasExactVisualSource, runVisualLesson, type VisualExercise } from '../../../../lib/ai/tasks/definitions/visualLessonTask';
import type { VisualSourcePreparation } from '../../../../lib/study-plans/visualLessonSource';
import { SourceVisualLesson } from '../SourceVisualLesson';

vi.mock('../../../../lib/ai/tasks/definitions/visualLessonTask',async importOriginal=>({
 ...await importOriginal<typeof import('../../../../lib/ai/tasks/definitions/visualLessonTask')>(),runVisualLesson:vi.fn()
}));
const fence='\x60\x60\x60';
const opening=fence+'plethora-visual\n';
const graph={kind:'graph',labels:['Source','Target'],edges:[[0,1]]};
const fake:VisualExercise={
 title:'Choosing a compiler step',sourceIndex:0,quote:'Compilation can translate source into machine code.',
 question:{prompt:'Which step produces machine code?',options:['Compilation','Reading','Saving'],correct:0,feedback:'Compilation translates the program.'},
 transfer:{prompt:'Your editor saved text without translating it. What remains?',options:['Nothing','Compile','Delete'],correct:1,feedback:'The program still needs translation.'},
 hints:[{text:'Consider the role of the translator.'},{text:'Follow the arrow from source.',visual:{kind:'sequence',labels:['Source','Translate']}}],
 visual:{kind:'sequence',labels:['Source','Tool']}
};
const source = {excerpts:[fake.quote],preflight:{featureAllowed:true},route:{provider:{id:'local'}}} as VisualSourcePreparation;
describe('inline drawings',()=>{
 it('renders bounded inline content in the shared assistant answer with surrounding prose',()=>{
   render(<AssistantResponseContent content={`Before.\n${opening}${JSON.stringify(graph)}\n${fence}\nAfter with citation [1].`}/>);
   expect(screen.getByRole('img',{name:'Directed relationship diagram'})).toBeInTheDocument();
   expect(screen.getByText('Before.')).toBeVisible();
   expect(screen.getByText('After with citation [1].')).toBeVisible();
 });
 it.each([fence, fence+'json', ''])('draws the reported compiler layers with a standalone tag after %s', wrapper=>{
   const payload={kind:'graph',labels:['Machine Language','Virtual Computer','OS & Language Implementation','User Program'],edges:[[0,1],[1,2],[2,3]]};
   const raw=[...(wrapper?[wrapper]:[]),'plethora-visual',JSON.stringify(payload,null,2),...(wrapper?[fence]:[]),'','The diagram reflects the passage’s layered view.'].join('\n');
   const filter=new AssistantAnswerStreamFilter([]);
   filter.push(raw.slice(0,raw.indexOf('Machine Language')));
   const finished=filter.finish(raw);
   render(<AssistantResponseContent content={finished}/>);
   expect(screen.getByRole('img',{name:'Directed relationship diagram'})).toBeVisible();
   expect(within(screen.getByRole('img',{name:'Directed relationship diagram'})).getByText('Machine Language',{exact:true})).toBeInTheDocument();
   expect(screen.getByText('The diagram reflects the passage’s layered view.')).toBeVisible();
   expect(screen.queryByText(/plethora-visual/)).not.toBeInTheDocument();
 });
 it('keeps prose after a bare object even when a label contains literal braces',()=>{
   const block='plethora-visual\n'+JSON.stringify({kind:'sequence',labels:['{source}', '} result']})+'\nCitations [1].';
   expect(splitInlineVisuals(block)).toEqual([{type:'visual',visual:{kind:'sequence',labels:['{source}', '} result']},partial:false},{type:'text',content:'\nCitations [1].'}]);
 });
 it('does not execute or show a malformed or unclosed visual and limits valid visuals',()=>{
   const parts=splitInlineVisuals(`Lead\n${opening}{"kind":"graph","labels":["<script>","B"],"edges":[[0,1]]}\n${fence}\nTail\n${opening}{`);
   expect(parts).toEqual([{type:'text',content:'Lead\n'},{type:'visual',visual:undefined,partial:false},{type:'text',content:'Tail\n'},{type:'visual',visual:undefined,partial:true}]);
   expect(splitInlineVisuals(Array(3).fill(`${opening}${JSON.stringify(graph)}\n${fence}\n`).join(''))).toHaveLength(2);
 });
 it('leaves ordinary fenced snippets alone',()=>{
   expect(splitInlineVisuals(`${fence}text\n${opening}example\n${fence}`)).toEqual([{type:'text',content:`${fence}text\n${opening}example\n${fence}`}]);
 });
});
describe('source-generated lesson',()=>{
 it('rejects a fabricated quote, repeated question or invalid answer key',()=>{
  expect(hasExactVisualSource(fake,['Made up source.'])).toBe(false);
  expect(hasExactVisualSource(fake,[fake.quote.replace(' source ','\nsource ')])).toBe(true);
  expect(parseVisualExercise({...fake,transfer:fake.question})).toBeNull();
  expect(parseVisualExercise({...fake,question:{...fake.question,correct:3}})).toBeNull();
 });
 it('uses the supplied source, reveals a hint and checks a novel follow-up locally',async()=>{
  vi.mocked(runVisualLesson).mockResolvedValue({output:fake} as Awaited<ReturnType<typeof runVisualLesson>>);
  render(<SourceVisualLesson topic="Compiler" prepare={vi.fn().mockResolvedValue(source)} onBack={()=>{}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Generate visual lesson'}));
  expect(await screen.findByRole('heading',{name:fake.question.prompt})).toBeVisible();
  fireEvent.click(screen.getByRole('radio',{name:'Reading'}));
  fireEvent.click(screen.getByRole('button',{name:'Check answer'}));
  expect(screen.getByRole('status')).toHaveTextContent('Not quite');
  fireEvent.click(screen.getByRole('button',{name:'Get a hint'}));
  expect(screen.getByText(/role of the translator/)).toBeVisible();
  fireEvent.click(screen.getByRole('radio',{name:'Compilation'}));
  fireEvent.click(screen.getByRole('button',{name:'Check answer'}));
  fireEvent.click(screen.getByRole('button',{name:/try a new problem/i}));
  expect(screen.queryByRole('button',{name:'Get a hint'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio',{name:'Compile'}));
  fireEvent.click(screen.getByRole('button',{name:'Check answer'}));
  expect(screen.getByRole('status')).toHaveTextContent('Lesson complete');
  expect(runVisualLesson).toHaveBeenCalledWith({topic:'Compiler',excerpts:[fake.quote]},expect.objectContaining({provider:{id:'local'}}));
 });
 it('does not call the provider without preflight authorization',async()=>{
  vi.mocked(runVisualLesson).mockClear();
  render(<SourceVisualLesson topic="Compiler" prepare={vi.fn().mockRejectedValue(new Error('Off-device transfer denied'))} onBack={()=>{}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Generate visual lesson'}));
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(runVisualLesson).not.toHaveBeenCalled();
 });
});

describe('contextual diagram practice',()=>{
 const angle={kind:'incline',angle:30,forces:'none'} as const;
 const context={objective:'Distinguish gravity from acceleration along a surface',visual:angle,style:'guided'};
 const physics:VisualExercise={
   ...fake,title:'Accelerating on a ramp',quote:'On a smooth ramp the block accelerates along the slope.',
   question:{prompt:'Which way does the block on this diagram accelerate?',options:['Straight down','Down the ramp','Up the ramp'],correct:1,feedback:'Only the along-slope component accelerates the block.',choiceFeedback:['The ramp prevents motion through the surface.','Correct.','Consider the component of gravity along the slope.']},
 };
 const prepare=()=>Promise.resolve({...source,excerpts:[physics.quote]});
 it('uses the existing diagram and gives choice-specific feedback without showing the answer',async()=>{
   vi.mocked(runVisualLesson).mockResolvedValue({output:physics} as Awaited<ReturnType<typeof runVisualLesson>>);
   render(<SourceVisualLesson topic="Forces" context={context} prepare={prepare} onBack={()=>{}}/>);
   fireEvent.click(screen.getByRole('button',{name:'Generate visual lesson'}));
   const exercise=await screen.findByRole('region',{name:'Visual exercise'});
   expect(within(exercise).getByRole('img',{name:'Ramp at 30 degrees rising to the right'})).toBeVisible();
   fireEvent.click(within(exercise).getByRole('radio',{name:'Straight down'}));
   fireEvent.click(within(exercise).getByRole('button',{name:'Check answer'}));
   expect(within(exercise).getByRole('status')).toHaveTextContent('The ramp prevents motion through the surface.');
   expect(within(exercise).getByRole('status')).not.toHaveTextContent(physics.question.feedback);
   expect(runVisualLesson).toHaveBeenCalledWith({topic:'Forces',excerpts:[physics.quote],context},expect.anything());
 });
 it('never treats model-only output as verified source evidence',async()=>{
   const unverified={...physics,sourceIndex:-1,quote:''};
   expect(parseVisualExercise(unverified)).not.toBeNull();
   expect(hasExactVisualSource(unverified,[physics.quote])).toBe(false);
   vi.mocked(runVisualLesson).mockResolvedValue({output:unverified} as Awaited<ReturnType<typeof runVisualLesson>>);
   render(<SourceVisualLesson topic="Forces" modelOnly context={context} prepare={()=>Promise.resolve({...source,excerpts:[]})} onBack={()=>{}}/>);
   fireEvent.click(screen.getByRole('button',{name:'Generate visual lesson'}));
   expect(await screen.findByRole('region',{name:'Visual exercise'})).toBeVisible();
   expect(screen.getByText(/answers are not verified/)).toBeVisible();
   expect(screen.queryByText('Matched to supplied source')).not.toBeInTheDocument();
 });
});

describe('reader passage practice', () => {
  const practice: VisualExercise = {
    ...fake,
    question: { ...fake.question, choiceFeedback: [
      'Correct.', 'Reading by itself does not translate the program.', 'Saving writes data, but does not translate it.',
    ] },
  };
  const renderPractice = (prepare = vi.fn().mockResolvedValue(source)) =>
    render(<SourceVisualLesson topic="Compiler" prepare={prepare} passagePractice onBack={()=>{}} />);
  const generate = () => fireEvent.click(screen.getByRole('button', { name: 'Generate practice' }));
  const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  it('requires an attempt, gives different nudges, and reveals a fresh question without the previous answer or hints', async () => {
    vi.mocked(runVisualLesson).mockClear();
    vi.mocked(runVisualLesson).mockResolvedValue({output:practice} as Awaited<ReturnType<typeof runVisualLesson>>);
    const prepare = vi.fn().mockResolvedValue(source);
    renderPractice(prepare);
    expect(prepare).not.toHaveBeenCalled();
    generate();
    await screen.findByRole('heading', {name: practice.question.prompt});
    expect(screen.getByRole('button', {name: 'Check prediction'})).toBeDisabled();
    expect(screen.queryByRole('button', {name: 'See explanation'})).toBeNull();
    choose('Reading');
    press('Check prediction');
    expect(screen.getByRole('status')).toHaveTextContent('Reading by itself');
    expect(screen.queryByText(practice.question.feedback)).toBeNull();
    choose('Saving');
    press('Check prediction');
    expect(screen.getByRole('status')).toHaveTextContent('Saving writes');
    press('Get a hint');
    choose('Compilation');
    press('Check prediction');
    expect(screen.getByRole('heading', {name: 'Why it works'})).toHaveFocus();
    expect(screen.getByText(practice.question.feedback)).toBeVisible();
    press('Try a variation');
    expect(screen.getByRole('heading', {name: practice.transfer.prompt})).toHaveFocus();
    expect(screen.queryByText(practice.question.feedback)).toBeNull();
    expect(screen.queryByRole('button', {name: 'Get a hint'})).toBeNull();
    expect(screen.getByRole('button', {name: 'Check answer'})).toBeDisabled();
    choose('Delete');
    press('Check answer');
    expect(screen.queryByText(practice.transfer.feedback)).toBeNull();
    press('Review answer');
    expect(screen.getByRole('heading', {name: 'Variation reviewed'})).toHaveFocus();
    expect(screen.getByText(practice.transfer.feedback)).toBeVisible();
    expect(runVisualLesson).toHaveBeenCalledTimes(1);
    expect(runVisualLesson).toHaveBeenCalledWith({topic:'Compiler',excerpts:[fake.quote],passagePractice:true},expect.anything());
  });
  it.each([
    { ...practice, quote: 'This is not in the selected passage.' },
    { ...practice, question: { ...practice.question, choiceFeedback: ['Yes', 'Read it again', 'Read it again'] } },
    { ...practice, transfer: { ...practice.transfer, prompt: practice.question.prompt.replace('?', '!') } },
  ])('rejects a fabricated source or unusable practice output', async (output) => {
    vi.mocked(runVisualLesson).mockResolvedValue({output} as Awaited<ReturnType<typeof runVisualLesson>>);
    renderPractice();
    generate();
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.queryByRole('region', {name: 'Passage practice'})).toBeNull();
    expect(screen.getByRole('button', {name: 'Generate practice'})).toBeEnabled();
  });
  it('aborts pending generation when the passage dialog goes away', async () => {
    vi.mocked(runVisualLesson).mockClear();
    vi.mocked(runVisualLesson).mockImplementationOnce(() => new Promise(()=>{}));
    const {unmount} = renderPractice();
    generate();
    await screen.findByRole('button', { name: 'Preparing practice…' });
    const signal = vi.mocked(runVisualLesson).mock.calls[0][1].signal;
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});

describe('incline direction', () => {
  const figure = (data: object) => opening + JSON.stringify(data) + '\n' + fence;
  const incline = {kind:'incline', angle:30, forces:'both'};
  it.each(['left','right'] as const)('draws the uphill end to the %s and makes the normal perpendicular', (rise) => {
    render(<AssistantResponseContent content={figure({...incline, rise})}/>);
    const drawing = screen.getByRole('img', {name: `Ramp at 30 degrees rising to the ${rise} with weight and normal forces shown`});
    const [footX, footY, topX, topY] = drawing.querySelector('[data-incline-profile]')!.getAttribute('d')!.match(/[0-9.]+/g)!.map(Number);
    expect(topY).toBeLessThan(footY);
    expect(topX < footX).toBe(rise === 'left');
    const normal = drawing.querySelector('[data-incline-force="normal"]')!;
    const gravity = drawing.querySelector('[data-incline-force="weight"]')!;
    const dx = Number(normal.getAttribute('x2')) - Number(normal.getAttribute('x1'));
    const dy = Number(normal.getAttribute('y2')) - Number(normal.getAttribute('y1'));
    expect(dy).toBeLessThan(0);
    expect(dx > 0).toBe(rise === 'left');
    expect(dx*(topX-footX) + dy*(topY-footY)).toBeCloseTo(0);
    expect(gravity.getAttribute('x1')).toBe(gravity.getAttribute('x2'));
    expect(Number(gravity.getAttribute('y2'))).toBeGreaterThan(Number(gravity.getAttribute('y1')));
  });
  it('recovers an unambiguous legacy chat diagram from adjacent prose', () => {
    const actual = splitInlineVisuals('Since the **ramp rises to the left**, the block slides down-right.\n\n' + figure(incline));
    expect(actual[1]).toMatchObject({type:'visual',visual:{...incline,rise:'left'}});
  });
  it('does not display a contradictory orientation or an invalid direction', () => {
    expect(splitInlineVisuals('The ramp rises left.\n'+figure({...incline,rise:'right'}))[1]).toMatchObject({type:'visual',visual:undefined});
    expect(splitInlineVisuals(figure({...incline,rise:'up'}))[0]).toMatchObject({type:'visual',visual:undefined});
  });
  it('does not infer orientation from fenced code or choose a side for a two-ramp comparison', () => {
    expect(splitInlineVisuals(fence+'text\nThe ramp rises left.\n'+fence+'\n'+figure(incline))[1]).toMatchObject({type:'visual',visual:incline});
    expect(splitInlineVisuals('One ramp rises left. Another ramp rises right.\n'+figure(incline))[1]).toMatchObject({type:'visual',visual:undefined});
  });
});
