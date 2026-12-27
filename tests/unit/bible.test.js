import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { BOOKS, VERSIONS, findReferences, label, parseKey, refKey } from '../../src/bible.js';

const found = (text) => findReferences(text).map((r) => [label(r), r.version ?? ''].join(' ').trim());

test('references are found the way people type them', () => {
  for (const [text, reference] of [
    ['John 3:16', 'John 3:16'],
    ['Jn 3:16', 'John 3:16'],
    ['john 3:16', 'John 3:16'],
    ['1 Cor 13:4-7', '1 Corinthians 13:4–7'],
    ['1Cor 13:4–7', '1 Corinthians 13:4–7'],
    ['First Corinthians 13:4', '1 Corinthians 13:4'],
    ['II Tim. 3:16', '2 Timothy 3:16'],
    ['Romans 12:18-13:2', 'Romans 12:18–13:2'],
    ['Matthew 5-7', 'Matthew 5–7'],
    ['Ps 23 (KJV)', 'Psalms 23 kjv'],
    ['John 3:16 ASV', 'John 3:16 asv'],
    ['Jude 3', 'Jude 3'],
  ]) {
    assert.deepEqual(found(`We read ${text}, together.`), [reference], text);
  }
});

test('ordinary words are left alone', () => {
  for (const text of [
    'I am 5',
    'my job 3 years ago',
    'mark 5 of them',
    'jn 3',
    'John 3000',
    'Is 5 enough?',
    'John 99:1',
    '',
  ]) {
    assert.deepEqual(found(text), [], text);
  }
});

test('each one knows where it is and what it is called', () => {
  const [ref] = findReferences('See 1 cor 13:4-7 today');
  assert.deepEqual([ref.index, ref.length, ref.text], [4, 12, '1 cor 13:4-7']);
  assert.equal(label(ref), '1 Corinthians 13:4–7');
  assert.equal(refKey(ref), '1co.13.4.13.7.');
  assert.equal(label(parseKey(refKey(ref))), label(ref));
});

test('every version has every book, with all its chapters', () => {
  for (const version of Object.keys(VERSIONS)) {
    for (const [id, name, count] of BOOKS) {
      const file = new URL(`../../public/bible/${version}/${id}.json`, import.meta.url);
      assert.ok(existsSync(file), `${version} ${name}`);
      const { chapters } = JSON.parse(readFileSync(file, 'utf8'));
      assert.equal(chapters.length, count, `${version} ${name}`);
      assert.ok(chapters.every((verses) => verses.length && verses.every((v) => typeof v === 'string')));
    }
  }
});
