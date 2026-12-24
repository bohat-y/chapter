use crate::types::*;
use serde_json::Value;
use std::collections::HashSet;
use url::Url;

// ---- small helpers -------------------------------------------------------

fn fail(msg: &str) -> CommandError {
    CommandError::new(msg, 400)
}
fn get_str<'a>(cmd: &'a Value, key: &str) -> Option<&'a str> {
    cmd.get(key).and_then(|v| v.as_str())
}
fn has_key(cmd: &Value, key: &str) -> bool {
    cmd.get(key).is_some()
}

/// `text(value, max, required)` from the JS: trim, enforce presence and length.
fn text(v: Option<&str>, max: usize, required: bool) -> Result<String, CommandError> {
    match v {
        None => {
            if required {
                Err(fail("Please enter some text."))
            } else {
                Ok(String::new())
            }
        }
        Some(s) => {
            let t = s.trim();
            let len = t.chars().count();
            if (required && t.is_empty()) || len > max {
                Err(fail(&format!(
                    "Please use {}{} characters.",
                    if required { "1\u{2013}" } else { "at most " },
                    max
                )))
            } else {
                Ok(t.to_string())
            }
        }
    }
}

// A member's photo: a small inline data URL (PNG/JPEG/WebP, under 24 KB). Mirrors
// `avatarImage` in shared/state.js. Returns None for an absent or empty value.
fn avatar_image(value: Option<&str>) -> Result<Option<String>, CommandError> {
    let v = match value {
        Some(s) if !s.is_empty() => s,
        _ => return Ok(None),
    };
    const PREFIXES: [&str; 3] = [
        "data:image/png;base64,",
        "data:image/jpeg;base64,",
        "data:image/webp;base64,",
    ];
    let rest = PREFIXES.iter().find_map(|p| v.strip_prefix(p));
    let rest = match rest {
        Some(r) if !r.is_empty() => r,
        _ => return Err(fail("That photo could not be used. Try a PNG, JPEG or WebP.")),
    };
    if v.len() > 24000 {
        return Err(fail("That photo is too large — try a smaller crop."));
    }
    if !rest
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'+' || b == b'/' || b == b'=')
    {
        return Err(fail("That photo could not be used. Try a PNG, JPEG or WebP."));
    }
    Ok(Some(v.to_string()))
}

fn clock(v: Option<&str>) -> Result<String, CommandError> {
    let s = v.unwrap_or("");
    if s.is_empty() {
        return Ok(String::new());
    }
    let b = s.as_bytes();
    let ok = s.len() == 5
        && b[2] == b':'
        && b[..2].iter().all(|c| c.is_ascii_digit())
        && b[3..].iter().all(|c| c.is_ascii_digit())
        && s[0..2].parse::<u32>().map_or(false, |h| h <= 23)
        && s[3..5].parse::<u32>().map_or(false, |m| m <= 59);
    if ok {
        Ok(s.to_string())
    } else {
        Err(fail("Please choose a time."))
    }
}

// ---- dates (proleptic Gregorian, UTC) ------------------------------------

fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = (if y >= 0 { y } else { y - 399 }) / 400;
    let yoe = y - era * 400;
    let mi = (if m > 2 { m - 3 } else { m + 9 }) as i64;
    let doy = (153 * mi + 2) / 5 + d as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719468;
    let era = (if z >= 0 { z } else { z - 146096 }) / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = (if mp < 10 { mp + 3 } else { mp - 9 }) as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}
fn iso_from_days(days: i64) -> String {
    let (y, m, d) = civil_from_days(days);
    format!("{:04}-{:02}-{:02}", y, m, d)
}
/// YYYY-MM-DD for a UTC millisecond timestamp.
pub fn iso_day(ms: i64) -> String {
    iso_from_days(ms.div_euclid(86_400_000))
}
fn valid_ymd(s: &str) -> bool {
    let b = s.as_bytes();
    if s.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return false;
    }
    if !b[0..4].iter().all(|c| c.is_ascii_digit())
        || !b[5..7].iter().all(|c| c.is_ascii_digit())
        || !b[8..10].iter().all(|c| c.is_ascii_digit())
    {
        return false;
    }
    let (y, m, d) = (
        s[0..4].parse::<i64>().unwrap(),
        s[5..7].parse::<u32>().unwrap(),
        s[8..10].parse::<u32>().unwrap(),
    );
    if !(1..=12).contains(&m) || d < 1 {
        return false;
    }
    civil_from_days(days_from_civil(y, m, d)) == (y, m, d)
}
fn day(v: Option<&str>) -> Result<String, CommandError> {
    let s = v.unwrap_or("");
    if valid_ymd(s) {
        Ok(s.to_string())
    } else {
        Err(fail("Please choose a date."))
    }
}
fn add_days(value: &str, n: i64) -> String {
    let (y, m, d) = (
        value[0..4].parse::<i64>().unwrap(),
        value[5..7].parse::<u32>().unwrap(),
        value[8..10].parse::<u32>().unwrap(),
    );
    iso_from_days(days_from_civil(y, m, d) + n)
}

