import assert from 'node:assert/strict';
import test from 'node:test';
import { LIMITS, normalizeDrawing, safeUrl } from '../../shared/state.js';
import { alice, bob, notebook } from './notebook.js';

const DOT = 'data:image/png;base64,iVBORw0KGgo=';
const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

test('every kind of note keeps what belongs to it', () => {
  const book = notebook(alice);
  assert.equal(book.write(alice, 'Why?', 'question', { kind: 'question' }).kind, 'question');
  assert.equal(book.write(alice, 'For Ben', 'prayer', { kind: 'prayer' }).kind, 'prayer');
  assert.equal(book.write(alice, 'Hello', 'unknown', { kind: 'cake' }).kind, 'thought');
  assert.equal(book.write(alice, '', 'photo', { kind: 'image', image: DOT }).image, DOT);
  assert.deepEqual(
    book.write(alice, '', 'sketch', { kind: 'sketch', drawing: [{ points: [[0.12345678, 1]], width: 5 }] }).drawing,
    [{ color: '#293d35', width: 5, points: [[0.1235, 1]] }],
  );
  const link = { kind: 'reference', reference: 'An article', url: 'https://example.com' };
  const { reference, url } = book.write(alice, '', 'link', link);
  assert.deepEqual([reference, url], ['An article', 'https://example.com/']);
});

test('a note has words, and not too many', () => {
  const book = notebook(alice);
  book.refuses(alice, { type: 'add-note', body: ' \n ' }, /1–4000 characters/);
  book.refuses(alice, { type: 'add-note' }, /enter some text/);
  book.refuses(alice, { type: 'add-note', body: 'x'.repeat(4001) }, /1–4000 characters/);
  assert.equal(book.write(alice, 'x'.repeat(4000), 'long').body.length, 4000);
  book.refuses(alice, { type: 'add-note', body: '', kind: 'image' }, /smaller image/);
  book.refuses(alice, { type: 'add-note', body: 'x', topicId: 'nowhere' }, /gathering could not be found/);
});

test('hearts go on and off, and only what we know can be given', () => {
  const book = notebook(alice, bob);
  book.write(alice, 'A thought', 'a');
  const heart = (who) => book.say(who, { type: 'reaction', noteId: 'a', reaction: 'heart' });
  heart(alice);
  heart(bob);
  assert.deepEqual(book.note('a').reactions, { heart: [alice.id, bob.id], question: [], light: [] });
  heart(alice);
  assert.deepEqual(book.note('a').reactions.heart, [bob.id]);
  book.refuses(alice, { type: 'reaction', noteId: 'a', reaction: 'thumb' }, /Unknown reaction/);
  book.refuses(alice, { type: 'reaction', noteId: 'nowhere', reaction: 'heart' }, /could not be found/);
});

test('people answer below a note, until the thread is full', () => {
  const book = notebook(alice, bob);
  book.write(alice, 'A thought', 'a');
  const reply = { type: 'reply', noteId: 'a', body: 'Good' };
  for (let i = 0; i < 100; i++) book.say(bob, reply);
  assert.equal(book.note('a').replies.length, 100);
  assert.deepEqual([book.note('a').replies[0].authorId, book.note('a').replies[0].body], [bob.id, 'Good']);
  book.refuses(bob, reply, /thread is full/);
});

test('only you can change your note, and not one that changed meanwhile', () => {
  const book = notebook(alice, bob);
  book.write(alice, 'Original', 'a');
  const edit = { type: 'edit-note', noteId: 'a', revision: 1, body: 'Revised' };
  book.refuses(bob, edit, /own contributions/);
  book.refuses(bob, { type: 'delete-note', noteId: 'a' }, /own contributions/);
  book.say(alice, edit, { now: 7 });
  const { body, revision, editedAt } = book.note('a');
  assert.deepEqual([body, revision, editedAt], ['Revised', 2, 7]);
  book.refuses(alice, edit, { status: 409, message: /another window/ });
  book.refuses(alice, { ...edit, revision: 2, body: '' }, /1–4000 characters/);
});

test('what you delete can come back', () => {
  const book = notebook(alice, bob);
  book.write(alice, 'Keep me', 'a');
  book.say(alice, { type: 'delete-note', noteId: 'a' }, { now: 9 });
  assert.deepEqual([book.note('a').deleted, book.note('a').deletedAt], [true, 9]);
  book.refuses(alice, { type: 'reply', noteId: 'a', body: 'x' }, /could not be found/);
  book.refuses(bob, { type: 'restore-note', noteId: 'a' }, /not found/);
  book.say(alice, { type: 'restore-note', noteId: 'a' });
  assert.deepEqual(
    [book.note('a').deleted, book.note('a').deletedAt, book.note('a').body],
    [false, undefined, 'Keep me'],
  );
});

