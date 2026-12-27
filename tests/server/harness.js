// Named tests inside workerd, and a group to test with. run.mjs prints what they say.
const tests = [];
export const test = (name, run) => tests.push({ name, run });

export async function runAll(env) {
  for (const { name, run } of tests) {
    let error;
    try {
      await run(env);
    } catch (thrown) {
      error = thrown.stack ?? String(thrown);
    }
    console.log(JSON.stringify({ test: name, error }));
  }
  console.log(JSON.stringify({ done: true }));
}

export const API = 'https://chapter.test/api/';
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export const person = (name) => ({ id: `${name}-in-the-tests`, token: name.padEnd(40, 'x') });

// What was answered, with its status beside it. A country is what Cloudflare knows of a connection.
export async function post(app, path, body, { country, headers } = {}) {
  const init = { method: 'POST', headers, body: JSON.stringify(body), cf: { country } };
  const response = await app.fetch(API + path, init);
  return { status: response.status, ...(await response.json()) };
}

let groups = 0;
export function group(app, { room = `group-${++groups}`, country } = {}) {
  const path = `rooms/${room}`;
  const g = {
    room,
    topicId: 'first-gathering',
    make: (headers) => app.fetch(API + path, { method: 'PUT', headers }),
    fetch: (rest = '', init) => app.fetch(API + path + rest, init),
    read: async () => (await g.fetch()).json(),
    notes: async () => (await g.read()).topics[0].notes,
    say: (who, command, from = country) =>
      post(app, `${path}/command`, { auth: who, command: { topicId: g.topicId, ...command } }, { country: from }),
    ask: (who, what, more) => post(app, `${path}/${what}`, { auth: who, topicId: g.topicId, ...more }),
    write: (who, body, more) => g.say(who, { type: 'add-note', body, ...more }),
  };
  return g;
}

// A group with these people in it.
export async function begin(app, people, options) {
  const g = group(app, options);
  const made = await g.make();
  if (!made.ok) throw new Error(`No new group: ${made.status}`);
  for (const who of people) await g.say(who, { type: 'join', name: who.id.split('-')[0] });
  return g;
}

// The connection a phone keeps open. `says` waits for one kind of message.
export async function connect(g, country) {
  const { webSocket } = await g.fetch('/socket', { headers: { Upgrade: 'websocket' }, cf: { country } });
  const heard = [];
  let tell = () => {};
  webSocket.accept();
  webSocket.addEventListener('message', ({ data }) => {
    heard.push(data === 'pong' ? { type: 'pong' } : JSON.parse(data));
    tell();
  });
  webSocket.addEventListener('close', () => {
    heard.push({ type: 'closed' });
    tell();
  });
  return {
    send: (message) => webSocket.send(typeof message === 'string' ? message : JSON.stringify(message)),
    close: () => webSocket.close(1000),
    async says(type) {
      for (;;) {
        const found = heard.findIndex((message) => message.type === type);
        if (found >= 0) return heard.splice(found, 1)[0];
        const ended = heard.find((message) => message.type === 'closed' || message.type === 'error');
        if (ended) throw new Error(`Waiting for "${type}", but heard ${JSON.stringify(ended)}`);
        await new Promise((done) => (tell = done));
      }
    },
  };
}
