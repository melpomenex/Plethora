import type { StudyPlanVersionNode } from '../../types/learningPaths';

export const LESSON_GOAL_LIMIT = 180;

export interface LessonConceptBridge {
  concept: string;
  quote: string;
  explanation: string;
  question: {
    prompt: string;
    options: string[];
    correct: number;
    feedback: string;
  };
}

const words = (value: string) => value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const normalize = (value: string) => words(value).join(' ');
const compact = (value: string) => value.replace(/\s+/gu, ' ').trim();
const plain = (value: unknown, max: number) =>
  // eslint-disable-next-line no-control-regex -- reject control characters except tab and line feed
  typeof value === 'string' && value.length <= max && !/[<>\x00-\x08\x0b-\x1f]/u.test(value)
    ? compact(value) : '';

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

/** Parse model or persisted data the same way, always against the authorized excerpt. */
export function parseLessonConceptBridge(raw: unknown, excerpt: string, usedPrompts: string[]): LessonConceptBridge | undefined {
  const value = record(raw);
  const check = record(value?.question);
  if (!value || !check) return;
  const concept = plain(value.concept, 70);
  const quote = plain(value.quote, 180);
  const explanation = plain(value.explanation, 340);
  const prompt = plain(check.prompt, 240);
  const feedback = plain(check.feedback, 220);
  const options = Array.isArray(check.options) && check.options.length === 3 ? check.options.map(option => plain(option, 85)) : [];
  const correct = check.correct;
  if (!concept || quote.length < 16 || !compact(excerpt).includes(quote) ||
    !explanation || !prompt || !feedback || options.length !== 3 || options.some(option => !option) ||
    new Set(options.map(normalize)).size !== 3 ||
    typeof correct !== 'number' || !Number.isInteger(correct) || correct < 0 || correct > 2 ||
    usedPrompts.some(prior => normalize(prior) === normalize(prompt))) return;
  return { concept, quote, explanation, question: { prompt, options, correct, feedback } };
}

const stopwords = new Set(['about','and','can','could','for','help','how','learn','please','show','study','the','this','understand','want','what','with','would','you']);
function terms(text: string) {
  return words(text).filter(word => !stopwords.has(word) && (word.length >= 3 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word)));
}

/** Never search outside the already eligible lesson route. */
export function matchLessonGoal(eligible: readonly StudyPlanVersionNode[], goal: string): StudyPlanVersionNode[] {
  const goalTerms = [...new Set(terms(goal.slice(0, LESSON_GOAL_LIMIT)))];
  if (!goalTerms.length) return [];
  return eligible
    .map((node, index) => {
      const title = normalize(node.title);
      const objectives = normalize(node.learningObjectives.join(' '));
      const matches = (body: string, term: string) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(term)
        ? body.includes(term) || (body !== '' && term.includes(body))
        : (' '+body+' ').includes(' '+term+' ');
      const score = goalTerms.reduce((sum, term) => sum + (matches(title, term) ? 3 : matches(objectives, term) ? 1 : 0), 0);
      return { node, index, score };
    })
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 3)
    .map(result => result.node);
}
