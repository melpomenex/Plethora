import { useId, useRef, useState, type FormEvent } from 'react';
import { StudyPlansScrollContainer } from '../components/study-plans/StudyPlansScrollContainer';
import { VisualLessonFrame } from '../components/study-plans/lessons/VisualLessonFrame';

const lessons = [
  {
    title: 'Which way does the block accelerate?',
    prompt: 'A block is released from rest on a frictionless ramp. Pick the direction of acceleration.',
    options: ['Up the ramp', 'Down the ramp', 'Straight down'],
  },
  {
    title: 'Now give the block a push uphill.',
    prompt: 'Just after your hand lets go, the block is moving up the same frictionless ramp. Which way does it accelerate?',
    options: ['Up the ramp', 'Down the ramp', 'It doesn’t accelerate'],
  },
] as const;
const hintText = [
  'Start with weight. The orange arrow shows gravity pointing straight down. Which part of that force acts along the ramp?',
  'The green arrow is the normal force. It cancels the part of gravity perpendicular to the ramp, but has no component along the ramp.',
];
const source = <><p className="vl-kicker">Physics foundations · Sample source</p><h3>Forces along a surface</h3>
  <p>Net force, not the direction of travel, determines the direction of acceleration. Choose axes parallel and perpendicular to the ramp.</p>
  <p><strong>Weight (mg)</strong> points vertically down. The ramp’s <strong>normal force (N)</strong> acts perpendicular to the surface.</p>
  <p>On a frictionless ramp the perpendicular forces cancel. The component of gravity parallel to the ramp remains.</p>
  <small>Written for this built-in sample. No textbook or PDF is connected.</small></>;

function Incline({ hints }: { hints: number }) {
  const id = useId();
  return <div className="vl-canvas">
    <div className="vl-fig-tag">FIG. 01 · FRICTIONLESS INCLINE</div>
    <svg viewBox="0 0 480 216" role="img" aria-label={hints === 0 ? 'Block on a ramp rising to the right. No force arrows.' : hints === 1 ? 'Weight points straight down.' : 'Weight points down and the normal force points perpendicular to the ramp.'}>
      <defs>
        <pattern id={id + '-grid'} width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="currentColor" opacity=".14"/></pattern>
        <marker id={id + '-mg'} viewBox="0 0 10 10" refX="7.8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5 0 10Z" fill="var(--vl-force)"/></marker>
        <marker id={id + '-n'} viewBox="0 0 10 10" refX="7.8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5 0 10Z" fill="var(--vl-normal)"/></marker>
      </defs>
      <rect width="480" height="216" fill={`url(#${id}-grid)`}/>
      <path d="M64 182H410" stroke="currentColor" opacity=".65"/>
      <path d="M94 182L378 57V182Z" fill="var(--vl-ramp)" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M130 166Q136 171 136 182" fill="none" stroke="currentColor"/>
      <text x="144" y="177" fill="currentColor" fontSize="13">θ</text>
      <g transform="rotate(-23.75 230 122)"><rect x="209" y="86" width="42" height="36" rx="5" fill="#d18b55" stroke="#f9b884" strokeWidth="1.5"/><path d="M218 97h24m-24 8h18" stroke="#754629" strokeWidth="1.5"/></g>
      {hints > 0 && <g data-testid="gravity-arrow"><line x1="223" y1="103" x2="223" y2="170" stroke="var(--vl-force)" strokeWidth="3" markerEnd={`url(#${id}-mg)`}/><text x="234" y="166" fill="var(--vl-force)" fontSize="15">mg</text></g>}
      {hints > 1 && <g data-testid="normal-arrow"><line x1="223" y1="103" x2="195" y2="39" stroke="var(--vl-normal)" strokeWidth="3" markerEnd={`url(#${id}-n)`}/><text x="177" y="37" fill="var(--vl-normal)" fontSize="15">N</text></g>}
    </svg>
  </div>;
}
export function VisualLessonSample({ onBack }: { onBack: () => void }) {
  const [stage, setStage] = useState<0 | 1>(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [hints, setHints] = useState(0);
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState('');
  const problem = useRef<HTMLHeadingElement>(null);
  const sample = lessons[stage];

  function start(next: 0 | 1) {
    setStage(next); setChoice(null); setDraft(''); setHints(0); setDone(false); setFeedback('');
    problem.current?.focus();
  }
  function check(event: FormEvent) {
    event.preventDefault();
    if (choice === null || done) return;
    if (choice === 1) {
      if (stage === 0) setHints(2);
      setDone(true);
      setFeedback(stage === 0 ? 'Right. The net force along the incline points downhill.' : 'Correct. Even while moving uphill, the block accelerates downhill, so it slows down. Lesson complete.');
    } else {
      setFeedback(stage === 1 ? 'Not quite. The block is moving uphill, but acceleration depends on the net force after your hand lets go. Try again.' :
        choice === 2 ? 'Gravity points straight down, but the ramp prevents the block from moving through it. Think along the surface.' :
          'Think about the component of gravity parallel to the ramp. Try another direction.');
    }
  }
  return <StudyPlansScrollContainer data-study-plans-scroll="visual-sample">
    <VisualLessonFrame heading={<h1>Forces on an incline</h1>} breadcrumb={<><button type="button" onClick={onBack}>Study Plans</button> › Physics foundations › Newton’s laws</>} source={source}>
      <div className="vl-progress"><span className="vl-chip">{stage === 0 ? '01 / 02' : '02 / 02'}</span> <strong>{stage === 0 ? 'Predict' : 'Apply it'}</strong> <span>→ {stage === 0 ? 'Apply it' : 'Finish'}</span></div>
      <section className="vl-card" aria-label="Exercise">
        <div className="vl-prompt"><p className="vl-kicker">{stage === 0 ? 'Guided exercise' : 'Independent practice'}</p>
          <h2 ref={problem} tabIndex={-1}>{sample.title}</h2><p>{sample.prompt}</p></div>
        <Incline hints={hints}/>
        <form className="vl-answer" onSubmit={check}>
          <fieldset disabled={done}><legend>{stage === 0 ? 'Your prediction' : 'Your answer'}</legend><div className="vl-choices">
            {sample.options.map((label, index) => <label key={label}><input type="radio" name="direction" checked={index === choice} onChange={() => setChoice(index)}/>{label}</label>)}
          </div></fieldset>
          <label className="vl-reason">What makes you think that? <small>Optional (not scored)</small>
            <input type="text" maxLength={300} value={draft} readOnly={done} onChange={e => setDraft(e.target.value)} placeholder="Write a short explanation…"/>
          </label>
          <div role="status" className={feedback ? 'vl-feedback' : undefined}>{feedback}</div>
          <div className="vl-actions">
            {stage === 0 && !done && <button type="button" disabled={hints >= 2} onClick={() => {setFeedback(hintText[hints]); setHints(hints + 1);}}>
              {['Get a hint','Next hint','All hints shown'][hints]}</button>}
            {!done && <button type="submit" className="vl-primary" disabled={choice === null}>Check answer</button>}
            {done && stage === 0 && <button type="button" className="vl-primary" onClick={() => start(1)}>Try a new problem →</button>}
          </div>
        </form>
      </section>
      <footer className="vl-footer"><span>Built-in sample · No model required</span><button type="button" onClick={() => start(0)}>Restart lesson</button></footer>
    </VisualLessonFrame>
  </StudyPlansScrollContainer>;
}
