import { instant } from "./calendar";
import { compareOffer, eligible, successor, type Offer, type Phase } from "./model";

export type OfferLane = "resume" | "fair" | "priority";

// Each lane owns its handles. An offer can be in Fair, Priority and Resume
// simultaneously, so removing a preview winner must touch all three.
class Heap {
  private readonly indices = new Map<string, number>();
  private readonly rows: Offer[] = [];
  constructor(private readonly compare: (a: Offer, b: Offer) => number) {}
  peek(): Offer | undefined {
    return this.rows[0];
  }
  private put(i: number, row: Offer) {
    this.rows[i] = row;
    this.indices.set(row.id, i);
  }
  private up(i: number) {
    const row = this.rows[i];
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.compare(this.rows[parent], row) <= 0) break;
      this.put(i, this.rows[parent]);
      i = parent;
    }
    this.put(i, row);
  }
  private down(i: number) {
    const row = this.rows[i];
    while (i * 2 + 1 < this.rows.length) {
      let child = i * 2 + 1;
      if (child + 1 < this.rows.length && this.compare(this.rows[child + 1], this.rows[child]) < 0)
        child++;
      if (this.compare(row, this.rows[child]) <= 0) break;
      this.put(i, this.rows[child]);
      i = child;
    }
    this.put(i, row);
  }
  heapify() {
    for (let i = (this.rows.length >> 1) - 1; i >= 0; i--) this.down(i);
  }
  add(row: Offer, building: boolean) {
    this.put(this.rows.length, row);
    if (!building) this.up(this.rows.length - 1);
  }
  remove(id: string) {
    const i = this.indices.get(id);
    if (i === undefined) return;
    const last = this.rows.pop()!;
    this.indices.delete(id);
    if (i === this.rows.length) return;
    this.put(i, last);
    if (i > 0 && this.compare(last, this.rows[(i - 1) >> 1]) < 0) this.up(i);
    else this.down(i);
  }
}
const release = (r: Offer) => Math.max(r.intent.gate?.at ?? -Infinity, r.intent.skip ?? -Infinity);
function heaps() {
  return {
    future: new Heap((a, b) => release(a) - release(b)),
    demoted: new Heap((a, b) => a.intent.demoted! - b.intent.demoted!),
    F: new Heap((a, b) => compareOffer(a, b, "F", Infinity)),
    P: new Heap((a, b) => compareOffer(a, b, "P", Infinity)),
    R: new Heap((a, b) => compareOffer(a, b, "R", Infinity)),
  };
}

// One instance per active, already scoped metadata snapshot. The owner removes
// seen/unavailable IDs, persists the cursor and discards this index on scope loss.
export class Projection {
  private lanes = heaps();
  private readonly rows = new Map<string, Offer>();
  constructor(
    rows: Iterable<Offer>,
    private now: number
  ) {
    instant(now);
    for (const row of rows) this.rows.set(row.id, row);
    this.rebuild();
  }
  private rebuild() {
    this.lanes = heaps();
    for (const row of this.rows.values()) this.index(row, true);
    for (const heap of Object.values(this.lanes)) heap.heapify();
  }
  private index(row: Offer, building = false) {
    if (!eligible(row, Infinity)) return;
    if (release(row) > this.now) {
      this.lanes.future.add(row, building);
      return;
    }
    this.lanes.F.add(row, building);
    if ((row.intent.demoted ?? -Infinity) > this.now) {
      this.lanes.demoted.add(row, building);
      return;
    }
    this.lanes.P.add(row, building);
    if (row.intent.resume && !row.consumed) this.lanes.R.add(row, building);
  }
  private detach(id: string) {
    for (const heap of Object.values(this.lanes)) heap.remove(id);
  }
  remove(id: string) {
    this.detach(id);
    this.rows.delete(id);
  }
  update(row: Offer) {
    this.detach(row.id);
    this.rows.set(row.id, row);
    this.index(row);
  }
  advance(now: number) {
    const previous = this.now;
    this.now = instant(now);
    if (now < previous) {
      this.rebuild();
      return;
    }
    const threshold = this.rows.size / Math.log2(this.rows.size + 2);
    for (let n = 0; ; n++) {
      const f = this.lanes.future.peek(),
        d = this.lanes.demoted.peek();
      const row = f && release(f) <= now ? f : d && d.intent.demoted! <= now ? d : null;
      if (!row) return;
      if (n >= threshold) {
        this.rebuild();
        return;
      }
      this.detach(row.id);
      this.index(row);
    }
  }
  peekWithLane(p: Phase): { offer: Offer; lane: OfferLane } | undefined {
    const resume = p === "R" ? this.lanes.R.peek() : undefined;
    if (resume) return { offer: resume, lane: "resume" };
    const priority = p !== "F" ? this.lanes.P.peek() : undefined;
    if (priority) return { offer: priority, lane: "priority" };
    const fair = this.lanes.F.peek();
    return fair ? { offer: fair, lane: "fair" } : undefined;
  }
  peek(p: Phase) {
    return this.peekWithLane(p)?.offer;
  }
  previewWithLanes(p: Phase, limit = 10): Array<{ id: string; lane: OfferLane }> {
    if (!Number.isInteger(limit) || limit < 0 || !Object.hasOwn(successor, p))
      throw new RangeError("Invalid session");
    const journal: Array<{ offer: Offer; lane: OfferLane }> = [];
    try {
      while (journal.length < Math.min(limit, 10)) {
        const winner = this.peekWithLane(p);
        if (!winner) break;
        this.detach(winner.offer.id);
        journal.push(winner);
        p = successor[p];
      }
      return journal.map((r) => ({ id: r.offer.id, lane: r.lane }));
    } finally {
      for (const row of journal) this.index(row.offer);
    }
  }
  preview(p: Phase, limit = 10) {
    return this.previewWithLanes(p, limit).map((r) => r.id);
  }
}
