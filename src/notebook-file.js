// The notebook as a file: one to read or print, and one to import again later.
import { circle } from './circle.svelte.js';
import { esc, textOf, richText } from './content.js';
import { loadMarks, saveMarks, COLORS } from './note-tools.js';
import { drawingSvg } from './drawing.js';
import { dayOf, isLong, stretch, fmt, localDay, clockLabel, time } from './calendar.js';
import { orderedNotes } from '../shared/state.js';
import paper from './styles/paper.css?inline';

const TOO_BIG = 285000; // one command may be 300,000 bytes
const some = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const written = (t) => t.notes.filter((n) => !n.deleted);
export function amount(topics) {
  const all = topics.flatMap(written),
    asked = all.filter((n) => n.kind === 'question').length;
  return [some(topics.length, 'gathering'), asked && some(asked, 'question'), some(all.length - asked, 'note')]
    .filter(Boolean)
    .join(', ');
}
// On paper an evening reads from its beginning, unless you put the notes in an order of your own.
const toRead = (t) =>
  written(t).some((n) => Number.isInteger(n.order))
    ? orderedNotes(t.notes)
    : written(t)
        .filter((n) => n.kind !== 'question')
        .sort((a, b) => a.createdAt - b.createdAt);
// Gatherings nothing was planned or written for are not worth a page.
const filled = (topics) => topics.filter((t) => written(t).length || t.time || t.place || t.reading);
export const contents = () => filled(circle.topics);

