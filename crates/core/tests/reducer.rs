// Ported from ../../tests/state.test.js — proves the Rust core matches the JS reducer.
use chapter_core::*;
use serde_json::{json, Value};
use std::collections::BTreeMap;

fn alice() -> Identity {
    Identity { id: "alice-identity-1234".into(), secret_hash: "alice-secret-hash".into() }
}
fn bob() -> Identity {
    Identity { id: "bob-identity-12345".into(), secret_hash: "bob-secret-hash".into() }
}
fn apply(s: &State, cmd: Value, id: &Identity, now: i64, newid: &str) -> State {
    apply_command(s, &cmd, id, now, &mut || newid.to_string()).unwrap()
}
fn err(s: &State, cmd: Value, id: &Identity, now: i64) -> CommandError {
    apply_command(s, &cmd, id, now, &mut || "x".to_string()).unwrap_err()
}
fn start() -> State {
    apply(&create_state(false, 0), json!({"type":"join","name":"Alice","persona":"lewis"}), &alice(), 1, "x")
}
fn utc_ms(y: i64, m: u32, d: u32) -> i64 {
    let yy = if m <= 2 { y - 1 } else { y };
    let era = (if yy >= 0 { yy } else { yy - 399 }) / 400;
    let yoe = yy - era * 400;
    let mi = (if m > 2 { m - 3 } else { m + 9 }) as i64;
    let doy = (153 * mi + 2) / 5 + d as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    (era * 146097 + doe - 719468) * 86_400_000
}
fn ids(s: &State) -> Vec<String> {
    ordered_notes(&s.topics[0].notes).into_iter().map(|n| n.id).collect()
}
fn bodies(s: &State) -> Vec<String> {
    ordered_notes(&s.topics[0].notes).into_iter().map(|n| n.body).collect()
}
fn cols(s: &State) -> BTreeMap<String, f64> {
    s.topics[0].notes.iter().map(|n| (n.id.clone(), n.column.unwrap_or(f64::NAN))).collect()
}

#[test]
fn members_cannot_claim_another_identity_and_secrets_are_not_broadcast() {
    let s = start();
    assert_eq!(s.members[0].secret_hash.as_deref(), Some("alice-secret-hash"));
    assert!(public_state(&s).members[0].secret_hash.is_none());
    let imposter = Identity { id: "alice-identity-1234".into(), secret_hash: "wrong".into() };
    let e = err(&s, json!({"type":"join","name":"Imposter"}), &imposter, 2);
    assert!(e.message.contains("another participant"), "{}", e.message);
}

#[test]
fn contributions_reactions_replies_and_themes_survive() {
    let mut s = start();
    s = apply(&s, json!({"type":"add-note","topicId":"first-gathering","body":"A question worth keeping","kind":"question"}), &alice(), 2, "note-1");
    s = apply(&s, json!({"type":"reaction","topicId":"first-gathering","noteId":"note-1","reaction":"heart"}), &alice(), 3, "x");
    assert_eq!(s.topics[0].notes[0].reactions.heart, vec!["alice-identity-1234".to_string()]);
    s = apply(&s, json!({"type":"reaction","topicId":"first-gathering","noteId":"note-1","reaction":"heart"}), &alice(), 4, "x");
    assert!(s.topics[0].notes[0].reactions.heart.is_empty());
    s = apply(&s, json!({"type":"save-theme","topicId":"first-gathering","noteId":"note-1"}), &alice(), 5, "theme-1");
    assert_eq!(s.themes[0].note_id.as_deref(), Some("note-1"));
    assert_eq!(s.themes[0].title, "A question worth keeping");
    let e = err(&s, json!({"type":"save-theme","topicId":"first-gathering","noteId":"note-1"}), &alice(), 6);
    assert!(e.message.contains("already saved"), "{}", e.message);
}

