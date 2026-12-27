// Real groups, made the way people make them, with the country Cloudflare would say.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function world(env, expect) {
  const base = 'https://chapter.test/api/';
  const map = async (app = env.APP) =>
    Object.fromEntries((await (await app.fetch(base + 'world')).json()).countries.map((c) => [c.country, c]));
  const send = async (app, room, who, command, country) => {
    const r = await app.fetch(`${base}rooms/${room}/command`, {
      method: 'POST',
      cf: { country },
      body: JSON.stringify({ auth: { id: `map-test-${who}`, token: who.padEnd(40, 'x') }, command }),
    });
    expect(r.ok, `${command.type}: ${r.status}`);
    return (await r.json()).state;
  };
  const begin = async (room, country, app = env.APP) => {
    await app.fetch(base + 'rooms/' + room, { method: 'PUT' });
    await send(app, room, 'anna', { type: 'join', name: 'Anna' }, country);
    return (await send(app, room, 'ben', { type: 'join', name: 'Ben' }, country)).topics[0].id;
  };
  const write = async (room, topicId, country, who = 'anna', app) => {
    await send(app ?? env.APP, room, who, { type: 'add-note', topicId, body: 'Hello' }, country);
    await wait(30);
  };

  await env.APP.fetch(base + 'rooms/map-alone', { method: 'PUT' });
  await wait(30);
  expect(!(await map()).NO, 'a group with nobody in it is not on the map');
  await send(env.APP, 'map-alone', 'anna', { type: 'join', name: 'Anna' }, 'NO');
  await wait(30);
  expect((await map()).NO?.groups === 1, 'with its first person it is');
  await send(env.APP, 'map-alone', 'anna', { type: 'join', name: 'Anna' }, 'SE');
  const quiet = await begin('map-quiet', 'NO');
  await wait(30);
  expect((await map()).NO?.groups === 2 && !(await map()).SE, 'once each, where the day began');

  const rooms = { DE: 3, PL: 1, US: 2 },
    topics = {};
  for (const [country, n] of Object.entries(rooms))
    for (let i = 0; i < n; i++)
      await write(
        `map-${country.toLowerCase()}-${i}`,
        (topics[country + i] = await begin(`map-${country.toLowerCase()}-${i}`, country)),
        country,
      );
  await write('map-de-0', topics.DE0, 'DE', 'ben');
  let now = await map();
  expect(
    now.DE.groups === 3 && now.PL.groups === 1 && now.US.groups === 2,
    'several in one country, others elsewhere: ' + JSON.stringify(now),
  );
  expect(
    now.DE.week === 3 && now.DE.last === new Date().toISOString().slice(0, 10),
    'and when somebody was last there',
  );
  expect(Object.keys(now.DE).sort().join() === 'country,groups,last,week', 'nothing else is told');

  for (const country of ['XX', 'T1', undefined]) {
    const room = 'map-nowhere-' + (country ?? 'none').toLowerCase();
    await write(room, await begin(room, country), country);
  }
  expect(
    Object.keys(await map())
      .sort()
      .join() === 'DE,NO,PL,US',
    'an unknown country is left out',
  );

  const hidden = await send(env.APP, 'map-de-1', 'ben', { type: 'world-map', shown: false }, 'DE');
  await wait(30);
  expect(hidden.offMap === true && (await map()).DE.groups === 2, 'a group can hide');
  await write('map-de-1', topics.DE1, 'DE');
  expect((await map()).DE.groups === 2, 'and stays hidden when they write');
  await send(env.APP, 'map-de-1', 'anna', { type: 'world-map', shown: true }, 'DE');
  await wait(30);
  expect((await map()).DE.groups === 3, 'and can come back');
  // Written and hidden at the same moment.
  await Promise.all([
    send(env.APP, 'map-quiet', 'ben', { type: 'world-map', shown: false }, 'NO'),
    write('map-quiet', quiet, 'NO'),
  ]);
  await wait(60);
  expect((await map()).NO?.groups === 1, 'hiding wins');

  // Through a socket the country is the one it was opened from.
  const place = await begin('map-socket');
  expect(!(await map()).KE, 'no country yet');
  const socket = (
    await env.APP.fetch(base + 'rooms/map-socket/socket', { headers: { Upgrade: 'websocket' }, cf: { country: 'KE' } })
  ).webSocket;
  socket.accept();
  const done = new Promise((yes, no) =>
    socket.addEventListener('message', (e) => {
      const said = JSON.parse(e.data);
      if (said.type === 'ack') yes();
      if (said.type === 'error') no(new Error(said.message));
    }),
  );
  socket.send(
    JSON.stringify({
      id: 'one',
      auth: { id: 'map-test-anna', token: 'anna'.padEnd(40, 'x') },
      command: { type: 'add-note', topicId: place, body: 'Hello' },
    }),
  );
  await done;
  await wait(30);
  socket.close(1000);
  expect((await map()).KE?.groups === 1, 'a note over the socket counts');

  await write('map-preview', await begin('map-preview', 'FR', env.PREVIEW), 'FR', 'anna', env.PREVIEW);
  expect((await map(env.PREVIEW)).FR?.groups === 1 && !(await map()).FR, 'a preview has a map of its own');
  expect((await env.APP.fetch(base + 'world', { method: 'POST' })).status === 405, 'the map can only be read');
}
