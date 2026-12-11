import { useId, useMemo, useState } from 'react';
import { t, useI18n } from '../../../lib/i18n';
import { adaptiveSources } from '../../../lib/study-plans/adaptiveLesson';
import { LESSON_GOAL_LIMIT, matchLessonGoal } from '../../../lib/study-plans/lessonReplanning';
import type { StudyPlanDetail } from '../../../types/learningPaths';
import { GoalTeachingSession } from './GoalTeachingSession';
import { Button } from '../../md3/Button';

export function GoalLessonStart({detail,onStart}:{detail:StudyPlanDetail;onStart:(nodeId:string)=>void}) {
  useI18n();
  const inputId=useId();
  const [goal,setGoal]=useState('');
  const authority=detail.version.knowledgeAuthority.kind;
  const eligible=useMemo(()=>detail.version.nodes.filter(node=>node.included&&(
    authority==='model-only'||(authority==='library'&&Object.keys(adaptiveSources(detail,node)).length)
  )),[detail,authority]);
  const matches=useMemo(()=>matchLessonGoal(eligible,goal),[eligible,goal]);
  return <div className="space-y-2">
    <GoalTeachingSession/>
    {!!eligible.length&&<details className="min-w-0 rounded-xl border border-border bg-surface-container-low p-3 text-sm [overflow-wrap:anywhere]">
    <summary className="min-h-11 cursor-pointer font-semibold">{t('studyPlans.lessonReplanning.startGoal')}</summary>
    <div className="space-y-3">
      <p className="text-muted-foreground">{t('studyPlans.lessonReplanning.planGoalScope')}</p>
      <label className="block max-w-2xl space-y-1" htmlFor={inputId}>
        <span>{t('studyPlans.lessonReplanning.goalLabel')}</span>
        <input id={inputId} type="text" value={goal} maxLength={LESSON_GOAL_LIMIT}
          onChange={event=>setGoal(event.target.value)}
          className="block min-h-11 w-full min-w-0 rounded-lg border border-border bg-background p-2 text-base"/>
      </label>
      {!!goal.trim()&&(matches.length?<ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map(node=><li key={node.nodeId} className="min-w-0 space-y-2 rounded-lg border border-border p-3">
          <p className="font-semibold">{node.title}</p>
          {!!node.learningObjectives[0]&&<p className="text-muted-foreground">{node.learningObjectives[0]}</p>}
          <Button variant="tonal" size="sm" className="min-h-11 max-w-full whitespace-normal" onClick={()=>onStart(node.nodeId)}>
            {t('studyPlans.lessonReplanning.openGoalLesson')}
          </Button>
        </li>)}
      </ul>:<p role="status">{t('studyPlans.lessonReplanning.noPlanMatch')}</p>)}
    </div>
  </details>}
  </div>;
}
