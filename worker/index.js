import { feedPath } from './feed.js';
export { CouncilRoom } from './room.js';
export { Budget } from './budget.js';
export { World } from './world.js';
export { Handover } from './handover.js';
import { worldOf } from './world.js';
import { json, roomPattern, failure } from './protocol.js';
import { handleScan } from './scan.js';
import { handleSuggest } from './suggest.js';
import { handleIdea } from './ideas.js';
import { handleHandover } from './handover.js';
import { markForSearch } from './listing.js';

export default {
  fetch: async (request, env, ctx) => markForSearch(request, await answer(request, env, ctx)),
};

async function answer(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === '/api/health') return json({ ok: true, transport: 'websocket', storage: 'durable-object' });
  if (url.pathname === '/api/scan') return handleScan(request, env, ctx);
  if (url.pathname === '/api/suggest') return handleSuggest(request, env, ctx);
  if (url.pathname === '/api/ideas') return handleIdea(request, env);
  if (url.pathname === '/api/handover') return handleHandover(request, env, ctx);
  if (url.pathname === '/api/world') {
    if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
    return json({ countries: await worldOf(env, ctx).countries() });
  }
  const feed = url.pathname.match(feedPath);
  const match = url.pathname.match(roomPattern);
  if (feed || match) {
    if (feed && request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
    if (match && request.headers.get('Origin') && request.headers.get('Origin') !== url.origin)
      return json({ error: 'Please open the room from its own address.' }, 403);
    if (match && !match[2] && request.method === 'PUT') {
      const key = request.headers.get('CF-Connecting-IP') || 'local';
      const limit = await env.ROOM_CREATION.limit({ key });
      if (!limit.success) return json({ error: 'Too many new groups. Try again in a minute.' }, 429);
    }
    // Photos come in commands, and are the only large ones.
    if (match?.[2] === 'command' && Number(request.headers.get('Content-Length')) > 50_000) {
      const limit = await env.PHOTO_LIMIT?.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
      if (limit && !limit.success) return json({ error: 'A little too quickly. Please wait a moment.' }, 429);
    }
    // In a Preview, the loopback export resolves to its isolated class namespace.
    const rooms = env.COUNCIL_ROOMS ?? ctx.exports.CouncilRoom;
    let id;
    if (feed) {
      try {
        id = rooms.idFromString(feed[1]);
      } catch {
        return json({ error: 'Feed not found.' }, 404);
      }
    } else id = rooms.idFromName(match[1]);
    try {
      return await rooms.get(id).fetch(request);
    } catch (error) {
      const failed = failure(error);
      return json({ error: failed.error }, failed.status);
    }
  }
  if (url.pathname.startsWith('/api/'))
    return json({ error: 'This group does not exist. Check your invitation link.' }, 404);
  return env.ASSETS.fetch(request);
}
