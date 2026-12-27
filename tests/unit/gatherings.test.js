import assert from 'node:assert/strict';
import test from 'node:test';
import { LIMITS } from '../../shared/state.js';
import { FIRST, alice, bob, notebook } from './notebook.js';

// One gathering besides the first, called "evening".
const planned = (fields) => {
  const book = notebook(alice, bob);
  book.say(alice, { type: 'create-topic', title: 'Evening', date: '2026-12-27', ...fields }, { id: 'evening' });
  return Object.assign(book, {
    evening: () => book.topic('evening'),
    dates: () => book.state.topics.slice(1).map((t) => t.date),
  });
};
const update = (fields) => ({
  type: 'update-topic',
  topicId: 'evening',
  title: 'Evening',
  date: '2026-12-27',
  ...fields,
});

test('a gathering has a day, a time, a place and something to read', () => {
  const { say, refuses, evening, topic } = planned({ time: '19:30', place: 'Leah’s house', reading: 'Romans 12' });
  assert.equal(topic(FIRST).date, '2026-11-12', 'the first one is on the day the group began');
  const { title, date, time, place, reading } = evening();
  assert.deepEqual(
    [title, date, time, place, reading],
    ['Evening', '2026-12-27', '19:30', 'Leah’s house', 'Romans 12'],
  );
  say(alice, update({ title: 'Romans 12', date: '2026-12-28', reading: 'Romans 12:1-8' }));
  assert.deepEqual(
    [evening().title, evening().date, evening().time, evening().place, evening().reading],
    ['Romans 12', '2026-12-28', '', '', 'Romans 12:1-8'],
  );
  say(bob, { type: 'rename-topic', topicId: 'evening', title: 'Love' });
  assert.equal(evening().title, 'Love');
  say(bob, { type: 'reschedule-topic', topicId: 'evening', date: '2027-01-02' });
  assert.equal(evening().date, '2027-01-02');

  refuses(alice, update({ title: '' }), /1–100 characters/);
  for (const date of ['2026-13-40', 'tomorrow', undefined]) refuses(alice, update({ date }), /choose a date/);
  for (const time of ['25:00', '7pm', '12:60']) refuses(alice, update({ time }), /choose a time/);
  refuses(alice, update({ place: 'x'.repeat(81) }), /at most 80/);
});

test('every week, for up to twelve weeks', () => {
  const { evening, dates, state } = planned({ weeks: 3, place: 'Here' });
  assert.deepEqual(dates(), ['2026-12-27', '2027-01-03', '2027-01-10']);
  assert.deepEqual(evening().series, { id: 'evening', n: 1, of: 3 });
  assert.deepEqual(state.topics[2].series, { id: 'evening', n: 2, of: 3 });
  assert.equal(state.topics[3].place, 'Here');
  assert.equal(planned({ weeks: 50 }).dates().length, 12);
  for (const weeks of [0, -1, 'many']) assert.equal(planned({ weeks }).dates().length, 1);
});

test('it can take several days, up to a month', () => {
  const { say, evening, dates } = planned({ until: '2027-01-03', weeks: 4 });
  assert.deepEqual([evening().until, dates().length], ['2027-01-03', 1], 'it does not repeat every week as well');
  assert.equal(planned({ until: '2026-12-27' }).evening().until, undefined, 'one day is one day');
  assert.equal(planned({ until: '2027-01-26' }).evening().until, '2027-01-26');
  assert.throws(() => planned({ until: '2027-01-27' }), /at most 31 days/);
  assert.throws(() => planned({ until: '2026-12-26' }), /before the first/);
  assert.throws(() => planned({ until: 'soon' }), /choose a date/);

  say(alice, { type: 'attend', topicId: 'evening', answer: 'yes' });
  say(alice, update({ until: '2027-01-04' }));
  assert.equal(evening().until, '2027-01-04');
  assert.deepEqual(evening().attending.yes, [alice.id], 'a day longer asks nobody again');
  say(alice, update({ date: '2027-01-01' }));
  assert.equal(evening().until, '2027-01-09', 'an older app moves it without making it shorter');
  assert.equal(evening().attending, undefined);
  say(alice, { type: 'reschedule-topic', topicId: 'evening', date: '2027-02-26' });
  assert.equal(evening().until, '2027-03-06');
  say(alice, update({ until: '' }));
  assert.equal(evening().until, undefined);
});

