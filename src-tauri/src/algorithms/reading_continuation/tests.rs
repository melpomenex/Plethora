use super::*;
use calendar::{legacy_instant, Zone};

const DATA: &str = include_str!(
    "../../../../openspec/changes/replace-document-ratings-with-reading-continuation/vectors.json"
);

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Cases {
    version: u8,
    zones: Vec<Zone>,
    actions: Vec<Decision>,
    selection: Vec<Selection>,
    legacy: Vec<(String, Option<i64>)>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Decision {
    now: i64,
    zone: usize,
    action: Action,
    gate: Option<i64>,
    expected: Option<i64>,
    skip: Option<i64>,
    demoted: Option<i64>,
    #[serde(default)]
    invalid: bool,
    #[serde(default)]
    blocked: bool,
}
type Row = (
    String,
    u8,
    u64,
    Option<u64>,
    Option<i64>,
    Option<i64>,
    Option<i64>,
);
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Selection {
    now: i64,
    #[serde(default)]
    phase: Phase,
    rows: Vec<Row>,
    expected: Vec<String>,
    #[serde(default)]
    seen: HashSet<String>,
    #[serde(default)]
    consumed: HashSet<String>,
    limit: Option<usize>,
}
fn load(data: &str) -> Result<Cases> {
    let v: Cases = serde_json::from_str(data).map_err(|_| "invalid vectors")?;
    if v.version != 2
        || v.actions.is_empty()
        || v.selection.is_empty()
        || v.actions.iter().any(|a| a.zone >= v.zones.len())
        || v.selection.iter().any(|s| {
            s.rows
                .iter()
                .any(|r| r.1 > 100 || r.0.is_empty() || r.3.is_some() && r.4.is_none())
        })
    {
        return Err("invalid vectors");
    }
    Ok(v)
}
fn key(n: u64) -> Key {
    Key(n, "actor".into(), n)
}
fn gate(at: i64) -> Gate {
    Gate {
        at,
        day: "1970-01-01".into(),
        zone: "UTC".into(),
    }
}
#[test]
fn shared_contract() {
    assert!(load(&DATA.replacen("\"version\": 2", "\"version\": 3", 1)).is_err());
    assert!(load(&DATA.replacen(
        "\"version\": 2,",
        "\"version\": 2, \"extraField\": true,",
        1
    ))
    .is_err());
    assert!(load(&DATA.replacen("\"Continue\"", "\"Rate\"", 1)).is_err());
    let mut parsed: serde_json::Value = serde_json::from_str(DATA).unwrap();
    let empty_actions = {
        let mut c = parsed.clone();
        c["actions"] = serde_json::json!([]);
        c.to_string()
    };
    assert!(load(&empty_actions).is_err());
    let empty_selection = {
        let mut c = parsed.clone();
        c["selection"] = serde_json::json!([]);
        c.to_string()
    };
    assert!(load(&empty_selection).is_err());
    let bad_zone = {
        let mut c = parsed.clone();
        c["actions"][0]["zone"] = serde_json::json!(999);
        c.to_string()
    };
    assert!(load(&bad_zone).is_err());
    let bad_priority = {
        let mut c = parsed.clone();
        c["selection"][0]["rows"][0][1] = serde_json::json!(101);
        c.to_string()
    };
    assert!(load(&bad_priority).is_err());
    let empty_id = {
        let mut c = parsed.clone();
        c["selection"][0]["rows"][0][0] = serde_json::json!("");
        c.to_string()
    };
    assert!(load(&empty_id).is_err());
    let token_without_gate = {
        parsed["selection"][0]["rows"][0][3] = serde_json::json!(1);
        parsed["selection"][0]["rows"][0][4] = serde_json::Value::Null;
        parsed.to_string()
    };
    assert!(load(&token_without_gate).is_err());
    let v = load(DATA).unwrap();
    for (value, expected) in v.legacy {
        assert_eq!(legacy_instant(&value).ok(), expected, "{value}")
    }
    for d in v.actions {
        let c = Calendar::new(d.now, &v.zones[d.zone]).unwrap();
        let mut s = State {
            done: d.blocked,
            ..State::default()
        };
        if let Action::Flag(flag, _) = d.action {
            s = s
                .decide(&Action::Flag(flag, d.blocked), &c, key(0))
                .unwrap()
        }
        s.intent.gate = d.gate.map(gate);
        s.intent.source = d.gate.map(|_| Source::Manual);
        let result = s.decide(&d.action, &c, key(1));
        assert_eq!(result.is_err(), d.invalid, "{:?}", d.action);
        if let Ok(out) = result {
            assert_eq!(
                out.intent.gate.as_ref().map(|g| g.at),
                d.expected,
                "{:?}",
                d.action
            );
            assert_eq!((out.intent.skip, out.intent.demoted), (d.skip, d.demoted));
            match d.action {
                Action::Priority(p) => assert_eq!(out.priority, p),
                Action::Flag(f, value) => {
                    assert_eq!(
                        serde_json::to_value(&out).unwrap()
                            [serde_json::to_value(f).unwrap().as_str().unwrap()],
                        value
                    );
                    assert_eq!(s.intent, out.intent)
                }
                Action::Skip => assert!(out.intent.resume.is_none()),
                _ => {
                    assert_eq!(out.intent.resume, Some(key(1)));
                    assert_eq!(out.done, s.done)
                }
            }
        }
    }
    for s in v.selection {
        let rows = s
            .rows
            .into_iter()
            .map(|(id, priority, ticket, token, g, skip, demoted)| Offer {
                consumed: s.consumed.contains(&id),
                id,
                ticket: key(ticket),
                state: State {
                    priority,
                    intent: Intent {
                        gate: g.map(gate),
                        resume: token.map(key),
                        skip,
                        demoted,
                        source: None,
                    },
                    ..Default::default()
                },
                live: true,
                allowed: true,
                matches: true,
                repair: false,
            })
            .collect::<Vec<_>>();
        assert_eq!(
            preview(&rows, s.phase, s.now, &s.seen, s.limit.unwrap_or(10)).unwrap(),
            s.expected
        );
    }
}
#[test]
fn undo_requires_one_matching_head() {
    let v = load(DATA).unwrap();
    let c = Calendar::new(0, &v.zones[0]).unwrap();
    let receipt = Receipt {
        generation: "g".into(),
        key: key(1),
        before: State::default(),
        action: Action::Continue,
    };
    let mut s = receipt.before.decide(&receipt.action, &c, key(1)).unwrap();
    s.priority = 0;
    assert_eq!(
        s.compensate(&receipt, "g", &[key(1)]).unwrap(),
        State {
            priority: 0,
            ..Default::default()
        }
    );
    assert!(s.compensate(&receipt, "g", &[key(1), key(2)]).is_err());
    assert!(s.compensate(&receipt, "g", &[key(2)]).is_err());
    assert!(s.compensate(&receipt, "other", &[key(1)]).is_err());
    assert_eq!(legacy_priority(true, Some(0.), Some(5.)), 0);
    assert_eq!(legacy_priority(false, Some(0.), Some(4.5)), 90);
}

#[test]
fn generated_decisions() {
    use std::io::Write;
    let v = load(DATA).unwrap();
    let c = Calendar::new(0, &v.zones[0]).unwrap();
    let mut seed = 0xc0ffee_u32;
    let mut output = std::env::var("READING_TRACES")
        .ok()
        .map(|path| std::io::BufWriter::new(std::fs::File::create(path + "/native").unwrap()));
    for _ in 0..10_000 {
        let mut s = State::default();
        for step in 1..=30 {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let action = match (seed >> 16) % 16 {
                0 => Action::Continue,
                1 => Action::Skip,
                2 => Action::Pick("1970-01-01".into()),
                3 => Action::Pick("1970-01-05".into()),
                4 => Action::Priority((seed % 101) as u8),
                5 => Action::Priority(0),
                n => Action::Flag(
                    [
                        Flag::Done,
                        Flag::Removed,
                        Flag::Suspended,
                        Flag::Archived,
                        Flag::Dismissed,
                    ][((n - 6) / 2) as usize],
                    n % 2 == 0,
                ),
            };
            let result = s.decide(&action, &c, key(step));
            if let Some(ref mut w) = output {
                serde_json::to_writer(&mut *w, &result.as_ref().ok()).unwrap();
                w.write_all(b"\n").unwrap()
            }
            if let Ok(out) = result {
                if matches!(action, Action::Skip) {
                    assert_eq!(out.intent.gate, s.intent.gate)
                }
                assert!(out.priority <= 100);
                s = out
            } else {
                assert!(!s.active() && matches!(action, Action::Skip | Action::Continue))
            }
        }
    }
}
#[test]
fn index_matches_scan() {
    let mut rows = (0..120)
        .map(|n| Offer {
            id: n.to_string(),
            ticket: key(n),
            state: State {
                priority: (n % 100) as u8,
                intent: Intent {
                    gate: Some(gate((n % 5) as i64)),
                    resume: (n % 2 == 1).then(|| key(n)),
                    skip: Some((n % 3) as i64),
                    demoted: Some((n % 7) as i64),
                    source: None,
                },
                ..Default::default()
            },
            live: true,
            allowed: true,
            matches: true,
            repair: false,
            consumed: false,
        })
        .collect::<Vec<_>>();
    let mut index = projection::Projection::new(rows.clone(), 0).unwrap();
    for n in 0..300 {
        let now = (n % 8) as i64;
        let i = n % rows.len();
        if n % 9 == 0 {
            index.remove(&rows.remove(i).id)
        } else {
            rows[i].state.priority = (n % 101) as u8;
            rows[i].matches = n % 3 != 0;
            rows[i].consumed = n % 2 == 0;
            index.update(rows[i].clone());
        }
        index.advance(now).unwrap();
        for p in [Phase::R, Phase::F, Phase::P] {
            let expected = preview(&rows, p, now, &HashSet::new(), 10).unwrap();
            assert_eq!(index.preview(p, 10), expected);
            assert_eq!(index.peek(p).map(|r| &r.id), expected.first());
        }
    }
}