struct Details {
    time: String,
    place: String,
    reading: String,
}
fn details(cmd: &Value) -> Result<Details, CommandError> {
    Ok(Details {
        time: clock(get_str(cmd, "time"))?,
        place: text(Some(get_str(cmd, "place").unwrap_or("")), 80, false)?,
        reading: text(Some(get_str(cmd, "reading").unwrap_or("")), 120, false)?,
    })
}

// ---- urls, drawings ------------------------------------------------------

pub fn safe_url(value: &str) -> String {
    if value.is_empty() {
        return String::new();
    }
    match Url::parse(value) {
        Ok(u) if matches!(u.scheme(), "https" | "http") => u.as_str().to_string(),
        _ => String::new(),
    }
}

const PALETTE: [&str; 4] = ["#293d35", "#8e4145", "#8b9365", "#a58255"];

pub fn normalize_drawing(value: &Value) -> Result<Vec<Stroke>, CommandError> {
    let arr = match value.as_array() {
        Some(a) if a.len() <= 100 => a,
        _ => return Err(fail("This sketch has too many strokes.")),
    };
    let mut total = 0usize;
    let mut out = Vec::new();
    for s in arr {
        let pts = match s.get("points").and_then(|v| v.as_array()) {
            Some(p) if !p.is_empty() && p.len() <= 2000 => p,
            _ => return Err(fail("Invalid sketch stroke.")),
        };
        total += pts.len();
        if total > 8000 {
            return Err(fail("This sketch is too large. Try a simpler drawing."));
        }
        let color = s.get("color").and_then(|v| v.as_str()).unwrap_or("");
        let color = if PALETTE.contains(&color) { color } else { "#293d35" };
        let width = if s.get("width").and_then(|v| v.as_f64()) == Some(5.0) { 5.0 } else { 2.5 };
        let mut points = Vec::new();
        for p in pts {
            let pa = match p.as_array() {
                Some(a) if a.len() == 2 => a,
                _ => return Err(fail("Invalid drawing coordinates.")),
            };
            let (x, y) = match (pa[0].as_f64(), pa[1].as_f64()) {
                (Some(x), Some(y))
                    if x.is_finite() && y.is_finite() && (0.0..=1.0).contains(&x) && (0.0..=1.0).contains(&y) =>
                {
                    (x, y)
                }
                _ => return Err(fail("Invalid drawing coordinates.")),
            };
            points.push([(x * 10000.0).round() / 10000.0, (y * 10000.0).round() / 10000.0]);
        }
        out.push(Stroke { color: color.to_string(), width, points });
    }
    if total == 0 {
        return Err(fail("Draw something before saving."));
    }
    Ok(out)
}

fn valid_image(s: &str) -> bool {
    if s.len() > 250_000 {
        return false;
    }
    for p in [
        "data:image/png;base64,",
        "data:image/jpeg;base64,",
        "data:image/webp;base64,",
    ] {
        if let Some(rest) = s.strip_prefix(p) {
            return !rest.is_empty()
                && rest
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'+' || b == b'/' || b == b'=');
        }
    }
    false
}

// ---- ordering & columns --------------------------------------------------

fn valid_column(v: Option<f64>) -> bool {
    matches!(v, Some(x) if x.is_finite() && (0.0..=1.0).contains(&x))
}

