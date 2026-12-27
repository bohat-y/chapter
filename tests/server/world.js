// The world map: real groups, made the way people make them, in the country Cloudflare would say.
import assert from 'node:assert/strict';
import { API, begin, connect, person, test, wait } from './harness.js';

const [anna, ben] = ['anna', 'ben'].map(person);
const settle = () => wait(30); // a group tells the map a moment after it answered
const mapOf = async (app) => {
  const { countries } = await (await app.fetch(API + 'world')).json();
  return Object.fromEntries(countries.map((c) => [c.country, c]));
};
const groupsIn = async (app, country) => (await mapOf(app))[country]?.groups ?? 0;

test('a group is on the map from its first person on, once, where its day began', async ({ APP }) => {
  const g = await begin(APP, [], { country: 'NO' });
  await settle();
  assert.equal(await groupsIn(APP, 'NO'), 0, 'nobody is there yet');
  await g.say(anna, { type: 'join', name: 'Anna' });
  await settle();
  assert.equal(await groupsIn(APP, 'NO'), 1);
  await g.say(ben, { type: 'join', name: 'Ben' }, 'SE');
  await settle();
  assert.deepEqual([await groupsIn(APP, 'NO'), await groupsIn(APP, 'SE')], [1, 0]);
});

test('it counts groups in every country, and tells nothing else', async ({ APP }) => {
  for (const country of ['DE', 'DE', 'DE', 'PL', 'US', 'US']) {
    await (await begin(APP, [anna, ben], { country })).write(anna, 'Hello');
  }
  await settle();
  const { DE, PL, US } = await mapOf(APP);
  assert.deepEqual([DE.groups, PL.groups, US.groups], [3, 1, 2]);
  assert.deepEqual(DE, { country: 'DE', groups: 3, week: 3, last: new Date().toISOString().slice(0, 10) });
});

test('a country nobody knows is left out', async ({ APP }) => {
  const before = Object.keys(await mapOf(APP));
  for (const country of ['XX', 'T1', undefined]) await begin(APP, [anna], { country });
  await settle();
  assert.deepEqual(Object.keys(await mapOf(APP)), before);
});

test('a group can hide, stays hidden, and can come back', async ({ APP }) => {
  const g = await begin(APP, [anna, ben], { country: 'IT' });
  const shown = async () => (await settle(), groupsIn(APP, 'IT'));
  assert.equal(await shown(), 1);
  assert.equal((await g.say(ben, { type: 'world-map', shown: false })).state.offMap, true);
  assert.equal(await shown(), 0);
  await g.write(anna, 'Hello');
  assert.equal(await shown(), 0);
  await g.say(anna, { type: 'world-map', shown: true });
  assert.equal(await shown(), 1);
  await Promise.all([g.say(ben, { type: 'world-map', shown: false }), g.write(anna, 'At the same moment')]);
  assert.equal(await shown(), 0, 'hiding wins');
});

test('over an open connection, the country is the one it was opened from', async ({ APP }) => {
  const g = await begin(APP, [anna]);
  const phone = await connect(g, 'KE');
  phone.send({ id: 'one', auth: anna, command: { type: 'add-note', topicId: g.topicId, body: 'Hello' } });
  await phone.says('ack');
  await settle();
  phone.close();
  assert.equal(await groupsIn(APP, 'KE'), 1);
});

test('a preview has a map of its own, and a map can only be read', async ({ APP, PREVIEW }) => {
  await begin(PREVIEW, [anna], { country: 'FR' });
  await settle();
  assert.deepEqual([await groupsIn(PREVIEW, 'FR'), await groupsIn(APP, 'FR')], [1, 0]);
  assert.equal((await APP.fetch(API + 'world', { method: 'POST' })).status, 405);
});
