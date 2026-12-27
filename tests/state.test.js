import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, applyCommand, publicState, normalizeDrawing, safeUrl, orderedNotes } from '../shared/state.js';
const alice = { id: 'alice-identity-1234', secretHash: 'alice-secret-hash' };
const bob = { id: 'bob-identity-12345', secretHash: 'bob-secret-hash' };
function start() {
  return applyCommand(createState(), { type: 'join', name: 'Alice', persona: 'lewis' }, alice, 1);
}
test('members cannot claim another identity and secrets are not broadcast', () => {
  const s = start();
  assert.equal(s.members[0].secretHash, alice.secretHash);
  assert.equal(publicState(s).members[0].secretHash, undefined);
  assert.throws(
    () => applyCommand(s, { type: 'join', name: 'Imposter' }, { ...alice, secretHash: 'wrong' }),
    /another participant/,
  );
});
test('contributions, reactions, replies and future themes survive snapshots', () => {
  let s = start();
  s = applyCommand(
    s,
    { type: 'add-note', topicId: 'first-gathering', body: 'A question worth keeping', kind: 'question' },
    alice,
    2,
    () => 'note-1',
  );
  s = applyCommand(s, { type: 'reaction', topicId: 'first-gathering', noteId: 'note-1', reaction: 'heart' }, alice);
  assert.deepEqual(s.topics[0].notes[0].reactions.heart, [alice.id]);
  s = applyCommand(s, { type: 'reaction', topicId: 'first-gathering', noteId: 'note-1', reaction: 'heart' }, alice);
  assert.deepEqual(s.topics[0].notes[0].reactions.heart, []);
  s = applyCommand(s, { type: 'save-theme', topicId: 'first-gathering', noteId: 'note-1' }, alice);
  assert.equal(s.themes[0].noteId, 'note-1');
  assert.equal(s.themes[0].title, 'A question worth keeping');
  assert.throws(
    () => applyCommand(s, { type: 'save-theme', topicId: 'first-gathering', noteId: 'note-1' }, alice),
    /already saved/,
  );
});
test('edits check ownership and reject stale revisions', () => {
  let s = start();
  s = applyCommand(s, { type: 'add-note', topicId: 'first-gathering', body: 'Original' }, alice, 2, () => 'note-1');
  s = applyCommand(s, { type: 'join', name: 'Bob' }, bob);
  const edit = { type: 'edit-note', topicId: 'first-gathering', noteId: 'note-1', revision: 1, body: 'Revised' };
  assert.throws(() => applyCommand(s, edit, bob), /own contributions/);
  s = applyCommand(s, edit, alice);
  assert.equal(s.topics[0].notes[0].body, 'Revised');
  assert.throws(() => applyCommand(s, edit, alice), /another window/);
});
test('deletion is reversible and rejected writes leave state unchanged', () => {
  let s = start();
  s = applyCommand(s, { type: 'add-note', topicId: 'first-gathering', body: 'Keep me' }, alice, 2, () => 'note-1');
  s = applyCommand(s, { type: 'delete-note', topicId: 'first-gathering', noteId: 'note-1' }, alice);
  assert.equal(s.topics[0].notes[0].deleted, true);
  s = applyCommand(s, { type: 'restore-note', topicId: 'first-gathering', noteId: 'note-1' }, alice);
  assert.equal(s.topics[0].notes[0].deleted, false);
  const before = JSON.stringify(s);
  assert.throws(() => applyCommand(s, { type: 'add-note', topicId: 'first-gathering', body: '' }, alice));
  assert.equal(JSON.stringify(s), before);
});
test('sketches and links reject malformed or executable content', () => {
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('https://example.com'), 'https://example.com/');
  assert.throws(() => normalizeDrawing([{ points: [[Infinity, 0]], color: 'red' }]), /coordinates/);
  assert.throws(() => normalizeDrawing([]), /Draw something/);
  assert.equal(normalizeDrawing([{ points: [[0.1, 0.2]], color: 'bad' }])[0].color, '#293d35');
});
test('gatherings carry dates; ideas can be scheduled, rescheduled and removed', () => {
  let s = applyCommand(
    createState(false, Date.UTC(2026, 10, 12)),
    { type: 'join', name: 'Alice', persona: 'lewis' },
    alice,
    1,
  );
  assert.equal(s.topics[0].date, '2026-11-12');
  s = applyCommand(s, { type: 'create-topic', title: 'Advent', date: '2026-12-03' }, alice, 2, () => 'advent');
  assert.equal(s.topics.at(-1).date, '2026-12-03');
  assert.throws(
    () => applyCommand(s, { type: 'create-topic', title: 'Bad', date: '2026-13-40' }, alice),
    /choose a date/,
  );
  s = applyCommand(s, { type: 'reschedule-topic', topicId: 'advent', date: '2026-12-10' }, alice);
  assert.equal(s.topics.at(-1).date, '2026-12-10');
  s = applyCommand(s, { type: 'save-theme', title: 'Forgiveness' }, alice, 3, () => 'idea');
  s = applyCommand(s, { type: 'schedule-theme', themeId: 'idea', date: '2027-01-07' }, alice, 4, () => 'forgiveness');
  assert.deepEqual(
    [s.themes[0].status, s.themes[0].topicId, s.topics.at(-1).title, s.topics.at(-1).date],
    ['planned', 'forgiveness', 'Forgiveness', '2027-01-07'],
  );
  s = applyCommand(s, { type: 'delete-theme', themeId: 'idea' }, alice);
  assert.equal(s.themes.length, 0);
});
test('gatherings carry time, place and reading; weekly series; cancel and restore', () => {
  let s = applyCommand(
    createState(false, Date.UTC(2026, 10, 12)),
    { type: 'join', name: 'Alice', persona: 'lewis' },
    alice,
    1,
  );
  let i = 0;
  s = applyCommand(
    s,
    {
      type: 'create-topic',
      title: 'Romans',
      date: '2026-11-19',
      time: '19:30',
      place: 'Leah’s house',
      reading: 'Romans 12',
      weeks: 3,
    },
    alice,
    2,
    () => `w${i++}`,
  );
  assert.deepEqual(
    s.topics.slice(1).map((t) => t.date),
    ['2026-11-19', '2026-11-26', '2026-12-03'],
  );
  assert.equal(s.topics[1].place, 'Leah’s house');
  assert.equal(s.topics[1].time, '19:30');
  assert.deepEqual(s.topics[2].series, { id: 'w0', n: 2, of: 3 });
  assert.throws(
    () =>
      applyCommand(
        s,
        { type: 'update-topic', topicId: 'w0', title: 'Romans', date: '2026-11-19', time: '25:00' },
        alice,
      ),
    /choose a time/,
  );
  s = applyCommand(
    s,
    {
      type: 'update-topic',
      topicId: 'w0',
      title: 'Romans 12',
      date: '2026-11-20',
      time: '',
      place: '',
      reading: 'Romans 12:1-8',
    },
    alice,
  );
  assert.deepEqual(
    [s.topics[1].title, s.topics[1].date, s.topics[1].reading],
    ['Romans 12', '2026-11-20', 'Romans 12:1-8'],
  );
  s = applyCommand(s, { type: 'delete-topic', topicId: 'w1' }, alice);
  assert.equal(s.topics[2].deleted, true);
  s = applyCommand(s, { type: 'restore-topic', topicId: 'w1' }, alice);
  assert.equal(s.topics[2].deleted, false);
});
test('everyone answers for themselves, as often as they like', () => {
  let s = applyCommand(start(), { type: 'join', name: 'Bob' }, bob);
  const say = (answer, who = alice) => {
    s = applyCommand(s, { type: 'attend', topicId: 'first-gathering', answer }, who);
    return s.topics[0].attending;
  };
  assert.equal(s.topics[0].attending, undefined, 'nobody has answered yet');
  assert.deepEqual(say('yes'), { yes: [alice.id], no: [] });
  assert.deepEqual(say('yes'), { yes: [alice.id], no: [] }, 'twice is once');
  assert.deepEqual(say('yes', bob), { yes: [alice.id, bob.id], no: [] });
  assert.deepEqual(say('no'), { yes: [bob.id], no: [alice.id] }, 'a change of mind moves you');
  assert.deepEqual(say(null), { yes: [bob.id], no: [] }, 'an answer can be taken back');
  assert.equal(say(null, bob), undefined);
  for (const answer of [undefined, 'maybe', true]) assert.throws(() => say(answer), /whether you are coming/);
  assert.throws(
    () => applyCommand(s, { type: 'attend', topicId: 'nowhere', answer: 'yes' }, alice),
    /could not be found/,
  );
  assert.throws(
    () =>
      applyCommand(
        s,
        { type: 'attend', topicId: 'first-gathering', answer: 'yes' },
        { id: 'stranger-12345', secretHash: 'x' },
      ),
    /rejoin/,
  );
});
test('another day asks everyone again; another time or place does not', () => {
  let s = applyCommand(
    start(),
    { type: 'create-topic', title: 'BBQ', date: '2026-12-27', weeks: 2 },
    alice,
    2,
    (
      (i) => () =>
        `b${i++}`
    )(0),
  );
  const bbq = () => s.topics.find((t) => t.id === 'b0');
  const yes = () => {
    s = applyCommand(s, { type: 'attend', topicId: 'b0', answer: 'yes' }, alice);
  };
  yes();
  assert.equal(s.topics.find((t) => t.id === 'b1').attending, undefined, 'each week has its own answers');
  s = applyCommand(
    s,
    { type: 'update-topic', topicId: 'b0', title: 'BBQ', date: '2026-12-27', time: '17:00', place: 'Thomas’s house' },
    alice,
  );
  assert.deepEqual(bbq().attending.yes, [alice.id]);
  s = applyCommand(s, { type: 'update-topic', topicId: 'b0', title: 'BBQ', date: '2026-12-28' }, alice);
  assert.equal(bbq().attending, undefined);
  yes();
  s = applyCommand(s, { type: 'reschedule-topic', topicId: 'b0', date: '2026-12-29' }, alice);
  assert.equal(bbq().attending, undefined);
});
test('a gathering can take several days', () => {
  const plan = (fields, s = start()) =>
    applyCommand(
      s,
      { type: 'create-topic', title: 'Week of prayer', date: '2026-12-28', ...fields },
      alice,
      2,
      (
        (i) => () =>
          `p${i++}`
      )(0),
    );
  let s = plan({ until: '2027-01-03', weeks: 4 });
  const week = () => s.topics.find((t) => t.id === 'p0');
  assert.equal(week().until, '2027-01-03');
  assert.equal(s.topics.length, 2, 'it does not repeat every week as well');
  assert.equal(plan({ until: '2026-12-28' }).topics.at(-1).until, undefined, 'one day is one day');
  assert.throws(() => plan({ until: '2026-12-27' }), /before the first/);
  assert.throws(() => plan({ until: '2027-01-28' }), /at most 31 days/);
  assert.throws(() => plan({ until: 'soon' }), /choose a date/);
  const change = (fields) => {
    s = applyCommand(
      s,
      { type: 'update-topic', topicId: 'p0', title: 'Week of prayer', date: '2026-12-28', ...fields },
      alice,
    );
  };
  s = applyCommand(s, { type: 'attend', topicId: 'p0', answer: 'yes' }, alice);
  change({ until: '2027-01-04' });
  assert.equal(week().until, '2027-01-04');
  assert.deepEqual(week().attending.yes, [alice.id], 'a day longer asks nobody again');
  change({ date: '2027-01-04' });
  assert.equal(week().until, '2027-01-11', 'an older app moves it without making it shorter');
  assert.equal(week().attending, undefined);
  s = applyCommand(s, { type: 'reschedule-topic', topicId: 'p0', date: '2027-02-26' }, alice);
  assert.equal(week().until, '2027-03-05');
  change({ until: '' });
  assert.equal(week().until, undefined);
});
test('notes answer questions and keep a shared order', () => {
  let s = start(),
    n = 0;
  const id = () => `n${n++}`;
  for (const [kind, body] of [
    ['question', 'Why?'],
    ['thought', 'A'],
    ['thought', 'B'],
    ['thought', 'C'],
  ])
    s = applyCommand(s, { type: 'add-note', topicId: 'first-gathering', kind, body }, alice, 2 + n, id);
  s = applyCommand(
    s,
    { type: 'add-note', topicId: 'first-gathering', kind: 'thought', body: 'Because', questionId: 'n0' },
    alice,
    9,
    id,
  );
  assert.equal(s.topics[0].notes.at(-1).questionId, 'n0');
  assert.throws(
    () =>
      applyCommand(
        s,
        { type: 'add-note', topicId: 'first-gathering', kind: 'thought', body: 'x', questionId: 'n1' },
        alice,
      ),
    /question could not be found/,
  );
  s = applyCommand(s, { type: 'move-note', topicId: 'first-gathering', noteId: 'n3', index: 0 }, alice);
  const order = (t) => orderedNotes(t.notes).map((x) => x.body);
  assert.deepEqual(order(s.topics[0]), ['C', 'Because', 'B', 'A']);
  s = applyCommand(s, { type: 'add-note', topicId: 'first-gathering', kind: 'thought', body: 'D' }, alice, 20, id);
  assert.deepEqual(order(s.topics[0])[0], 'D');
  assert.throws(
    () => applyCommand(s, { type: 'move-note', topicId: 'first-gathering', noteId: 'n0', index: 0 }, alice),
    /own order/,
  );
});

