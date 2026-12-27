// The AI, which costs something, and what is not there.
import assert from 'node:assert/strict';
import { API, post, test } from './harness.js';
import { jpeg } from './photos.js';

const question = { question: 'How do we live at peace?' };
const photo = { image: jpeg(2).note.image };

// 175 neurons a day: two suggestions (60 each) and one scan (50) fit.
test('the AI helps until its day is used up, and then says so', async ({ CLEVER }) => {
  const [verses, scan] = [() => post(CLEVER, 'suggest', question), () => post(CLEVER, 'scan', photo)];
  assert.equal((await verses()).text, 'Romans 12:18');
  assert.deepEqual((await scan()).questions, ['What stayed with you?']);
  assert.equal((await verses()).status, 200);
  const [noVerses, noScan] = [await verses(), await scan()];
  assert.deepEqual([noVerses.status, noScan.status], [429, 429]);
  assert.match(noVerses.error, /tomorrow/);
  assert.match(noScan.error, /type the questions/);
});

test('the AI answers only Chapter itself, and not too quickly', async ({ CLEVER }) => {
  const elsewhere = { headers: { Origin: 'https://elsewhere.example' } };
  const hurry = { headers: { 'CF-Connecting-IP': 'somebody-in-a-hurry' } };
  for (const [path, body] of [
    ['suggest', question],
    ['scan', photo],
  ]) {
    assert.equal((await post(CLEVER, path, body, elsewhere)).status, 403, path);
    assert.equal((await post(CLEVER, path, body, hurry)).status, 429, path);
    assert.equal((await post(CLEVER, path, {})).status, 400, path);
    assert.equal((await CLEVER.fetch(API + path)).status, 405, path);
    assert.equal((await CLEVER.fetch(API + path, { method: 'POST', body: 'not JSON' })).status, 400, path);
  }
});

test('when one model is out of order the next one answers, however it puts it', async ({ CLUMSY }) => {
  assert.equal((await post(CLUMSY, 'suggest', question)).text, 'Psalm 133:1');
  assert.deepEqual((await post(CLUMSY, 'scan', photo)).questions, ['What stayed with you?', 'Mary was from Nazareth.']);
});

test('without the AI everything else works', async ({ APP }) => {
  assert.equal((await post(APP, 'suggest', question)).status, 503);
  assert.equal((await post(APP, 'scan', photo)).status, 503);
  assert.deepEqual((await (await APP.fetch(API + 'health')).json()).ok, true);
  assert.equal((await APP.fetch(API + 'coffee')).status, 404);
});
