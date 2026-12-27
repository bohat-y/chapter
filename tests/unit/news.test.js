import assert from 'node:assert/strict';
import test from 'node:test';
import { whatsNew } from '../../src/news.js';

const note = (id, authorId, more = {}) => ({
  id,
  authorId,
  kind: 'thought',
  body: 'x',
  reactions: { heart: [], light: [], question: [] },
  replies: [],
  ...more,
});
const book = (...notes) => ({ topics: [{ id: 't', notes }] });
const name = (id) => ({ ann: 'Ann', bo: 'Bo' })[id];
const say = (before, after, actor) => whatsNew(before, after, actor, 'me', name);

test('new notes are told by kind', () => {
  for (const [kind, did] of [
    ['thought', 'added a note'],
    ['question', 'asked a question'],
    ['prayer', 'added a prayer'],
    ['sketch', 'added a sketch'],
    ['image', 'added a photo'],
  ])
    assert.deepEqual(say(book(), book(note('n', 'ann', { kind })), 'ann'), {
      topicId: 't',
      noteId: 'n',
      mood: 'post',
      did,
    });
});

test('replies say whose note it was', () => {
  const reply = { replies: [{ id: 'r', authorId: 'ann', body: 'y' }] };
  const to = (author) => say(book(note('n', author)), book(note('n', author, reply)), 'ann').did;
  assert.equal(to('me'), 'replied to you');
  assert.equal(to('bo'), 'replied to Bo');
  assert.equal(to('ann'), 'added to their note');
});

test('a heart moves the giver, and is told only to the author', () => {
  const heart = { reactions: { heart: ['ann'], light: [], question: [] } };
  assert.equal(say(book(note('n', 'me')), book(note('n', 'me', heart)), 'ann').did, 'loved your note');
  assert.deepEqual(say(book(note('n', 'bo')), book(note('n', 'bo', heart)), 'ann'), {
    topicId: 't',
    noteId: 'n',
    mood: 'love',
    did: '',
  });
  assert.equal(say(book(note('n', 'me', heart)), book(note('n', 'me')), 'ann'), null, 'taking it back is not news');
});

test('moving, editing and first load are not news', () => {
  const [a, b] = [note('a', 'ann'), note('b', 'bo')];
  assert.equal(say(book(a, b), book(b, { ...a, body: 'z' }), 'ann'), null);
  assert.equal(say(null, book(a), 'bo'), null);
});

test('a new plan is told to everyone, an answer only to those looking at it', () => {
  const day = (more) => ({
    topics: [
      { id: 't', notes: [] },
      { id: 'b', title: 'BBQ', notes: [], ...more },
    ],
  });
  assert.deepEqual(say(book(), day(), 'ann'), { topicId: 'b', mood: 'nod', did: 'planned BBQ' });
  assert.deepEqual(say(day(), day({ attending: { yes: ['ann'], no: [] } }), 'ann'), {
    topicId: 'b',
    local: true,
    mood: 'hop',
    did: 'is coming',
  });
  assert.deepEqual(
    say(day({ attending: { yes: ['ann'], no: [] } }), day({ attending: { yes: [], no: ['ann'] } }), 'ann'),
    { topicId: 'b', local: true, mood: '', did: 'can’t make it' },
  );
  assert.equal(
    say(day({ attending: { yes: ['ann'], no: [] } }), day(), 'ann'),
    null,
    'taking an answer back is not news',
  );
});
