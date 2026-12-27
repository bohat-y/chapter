import assert from 'node:assert/strict';
import test from 'node:test';
import { LIMITS, applyCommand, createState } from '../../shared/state.js';
import { allow, due, measure, moveOut, photosIn, purge, unpack, withAddresses } from '../../worker/photos.js';
import { alice as me } from './notebook.js';

const DAY = 86_400_000;
// The first 24 bytes of a PNG: what it is, and how large.
const png = (width, height) => {
  const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, ...Array(8)]);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return [...bytes];
};
const address = (bytes) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;
const photo = address(png(512, 256));
const start = () => applyCommand(createState(), { type: 'join', name: 'Martin' }, me);
const add = (state, extra = {}, now = Date.now()) => {
  const { command, photos } = unpack(
    { type: 'add-note', topicId: state.topics[0].id, kind: 'image', body: '', image: photo, ...extra },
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
});

test('the size of a photo is read out of the file, whatever stands before it', () => {
  const size = [0xff, 0xc2, 0, 17, 8, 0x03, 0x20, 0x04, 0x4c, 3]; // 800 high, 1100 wide
  const camera = [0xff, 0xe1, 0, 6, 1, 2, 3, 4];
  const tables = [0xff, 0xc4, 0, 4, 9, 9]; // looks like a size, but is not one
  const jpeg = (...parts) => measure(new Uint8Array([0xff, 0xd8, ...parts.flat()]));
  assert.deepEqual(jpeg(size), [1100, 800]);
  assert.deepEqual(jpeg(camera, tables, size), [1100, 800]);
  assert.equal(jpeg(camera, tables), null);
  assert.equal(jpeg([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), null);
  assert.deepEqual(measure(new Uint8Array(png(70_000, 3))), [70_000, 3]);
  assert.equal(measure(new Uint8Array([1, 2, 3])), null);
});

test('a photo without a size is kept without one', () => {
  for (const strange of [[1, 2, 3], png(0, 100), png(100_000, 100)]) {
    const { state, photos } = add(start(), { image: address(strange) });
    assert.equal(state.topics[0].notes[0].image, `photo:${[...photos.keys()][0]}`);
    assert.equal(withAddresses(state, 'our-room').topics[0].notes[0].imageSize, undefined);
  }
});

test('a group and a person can add only so many photos', () => {
  let state = start();
  const now = Date.now();
  for (let i = 0; i < LIMITS.photosAnHour; i++) state = add(state, {}, now).state;
  const more = { type: 'add-note' };
  assert.throws(() => allow(state, more, me.id, 1, now), /last hour/);
  assert.doesNotThrow(() => allow(state, more, 'somebody-else-1', 1, now));
  assert.doesNotThrow(() => allow(state, more, me.id, 1, now + DAY / 24 + 1));
  assert.throws(
    () => allow(state, more, 'somebody-else-1', LIMITS.photos - LIMITS.photosAnHour + 1, now),
    /as many as it can keep/,
  );
});

test('deleted photos make room for others, but not for ever more of them', () => {
  const image = 'photo:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const photos = (count, more) =>
    Array.from({ length: count }, () => ({ image, authorId: 'x', createdAt: 0, ...more }));
  const kept = photos(LIMITS.photos - 1);
  const inGatherings = (...topics) => ({ topics: topics.map(([notes, more]) => ({ notes, ...more })) });
  const room = (state) => allow(state, { type: 'import-gathering' }, 'x', 1);
  room(inGatherings([kept]));
  room(inGatherings([[...kept, ...photos(LIMITS.photos, { deleted: true })]]));
  room(inGatherings([kept], [photos(LIMITS.photos), { deleted: true }]));
  assert.throws(() => room(inGatherings([photos(LIMITS.photos)])), /as many as it can keep/);
  const lately = photos(LIMITS.photos + 1, { deleted: true });
  assert.throws(() => room(inGatherings([[...kept, ...lately]])), /deleted lately/);
});

test('a notebook from before gives up its photos and keeps everything else', () => {
  let state = start();
  const topicId = state.topics[0].id;
  state = applyCommand(state, { type: 'add-note', topicId, kind: 'image', body: 'Whiteboard', image: photo }, me);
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
