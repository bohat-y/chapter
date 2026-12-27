import assert from 'node:assert/strict';
import test from 'node:test';
import { mark, shiftMarks, follow } from '../../src/marks.js';

const gold = (text, words) => mark([], text.indexOf(words), text.indexOf(words) + words.length, 'gold');
const seen = (list, text) => list.map((h) => text.slice(h.start, h.end));

test('a highlight follows its words when the note is edited somewhere else', () => {
  const before = 'Grace writes the first line',
    first = follow(gold(before, 'writes'), before);
  assert.equal(first[0].words, 'writes');
  assert.equal(follow(first, before), first, 'nothing to do is told by the same list');
  const after = 'Today, on the computer, Grace writes a line';
  assert.deepEqual(seen(follow(first, after), after), ['writes']);
  assert.deepEqual(follow(first, 'Grace wrote the first line'), []);
});

test('the nearest of the same words, and never two on one place', () => {
  const before = 'love, joy, love',
    late = follow(mark([], 11, 15, 'rose'), before);
  assert.equal(follow(late, 'love, and joy, love')[0].start, 15);
  const both = follow(mark(late, 0, 4, 'gold'), before);
  assert.equal(follow(both, 'only love').length, 1);
});

test('while you write, highlights keep to their words', () => {
  const before = 'one two three',
    after = 'one and two three';
  assert.deepEqual(seen(shiftMarks(gold(before, 'three'), before, after), after), ['three']);
});