#[test]
fn edits_check_ownership_and_reject_stale_revisions() {
    let mut s = start();
    s = apply(&s, json!({"type":"add-note","topicId":"first-gathering","body":"Original"}), &alice(), 2, "note-1");
    s = apply(&s, json!({"type":"join","name":"Bob"}), &bob(), 3, "x");
    let edit = json!({"type":"edit-note","topicId":"first-gathering","noteId":"note-1","revision":1,"body":"Revised"});
    assert!(err(&s, edit.clone(), &bob(), 4).message.contains("own contributions"));
    s = apply(&s, edit.clone(), &alice(), 5, "x");
    assert_eq!(s.topics[0].notes[0].body, "Revised");
    assert!(err(&s, edit, &alice(), 6).message.contains("another window"));
}

#[test]
fn deletion_is_reversible_and_rejected_writes_leave_state_unchanged() {
    let mut s = start();
    s = apply(&s, json!({"type":"add-note","topicId":"first-gathering","body":"Keep me"}), &alice(), 2, "note-1");
    s = apply(&s, json!({"type":"delete-note","topicId":"first-gathering","noteId":"note-1"}), &alice(), 3, "x");
    assert!(s.topics[0].notes[0].deleted);
    s = apply(&s, json!({"type":"restore-note","topicId":"first-gathering","noteId":"note-1"}), &alice(), 4, "x");
    assert!(!s.topics[0].notes[0].deleted);
    let before = serde_json::to_string(&s).unwrap();
    let _ = err(&s, json!({"type":"add-note","topicId":"first-gathering","body":""}), &alice(), 5);
    assert_eq!(serde_json::to_string(&s).unwrap(), before);
}

#[test]
fn sketches_and_links_reject_malformed_or_executable_content() {
    assert_eq!(safe_url("javascript:alert(1)"), "");
    assert_eq!(safe_url("https://example.com"), "https://example.com/");
    // JS uses Infinity; a coordinate outside 0..1 exercises the same validation.
    assert!(normalize_drawing(&json!([{"points":[[5.0,0.0]],"color":"red"}])).unwrap_err().message.contains("coordinates"));
    assert!(normalize_drawing(&json!([])).unwrap_err().message.contains("Draw something"));
    assert_eq!(normalize_drawing(&json!([{"points":[[0.1,0.2]],"color":"bad"}])).unwrap()[0].color, "#293d35");
}

#[test]
fn gatherings_carry_dates_ideas_scheduled_rescheduled_removed() {
    let mut s = apply(&create_state(false, utc_ms(2026, 11, 12)), json!({"type":"join","name":"Alice","persona":"lewis"}), &alice(), 1, "x");
    assert_eq!(s.topics[0].date, "2026-11-12");
    s = apply(&s, json!({"type":"create-topic","title":"Advent","date":"2026-12-03"}), &alice(), 2, "advent");
    assert_eq!(s.topics.last().unwrap().date, "2026-12-03");
    assert!(err(&s, json!({"type":"create-topic","title":"Bad","date":"2026-13-40"}), &alice(), 3).message.contains("choose a date"));
    s = apply(&s, json!({"type":"reschedule-topic","topicId":"advent","date":"2026-12-10"}), &alice(), 4, "x");
    assert_eq!(s.topics.last().unwrap().date, "2026-12-10");
    s = apply(&s, json!({"type":"save-theme","title":"Forgiveness"}), &alice(), 5, "idea");
    s = apply(&s, json!({"type":"schedule-theme","themeId":"idea","date":"2027-01-07"}), &alice(), 6, "forgiveness");
    assert_eq!(s.themes[0].status, "planned");
    assert_eq!(s.themes[0].topic_id.as_deref(), Some("forgiveness"));
    assert_eq!(s.topics.last().unwrap().title, "Forgiveness");
    assert_eq!(s.topics.last().unwrap().date, "2027-01-07");
    s = apply(&s, json!({"type":"delete-theme","themeId":"idea"}), &alice(), 7, "x");
    assert_eq!(s.themes.len(), 0);
}

