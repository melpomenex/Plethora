import {
  compareOffer,
  eligible,
  lane,
  successor,
  type Offer,
  type Phase,
} from "./model";

function pickWinner(
  rows: readonly Offer[],
  phase: Phase,
  now: number,
  seen: ReadonlySet<string>
): { winner: Offer | null; lane: "R" | "P" | "F" | null } {
  let best: Offer | null = null;
  for (const row of rows) {
    if (!eligible(row, now) || seen.has(row.id)) continue;
    if (!best || compareOffer(row, best, phase, now) < 0) best = row;
  }
  if (!best) return { winner: null, lane: null };
  const l = lane(best, phase, now);
  return { winner: best, lane: l === 0 ? "R" : l === 1 ? "P" : "F" };
}

export interface QueueCountsAndForecast {
  ready: number;
  availableLater: number;
  needsReview: number;
  forecastByReleaseMs: Map<number, number>;
}

export function computeQueueCountsAndForecast(
  rows: readonly Offer[],
  now: number,
  seen: ReadonlySet<string> = new Set()
): QueueCountsAndForecast {
  let ready = 0;
  let availableLater = 0;
  let needsReview = 0;
  const forecastByReleaseMs = new Map<number, number>();

  for (const row of rows) {
    if (row.repair) {
      needsReview += 1;
      continue;
    }
    const active =
      row.live &&
      row.allowed &&
      row.matches &&
      !row.done &&
      !row.archived &&
      !row.dismissed &&
      !row.suspended &&
      !row.removed;
    if (!active) continue;

    if (eligible(row, now) && !seen.has(row.id)) {
      ready += 1;
    } else if (!seen.has(row.id)) {
      availableLater += 1;
      const releaseMs = Math.max(row.intent.gate?.at ?? 0, row.intent.skip ?? 0);
      forecastByReleaseMs.set(releaseMs, (forecastByReleaseMs.get(releaseMs) ?? 0) + 1);
    }
  }

  return { ready, availableLater, needsReview, forecastByReleaseMs };
}

export function preparePrefetch(
  rows: readonly Offer[],
  phase: Phase,
  now: number,
  seen: ReadonlySet<string>
): Offer | null {
  // Prefetch never mutates phase, tickets, or seen.
  return pickWinner(rows, phase, now, seen).winner;
}

export interface ActivationCommitResult {
  activated: boolean;
  winnerId: string | null;
  reason: "resume" | "fair" | "priority" | null;
  nextPhase: Phase;
  seen: Set<string>;
}

export function commitForegroundActivation(
  rows: readonly Offer[],
  phase: Phase,
  now: number,
  seen: ReadonlySet<string>,
  activationId: string,
  committedActivations: Set<string>,
  options?: { documentQuotaRemaining?: number; visibleCardId?: string | null }
): ActivationCommitResult {
  const nextSeen = new Set(seen);
  if (committedActivations.has(activationId)) {
    return {
      activated: false,
      winnerId: null,
      reason: null,
      nextPhase: phase,
      seen: nextSeen,
    };
  }
  if (options?.documentQuotaRemaining !== undefined && options.documentQuotaRemaining <= 0) {
    return {
      activated: false,
      winnerId: null,
      reason: null,
      nextPhase: phase,
      seen: nextSeen,
    };
  }
  // Never displace a visible card on refresh.
  if (options?.visibleCardId) {
    return {
      activated: false,
      winnerId: options.visibleCardId,
      reason: null,
      nextPhase: phase,
      seen: nextSeen,
    };
  }

  const pick = pickWinner(rows, phase, now, seen);
  if (!pick.winner) {
    return {
      activated: false,
      winnerId: null,
      reason: null,
      nextPhase: phase,
      seen: nextSeen,
    };
  }

  committedActivations.add(activationId);
  nextSeen.add(pick.winner.id);
  return {
    activated: true,
    winnerId: pick.winner.id,
    reason: pick.lane === "R" ? "resume" : pick.lane === "P" ? "priority" : "fair",
    nextPhase: successor[phase],
    seen: nextSeen,
  };
}

export function selectStrictManualNext(
  orderedIds: readonly string[],
  byId: ReadonlyMap<string, Offer>,
  now: number,
  seen: ReadonlySet<string>
): string | null {
  // Strict/manual order preserves manual sequence, filters by eligibility+seen, and never spends RFP turns.
  for (const id of orderedIds) {
    const row = byId.get(id);
    if (row && eligible(row, now) && !seen.has(row.id)) return id;
  }
  return null;
}

export function canAutoFollowFromManualOpen(
  nextRow: Offer | undefined,
  now: number,
  seen: ReadonlySet<string>
): boolean {
  // Standalone/manual open may bypass date for the tapped item, but never auto-follows into a blocked row.
  return Boolean(nextRow && eligible(nextRow, now) && !seen.has(nextRow.id));
}
