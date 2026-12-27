// Photos beside the notebook.
import assert from 'node:assert/strict';
import { API, begin, group, person, test, wait } from './harness.js';

const anna = person('anna');

// So many kilobytes of a photo, 1100 by 800.
export function jpeg(kilobytes, fill = 65) {
  const bytes = new Uint8Array(kilobytes * 1000).fill(fill);
  bytes.set([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x03, 0x20, 0x04, 0x4c]);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return {
    bytes,
    note: { type: 'add-note', kind: 'image', body: '', image: 'data:image/jpeg;base64,' + btoa(binary) },
  };
}
const add = async (g, photo) => (await g.say(anna, photo.note)).state.topics[0].notes.at(-1);
const open = (app, note) => app.fetch(new URL(note.image, API));

test('a note only names its photo, and the photo comes back as it was', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const photo = jpeg(150);
  const note = await add(g, photo);
  assert.ok(note.image.startsWith(`/api/rooms/${g.room}/photos/`));
  assert.deepEqual(note.imageSize, [1100, 800]);
  assert.ok(JSON.stringify(await g.read()).length < 3000, 'the notebook stays small');
  const response = await open(APP, note);
  assert.equal(response.headers.get('Content-Type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), photo.bytes);
});

test('photos stay in their group, and nobody can name one themselves', async ({ APP }) => {
  const [g, other] = [await begin(APP, [anna]), await begin(APP, [anna])];
  const id = (await add(g, jpeg(2))).image.split('/').at(-1);
  assert.equal((await other.fetch(`/photos/${id}`)).status, 404);
  assert.equal((await g.say(anna, { ...jpeg(2).note, image: `photo:${id}` })).status, 400);
});

test('a photo sent twice is kept once', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const command = { ...jpeg(2).note, id: crypto.randomUUID() };
  const answers = await Promise.all([g.say(anna, command), g.say(anna, command)]);
  assert.deepEqual(
    answers.map((r) => r.status),
    [200, 200],
  );
  assert.equal((await g.say(anna, command)).state.topics[0].notes.length, 1);
});

test('twenty photos an hour, from one person', async ({ APP }) => {
  const g = await begin(APP, [anna, person('ben')]);
  const statuses = [];
  for (let i = 0; i < 21; i++) statuses.push((await g.say(anna, jpeg(2, i).note)).status);
  assert.deepEqual(statuses, [...Array(20).fill(200), 429]);
  assert.equal((await g.say(person('ben'), jpeg(2).note)).status, 200);
});

test('from one address photos come slowly, and words as fast as they like', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const send = async (command) => {
    const body = JSON.stringify({ auth: anna, command: { topicId: g.topicId, ...command } });
    const headers = { 'CF-Connecting-IP': 'somebody-in-a-hurry', 'Content-Length': String(body.length) };
    return (await g.fetch('/command', { method: 'POST', headers, body })).status;
  };
  assert.equal(await send(jpeg(60).note), 429);
  assert.equal(await send({ type: 'add-note', body: 'Hello' }), 200);
});

test('a photo out of a file is kept too', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const at = 1700000000000;
  const note = {
    id: crypto.randomUUID(),
    authorId: 'someone',
    kind: 'image',
    createdAt: at,
    image: jpeg(2).note.image,
  };
  const gathering = { id: 'elsewhere', title: 'Brought along', createdAt: at, notes: [note] };
  const people = [{ id: 'someone', name: 'Someone' }];
  const { state } = await g.say(anna, { type: 'import-gathering', gathering, people });
  assert.ok((await open(APP, state.topics.at(-1).notes[0])).ok);
});

test('a deleted photo can come back for a while; then it is gone and there is room again', async ({ FORGETFUL }) => {
  const g = await begin(FORGETFUL, [anna]);
  const first = await add(g, jpeg(186));
  for (let i = 1; i < 4; i++) assert.ok(await add(g, jpeg(186, i)));
  assert.equal((await g.say(anna, jpeg(186).note)).status, 507);
  const say = (type) => g.say(anna, { type, noteId: first.id });

  await say('delete-note');
  await say('restore-note');
  await wait(1300);
  assert.ok((await open(FORGETFUL, first)).ok, 'brought back in time, it stays');

  await say('delete-note');
  await wait(1500);
  assert.equal((await open(FORGETFUL, first)).status, 404);
  const late = (await say('restore-note')).state.topics[0].notes.find((n) => n.id === first.id);
  assert.deepEqual([late.photoGone, late.image], [true, '']);
  assert.equal((await g.say(anna, jpeg(186).note)).status, 200);
});

test('all groups together have room for so many photos', async ({ SMALL }) => {
  const groups = [];
  for (let i = 0; i < 3; i++) groups.push(await begin(SMALL, [anna]));
  const send = (i) => groups[i % 3].say(anna, jpeg(186, i).note);
  const count = (answers, status) => answers.filter((r) => r.status === status).length;
  const answers = await Promise.all(Array.from({ length: 8 }, (_, i) => send(i)));
  assert.deepEqual([count(answers, 200), count(answers, 507)], [4, 4]);
  for (let i = 0; i < 4; i++) await Promise.all([0, 1, 2].map(send));
  assert.equal((await groups[0].say(anna, jpeg(40).note)).status, 200, 'what was refused does not count');
  assert.equal((await groups[0].write(anna, 'Words still fit')).status, 200);
});

test('when everything is full no new group can begin, and the others go on', async ({ FULL }) => {
  const g = await begin(FULL, [anna]);
  const points = Array.from({ length: 2000 }, (_, i) => [((i * 7) % 9999) / 10000, ((i * 13) % 9999) / 10000]);
  const drawing = Array(4).fill({ color: '#293d35', width: 5, points });
  let sketches = 0;
  while ((await group(FULL).make()).ok) {
    assert.ok(++sketches < 15, 'it never gets full');
    assert.equal((await g.write(anna, '', { kind: 'sketch', drawing })).status, 200);
    await wait(50); // it says how much it holds a moment later
  }
  assert.equal((await group(FULL).make()).status, 503);
  assert.equal((await g.write(anna, 'Still here')).status, 200);
});
