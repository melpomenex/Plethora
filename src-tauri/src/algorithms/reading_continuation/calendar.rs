use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};

const DAY: i64 = 86_400_000;
pub type Result<T> = std::result::Result<T, &'static str>;

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Zone {
    pub name: String,
    pub version: String,
    pub from: i64,
    pub until: i64,
    pub offsets: Vec<(i64, i32)>,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Gate {
    pub day: String,
    pub zone: String,
    pub at: i64,
}

pub fn instant(ms: i64) -> Result<i64> {
    if !(-62135596800000..253402300800000).contains(&ms) {
        return Err("invalid instant");
    }
    Ok(ms)
}
fn civil(ms: i64) -> Result<String> {
    Ok(DateTime::<Utc>::from_timestamp_millis(instant(ms)?)
        .ok_or("invalid date")?
        .date_naive()
        .to_string())
}
fn midnight(day: &str) -> Result<i64> {
    let date = NaiveDate::parse_from_str(day, "%Y-%m-%d").map_err(|_| "invalid date")?;
    let ms = instant(
        date.and_hms_opt(0, 0, 0)
            .unwrap()
            .and_utc()
            .timestamp_millis(),
    )?;
    if civil(ms)? != day {
        return Err("invalid date");
    }
    Ok(ms)
}
pub fn legacy_instant(value: &str) -> Result<i64> {
    let mut s = value.to_string();
    midnight(s.get(..10).ok_or("invalid day")?)?;
    if s.as_bytes().get(10) == Some(&b' ') {
        s.replace_range(10..11, "T");
        if !s.ends_with('Z') && !s[11..].contains(['+', '-']) {
            s.push('Z')
        }
    }
    if s.as_bytes().get(10) != Some(&b'T') {
        return Err("invalid timestamp");
    }
    let rounded = if let Some((_, digits)) = s.split_once('.') {
        let fraction = digits
            .bytes()
            .take_while(u8::is_ascii_digit)
            .collect::<Vec<_>>();
        if fraction.is_empty() {
            return Err("invalid fraction");
        }
        fraction.iter().skip(3).any(|b| *b != b'0')
    } else {
        false
    };
    let t = DateTime::parse_from_rfc3339(&s).map_err(|_| "invalid timestamp")?;
    if t.timestamp_subsec_nanos() >= 1_000_000_000 {
        return Err("invalid second");
    }
    instant(t.timestamp_millis() + i64::from(rounded))
}

pub struct Calendar<'a> {
    pub now: i64,
    pub today: String,
    zone: &'a Zone,
}
impl<'a> Calendar<'a> {
    pub fn new(now: i64, z: &'a Zone) -> Result<Self> {
        if z.name.is_empty()
            || z.version.is_empty()
            || z.offsets.first().map(|r| r.0) != Some(z.from)
            || z.offsets.iter().enumerate().any(|(i, &(start, offset))| {
                offset.unsigned_abs() >= 86400
                    || start >= z.offsets.get(i + 1).map_or(z.until, |r| r.0)
            })
        {
            return Err("invalid zone table");
        }
        let mut c = Self {
            now,
            zone: z,
            today: String::new(),
        };
        c.today = c.local(now)?;
        Ok(c)
    }
    pub fn zone_name(&self) -> &str {
        &self.zone.name
    }
    pub fn local(&self, at: i64) -> Result<String> {
        instant(at)?;
        if at >= self.zone.until {
            return Err("outside zone table");
        }
        let (_, seconds) = self
            .zone
            .offsets
            .iter()
            .rev()
            .find(|r| r.0 <= at)
            .ok_or("outside zone table")?;
        civil(at + i64::from(*seconds) * 1000)
    }
    pub fn difference(&self, day: &str) -> Result<i64> {
        Ok((midnight(day)? - midnight(&self.today)?) / DAY)
    }
    // Intersect each UTC offset span with the civil day in chronological order.
    // The first nonempty intersection handles both folds and midnight gaps.
    pub fn pick(&self, day: &str, relative: bool) -> Result<Gate> {
        if day < self.today.as_str() {
            return Err("past date");
        }
        self.civil_gate(day, relative)
    }
    /// The migration accepts dates in the past without loosening Pick.
    pub fn civil_gate(&self, day: &str, relative: bool) -> Result<Gate> {
        let mut base = midnight(day)?;
        let z = self.zone;
        loop {
            if z.from > base - DAY || z.until < base + 2 * DAY {
                return Err("incomplete zone table");
            }
            for (i, &(start, seconds)) in z.offsets.iter().enumerate() {
                let lower = base - i64::from(seconds) * 1000;
                let at = start.max(lower);
                if at < lower + DAY && at < z.offsets.get(i + 1).map_or(z.until, |r| r.0) {
                    return Ok(Gate {
                        day: civil(base)?,
                        zone: z.name.clone(),
                        at: instant(at)?,
                    });
                }
            }
            if !relative {
                return Err("missing day");
            }
            base = instant(base + DAY)?;
        }
    }
    pub fn shift(&self, days: i64, gate: Option<&Gate>) -> Result<Gate> {
        if days.unsigned_abs() > 3652058 {
            return Err("invalid shift");
        }
        let today = midnight(&self.today)?;
        let base = match gate {
            Some(g) => today.max(midnight(&self.local(g.at)?)?),
            None => today,
        };
        self.pick(&civil(today.max(base + days * DAY))?, true)
    }
}