test('newest is the default; anchored moves survive concurrent arrivals and reject missing destinations', () => {
  let s = start();
  const add = (id, at) => {
    s = applyCommand(s, { type: 'add-note', topicId: 'first-gathering', body: id }, alice, at, () => id);
  };
  const ids = () => orderedNotes(s.topics[0].notes).map((n) => n.id);
  add('a', 2);
  add('b', 3);
  add('c', 4);
  assert.deepEqual(ids(), ['c', 'b', 'a']);
  // Someone adds a note while another person is dragging A before B.
  add('d', 5);
  s = applyCommand(s, { type: 'move-note', topicId: 'first-gathering', noteId: 'a', beforeId: 'b' }, alice);
  assert.deepEqual(ids(), ['d', 'c', 'a', 'b']);
  add('e', 6);
  assert.deepEqual(ids(), ['e', 'd', 'c', 'a', 'b']);
  s = applyCommand(s, { type: 'move-note', topicId: 'first-gathering', noteId: 'e', beforeId: null }, alice);
  assert.deepEqual(ids(), ['d', 'c', 'a', 'b', 'e']);
  s = applyCommand(s, { type: 'delete-note', topicId: 'first-gathering', noteId: 'b' }, alice);
  const before = JSON.stringify(s);
  assert.throws(
    () => applyCommand(s, { type: 'move-note', topicId: 'first-gathering', noteId: 'a', beforeId: 'b' }, alice),
    /position changed/,
  );
  assert.equal(JSON.stringify(s), before);
  s = applyCommand(s, { type: 'restore-note', topicId: 'first-gathering', noteId: 'b' }, alice);
  assert.deepEqual(ids(), ['d', 'c', 'a', 'b', 'e']);
});