/// The one shared sequence: newest first until a note is deliberately placed.
pub fn ordered_notes(notes: &[Note]) -> Vec<Note> {
    let mut v: Vec<&Note> = notes
        .iter()
        .filter(|n| !n.deleted && n.kind != "question")
        .collect();
    v.sort_by(|a, b| {
        a.order
            .unwrap_or(i64::MIN)
            .cmp(&b.order.unwrap_or(i64::MIN))
            .then_with(|| b.created_at.cmp(&a.created_at))
            .then_with(|| a.id.cmp(&b.id))
    });
    v.into_iter().cloned().collect()
}

fn vacant_column(notes: &[Note], count: i64) -> f64 {
    let n = count.max(1) as usize;
    let mut sizes = vec![0i64; n];
    for note in notes {
        if !note.deleted && note.kind != "question" && valid_column(note.column) {
            let idx = (note.column.unwrap() * (count - 1) as f64).round() as usize;
            if idx < sizes.len() {
                sizes[idx] += 1;
            }
        }
    }
    let min = *sizes.iter().min().unwrap_or(&0);
    let idx = sizes.iter().position(|&c| c == min).unwrap_or(0);
    idx as f64 / (count - 1) as f64
}

// ---- state construction --------------------------------------------------

fn new_note(id: &str, author_id: &str, kind: &str, body: &str, created_at: i64) -> Note {
    Note {
        id: id.to_string(),
        author_id: author_id.to_string(),
        kind: kind.to_string(),
        body: body.to_string(),
        created_at,
        revision: 1,
        reactions: Reactions::empty(),
        replies: vec![],
        question_id: None,
        order: None,
        column: None,
        drawing: None,
        sketch_labels: false,
        reference: None,
        url: None,
        image: None,
        edited_at: None,
        deleted: false,
    }
}

fn sample_circles() -> Vec<Stroke> {
    [0.39f64, 0.61]
        .iter()
        .map(|&cx| Stroke {
            color: "#293d35".to_string(),
            width: 2.5,
            points: (0..80)
                .map(|i| {
                    let t = i as f64 / 79.0 * std::f64::consts::PI * 2.0;
                    [cx + t.cos() * 0.2, 0.5 + t.sin() * 0.37]
                })
                .collect(),
        })
        .collect()
}

pub fn create_state(sample: bool, now: i64) -> State {
    let mut state = State {
        version: 1,
        revision: 0,
        name: if sample { "Thursday group" } else { "Our group" }.to_string(),
        created_at: now,
        members: vec![],
        topics: vec![],
        themes: vec![],
        updated_at: None,
        arranged_by: None,
    };
    let first = Topic {
        id: "first-gathering".to_string(),
        title: if sample { "Faith & belonging" } else { "First gathering" }.to_string(),
        date: iso_day(now),
        created_at: now,
        notes: vec![],
        time: None,
        place: None,
        reading: None,
        deleted: false,
        series: None,
        note_columns: None,
        attending: None,
    };
    state.topics.push(first);
    if !sample {
        return state;
    }

    let week = 7 * 86_400_000i64;
    state.members = vec![
        Member { id: "sample-mara".into(), name: "Mara".into(), persona: "chesterton".into(), secret_hash: None, joined_at: None, sample: true, tag: None, image: None },
        Member { id: "sample-leah".into(), name: "Leah".into(), persona: "augustine".into(), secret_hash: None, joined_at: None, sample: true, tag: None, image: None },
        Member { id: "sample-jonah".into(), name: "Jonah".into(), persona: "peter".into(), secret_hash: None, joined_at: None, sample: true, tag: None, image: None },
    ];
    let at = now - 600000;
    let mut q1 = new_note("sample-question-1", "sample-mara", "question", "Can we disagree and still belong?", at);
    let mut q2 = new_note("sample-question-2", "sample-leah", "question", "What is the difference between welcome and agreement?", at);
    let mut q3 = new_note("sample-question-3", "sample-jonah", "question", "Which questions are worth leaving open?", at);
    q1.reactions = Reactions::empty();
    let mut n1 = new_note("sample-note-1", "sample-mara", "thought", "Understanding is not the same as agreeing. There is room to listen before we decide.", at);
    n1.reactions = Reactions { heart: vec!["sample-leah".into(), "sample-jonah".into()], question: vec![], light: vec![] };
    let mut n2 = new_note("sample-note-2", "sample-leah", "thought", "Paul puts it plainly in Romans 12:18 \u{2014} as far as it depends on us.", at);
    n2.replies = vec![Reply { id: "sample-reply".into(), author_id: "sample-mara".into(), body: "And Ephesians 4:2-3 says how: humility, patience, bearing with one another.".into(), created_at: now - 500000 }];
    let mut sketch = new_note("sample-sketch", "sample-jonah", "sketch", "Some things overlap. Some things remain distinct.", at);
    sketch.drawing = Some(sample_circles());
    sketch.sketch_labels = true;
    let _ = (&mut q1, &mut q2, &mut q3);
    state.topics[0].notes = vec![q1, q2, q3, n1, n2, sketch];

    state.topics.insert(0, Topic {
        id: "sample-past".into(),
        title: "Hope in hard seasons".into(),
        date: iso_day(now - 2 * week),
        created_at: now - 2 * week,
        notes: vec![
            new_note("sample-past-1", "sample-jonah", "thought", "Psalm 42 keeps arguing with itself, and that felt honest.", now - 2 * week),
            new_note("sample-past-2", "sample-leah", "question", "Is hope a feeling or a decision?", now - 2 * week),
        ],
        time: None, place: None, reading: None, deleted: false, series: None, note_columns: None, attending: None,
    });
    state.topics.push(Topic {
        id: "sample-next".into(),
        title: "Doubt & certainty".into(),
        date: iso_day(now + week),
        created_at: now,
        notes: vec![new_note("sample-next-1", "sample-mara", "question", "What would Thomas say to us? (John 20:24-29)", at)],
        time: None, place: None, reading: None, deleted: false, series: None, note_columns: None, attending: None,
    });
    state.themes = vec![
        Theme { id: "sample-theme".into(), title: "Doubt & certainty".into(), status: "planned".into(), created_at: now, author_id: "sample-mara".into(), topic_id: Some("sample-next".into()), note_id: None },
        Theme { id: "sample-idea-1".into(), title: "Forgiveness that costs something".into(), status: "suggested".into(), created_at: now, author_id: "sample-leah".into(), topic_id: None, note_id: None },
        Theme { id: "sample-idea-2".into(), title: "The Psalms of lament".into(), status: "suggested".into(), created_at: now, author_id: "sample-jonah".into(), topic_id: None, note_id: None },
    ];
    state
}

