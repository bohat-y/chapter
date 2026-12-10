import assert from 'node:assert/strict';
import test from 'node:test';
import { createState } from '../shared/state.js';
import { atomFeed } from '../worker/feed.js';

test('Atom handles older notebooks, reserved XML characters, and stable entry IDs', () => {
  const state = createState(true);
  const url = new URL('https://chapter.test/api/feeds/object.atom?key=one');
  state.name = 'Art & Music';
  state.topics[0].notes[0].body = 'Keep <this>\u0001 and 🙂';
  const xml = atomFeed(state, url);
  assert.match(xml, /Art &amp; Music/);
  assert.match(xml, /Keep &lt;this&gt; and 🙂/);
  assert.doesNotMatch(xml, /[\u0001]/);
  const ids = (text) => Array.from(text.matchAll(/<id>(.*?)<\/id>/g), (m) => m[1]);
  const rotated = new URL(url);
  rotated.searchParams.set('key', 'two');
  assert.deepEqual(ids(xml), ids(atomFeed(state, rotated)));
  assert.equal(new Set(ids(xml)).size, ids(xml).length);
  const t = state.topics[0];
  t.deleted = true;
  assert(!atomFeed(state, url).includes('#gathering-' + t.id + '<'));
});

test('a subscription contains at most the newest hundred entries', () => {
  const s = createState(false, 0);
  for (let i = 0; i < 104; i++)
    s.topics[0].notes.push({ id: String(i), kind: 'thought', body: 'n' + i, createdAt: i + 1, replies: [] });
  const xml = atomFeed(s, new URL('https://chapter.test/feed'));
  assert.equal(xml.match(/<entry>/g).length, 100);
  assert(!xml.includes('#note-3<'));
  assert(xml.includes('#note-103<'));
});
