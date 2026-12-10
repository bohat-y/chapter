import { atomFeed, tokenDigest, feedPath } from './feed.js';
import { DurableObject, tracing } from 'cloudflare:workers';
import { createState, publicState, applyCommand, CommandError } from '../shared/state.js';
import { json, roomPattern, readCommand, parseCommand, failure } from './protocol.js';

const encoder = new TextEncoder();

export class CouncilRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rates = new Map();
    ctx.blockConcurrencyWhile(async () => {
      this.state = await ctx.storage.get('notebook');
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (feedPath.test(url.pathname)) return this.readFeed(url);
    const [, room, endpoint] = url.pathname.match(roomPattern);
    const create = request.method === 'PUT' && !endpoint;
    if (!this.state) {
      if (!create && !(room === 'demo' && !endpoint && request.method === 'GET'))
        return json({ error: 'This circle does not exist. Check your invitation link.' }, 404);
      await this.ctx.blockConcurrencyWhile(async () => {
        if (this.state) return;
        const initial = createState(room === 'demo');
        await this.ctx.storage.put('notebook', initial);
        this.state = initial;
      });
    }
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
    if (request.method === 'GET') return json(publicState(this.state));
    if (request.method !== 'POST' || endpoint !== 'command')
      return json({ error: 'Method not allowed.' }, 405);
    try {
      const state = await this.command(await readCommand(request), 'http');
      return json({ ok: true, state });
    } catch (error) {
      const result = failure(error);
      return json({ error: result.error }, result.status);
    }
  }

  async memberRequest(endpoint, data, url) {
    const identity = await this.authenticate(data?.auth);
    const member = this.state.members.find(
      (m) => m.id === identity.id && m.secretHash === identity.secretHash,
    );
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
    if (this.ctx.getWebSockets().length >= 50)
      return json({ error: 'This room has too many open connections.' }, 429);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ last: 0, count: 0 });
    server.send(JSON.stringify({ type: 'state', state: publicState(this.state) }));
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
    const secretHash = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join(
      '',
    );
    return { id: auth.id, secretHash };
  }

  async command(data, transport) {
    const started = Date.now();
    const metrics = { event: 'room.command', transport };
    try {
      const identity = await this.authenticate(data?.auth);
      const command = data?.command;
      const committed = await this.ctx.blockConcurrencyWhile(async () => {
        let next;
        try {
          next = applyCommand(this.state, command, identity);
        } catch (error) {
          // An expected rejection must leave the gate normally so the room stays alive.
          if (error instanceof CommandError) return error;
          throw error;
        }
        metrics.command = command.type;
        const saveStart = Date.now();
        await tracing.enterSpan('room.save', async () => {
          if (command.type !== 'edit-note') return this.ctx.storage.put('notebook', next);
          const previous = this.state.topics
            .find((t) => t.id === command.topicId)
            .notes.find((n) => n.id === command.noteId);
          const key = 'history:' + previous.id;
          const history = (await this.ctx.storage.get(key)) || [];
          // Multi-key put commits prior text and the accepted edit atomically.
          await this.ctx.storage.put({
            notebook: next,
            [key]: [this.textVersion(previous), ...history].slice(0, 20),
          });
        });
        metrics.saveMs = Date.now() - saveStart;
        this.state = next;
        return publicState(next);
      });
      if (committed instanceof CommandError) throw committed;
      tracing.enterSpan('room.broadcast', () => {
        const message = JSON.stringify({
          type: 'state',
          state: committed,
          actor: identity.id,
          action: command.type,
        });
        metrics.broadcastBytes = encoder.encode(message).length;
        const sockets = this.ctx.getWebSockets();
        metrics.recipients = sockets.length;
        metrics.sendFailures = 0;
        for (const socket of sockets) {
          try {
            socket.send(message);
          } catch {
            metrics.sendFailures++;
          }
        }
      });
      metrics.status = 200;
      return committed;
    } catch (error) {
      metrics.status = error instanceof CommandError ? error.status : 500;
      throw error;
    } finally {
      metrics.durationMs = Date.now() - started;
      console.log(metrics);
    }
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
      await this.command(data, 'socket');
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
