import type { StudyPlanVersionNode } from '../../../types/learningPaths';
import type { LessonContinuity } from '../../../lib/study-plans/lessonContinuity';
import { Button } from '../../md3/Button';

export function LessonContinuityPanel({ state, topics, resume, onOpen, onPractice, canPractice, onRestore, error }: {
  state: LessonContinuity;
  topics: StudyPlanVersionNode[];
  resume?: StudyPlanVersionNode;
  onOpen: (topicId: string) => void;
  onPractice?: (topicId: string) => void;
  canPractice?: (topic: StudyPlanVersionNode) => boolean;
  onRestore: (topicId: string) => void;
  error: boolean;
}) {
  const review = topics.filter(topic => state.topics[topic.nodeId] === 'review');
  const skipped = topics.filter(topic => state.topics[topic.nodeId] === 'skip');
  if (!state.last && !review.length && !skipped.length && !error) return null;
  return <section className="rounded-xl border border-border bg-surface-container-low p-4 space-y-3" aria-label="Lesson progress">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">Lesson progress</h2>
      {resume && <Button variant="tonal" size="sm" onClick={() => onOpen(resume.nodeId)}>
        {resume.nodeId === state.last ? 'Resume lesson' : 'Next lesson'}: {resume.title}
      </Button>}
    </div>
    {error && <p role="status" className="text-sm">Lesson routing could not be saved on this device. Changes may be lost after reopening the app.</p>}
    {review.length > 0 && <div>
      <h3 className="text-sm font-medium">Practice later</h3>
      <ul className="space-y-1">
        {review.map(topic => {
          const practice = onPractice && (!canPractice || canPractice(topic)) ? onPractice : undefined;
          return <li key={topic.nodeId} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-auto break-words">{topic.title}</span>
          <Button variant="text" size="sm" onClick={() => (practice ?? onOpen)(topic.nodeId)}>
            {practice ? 'Practice topic' : 'Open lesson'}
          </Button>
          <Button variant="text" size="sm" onClick={() => onRestore(topic.nodeId)}>Remove from practice list</Button>
        </li>;})}
      </ul>
    </div>}
    {skipped.length > 0 && <div>
      <h3 className="text-sm font-medium">Skipped for now</h3>
      <ul className="space-y-1">
        {skipped.map(topic => <li key={topic.nodeId} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-auto break-words">{topic.title}</span>
          <Button variant="text" size="sm" onClick={() => onRestore(topic.nodeId)}>Restore topic</Button>
        </li>)}
      </ul>
    </div>}
  </section>;
}
