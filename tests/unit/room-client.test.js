import assert from 'node:assert/strict';
import test from 'node:test';
import { latestSnapshot, roomClient } from '../../src/room-client.js';

const me = { id: 'alice-identity-1', token: 'secret' };

// The app as if in a browser: `answers` is what the server says to each request, and `sockets` are
// the connections that were opened, with what was sent over them.
function start(t, ...answers) {
  const heard = { asked: [], sockets: [], states: [], connection: [], actions: [] };
  class Socket {
    static OPEN = 1;
    static CLOSING = 2;
    readyState = 0;
    sent = [];
    constructor(url) {
      this.url = String(url);
      heard.sockets.push(this);
    }
    open() {
      this.readyState = 1;
      this.onopen();
    }
    close() {
      this.readyState = 3;
      this.onclose();
    }
    send(text) {
      this.sent.push(text);
    }
    hear(message) {
      this.onmessage({ data: typeof message === 'string' ? message : JSON.stringify(message) });
    }
  }
  const before = { WebSocket: globalThis.WebSocket, location: globalThis.location, fetch: globalThis.fetch };
  t.after(() => Object.assign(globalThis, before));
  Object.assign(globalThis, {
    WebSocket: Socket,
    location: new URL('https://chapter.test/?room=our-room'),
    fetch: async (path, init) => {
      heard.asked.push({ path, ...(init && { body: JSON.parse(init.body) }) });
      const answer = answers.shift();
      if (answer instanceof Error) throw answer;
      return answer;
    },
  });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const client = roomClient('our-room', me, {
    onChange: (state) => heard.states.push(state.revision),
    onConnection: (now) => heard.connection.push(now),
    onAction: (...action) => heard.actions.push(action),
  });
  return { ...client, ...heard, wait: (ms) => t.mock.timers.tick(ms) };
}
const says = (body, status = 200) => Response.json(body, { status });

test('the newest state wins, and waits while a note is dragged', () => {
  const seen = [];
  const room = latestSnapshot((state) => seen.push(state.revision));
  room.receive({ revision: 8 });
  room.hold(true);
  for (const revision of [10, 9, 11]) room.receive({ revision });
  assert.deepEqual(seen, [8]);
  room.hold(false);
  room.receive({ revision: 11 });
  room.hold(false);
  assert.deepEqual(seen, [8, 11]);
});

test('it opens the group, or says why it can’t', async (t) => {
  const { load, asked, states } = start(t, says({ revision: 4 }), says({}, 404), says({}, 500));
  await load();
  assert.deepEqual([asked[0].path, states], ['/api/rooms/our-room', [4]]);
  await assert.rejects(load(), /does not exist/);
  await assert.rejects(load(), /couldn’t be opened/);
});

test('what you do is sent with your key, and the answer is shown at once', async (t) => {
  const { command, asked, states } = start(t, says({ state: { revision: 5 } }));
  assert.deepEqual(await command({ type: 'join' }), { revision: 5 });
  assert.deepEqual(asked, [{ path: '/api/rooms/our-room/command', body: { auth: me, command: { type: 'join' } } }]);
  assert.deepEqual(states, [5]);
});

test('without a connection you hear that, and otherwise what the server said', async (t) => {
  const wifi = new Response('<h1>Welcome to our Wi-Fi</h1>');
  const refused = [says({ error: 'This gathering is full.' }, 400), says({}, 500)];
  const { command } = start(t, new TypeError('Failed to fetch'), wifi, ...refused);
  await assert.rejects(command({}), { offline: true, message: /No connection/ });
  await assert.rejects(command({}), { offline: true });
  await assert.rejects(command({}), (error) => error.message === 'This gathering is full.' && !error.offline);
  await assert.rejects(command({}), /Couldn’t save/);
});

test('what others do arrives over the open connection', (t) => {
  const { connect, sockets, states, connection, actions, wait } = start(t);
  connect();
  connect(); // there is one already
  assert.deepEqual(
    sockets.map((s) => s.url),
    ['wss://chapter.test/api/rooms/our-room/socket'],
  );
  const [socket] = sockets;
  socket.open();
  assert.deepEqual(connection, ['online']);
  socket.hear({ type: 'state', state: { revision: 1 } });
  socket.hear({ type: 'state', state: { revision: 2 }, actor: 'bob', action: 'add-note' });
  socket.hear({ type: 'state', state: { revision: 2 }, actor: 'bob', action: 'add-note' });
  for (const nothing of ['pong', 'not JSON', { type: 'ack' }]) socket.hear(nothing);
  assert.deepEqual(states, [1, 2]);
  assert.deepEqual(actions, [['bob', 'add-note']], 'told once');
  wait(50_000);
  assert.deepEqual(socket.sent, ['ping', 'ping'], 'it shows now and then that it is there');
});

test('a lost connection is tried again, less and less often, and quickly the next time', (t) => {
  const { connect, sockets, connection, wait } = start(t);
  connect();
  sockets[0].open();
  sockets[0].onerror();
  assert.deepEqual(connection, ['online', 'offline']);
  for (const [i, seconds] of [1, 2, 4, 8, 16, 20, 20].entries()) {
    wait(seconds * 1000 - 1);
    assert.equal(sockets.length, i + 1, `not yet after ${seconds} seconds`);
    wait(1);
    assert.equal(sockets.length, i + 2);
    if (i < 6) sockets.at(-1).close();
  }
  sockets.at(-1).open();
  sockets[0].onclose(); // an old one has nothing more to say
  assert.equal(connection.at(-1), 'online');
  sockets.at(-1).close();
  wait(1000);
  assert.equal(sockets.length, 9);
  assert.deepEqual(sockets[0].sent, []);
});
