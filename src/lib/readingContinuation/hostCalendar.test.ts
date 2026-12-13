import { expect, test } from "vitest";
import { readerCalendar, readingUpgradeCalendar } from "./hostCalendar";

test("host rules preserve civil midnights across the spring clock change", () => {
  const cal = readerCalendar(Date.parse("2026-03-07T18:00Z"), "America/Denver");
  const before = cal.pick("2026-03-08");
  const after = cal.pick("2026-03-09");
  expect(before.at).toBe(Date.parse("2026-03-08T07:00Z"));
  expect(after.at).toBe(Date.parse("2026-03-09T06:00Z"));
});

test("travel refreshes the rule table and does not move a saved gate", () => {
  const now = Date.parse("2026-12-12T23:00Z");
  const first = readerCalendar(now, "UTC");
  const saved = first.shift(1);
  const traveled = readerCalendar(now, "Asia/Tokyo");
  expect(traveled.today).toBe("2026-12-13");
  expect(traveled.local(saved.at)).toBe("2026-12-13");
  expect(saved.at).toBe(Date.parse("2026-12-13T00:00Z"));
});

it("covers actual older and farther-forward legacy dates without widening the normal reader calendar", () => {
  const now = Date.parse("2026-12-12T12:00:00Z");
  const earliest = Date.parse("2026-09-28T22:20:20Z");
  const latest = Date.parse("2029-02-15T09:28:49Z");
  const host = readingUpgradeCalendar({ earliest, latest }, now, "America/Denver");
  expect(host.local(earliest)).toBe("2026-09-28");
  expect(host.civilGate("2029-02-15").at).toBe(Date.parse("2029-02-15T07:00:00Z"));
  expect(() => readerCalendar(now, "America/Denver").local(earliest)).toThrow();
});