pub fn public_state(state: &State) -> State {
    let mut s = state.clone();
    for m in &mut s.members {
        m.secret_hash = None;
    }
    s
}

fn id_ok(id: &str) -> bool {
    let n = id.chars().count();
    (12..=80).contains(&n) && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

// ---- the reducer ---------------------------------------------------------

/// Who can come depends on the day, so on another day everyone is asked again.
fn move_to(topic: &mut Topic, date: String) {
    if topic.date != date {
        topic.attending = None;
    }
    topic.date = date;
}

pub fn apply_command(
    original: &State,
    command: &Value,
    identity: &Identity,
    now: i64,
    uuid: &mut dyn FnMut() -> String,
) -> Result<State, CommandError> {
    let ctype = match command.get("type").and_then(|v| v.as_str()) {
        Some(t) => t,
        None => return Err(fail("Invalid action.")),
    };
    if !id_ok(&identity.id) || identity.secret_hash.is_empty() {
        return Err(CommandError::new("Please rejoin the gathering.", 403));
    }
    let mut state = original.clone();
    let member_idx = state.members.iter().position(|m| m.id == identity.id);

    if ctype == "join" {
        if let Some(i) = member_idx {
            if state.members[i].secret_hash.as_deref() != Some(identity.secret_hash.as_str()) {
                return Err(CommandError::new("This identity belongs to another participant.", 403));
            }
        } else {
            if state.members.len() >= Limits::MEMBERS {
                return Err(fail("This group has reached its 24-member limit."));
            }
            let name = text(get_str(command, "name"), 30, true)?;
            let persona = get_str(command, "persona")
                .filter(|p| PERSONAS.contains(p))
                .unwrap_or("lewis")
                .to_string();
            let tag = get_str(command, "tag")
                .filter(|t| *t == "guest" || *t == "speaker")
                .map(|t| t.to_string());
            let image = avatar_image(get_str(command, "image"))?;
            state.members.push(Member {
                id: identity.id.clone(),
                name,
                persona,
                secret_hash: Some(identity.secret_hash.clone()),
                joined_at: Some(now),
                sample: false,
                tag,
                image,
            });
        }
    } else {
        let ok = member_idx
            .map(|i| state.members[i].secret_hash.as_deref() == Some(identity.secret_hash.as_str()))
            .unwrap_or(false);
        if !ok {
            return Err(CommandError::new("Please rejoin the gathering.", 403));
        }
        let me = member_idx.unwrap();
        let topic_of = |state: &State| -> Result<usize, CommandError> {
            let tid = get_str(command, "topicId").unwrap_or("");
            state
                .topics
                .iter()
                .position(|t| t.id == tid)
                .ok_or_else(|| fail("This gathering could not be found."))
        };
        let find_note = |state: &State, ti: usize| -> Result<usize, CommandError> {
            let nid = get_str(command, "noteId").unwrap_or("");
            state.topics[ti]
                .notes
                .iter()
                .position(|n| n.id == nid && !n.deleted)
                .ok_or_else(|| fail("This contribution could not be found."))
        };

        match ctype {
            "profile" => {
                state.members[me].name = text(get_str(command, "name"), 30, true)?;
                if let Some(p) = get_str(command, "persona").filter(|p| PERSONAS.contains(p)) {
                    state.members[me].persona = p.to_string();
                }
                if has_key(command, "tag") {
                    state.members[me].tag = get_str(command, "tag")
                        .filter(|t| *t == "guest" || *t == "speaker")
                        .map(|t| t.to_string());
                }
                if has_key(command, "image") {
                    state.members[me].image = avatar_image(get_str(command, "image"))?;
                }
            }
            "rename-circle" => state.name = text(get_str(command, "name"), 60, true)?,
            "create-topic" => {
                let weeks = command
                    .get("weeks")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(1)
                    .clamp(1, 12);
                let first = if !has_key(command, "date") {
                    iso_day(now)
                } else {
                    day(get_str(command, "date"))?
                };
                let title = text(get_str(command, "title"), 100, true)?;
                let extra = details(command)?;
                if state.topics.len() + weeks as usize > Limits::TOPICS {
                    return Err(fail("This group has reached its gathering limit."));
                }
                let ids: Vec<String> = (0..weeks).map(|_| uuid()).collect();
                for (i, id) in ids.iter().enumerate() {
                    state.topics.push(Topic {
                        id: id.clone(),
                        title: title.clone(),
                        date: add_days(&first, 7 * i as i64),
                        created_at: now,
                        notes: vec![],
                        time: Some(extra.time.clone()),
                        place: Some(extra.place.clone()),
                        reading: Some(extra.reading.clone()),
                        deleted: false,
                        series: if weeks > 1 {
                            Some(Series { id: ids[0].clone(), n: i as i64 + 1, of: weeks })
                        } else {
                            None
                        },
                        note_columns: None,
                        attending: None,
                    });
                }
            }
            "rename-topic" => {
                let ti = topic_of(&state)?;
                state.topics[ti].title = text(get_str(command, "title"), 100, true)?;
            }
            "reschedule-topic" => {
                let ti = topic_of(&state)?;
                move_to(&mut state.topics[ti], day(get_str(command, "date"))?);
            }
            "update-topic" => {
                let ti = topic_of(&state)?;
                let title = text(get_str(command, "title"), 100, true)?;
                let date = day(get_str(command, "date"))?;
                let extra = details(command)?;
                let t = &mut state.topics[ti];
                t.title = title;
                move_to(t, date);
                t.time = Some(extra.time);
                t.place = Some(extra.place);
                t.reading = Some(extra.reading);
            }
            // Coming, can't, or no answer yet. It names the answer instead of flipping it, so
            // saying it twice (two taps, a retry, a second phone) changes nothing.
            "attend" => {
                let ti = topic_of(&state)?;
                let answer = match command.get("answer") {
                    Some(Value::Null) => None,
                    Some(Value::String(a)) if a == "yes" || a == "no" => Some(a.as_str()),
                    _ => return Err(fail("Please say whether you are coming.")),
                };
                let t = &mut state.topics[ti];
                let mut next = t.attending.take().unwrap_or_default();
                let said = match answer {
                    Some("yes") => next.yes.contains(&identity.id),
                    Some(_) => next.no.contains(&identity.id),
                    None => false,
                };
                if !said {
                    next.yes.retain(|id| *id != identity.id);
                    next.no.retain(|id| *id != identity.id);
                    match answer {
                        Some("yes") => next.yes.push(identity.id.clone()),
                        Some(_) => next.no.push(identity.id.clone()),
                        None => {}
                    }
                }
                if !(next.yes.is_empty() && next.no.is_empty()) {
                    t.attending = Some(next);
                }
            }
            "delete-topic" => {
                let ti = topic_of(&state)?;
                if state.topics.iter().filter(|x| !x.deleted).count() <= 1 {
                    return Err(fail("A group needs at least one gathering."));
                }
                state.topics[ti].deleted = true;
            }
            "restore-topic" => {
                let ti = topic_of(&state)?;
                state.topics[ti].deleted = false;
            }
            "add-note" => {
                let ti = topic_of(&state)?;
                if state.topics[ti].notes.iter().filter(|n| !n.deleted).count() >= Limits::NOTES {
                    return Err(fail("Start another gathering to keep the notebook comfortable."));
                }
                let kind = match get_str(command, "kind") {
                    Some(k) if ["thought", "question", "sketch", "reference", "image", "prayer"].contains(&k) => k,
                    _ => "thought",
                }
                .to_string();
                let body_required = !["sketch", "reference", "image"].contains(&kind.as_str());
                let body = text(get_str(command, "body"), 4000, body_required)?;
                let mut n = new_note(&uuid(), &identity.id, &kind, &body, now);
                if let Some(qid) = get_str(command, "questionId") {
                    let found = kind != "question"
                        && kind != "prayer"
                        && state.topics[ti]
                            .notes
                            .iter()
                            .any(|q| q.id == qid && q.kind == "question" && !q.deleted);
                    if !found {
                        return Err(fail("That question could not be found."));
                    }
                    n.question_id = Some(qid.to_string());
                }
                let min_order = state.topics[ti]
                    .notes
                    .iter()
                    .filter(|x| !x.deleted && x.kind != "question" && x.order.is_some())
                    .map(|x| x.order.unwrap())
                    .min();
                if kind != "question" {
                    if let Some(m) = min_order {
                        n.order = Some(m - 1);
                    }
                }
                if kind != "question" {
                    if let Some(c) = state.topics[ti].note_columns {
                        n.column = Some(vacant_column(&state.topics[ti].notes, c));
                    }
                }
                if kind == "sketch" {
                    n.drawing = Some(normalize_drawing(command.get("drawing").unwrap_or(&Value::Null))?);
                }
                if kind == "reference" {
                    n.reference = Some(text(get_str(command, "reference"), 180, true)?);
                    n.url = Some(safe_url(get_str(command, "url").unwrap_or("")));
                }
                if kind == "image" {
                    let img = get_str(command, "image").unwrap_or("");
                    if !valid_image(img) {
                        return Err(fail("Please choose a smaller image."));
                    }
                    n.image = Some(img.to_string());
                }
                state.topics[ti].notes.push(n);
            }
            "edit-note" => {
                let ti = topic_of(&state)?;
                let ni = find_note(&state, ti)?;
                if state.topics[ti].notes[ni].author_id != identity.id {
                    return Err(CommandError::new("You can only edit your own contributions.", 403));
                }
                let rev = command.get("revision").and_then(|v| v.as_i64());
                if rev != Some(state.topics[ti].notes[ni].revision) {
                    return Err(CommandError::new(
                        "This note changed in another window. Reopen it before editing.",
                        409,
                    ));
                }
                let kind = state.topics[ti].notes[ni].kind.clone();
                let body_required = !["sketch", "reference", "image"].contains(&kind.as_str());
                let body = text(get_str(command, "body"), 4000, body_required)?;
                let n = &mut state.topics[ti].notes[ni];
                n.body = body;
                n.revision += 1;
                n.edited_at = Some(now);
            }
            "delete-note" => {
                let ti = topic_of(&state)?;
                let ni = find_note(&state, ti)?;
                if state.topics[ti].notes[ni].author_id != identity.id {
                    return Err(CommandError::new("You can only edit your own contributions.", 403));
                }
                let n = &mut state.topics[ti].notes[ni];
                n.deleted = true;
                n.revision += 1;
            }
            "restore-note" => {
                let ti = topic_of(&state)?;
                let nid = get_str(command, "noteId").unwrap_or("");
                let ni = state.topics[ti]
                    .notes
                    .iter()
                    .position(|n| n.id == nid && n.author_id == identity.id)
                    .ok_or_else(|| fail("Contribution not found."))?;
                let n = &mut state.topics[ti].notes[ni];
                n.deleted = false;
                n.revision += 1;
            }
            "reaction" => {
                let ti = topic_of(&state)?;
                let ni = find_note(&state, ti)?;
                let reaction = get_str(command, "reaction").unwrap_or("");
                if !REACTIONS.contains(&reaction) {
                    return Err(fail("Unknown reaction."));
                }
                let people = state.topics[ti].notes[ni].reactions.get_mut(reaction).unwrap();
                if let Some(pos) = people.iter().position(|p| p == &identity.id) {
                    people.remove(pos);
                } else {
                    people.push(identity.id.clone());
                }
            }
            "move-note" => {
                let ti = topic_of(&state)?;
                let ni = find_note(&state, ti)?;
                if state.topics[ti].notes[ni].kind == "question" {
                    return Err(fail("Questions keep their own order."));
                }
                if has_key(command, "column") {
                    let column_count = command.get("columnCount").and_then(|v| v.as_i64()).unwrap_or(-1);
                    let col = command.get("column").and_then(|v| v.as_f64());
                    if !(column_count == 2 || column_count == 3) || !valid_column(col) {
                        return Err(fail("Choose a column on the notebook."));
                    }
                    let col = col.unwrap();
                    if has_key(command, "placements") {
                        match command.get("placements").and_then(|v| v.as_array()) {
                            Some(a) if a.len() <= Limits::NOTES => {
                                let mut seen = HashSet::new();
                                for p in a {
                                    let pid = p.get("id").and_then(|v| v.as_str());
                                    let pcol = p.get("column").and_then(|v| v.as_f64());
                                    let pid = match pid {
                                        Some(s) if !seen.contains(s) && valid_column(pcol) => s,
                                        _ => return Err(fail("Invalid note positions.")),
                                    };
                                    seen.insert(pid.to_string());
                                    if let Some(oi) = state.topics[ti].notes.iter().position(|x| {
                                        x.id == pid && !x.deleted && x.kind != "question"
                                    }) {
                                        if !valid_column(state.topics[ti].notes[oi].column) {
                                            state.topics[ti].notes[oi].column = Some(pcol.unwrap());
                                        }
                                    }
                                }
                            }
                            _ => return Err(fail("Invalid note positions.")),
                        }
                    }
                    state.topics[ti].note_columns = Some(column_count);
                    let ordered_ids: Vec<String> =
                        ordered_notes(&state.topics[ti].notes).into_iter().map(|n| n.id).collect();
                    for id in ordered_ids {
                        if let Some(oi) = state.topics[ti].notes.iter().position(|x| x.id == id) {
                            if !valid_column(state.topics[ti].notes[oi].column) {
                                let vc = vacant_column(&state.topics[ti].notes, column_count);
                                state.topics[ti].notes[oi].column = Some(vc);
                            }
                        }
                    }
                    if let Some(before_id) = command.get("beforeId").and_then(|v| v.as_str()) {
                        if let Some(ai) = state.topics[ti].notes.iter().position(|x| x.id == before_id && !x.deleted) {
                            let acol = state.topics[ti].notes[ai].column.unwrap_or(f64::NAN);
                            let span = (column_count - 1) as f64;
                            if (acol * span).round() as i64 != (col * span).round() as i64 {
                                return Err(CommandError::new(
                                    "That note moved to another column. Please try again.",
                                    409,
                                ));
                            }
                        }
                    }
                    state.topics[ti].notes[ni].column = Some(col);
                }
                let nid = state.topics[ti].notes[ni].id.clone();
                let list: Vec<String> = ordered_notes(&state.topics[ti].notes)
                    .into_iter()
                    .map(|n| n.id)
                    .filter(|id| id != &nid)
                    .collect();
                let to: i64 = if has_key(command, "beforeId") {
                    match command.get("beforeId").unwrap() {
                        Value::Null => list.len() as i64,
                        v => match v.as_str() {
                            Some(bid) => list.iter().position(|x| x == bid).map(|p| p as i64).unwrap_or(-1),
                            None => -1,
                        },
                    }
                } else if let Some(idx) = command.get("index").and_then(|v| v.as_i64()) {
                    idx.clamp(0, list.len() as i64)
                } else {
                    -1
                };
                if to < 0 {
                    return Err(CommandError::new("That position changed. Please move the note again.", 409));
                }
                let mut final_ids = list;
                final_ids.insert(to as usize, nid);
                for (i, id) in final_ids.iter().enumerate() {
                    if let Some(oi) = state.topics[ti].notes.iter().position(|x| &x.id == id) {
                        state.topics[ti].notes[oi].order = Some(i as i64);
                    }
                }
                state.arranged_by = Some(identity.id.clone());
            }
            "reply" => {
                let ti = topic_of(&state)?;
                let ni = find_note(&state, ti)?;
                if state.topics[ti].notes[ni].replies.len() >= 100 {
                    return Err(fail("This thread is full. Start a new thought."));
                }
                let body = text(get_str(command, "body"), 2000, true)?;
                state.topics[ti].notes[ni].replies.push(Reply {
                    id: uuid(),
                    author_id: identity.id.clone(),
                    body,
                    created_at: now,
                });
            }
            "save-theme" => {
                if state.themes.len() >= 100 {
                    return Err(fail("There are already 100 future themes."));
                }
                let note: Option<(String, String)> = if has_key(command, "noteId") {
                    let ti = topic_of(&state)?;
                    let ni = find_note(&state, ti)?;
                    Some((state.topics[ti].notes[ni].id.clone(), state.topics[ti].notes[ni].body.clone()))
                } else {
                    None
                };
                if let Some((nid, _)) = &note {
                    if state.themes.iter().any(|t| t.note_id.as_deref() == Some(nid.as_str())) {
                        return Err(fail("This contribution is already saved for later."));
                    }
                }
                let fallback = note.as_ref().map(|(_, b)| b.chars().take(120).collect::<String>());
                let title_src = get_str(command, "title")
                    .filter(|s| !s.is_empty())
                    .map(|s| s.to_string())
                    .or(fallback);
                let title = text(title_src.as_deref(), 160, true)?;
                state.themes.push(Theme {
                    id: uuid(),
                    title,
                    status: "suggested".to_string(),
                    created_at: now,
                    author_id: identity.id.clone(),
                    topic_id: get_str(command, "topicId").map(|s| s.to_string()),
                    note_id: note.map(|(id, _)| id),
                });
            }
            "theme-status" => {
                let tid = get_str(command, "themeId").unwrap_or("");
                let ti = state
                    .themes
                    .iter()
                    .position(|t| t.id == tid)
                    .ok_or_else(|| fail("Theme not found."))?;
                let status = get_str(command, "status").unwrap_or("");
                if !["suggested", "planned", "discussed"].contains(&status) {
                    return Err(fail("Unknown theme status."));
                }
                state.themes[ti].status = status.to_string();
            }
            "schedule-theme" => {
                let tid = get_str(command, "themeId").unwrap_or("");
                let ti = state
                    .themes
                    .iter()
                    .position(|t| t.id == tid)
                    .ok_or_else(|| fail("This idea could not be found."))?;
                if state.topics.len() >= Limits::TOPICS {
                    return Err(fail("This group has reached its gathering limit."));
                }
                let date = day(get_str(command, "date"))?;
                let id = uuid();
                let title: String = state.themes[ti].title.chars().take(100).collect();
                state.topics.push(Topic {
                    id: id.clone(),
                    title,
                    date,
                    created_at: now,
                    notes: vec![],
                    time: None,
                    place: None,
                    reading: None,
                    deleted: false,
                    series: None,
                    note_columns: None,
                    attending: None,
                });
                state.themes[ti].status = "planned".to_string();
                state.themes[ti].topic_id = Some(id);
            }
            "delete-theme" => {
                let tid = get_str(command, "themeId").unwrap_or("");
                let ti = state
                    .themes
                    .iter()
                    .position(|t| t.id == tid)
                    .ok_or_else(|| fail("This idea could not be found."))?;
                state.themes.remove(ti);
            }
            _ => return Err(fail("Unknown action.")),
        }
    }

    state.updated_at = Some(now);
    state.revision += 1;
    if serde_json::to_vec(&state).map(|v| v.len()).unwrap_or(0) > Limits::ROOM_BYTES {
        return Err(fail("This group is full. Export the notebook and start a new group."));
    }
    Ok(state)
}
