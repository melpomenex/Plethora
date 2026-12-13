import { describe, expect, it } from "vitest";
import { initial, type Offer } from "./model";
import {
  canAutoFollowFromManualOpen,
  commitForegroundActivation,
  computeQueueCountsAndForecast,
  preparePrefetch,
  selectStrictManualNext,
} from "./queueAdapter";

function makeOffer(id: string, gateAt: number | null, opts?: Partial<Offer>): Offer {
  return {
    ...initial(),
    id,
    ticket: ["0", "actor", id],
    consumed: false,
    live: true,
    allowed: true,
    matches: true,
    repair: false,
    ...opts,
    intent: {
      gate: gateAt === null ? null : { at: gateAt, day: "1970-01-01", zone: "UTC" },
      source: gateAt === null ? null : "Manual",
      resume: null,
      skip: null,
      demoted: null,
      ...opts?.intent,
    },
  };
}

describe("queueAdapter", () => {
  it("computes counts and max(G,S) forecast, keeps prefetch non-mutating, and commits foreground activation once", () => {
    const rows = [
      makeOffer("1", 10),
      makeOffer("2", 50, { intent: { gate: { at: 50, day: "1970-01-01", zone: "UTC" }, source: "Manual", resume: null, skip: 80, demoted: null } }),
      makeOffer("3", null, { repair: true }),
    ];

    const counts = computeQueueCountsAndForecast(rows, 20);
    expect(counts.ready).toBe(1);
    expect(counts.availableLater).toBe(1);
    expect(counts.needsReview).toBe(1);
    expect(counts.forecastByReleaseMs.get(80)).toBe(1);

    const seen = new Set<string>();
    const prefetched = preparePrefetch(rows, "R", 20, seen);
    expect(prefetched?.id).toBe("1");
    expect(seen.size).toBe(0);

    const committed = new Set<string>();
    const act1 = commitForegroundActivation(rows, "R", 20, seen, "act-1", committed);
    expect(act1.activated).toBe(true);
    expect(act1.winnerId).toBe("1");
    expect(act1.nextPhase).toBe("F");

    // Duplicate activation ID is ignored.
    const dup = commitForegroundActivation(rows, "R", 20, seen, "act-1", committed);
    expect(dup.activated).toBe(false);

    // Visible card on refresh is never displaced; quota=0 stops document activation.
    expect(
      commitForegroundActivation(rows, "F", 20, act1.seen, "act-2", committed, {
        visibleCardId: "card-99",
      }).winnerId
    ).toBe("card-99");
    expect(
      commitForegroundActivation(rows, "F", 20, act1.seen, "act-3", committed, {
        documentQuotaRemaining: 0,
      }).activated
    ).toBe(false);
  });

  it("preserves strict manual order without spending turns and blocks auto-follow into blocked rows", () => {
    const blocked = makeOffer("a", 100);
    const ready = makeOffer("b", 10);
    const byId = new Map([
      ["a", blocked],
      ["b", ready],
    ]);
    expect(selectStrictManualNext(["a", "b"], byId, 20, new Set())).toBe("b");
    expect(canAutoFollowFromManualOpen(blocked, 20, new Set())).toBe(false);
    expect(canAutoFollowFromManualOpen(ready, 20, new Set())).toBe(true);
  });
});
