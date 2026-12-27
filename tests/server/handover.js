// One device leaves who you are, another one takes it, and nobody else can.
import assert from 'node:assert/strict';
import { begin, person, post, test } from './harness.js';

const [phone, computer] = ['phone', 'computer'].map(person);
const who = { ...phone, name: 'Bo', persona: 'peter', groups: [{ room: 'friday-group', name: 'Friday' }] };
const [one, two] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const on = (app) => ({
  ask: (what, body, options) => post(app, 'handover', { do: what, ...body }, options),
  leave: () => post(app, 'handover', { do: 'leave', who }),
});

test('a code can be read aloud, and looking at it says who you are but gives nothing away', async ({ APP }) => {
  const { ask, leave } = on(APP);
  const { status, code, minutes, receipt } = await leave();
  assert.deepEqual([status, minutes], [200, 10]);
  assert.match(code, /^[2-9B-DF-HJ-NP-TV-Z]{8}$/);
  const seen = await ask('look', { code: `${code.slice(0, 4)}-${code.slice(4)}`.toLowerCase() });
  assert.deepEqual([seen.name, seen.groups], ['Bo', ['Friday']]);
  for (const secret of [phone.token, 'friday-group']) assert.ok(!JSON.stringify(seen).includes(secret));
  assert.equal((await ask('check', { code, receipt })).used, false, 'looking does not use it up');
});

test('it works once, for one device, and then nothing is left of it', async ({ APP }) => {
  const { ask, leave } = on(APP);
  const { code, receipt } = await leave();
  assert.equal((await ask('take', { code })).status, 400, 'it has to say which device');
  const taken = await ask('take', { code, by: one });
  assert.deepEqual([taken.token, taken.groups[0].room], [phone.token, 'friday-group']);
  assert.equal((await ask('take', { code, by: one })).token, phone.token, 'again, when the answer got lost');
  assert.equal((await ask('take', { code, by: two })).status, 410);
  assert.equal((await ask('look', { code })).status, 410);
  await ask('done', { code, by: two });
  assert.equal((await ask('take', { code, by: one })).status, 200, 'only who took it can say that it arrived');
  await ask('done', { code, by: one });
  assert.equal((await ask('take', { code, by: one })).status, 404);
  assert.equal((await ask('check', { code, receipt })).used, true);
  assert.equal((await ask('check', { code, receipt: two })).used, false, 'only the first device hears that it worked');
});

test('two devices at the same moment: one gets it', async ({ APP }) => {
  const { ask, leave } = on(APP);
  const { code } = await leave();
  const answers = await Promise.all([one, two].map((by) => ask('take', { code, by })));
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 410]);
});

test('who made a code can take it back, and nobody else', async ({ APP }) => {
  const { ask, leave } = on(APP);
  const { code, receipt } = await leave();
  await ask('cancel', { code, receipt: two });
  assert.equal((await ask('look', { code })).status, 200);
  await ask('cancel', { code, receipt });
  assert.equal((await ask('look', { code })).status, 404);
});

test('wrong codes, guessing and other websites get nowhere', async ({ APP, PREVIEW }) => {
  const { ask, leave } = on(APP);
  const { code } = await leave();
  assert.equal((await ask('look', { code: 'BCDFGHJK' })).status, 404);
  assert.equal((await ask('look', { code: 'BCD' })).status, 400);
  assert.equal((await ask('leave', { who: { ...who, token: '' } })).status, 400);
  assert.equal((await ask('look', { code }, { headers: { 'CF-Connecting-IP': 'somebody-in-a-hurry' } })).status, 429);
  assert.equal((await ask('look', { code }, { headers: { Origin: 'https://elsewhere.example' } })).status, 403);
  assert.equal((await on(PREVIEW).ask('look', { code })).status, 404, 'a preview has codes of its own');
});

test('who you were on the computer becomes who you are: one seat, your notes and your feed', async ({ APP }) => {
  const g = await begin(APP, [phone, computer]);
  await g.write(computer, 'From the computer');
  const { url } = await g.ask(computer, 'subscription', { action: 'issue' });
  const become = (to) => g.say(computer, { type: 'hand-over', to });
  assert.equal((await become({ ...phone, token: 'x'.repeat(40) })).status, 403, 'not without the other key');
  assert.equal((await become({ id: phone.id, secretHash: 'x' })).status, 403, 'a key cannot be made up');
  const { status, state } = await become(phone);
  assert.deepEqual([status, state.members.length, state.topics[0].notes[0].authorId], [200, 1, phone.id]);
  assert.doesNotMatch(JSON.stringify(state), /secretHash/);
  assert.ok((await APP.fetch(url)).ok, 'the feed goes on');
  assert.equal((await g.say(computer, { type: 'join', name: 'Bo K' })).status, 200, 'who it was before is free again');
});
