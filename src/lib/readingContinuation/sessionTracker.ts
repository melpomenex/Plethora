import {
  measure,
  pdfCells,
  summarize,
  visual,
  type Observation,
  type Span,
} from "./evidence";

export interface VisualSampleInput {
  owner: string;
  session: string;
  document: string;
  generation: string;
  revision: string;
  epoch: number;
  sequence: number;
  segment: number;
  monotonic: number;
  utc: number;
  active: boolean;
  lastInput: number;
  settled: boolean;
  visible: readonly Span[];
  idleTimeoutMs?: number;
}

export interface BrowserEvidenceReport {
  activeMs: number;
  visualMs: number;
  mediaMs: number;
  coverageDelta: number;
  unknownDenominator: boolean;
  uncertain: boolean;
  syntheticGradesEmitted: 0;
  automaticDoneEmitted: 0;
}

export class ReadingSessionTracker {
  private readonly observations: Observation[] = [];
  private readonly seenIds = new Set<string>();
  private lastVisualByOrigin = new Map<string, VisualSampleInput>();
  private baselineCoverage = new Map<string, Span[]>();

  setBaselineCoverage(partition: string, spans: readonly Span[]) {
    this.baselineCoverage.set(partition, [...spans]);
  }

  recordVisualSample(origin: "wrapper" | "queue" | "standalone", sample: VisualSampleInput): Observation | null {
    const prev = this.lastVisualByOrigin.get(origin);
    this.lastVisualByOrigin.set(origin, sample);
    if (!prev) return null;

    const obs = visual(
      {
        owner: prev.owner,
        session: prev.session,
        document: prev.document,
        generation: prev.generation,
        revision: prev.revision,
        epoch: prev.epoch,
        sequence: prev.sequence,
        monotonic: prev.monotonic,
        utc: prev.utc,
        segment: prev.segment,
        active: prev.active,
        lastInput: prev.lastInput,
        settled: prev.settled,
        visible: prev.visible,
      },
      {
        owner: sample.owner,
        session: sample.session,
        document: sample.document,
        generation: sample.generation,
        revision: sample.revision,
        epoch: sample.epoch,
        sequence: sample.sequence,
        monotonic: sample.monotonic,
        utc: sample.utc,
        segment: sample.segment,
        active: sample.active,
        lastInput: sample.lastInput,
        settled: sample.settled,
        visible: sample.visible,
      },
      sample.idleTimeoutMs ?? 60_000
    );
    if (!obs) return null;
    this.addObservation(obs);
    return obs;
  }

  addObservation(obs: Observation): boolean {
    if (this.seenIds.has(obs.id)) return false;
    this.seenIds.add(obs.id);
    this.observations.push(obs);
    return true;
  }

  restartStationaryProof(
    origin: "wrapper" | "queue" | "standalone",
    lastInputMonotonic: number,
    nowMonotonic: number,
    nowUtc: number
  ) {
    const prev = this.lastVisualByOrigin.get(origin);
    if (!prev) return null;
    const restarted: VisualSampleInput = {
      ...prev,
      sequence: prev.sequence + 1,
      segment: prev.segment + 1,
      lastInput: lastInputMonotonic,
      monotonic: nowMonotonic,
      utc: nowUtc,
    };
    this.lastVisualByOrigin.set(origin, restarted);
    return restarted;
  }

  report(knownDenominator = false): BrowserEvidenceReport {
    if (!this.observations.length) {
      return {
        activeMs: 0,
        visualMs: 0,
        mediaMs: 0,
        coverageDelta: 0,
        unknownDenominator: !knownDenominator,
        uncertain: false,
        syntheticGradesEmitted: 0,
        automaticDoneEmitted: 0,
      };
    }
    const summary = summarize(this.observations);
    let coverageDelta = 0;
    for (const [partition, afterSpans] of summary.coverage) {
      const before = this.baselineCoverage.get(partition) ?? [];
      coverageDelta += Math.max(0, measure(afterSpans) - measure(before));
    }
    return {
      activeMs: summary.activeMs,
      visualMs: summary.visualMs,
      mediaMs: summary.mediaMs,
      coverageDelta,
      unknownDenominator: !knownDenominator,
      uncertain: summary.uncertain,
      syntheticGradesEmitted: 0,
      automaticDoneEmitted: 0,
    };
  }

  static pdfViewportCells(
    page: number,
    x: number,
    y: number,
    right: number,
    bottom: number
  ): Span[] {
    return pdfCells(page, x, y, right, bottom);
  }
}