#[test]
fn gatherings_time_place_reading_series_cancel_restore() {
    let mut s = apply(&create_state(false, utc_ms(2026, 11, 12)), json!({"type":"join","name":"Alice","persona":"lewis"}), &alice(), 1, "x");
    let mut i = 0;
    s = apply_command(
        &s,
        &json!({"type":"create-topic","title":"Romans","date":"2026-11-19","time":"19:30","place":"Leah\u{2019}s house","reading":"Romans 12","weeks":3}),
        &alice(),
        2,
        &mut || { let id = format!("w{}", i); i += 1; id },
    )
    .unwrap();
    assert_eq!(s.topics[1..].iter().map(|t| t.date.clone()).collect::<Vec<_>>(), ["2026-11-19", "2026-11-26", "2026-12-03"]);
    assert_eq!(s.topics[1].place.as_deref(), Some("Leah\u{2019}s house"));
    assert_eq!(s.topics[1].time.as_deref(), Some("19:30"));
    assert_eq!(s.topics[2].series, Some(Series { id: "w0".into(), n: 2, of: 3 }));
    assert!(err(&s, json!({"type":"update-topic","topicId":"w0","title":"Romans","date":"2026-11-19","time":"25:00"}), &alice(), 3).message.contains("choose a time"));
    s = apply(&s, json!({"type":"update-topic","topicId":"w0","title":"Romans 12","date":"2026-11-20","time":"","place":"","reading":"Romans 12:1-8"}), &alice(), 4, "x");
    assert_eq!(s.topics[1].title, "Romans 12");
    assert_eq!(s.topics[1].date, "2026-11-20");
    assert_eq!(s.topics[1].reading.as_deref(), Some("Romans 12:1-8"));
    s = apply(&s, json!({"type":"delete-topic","topicId":"w1"}), &alice(), 5, "x");
    assert!(s.topics[2].deleted);
    s = apply(&s, json!({"type":"restore-topic","topicId":"w1"}), &alice(), 6, "x");
    assert!(!s.topics[2].deleted);
}

#[test]
fn everyone_answers_for_themselves() {
    let mut s = apply(&start(), json!({"type":"join","name":"Bob"}), &bob(), 2, "x");
    let mut say = |answer: Value, who: Identity| {
        s = apply(&s, json!({"type":"attend","topicId":"first-gathering","answer":answer}), &who, 3, "x");
        s.topics[0].attending.clone().map(|a| (a.yes, a.no))
    };
    let (a, b) = (alice().id, bob().id);
    assert_eq!(say(json!("yes"), alice()), Some((vec![a.clone()], vec![])));
    assert_eq!(say(json!("yes"), alice()), Some((vec![a.clone()], vec![])));
    assert_eq!(say(json!("yes"), bob()), Some((vec![a.clone(), b.clone()], vec![])));
    assert_eq!(say(json!("no"), alice()), Some((vec![b.clone()], vec![a])));
    assert_eq!(say(json!(null), alice()), Some((vec![b], vec![])));
    assert_eq!(say(json!(null), bob()), None);
    for bad in [json!({"type":"attend","topicId":"first-gathering"}), json!({"type":"attend","topicId":"first-gathering","answer":"maybe"})] {
        assert!(err(&s, bad, &alice(), 4).message.contains("whether you are coming"));
    }
}

#[test]
fn another_day_asks_everyone_again() {
    let mut s = apply(&start(), json!({"type":"create-topic","title":"BBQ","date":"2026-12-27"}), &alice(), 2, "b0");
    let yes = json!({"type":"attend","topicId":"b0","answer":"yes"});
    s = apply(&s, yes.clone(), &alice(), 3, "x");
    s = apply(&s, json!({"type":"update-topic","topicId":"b0","title":"BBQ","date":"2026-12-27","time":"17:00","place":"Thomas\u{2019}s house"}).clone(), &alice(), 4, "x");
    assert!(s.topics[1].attending.is_some());
    s = apply(&s, json!({"type":"update-topic","topicId":"b0","title":"BBQ","date":"2026-12-28"}), &alice(), 5, "x");
    assert_eq!(s.topics[1].attending, None);
    s = apply(&s, yes, &alice(), 6, "x");
    s = apply(&s, json!({"type":"reschedule-topic","topicId":"b0","date":"2026-12-29"}), &alice(), 7, "x");
    assert_eq!(s.topics[1].attending, None);
}