test('spatial moves preserve the selected column and leave other cards in their columns', () => {
  let s = start();
  for (const [i, id] of ['a', 'b', 'c', 'd'].entries())
    s = applyCommand(s, { type: 'add-note', topicId: 'first-gathering', body: id }, alice, i + 2, () => id);
  const placements = [
    { id: 'a', column: 0 },
    { id: 'b', column: 0.5 },
    { id: 'c', column: 1 },
    { id: 'd', column: 0 },
  ];
  const move = {
    type: 'move-note',
    topicId: 'first-gathering',
    noteId: 'a',
    beforeId: 'c',
    column: 1,
    columnCount: 3,
    placements,
  };
  s = applyCommand(s, move, alice);
  const cols = () => Object.fromEntries(s.topics[0].notes.map((n) => [n.id, n.column]));
  assert.deepEqual(cols(), { a: 1, b: 0.5, c: 1, d: 0 });
  assert.deepEqual(
    orderedNotes(s.topics[0].notes)
      .filter((n) => n.column === 1)
      .map((n) => n.id),
    ['a', 'c'],
  );
  // A second client sends its stale initial columns. Previously placed cards stay put.
  s = applyCommand(s, { ...move, noteId: 'b', beforeId: null, column: 0 }, alice);
  assert.deepEqual(cols(), { a: 1, b: 0, c: 1, d: 0 });
  // List reordering on a phone must not erase desktop placement.
  s = applyCommand(s, { type: 'move-note', topicId: 'first-gathering', noteId: 'c', beforeId: 'd' }, alice);
  assert.deepEqual(cols(), { a: 1, b: 0, c: 1, d: 0 });
  s = applyCommand(s, { type: 'add-note', topicId: 'first-gathering', body: 'new' }, alice, 10, () => 'new');
  assert.equal(s.topics[0].notes.at(-1).column, 0.5);
  assert.equal(orderedNotes(s.topics[0].notes)[0].id, 'new');
});

