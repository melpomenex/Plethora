// Compile this differential driver against the production native module.
#[path = "../../../../src-tauri/src/algorithms/reading_continuation/mod.rs"]
mod reading;
use reading::{
    calendar::{Calendar, Gate, Zone},
    projection::Projection,
    Action, Flag, Key, Offer, Phase, State,
};
use serde_json::Value;
use std::{fs, path::Path};
const DAY: i64 = 86400000;
fn key(n: u64) -> Key {
    Key(n, "actor".into(), n)
}
fn row(i: usize, p: &Value, t: u64, day: i64, c: &Calendar) -> Offer {
    let mut state = State {
        priority: p.as_u64().unwrap() as u8,
        ..State::default()
    };
    state.intent.gate = Some(Gate {
        day: c.local(day * DAY).unwrap(),
        zone: "UTC".into(),
        at: day * DAY,
    });
    Offer {
        id: i.to_string(),
        ticket: key(t),
        state,
        live: true,
        allowed: true,
        matches: true,
        repair: false,
        consumed: false,
    }
}
fn replay(dir: &Path, name: &str) -> usize {
    let zone = Zone {
        name: "UTC".into(),
        version: "test".into(),
        from: -DAY,
        until: 200 * DAY,
        offsets: vec![(-DAY, 0)],
    };
    let mut c = Calendar::new(0, &zone).unwrap();
    let data = fs::read_to_string(dir.join(format!("{name}.jsonl"))).unwrap();
    let mut lines = data
        .lines()
        .map(|line| serde_json::from_str::<Value>(line).unwrap());
    let start = lines.next().unwrap();
    let cap = start[1].as_u64().unwrap();
    let mut rows: Vec<_> = start[2]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
        .map(|(i, p)| row(i, p, i as u64, 0, &c))
        .collect();
    let mut clock = rows.len() as u64;
    let mut index = Projection::new(rows.clone(), 0).unwrap();
    let mut phases = [Phase::R; 2];
    let (mut day, mut slot, mut device, mut count) = (0, 0, 0, 0);
    for e in lines {
        let i = e[1].as_u64().unwrap() as usize;
        match e[0].as_str().unwrap() {
            "import" => {
                for p in e[2].as_array().unwrap() {
                    clock += 1;
                    let r = row(rows.len(), p, clock, i as i64, &c);
                    index.update(r.clone());
                    rows.push(r)
                }
            }
            "day" => {
                day = i as i64;
                slot = 0;
                device = if name == "devices" { i % 2 } else { 0 };
                c = Calendar::new(day * DAY, &zone).unwrap();
                index.advance(c.now).unwrap()
            }
            "ahead" => {
                let action = Action::Pick(c.local(i as i64 * DAY).unwrap());
                rows[0].state = rows[0].state.decide(&action, &c, key(clock)).unwrap();
                rows[0].state.done = e[2].as_bool().unwrap();
                index.update(rows[0].clone());
            }
            "offer" => {
                let mut winner = (**index.peek(phases[device]).unwrap()).clone();
                assert_eq!(winner.id, i.to_string(), "{name} day {day} slot {slot}");
                if name == "devices" && slot == 0 && day % 5 == 0 {
                    phases[1 - device] = phases[1 - device].successor()
                }
                phases[device] = phases[device].successor();
                slot += 1;
                count += 1;
                clock += 1;
                winner.ticket = key(clock);
                let done = e[6].as_bool().unwrap();
                let skip = e[3].as_i64().unwrap();
                let action = if done {
                    Action::Flag(Flag::Done, true)
                } else if skip == day + 1 {
                    Action::Skip
                } else {
                    Action::Continue
                };
                winner.state = winner.state.decide(&action, &c, key(clock)).unwrap();
                winner.consumed = done;
                let intent = &winner.state.intent;
                assert_eq!(
                    intent.gate.as_ref().unwrap().at,
                    e[2].as_i64().unwrap() * DAY
                );
                assert_eq!(intent.skip.unwrap_or(0).max(c.now), skip.max(day) * DAY);
                assert_eq!(
                    intent.demoted.unwrap_or(0).max(c.now),
                    e[5].as_i64().unwrap().max(day) * DAY
                );
                assert_eq!(
                    if done { None } else { intent.resume.clone() },
                    e[4].as_u64().map(key)
                );
                rows[i] = winner.clone();
                index.update(winner);
            }
            "end" => {
                assert_eq!(slot, i as u64);
                if slot < cap {
                    assert!(index.peek(phases[device]).is_none())
                }
            }
            _ => panic!("unknown event"),
        }
    }
    count
}
fn main() {
    let path = std::env::args().nth(1).expect("trace directory");
    let dir = Path::new(&path);
    let reference = include_str!("results.csv");
    assert_eq!(
        reference,
        fs::read_to_string(dir.join("results.csv")).unwrap()
    );
    for line in reference.lines().skip(1) {
        let cols: Vec<_> = line.split(',').collect();
        if cols[1] == "E" {
            let count = replay(dir, cols[0]);
            assert_eq!(count, cols[3].parse::<usize>().unwrap());
            println!("{} {} matched", cols[0], count);
        }
    }
}
