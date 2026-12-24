// Small behaviours shared by the note list, the open note and the writing page.
import { hydrateVerses, trunc } from '../content.js';
import { storage, room } from '../session.js';
import { findReferences, refKey, parseKey, passage, setPreferredVersion, versionName } from '../bible.js';

// Fill in quoted passages whenever the text changes.
export function verses(node, options = {}) {
  const run = ({ done } = {}) => hydrateVerses(node).then(done);
  run(options);
  return { update: run };
}

// Read in another translation from now on, including what is already on screen.
export function readIn(version) {
  setPreferredVersion(version);
  storage.set('chapter.bible', version);
  for (const el of document.querySelectorAll('.verse[data-loaded]')) {
    delete el.dataset.loaded;
    const tag = el.querySelector('.version-tag');
    if (tag) tag.textContent = versionName(parseKey(el.dataset.ref).version || version);
  }
  return hydrateVerses(document);
}

export async function verseLine(key, max = 150) {
  const lines = await passage(parseKey(key));
  return trunc(lines.map((v) => v.text).join(' '), max);
}

// Passages that speak to what someone wrote. The service only names them; those that don't
// open to a real passage, come twice or are already in the text are left out.
export async function suggestVerses(text) {
  const response = await fetch('/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: text }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Couldn’t look for verses just now.');
  const seen = new Set(findReferences(text).map(refKey));
  const fresh = findReferences(data.text ?? '').filter((r) => !seen.has(refKey(r)) && seen.add(refKey(r)));
  const refs = await Promise.all(fresh.slice(0, 6).map((r) => passage(r).then((v) => v.length && r, () => null)));
  return refs.filter(Boolean).slice(0, 4);
}

// Colours you marked words with. They stay on this device.
const KEY = () => 'chapter.notehl.' + room;
export const COLORS = ['gold', 'rose', 'sky', 'sage'];
export const loadMarks = () => storage.get(KEY(), {});
export const saveMarks = (all) => storage.set(KEY(), all);
export function mark(list, start, end, color) {
  const rest = (list ?? []).filter((h) => h.end <= start || h.start >= end);
  return color ? [...rest, { start, end, color }] : rest;
}
// Keep marks on the same words while the text around them changes.
export function shiftMarks(list, before, after) {
  if (!list.length) return list;
  const min = Math.min(before.length, after.length);
  let head = 0;
  while (head < min && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < min - head && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
  const end = before.length - tail;
  const by = after.length - before.length;
  return list.flatMap((h) => (h.end <= head ? h : h.start >= end ? { ...h, start: h.start + by, end: h.end + by } : []));
}
// Where a selection sits in an element's plain text.
export function selectionIn(selector) {
  const selection = getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const from = range.commonAncestorContainer;
  const root = (from.nodeType === 3 ? from.parentElement : from)?.closest?.(selector);
  if (!root) return null;
  const offset = (node, at) => {
    const r = document.createRange();
    r.setStart(root, 0);
    r.setEnd(node, at);
    return r.toString().length;
  };
  const start = offset(range.startContainer, range.startOffset);
  const end = offset(range.endContainer, range.endOffset);
  return end > start ? { root, start, end } : null;
}

// Calls back with the words selected now, however that was done: a finger held down and its
// handles dragged, a mouse, a keyboard. Phones only tell us through `selectionchange`, and
// drop the selection when you reach for a button, so an ending is reported a little late.
export function watchSelection(read, change) {
  let timer;
  const look = () => {
    clearTimeout(timer);
    timer = setTimeout(() => change(read()), read() ? 60 : 400);
  };
  document.addEventListener('selectionchange', look);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('selectionchange', look);
  };
}

// Which letter of an element's plain text is under a finger.
function letterAt(root, x, y) {
  const whole = document.createRange();
  whole.setStart(root, 0);
  const verse = document.elementFromPoint(x, y)?.closest('.verse-ref');
  if (verse && root.contains(verse)) {
    whole.setEndBefore(verse);
    return whole.toString().length;
  }
  const at = document.caretPositionFromPoint?.(x, y) ?? document.caretRangeFromPoint?.(x, y);
  const node = at?.offsetNode ?? at?.startContainer;
  if (!node || !root.contains(node)) return null;
  whole.setEnd(node, at.offset ?? at.startOffset);
  return whole.toString().length;
}
// A highlighter pen: slide over words to mark them. Works by touch, pen or mouse.
export function pen(root, options) {
  let from = null;
  let last = null;
  const words = (a, b) => {
    const text = root.textContent;
    let start = Math.min(a, b), end = Math.max(a, b);
    while (start > 0 && /\S/.test(text[start - 1])) start--;
    while (end < text.length && /\S/.test(text[end])) end++;
    return end > start ? { start, end } : null;
  };
  const down = (e) => {
    if (!options.on || !e.isPrimary || e.button > 0) return;
    from = letterAt(root, e.clientX, e.clientY);
    if (from === null) return;
    root.setPointerCapture(e.pointerId);
    last = words(from, from);
    options.over(last);
  };
  const move = (e) => {
    if (from === null) return;
    const to = letterAt(root, e.clientX, e.clientY);
    if (to === null) return;
    last = words(from, to);
    options.over(last);
  };
  const up = (e) => {
    if (from === null) return;
    from = null;
    options.done(e.type === 'pointerup' ? last : null);
  };
  // Without this a phone selects text or scrolls, and a mouse starts its own selection.
  const mine = (e) => options.on && e.cancelable && e.preventDefault();
  root.addEventListener('pointerdown', down);
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', up);
  root.addEventListener('touchstart', mine, { passive: false });
  root.addEventListener('mousedown', mine);
  return { update: (next) => (options = next) };
}

// A button that acts on the way down: by the time a tap ends, a phone may have dropped the
// selection it is meant for. The click that follows is the same press, unless a key made it.
let done = false;
export function press(node, act) {
  const down = (e) => {
    if (e.button > 0) return;
    e.preventDefault(); // keeps the keyboard and the selection
    done = true;
    act();
  };
  const click = () => {
    if (!done) act();
    done = false;
  };
  const key = () => (done = false);
  node.addEventListener('pointerdown', down);
  node.addEventListener('mousedown', (e) => e.preventDefault()); // Safari moves the focus here
  node.addEventListener('click', click);
  node.addEventListener('keydown', key);
  return { update: (next) => (act = next) };
}

export function autogrow(node) {
  const fit = () => {
    node.style.height = 'auto';
    node.style.height = node.scrollHeight + 'px';
  };
  requestAnimationFrame(fit);
  node.addEventListener('input', fit);
  return { destroy: () => node.removeEventListener('input', fit) };
}
