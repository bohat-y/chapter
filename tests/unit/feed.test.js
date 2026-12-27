import assert from 'node:assert/strict';
import test from 'node:test';
import { createState } from '../../shared/state.js';
import { atomFeed } from '../../worker/feed.js';
import { alice, notebook } from './notebook.js';

const FEED = new URL('https://chapter.test/api/feeds/object.atom?key=one');
const inside = (xml, name) => xml.match(new RegExp(`<${name}[^>]*>([^<]*)</${name}>`))[1];
// Every entry by its title, with what a reader shows of it.
const entriesOf = (xml) =>
  Object.fromEntries(
    xml
      .split('<entry>')
      .slice(1)
      .map((entry) => [
        inside(entry, 'title'),
        ['name', 'published', 'updated', 'content'].map((name) => inside(entry, name)),
      ]),
  );
const idsOf = (xml) => [...xml.matchAll(/<id>(.*?)<\/id>/g)].map(([, id]) => id);

test('any text makes a valid feed', () => {
  const state = createState(true);
  state.name = 'Art & Music';
  state.topics[0].notes[0].body = 'Keep <this>\u0001 and 🙂';
  const xml = atomFeed(state, FEED);
  assert.match(xml, /<title>Art &amp; Music<\/title>/);
  assert.match(xml, /Keep &lt;this&gt; and 🙂/);
});

test('it tells who wrote what and when, without what was deleted', () => {
  const book = notebook(alice);
  book.say(
    alice,
    { type: 'create-topic', title: 'BBQ', date: '2026-12-31', time: '17:00', place: 'Here' },
    { id: 'b' },
  );
  book.write(alice, 'Why?', 'question', { kind: 'question' });
  book.write(alice, 'Gone', 'gone');
  book.say(alice, { type: 'reply', noteId: 'question', body: 'Because' });
  book.say(
    alice,
    { type: 'edit-note', noteId: 'question', revision: 1, body: 'Why not?' },
    { now: Date.UTC(2027, 0, 1) },
  );
  book.say(alice, { type: 'delete-note', noteId: 'gone' });
  const entries = entriesOf(atomFeed(book.state, FEED));
  const [first, question, reply] = [book.topic(), book.note('question'), book.note('question').replies[0]];
  const at = (ms) => new Date(ms).toISOString();
  assert.deepEqual(entries, {
    [`Reply · ${first.title}`]: ['Alice', at(reply.createdAt), at(reply.createdAt), 'Because'],
    [`Question · ${first.title}`]: ['Alice', at(question.createdAt), '2027-01-01T00:00:00.000Z', 'Why not?'],
    BBQ: [book.state.name, ...Array(2).fill(at(book.topic('b').createdAt)), '2026-12-31 · 17:00 · Here'],
    [first.title]: [book.state.name, ...Array(2).fill(at(first.createdAt)), first.date],
  });
  book.say(alice, { type: 'delete-topic', topicId: 'b' });
  assert.doesNotMatch(atomFeed(book.state, FEED), /BBQ/);
});

test('a reader sees nothing twice, also after the link was changed', () => {
  const ids = idsOf(atomFeed(createState(true), FEED));
  const changed = new URL(FEED);
  changed.searchParams.set('key', 'two');
  assert.deepEqual(idsOf(atomFeed(createState(true), changed)), ids);
  assert.equal(new Set(ids).size, ids.length);
});

test('it holds the newest hundred', () => {
  const book = notebook(alice);
  for (let i = 0; i < 104; i++) book.write(alice, 'x', `n-${i}`);
  const ids = idsOf(atomFeed(book.state, FEED)).slice(1); // the first is the feed itself
  assert.equal(ids.length, 100);
  assert.ok(ids[0].endsWith('#note-n-103') && ids.at(-1).endsWith('#note-n-4'));
});