#[test]
fn notes_answer_questions_and_keep_a_shared_order() {
    let mut s = start();
    let mut c = 0;
    let mut nextid = |s: &State, cmd: Value, now: i64| -> State {
        let out = apply_command(s, &cmd, &alice(), now, &mut || { let id = format!("n{}", c); c += 1; id }).unwrap();
        out
    };
    s = nextid(&s, json!({"type":"add-note","topicId":"first-gathering","kind":"question","body":"Why?"}), 2);
    s = nextid(&s, json!({"type":"add-note","topicId":"first-gathering","kind":"thought","body":"A"}), 3);
    s = nextid(&s, json!({"type":"add-note","topicId":"first-gathering","kind":"thought","body":"B"}), 4);
    s = nextid(&s, json!({"type":"add-note","topicId":"first-gathering","kind":"thought","body":"C"}), 5);
    s = nextid(&s, json!({"type":"add-note","topicId":"first-gathering","kind":"thought","body":"Because","questionId":"n0"}), 9);
    assert_eq!(s.topics[0].notes.last().unwrap().question_id.as_deref(), Some("n0"));
    assert!(err(&s, json!({"type":"add-note","topicId":"first-gathering","kind":"thought","body":"x","questionId":"n1"}), &alice(), 10).message.contains("question could not be found"));
    s = apply(&s, json!({"type":"move-note","topicId":"first-gathering","noteId":"n3","index":0}), &alice(), 11, "x");
    assert_eq!(bodies(&s), ["C", "Because", "B", "A"]);
    s = nextid(&s, json!({"type":"add-note","topicId":"first-gathering","kind":"thought","body":"D"}), 20);
    assert_eq!(bodies(&s)[0], "D");
    assert!(err(&s, json!({"type":"move-note","topicId":"first-gathering","noteId":"n0","index":0}), &alice(), 21).message.contains("own order"));
}

#[test]
fn newest_default_anchored_moves_survive_arrivals_reject_missing() {
    let mut s = start();
    let add = |s: &State, id: &str, at: i64| apply(s, json!({"type":"add-note","topicId":"first-gathering","body":id}), &alice(), at, id);
    s = add(&s, "a", 2);
    s = add(&s, "b", 3);
    s = add(&s, "c", 4);
    assert_eq!(ids(&s), ["c", "b", "a"]);
    s = add(&s, "d", 5);
    s = apply(&s, json!({"type":"move-note","topicId":"first-gathering","noteId":"a","beforeId":"b"}), &alice(), 6, "x");
    assert_eq!(ids(&s), ["d", "c", "a", "b"]);
    s = add(&s, "e", 7);
    assert_eq!(ids(&s), ["e", "d", "c", "a", "b"]);
    s = apply(&s, json!({"type":"move-note","topicId":"first-gathering","noteId":"e","beforeId":Value::Null}), &alice(), 8, "x");
    assert_eq!(ids(&s), ["d", "c", "a", "b", "e"]);
    s = apply(&s, json!({"type":"delete-note","topicId":"first-gathering","noteId":"b"}), &alice(), 9, "x");
    let before = serde_json::to_string(&s).unwrap();
    assert!(err(&s, json!({"type":"move-note","topicId":"first-gathering","noteId":"a","beforeId":"b"}), &alice(), 10).message.contains("position changed"));
    assert_eq!(serde_json::to_string(&s).unwrap(), before);
    s = apply(&s, json!({"type":"restore-note","topicId":"first-gathering","noteId":"b"}), &alice(), 11, "x");
    assert_eq!(ids(&s), ["d", "c", "a", "b", "e"]);
}

