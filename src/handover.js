// Settings → Use on another device: leaving who you are under a code, and taking it on the other side.
import { circle, identity, storage, myCircles, keepCircles } from './circle.svelte.js';
import { uuid } from './session.js';
import { sound } from '../shared/handover.js';

async function ask(body) {
  let response, data;
  // After a pause or on another network, a phone sends the first request into a connection that is gone,
  // or never hears the answer. Every one of these can be asked again, so nobody has to press a button for it.
  for (let tries = 1; !data; tries++)
    try {
      response = await fetch('/api/handover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout?.(15000),
      });
      data = await response.json();
    } catch (error) {
      if (tries === 3 || error.name === 'TimeoutError') throw new Error('No connection. Please try again.');
      await new Promise((r) => setTimeout(r, 500 * tries));
    }
  if (!response.ok)
    throw Object.assign(new Error(data.error || 'That didn’t work. Please try again.'), { status: response.status });
  return data;
}

const marksOf = (room) => 'chapter.notehl.' + room,
  hiddenOf = (room) => 'chapter.hidden.' + room,
  feedOf = (room, id) => `chapter.feed.${room}.${id}`;

// ---- The device you have
let last = null; // only the newest code works
export async function leave() {
  const groups = myCircles(),
    { name, persona, image } = circle.me;
  const all = (key) =>
    Object.fromEntries(groups.map(({ room }) => [room, storage.get(key(room), null)]).filter(([, v]) => v));
  const made = await ask({
    do: 'leave',
    who: {
      id: identity.id,
      token: identity.token,
      name,
      persona,
      image,
      groups,
      marks: all(marksOf),
      hidden: all(hiddenOf),
      feeds: all((room) => feedOf(room, identity.id)),
    },
  });
  if (last) ask({ do: 'cancel', code: last.code, receipt: last.receipt }).catch(() => {}); // else it runs out by itself
  return (last = made);
}
export const check = async ({ code, receipt }) => (await ask({ do: 'check', code, receipt })).used;

// ---- The other one
const by = uuid(); // this device, for as long as the page is open: asking twice is fine, somebody else is not
export const lookAt = (code) => ask({ do: 'look', code });

// Who you were here keeps its key until every group knows that it is you.
const WAS = 'chapter.was';
export async function take(code) {
  const who = sound(await ask({ do: 'take', code, by })),
    here = myCircles(),
    same = who.id === identity.id;
  // Everybody in a group can see your id, so a code can claim to be yours. Your key can't be seen.
  if (same && who.token !== identity.token) throw new Error('This code isn’t yours. Make one on your other device.');
  if (!same) {
    if (identity.name && here.length)
      storage.set(WAS, [
        ...storage.get(WAS, []),
        { id: identity.id, token: identity.token, rooms: here.map((c) => c.room) },
      ]);
    for (const { room } of here) {
      const feed = storage.get(feedOf(room, identity.id), '');
      if (feed && !who.feeds[room]) storage.set(feedOf(room, who.id), feed);
    }
  }
  for (const [room, feed] of Object.entries(who.feeds))
    if (feed.startsWith(location.origin + '/')) storage.set(feedOf(room, who.id), feed);
  // What is marked or hidden here already stays as it is.
  for (const [room, marks] of Object.entries(who.marks))
    storage.set(marksOf(room), { ...marks, ...storage.get(marksOf(room), {}) });
  for (const [room, notes] of Object.entries(who.hidden))
    storage.set(hiddenOf(room), [...new Set([...storage.get(hiddenOf(room), []), ...notes])]);
  keepCircles([...who.groups, ...here.filter((c) => !who.groups.some((g) => g.room === c.room))]);
  const { id, token, name, persona } = who;
  if (!same) storage.set('chapter.identity', Object.assign(identity, { id, token, name, persona }));
  ask({ do: 'done', code, by }).catch(() => {}); // else it is gone after ten minutes
  await oneSeat();
  return who.groups.map((g) => g.room);
}

// In every group where you were somebody else on this device: one seat instead of two. What can't be
// reached now is tried again the next time Chapter opens.
export async function oneSeat() {
  const left = [];
  for (const was of storage.get(WAS, []) ?? []) {
    const done = await Promise.all(
      was.rooms.map(async (room) => {
        if (was.id === identity.id) return true;
        try {
          const response = await fetch(`/api/rooms/${room}/command`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              auth: { id: was.id, token: was.token },
              command: { type: 'hand-over', to: { id: identity.id, token: identity.token } },
            }),
            signal: AbortSignal.timeout?.(8000),
          });
          return response.ok || [400, 403, 404].includes(response.status); // no such group, or no seat in it
        } catch {
          return false;
        }
      }),
    );
    const rooms = was.rooms.filter((_, i) => !done[i]);
    if (rooms.length) left.push({ ...was, rooms });
  }
  storage.set(WAS, left.length ? left : null);
}
