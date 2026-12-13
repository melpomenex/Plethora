import { media, summarize, type Observation, type Span } from "./evidence";

export type PlaybackMedium =
  | "multipart_book"
  | "audio_edition"
  | "video"
  | "podcast"
  | "background_control";

export interface PlaybackTick {
  medium: PlaybackMedium;
  playing: boolean;
  edition: string;
  part: string;
  rate: number;
  positionMs: number;
  globalOffsetMs?: number;
  monotonic: number;
  utc: number;
  stalled?: boolean;
  seeked?: boolean;
}

export class PlaybackEvidenceReconciler {
  readonly owner: string;
  readonly session: string;
  readonly document: string;
  readonly generation: string;
  readonly revision: string;
  private epoch = 1;
  private segment = 1;
  private sequence = 0;
  private lastTick: PlaybackTick | null = null;
  private readonly observations: Observation[] = [];

  constructor(identity: {
    owner: string;
    session: string;
    document: string;
    generation: string;
    revision: string;
  }) {
    this.owner = identity.owner;
    this.session = identity.session;
    this.document = identity.document;
    this.generation = identity.generation;
    this.revision = identity.revision;
  }

  transferOwnership(): number {
    this.epoch += 1;
    this.segment += 1;
    this.lastTick = null;
    return this.epoch;
  }

  closeSegment(): number {
    this.segment += 1;
    this.lastTick = null;
    return this.segment;
  }

  record(tick: PlaybackTick): Observation | null {
    this.sequence += 1;
    const prev = this.lastTick;

    if (
      tick.seeked ||
      tick.stalled ||
      !tick.playing ||
      (prev &&
        (prev.edition !== tick.edition ||
          prev.part !== tick.part ||
          prev.rate !== tick.rate))
    ) {
      this.segment += 1;
    }

    let obs: Observation | null = null;
    if (prev && prev.playing && tick.playing && !tick.seeked && !tick.stalled) {
      obs = media(
        {
          owner: this.owner,
          session: this.session,
          document: this.document,
          generation: this.generation,
          revision: this.revision,
          epoch: this.epoch,
          sequence: this.sequence - 1,
          monotonic: prev.monotonic,
          utc: prev.utc,
          segment: this.segment,
          playing: prev.playing,
          part: prev.part,
          edition: prev.edition,
          rate: prev.rate,
          position: prev.positionMs,
        },
        {
          owner: this.owner,
          session: this.session,
          document: this.document,
          generation: this.generation,
          revision: this.revision,
          epoch: this.epoch,
          sequence: this.sequence,
          monotonic: tick.monotonic,
          utc: tick.utc,
          segment: this.segment,
          playing: tick.playing,
          part: tick.part,
          edition: tick.edition,
          rate: tick.rate,
          position: tick.positionMs,
        }
      );
      if (obs) this.observations.push(obs);
    }

    this.lastTick = tick;
    return obs;
  }

  summary() {
    if (!this.observations.length) {
      return {
        activeMs: 0,
        mediaMs: 0,
        visualMs: 0,
        coverage: new Map<string, Span[]>(),
        uncertain: false,
        observations: [] as Observation[],
        scheduleMutated: false as const,
      };
    }
    return {
      ...summarize(this.observations),
      observations: [...this.observations],
      scheduleMutated: false as const,
    };
  }
}