test('empty-column moves and placement validation are atomic', () => {
  let s = start();
  s = applyCommand(s, { type: 'add-note', topicId: 'first-gathering', body: 'only card' }, alice, 2, () => 'a');
  const move = {
    type: 'move-note',
    topicId: 'first-gathering',
    noteId: 'a',
    beforeId: null,
    column: 1,
    columnCount: 3,
    placements: [{ id: 'a', column: 0 }],
  };
  s = applyCommand(s, move, alice);
  assert.equal(s.topics[0].notes[0].column, 1);
  const before = JSON.stringify(s);
  for (const invalid of [
    { column: -1 },
    { column: 2 },
    { column: NaN },
    { columnCount: 1 },
    { placements: [{ id: 'a', column: Infinity }] },
    {
      placements: [
        { id: 'a', column: 0 },
        { id: 'a', column: 1 },
      ],
    },
    { beforeId: 'missing' },
  ]) {
    assert.throws(() => applyCommand(s, { ...move, ...invalid }, alice));
    assert.equal(JSON.stringify(s), before);
  }
});
test('an exported gathering comes back once, and only your own notes stay yours', () => {
  let n = 0;
  const ids = () => `new-id-${++n}`;
  let s = start();
  s = applyCommand(s, { type: 'join', name: 'Bob', persona: 'peter' }, bob);
  s = applyCommand(
    s,
    { type: 'add-note', topicId: 'first-gathering', kind: 'question', body: 'Who asks?' },
    alice,
    2,
    () => 'question-1',
  );
  s = applyCommand(
    s,
    { type: 'add-note', topicId: 'first-gathering', body: 'I do', questionId: 'question-1' },
    bob,
    3,
    () => 'answer-1',
  );
  s = applyCommand(
    s,
    { type: 'reply', topicId: 'first-gathering', noteId: 'answer-1', body: 'Good' },
    alice,
    4,
    () => 'reply-1',
  );
  s = applyCommand(s, { type: 'reaction', topicId: 'first-gathering', noteId: 'answer-1', reaction: 'heart' }, alice);
  const {
    topics: [gathering],
    members: people,
  } = publicState(s);
  const command = { type: 'import-gathering', gathering, people };
  // Into the same group: nothing doubles.
  const same = applyCommand(s, command, alice, 9, ids);
  assert.equal(same.topics.length, 1);
  assert.equal(same.topics[0].notes.length, 2);
  // Into a new one, twice.
  let other = applyCommand(createState(false, 5), { type: 'join', name: 'Alice', persona: 'lewis' }, alice, 5);
  other = applyCommand(other, command, alice, 9, ids);
  other = applyCommand(other, command, alice, 9, ids);
  assert.equal(other.topics.length, 2);
  const [question, answer] = other.topics[1].notes;
  assert.equal(question.authorId, alice.id);
  assert.equal(answer.authorId, 'past:' + bob.id);
  assert.equal(answer.questionId, question.id);
  assert.deepEqual(answer.reactions.heart, [alice.id]);
  assert.equal(answer.replies[0].body, 'Good');
  assert.deepEqual(other.past, [{ id: 'past:' + bob.id, name: 'Bob', persona: 'peter' }]);
  assert.throws(
    () => applyCommand(other, { type: 'delete-note', topicId: other.topics[1].id, noteId: answer.id }, alice),
    /own contributions/,
  );
  // Nobody can sign in as someone from the past.
  assert.throws(
    () => applyCommand(other, { type: 'join', name: 'Bob' }, { id: 'past:' + bob.id, secretHash: 'x' }),
    /rejoin/,
  );
});
test('an import cannot take over a note that is already here, or smuggle anything in', () => {
  let s = start();
  s = applyCommand(s, { type: 'join', name: 'Bob' }, bob);
  s = applyCommand(
    s,
    { type: 'add-note', topicId: 'first-gathering', body: 'Private wording' },
    bob,
    2,
    () => 'note-of-bob',
  );
  const note = { id: 'note-of-bob', authorId: alice.id, kind: 'thought', body: 'Mine now', createdAt: 1 };
  const make = (notes) => ({
    type: 'import-gathering',
    gathering: { id: 'elsewhere', title: 'Elsewhere', date: '2026-01-01', createdAt: 1, notes },
  });
  const next = applyCommand(s, make([note]), alice, 9);
  assert.equal(next.topics.flatMap((t) => t.notes).filter((x) => x.id === 'note-of-bob').length, 1);
  assert.equal(next.topics[0].notes[0].authorId, bob.id);
  assert.throws(
    () => applyCommand(s, make([{ ...note, id: 'fresh-one', kind: 'image', image: 'javascript:alert(1)' }]), alice, 9),
    /smaller image/,
  );
  assert.throws(() => applyCommand(s, make([{ ...note, id: '../../x' }]), alice, 9), /not a Chapter notebook/);
  // An id every object already has would break the page that looks up its highlights.
  assert.throws(() => applyCommand(s, make([{ ...note, id: 'constructor' }]), alice, 9), /not a Chapter notebook/);
  assert.throws(
    () => applyCommand(s, { type: 'import-gathering', gathering: { notes: 'no' } }, alice, 9),
    /not a Chapter notebook/,
  );
});
test('a note sent twice after a lost connection is added once', () => {
  let s = start();
  s = applyCommand(s, { type: 'join', name: 'Bob' }, bob);
  const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    command = { type: 'add-note', topicId: 'first-gathering', id, body: 'Written in the basement' };
  s = applyCommand(s, command, alice, 2);
  s = applyCommand(s, command, alice, 3);
  assert.equal(s.topics[0].notes.length, 1);
  assert.equal(s.topics[0].notes[0].id, id);
  assert.equal(s.topics[0].notes[0].createdAt, 2);
  // Deleted meanwhile: it stays deleted.
  s = applyCommand(s, { type: 'delete-note', topicId: 'first-gathering', noteId: id }, alice, 4);
  s = applyCommand(s, command, alice, 5);
  assert.equal(s.topics[0].notes.length, 1);
  assert.equal(s.topics[0].notes[0].deleted, true);
  // Nobody else can use it, and it must look like an id.
  assert.throws(() => applyCommand(s, command, bob, 6), /Invalid note/);
  for (const bad of ['constructor', 'note', 7, null, '../../etc'])
    assert.throws(() => applyCommand(s, { ...command, id: bad }, alice, 6), /Invalid note/);
});
