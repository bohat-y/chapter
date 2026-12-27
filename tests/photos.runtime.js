// Photos beside the notebook, and one limit for the whole project (here one megabyte).
const jpeg = (kb, mark = 65) => {
  const b = new Uint8Array(kb * 1000).fill(mark);
  b.set([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x03, 0x20, 0x04, 0x4c]); // 1100 by 800
  let text = '';
  for (const x of b) text += String.fromCharCode(x);
  return { bytes: b, image: 'data:image/jpeg;base64,' + btoa(text) };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function photos(env, expect) {
  const group = (app, room) => {
    const auth = { id: 'photo-tester-' + room, token: 'p'.repeat(40) },
      base = 'https://chapter.test/api/rooms/' + room;
    const send = async (command) => {
      const r = await app.fetch(base + '/command', { method: 'POST', body: JSON.stringify({ auth, command }) });
      return { status: r.status, ...(await r.json()) };
    };
    return {
      base,
      send,
      get: async (path) => app.fetch(new URL(path, base)),
      start: async () => {
        const made = await app.fetch(base, { method: 'PUT' });
        if (!made.ok) return made.status;
        return (await send({ type: 'join', name: 'Reader' })).state.topics[0].id;
      },
    };
  };
  const g = group(env.APP, 'photo-room'),
    topicId = await g.start(),
    one = jpeg(150);
  const added = await g.send({ type: 'add-note', topicId, kind: 'image', body: '', image: one.image });
  const note = added.state.topics[0].notes[0];
  expect(
    note.image.startsWith('/api/rooms/photo-room/photos/') && note.imageSize.join('x') === '1100x800',
    'a note names its photo',
  );
  expect(JSON.stringify(added.state).length < 3000, 'the notebook stays small');
  const got = await g.get(note.image),
    bytes = new Uint8Array(await got.arrayBuffer());
  expect(
    got.headers.get('Content-Type') === 'image/jpeg' &&
      bytes.length === one.bytes.length &&
      bytes.every((x, i) => x === one.bytes[i]),
    'the same photo comes back',
  );
  const mine = note.image.split('/').at(-1);
  expect(
    (await g.send({ type: 'add-note', topicId, kind: 'image', body: '', image: 'photo:' + mine })).status === 400,
    'nobody can name a photo themselves',
  );
  expect(
    (await env.APP.fetch('https://chapter.test/api/rooms/integration/photos/' + mine)).status === 404,
    'photos stay in their group',
  );
  const id = crypto.randomUUID(),
    again = { type: 'add-note', id, topicId, kind: 'image', body: '', image: one.image };
  const [a, b] = await Promise.all([g.send(again), g.send(again)]);
  expect(
    a.status === 200 && b.status === 200 && (await g.send(again)).state.topics[0].notes.length === 2,
    'sent twice, kept once',
  );
  const twenty = [];
  for (let i = 0; i < 19; i++) twenty.push((await g.send({ ...again, id: undefined, image: jpeg(2, i).image })).status);
  expect(twenty.slice(0, 18).every((s) => s === 200) && twenty[18] === 429, 'twenty photos an hour: ' + twenty);
  const gathering = {
    id: 'first-gathering',
    title: 'Brought along',
    createdAt: 1700000000000,
    notes: [
      {
        id: crypto.randomUUID(),
        authorId: 'someone',
        kind: 'image',
        body: 'From a file',
        createdAt: 1700000000000,
        image: one.image,
      },
    ],
  };
  const brought = await g.send({ type: 'import-gathering', gathering, people: [{ id: 'someone', name: 'Someone' }] });
  expect((await g.get(brought.state.topics.at(-1).notes[0].image)).ok, 'an imported photo is kept too');

  // Three groups, eight photos at once, and room for four.
  const rooms = ['small-one', 'small-two', 'small-three'].map((r) => group(env.SMALL, r)),
    topics = [];
  for (const r of rooms) topics.push(await r.start());
  const tries = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      rooms[i % 3].send({
        type: 'add-note',
        topicId: topics[i % 3],
        kind: 'image',
        body: '',
        image: jpeg(186, i).image,
      }),
    ),
  );
  expect(
    tries.filter((t) => t.status === 200).length === 4 && tries.filter((t) => t.status === 507).length === 4,
    'the project limit holds: ' + tries.map((t) => t.status),
  );
  // Again and again, a few at once in one group: what is refused must not stay counted.
  for (let i = 0; i < 4; i++)
    await Promise.all(
      [0, 1, 2].map((k) =>
        rooms[k].send({ type: 'add-note', topicId: topics[k], kind: 'image', body: '', image: jpeg(186, k).image }),
      ),
    );
  expect(
    (await rooms[0].send({ type: 'add-note', topicId: topics[0], kind: 'image', body: '', image: jpeg(40).image }))
      .status === 200,
    'a small one still fits',
  );
  expect(
    (await rooms[0].send({ type: 'add-note', topicId: topics[0], body: 'Words still fit' })).status === 200,
    'notes still work',
  );

  // Deleted, it can come back for a while; then it is gone and there is room again.
  const at = tries.findIndex((t) => t.status === 200) % 3,
    r = rooms[at];
  const { notes } = (await r.send({ type: 'rename-circle', name: 'Small' })).state.topics[0],
    first = notes.find((n) => n.image);
  await r.send({ type: 'delete-note', topicId: topics[at], noteId: first.id });
  expect(
    (await r.send({ type: 'restore-note', topicId: topics[at], noteId: first.id })).status === 200 &&
      (await r.get(first.image)).ok,
    'restored in time',
  );
  await wait(1300);
  expect((await r.get(first.image)).ok, 'a restored photo stays');
  await r.send({ type: 'delete-note', topicId: topics[at], noteId: first.id });
  await wait(1500);
  expect((await r.get(first.image)).status === 404, 'a deleted photo goes for good');
  const late = (
    await r.send({ type: 'restore-note', topicId: topics[at], noteId: first.id })
  ).state.topics[0].notes.find((n) => n.id === first.id);
  expect(late.photoGone && !late.image, 'and says so');
  expect(
    (await r.send({ type: 'add-note', topicId: topics[at], kind: 'image', body: '', image: jpeg(180).image }))
      .status === 200,
    'its space is free again',
  );

  // Full altogether: no new groups, but the ones that are there go on.
  const drawing = [0, 1, 2, 3].map(() => ({
    color: '#293d35',
    width: 5,
    points: Array.from({ length: 2000 }, (_, i) => [((i * 7) % 9999) / 10000, ((i * 13) % 9999) / 10000]),
  }));
  for (let i = 0; i < 4; i++)
    expect(
      (await r.send({ type: 'add-note', topicId: topics[at], kind: 'sketch', body: '', drawing })).status === 200,
      'sketches still work',
    );
  await wait(100);
  expect((await group(env.SMALL, 'small-four').start()) === 503, 'no new group when everything is full');
  expect(
    (await r.send({ type: 'add-note', topicId: topics[at], body: 'Still here' })).status === 200,
    'a full project still takes words',
  );

  // The day's AI: 175 neurons here. Two suggestions (60 each) and one scan (50) fit, then no more of either.
  const ask = async (path, body) => {
    const r = await env.SMALL.fetch('https://chapter.test/api/' + path, { method: 'POST', body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const verses = () => ask('suggest', { question: 'How do we live at peace?' }),
    scan = () => ask('scan', { image: one.image });
  expect(
    (await verses()).text === 'Romans 12:18' &&
      (await scan()).questions.length === 1 &&
      (await verses()).status === 200,
    'AI answers',
  );
  const no = [await verses(), await scan()];
  expect(
    no.every((x) => x.status === 429) && /tomorrow/.test(no[0].error) && /type the questions/.test(no[1].error),
    'and stops for the day: ' + JSON.stringify(no),
  );
}
