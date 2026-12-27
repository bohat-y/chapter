import assert from 'node:assert/strict';
import test from 'node:test';
import { LETTERS, sound, spaced, tidy } from '../../shared/handover.js';

test('a code reads the same however it is typed', () => {
  assert.equal(tidy(' kmpt-7x4r '), 'KMPT7X4R');
  assert.equal(tidy('KMPT 7X4R 999'), 'KMPT7X4R');
  assert.equal(tidy(undefined), '');
  assert.equal(spaced('KMPT7X4R'), 'KMPT 7X4R');
  assert.equal(spaced('KMPT'), 'KMPT');
  assert.equal(new Set(LETTERS).size, 29);
});

test('only what is known goes along', () => {
  const who = { id: 'phone-identity-1', token: 't'.repeat(72), name: ' Bo ', persona: 'peter' };
  const good = sound({
    ...who,
    extra: 'x',
    image: 'javascript:alert(1)',
    groups: [{ room: 'friday-evening', name: 'Friday', more: 1 }, { room: '../x' }, null],
    marks: {
      'friday-evening': {
        'note-1': [
          { start: 0, end: 4, color: 'gold', x: 1 },
          { start: 4, end: 2, color: 'gold' },
          { start: 0, end: 1, color: 'red;' },
        ],
        __proto__x: [{ start: 0, end: 4, color: 'gold' }],
      },
      'empty-one': {},
    },
    hidden: { 'friday-evening': ['note-2', 7] },
    feeds: {
      'friday-evening': `https://a.example/api/feeds/${'a'.repeat(64)}.atom?key=${'b'.repeat(64)}`,
      'other-room': 'https://evil.example/',
    },
  });
  assert.deepEqual(good, {
    ...who,
    name: 'Bo',
    image: '',
    groups: [{ room: 'friday-evening', name: 'Friday' }],
    marks: { 'friday-evening': { 'note-1': [{ start: 0, end: 4, color: 'gold' }] } },
    hidden: { 'friday-evening': ['note-2'] },
    feeds: { 'friday-evening': `https://a.example/api/feeds/${'a'.repeat(64)}.atom?key=${'b'.repeat(64)}` },
  });
  assert.deepEqual(sound(good), good);
  for (const bad of [null, {}, { ...who, token: 'short' }, { ...who, id: 'x' }, { ...who, name: '' }])
    assert.throws(() => sound(bad), /new code/);
});
