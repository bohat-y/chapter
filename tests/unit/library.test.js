import assert from 'node:assert/strict';
import test from 'node:test';
import { booksOf, chaptersOf } from '../../src/library/shelf.js';

const note = (kind = 'thought', more = {}) => ({ kind, ...more });
let n = 0;
const topic = (date, title, notes = [], more = {}) => ({ id: `t${++n}`, date, title, createdAt: n, notes, ...more });

test('one book for each month, in order, with its chapters numbered', () => {
  const books = booksOf(
    [
      topic('2026-12-03', 'Waiting well'),
      topic('2025-11-05', 'Neighbour'),
      topic('2026-12-10', 'A light'),
      topic('2026-02-01', 'Love'),
    ],
    '2026-12-23',
  );
  assert.deepEqual(
    books.map((b) => [b.key, b.chapters, b.now]),
    [
      ['2025-11', 1, false],
      ['2026-02', 1, false],
      ['2026-12', 2, true],
    ],
  );
  assert.deepEqual(
    books[2].list.map((c) => [c.number, c.title]),
    [
      [1, 'Waiting well'],
      [2, 'A light'],
    ],
  );
  assert.equal(chaptersOf(books[0]), '1 chapter');
  assert.equal(chaptersOf(books[2]), '2 chapters');
});

test('what is still to come waits in this month’s book, and next month has none yet', () => {
  const books = booksOf(
    [
      topic('2026-12-10', 'A light'),
      topic('2026-12-26', 'BBQ', [], { place: 'Thomas’s house' }),
      topic('2027-01-09', 'New year'),
    ],
    '2026-12-23',
  );
  assert.equal(books.length, 1);
  assert.deepEqual(
    books[0].list.map((c) => [c.title, c.number, c.ahead, c.said]),
    [
      ['A light', 1, false, ''],
      ['BBQ', 0, true, 'Coming up, Thomas’s house'],
    ],
  );
  assert.equal(books[0].chapters, 1);
  assert.deepEqual(booksOf([topic('2027-01-09', 'New year')], '2026-12-23'), []);
  assert.equal(chaptersOf(booksOf([topic('2026-12-26', 'BBQ')], '2026-12-23')[0]), 'Nothing yet');
});

test('the quill writes the latest chapter, only while the month lasts', () => {
  const list = [topic('2026-11-05', 'Neighbour'), topic('2026-11-12', 'Hope'), topic('2026-11-30', 'Later')];
  assert.equal(booksOf(list, '2026-11-12')[0].pen, list[1].id);
  assert.equal(booksOf(list, '2026-11-15')[0].pen, list[1].id);
  assert.equal(booksOf(list, '2026-12-01')[0].pen, undefined);
});

test('chapters say what is in them, without what was deleted', () => {
  const [book] = booksOf(
    [topic('2026-12-03', 'x', [note('question'), note('question', { deleted: true }), note(), note('prayer')])],
    '2026-12-23',
  );
  assert.equal(book.list[0].said, '1 question, 2 notes');
});

test('books get thicker with what is written, but a year always fits on its shelf', () => {
  const year = Array.from({ length: 12 }, (_, m) =>
    topic(
      `2026-${String(m + 1).padStart(2, '0')}-02`,
      'x',
      Array.from({ length: 90 }, () => note()),
    ),
  );
  const books = booksOf(year, '2026-12-23');
  assert.ok(books.reduce((s, b) => s + b.thick, 0) <= 500.001);
  const [thin, thick] = booksOf([topic('2026-01-02', 'x'), topic('2026-02-02', 'x', [note(), note()])], '2026-12-23');
  assert.ok(thick.thick > thin.thick);
});
