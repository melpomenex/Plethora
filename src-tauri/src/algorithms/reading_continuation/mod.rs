pub mod admission;
pub mod calendar;
pub mod exchange;
pub mod merge;
pub mod migration;
pub mod projection;
use calendar::{instant, Calendar, Gate, Result};
use serde::{Deserialize, Serialize};
use std::{cmp::Ordering, collections::HashSet};

mod decimal {
    use serde::{Deserialize, Deserializer, Serializer};
    pub fn serialize<S: Serializer>(n: &u64, s: S) -> std::result::Result<S::Ok, S::Error> {
        s.serialize_str(&n.to_string())
    }
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> std::result::Result<u64, D::Error> {
        let s = String::deserialize(d)?;
        let n = s.parse::<u64>().map_err(serde::de::Error::custom)?;
        if n.to_string() != s {
            return Err(serde::de::Error::custom("invalid counter"));
        }
        Ok(n)
    }
}
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Key(
    #[serde(with = "decimal")] pub u64,
    pub String,
    #[serde(with = "decimal")] pub u64,
);
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Source {
    Manual,
    Continue,
    Legacy,
}
#[derive(Clone, Debug, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct Intent {
    pub gate: Option<Gate>,
    pub source: Option<Source>,
    pub resume: Option<Key>,
    pub skip: Option<i64>,
    pub demoted: Option<i64>,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct State {
    pub version: u8,
    pub priority: u8,
    pub done: bool,
    pub archived: bool,
    pub dismissed: bool,
    pub suspended: bool,
    pub removed: bool,
    pub intent: Intent,
}
impl Default for State {
    fn default() -> Self {
        Self {
            version: 2,
            priority: 50,
            done: false,
            archived: false,
            dismissed: false,
            suspended: false,
            removed: false,
            intent: Intent::default(),
        }
    }
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Flag {
    Done,
    Archived,
    Dismissed,
    Suspended,
    Removed,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum Action {
    Continue,
    Skip,
    Pick(String),
    Priority(u8),
    Flag(Flag, bool),
}
pub fn legacy_priority(explicit: bool, slider: Option<f64>, rating: Option<f64>) -> u8 {
    if let Some(n) = slider.filter(|n| n.is_finite() && (explicit || n.round() > 0.)) {
        return n.round().clamp(0., 100.) as u8;
    }
    match rating.map(|r| r.round() as u8) {
        Some(r @ 1..=5) => 20 * r - 10,
        _ => 50,
    }
}
impl State {
    fn active(&self) -> bool {
        !(self.done || self.archived || self.dismissed || self.suspended || self.removed)
    }
    pub fn decide(&self, a: &Action, c: &Calendar, key: Key) -> Result<Self> {
        if self.version != 2 || key.1.is_empty() {
            return Err("invalid command");
        }
        let mut next = self.clone();
        match a {
            Action::Priority(p) => {
                if *p > 100 {
                    return Err("invalid priority");
                }
                next.priority = *p
            }
            Action::Flag(f, b) => {
                let slot = match f {
                    Flag::Done => &mut next.done,
                    Flag::Archived => &mut next.archived,
                    Flag::Dismissed => &mut next.dismissed,
                    Flag::Suspended => &mut next.suspended,
                    Flag::Removed => &mut next.removed,
                };
                *slot = *b
            }
            Action::Skip | Action::Continue if !self.active() => return Err("inactive document"),
            Action::Skip => {
                next.intent.resume = None;
                next.intent.skip = Some(c.shift(1, None)?.at);
                next.intent.demoted = Some(c.shift(7, None)?.at)
            }
            Action::Continue | Action::Pick(_) => {
                let (gate, source) = match a {
                    Action::Pick(day) => (Some(c.pick(day, false)?), Some(Source::Manual)),
                    _ if self
                        .intent
                        .gate
                        .as_ref()
                        .map(|g| instant(g.at))
                        .transpose()?
                        .is_some_and(|at| at > c.now) =>
                    {
                        (self.intent.gate.clone(), self.intent.source)
                    }
                    _ => (Some(c.shift(1, None)?), Some(Source::Continue)),
                };
                next.intent = Intent {
                    gate,
                    source,
                    resume: Some(key),
                    ..Default::default()
                };
            }
        }
        Ok(next)
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum Phase {
    #[default]
    R,
    F,
    P,
}
impl Phase {
    pub fn successor(self) -> Self {
        match self {
            Self::R => Self::F,
            Self::F => Self::P,
            Self::P => Self::R,
        }
    }
}
#[derive(Clone, Debug)]
pub struct Offer {
    pub id: String,
    pub ticket: Key,
    pub state: State,
    pub consumed: bool,
    pub live: bool,
    pub allowed: bool,
    pub matches: bool,
    pub repair: bool,
}
impl Offer {
    pub fn eligible(&self, now: i64) -> bool {
        let s = &self.state;
        s.version == 2
            && s.active()
            && self.live
            && self.allowed
            && self.matches
            && !self.repair
            && s.intent.gate.as_ref().is_none_or(|g| g.at <= now)
            && s.intent.skip.is_none_or(|t| t <= now)
    }
    fn lane(&self, p: Phase, now: i64) -> u8 {
        let i = &self.state.intent;
        if p == Phase::F || i.demoted.is_some_and(|q| q > now) {
            2
        } else if p == Phase::R && i.resume.is_some() && !self.consumed {
            0
        } else {
            1
        }
    }
    pub fn compare(&self, b: &Self, p: Phase, now: i64) -> Ordering {
        let x = self.lane(p, now);
        let i = &self.state.intent;
        let j = &b.state.intent;
        x.cmp(&b.lane(p, now))
            .then_with(|| match x {
                0 => i
                    .gate
                    .as_ref()
                    .map(|g| g.at)
                    .cmp(&j.gate.as_ref().map(|g| g.at))
                    .then_with(|| i.resume.cmp(&j.resume)),
                1 => b
                    .state
                    .priority
                    .cmp(&self.state.priority)
                    .then_with(|| self.ticket.cmp(&b.ticket)),
                _ => self.ticket.cmp(&b.ticket),
            })
            .then_with(|| self.id.cmp(&b.id))
    }
}
pub fn preview(
    rows: &[Offer],
    mut phase: Phase,
    now: i64,
    seen: &HashSet<String>,
    limit: usize,
) -> Result<Vec<String>> {
    instant(now)?;
    if rows.iter().any(|r| {
        r.ticket.1.is_empty()
            || r.state
                .intent
                .resume
                .as_ref()
                .is_some_and(|k| k.1.is_empty() || r.state.intent.gate.is_none())
    }) {
        return Err("invalid metadata");
    }
    let mut ids = Vec::new();
    for _ in 0..limit.min(10) {
        let Some(row) = rows
            .iter()
            .filter(|r| r.eligible(now) && !seen.contains(&r.id) && !ids.contains(&r.id))
            .min_by(|a, b| a.compare(b, phase, now))
        else {
            break;
        };
        ids.push(row.id.clone());
        phase = phase.successor();
    }
    Ok(ids)
}
#[cfg(test)]
mod tests;

pub struct Receipt {
    pub generation: String,
    pub key: Key,
    pub before: State,
    pub action: Action,
}
impl State {
    // The transaction supplies maximal heads for the affected field only.
    pub fn compensate(&self, receipt: &Receipt, generation: &str, heads: &[Key]) -> Result<Self> {
        if generation.is_empty()
            || generation != receipt.generation
            || heads != std::slice::from_ref(&receipt.key)
            || self.version != 2
            || receipt.before.version != 2
        {
            return Err("stale undo");
        }
        let mut next = self.clone();
        let old = &receipt.before;
        match receipt.action {
            Action::Flag(flag, _) => match flag {
                Flag::Done => next.done = old.done,
                Flag::Archived => next.archived = old.archived,
                Flag::Dismissed => next.dismissed = old.dismissed,
                Flag::Suspended => next.suspended = old.suspended,
                Flag::Removed => next.removed = old.removed,
            },
            Action::Priority(_) => next.priority = old.priority,
            _ => next.intent = old.intent.clone(),
        }
        Ok(next)
    }
}
