import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from '../../../../stores/settingsStore';
import { LessonReasoningTools, type LessonConfidence } from '../LessonReasoningTools';

const mocked=vi.hoisted(()=>({
  transport:{status:vi.fn(),start:vi.fn(),stop:vi.fn(),cancel:vi.fn()},
}));
vi.mock('../../../../lib/speech/dictation',async original=>({
  ...await original<typeof import('../../../../lib/speech/dictation')>(),createDictationAdapter:()=>mocked.transport,
}));


function Fixture({local,step='step-1'}:{local?:boolean; step?:string}) {
  const [draft,setDraft]=useState('my ');
  const [confidence,setConfidence]=useState<LessonConfidence>();
  const inputRef=useRef<HTMLTextAreaElement>(null);
  return <form onSubmit={e=>{throw new Error(`Reasoning controls must not submit: ${e.type}`);}}>
    <textarea ref={inputRef} aria-label="Draft" value={draft} onChange={e=>setDraft(e.target.value)}/>
    <LessonReasoningTools text={draft} setText={setDraft} inputRef={inputRef} resetKey={step}
      confidence={confidence} onConfidence={setConfidence} maxLength={10} requireOnDevice={local}/>
  </form>;
}
const dictation=()=>screen.getByRole('button',{name:'Dictate reasoning'});
const initialSettings=useSettingsStore.getState().settings;
const strictLocalOnly=(strictLocalOnly:boolean)=>{
  const settings=useSettingsStore.getState().settings;
  useSettingsStore.setState({ settings:{...settings,ai:{...settings.ai,strictLocalOnly}} });
};

describe('lesson reasoning tools',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();strictLocalOnly(false);
    mocked.transport.status.mockResolvedValue({platform:'android',available:true,locale:'en-US',processing:'on-device',microphonePermission:'granted'});
    mocked.transport.start.mockResolvedValue(undefined);
    mocked.transport.stop.mockResolvedValue({text:'dictated reasoning'});
    mocked.transport.cancel.mockResolvedValue(undefined);
  });
  afterEach(()=>useSettingsStore.setState({settings:initialSettings}));
  it('dictates into the current draft only, capped to the field limit',async()=>{
    render(<Fixture/>);
    await waitFor(()=>expect(dictation()).toBeEnabled());
    expect(mocked.transport.start).not.toHaveBeenCalled();
    const draft=screen.getByRole('textbox',{name:'Draft'}) as HTMLTextAreaElement;
    fireEvent.change(draft,{target:{value:'my tail'}});
    draft.setSelectionRange(3,3);
    fireEvent.click(dictation());
    await screen.findByText('Listening. Stop to insert text.');
    fireEvent.click(screen.getByRole('button',{name:'Stop dictation'}));
    await waitFor(()=>expect(screen.getByRole('textbox',{name:'Draft'})).toHaveValue('my dictail'));
  });
  it('requires explicit speech-service consent and leaves typing available',async()=>{
    mocked.transport.status.mockResolvedValue({platform:'web',available:true,locale:'en-US',processing:'unknown',microphonePermission:'unknown'});
    render(<Fixture local={false}/>);
    await waitFor(()=>expect(dictation()).toBeEnabled());
    fireEvent.click(dictation());
    const approve=await screen.findByRole('button',{name:'Allow speech service'});
    expect(mocked.transport.start).not.toHaveBeenCalled();
    fireEvent.click(approve);
    await waitFor(()=>expect(mocked.transport.start).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button',{name:'Cancel dictation'}));
    expect(screen.getByRole('textbox',{name:'Draft'})).toHaveValue('my ');
  });
  it('blocks network speech under the explicit local policy before it can ask for consent',async()=>{
    strictLocalOnly(true);
    mocked.transport.status.mockResolvedValue({platform:'web',available:true,locale:'en-US',processing:'unknown',microphonePermission:'unknown'});
    render(<Fixture local={false}/>);
    await act(async()=>{await Promise.resolve();});
    await waitFor(()=>expect(mocked.transport.status).toHaveBeenCalled());
    expect(dictation()).toBeDisabled();
    expect(screen.queryByRole('button',{name:'Allow speech service'})).not.toBeInTheDocument();
    expect(mocked.transport.start).not.toHaveBeenCalled();
    const confidence=screen.getByRole('radio',{name:/90%/});
    fireEvent.click(confidence);
    expect(confidence).toBeChecked();
    fireEvent.click(screen.getByRole('button',{name:'Clear confidence'}));
    expect(confidence).not.toBeChecked();
  });
});
