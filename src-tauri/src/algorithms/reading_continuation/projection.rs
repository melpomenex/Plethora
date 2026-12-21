use super::{instant, Offer, Phase, Result};
use std::{cmp::Ordering, collections::HashMap, sync::Arc};

type Row = Arc<Offer>;
fn release(row: &Offer) -> Option<i64> {
    let i = &row.state.intent;
    i.gate.as_ref().map(|g| g.at).max(i.skip)
}

// One handle per document per lane. Rows are immutable metadata shared by
// these heaps and the projection map, never renderer content.
struct Heap {
    rows: Vec<Row>,
    handles: HashMap<String, usize>,
    compare: fn(&Offer, &Offer) -> Ordering,
}
impl Heap {
    fn new(compare: fn(&Offer, &Offer) -> Ordering) -> Self {
        Self {
            rows: vec![],
            handles: HashMap::new(),
            compare,
        }
    }
    fn less(&self, i: usize, j: usize) -> bool {
        (self.compare)(&self.rows[i], &self.rows[j]).is_lt()
    }
    fn swap(&mut self, i: usize, j: usize) {
        self.rows.swap(i, j);
        *self.handles.get_mut(&self.rows[i].id).unwrap() = i;
        *self.handles.get_mut(&self.rows[j].id).unwrap() = j;
    }
    fn up(&mut self, mut i: usize) {
        while i > 0 && self.less(i, (i - 1) / 2) {
            self.swap(i, (i - 1) / 2);
            i = (i - 1) / 2;
        }
    }
    fn down(&mut self, mut i: usize) {
        while 2 * i + 1 < self.rows.len() {
            let mut child = 2 * i + 1;
            if child + 1 < self.rows.len() && self.less(child + 1, child) {
                child += 1
            }
            if !self.less(child, i) {
                break;
            }
            self.swap(child, i);
            i = child;
        }
    }
    fn add(&mut self, row: &Row, building: bool) {
        let i = self.rows.len();
        self.handles.insert(row.id.clone(), i);
        self.rows.push(row.clone());
        if !building {
            self.up(i)
        }
    }
    fn remove(&mut self, id: &str) {
        let Some(i) = self.handles.remove(id) else {
            return;
        };
        self.rows.swap_remove(i);
        if i == self.rows.len() {
            return;
        }
        *self.handles.get_mut(&self.rows[i].id).unwrap() = i;
        if i > 0 && self.less(i, (i - 1) / 2) {
            self.up(i)
        } else {
            self.down(i)
        }
    }
}
const FUTURE: usize = 0;
const DEMOTED: usize = 1;
const FAIR: usize = 2;
const PRIORITY: usize = 3;
const RESUME: usize = 4;
fn heaps() -> [Heap; 5] {
    [
        Heap::new(|a, b| release(a).cmp(&release(b))),
        Heap::new(|a, b| a.state.intent.demoted.cmp(&b.state.intent.demoted)),
        Heap::new(|a, b| a.compare(b, Phase::F, i64::MAX)),
        Heap::new(|a, b| a.compare(b, Phase::P, i64::MAX)),
        Heap::new(|a, b| a.compare(b, Phase::R, i64::MAX)),
    ]
}
pub struct Projection {
    rows: HashMap<String, Row>,
    lanes: [Heap; 5],
    now: i64,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum OfferLane {
    Resume,
    Fair,
    Priority,
}

impl Projection {
    pub fn new(rows: impl IntoIterator<Item = Offer>, now: i64) -> Result<Self> {
        let mut result = Self {
            rows: rows
                .into_iter()
                .map(|r| (r.id.clone(), Arc::new(r)))
                .collect(),
            lanes: heaps(),
            now: instant(now)?,
        };
        result.rebuild();
        Ok(result)
    }
    fn rebuild(&mut self) {
        self.lanes = heaps();
        for row in self.rows.values() {
            Self::index(&mut self.lanes, row, self.now, true)
        }
        for lane in &mut self.lanes {
            for i in (0..lane.rows.len() / 2).rev() {
                lane.down(i)
            }
        }
    }
    fn index(lanes: &mut [Heap; 5], row: &Row, now: i64, building: bool) {
        if !row.eligible(i64::MAX) {
            return;
        }
        if release(row) > Some(now) {
            lanes[FUTURE].add(row, building);
            return;
        }
        lanes[FAIR].add(row, building);
        if row.state.intent.demoted > Some(now) {
            lanes[DEMOTED].add(row, building);
            return;
        }
        lanes[PRIORITY].add(row, building);
        if row.state.intent.resume.is_some() && !row.consumed {
            lanes[RESUME].add(row, building)
        }
    }
    fn detach(&mut self, id: &str) {
        for lane in &mut self.lanes {
            lane.remove(id)
        }
    }
    pub fn remove(&mut self, id: &str) {
        self.detach(id);
        self.rows.remove(id);
    }
    pub fn update(&mut self, row: Offer) {
        self.detach(&row.id);
        let row = Arc::new(row);
        Self::index(&mut self.lanes, &row, self.now, false);
        self.rows.insert(row.id.clone(), row);
    }
    pub fn advance(&mut self, now: i64) -> Result<()> {
        let old = self.now;
        self.now = instant(now)?;
        if now < old {
            self.rebuild();
            return Ok(());
        }
        // Cap repeated heap repairs at the linear cost of a mass release.
        let threshold = self.rows.len() / (self.rows.len() + 2).ilog2() as usize;
        for _ in 0..=threshold {
            let row = self.lanes[FUTURE]
                .rows
                .first()
                .filter(|r| release(r) <= Some(now))
                .or_else(|| {
                    self.lanes[DEMOTED]
                        .rows
                        .first()
                        .filter(|r| r.state.intent.demoted <= Some(now))
                });
            let Some(row) = row.cloned() else {
                return Ok(());
            };
            self.detach(&row.id);
            Self::index(&mut self.lanes, &row, now, false);
        }
        self.rebuild();
        Ok(())
    }
    pub fn peek_with_lane(&self, p: Phase) -> Option<(&Row, OfferLane)> {
        let lanes = match p {
            Phase::R => [
                (RESUME, OfferLane::Resume),
                (PRIORITY, OfferLane::Priority),
                (FAIR, OfferLane::Fair),
            ],
            Phase::P => [
                (PRIORITY, OfferLane::Priority),
                (FAIR, OfferLane::Fair),
                (FAIR, OfferLane::Fair),
            ],
            Phase::F => [
                (FAIR, OfferLane::Fair),
                (FAIR, OfferLane::Fair),
                (FAIR, OfferLane::Fair),
            ],
        };
        lanes
            .into_iter()
            .find_map(|(i, lane)| self.lanes[i].rows.first().map(|r| (r, lane)))
    }
    pub fn peek(&self, p: Phase) -> Option<&Row> {
        self.peek_with_lane(p).map(|(r, _)| r)
    }
    pub fn preview_with_lanes(
        &mut self,
        mut phase: Phase,
        limit: usize,
    ) -> Vec<(String, OfferLane)> {
        let mut journal = vec![];
        for _ in 0..limit.min(10) {
            let Some((row, lane)) = self.peek_with_lane(phase) else {
                break;
            };
            let row = row.clone();
            self.detach(&row.id);
            journal.push((row, lane));
            phase = phase.successor();
        }
        for (row, _) in &journal {
            Self::index(&mut self.lanes, row, self.now, false)
        }
        journal
            .into_iter()
            .map(|(row, lane)| (row.id.clone(), lane))
            .collect()
    }
    pub fn preview(&mut self, phase: Phase, limit: usize) -> Vec<String> {
        self.preview_with_lanes(phase, limit)
            .into_iter()
            .map(|(id, _)| id)
            .collect()
    }
}
