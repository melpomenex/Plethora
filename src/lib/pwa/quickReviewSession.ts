/**
 * Quick Review presets (/review), active-time pause/resume, atomic grade receipts,
 * and separation of reading continuation from card recall history.
 *
 * Implements docs/pwa-production/entry.md §09 (Workstream 09).
 */

import { createPwaCommandError } from "./errors";

export type QuickReviewPresetId = "2m" | "5m" | "10m" | "15m" | "30m" | "unlimited";

export interface QuickReviewPreset {
  id: QuickReviewPresetId;
  durationMs: number | null; // null = unlimited
  scope: "due_cards" | "mixed_cards_extracts" | "reading_and_review" | "optimal_session" | "all_eligible";
}

export const QUICK_REVIEW_PRESETS: Readonly<Record<QuickReviewPresetId, QuickReviewPreset>> = Object.freeze({
  "2m": { id: "2m", durationMs: 2 * 60 * 1000, scope: "due_cards" },
  "5m": { id: "5m", durationMs: 5 * 60 * 1000, scope: "due_cards" },
  "10m": { id: "10m", durationMs: 10 * 60 * 1000, scope: "mixed_cards_extracts" },
  "15m": { id: "15m", durationMs: 15 * 60 * 1000, scope: "reading_and_review" },
  "30m": { id: "30m", durationMs: 30 * 60 * 1000, scope: "optimal_session" },
  unlimited: { id: "unlimited", durationMs: null, scope: "all_eligible" },
});

export interface QuickReviewCheckpoint {
  profile: string;
  sessionId: string;
  preset: QuickReviewPresetId;
  scope: QuickReviewPreset["scope"];
  run: number;
  elapsedMs: number;
  orderedIds: string[];
  currentIndex: number;
  phase: "question" | "answer" | "reading" | "completed";
  operationId: string;
  revision: number;
}

export interface AtomicGradeReceipt {
  operationId: string;
  itemId: string;
  rating: 1 | 2 | 3 | 4;
  itemRevision: number;
  dueTimestamp: number;
  schedulerVersion: string;
  recordedAt: number;
}

export class QuickReviewSessionController {
  private checkpoint: QuickReviewCheckpoint;
  private activeStartedAt: number | null = null;
  private readonly gradeReceipts = new Map<string, AtomicGradeReceipt>();
  private readonly itemRevisions = new Map<string, number>();
  private readonly readingReceipts: Array<{ documentId: string; action: string; operationId: string }> = [];

  constructor(initial: QuickReviewCheckpoint) {
    this.checkpoint = { ...initial, orderedIds: [...initial.orderedIds] };
  }

  startOrResume(nowMs = Date.now()): void {
    if (this.activeStartedAt === null) {
      this.activeStartedAt = nowMs;
    }
  }

  pause(nowMs = Date.now()): number {
    if (this.activeStartedAt !== null) {
      this.checkpoint.elapsedMs += Math.max(0, nowMs - this.activeStartedAt);
      this.activeStartedAt = null;
    }
    return this.checkpoint.elapsedMs;
  }

  isTimeboxReached(nowMs = Date.now()): boolean {
    const preset = QUICK_REVIEW_PRESETS[this.checkpoint.preset];
    if (preset.durationMs === null) return false;
    const liveElapsed =
      this.checkpoint.elapsedMs + (this.activeStartedAt !== null ? Math.max(0, nowMs - this.activeStartedAt) : 0);
    return liveElapsed >= preset.durationMs;
  }

  currentItemId(): string | null {
    return this.checkpoint.orderedIds[this.checkpoint.currentIndex] ?? null;
  }

  /**
   * Record an atomic card grade with revision fencing and operationId idempotency.
   * Never mutates reading continuation or fabricates synthetic grades.
   */
  recordCardGrade(
    itemId: string,
    expectedRevision: number,
    rating: 1 | 2 | 3 | 4,
    operationId: string,
    dueTimestamp: number,
    nowMs = Date.now()
  ): AtomicGradeReceipt {
    const existing = this.gradeReceipts.get(operationId);
    if (existing) {
      return existing;
    }
    const currentRev = this.itemRevisions.get(itemId) ?? 0;
    if (currentRev !== expectedRevision) {
      throw createPwaCommandError({
        code: "conflict",
        command: "submit_review",
        feature: "F16",
        retryable: true,
        messageKey: "pwa.review.stale_item_revision",
      });
    }
    const nextRev = currentRev + 1;
    this.itemRevisions.set(itemId, nextRev);
    const receipt: AtomicGradeReceipt = {
      operationId,
      itemId,
      rating,
      itemRevision: nextRev,
      dueTimestamp,
      schedulerVersion: "fsrs7",
      recordedAt: nowMs,
    };
    this.gradeReceipts.set(operationId, receipt);
    this.checkpoint.currentIndex += 1;
    this.checkpoint.revision += 1;
    this.checkpoint.operationId = operationId;
    if (this.checkpoint.currentIndex >= this.checkpoint.orderedIds.length) {
      this.checkpoint.phase = "completed";
    }
    return receipt;
  }

  /**
   * Record a reading continuation decision independently of card recall history.
   */
  recordReadingDecision(documentId: string, action: "continue_now" | "continue_later" | "stop_here" | "skip" | "mark_complete", operationId: string): void {
    if (!this.readingReceipts.some((r) => r.operationId === operationId)) {
      this.readingReceipts.push({ documentId, action, operationId });
    }
  }

  getGradeHistory(): AtomicGradeReceipt[] {
    return Array.from(this.gradeReceipts.values());
  }

  getReadingReceipts(): readonly { documentId: string; action: string; operationId: string }[] {
    return this.readingReceipts;
  }

  getCheckpoint(): QuickReviewCheckpoint {
    return { ...this.checkpoint, orderedIds: [...this.checkpoint.orderedIds] };
  }
}

/**
 * Split active focus minutes across local midnight boundaries without double-counting.
 */
export function splitActiveMinutesByLocalDay(
  startMs: number,
  endMs: number
): Array<{ localDate: string; minutes: number }> {
  if (endMs <= startMs) return [];
  const buckets = new Map<string, number>();
  let cursor = startMs;
  while (cursor < endMs) {
    const d = new Date(cursor);
    const nextMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const sliceEnd = Math.min(endMs, nextMidnight);
    const localDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    buckets.set(localDate, (buckets.get(localDate) ?? 0) + (sliceEnd - cursor) / 60_000);
    cursor = sliceEnd;
  }
  return Array.from(buckets.entries()).map(([localDate, minutes]) => ({
    localDate,
    minutes: Math.round(minutes * 100) / 100,
  }));
}