test('a note can answer a question of the same evening', () => {
  const book = notebook(alice);
  book.write(alice, 'Why?', 'question', { kind: 'question' });
  book.write(alice, 'A thought', 'thought');
  assert.equal(book.write(alice, 'Because', 'answer', { questionId: 'question' }).questionId, 'question');
  const missing = /question could not be found/;
  book.refuses(alice, { type: 'add-note', body: 'x', questionId: 'thought' }, missing);
  book.refuses(alice, { type: 'add-note', body: 'x', questionId: 'question', kind: 'question' }, missing);
  book.refuses(alice, { type: 'add-note', body: 'x', questionId: 'question', kind: 'prayer' }, missing);
  book.say(alice, { type: 'delete-note', noteId: 'question' });
  book.refuses(alice, { type: 'add-note', body: 'x', questionId: 'question' }, missing);
});

test('a note sent twice after a lost connection is added once', () => {
  const book = notebook(alice, bob);
  const command = { type: 'add-note', id: ID, body: 'Written in the basement' };
  book.say(alice, command, { now: 2 });
  book.say(alice, command, { now: 3 });
  assert.deepEqual(
    book.topic().notes.map((n) => [n.id, n.createdAt]),
    [[ID, 2]],
  );
  book.say(alice, { type: 'delete-note', noteId: ID });
  book.say(alice, command);
  assert.deepEqual(
    book.topic().notes.map((n) => n.deleted),
    [true],
    'deleted meanwhile, it stays deleted',
  );
  book.refuses(bob, command, /Invalid note/);
  for (const id of ['constructor', 'note', 7, null, '../../etc', ID + '0']) {
    book.refuses(alice, { ...command, id }, /Invalid note/);
  }
});

test('a gathering has room for so many notes, not counting deleted ones', () => {
  const book = notebook(alice);
  for (let i = 0; i < LIMITS.notes; i++) book.write(alice, 'x', `n-${i}`);
  book.refuses(alice, { type: 'add-note', body: 'One more' }, /another gathering/);
  book.say(alice, { type: 'delete-note', noteId: 'n-0' });
  book.write(alice, 'One more', 'last');
  assert.equal(book.topic().notes.length, LIMITS.notes + 1);
});

test('a full notebook says so, and stays as it is', () => {
  const book = notebook(alice);
  const drawing = Array.from({ length: 4 }, () => ({ points: Array.from({ length: 2000 }, () => [0.1234, 0.5678]) }));
  const sketch = { type: 'add-note', kind: 'sketch', body: '', drawing };
  assert.throws(() => {
    for (;;) book.say(alice, sketch);
  }, /group is full/);
  const size = JSON.stringify(book.state).length;
  assert.ok(size > LIMITS.roomBytes * 0.9 && size <= LIMITS.roomBytes);
  book.refuses(alice, sketch, /group is full/);
});

test('sketches with too much in them, or nothing, are refused', () => {
  const dot = [0.5, 0.5];
  const stroke = (length) => ({ points: Array.from({ length }, () => dot) });
  assert.equal(normalizeDrawing([{ points: [dot], color: 'bad' }])[0].color, '#293d35');
  assert.equal(normalizeDrawing([{ points: [dot], color: '#8e4145', width: 9 }])[0].width, 2.5);
  assert.throws(() => normalizeDrawing([]), /Draw something/);
  assert.throws(() => normalizeDrawing('circle'), /too many strokes/);
  assert.throws(() => normalizeDrawing(Array(101).fill(stroke(1))), /too many strokes/);
  assert.throws(() => normalizeDrawing(Array(5).fill(stroke(1601))), /too large/);
  for (const bad of [null, {}, stroke(0), stroke(2001)]) {
    assert.throws(() => normalizeDrawing([bad]), /Invalid sketch stroke/);
  }
  for (const point of [[Infinity, 0], [-0.1, 0], [0, 1.1], [0], [0, 0, 0], ['0', 0], null]) {
    assert.throws(() => normalizeDrawing([{ points: [point] }]), /coordinates/);
  }
});

test('a link leads to a website, and to nothing else', () => {
  assert.equal(safeUrl('https://example.com'), 'https://example.com/');
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'not a link', '']) {
    assert.equal(safeUrl(url), '');
  }
});
