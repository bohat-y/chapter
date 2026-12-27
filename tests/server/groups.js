// Groups: beginning one, writing in it at the same time, earlier versions and the private feed.
import assert from 'node:assert/strict';
import { API, begin, connect, group, person, test } from './harness.js';

const [anna, ben] = ['anna', 'ben'].map(person);

test('a group exists only after somebody began it', async ({ APP }) => {
  const g = group(APP);
  assert.equal((await g.fetch()).status, 404);
  assert.equal((await g.say(anna, { type: 'join', name: 'Anna' })).status, 404);
  assert.equal((await g.make({ 'CF-Connecting-IP': 'somebody-in-a-hurry' })).status, 429, 'not too many at once');
  assert.equal((await g.fetch()).status, 404);
  assert.ok((await g.make()).ok);
  assert.ok((await g.fetch()).ok);
});

test('making it again keeps what is in it', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  await g.write(anna, 'Still here');
  await g.make();
  assert.equal((await g.notes())[0].body, 'Still here');
});

test('no other website can write into a group', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const init = { method: 'POST', headers: { Origin: 'https://elsewhere.example' }, body: '{}' };
  assert.equal((await g.fetch('/command', init)).status, 403);
});

test('two people save the same note: one of them hears that it changed', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const [note] = (await g.write(anna, 'Draft')).state.topics[0].notes;
  const edit = { type: 'edit-note', noteId: note.id, revision: note.revision };
  const answers = await Promise.all(['One', 'Two'].map((body) => g.say(anna, { ...edit, body })));
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409]);
  const [now] = await g.notes();
  assert.equal(now.revision, note.revision + 1);
  assert.equal(now.body, answers[0].status === 200 ? 'One' : 'Two');
});

test('what one writes appears for the others, and nobody sees a key', async ({ APP }) => {
  const g = await begin(APP, [anna, ben]);
  const phone = await connect(g);
  await phone.says('state');
  await g.write(ben, 'Hello');
  const { state, actor } = await phone.says('state');
  assert.deepEqual([state.topics[0].notes[0].body, actor], ['Hello', ben.id]);
  assert.doesNotMatch(JSON.stringify(state), /secretHash/);
  assert.doesNotMatch(JSON.stringify(await g.read()), /secretHash/);

  phone.send({ id: 'one', auth: anna, command: { type: 'add-note', topicId: g.topicId, body: 'From the phone' } });
  assert.equal((await phone.says('ack')).id, 'one');
  assert.equal((await g.notes()).length, 2, 'said over the connection, it is kept too');
  phone.close();
});

test('the connection goes on after something was refused', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const phone = await connect(g);
  phone.send({ id: 'wrong', auth: anna, command: { type: 'reply', topicId: g.topicId, noteId: 'nowhere', body: 'x' } });
  assert.match((await phone.says('error')).message, /could not be found/);
  phone.send({ id: 'right', auth: anna, command: { type: 'add-note', topicId: g.topicId, body: 'x' } });
  assert.equal((await phone.says('ack')).id, 'right');
  phone.close();
});

test('only you can look at the earlier versions of your note', async ({ APP }) => {
  const g = await begin(APP, [anna, ben]);
  const [note] = (await g.write(anna, 'Draft')).state.topics[0].notes;
  const edit = { type: 'edit-note', noteId: note.id, revision: note.revision };
  await Promise.all(['One', 'Two'].map((body) => g.say(anna, { ...edit, body })));
  const history = (who) => g.ask(who, 'history', { noteId: note.id });
  const { versions } = await history(anna);
  assert.deepEqual([versions.length, versions[1].body], [2, 'Draft'], 'without the edit that was refused');
  assert.equal((await history(ben)).status, 404);
  assert.equal((await history({ ...anna, token: 'z'.repeat(40) })).status, 403);
});

test('a feed shows what is there now, and gives nothing else away', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const [note] = (await g.write(anna, 'Draft')).state.topics[0].notes;
  await g.say(anna, { type: 'edit-note', noteId: note.id, revision: note.revision, body: 'Better' });
  const { url } = await g.ask(anna, 'subscription', { action: 'issue' });
  assert.ok(!url.includes(g.room) && !url.includes(anna.token));
  const feed = await APP.fetch(url);
  const xml = await feed.text();
  assert.match(feed.headers.get('Content-Type'), /atom\+xml/);
  assert.match(xml, /Better/);
  assert.doesNotMatch(xml, /Draft/);
  assert.ok(!xml.includes(g.room), 'nobody can join with it');
  assert.equal((await APP.fetch(url, { method: 'PUT' })).status, 405);
  await g.say(anna, { type: 'delete-note', noteId: note.id });
  assert.doesNotMatch(await (await APP.fetch(url)).text(), /Better/);
});

test('everyone has a feed address of their own, to change or switch off', async ({ APP }) => {
  const g = await begin(APP, [anna, ben]);
  const issue = async (who) => (await g.ask(who, 'subscription', { action: 'issue' })).url;
  const status = async (url) => (await APP.fetch(url)).status;
  const [first, bens] = [await issue(anna), await issue(ben)];
  const second = await issue(anna);
  assert.deepEqual([await status(first), await status(second)], [404, 200]);
  await g.ask(anna, 'subscription', { action: 'revoke' });
  assert.deepEqual([await status(second), await status(bens)], [404, 200]);
  const stranger = { ...anna, token: 'z'.repeat(40) };
  assert.equal((await g.ask(stranger, 'subscription', { action: 'issue' })).status, 403);
  assert.equal(await status(`${API}feeds/${'a'.repeat(64)}.atom?key=${'b'.repeat(64)}`), 404);
});

test('a preview has groups of its own', async ({ APP, PREVIEW }) => {
  const g = await begin(APP, [anna]);
  const preview = group(PREVIEW, { room: g.room });
  assert.equal((await preview.fetch()).status, 404);
  assert.ok((await preview.make()).ok);
  assert.deepEqual((await preview.read()).members, []);
  assert.equal((await g.read()).members.length, 1);
});
