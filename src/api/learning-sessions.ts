import { invokeCommand, isTauri } from "../lib/tauri";

export interface LearningSessionItemInput {
  id: string;
  position: number;
  activityId: string;
  dedupeKey: string;
  kind: string;
  title: string;
  targetEntityType: string;
  targetEntityId: string;
  activityJson: string;
  state: string;
  startedAt: string | null;
  completedAt: string | null;
  endedAt: string | null;
  activeSeconds: number;
  plannedSeconds: number | null;
  pausedSeconds: number;
  idleSeconds: number;
  completionReason: string | null;
  completionEventId: string | null;
  outcomesJson: string;
  progressBeforeJson: string | null;
  progressAfterJson: string | null;
  resumeCheckpointJson: string | null;
}

export interface UpsertLearningSessionInput {
  id: string;
  title: string;
  mode: string;
  profileId: string;
  timingPolicy: string;
  goalId: string | null;
  studyPlanId: string | null;
  timeBudgetMinutes: number | null;
  plannedDurationSeconds: number | null;
  elapsedActiveSeconds: number;
  elapsedWallClockSeconds: number;
  pausedSeconds: number;
  idleSeconds: number;
  breakSeconds: number;
  status: string;
  lifecycleState: string;
  completionReason: string | null;
  currentItemIndex: number;
  activitiesCompletedCount: number;
  activitiesSkippedCount: number;
  isLocalOnly: boolean;
  configSnapshotJson: string;
  userFeedback: string | null;
  startedAt: string | null;
  pausedAt: string | null;
  completedAt: string | null;
  endedAt: string | null;
  items: LearningSessionItemInput[];
}

export interface PersistedLearningSession {
  id: string;
  title: string;
  mode: string;
  profileId: string;
  timingPolicy: string;
  goalId: string | null;
  studyPlanId: string | null;
  timeBudgetMinutes: number | null;
  plannedDurationSeconds: number | null;
  elapsedActiveSeconds: number;
  elapsedWallClockSeconds: number;
  pausedSeconds: number;
  idleSeconds: number;
  breakSeconds: number;
  status: string;
  lifecycleState: string;
  completionReason: string | null;
  currentItemIndex: number;
  activitiesCompletedCount: number;
  activitiesSkippedCount: number;
  isLocalOnly: boolean;
  configSnapshotJson: string;
  userFeedback: string | null;
  startedAt: string | null;
  pausedAt: string | null;
  completedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reviewsCount: number;
  successfulRecallsCount: number;
  totalActivitiesCount: number;
}

export interface PersistedLearningSessionItem {
  id: string;
  sessionId: string;
  position: number;
  activityId: string;
  dedupeKey: string;
  kind: string;
  title: string;
  targetEntityType: string;
  targetEntityId: string;
  activityJson: string;
  state: string;
  startedAt: string | null;
  completedAt: string | null;
  endedAt: string | null;
  activeSeconds: number;
  plannedSeconds: number | null;
  pausedSeconds: number;
  idleSeconds: number;
  completionReason: string | null;
  completionEventId: string | null;
  outcomesJson: string;
  progressBeforeJson: string | null;
  progressAfterJson: string | null;
  resumeCheckpointJson: string | null;
  sourceExists: boolean;
}

export interface SessionHistoricalComparison {
  comparableSessionsCount: number;
  avgActiveSeconds: number | null;
  avgCompletionRate: number | null;
  avgReviewsCount: number | null;
}

export interface LearningSessionDetail {
  session: PersistedLearningSession;
  items: PersistedLearningSessionItem[];
  comparison: SessionHistoricalComparison;
}

export interface LearningSessionListFilter {
  search?: string;
  lifecycleState?: string;
  profileId?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}

export interface LearningSessionListPage {
  sessions: PersistedLearningSession[];
  totalCount: number;
}

export interface RecordActivityIntervalInput {
  idempotencyKey: string;
  modality:
    | "flashcard_review"
    | "reading"
    | "video"
    | "podcast"
    | "audiobook"
    | "study_plan"
    | "exam"
    | "practice"
    | "language"
    | "focus"
    | "knowledge_creation";
  surface: string;
  sessionId?: string | null;
  entityKind?: string | null;
  entityId?: string | null;
  documentId?: string | null;
  studyPlanId?: string | null;
  subjectTag?: string | null;
  startedAt: string;
  endedAt: string;
  activeSeconds: number;
  pausedSeconds?: number;
  inactiveSeconds?: number;
  backgroundSeconds?: number;
  wallClockSeconds?: number;
  contentCoveredSeconds?: number;
  playbackRate?: number;
  isBackground?: boolean;
  isLocalOnly?: boolean;
}

export async function upsertLearningSession(input: UpsertLearningSessionInput): Promise<void> {
  if (!isTauri()) return;
  await invokeCommand("upsert_learning_session", { input });
}

export async function listLearningSessions(
  filter: LearningSessionListFilter = {},
): Promise<LearningSessionListPage> {
  if (!isTauri()) return { sessions: [], totalCount: 0 };
  return invokeCommand<LearningSessionListPage>("list_learning_sessions", { filter });
}

export async function getLearningSessionDetail(
  sessionId: string,
): Promise<LearningSessionDetail | null> {
  if (!isTauri()) return null;
  return invokeCommand<LearningSessionDetail | null>("get_learning_session_detail", { sessionId });
}

export async function deleteLearningSession(sessionId: string): Promise<boolean> {
  if (!isTauri()) return false;
  return invokeCommand<boolean>("delete_learning_session", { sessionId });
}

export async function recoverInterruptedLearningSessions(): Promise<number> {
  if (!isTauri()) return 0;
  return invokeCommand<number>("recover_interrupted_learning_sessions");
}

export async function recordActivityInterval(
  input: RecordActivityIntervalInput,
): Promise<boolean> {
  if (!isTauri()) return false;
  return invokeCommand<boolean>("record_activity_interval", { input });
}