test('everyone answers for themselves, as often as they like', () => {
  const book = notebook(alice, bob);
  const answer = (who, answer) => book.say(who, { type: 'attend', answer }).topics[0].attending;
  assert.equal(book.topic().attending, undefined, 'nobody has answered yet');
  assert.deepEqual(answer(alice, 'yes'), { yes: [alice.id], no: [] });
  assert.deepEqual(answer(alice, 'yes'), { yes: [alice.id], no: [] }, 'twice is once');
  assert.deepEqual(answer(bob, 'yes'), { yes: [alice.id, bob.id], no: [] });
  assert.deepEqual(answer(alice, 'no'), { yes: [bob.id], no: [alice.id] }, 'a change of mind moves you');
  assert.deepEqual(answer(alice, null), { yes: [bob.id], no: [] }, 'an answer can be taken back');
  assert.equal(answer(bob, null), undefined);
  for (const wrong of [undefined, 'maybe', true]) {
    book.refuses(alice, { type: 'attend', answer: wrong }, /whether you are coming/);
  }
  book.refuses(alice, { type: 'attend', topicId: 'nowhere', answer: 'yes' }, /could not be found/);
});

test('another day asks everyone again; another time or place does not', () => {
  const { say, evening, state, topic } = planned({ weeks: 2 });
  const come = () => say(alice, { type: 'attend', topicId: 'evening', answer: 'yes' });
  come();
  assert.equal(topic(state.topics[2].id).attending, undefined, 'each week has its own answers');
  say(alice, update({ time: '17:00', place: 'Thomas’s house' }));
  assert.deepEqual(evening().attending.yes, [alice.id]);
  say(alice, update({ date: '2026-12-28' }));
  assert.equal(evening().attending, undefined);
  come();
  say(alice, { type: 'reschedule-topic', topicId: 'evening', date: '2026-12-29' });
  assert.equal(evening().attending, undefined);
});

test('a gathering can be cancelled and brought back, but one always stays', () => {
  const { say, refuses, evening } = planned();
  say(alice, { type: 'delete-topic', topicId: 'evening' }, { now: 5 });
  assert.deepEqual([evening().deleted, evening().deletedAt], [true, 5]);
  refuses(alice, { type: 'delete-topic' }, /at least one gathering/);
  say(alice, { type: 'restore-topic', topicId: 'evening' });
  assert.deepEqual([evening().deleted, evening().deletedAt], [false, undefined]);
  say(alice, { type: 'delete-topic' });
});

test('an idea waits until it gets a day', () => {
  const book = notebook(alice, bob);
  book.say(alice, { type: 'save-theme', title: 'Forgiveness' }, { id: 'idea' });
  book.say(bob, { type: 'schedule-theme', themeId: 'idea', date: '2027-01-07' }, { id: 'forgiveness' });
  assert.deepEqual([book.state.themes[0].status, book.state.themes[0].topicId], ['planned', 'forgiveness']);
  assert.deepEqual([book.topic('forgiveness').title, book.topic('forgiveness').date], ['Forgiveness', '2027-01-07']);
  book.say(alice, { type: 'theme-status', themeId: 'idea', status: 'discussed' });
  assert.equal(book.state.themes[0].status, 'discussed');
  book.refuses(alice, { type: 'theme-status', themeId: 'idea', status: 'forgotten' }, /Unknown theme status/);
  book.say(alice, { type: 'delete-theme', themeId: 'idea' });
  assert.deepEqual(book.state.themes, []);
  for (const type of ['schedule-theme', 'delete-theme', 'theme-status']) {
    book.refuses(alice, { type, themeId: 'idea', date: '2027-01-07', status: 'planned' }, /not (be )?found/);
  }
});

test('a note can become an idea, once', () => {
  const book = notebook(alice);
  book.write(alice, 'A question worth keeping', 'a', { kind: 'question' });
  book.say(alice, { type: 'save-theme', noteId: 'a' });
  const { noteId, title, topicId } = book.state.themes[0];
  assert.deepEqual([noteId, title, topicId], ['a', 'A question worth keeping', FIRST]);
  book.refuses(alice, { type: 'save-theme', noteId: 'a' }, /already saved/);
  for (let i = 1; i < 100; i++) book.say(alice, { type: 'save-theme', title: `Idea ${i}` });
  book.refuses(alice, { type: 'save-theme', title: 'One more' }, /100 future themes/);
});

test('a group has room for so many gatherings', () => {
  const book = notebook(alice);
  book.say(alice, { type: 'save-theme', title: 'Forgiveness' }, { id: 'idea' });
  const more = (weeks) => ({ type: 'create-topic', title: 'Evening', date: '2026-12-27', weeks });
  while (book.state.topics.length <= LIMITS.topics - 12) book.say(alice, more(12));
  while (book.state.topics.length < LIMITS.topics) book.say(alice, more(1));
  book.refuses(alice, more(1), /gathering limit/);
  book.refuses(alice, { type: 'schedule-theme', themeId: 'idea', date: '2027-01-07' }, /gathering limit/);
});
