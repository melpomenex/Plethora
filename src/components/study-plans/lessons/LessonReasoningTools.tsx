import type { RefObject } from 'react';
import type { LearnerConfidence } from '../../../types/assessmentQuestions';
import { useComposerDictation } from '../../../hooks/useComposerDictation';
import { useSettingsStore } from '../../../stores/settingsStore';
import { useI18n } from '../../../lib/i18n';
import { Microphone, Stop } from '@phosphor-icons/react';
import { Button } from '../../md3/Button';
import { ConfidenceSelector } from '../attempts/ConfidenceSelector';

export type LessonConfidence = LearnerConfidence | undefined;

export interface LessonReasoningToolsProps {
  text: string;
  setText: (value: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  resetKey: string;
  active?: boolean;
  /** Library-based reasoning defaults to local recognition. A deliberately
   * model-only flow may opt in to the existing speech consent dialog. */
  requireOnDevice?: boolean;
  maxLength?: number;
  confidence: LessonConfidence;
  onConfidence: (value: LessonConfidence) => void;
}

export function LessonReasoningTools({
  text, setText, inputRef, resetKey, active = true, requireOnDevice = true, maxLength = 700,
  confidence, onConfidence,
}: LessonReasoningToolsProps) {
  const { t } = useI18n();
  const strict = useSettingsStore(state => state.settings.ai.strictLocalOnly === true);
  const dictation = useComposerDictation({
    active, resetKey, text, setText, inputRef, maxLength,
    requireOnDevice: requireOnDevice || strict,
  });
  const busy=dictation.phase!=='idle';
  const status=dictation.error??(busy?t('studyPlans.independent.speechStatus.'+dictation.phase)
    : dictation.disabled?(dictation.capability?.platform==='linux'&&dictation.capability.reason
      ||t('studyPlans.independent.speechUnavailable')):'');
  return <div className="min-w-0 space-y-2 break-words">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="text" size="sm" className="min-h-11"
        disabled={!active||(!busy&&dictation.disabled)||dictation.phase==='stopping'}
        aria-pressed={busy}
        onClick={()=>{
          if(dictation.phase==='starting')dictation.cancel();
          else if(busy)void dictation.stop();
          else void dictation.start();
        }}>
        {busy?<Stop size={18} aria-hidden="true"/>:<Microphone size={18} aria-hidden="true"/>}
        {t(busy?'studyPlans.independent.stopDictation':'studyPlans.independent.startDictation')}
      </Button>
      <span role="status" className="text-xs text-muted-foreground">{status}</span>
    </div>
    {dictation.needsConsent&&<div className="rounded-lg border border-border p-2 text-sm">
      <p>{t('studyPlans.independent.speechDisclosure')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="tonal" size="sm" className="min-h-11" disabled={!active}
          onClick={()=>void dictation.start(true)}>{t('studyPlans.independent.approveSpeech')}</Button>
        <Button type="button" variant="text" size="sm" className="min-h-11"
          onClick={dictation.cancel}>{t('studyPlans.independent.cancelDictation')}</Button>
      </div>
    </div>}
    {dictation.phase !== 'idle' && <Button type="button" variant="text" size="sm" className="min-h-11"
      onClick={dictation.cancel}>{t('studyPlans.independent.cancelDictation')}</Button>}
    <ConfidenceSelector value={confidence} onChange={onConfidence} disabled={!active} />
    {confidence !== undefined && <Button type="button" variant="text" size="sm" className="min-h-11" disabled={!active}
      onClick={() => onConfidence(undefined)}>{t('studyPlans.independent.clearConfidence')}</Button>}
  </div>;
}
