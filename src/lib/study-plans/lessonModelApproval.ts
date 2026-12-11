import { sha256 } from './generation/requestHash';
import type { StudyAiPreflight } from './generation/types';

const KEY = 'plethora:lesson-model-approval:v1';
let blocked = false;
const sessionApprovals = new Set<string>();
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if ((event.key === KEY && event.newValue === null) || event.key === null) sessionApprovals.clear();
  });
}
export type LessonApprovalScope = 'interactive-lesson-v1' | 'adaptive-graph-v1' | 'lesson-side-v1' | 'freeform-goal-v1';

export function lessonModelApprovalKey(preflight: StudyAiPreflight, scope: LessonApprovalScope = 'interactive-lesson-v1'): string | null {
  const model = preflight.model;
  if (!model?.endpointHash || !model.configId || !model.id || preflight.embeddingDestination ||
    !preflight.sendsSourceOffDevice || preflight.maximumModelCalls > 2) return null;
  return sha256(JSON.stringify([scope, model.configId, model.provider, model.id,
    model.endpointHash, preflight.billable, preflight.maximumModelCalls]));
}

function read(): string[] {
  if (blocked) return [...sessionApprovals];
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    const persisted = Array.isArray(value) ? value.filter(x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x)) : [];
    return [...new Set([...persisted,...sessionApprovals])].slice(-32);
  } catch {
    return [...sessionApprovals];
  }
}
export const hasLessonModelApproval = (key: string) => read().includes(key);
export const hasAnyLessonModelApproval = () => read().length > 0;

export function saveLessonModelApproval(key: string) {
  const retained = [...new Set([...read(), key])].slice(-32);
  const wasBlocked = blocked;
  try {
    localStorage.setItem(KEY, JSON.stringify(retained));
    sessionApprovals.clear();
    blocked = false;
  } catch {
    // If revocation had failed, do not let old persisted approvals reappear.
    if (wasBlocked) blocked = true;
    sessionApprovals.add(key);
    if (sessionApprovals.size > 32) sessionApprovals.delete(sessionApprovals.values().next().value!);
    return false;
  }
  return true;
}

export function forgetLessonModelApprovals(): boolean {
  blocked = true;
  sessionApprovals.clear();
  try {
    localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
