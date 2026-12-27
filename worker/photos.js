// Photos are kept beside the notebook, one by one, so that they neither fill it nor travel
// with every change. In the notebook a note only names its photo: "photo:<id>:<width>x<height>".
import { CommandError, PHOTO_REF, isPhoto, LIMITS } from '../shared/state.js';

const HOUR = 3600000,
  DAY = 86400000;
const fail = (message, status = 400) => {
  throw new CommandError(message, status);
};
const notesOf = (state) => state.topics.flatMap((topic) => topic.notes.map((note) => ({ topic, note })));
const kept = (note) => PHOTO_REF.test(note.image ?? '');

// Width and height out of a JPEG or PNG, so that a card has its height before the photo is there.
export function measure(b) {
  if (b[0] === 0x89 && b[1] === 0x50)
    return [(b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]];
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const mark = b[i + 1];
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark))
      return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}
function take(image, photos, uuid) {
  if (!isPhoto(image)) fail('Please choose a smaller image.');
  const [head, body] = image.split(','),
    text = atob(body),
    data = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) data[i] = text.charCodeAt(i);
  const id = uuid(),
    size = measure(data)?.filter((n) => n > 0 && n < 100000);
  photos.set(id, { type: head.slice(5, head.indexOf(';')), data });
  return `photo:${id}${size?.length === 2 ? `:${size[0]}x${size[1]}` : ''}`;
}

// The photos out of a command. What is left names them, and is small.
export function unpack(command, state, uuid = () => crypto.randomUUID()) {
  const photos = new Map();
  const known = (id) => state.topics.some((t) => t.notes.some((n) => n.id === id));
  if (command?.type === 'add-note' && command.kind === 'image' && !(command.id && known(command.id)))
    command = { ...command, image: take(command.image, photos, uuid) };
  else if (command?.type === 'import-gathering' && Array.isArray(command.gathering?.notes))
    command = {
      ...command,
      gathering: {
        ...command.gathering,
        notes: command.gathering.notes.map((n) =>
          n?.kind === 'image' && !n.deleted && !known(n.id) ? { ...n, image: take(n.image, photos, uuid) } : n,
        ),
      },
    };
  return { command, photos };
}
// How many photos a group and a person may add.
export function allow(state, command, authorId, adding, now = Date.now()) {
  const all = notesOf(state).filter(({ note }) => kept(note));
  if (all.filter(({ topic, note }) => !note.deleted && !topic.deleted).length + adding > LIMITS.photos)
    fail(`This group has ${LIMITS.photos} photos, which is as many as it can keep. Delete one to make room.`);
  // Deleted ones stay for a while, in case someone wants them back.
  if (all.length + adding > LIMITS.photos * 2)
    fail('Too many photos were added and deleted lately. Please try again in a few days.');
  if (command.type !== 'add-note') return;
  const lately = notesOf(state).filter(
    ({ note }) => note.authorId === authorId && (kept(note) || note.photoGone) && note.createdAt > now - HOUR,
  ).length;
  if (lately + adding > LIMITS.photosAnHour)
    fail(`You added ${LIMITS.photosAnHour} photos in the last hour. Please add more a little later.`, 429);
}

// A notebook from before, with its photos inside. Deleted things begin their last days now.
export function moveOut(state, now = Date.now(), uuid = () => crypto.randomUUID()) {
  const next = structuredClone(state),
    photos = new Map();
  let changed = false;
  for (const thing of next.topics.flatMap((t) => [t, ...t.notes])) {
    if (thing.deleted && !thing.deletedAt) changed = thing.deletedAt = now;
    if (isPhoto(thing.image)) changed = thing.image = take(thing.image, photos, uuid);
  }
  return changed ? { state: next, photos } : null;
}

const ends = ({ topic, note }, days) =>
  Math.min(note.deleted ? note.deletedAt : Infinity, topic.deleted ? topic.deletedAt : Infinity) + days * DAY;
// When the next deleted photo goes for good, or null.
export function due(state, days) {
  const next = Math.min(
    ...notesOf(state)
      .filter(({ note }) => kept(note))
      .map((x) => ends(x, days)),
  );
  return Number.isFinite(next) ? next : null;
}
export function purge(state, days, now = Date.now()) {
  const next = structuredClone(state),
    gone = [];
  for (const x of notesOf(next))
    if (kept(x.note) && ends(x, days) <= now) {
      gone.push(photoId(x.note.image));
      x.note.image = '';
      x.note.photoGone = true;
    }
  if (gone.length) {
    next.updatedAt = now;
    next.revision++;
  }
  return { state: next, gone };
}

const photoId = (image) => PHOTO_REF.exec(image ?? '')?.[1];
export const photosIn = (state) =>
  new Set(
    notesOf(state)
      .map(({ note }) => photoId(note.image))
      .filter(Boolean),
  );
// What people get: an address instead of the name.
export const withAddresses = (state, room) => ({
  ...state,
  topics: state.topics.map((t) =>
    t.notes.some(kept)
      ? {
          ...t,
          notes: t.notes.map((n) => {
            const [, id, width, height] = PHOTO_REF.exec(n.image ?? '') ?? [];
            return id
              ? { ...n, image: `/api/rooms/${room}/photos/${id}`, ...(width && { imageSize: [+width, +height] }) }
              : n;
          }),
        }
      : t,
  ),
});
