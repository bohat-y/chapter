import assert from 'node:assert/strict';
import test from 'node:test';
import { LIMITS, publicState } from '../../shared/state.js';
import { FIRST, alice, bob, notebook } from './notebook.js';

const DOT = 'data:image/png;base64,iVBORw0KGgo=';
const PAST_BOB = `past:${bob.id}`;

// What a file with one gathering holds.
const file = (notes, more) => ({
  type: 'import-gathering',
  gathering: { id: 'elsewhere', title: 'Elsewhere', date: '2026-01-01', createdAt: 1, notes, ...more },
  people: [{ id: bob.id, name: 'Bob', persona: 'peter' }],
});
const note = { id: 'note-of-bob', authorId: bob.id, kind: 'thought', body: 'From the file', createdAt: 1 };

function exported() {
  const book = notebook(alice, bob);
  book.write(alice, 'Who asks?', 'question-1', { kind: 'question' });
  book.write(bob, 'I do', 'answer-1', { questionId: 'question-1' });
  book.say(alice, { type: 'reply', noteId: 'answer-1', body: 'Good' });
  book.say(alice, { type: 'reaction', noteId: 'answer-1', reaction: 'heart' });
  const { topics, members } = publicState(book.state);
  return { book, command: { type: 'import-gathering', gathering: topics[0], people: members } };
}

test('into the same group, nothing is added twice', () => {
  const { book, command } = exported();
  book.say(alice, command);
  assert.deepEqual([book.state.topics.length, book.topic().notes.length], [1, 2]);
  book.say(alice, { type: 'create-topic', title: 'Next', date: '2027-01-01' });
  book.say(alice, { type: 'delete-topic' });
  book.say(alice, command);
  assert.equal(book.topic(FIRST).deleted, false, 'a cancelled one comes back');
});

test('into another group, only your own notes stay yours', () => {
  const { command } = exported();
  const other = notebook(alice);
  other.say(alice, command);
  other.say(alice, command);
  assert.equal(other.state.topics.length, 2);
  const [question, answer] = other.state.topics[1].notes;
  assert.deepEqual([question.authorId, answer.authorId], [alice.id, PAST_BOB]);
  assert.equal(answer.questionId, question.id);
  assert.deepEqual(answer.reactions.heart, [alice.id]);
  assert.equal(answer.replies[0].body, 'Good');
  assert.deepEqual(other.state.past, [{ id: PAST_BOB, name: 'Bob', persona: 'lewis' }]);

  const topicId = other.state.topics[1].id;
  other.refuses(alice, { type: 'delete-note', topicId, noteId: answer.id }, /own contributions/);
  other.refuses({ id: PAST_BOB, secretHash: 'x' }, { type: 'join', name: 'Bob' }, /rejoin/);
});

test('everything about a gathering and its notes comes along', () => {
  const book = notebook(alice);
  const strokes = [{ color: '#8e4145', width: 5, points: [[0.1, 0.2]] }];
  const gathering = { until: '2026-01-04', time: '19:30', place: 'Here', reading: 'Romans 12', noteColumns: 3 };
  const notes = [
    { ...note, id: 'a-sketch', kind: 'sketch', body: '', drawing: strokes, sketchLabels: true, order: 1, column: 1 },
    { ...note, id: 'a-photo', kind: 'image', body: '', image: DOT, order: 0, column: 0 },
    { ...note, id: 'a-link', kind: 'reference', body: '', reference: 'An article', url: 'https://example.com/' },
    { ...note, id: 'a-prayer', kind: 'prayer', editedAt: 5, deleted: false },
    { ...note, id: 'a-deleted-one', deleted: true },
    { ...note, id: 'a-strange-one', kind: 'cake', authorId: 'nobody-knows' },
  ];
  book.say(alice, file(notes, gathering));
  const topic = book.state.topics[1];
  assert.deepEqual(Object.fromEntries(Object.keys(gathering).map((key) => [key, topic[key]])), gathering);
  assert.deepEqual([topic.title, topic.date, topic.createdAt], ['Elsewhere', '2026-01-01', 1]);
  assert.equal(topic.notes.length, 5, 'without the deleted one');
  const { drawing, sketchLabels, order, column } = book.note('a-sketch');
  assert.deepEqual([drawing, sketchLabels, order, column], [strokes, true, 1, 1]);
  assert.deepEqual([book.note('a-photo').image, book.note('a-photo').column], [DOT, 0]);
  assert.deepEqual([book.note('a-link').reference, book.note('a-link').url], ['An article', 'https://example.com/']);
  assert.deepEqual([book.note('a-prayer').kind, book.note('a-prayer').editedAt], ['prayer', 5]);
  assert.equal(book.note('a-strange-one').kind, 'thought');
  assert.equal(book.state.past.find((p) => p.id === 'past:nobody-knows').name, 'Someone');
});

test('it can’t take over a note that is here already', () => {
  const book = notebook(alice, bob);
  book.write(bob, 'Private wording', 'note-of-bob');
  book.say(alice, file([{ ...note, authorId: alice.id, body: 'Mine now' }]));
  assert.deepEqual([book.note('note-of-bob').authorId, book.note('note-of-bob').body], [bob.id, 'Private wording']);
  assert.equal(book.state.topics[1].notes.length, 0);
});

test('a file that is not ours, or has something else inside, is refused', () => {
  const book = notebook(alice);
  const wrong = /not a Chapter notebook/;
  book.refuses(alice, { type: 'import-gathering' }, wrong);
  book.refuses(alice, { type: 'import-gathering', gathering: { notes: 'no' } }, wrong);
  book.refuses(alice, file([null]), wrong);
  book.refuses(alice, file([{ ...note, id: '../../x' }]), wrong);
  book.refuses(alice, file([{ ...note, id: 'constructor' }]), wrong); // every object has one of those already
  book.refuses(alice, file([{ ...note, createdAt: 'yesterday' }]), wrong);
  book.refuses(alice, file([{ ...note, replies: 'none' }]), wrong);
  book.refuses(alice, file([], { createdAt: -1 }), wrong);
  book.refuses(alice, file([{ ...note, kind: 'image', image: 'javascript:alert(1)' }]), /smaller image/);
  book.refuses(alice, file([{ ...note, body: '' }]), /1–4000 characters/);
});

test('it knows the same limits as writing by hand', () => {
  const many = (count, more) => Array.from({ length: count }, (_, i) => ({ ...note, id: `note-${i}`, ...more?.(i) }));
  const book = notebook(alice);
  book.say(alice, file(many(LIMITS.notes)));
  assert.equal(book.state.topics[1].notes.length, LIMITS.notes);
  notebook(alice).refuses(alice, file(many(LIMITS.notes + 1)), /too many notes/);

  const crowd = notebook(alice);
  crowd.say(alice, file(many(120, (i) => ({ authorId: `somebody-${i}` }))));
  const others = file(
    many(120, (i) => ({ id: `other-${i}`, authorId: `somebody-else-${i}` })),
    { id: 'another' },
  );
  crowd.refuses(alice, others, /Too many people/);

  const full = notebook(alice);
  while (full.state.topics.length < LIMITS.topics) full.say(alice, { type: 'create-topic', title: 'x' });
  full.refuses(alice, file([note]), /gathering limit/);
});
