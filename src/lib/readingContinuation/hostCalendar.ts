import { Calendar, type Zone } from "./calendar";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let cached: Zone | undefined;

export interface ReadingUpgradeRange {
  earliest: number | null;
  latest: number | null;
}

function buildZone(zoneName: string, from: number, until: number): Zone {
  if (!zoneName) throw new Error("This device has no IANA time zone");
  const format = new Intl.DateTimeFormat("en-US", { timeZone: zoneName, timeZoneName: "longOffset" });
  const offset = (ms: number) => {
    const value = format.formatToParts(ms).find(({ type }) => type === "timeZoneName")?.value;
    if (value === "GMT" || value === "UTC") return 0;
    const match = value?.match(/^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) throw new Error("This device cannot resolve civil dates");
    return (match[1] === "-" ? -1 : 1) *
      (Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4] ?? 0));
  };
  let prior = offset(from);
  const offsets: [number, number][] = [[from, prior]];
  for (let probe = from + 6 * HOUR; probe <= until; probe += 6 * HOUR) {
    const next = offset(probe);
    if (next === prior) continue;
    let lo = (probe - 6 * HOUR) / 1000;
    let hi = probe / 1000;
    while (hi - lo > 1) {
      const middle = Math.floor((hi + lo) / 2);
      if (offset(middle * 1000) === prior) lo = middle;
      else hi = middle;
    }
    if (hi * 1000 < until) offsets.push([hi * 1000, next]);
    prior = next;
  }
  return { name: zoneName, version: "host-intl:" + JSON.stringify(offsets), from, until, offsets };
}

/** Read actual host rules rather than extrapolating today's UTC offset. */
export function readerCalendar(now = Date.now(), zoneName = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if (!cached || cached.name !== zoneName || now < cached.from + 2 * DAY || now >= cached.until - 400 * DAY) {
    const from = Math.floor(now / DAY) * DAY - 45 * DAY;
    cached = buildZone(zoneName, from, from + 455 * DAY);
  }
  return new Calendar(now, cached);
}

/** Extend coverage to the library's actual dates without treating old due
 * dates as invalid or changing the normal reader's cached window. */
export function readingUpgradeCalendar(
  bounds: ReadingUpgradeRange,
  now = Date.now(),
  zoneName = Intl.DateTimeFormat().resolvedOptions().timeZone,
) {
  const startToday = Math.floor(now / DAY) * DAY;
  const from = Math.min(startToday - 45 * DAY, Math.floor((bounds.earliest ?? now) / DAY) * DAY - 3 * DAY);
  const until = Math.max(startToday + 410 * DAY, Math.ceil((bounds.latest ?? now) / DAY) * DAY + 3 * DAY);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(until) || until - from > 25 * 366 * DAY) {
    throw new RangeError("The library schedule spans too many years to upgrade automatically");
  }
  return new Calendar(now, buildZone(zoneName, from, until));
}
