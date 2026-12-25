// Exercise the compiled Worker through its public HTTP and WebSocket routes.
import { photos } from './photos.runtime.js';
import { world } from './world.runtime.js';
import { handover } from './handover.runtime.js';
export default {
  async test(_controller, env) {
    const base = 'https://chapter.test/api/rooms/integration';
    const auth = { id: 'existing-browser-identity', token: 'x'.repeat(40) };
    function expect(condition, message) {
      if (!condition) throw new Error(message);
    }
    const send = (command) =>
      env.APP.fetch(base + '/command', {
        method: 'POST',
        body: JSON.stringify({ auth, command }),
      });
    expect((await env.APP.fetch(base)).status === 404, 'unknown room must stay uncreated');
    expect(
      (await env.APP.fetch(base, { method: 'PUT', headers: { 'CF-Connecting-IP': 'limited-test-client' } }))
        .status === 429,
      'creation limit',
    );
    expect((await env.APP.fetch(base, { method: 'PUT' })).ok, 'explicit creation');
    const join = await send({ type: 'join', name: 'Reader' });
    expect(join.ok, 'join failed');
    const { state } = await join.json();
    const topicId = state.topics[0].id;
    const created = await send({ type: 'add-note', topicId, body: 'Draft' });
    const note = (await created.json()).state.topics[0].notes[0];
    const upgrade = await env.APP.fetch(base + '/socket', { headers: { Upgrade: 'websocket' } });
    const socket = upgrade.webSocket;
    socket.accept();
    const edit = { type: 'edit-note', topicId, noteId: note.id, revision: note.revision };
    const responses = await Promise.all(['One', 'Two'].map((body) => send({ ...edit, body })));
    expect(
      responses
        .map((r) => r.status)
        .sort()
        .join(',') === '200,409',
      'exactly one edit should commit',
    );
    const next = await env.APP.fetch(base);
    const current = await next.json();
    expect(current.topics[0].notes[0].revision === note.revision + 1, 'only one revision should commit');
    expect(!JSON.stringify(current).includes('secretHash'), 'public response includes a credential');

    // A live socket must still deliver an acknowledged write after the stale edit.
    const acknowledgement = new Promise((resolve, reject) => {
      socket.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data);
        if (msg.type === 'ack' && msg.id === 'after-conflict') resolve();
        if (msg.type === 'error') reject(new Error(msg.message));
      });
      socket.addEventListener('close', () => reject(new Error('socket closed during edit')));
    });
    socket.send(
      JSON.stringify({
        auth,
        id: 'after-conflict',
        command: { type: 'reply', topicId, noteId: note.id, body: 'Still connected' },
      }),
    );
    await acknowledgement;
    const final = await (await env.APP.fetch(base)).json();
    expect(final.topics[0].notes[0].replies.length === 1, 'socket write was not persisted');
    const post = (endpoint, data) =>
      env.APP.fetch(base + '/' + endpoint, {
        method: 'POST',
        body: JSON.stringify({ auth, ...data }),
      });
    const history = await (await post('history', { topicId, noteId: note.id })).json();
    expect(
      history.versions.length === 2 && history.versions[1].body === 'Draft',
      'only the committed edit is archived',
    );
    expect(
      (await post('history', { topicId, noteId: note.id, auth: { ...auth, token: 'z'.repeat(40) } }))
        .status === 403,
      'history credential check',
    );
    expect(
      (await post('subscription', { action: 'issue', auth: { ...auth, token: 'z'.repeat(40) } })).status ===
        403,
      'subscription credential check',
    );
    const issue = async () => (await (await post('subscription', { action: 'issue' })).json()).url;
    const other = { id: 'another-browser-identity', token: 'q'.repeat(50) };
    await post('command', { auth: other, command: { type: 'join', name: 'Other reader' } });
    expect(
      (await post('history', { topicId, noteId: note.id, auth: other })).status === 404,
      'private author history',
    );
    const otherFeed = (await (await post('subscription', { auth: other, action: 'issue' })).json()).url;
    const first = await issue();
    expect(
      !first.includes('/integration') && !first.includes(auth.token),
      'feed must not disclose invitation or edit credential',
    );
    const feed = await env.APP.fetch(first);
    const xml = await feed.text();
    expect(
      feed.headers.get('Content-Type').includes('atom+xml') && xml.includes('Still connected'),
      'read current feed',
    );
    expect(!xml.includes('Draft') && !xml.includes(base), 'feed must omit previous versions and invitations');
    expect((await env.APP.fetch(first, { method: 'PUT' })).status === 405, 'subscription cannot write');
    const second = await issue();
    expect((await env.APP.fetch(first)).status === 404 && (await env.APP.fetch(second)).ok, 'link rotation');
    expect((await send({ type: 'delete-note', topicId, noteId: note.id })).ok, 'delete failed');
    expect(
      !(await (await env.APP.fetch(second)).text()).includes('Still connected'),
      'omit deleted discussion',
    );
    await post('subscription', { action: 'revoke' });
    expect((await env.APP.fetch(second)).status === 404, 'link revocation');
    expect((await env.APP.fetch(otherFeed)).ok, 'member subscriptions revoke independently');
    expect((await env.APP.fetch(base)).ok, 'existing room still accessible');
    expect((await env.PREVIEW.fetch(base)).status === 404, 'preview must use an isolated namespace');
    expect((await env.PREVIEW.fetch(base, { method: 'PUT' })).ok, 'preview creation');
    const preview = await (await env.PREVIEW.fetch(base)).json();
    expect(preview.members.length === 0 && preview.topics[0].notes.length === 0, 'preview must start empty');
    socket.close(1000);
    await photos(env, expect);
    await world(env, expect);
    await handover(env, expect);
  },
};
