// What search engines are told: they may list the front page of the live site, and nothing else.
import assert from 'node:assert/strict';
import { begin, person, test } from './harness.js';
import { jpeg } from './photos.js';

const anna = person('anna');

function isListed(response) {
  const said = response.headers.get('X-Robots-Tag');
  assert.ok(said === null || said === 'noindex', said);
  return said === null;
}

test('only the front page of the live site may be listed', async ({ APP, LIVE, STAGING }) => {
  const front = await APP.fetch(`${LIVE}/`);
  assert.ok(isListed(front));
  assert.equal(await front.text(), 'the page');
  assert.equal(front.headers.get('Referrer-Policy'), 'no-referrer', 'what else the page says stays');

  for (const path of ['?room=ours', '?start', '?example', '?from=elsewhere', 'elsewhere', 'elsewhere?room=ours'])
    assert.ok(!isListed(await APP.fetch(`${LIVE}/${path}`)), path);
  for (const site of [STAGING, LIVE.replace('//', '//a-preview-'), 'http://127.0.0.1:4174'])
    assert.ok(!isListed(await APP.fetch(`${site}/`)), site);
});

test('nothing of a group may be listed, and its connection still opens', async ({ APP, LIVE }) => {
  const g = await begin(APP, [anna]);
  await g.say(anna, jpeg(2).note);
  const [{ image }] = await g.notes();
  const feed = await APP.fetch((await g.ask(anna, 'subscription', { action: 'issue' })).url);
  for (const path of [`/api/rooms/${g.room}`, `/api/rooms/${g.room}/history`, image, '/api/world', '/api/nothing'])
    assert.ok(!isListed(await APP.fetch(LIVE + path)), path);
  assert.ok(feed.ok && !isListed(feed), 'the feed');

  const socket = await g.fetch('/socket', { headers: { Upgrade: 'websocket' } });
  assert.equal(socket.status, 101);
  socket.webSocket.accept();
  socket.webSocket.close();
});
