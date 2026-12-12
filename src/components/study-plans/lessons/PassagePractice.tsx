import { useEffect, useId, useRef, useState } from "react";
import type { VisualExercise } from "../../../lib/ai/tasks/definitions/visualLessonTask";
import { PASSAGE_REASONING_LIMIT, runPassageReasoning, type PassageReasoningFeedback } from "../../../lib/ai/tasks/definitions/passageReasoningTask";
import type { PreparePassageReasoning, VisualSourcePreparation } from "../../../lib/study-plans/visualLessonSource";
import {
  forgetPassageReasoningApproval, hasSavedPassageReasoningApproval, passagePracticeApprovalFingerprint,
} from "../../../lib/study-plans/passagePracticeApproval";
import { studyErrorMessage } from "../../../lib/study-plans/studyErrorMessage";
import { GenerationPrivacySummary } from "../GenerationPrivacySummary";
import { LessonIllustration } from "./LessonIllustration";
import { AssistantResponseContent } from "../../common/AssistantResponseContent";

type Phase = "predict" | "explain" | "variation" | "review";
type Result = "correct" | "reviewed";

export function PassagePractice({ exercise, onBack, prepareReasoning }: {
  exercise: VisualExercise; onBack: () => void; prepareReasoning?: PreparePassageReasoning;
}) {
  const [phase, setPhase] = useState<Phase>("predict");
  const [selected, setSelected] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number | null>(null);
  const [prediction, setPrediction] = useState<Result>("correct");
  const [variation, setVariation] = useState<Result>("correct");
  const [hints, setHints] = useState(0);
  const [reasoning, setReasoning] = useState("");
  const [personalized, setPersonalized] = useState<PassageReasoningFeedback | null>(null);
  const [prepared, setPrepared] = useState<VisualSourcePreparation | null>(null);
  const [transferAccepted, setTransferAccepted] = useState(false);
  const [remember, setRemember] = useState(false);
  const [savedReasoningApproval, setSavedReasoningApproval] = useState(() => !!prepareReasoning && hasSavedPassageReasoningApproval());
  const [costAccepted, setCostAccepted] = useState(false);
  const [reasoningError, setReasoningError] = useState("");
  const [reasoningPending, setReasoningPending] = useState(false);
  const call = useRef<AbortController | null>(null);
  const privacyHeading = useRef<HTMLHeadingElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const name = useId();

  useEffect(() => { heading.current?.focus(); }, [phase]);

  useEffect(() => () => call.current?.abort(), []);
  useEffect(() => { if (prepared) privacyHeading.current?.focus(); }, [prepared]);

  const isVariation = phase === "variation" || phase === "review";
  const question = isVariation ? (personalized?.transfer ?? exercise.transfer) : exercise.question;
  const teachingVisual = exercise.hints.slice(0, hints).reverse().find(hint => hint.visual)?.visual ?? exercise.visual;
  const showAnswer = phase === "explain" || phase === "review";

  function resetReasoningRequest() {
    call.current?.abort();
    call.current = null;
    setReasoningPending(false);
    setPrepared(null);
    setTransferAccepted(false);
    setCostAccepted(false);
    setRemember(false);
  }

  async function requestReasoningFeedback(confirmed: boolean) {
    const submitted = reasoning.trim();
    if (!prepareReasoning || selected === null || phase !== "predict" ||
        !/[\p{L}\p{N}]/u.test(submitted) || call.current || (confirmed && !prepared)) return;
    const active = new AbortController();
    call.current = active;
    setReasoningPending(true);
    setReasoningError("");
    try {
      const source = await prepareReasoning(confirmed && prepared ? {
        disclosed: prepared, transfer: transferAccepted, cost: costAccepted, remember, signal: active.signal,
      } : undefined);
      if (active.signal.aborted) return;
      setSavedReasoningApproval(hasSavedPassageReasoningApproval());
      if (!source.preflight.featureAllowed) {
        setPrepared(source);
        setTransferAccepted(false);
        setCostAccepted(false);
        setRemember(false);
        return;
      }
      setPrepared(null);
      const { output } = await runPassageReasoning({
        excerpt: source.excerpts[0], question: exercise.question, originalTransfer: exercise.transfer,
        choice: selected, reasoning: submitted,
      }, { provider: source.route.provider, signal: active.signal });
      if (active.signal.aborted) return;
      setPersonalized(output);
      setReasoning("");
      setPrediction(selected === exercise.question.correct ? "correct" : "reviewed");
      setPhase("explain");
    } catch (error) {
      if (!active.signal.aborted) {
        setPrepared(null);
        const detail = studyErrorMessage(error, "Personalized feedback wasn't available.");
        setReasoningError(detail + " You can still check your prediction below.");
      }
    } finally {
      if (call.current === active) {
        call.current = null;
        setReasoningPending(false);
      }
    }
  }

  function check() {
    if (selected === null || showAnswer) return;
    resetReasoningRequest();
    setReasoningError("");
    if (selected !== question.correct) {
      setWrong(selected);
      return;
    }
    if (isVariation) {
      setVariation("correct");
      setPhase("review");
    } else {
      setPrediction("correct");
      setPhase("explain");
    }
  }

  function review() {
    if (wrong === null) return;
    resetReasoningRequest();
    if (isVariation) {
      setVariation("reviewed");
      setPhase("review");
    } else {
      setPrediction("reviewed");
      setPhase("explain");
    }
  }

  return <section className="vl-card vl-practice" aria-label="Passage practice">
    <div className="vl-prompt">
      <p className="vl-kicker">{phase === "predict" ? "01 / 03 · Predict" :
        phase === "explain" ? "02 / 03 · Explain" : "03 / 03 · Try a variation"}</p>
      <h2 ref={heading} tabIndex={-1}>{phase === "explain" ? "Why it works" :
        phase === "review" ? (variation === "correct" ? "Variation solved" : "Variation reviewed") : question.prompt}</h2>
    </div>
    {!isVariation && teachingVisual && <LessonIllustration visual={teachingVisual} />}
    {showAnswer ? <div className="vl-answer">
      <p className="vl-feedback"><strong>{(isVariation ? variation : prediction) === "correct" ? "Correct answer: " : "Review: "}</strong>
        {question.options[question.correct]}</p>
      {!isVariation && personalized && <section aria-label="Personalized reasoning feedback" className="vl-feedback">
        <strong>About your reasoning</strong>
        <blockquote>{personalized.reasoningQuote}</blockquote>
        <p>{personalized.feedback}</p>
      </section>}
      <div className="vl-practice-explanation"><AssistantResponseContent content={question.feedback} markdown={false} /></div>
      <div className="vl-actions">
        {phase === "explain" ? <button type="button" className="vl-primary" onClick={() => {
          setSelected(null);
          setWrong(null);
          setPhase("variation");
        }}>Try a variation</button> : <button type="button" className="vl-primary" onClick={onBack}>Back to reading</button>}
      </div>
    </div> : <form className="vl-answer" onSubmit={event => { event.preventDefault(); check(); }}>
      <fieldset disabled={reasoningPending || !!prepared}>
        <legend>{isVariation ? "Your answer" : "Your prediction"}</legend>
        <div className="vl-choices">{question.options.map((choice, index) => <label key={choice}>
          <input type="radio" name={name} checked={selected === index} onChange={() => setSelected(index)} />
          {choice}
        </label>)}</div>
      </fieldset>
      {!isVariation && prepareReasoning && <label className="vl-reason">
        I picked this because… <small>Optional</small>
        <input maxLength={PASSAGE_REASONING_LIMIT} value={reasoning} readOnly={reasoningPending || !!prepared}
          onChange={event => setReasoning(event.target.value)} />
      </label>}
      {prepared && <div className="space-y-2">
        <h3 ref={privacyHeading} tabIndex={-1}>Get feedback on your reasoning</h3>
        <GenerationPrivacySummary preflight={prepared.preflight} purpose="passage-reasoning"
          cloudDisclosureAccepted={transferAccepted} onCloudDisclosureChange={setTransferAccepted}
          costConsentAccepted={costAccepted} onCostConsentChange={setCostAccepted} disabled={reasoningPending} />
        {passagePracticeApprovalFingerprint(prepared, true) && <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={remember} disabled={reasoningPending} onChange={event => setRemember(event.target.checked)} />
          Remember reasoning approval for this model and endpoint on this device
        </label>}
        <div className="vl-actions">
          <button type="button" onClick={resetReasoningRequest}>Cancel personalized feedback</button>
          <button type="button" disabled={reasoningPending ||
            (prepared.preflight.sendsAnswersOffDevice && !transferAccepted) ||
            (prepared.preflight.billable && !costAccepted)}
            onClick={() => void requestReasoningFeedback(true)}>Continue with reasoning feedback</button>
        </div>
      </div>}
      {reasoningError && <p role="alert" className="vl-feedback">{reasoningError}</p>}
      <div role="status" aria-atomic="true">
        {reasoningPending && <p>Preparing personalized feedback…</p>}
        {wrong !== null && <p className="vl-feedback">Not quite. {isVariation ? "Try applying the same principle to the changed situation." : question.choiceFeedback?.[wrong]}</p>}
        {!isVariation && hints > 0 && <p className="vl-feedback">Hint {hints}: {exercise.hints[hints - 1].text}</p>}
      </div>
      <div className="vl-actions">
        {!isVariation && hints < exercise.hints.length && <button type="button" onClick={() => setHints(hints + 1)}>Get a hint</button>}
        {wrong !== null && <button type="button" onClick={review}>{isVariation ? "Review answer" : "See explanation"}</button>}
        <button type="submit" className="vl-primary" disabled={selected === null || selected === wrong}>
          {isVariation ? "Check answer" : "Check prediction"}
        </button>
        {!isVariation && !prepared && prepareReasoning && /[\p{L}\p{N}]/u.test(reasoning) &&
          <button type="button" disabled={selected === null || reasoningPending}
            onClick={() => void requestReasoningFeedback(false)}>Get personalized feedback</button>}
      </div>
    </form>}
    {savedReasoningApproval && <div className="vl-answer">
      <button type="button" disabled={reasoningPending} onClick={() => {
        setSavedReasoningApproval(false);
        if (!forgetPassageReasoningApproval()) setReasoningError("Reasoning approval won't be reused this session, but couldn't be removed from device storage.");
      }}>Forget saved reasoning approval</button>
    </div>}
  </section>;
}
