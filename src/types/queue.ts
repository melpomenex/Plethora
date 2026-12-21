// Document file types that support transcription
export type DocumentFileType = 
  | 'pdf'
  | 'epub'
  | 'markdown'
  | 'html'
  | 'youtube'
  | 'video'
  | 'audio'
  | 'audiobook';

export type QueueOrderingMode = "adaptive" | "strict_manual";

export interface QueueItem {
  id: string;
  documentId: string;
  documentTitle: string;
  documentFileType?: DocumentFileType;
  extractId?: string;
  learningItemId?: string;
  learningItem?: import("../api/learning-items").LearningItem;
  /**
   * Full card content. ABSENT in slim queue LISTINGS (the default for
   * `get_queue`/`get_queued_items` since optimize-performance-hotspots) —
   * listing UIs must use `learningHint` instead; full content comes from the
   * per-item fetch commands or the non-listing queue commands.
   */
  question?: string;
  answer?: string;
  clozeText?: string;
  /** Bounded (~80 char) pre-stripped content preview, populated in slim listings. */
  learningHint?: string;
  itemType: "document" | "extract" | "learning-item" | "playlist-video" | "rss-article" | "video-extract";
  priorityRating?: number;
  prioritySlider?: number;
  /**
   * Authoritative 0–100 slider readback for display, including inherited
   * extract values and legacy rating fallbacks. Used for Strict Manual order.
   */
  priorityDisplaySlider?: number;
  /** Inherited priority score (0–100) from the parent document; present on extract items. */
  priorityScore?: number;
  priority: number;
  dueDate?: string;
  estimatedTime: number; // in minutes
  tags: string[];
  category?: string;
  progress: number; // 0-100
  
  /** Source identifier, e.g., "playlist:<subscription_id>" */
  source?: string;
  /** Position in queue for interspersion calculation */
  position?: number;

  /** Exact title of the reviewable entity when it differs from the combined title. */
  entityTitle?: string;
  /** Video-extract playback start/end (seconds). */
  startTime?: number;
  endTime?: number;

  // FSRS / algorithm metadata (populated when available)
  stability?: number;
  difficulty?: number;
  interval?: number; // days (fractional for learning items, e.g. 0.1 = 2.4h)
  retrievability?: number;
  lapses?: number;
  reps?: number; // review_count

  // TAS ephemeral fields (not persisted)
  /** Whether this item is blocked by prerequisites (ephemeral, computed daily) */
  prerequisiteBlocked?: boolean;
  /** ISO datetime until which this item is delayed by interference (ephemeral, computed daily) */
  interferenceDelayUntil?: string;
  /** Human-readable reason for blocking/delay */
  blockReason?: string;

  // Audio Edition metadata (populated when item has an available audio edition)
  hasAudioEdition?: boolean;
  audioEditionId?: string;
  audioDurationSec?: number;
  audioProgressPercent?: number;

  // Canonical D1/D2 ranking & scheduling evidence
  canonicalPriority?: number;
  priorityAvailable?: boolean;
  priorityExplicitlySet?: boolean;
  temporalUrgency?: number;
  temporalAvailable?: boolean;
  overdueUrgency?: number;
  memoryUrgency?: number;
  lastReviewDate?: string;
  stabilityFast?: number;
  algorithmType?: string;
  isNewItem?: boolean;
  entityId?: string;
}

export interface ReviewSession {
  id: string;
  startTime: string;
  endTime?: string;
  itemsReviewed: number;
  correctAnswers: number;
  totalTime: number; // in seconds
  streakDays: number;
}

export interface ReviewItem {
  id: string;
  documentId: string;
  documentTitle: string;
  extractId?: string;
  learningItemId?: string;
  itemType: "learning-item";
  priority: number;
  dueDate?: string;
  estimatedTime: number;
  tags: string[];
  category?: string;
  progress: number;
  question: string;
  answer?: string;
  context?: string;
  hint?: string;
  relatedItems?: string[];
}

export enum Rating {
  Again = 1,
  Hard = 2,
  Good = 3,
  Easy = 4,
}

export interface ReviewResult {
  itemId: string;
  rating: Rating;
  timeTaken: number; // in seconds
  newDueDate: string;
  newInterval: number;
  newEaseFactor: number;
}

// Schedule View types
export interface ScheduleDayItem {
  /** Use Change date in the reader instead of legacy Schedule mutations. */
  readingContinuation?: boolean;
  id: string;
  documentId: string;
  documentTitle: string;
  question?: string;
  clozeText?: string;
  documentFileType?: DocumentFileType;
  itemType: "document" | "extract" | "learning-item";
  dueDate: string;
  estimatedTime: number; // minutes
  stability?: number;
  difficulty?: number;
  interval?: number;
  retrievability?: number;
  lapses?: number;
  reps?: number;
  priority: number;
  tags: string[];
  category?: string;
  progress: number;
}

export interface ForecastPoint {
  date: string;
  due_learning_items: number;
  due_documents: number;
  /** Text extracts due this day (part of due_total). */
  due_extracts?: number;
  /** Video extracts due this day (part of due_total). */
  due_video_extracts?: number;
  due_total: number;
  /** True for the leading overdue/backlog bucket. */
  is_backlog?: boolean;
}

export interface ForecastSummary {
  horizon_days: number;
  due_total: number;
}

export interface WorkloadForecast {
  points: ForecastPoint[];
  summaries: ForecastSummary[];
}
