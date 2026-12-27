// What goes along when you use Chapter on another device. Checked on both sides: the server keeps nothing
// else, and the device that takes it believes nothing else.
import { PERSONAS, avatarImage, CommandError } from './state.js';

export const MINUTES = 10; // this long a code works
export const GROUPS = 30; // as many as a device keeps in its list
// No vowels, so that it never spells anything, and nothing that looks like something else.
export const LETTERS = '23456789BCDFGHJKLMNPQRSTVWXYZ';
export const CODE = 8;
// As people type it: small letters, spaces, a dash.
export const tidy = (typed) =>
  [...String(typed ?? '').toUpperCase()]
    .filter((c) => LETTERS.includes(c))
    .join('')
    .slice(0, CODE);
export const spaced = (code) => code.replace(/^(.{4})(?=.)/, '$1 ');

export const HIGHLIGHTS = ['gold', 'rose', 'sky', 'sage'];
const ROOM = /^[a-z0-9-]{4,48}$/,
  NOTE = /^[a-z0-9][a-z0-9-]{3,79}$/i;
const wrong = () => {
  throw new CommandError('Something is missing. Please make a new code.');
};
const words = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const each = (value, key, make) =>
  Object.fromEntries(
    Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {})
      .filter(([k]) => key.test(k))
      .map(([k, v]) => [k, make(v)])
      .filter(([, v]) => v),
  );

export function sound(data) {
  const { id, token } = data ?? {},
    name = words(data?.name, 30);
  if (
    typeof id !== 'string' ||
    !/^[a-zA-Z0-9-]{12,80}$/.test(id) ||
    typeof token !== 'string' ||
    token.length < 32 ||
    token.length > 200 ||
    !name
  )
    wrong();
  let image = '';
  try {
    image = avatarImage(data.image);
  } catch {} // then their drawn figure will do
  const groups = (Array.isArray(data.groups) ? data.groups : [])
    .filter((g) => typeof g?.room === 'string' && ROOM.test(g.room))
    .slice(0, GROUPS)
    .map((g) => ({ room: g.room, name: words(g.name, 60) }));
  const marked = (list) => {
    const good = (Array.isArray(list) ? list : []).filter(
      (h) =>
        Number.isInteger(h?.start) &&
        Number.isInteger(h.end) &&
        h.start >= 0 &&
        h.start < h.end &&
        h.end <= 4000 &&
        HIGHLIGHTS.includes(h.color),
    );
    return good.length && good.slice(0, 200).map(({ start, end, color }) => ({ start, end, color }));
  };
  const some = (value) => Object.keys(value).length && value;
  return {
    id,
    token,
    name,
    image,
    persona: PERSONAS.includes(data.persona) ? data.persona : 'lewis',
    groups,
    marks: each(data.marks, ROOM, (notes) => some(each(notes, NOTE, marked))), // your highlights, by group and note
    hidden: each(data.hidden, ROOM, (ids) => {
      const good = (Array.isArray(ids) ? ids : []).filter((n) => typeof n === 'string' && NOTE.test(n));
      return good.length && good.slice(0, 2000);
    }),
    feeds: each(
      data.feeds,
      ROOM,
      (url) =>
        typeof url === 'string' &&
        /^https?:\/\/[^/\s]+\/api\/feeds\/[0-9a-f]{64}\.atom\?key=[0-9a-f]{64}$/.test(url) &&
        url,
    ),
  };
}
