import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, applyCommand, LIMITS } from '../shared/state.js';
import { unpack, allow, moveOut, due, purge, photosIn, withAddresses, measure } from '../worker/photos.js';

const me = { id: 'photo-author-0001', secretHash: 'hash' },
  DAY = 86400000;
const png =
  'data:image/png;base64,' +
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 2, 0, 0, 0, 1, 0]).toString(
    'base64',
  );
const start = () => applyCommand(createState(), { type: 'join', name: 'Martin' }, me);
const add = (state, extra = {}, now = Date.now()) => {
  const { command, photos } = unpack(
    { type: 'add-note', topicId: state.topics[0].id, kind: 'image', body: '', image: png, ...extra },
    state,
  );
  return { state: applyCommand(state, command, me, now), photos };
};

test('a photo is taken out of the note, which only names it', () => {
  const { state, photos } = add(start()),
    [id] = photos.keys(),
    note = state.topics[0].notes[0];
  assert.equal(note.image, `photo:${id}:512x256`);
  assert.deepEqual([...photosIn(state)], [id]);
  assert.equal(photos.get(id).data.length, 24);
  const shown = withAddresses(state, 'our-room').topics[0].notes[0];
  assert.equal(shown.image, `/api/rooms/our-room/photos/${id}`);
  assert.deepEqual(shown.imageSize, [512, 256]);
  assert.throws(() => unpack({ type: 'add-note', kind: 'image', image: note.image }, state), /smaller image/);
  assert.equal(measure(new Uint8Array([1, 2, 3])), null);
});

test('a group and a person can add only so many photos', () => {
  let state = start();
  const now = Date.now();
  for (let i = 0; i < LIMITS.photosAnHour; i++) state = add(state, {}, now).state;
  const more = { type: 'add-note' };
  assert.throws(() => allow(state, more, me.id, 1, now), /last hour/);
  assert.doesNotThrow(() => allow(state, more, 'someone-else-01', 1, now));
  assert.doesNotThrow(() => allow(state, more, me.id, 1, now + 3600001));
  assert.throws(
    () => allow(state, more, 'someone-else-01', LIMITS.photos - LIMITS.photosAnHour + 1, now),
    /as many as it can keep/,
  );
});

test('a notebook from before gives up its photos and keeps everything else', () => {
  let state = start();
  const topicId = state.topics[0].id;
  state = applyCommand(state, { type: 'add-note', topicId, kind: 'image', body: 'Whiteboard', image: png }, me);
  state = applyCommand(state, { type: 'add-note', topicId, body: 'Words' }, me);
  state.topics[0].notes[0].deleted = true; // deleted before the day was written down
  const { state: next, photos } = moveOut(state, 5000);
  assert.equal(photos.size, 1);
  assert.match(next.topics[0].notes[0].image, /^photo:/);
  assert.equal(next.topics[0].notes[0].deletedAt, 5000);
  assert.deepEqual(next.topics[0].notes[1], state.topics[0].notes[1]);
  assert.match(state.topics[0].notes[0].image, /^data:/, 'the old one is not touched');
  assert.equal(moveOut(next), null, 'only once');
});

test('a deleted photo stays thirty days, also in a cancelled gathering', () => {
  const now = Date.now();
  let { state } = add(start(), { body: 'Caption' }, now);
  assert.equal(due(state, 30), null);
  const at = { topicId: state.topics[0].id, noteId: state.topics[0].notes[0].id };
  const deleted = applyCommand(state, { type: 'delete-note', ...at }, me, now);
  assert.equal(due(deleted, 30), now + 30 * DAY);
  assert.equal(due(applyCommand(deleted, { type: 'restore-note', ...at }, me, now), 30), null);
  assert.equal(purge(deleted, 30, now + 30 * DAY - 1).gone.length, 0);
  const { state: after, gone } = purge(deleted, 30, now + 30 * DAY);
  assert.equal(gone.length, 1);
  assert.equal(after.topics[0].notes[0].body, 'Caption');
  assert.equal(after.topics[0].notes[0].photoGone, true);
  assert.equal(after.revision, deleted.revision + 1);
  state = applyCommand(state, { type: 'create-topic', title: 'Next' }, me, now);
  assert.equal(
    due(applyCommand(state, { type: 'delete-topic', topicId: at.topicId }, me, now + 5), 30),
    now + 5 + 30 * DAY,
  );
});
