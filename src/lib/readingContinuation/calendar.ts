// A versioned slice of IANA transitions supplied by the host. UTC ranges are
// half-open. Require coverage around the entire requested day so a truncated
// table cannot masquerade as a midnight gap or a skipped date.
export interface Zone {
  name: string;
  version: string;
  from: number;
  until: number;
  offsets: readonly (readonly [number, number])[]; // start UTC ms, offset seconds
}
export interface Gate {
  day: string;
  zone: string;
  at: number;
}
const DAY = 86400000;
export function instant(ms: number) {
  if (!Number.isSafeInteger(ms) || ms < -62135596800000 || ms >= 253402300800000)
    throw new RangeError("Invalid instant");
  return ms;
}
function midnight(day: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) throw new RangeError("Invalid date");
  const ms = instant(Date.parse(day + "T00:00:00Z"));
  if (civil(ms) !== day) throw new RangeError("Invalid date");
  return ms;
}
function civil(ms: number) {
  return new Date(instant(ms)).toISOString().slice(0, 10);
}
export function legacyInstant(value: string) {
  const match =
    /^(\d{4}-\d\d-\d\d)([T ])([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.(\d+))?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/.exec(
      value
    );
  if (!match) throw new RangeError("Invalid legacy timestamp");
  const [, day, separator, hour, minute, second, fraction = "", offset] = match;
  midnight(day);
  if (!offset && separator !== " ") throw new RangeError("Missing UTC offset");
  const ms = Date.parse(
    day +
      "T" +
      hour +
      ":" +
      minute +
      ":" +
      second +
      "." +
      fraction.padEnd(3, "0").slice(0, 3) +
      (offset ?? "Z")
  );
  return instant(ms + Number(/[1-9]/.test(fraction.slice(3))));
}

export class Calendar {
  readonly today: string;
  constructor(
    readonly now: number,
    readonly zone: Zone
  ) {
    if (
      !zone.name ||
      !zone.version ||
      !Number.isSafeInteger(zone.until) ||
      zone.offsets[0]?.[0] !== zone.from ||
      !zone.offsets.length ||
      zone.offsets.some(
        ([start, offset], i) =>
          !Number.isSafeInteger(start) ||
          !Number.isInteger(offset) ||
          Math.abs(offset) >= 86400 ||
          start >= (zone.offsets[i + 1]?.[0] ?? zone.until)
      )
    )
      throw new RangeError("Invalid zone table");
    this.today = this.local(now);
  }
  local(at: number) {
    instant(at);
    const row = this.zone.offsets
      .slice()
      .reverse()
      .find(([start]) => start <= at);
    if (!row || at >= this.zone.until) throw new RangeError("Outside zone table");
    return civil(at + row[1] * 1000);
  }
  difference(day: string) {
    return (midnight(day) - midnight(this.today)) / DAY;
  }
  pick(day: string, relative = false): Gate {
    if (day < this.today) throw new RangeError("Past date");
    return this.civilGate(day, relative);
  }
  // Migration accepts dates in the past without loosening Pick.
  civilGate(day: string, relative = false): Gate {
    const { name, offsets, from, until } = this.zone;
    let base = midnight(day);
    for (;;) {
      if (from > base - DAY || until < base + 2 * DAY)
        throw new RangeError("Incomplete zone table");
      for (const [i, [start, seconds]] of offsets.entries()) {
        const lower = base - seconds * 1000;
        const at = Math.max(start, lower);
        if (at < lower + DAY && at < (offsets[i + 1]?.[0] ?? until))
          return { day: civil(base), zone: name, at: instant(at) };
      }
      if (!relative) throw new RangeError("Missing day");
      base = instant(base + DAY);
    }
  }
  shift(days: number, gate?: Gate | null) {
    if (!Number.isSafeInteger(days) || Math.abs(days) > 3652058)
      throw new RangeError("Invalid shift");
    const today = midnight(this.today);
    const base = gate ? Math.max(today, midnight(this.local(gate.at))) : today;
    return this.pick(civil(Math.max(today, base + days * DAY)), true);
  }
}
