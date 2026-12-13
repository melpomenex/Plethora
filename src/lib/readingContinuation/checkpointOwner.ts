export type RendererFormat = "pdf" | "epub" | "article" | "transcript";

export type FormatAnchor =
  | {
      format: "pdf";
      page: number;
      viewport: { x: number; y: number; right: number; bottom: number };
      rotationIndependent: true;
      reflowTextAnchor?: string;
    }
  | {
      format: "epub";
      spineIndex: number;
      cfi: string;
      quote?: string;
    }
  | {
      format: "article" | "transcript";
      blockId: string;
      scalarRange: readonly [number, number];
      prefix?: string;
      suffix?: string;
      scrollFallbackPercent?: number;
    };

export interface CheckpointRecord {
  owner: string;
  session: string;
  document: string;
  generation: string;
  revision: string;
  epoch: number;
  sample: number;
  anchor: FormatAnchor;
  degradedResume: boolean;
  needsRelocation: boolean;
  updatedAt: number;
}

export interface CheckpointPersister {
  save: (record: CheckpointRecord) => Promise<void>;
  loadLastDurable: (document: string, generation: string) => Promise<CheckpointRecord | null>;
}

export interface QuoteRelocator {
  relocate: (
    fromRevision: string,
    toRevision: string,
    oldAnchor: FormatAnchor
  ) => FormatAnchor | null;
}

export class RendererCheckpointOwner {
  readonly owner: string;
  readonly session: string;
  readonly document: string;
  readonly generation: string;
  private revision: string;
  private epoch = 1;
  private lastSample = 0;
  private dirty = false;
  private lastFlushAt = 0;
  private latestCandidate: CheckpointRecord | null = null;
  private lastGoodByRevision = new Map<string, CheckpointRecord>();
  private readonly persister: CheckpointPersister;

  constructor(
    identity: {
      owner: string;
      session: string;
      document: string;
      generation: string;
      revision: string;
    },
    persister: CheckpointPersister
  ) {
    this.owner = identity.owner;
    this.session = identity.session;
    this.document = identity.document;
    this.generation = identity.generation;
    this.revision = identity.revision;
    this.persister = persister;
  }

  currentEpoch() {
    return this.epoch;
  }

  currentRevision() {
    return this.revision;
  }

  transferOwnership() {
    this.epoch += 1;
    this.lastSample = 0;
    return this.epoch;
  }

  recordSample(
    epoch: number,
    sample: number,
    anchor: FormatAnchor | null,
    now: number,
    options?: { immediate?: boolean }
  ): { accepted: boolean; shouldFlush: boolean; record: CheckpointRecord | null } {
    if (epoch !== this.epoch || sample <= this.lastSample) {
      return { accepted: false, shouldFlush: false, record: null };
    }
    this.lastSample = sample;

    const prevGood = this.lastGoodByRevision.get(this.revision) ?? null;
    if (!anchor) {
      if (!prevGood) {
        return { accepted: true, shouldFlush: false, record: null };
      }
      const degraded: CheckpointRecord = {
        ...prevGood,
        epoch,
        sample,
        degradedResume: true,
        updatedAt: now,
      };
      this.latestCandidate = degraded;
      this.dirty = true;
      return {
        accepted: true,
        shouldFlush: Boolean(options?.immediate) || now - this.lastFlushAt >= 5000,
        record: degraded,
      };
    }

    const record: CheckpointRecord = {
      owner: this.owner,
      session: this.session,
      document: this.document,
      generation: this.generation,
      revision: this.revision,
      epoch,
      sample,
      anchor,
      degradedResume: false,
      needsRelocation: false,
      updatedAt: now,
    };
    this.latestCandidate = record;
    this.lastGoodByRevision.set(this.revision, record);
    this.dirty = true;

    const shouldFlush =
      Boolean(options?.immediate) ||
      this.lastFlushAt === 0 ||
      now - this.lastFlushAt >= 5000;
    return { accepted: true, shouldFlush, record };
  }

  onLayoutReflow(now: number, capture: () => FormatAnchor | null) {
    // Layout reflow preserves revision; fallback to last good anchor if capture fails.
    return this.recordSample(this.epoch, this.lastSample + 1, capture(), now, {
      immediate: true,
    });
  }

  onRevisionChange(newRevision: string, now: number, relocator?: QuoteRelocator) {
    const oldRevision = this.revision;
    const oldGood = this.lastGoodByRevision.get(oldRevision) ?? this.latestCandidate;
    this.revision = newRevision;
    this.epoch += 1;
    this.lastSample = 1;

    if (!oldGood) return null;
    const relocated = relocator?.relocate(oldRevision, newRevision, oldGood.anchor) ?? null;
    const next: CheckpointRecord = {
      owner: this.owner,
      session: this.session,
      document: this.document,
      generation: this.generation,
      revision: newRevision,
      epoch: this.epoch,
      sample: 1,
      anchor: relocated ?? oldGood.anchor,
      degradedResume: !relocated,
      needsRelocation: !relocated,
      updatedAt: now,
    };
    this.latestCandidate = next;
    if (relocated) this.lastGoodByRevision.set(newRevision, next);
    this.dirty = true;
    return next;
  }

  async flush(maxRetries = 1): Promise<CheckpointRecord | null> {
    if (!this.dirty || !this.latestCandidate) return this.latestCandidate;
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await this.persister.save(this.latestCandidate);
        this.dirty = false;
        this.lastFlushAt = this.latestCandidate.updatedAt;
        return this.latestCandidate;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Checkpoint persistence failed");
  }

  async recoverAfterCrash(): Promise<CheckpointRecord | null> {
    return this.persister.loadLastDurable(this.document, this.generation);
  }

  getHistoryForRevision(revision: string): CheckpointRecord | null {
    return this.lastGoodByRevision.get(revision) ?? null;
  }
}
