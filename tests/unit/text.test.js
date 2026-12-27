import assert from 'node:assert/strict';
import test from 'node:test';
import { esc, richText, richTextOverlay, trunc, versesHtml } from '../../src/content.js';

const words = (html) => html.replace(/<[^>]*>/g, '');
const gold = (start, end) => ({ start, end, color: 'gold' });

test('nothing that people write becomes a part of the page', () => {
  const nasty = `<img src=x onerror="alert('1')"> & John 3:16 <script>`;
  for (const html of [richText(nasty), richText(nasty, [gold(0, 40)]), richTextOverlay(nasty, [gold(3, 9)])]) {
    assert.doesNotMatch(html, /<(img|script)/);
    assert.equal(words(html), esc(nasty));
  }
  assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  assert.equal(esc(undefined), '');
});

test('a Bible reference becomes a button', () => {
  assert.equal(
    richText('See John 3:16!'),
    'See <button type="button" class="verse-ref" data-action="open-verse" data-ref="jhn.3.16.3.16.">John 3:16</button>!',
  );
});

test('highlights lie on their words, and colour a reference as a whole', () => {
  assert.equal(richText('Grace first', [gold(0, 5)]), '<mark class="nhl nhl-gold">Grace</mark> first');
  const [before, marked] = richText('In John 3:16 we read', [gold(5, 8)]).split('<mark class="nhl nhl-gold">');
  assert.equal(before, 'In ');
  assert.equal(words(marked.slice(0, marked.indexOf('</mark>'))), 'John 3:16');
  assert.equal(richText('Grace', [gold(3, 3), gold(NaN, 2), gold(4, 1)]), 'Grace', 'nothing to colour');
  assert.equal(
    richText('Grace', [gold(0, 2), { start: 2, end: 5, color: 'sky' }]),
    '<mark class="nhl nhl-gold">Gr</mark><mark class="nhl nhl-sky">ace</mark>',
  );
});

test('under the field lies the same text, letter for letter', () => {
  const text = 'One  two\nPs 23 and more';
  assert.equal(words(richTextOverlay(text, [gold(2, 12)])), text);
  assert.equal(richTextOverlay('One\n'), 'One\n\u200b', 'a field shows an empty last line');
});

test('a note shows each passage once, and at most three', () => {
  const shown = (text) => versesHtml(text).match(/<figure/g)?.length ?? 0;
  assert.equal(shown('Nothing here'), 0);
  assert.equal(shown('John 3:16 and again John 3:16'), 1);
  assert.equal(shown('John 3:16, Ps 23, Rom 12:18, Jude 3'), 3);
});

test('long words are cut short', () => {
  assert.equal(trunc('  one\n two  ', 20), 'one two');
  assert.equal(trunc('one two three', 8), 'one two…');
  assert.equal(trunc(null, 8), '');
});