#[test]
fn spatial_moves_preserve_column_and_leave_others() {
    let mut s = start();
    for (i, id) in ["a", "b", "c", "d"].iter().enumerate() {
        s = apply(&s, json!({"type":"add-note","topicId":"first-gathering","body":id}), &alice(), i as i64 + 2, id);
    }
    let placements = json!([{"id":"a","column":0},{"id":"b","column":0.5},{"id":"c","column":1},{"id":"d","column":0}]);
    let mv = json!({"type":"move-note","topicId":"first-gathering","noteId":"a","beforeId":"c","column":1,"columnCount":3,"placements":placements});
    s = apply(&s, mv.clone(), &alice(), 6, "x");
    assert_eq!(cols(&s), BTreeMap::from([("a".into(), 1.0), ("b".into(), 0.5), ("c".into(), 1.0), ("d".into(), 0.0)]));
    assert_eq!(
        ordered_notes(&s.topics[0].notes).into_iter().filter(|n| n.column == Some(1.0)).map(|n| n.id).collect::<Vec<_>>(),
        ["a", "c"]
    );
    let mut mv2 = mv.as_object().unwrap().clone();
    mv2.insert("noteId".into(), json!("b"));
    mv2.insert("beforeId".into(), Value::Null);
    mv2.insert("column".into(), json!(0));
    s = apply(&s, Value::Object(mv2), &alice(), 7, "x");
    assert_eq!(cols(&s), BTreeMap::from([("a".into(), 1.0), ("b".into(), 0.0), ("c".into(), 1.0), ("d".into(), 0.0)]));
    s = apply(&s, json!({"type":"move-note","topicId":"first-gathering","noteId":"c","beforeId":"d"}), &alice(), 8, "x");
    assert_eq!(cols(&s), BTreeMap::from([("a".into(), 1.0), ("b".into(), 0.0), ("c".into(), 1.0), ("d".into(), 0.0)]));
    s = apply(&s, json!({"type":"add-note","topicId":"first-gathering","body":"new"}), &alice(), 10, "new");
    assert_eq!(s.topics[0].notes.last().unwrap().column, Some(0.5));
    assert_eq!(ordered_notes(&s.topics[0].notes)[0].id, "new");
}

#[test]
fn empty_column_moves_and_placement_validation_are_atomic() {
    let mut s = start();
    s = apply(&s, json!({"type":"add-note","topicId":"first-gathering","body":"only card"}), &alice(), 2, "a");
    let base = json!({"type":"move-note","topicId":"first-gathering","noteId":"a","beforeId":Value::Null,"column":1,"columnCount":3,"placements":[{"id":"a","column":0}]});
    s = apply(&s, base.clone(), &alice(), 3, "x");
    assert_eq!(s.topics[0].notes[0].column, Some(1.0));
    let before = serde_json::to_string(&s).unwrap();
    // null stands in for NaN / Infinity, which JSON cannot carry.
    let invalids = [
        json!({"column":-1}),
        json!({"column":2}),
        json!({"column":Value::Null}),
        json!({"columnCount":1}),
        json!({"placements":[{"id":"a","column":Value::Null}]}),
        json!({"placements":[{"id":"a","column":0},{"id":"a","column":1}]}),
        json!({"beforeId":"missing"}),
    ];
    for inv in invalids {
        let mut cmd = base.as_object().unwrap().clone();
        for (k, v) in inv.as_object().unwrap() {
            cmd.insert(k.clone(), v.clone());
        }
        assert!(apply_command(&s, &Value::Object(cmd), &alice(), 4, &mut || "x".to_string()).is_err());
        assert_eq!(serde_json::to_string(&s).unwrap(), before);
    }
}