function save(text, type, ending) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const name = circle.data.name.replace(/[\\/:*?"<>|]+/g, ' ').trim();
  Object.assign(document.createElement('a'), { href: url, download: `${name}, ${localDay()}.${ending}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// The notebook only names its photos. In a file they must be there themselves, all of them.
async function withPhotos(topics, step = () => {}) {
  const wanted = topics.flatMap(written).filter((n) => n.image && !n.image.startsWith('data:'));
  const got = new Map();
  const load = async (n) => {
    const response = await fetch(n.image).catch(() => null);
    if (!response?.ok)
      throw new Error('Some photos could not be loaded, so nothing was saved. Check your connection and try again.');
    const reader = new FileReader(),
      blob = await response.blob();
    got.set(
      n.id,
      await new Promise((done, no) =>
        Object.assign(reader, { onload: () => done(reader.result), onerror: no }).readAsDataURL(blob),
      ),
    );
    step(got.size, wanted.length);
  };
  if (wanted.length) step(0, wanted.length);
  const queue = [...wanted];
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (queue.length) await load(queue.shift());
    }),
  );
  // Where a photo was deleted for good, its caption stays as a note.
  const whole = ({ imageSize, photoGone, ...n }) =>
    got.has(n.id) ? { ...n, image: got.get(n.id) } : photoGone ? { ...n, kind: 'thought' } : n;
  return topics.map((t) => ({ ...t, notes: t.notes.filter((n) => !n.photoGone || n.body).map(whole) }));
}

export async function exportBackup(step) {
  const { name, createdAt, members, past = [], themes = [] } = circle.data;
  const people = [...members, ...past].map(({ id, name, persona }) => ({ id, name, persona }));
  const topics = await withPhotos(
    contents().map(({ attending, series, source, ...t }) => ({ ...t, notes: written(t) })),
    step,
  );
  const ideas = themes.filter((t) => t.status === 'suggested').map((t) => t.title);
  // Your highlights live in this browser only, so without this a new phone would never see them again.
  const all = loadMarks(),
    marks = Object.fromEntries(
      topics
        .flatMap((t) => t.notes)
        .filter((n) => all[n.id]?.length)
        .map((n) => [n.id, all[n.id]]),
    );
  save(
    JSON.stringify(
      { chapter: 1, name, createdAt, exportedAt: new Date().toISOString(), people, topics, ideas, marks },
      null,
      1,
    ),
    'application/json',
    'chapter.json',
  );
}

const by = (n) =>
  `<p class="by"><b>${esc(circle.person(n.authorId)?.name ?? 'Someone')}</b> ${esc(time(n.createdAt))}</p>`;
const reply = (r) => `<div class="reply">${by(r)}<p>${esc(r.body)}</p></div>`;
const join = (...parts) => parts.flat(Infinity).filter(Boolean).join('');

function dayAndPlace(t) {
  const day = isLong(t)
    ? `${stretch(t)}, ${dayOf(t).slice(0, 4)}`
    : fmt(dayOf(t), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return [day, t.time && clockLabel(t.time), t.place, t.reading].filter(Boolean).join(', ');
}

// A gathering on paper: its questions with what was said to each, and then everything else.
function chapterOf(t, marks) {
  // Your own highlights go along. Bible references are buttons in the app, and words on paper.
  const words = (n) => richText(textOf(n), marks[n.id]).replace(/<\/?button[^>]*>/g, '');
  const entry = (n) =>
    `<article>${join(
      by(n),
      n.kind === 'prayer' && '<p class="kind">Prayer</p>',
      textOf(n) && `<p>${words(n)}</p>`,
      n.drawing && `<div class="sketch">${drawingSvg(n.drawing, n.sketchLabels)}</div>`,
      n.image && `<img src="${esc(n.image)}" alt="Photo">`,
      (n.replies ?? []).map(reply),
    )}</article>`;
  const notes = toRead(t);
  const questions = written(t).filter((n) => n.kind === 'question');
  const others = notes.filter((n) => !questions.some((q) => q.id === n.questionId));
  return `<section>${join(
    `<h2>${esc(t.title)}</h2><p class="when">${esc(dayAndPlace(t))}</p>`,
    questions.flatMap((q) => [
      `<h3>${esc(q.body)}</h3>${by(q)}`,
      (q.replies ?? []).map(reply),
      notes.filter((n) => n.questionId === q.id).map(entry),
    ]),
    others.length && questions.length && '<h3>Other notes</h3>',
    others.map(entry),
  )}</section>`;
}

export async function exportReadable(step) {
  const marks = loadMarks();
  const topics = await withPhotos(contents(), step);
  const name = esc(circle.data.name);
  const today = fmt(localDay(), { day: 'numeric', month: 'long', year: 'numeric' });
  save(
    `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${name}</title>
<style>${paper}</style>
<h1>${name}</h1>
<p class="when">${esc(amount(contents()))}, exported ${esc(today)}</p>
${topics.map((t) => chapterOf(t, marks)).join('\n')}
</html>
`,
    'text/html',
    'html',
  );
}

// What is in a file someone picked, before anything is added.
export async function openBackup(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {}
  if (!Array.isArray(data?.topics) || !data.topics.every((t) => Array.isArray(t?.notes)))
    throw new Error('This isn’t a Chapter backup. Look for a file that ends in “chapter.json”.');
  // Files saved before there was a proper export hold the notebook as it was, with `members`.
  const topics = filled(data.topics.filter((t) => !t.deleted));
  if (!topics.length) throw new Error('There are no notes in this file.');
  return {
    name: String(data.name ?? 'this file'),
    people: data.people ?? data.members ?? [],
    topics,
    ideas: Array.isArray(data.ideas) ? data.ideas : [],
    marks: data.marks,
    amount: amount(topics),
  };
}
// Highlights out of a file, for notes that are here now and have none yet.
function bringMarks(from) {
  const here = new Map(circle.data.topics.flatMap((t) => t.notes).map((n) => [n.id, textOf(n).length])),
    all = { ...loadMarks() };
  for (const [id, list] of Object.entries(from ?? {})) {
    if (!here.has(id) || all[id]?.length || !Array.isArray(list)) continue;
    const good = list.filter(
      (h) =>
        Number.isInteger(h?.start) &&
        Number.isInteger(h.end) &&
        h.start >= 0 &&
        h.start < h.end &&
        h.end <= here.get(id) &&
        COLORS.includes(h.color),
    );
    if (good.length) all[id] = good.map(({ start, end, color }) => ({ start, end, color }));
  }
  saveMarks(all);
}

// One gathering at a time, and long ones in parts. What is already here is left alone, so
// trying again after a lost connection simply carries on.
export async function importBackup({ people, topics, ideas, marks }, step = () => {}) {
  const count = () => circle.data.topics.reduce((n, t) => n + written(t).length, 0);
  const before = count();
  const size = (value) => new TextEncoder().encode(JSON.stringify(value)).length;
  const send = async (command) => {
    for (;;)
      try {
        return await circle.command(command);
      } catch (error) {
        if (!/too quickly|wait a moment/i.test(error.message)) throw error;
        await new Promise((r) => setTimeout(r, 5000)); // the group takes 80 changes a minute
      }
  };
  for (const [i, t] of topics.entries()) {
    step(i + 1, topics.length);
    const notes = written(t).sort((a, b) => (b.kind === 'question') - (a.kind === 'question'));
    const { notes: _, ...gathering } = t;
    do {
      const part = [];
      let room = TOO_BIG - size(gathering);
      while (notes.length && (!part.length || size(notes[0]) < room)) {
        room -= size(notes[0]) + 1;
        part.push(notes.shift());
      }
      const ids = new Set(
        part.flatMap((n) => [
          n.authorId,
          ...(n.replies ?? []).map((r) => r.authorId),
          ...Object.values(n.reactions ?? {}).flat(),
        ]),
      );
      await send({
        type: 'import-gathering',
        gathering: { ...gathering, notes: part },
        people: people.filter((p) => ids.has(p.id)).map(({ id, name, persona }) => ({ id, name, persona })),
      });
    } while (notes.length);
  }
  const have = new Set((circle.data.themes ?? []).map((t) => t.title));
  for (const title of ideas)
    if (typeof title === 'string' && title.trim() && !have.has(title))
      await send({ type: 'save-theme', title: title.slice(0, 160) });
  bringMarks(marks);
  return count() - before;
}
