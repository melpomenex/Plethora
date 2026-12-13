// Half-open scalar, source millisecond or UTC millisecond spans. A caller must
// partition coverage by revision and part before applying these operations.
export type Span = readonly [number, number];
export function union(spans: readonly Span[]): Span[] {
  const result: Span[] = [];
  for (const [a, b] of [...spans].sort(([a], [b]) => a - b)) {
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b < a)
      throw Error("Invalid evidence span");
    if (a === b) continue;
    const prev = result.at(-1);
    if (!prev || prev[1] < a) result.push([a, b]);
    else result[result.length - 1] = [prev[0], Math.max(b, prev[1])];
  }
  return result;
}
export function measure(spans: readonly Span[]) {
  return union(spans).reduce((total, [a, b]) => total + b - a, 0);
}
function intersection(left: readonly Span[], right: readonly Span[]) {
  const a = union(left),
    b = union(right),
    result: Span[] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    const start = Math.max(a[i][0], b[j][0]),
      end = Math.min(a[i][1], b[j][1]);
    if (start < end) result.push([start, end]);
    if (a[i][1] < b[j][1]) i++;
    else j++;
  }
  return result;
}
// Each page maps to 10,000 row-major cells. Never round partial cells out.
export function pdfCells(
  page: number,
  x: number,
  y: number,
  right: number,
  bottom: number
): Span[] {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    ![x, y, right, bottom].every((v) => v >= 0 && v <= 1) ||
    x > right ||
    y > bottom
  )
    throw Error("Invalid PDF viewport");
  const a = Math.ceil(x * 100),
    b = Math.floor(right * 100),
    cells: Span[] = [];
  if (a >= b) return cells;
  for (let row = Math.ceil(y * 100); row < Math.floor(bottom * 100); row++) {
    const start = (page - 1) * 10000 + row * 100;
    cells.push([start + a, start + b]);
  }
  return cells;
}

interface Sample {
  owner: string;
  session: string;
  document: string;
  generation: string;
  revision: string;
  epoch: number;
  sequence: number;
  monotonic: number;
  utc: number;
  // Increment on discontinuity even if the next tick resumes in the same state.
  segment: number;
}
interface Visual extends Sample {
  active: boolean;
  lastInput: number;
  settled: boolean;
  visible: readonly Span[];
}
interface Media extends Sample {
  playing: boolean;
  part: string;
  edition: string;
  rate: number;
  position: number;
}
export interface Observation {
  id: string;
  source: string;
  modality: "visual" | "media";
  window: Span;
  partition: string;
  ranges: Span[];
  clockSkew: boolean;
}
function elapsed(a: Sample, b: Sample) {
  const dt = b.monotonic - a.monotonic;
  return a.owner === b.owner &&
    a.session === b.session &&
    a.document === b.document &&
    a.generation === b.generation &&
    a.revision === b.revision &&
    a.epoch === b.epoch &&
    a.segment === b.segment &&
    b.sequence === a.sequence + 1 &&
    Number.isSafeInteger(dt) &&
    dt > 0 &&
    dt <= 5000
    ? dt
    : 0;
}
function observed(
  a: Sample,
  b: Sample,
  ms: number,
  modality: Observation["modality"],
  ranges: Span[],
  part: string[]
): Observation {
  const source = JSON.stringify([a.owner, a.document, a.generation]);
  return {
    id: JSON.stringify([b.owner, b.session, b.sequence]),
    source,
    modality,
    window: [a.utc, a.utc + ms],
    partition: JSON.stringify([source, a.revision, modality, ...part]),
    ranges,
    clockSkew: Math.abs(b.utc - a.utc - (b.monotonic - a.monotonic)) > 250,
  };
}
export function visual(a: Visual, b: Visual, idle = 60000) {
  const dt = elapsed(a, b);
  if (!dt || !a.active || !b.active || a.lastInput > a.monotonic) return null;
  // A late input cannot backfill an expired interval.
  const credit = Math.min(dt, a.lastInput + idle - a.monotonic);
  if (!Number.isSafeInteger(credit) || credit <= 0) return null;
  const ranges = a.settled && b.settled && credit >= 1000 ? intersection(a.visible, b.visible) : [];
  return observed(a, b, credit, "visual", ranges, []);
}
export function media(a: Media, b: Media) {
  const dt = elapsed(a, b);
  if (
    !dt ||
    !a.playing ||
    !b.playing ||
    a.edition !== b.edition ||
    a.part !== b.part ||
    a.rate !== b.rate ||
    !Number.isFinite(a.rate) ||
    a.rate <= 0 ||
    a.position < 0
  )
    return null;
  const delta = b.position - a.position;
  if (!Number.isSafeInteger(delta) || delta <= 0 || delta > a.rate * dt + 250) return null;
  const source = Math.floor(Math.min(delta, a.rate * dt));
  const wall = Math.floor(source / a.rate);
  if (wall <= 0) return null;
  return observed(a, b, wall, "media", [[a.position, a.position + source]], [a.edition, a.part]);
}

export function summarize(events: readonly Observation[]) {
  const seen = new Map<string, string>(),
    coverage = new Map<string, Span[]>(),
    windows: Span[] = [];
  const modalities = { media: [] as Span[], visual: [] as Span[] };
  let uncertain = false;
  for (const e of events) {
    if (e.source !== events[0].source) throw Error("Mixed document evidence");
    const encoded = JSON.stringify(e);
    if (seen.has(e.id)) {
      if (seen.get(e.id) !== encoded) throw Error("Conflicting evidence identity");
      continue;
    }
    seen.set(e.id, encoded);
    windows.push(e.window);
    modalities[e.modality].push(e.window);
    const spans = coverage.get(e.partition) ?? [];
    for (const span of e.ranges) spans.push(span);
    coverage.set(e.partition, spans);
    uncertain ||= e.clockSkew;
  }
  for (const [key, ranges] of coverage) coverage.set(key, union(ranges));
  return {
    activeMs: measure(windows),
    mediaMs: measure(modalities.media),
    visualMs: measure(modalities.visual),
    coverage,
    uncertain,
  };
}
