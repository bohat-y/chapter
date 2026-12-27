import { atomFeed, tokenDigest, feedPath } from './feed.js';
import { DurableObject, tracing } from 'cloudflare:workers';
import { createState, publicState, applyCommand, CommandError, LIMITS } from '../shared/state.js';
import { unpack, allow, moveOut, due, purge, photosIn, withAddresses } from './photos.js';
import { budgetOf } from './budget.js';
import { worldOf, countryOf } from './world.js';
import { record, codeFor, detailOf } from './stats.js';
import { json, roomPattern, readCommand, parseCommand, failure } from './protocol.js';

const encoder = new TextEncoder();

export class CouncilRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rates = new Map();
    this.sql = ctx.storage.sql;
    this.kv = ctx.storage.kv;
    this.group = ctx.id.toString();
    this.days = Number(env.DELETED_PHOTOS_DAYS) || LIMITS.photoDays; // shorter in tests
    this.photoBytes = 0;
    this.arriving = 0; // bytes of photos on their way in
    ctx.blockConcurrencyWhile(async () => {
      this.state = this.kv.get('notebook');
      this.room = this.kv.get('room');
      if (!this.state) return; // asking for a group that is not there must not make one
      this.prepare();
      // Photos used to be inside the notebook.
      const moved = moveOut(this.state);
      if (moved) await this.keep(moved.state, moved.photos);
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (feedPath.test(url.pathname)) return this.readFeed(url);
    const [, room, endpoint] = url.pathname.match(roomPattern);
    const create = request.method === 'PUT' && !endpoint;
    if (!this.state) {
      if (!create) return json({ error: 'This group does not exist. Check your invitation link.' }, 404);
      if (create && !(await this.ask('group')))
        return json({ error: 'Chapter is full for now, so new groups can’t be started. Please try again later.' }, 503);
      await this.ctx.blockConcurrencyWhile(async () => {
        if (this.state) return;
        const initial = createState();
        this.prepare();
        await this.keep(initial);
        record(this.env, 'new-group', { group: this.group.slice(0, 12) });
      });
    }
    if (this.room !== room) this.kv.put('room', (this.room = room)); // photos are addressed by it
    if (create) return json({ ok: true });
    if (endpoint === 'history' || endpoint === 'subscription') {
      if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
      try {
        return await this.memberRequest(endpoint, await readCommand(request), url);
      } catch (error) {
        const result = failure(error);
        return json({ error: result.error }, result.status);
      }
    }
    if (endpoint === 'socket') return this.connect(request);
    if (endpoint?.startsWith('photos/')) return this.photo(request, endpoint.slice(7));
    if (request.method === 'GET') return json(this.shown());
    if (request.method !== 'POST' || endpoint !== 'command') return json({ error: 'Method not allowed.' }, 405);
    try {
      const state = await this.command(await readCommand(request), 'http', countryOf(request));
      return json({ ok: true, state });
    } catch (error) {
      const result = failure(error);
      return json({ error: result.error }, result.status);
    }
  }

  // Tables, only for a group that exists.
  prepare() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, type TEXT NOT NULL, data BLOB NOT NULL)');
    this.weigh();
  }
  weigh() {
    this.photoBytes = this.sql.exec('SELECT COALESCE(SUM(LENGTH(data)), 0) AS bytes FROM photos').one().bytes;
  }
  shown() {
    return withAddresses(publicState(this.state), this.room);
  }
  // The notebook, and photos that come or go with it, all or nothing.
  async keep(next, photos = new Map(), gone = [], also) {
    this.ctx.storage.transactionSync(() => {
      const named = photos.size ? photosIn(next) : null;
      for (const [id, { type, data }] of photos)
        if (named.has(id)) this.sql.exec('INSERT INTO photos (id, type, data) VALUES (?, ?, ?)', id, type, data);
      for (const id of gone) this.sql.exec('DELETE FROM photos WHERE id = ?', id);
      also?.();
      this.kv.put('notebook', next);
    });
    this.state = next;
    if (photos.size || gone.length) this.weigh();
    const last = due(next, this.days);
    if (last) await this.ctx.storage.setAlarm(last);
    else if (await this.ctx.storage.getAlarm()) await this.ctx.storage.deleteAlarm();
  }
  photo(request, id) {
    if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
    const [found] = this.sql.exec('SELECT type, data FROM photos WHERE id = ?', id).toArray();
    if (!found) return json({ error: 'This photo is gone.' }, 404);
    return new Response(found.data, {
      headers: {
        'Content-Type': found.type,
        // A photo never changes, so a phone needs it only once.
        'Cache-Control': 'private, max-age=31536000, immutable',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  // A photo deleted long enough ago goes for good.
  async alarm() {
    if (!this.state) return;
    const { state, gone } = purge(this.state, this.days);
    await this.keep(state, undefined, gone);
    if (!gone.length) return;
    record(this.env, 'photos-removed', { group: this.group.slice(0, 12), amount: gone.length });
    this.broadcast(this.shown());
    await this.tell();
  }

  // The project has one storage limit for all groups (budget.js).
  size() {
    return encoder.encode(JSON.stringify(this.state ?? '')).length;
  }
  async ask(what) {
    // Always through the same stub: then they arrive in order, and the last one said is the one that stands.
    this.budget ??= budgetOf(this.env, this.ctx);
    const now = (this.told = { notes: this.size(), photos: this.photoBytes + this.arriving });
    try {
      const yes = await this.budget.hold(this.group, now.notes, now.photos, what);
      if (!yes && this.told === now) this.told = null;
      return yes;
    } catch (error) {
      this.budget = this.told = null;
      throw error;
    }
  }
  async tell() {
    const photos = this.photoBytes + this.arriving;
    if (this.told?.photos === photos && Math.abs(this.told.notes - this.size()) < 50000) return;
    try {
      await this.ask();
    } catch (error) {
      console.error('budget unreachable', String(error?.message ?? error)); // said again with the next change
    }
  }

  // The world map counts a group on every day that somebody in it opens it or does something.
  async chart(country) {
    const at = (this.at ??= this.kv.get('on-map') ?? { day: '' }),
      day = new Date().toISOString().slice(0, 10);
    const note = (next) => this.kv.put('on-map', (this.at = next));
    try {
      this.world ??= worldOf(this.env, this.ctx); // one stub, so that what is said last arrives last
      if (this.state.offMap) {
        if (!at.day) return;
        await this.world.leave(this.group);
        if (this.at === at) note({ day: '' });
      } else if (at.day !== day && country) {
        note({ day }); // written down first: whoever hides the group meanwhile must know it is there
        await this.world.mark(this.group, country);
      }
    } catch (error) {
      this.world = null;
      if (!this.state.offMap) note(at);
      console.error('world map unreachable', String(error?.message ?? error)); // tried again with the next change
    }
  }

  async memberRequest(endpoint, data, url) {
    const identity = await this.authenticate(data?.auth);
    const member = this.state.members.find((m) => m.id === identity.id && m.secretHash === identity.secretHash);
    if (!member) throw new CommandError('Please rejoin the gathering.', 403);
    if (endpoint === 'history') {
      const note = this.state.topics
        .find((t) => t.id === data.topicId && !t.deleted)
        ?.notes.find((n) => n.id === data.noteId && !n.deleted && n.authorId === identity.id);
      if (!note) throw new CommandError('Note history unavailable.', 404);
      const earlier = (await this.ctx.storage.get('history:' + note.id)) || [];
      return json({ versions: [this.textVersion(note), ...earlier] });
    }
    const key = 'subscription:' + member.id;
    if (data.action === 'revoke') {
      await this.ctx.storage.delete(key);
      return json({ ok: true });
    }
    if (data.action !== 'issue') throw new CommandError('Unknown subscription action.');
    const token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
    await this.ctx.storage.put(key, await tokenDigest(token));
    const feed = new URL('/api/feeds/' + this.ctx.id.toString() + '.atom', url);
    feed.searchParams.set('key', token);
    return json({ url: feed.href });
  }

  async readFeed(url) {
    const key = url.searchParams.get('key') || '';
    if (!this.state || !/^[a-f0-9]{64}$/.test(key)) return json({ error: 'Feed not found.' }, 404);
    const hash = await tokenDigest(key);
    const subscriptions = await this.ctx.storage.list({ prefix: 'subscription:' });
    if (![...subscriptions.values()].includes(hash)) return json({ error: 'Feed not found.' }, 404);
    // Only include the canonical subscription query in the Atom self link.
    url.search = '';
    url.searchParams.set('key', key);
    return new Response(atomFeed(this.state, url), {
      headers: {
        'Content-Type': 'application/atom+xml; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  textVersion(note) {
    return { revision: note.revision, at: note.editedAt || note.createdAt, body: note.body };
  }

  connect(request) {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return json({ error: 'WebSocket expected.' }, 426);
    if (this.ctx.getWebSockets().length >= 50) return json({ error: 'This room has too many open connections.' }, 429);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ last: 0, count: 0, country: countryOf(request) });
    server.send(JSON.stringify({ type: 'state', state: this.shown() }));
    record(this.env, 'open', { group: this.group.slice(0, 12), people: this.state.members.length });
    this.ctx.waitUntil(this.tell());
    return new Response(null, { status: 101, webSocket: client });
  }

  async authenticate(auth) {
    if (
      !auth ||
      typeof auth.id !== 'string' ||
      !/^[a-zA-Z0-9-]{12,80}$/.test(auth.id) ||
      typeof auth.token !== 'string' ||
      auth.token.length < 32 ||
      auth.token.length > 200
    ) {
      throw new CommandError('Please rejoin the gathering.', 403);
    }
    const now = Date.now();
    for (const [id, rate] of this.rates) if (rate.until <= now) this.rates.delete(id);
    const rate = this.rates.get(auth.id) ?? { count: 0, until: now + 60000 };
    if (rate.count >= 81 || (!this.rates.has(auth.id) && this.rates.size >= 100)) {
      throw new CommandError('A little too quickly. Please wait a moment.', 429);
    }
    rate.count++;
    this.rates.set(auth.id, rate);
    const hash = await crypto.subtle.digest('SHA-256', encoder.encode(auth.token));
    const secretHash = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
    return { id: auth.id, secretHash };
  }

  async command(data, transport, country) {
    const started = Date.now();
    const metrics = { event: 'room.command', transport, group: this.group.slice(0, 12) };
    let arriving = 0;
    try {
      const identity = await this.authenticate(data?.auth);
      metrics.person = await codeFor(identity.id);
      const { command: asked, photos } = unpack(data?.command, this.state);
      // Who they are from now on has to be proven as well.
      const command =
        asked?.type === 'hand-over' ? { type: 'hand-over', to: await this.authenticate(asked.to) } : asked;
      if (photos.size) {
        for (const { data } of photos.values()) arriving += data.length;
        this.arriving += arriving;
        // Counted before it is kept, so that many at once cannot slip past the limit together.
        const room = await this.ask('photo').catch((error) => {
          console.error('budget unreachable', String(error?.message ?? error));
          throw new CommandError('Photos can’t be saved right now. Please try again in a moment.', 503);
        });
        if (!room) throw new CommandError('There is no room for more photos right now. Notes still work.', 507);
      }
      const committed = await this.ctx.blockConcurrencyWhile(async () => {
        let next;
        try {
          if (photos.size) allow(this.state, command, identity.id, photos.size);
          next = applyCommand(this.state, command, identity);
        } catch (error) {
          // An expected rejection must leave the gate normally so the room stays alive.
          if (error instanceof CommandError) return error;
          throw error;
        }
        metrics.command = command.type;
        metrics.detail = detailOf(command);
        const saveStart = Date.now(),
          before = this.state;
        await tracing.enterSpan('room.save', () =>
          this.keep(next, photos, [], () => {
            if (command.type === 'hand-over') {
              const from = 'subscription:' + identity.id,
                to = 'subscription:' + command.to.id,
                feed = this.kv.get(from);
              if (feed && !this.kv.get(to)) this.kv.put(to, feed);
              this.kv.delete(from);
            }
            if (command.type !== 'edit-note') return;
            const previous = before.topics
              .find((t) => t.id === command.topicId)
              .notes.find((n) => n.id === command.noteId);
            const key = 'history:' + previous.id;
            this.kv.put(key, [this.textVersion(previous), ...(this.kv.get(key) || [])].slice(0, 20));
          }),
        );
        metrics.saveMs = Date.now() - saveStart;
        this.arriving -= arriving; // it is among the kept ones now
        metrics.photoBytes = arriving || undefined;
        arriving = 0;
        metrics.people = next.members.length;
        return this.shown();
      });
      if (committed instanceof CommandError) throw committed;
      tracing.enterSpan('room.broadcast', () => {
        Object.assign(metrics, this.broadcast(committed, identity.id, command.type));
      });
      metrics.status = 200;
      this.ctx.waitUntil(this.chart(country)); // opening a group is a `join` too
      return committed;
    } catch (error) {
      metrics.status = error instanceof CommandError ? error.status : 500;
      if (error instanceof CommandError) metrics.reason = error.message; // one of our own sentences
      throw error;
    } finally {
      metrics.durationMs = Date.now() - started;
      this.arriving -= arriving;
      console.log(metrics);
      const { group, person, people, status, durationMs: ms } = metrics;
      record(this.env, status === 200 ? metrics.command : 'refused', {
        detail: status === 200 ? metrics.detail : metrics.reason,
        group,
        person,
        people,
        status,
        ms,
        amount: metrics.photoBytes,
        log: false,
      });
      this.ctx.waitUntil(this.tell());
    }
  }
  broadcast(state, actor, action) {
    const message = JSON.stringify({ type: 'state', state, actor, action });
    const sockets = this.ctx.getWebSockets();
    let sendFailures = 0;
    for (const socket of sockets) {
      try {
        socket.send(message);
      } catch {
        sendFailures++;
      }
    }
    return { broadcastBytes: encoder.encode(message).length, recipients: sockets.length, sendFailures };
  }

  async webSocketMessage(ws, message) {
    try {
      const now = Date.now();
      const rate = ws.deserializeAttachment() || { last: now, count: 0 };
      if (now - rate.last >= 60000) {
        rate.last = now;
        rate.count = 0;
      }
      rate.count++;
      ws.serializeAttachment(rate);
      if (rate.count > 90) throw new CommandError('Please wait a moment before trying again.', 429);
      const data = parseCommand(message);
      await this.command(data, 'socket', rate.country);
      ws.send(JSON.stringify({ type: 'ack', id: data.id }));
    } catch (error) {
      const result = failure(error);
      ws.send(JSON.stringify({ type: 'error', message: result.error, status: result.status }));
    }
  }

  webSocketClose(ws, code, reason) {
    try {
      ws.close(code, reason);
    } catch {}
  }
  webSocketError(ws) {
    try {
      ws.close(1011, 'Connection interrupted. Please reconnect.');
    } catch {}
  }
}
