import assert from 'node:assert/strict';
import test from 'node:test';
import { orderedNotes } from '../../shared/state.js';
import { alice, notebook } from './notebook.js';

const board = (...ids) => {
  const book = notebook(alice);
  for (const id of ids) book.write(alice, id, id);
  return Object.assign(book, {
    move: (noteId, to) => book.say(alice, { type: 'move-note', noteId, ...to }),
    refusesMove: (noteId, to, reason) => book.refuses(alice, { type: 'move-note', noteId, ...to }, reason),
    order: () => orderedNotes(book.topic().notes).map((n) => n.id),
    columns: () => Object.fromEntries(book.topic().notes.map((n) => [n.id, n.column])),
  });
};

test('the newest note is on top, also after somebody arranged them', () => {
  const { write, move, order } = board('a', 'b', 'c');
  assert.deepEqual(order(), ['c', 'b', 'a']);
  move('a', { index: 0 });
  assert.deepEqual(order(), ['a', 'c', 'b']);
  write(alice, 'd', 'd');
  assert.deepEqual(order(), ['d', 'a', 'c', 'b']);
});

test('questions keep the order they were asked in', () => {
  const { write, refusesMove, order } = board('a');
  write(alice, 'Why?', 'why', { kind: 'question' });
  refusesMove('why', { index: 0 }, /own order/);
  assert.deepEqual(order(), ['a']);
});

test('a note goes before another one, also when more arrive while it is dragged', () => {
  const { say, write, move, order, refusesMove } = board('a', 'b', 'c');
  write(alice, 'd', 'd');
  move('a', { beforeId: 'b' });
  assert.deepEqual(order(), ['d', 'c', 'a', 'b']);
  write(alice, 'e', 'e');
  assert.deepEqual(order(), ['e', 'd', 'c', 'a', 'b']);
  move('e', { beforeId: null });
  assert.deepEqual(order(), ['d', 'c', 'a', 'b', 'e'], 'before nothing is at the end');

  say(alice, { type: 'delete-note', noteId: 'b' });
  refusesMove('a', { beforeId: 'b' }, { status: 409, message: /position changed/ });
  refusesMove('a', {}, { status: 409 });
  say(alice, { type: 'restore-note', noteId: 'b' });
  assert.deepEqual(order(), ['d', 'c', 'a', 'b', 'e'], 'it comes back where it was');
});

test('on a wide screen a note stays in the column it was put in, and the others in theirs', () => {
  const { write, move, order, columns, note } = board('a', 'b', 'c', 'd');
  const placements = [
    { id: 'a', column: 0 },
    { id: 'b', column: 0.5 },
    { id: 'c', column: 1 },
    { id: 'd', column: 0 },
  ];
  move('a', { beforeId: 'c', column: 1, columnCount: 3, placements });
  assert.deepEqual(columns(), { a: 1, b: 0.5, c: 1, d: 0 });
  assert.deepEqual(
    order().filter((id) => note(id).column === 1),
    ['a', 'c'],
  );
  move('b', { beforeId: null, column: 0, columnCount: 3, placements });
  assert.deepEqual(columns(), { a: 1, b: 0, c: 1, d: 0 }, 'a second screen can’t put back what the first one moved');
  move('c', { beforeId: 'd' });
  assert.deepEqual(columns(), { a: 1, b: 0, c: 1, d: 0 }, 'neither can a phone, which has no columns');
  write(alice, 'new', 'new');
  assert.equal(note('new').column, 0.5, 'a new note takes the emptiest column');
  assert.equal(order()[0], 'new');
});

test('a note can go into an empty column, and nonsense changes nothing', () => {
  const { move, refusesMove, note } = board('a', 'b');
  const to = { beforeId: null, column: 1, columnCount: 3, placements: [{ id: 'a', column: 0 }] };
  move('a', to);
  assert.equal(note('a').column, 1);
  refusesMove('b', { ...to, beforeId: 'a', column: 0 }, { status: 409, message: /another column/ });
  refusesMove('a', { ...to, beforeId: 'missing' }, { status: 409 });
  for (const wrong of [{ column: -1 }, { column: 2 }, { column: NaN }, { columnCount: 1 }, { columnCount: 4 }]) {
    refusesMove('a', { ...to, ...wrong }, /Choose a column/);
  }
  const twice = [to.placements[0], to.placements[0]];
  const many = Array.from({ length: 201 }, (_, i) => ({ id: `n-${i}`, column: 0 }));
  for (const placements of ['a', [null], [{ id: 7, column: 0 }], [{ id: 'a', column: Infinity }], twice, many]) {
    refusesMove('a', { ...to, placements }, /Invalid note positions/);
  }
});
