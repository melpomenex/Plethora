import { expect, it } from "vitest";
import { measure, media, pdfCells, summarize, visual, type Span } from "./evidence";
const sample = {
  owner: "o",
  session: "s",
  document: "d",
  generation: "g",
  revision: "r",
  epoch: 1,
  segment: 1,
};
const tick = (i: number) => ({ ...sample, monotonic: i * 5000, utc: i * 5000, sequence: i });
const page = (i: number) => ({
  ...tick(i),
  lastInput: 0,
  settled: true,
  active: true,
  visible: [[0, 50]] as Span[],
});
const playback = (i: number) => ({
  ...tick(i),
  playing: true,
  part: "a",
  edition: "e",
  rate: 2,
  position: 10000 * i,
});
it("clips stationary reading, excludes jumps, and intersects only settled visible ranges", () => {
  const events = Array.from({ length: 720 }, (_, i) => visual(page(i), page(i + 1))).filter(
    (e) => e !== null
  );
  expect(summarize(events).activeMs).toBe(60000);
  expect(visual(page(0), page(1), 2500)?.window).toEqual([0, 2500]);
  expect(visual(page(0), { ...page(1), visible: [[25, 75]] })?.ranges).toEqual([[25, 50]]);
  expect(visual(page(0), { ...page(1), settled: false })?.ranges).toEqual([]);
  expect(visual(page(0), { ...page(1), revision: "new" })).toBeNull();
  expect(visual(page(0), { ...page(1), active: false })).toBeNull();
  expect(visual(page(0), page(2))).toBeNull();
  expect(
    measure([
      ...pdfCells(10, 0, 0, 1, 1),
      ...pdfCells(100, 0, 0, 1, 1),
      ...pdfCells(10, 0, 0, 1, 1),
    ])
  ).toBe(20000);
  expect(measure(pdfCells(1, 0.001, 0.001, 0.999, 0.999))).toBe(98 * 98);
});
it("counts confirmed 2x playback once, deduplicates windows and preserves genuine rereading", () => {
  const events = Array.from({ length: 24 }, (_, i) => media(playback(i), playback(i + 1))!);
  const repeat = media(
    { ...playback(0), utc: 120000, session: "again" },
    { ...playback(1), utc: 125000, session: "again" }
  )!;
  const view = visual({ ...page(0), session: "reader" }, { ...page(1), session: "reader" })!;
  const totals = summarize([...events, ...events, repeat, view]);
  expect(totals).toMatchObject({ activeMs: 125000, mediaMs: 125000, visualMs: 5000 });
  expect(measure(totals.coverage.get(repeat.partition)!)).toBe(240000);
  for (const patch of [
    { part: "b" },
    { playing: false },
    { rate: 1 },
    { segment: 2 },
    { position: 10251 },
    { epoch: 2 },
    { position: 0 },
  ]) {
    expect(media(playback(0), { ...playback(1), ...patch })).toBeNull();
  }
});
