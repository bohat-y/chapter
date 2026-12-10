import './style.css';
import { renderSVG } from 'uqr';
import { PERSONAS, safeUrl, orderedNotes as sharedNoteOrder } from '../shared/state.js';
import { drawingSvg } from './drawing.js';
import { figureSvg, avatarSvg, PERSONA_NAMES } from './figures.js';
import { parseKey, label, VERSIONS, setPreferredVersion, preferredVersion } from './bible.js';
import { noteGestures, closeTray, dragToDismiss, flick } from './gestures.js';

import { mount, unmount, flushSync } from 'svelte';
import { writable } from 'svelte/store';
import Notebook from './components/Notebook.svelte';
import Planner from './components/Planner.svelte';
import Composer from './components/Composer.svelte';
import { layoutCards } from './layout.js';
import { verseAssist } from './verse-assist.js';
import { roomClient } from './room-client.js';
import { icon } from './icons.js';
import { localDay, dayOf, parseDay, fmt, relativeDay, time } from './calendar.js';
import { $, $$, esc, trunc, textOf, richText, versesHtml, hydrateVerses } from './content.js';

import { storage, uuid, room, identity } from './session.js';
setPreferredVersion(storage.get('chapter.bible', 'web'));
const touch = matchMedia('(pointer: coarse)').matches,
  reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let state,
  topicId = storage.get(`chapter.topic.${room}`),
  joined = false;
let selectedMember = null,
  questionMode = storage.get('chapter.questions', 'one'),
  noteInteraction = false;
let sheetCleanup = null,
  sheetKind = '',
  detailId = null,
  toastTimer,
  view = 'notebook';
const seenNotes = new Set(),
  newNoteIds = new Set();
let noticeTopicId = topicId,
  newNoticeTimer;
const app = $('#app'),
  sheet = $('#sheet');

const model = writable();
const connection = writable('offline');
let notebook, planner;
const client = roomClient(room, identity, {
  onChange: adopt,
  onConnection: (value) => connection.set(value),
  onAction: (actor, action) => {
    if (action !== 'join') gesture(actor, action === 'reaction' ? 'nod' : 'write');
  },
});
const { command, connect } = client;

const topics = () => state.topics.filter((t) => !t.deleted);
const byDate = () => topics().sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.createdAt - b.createdAt);
const topic = () => topics().find((t) => t.id === topicId) || defaultTopic();
// Open on today's gathering, else the most recent one, else the next one.
function defaultTopic() {
  const today = localDay(),
    sorted = byDate();
  return sorted.find((t) => dayOf(t) === today) || sorted.filter((t) => dayOf(t) < today).at(-1) || sorted[0];
}
const member = (id) => state.members.find((m) => m.id === id) || { name: 'Former member', persona: 'lewis' };
const visibleNotes = (t = topic()) => t.notes.filter((n) => !n.deleted);
const questions = () => visibleNotes().filter((n) => n.kind === 'question');
const noteById = (id) => topic().notes.find((n) => n.id === id && !n.deleted);
// Early versions named everyone "You"; until they choose a name, they read as Guest.
const nameOf = (id) => (id === identity.id ? 'You' : member(id).name === 'You' ? 'Guest' : member(id).name);
// Keep the same sequence on the server, in the notebook and in note detail.
function orderedNotes() {
  return sharedNoteOrder(topic().notes).filter((n) => !selectedMember || n.authorId === selectedMember);
}

function toast(message, action) {
  clearTimeout(toastTimer);
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  el.classList.add('visible');
  if (action)
    $('button', el).onclick = () => {
      action.run();
      el.classList.remove('visible');
    };
  toastTimer = setTimeout(() => el.classList.remove('visible'), action ? 7000 : 2600);
}
function adopt(next) {
  if (state) {
    let arrived = false;
    const previous = new Set(state.topics.find((t) => t.id === topicId)?.notes.map((n) => n.id) || []);
    for (const n of next.topics.find((t) => t.id === topicId)?.notes || [])
      if (!previous.has(n.id) && !n.deleted && n.kind !== 'question' && n.authorId !== identity.id) {
        newNoteIds.add(n.id);
        arrived = true;
      }
    if (arrived) {
      clearTimeout(newNoticeTimer);
      newNoticeTimer = setTimeout(clearNewNotice, 6000);
    }
  }
  state = next;
  if (!topics().some((t) => t.id === topicId)) topicId = defaultTopic().id;
  if (!$('#table')) return;
  render();
  if (view === 'plan') renderPlan();
}
function renderShell() {
  app.replaceChildren();
  model.set(notebookModel());
  notebook = mount(Notebook, { target: app, props: { model, status: connection } });
  flushSync();
  // The slim title bar shows once the paper's own header has scrolled out of view.
  new IntersectionObserver(([e]) => $('#mini-head')?.classList.toggle('show', !e.isIntersecting), {
    root: $('#notebook-scroll'),
  }).observe($('#topic-title'));
  $('#notes').addEventListener('load', () => masonry(), true);
  document.fonts.ready.then(() => masonry());
  // One controller survives re-renders; full cards stay in their normal layout.
  noteGestures($('#notes'), {
    scroller: $('#notebook-scroll'),
    canMove: () => joined && !selectedMember,
    canInteract: () => joined,
    layout: (cards, placement) => masonry(cards, placement),
    onDrop: moveNote,
    onLike: (id) => react(id, 'heart'),
    onMenu: openNoteMenu,
    onError: (message) => toast(message),
    onUsed: tipSeen,
    onBusy: (busy) => {
      noteInteraction = busy;
      client.hold(busy);
    },
  });
  render();
}

// Someone at the table blinks every couple of seconds.
if (!reduceMotion)
  setInterval(() => {
    if (document.hidden) return;
    const all = $$('.companion[data-member]'),
      el = all[Math.floor(Math.random() * all.length)];
    if (!el) return;
    el.classList.add('blink');
    setTimeout(() => el.classList.remove('blink'), 140);
  }, 1700);
function gesture(id, type) {
  const el = $(`.companion[data-member="${CSS.escape(id)}"]`);
  if (!el) return;
  el.classList.remove('nod', 'write');
  void el.offsetWidth;
  el.classList.add(type);
  setTimeout(() => el.classList.remove(type), 1600);
}

function reactionButton(n, r, { label: showLabel = false } = {}) {
  const count = n.reactions[r].length,
    active = n.reactions[r].includes(identity.id),
    names = { heart: 'Like', question: 'Bring up', light: 'Insight' };
  return `<button class="reaction ${active ? 'active' : ''}" data-action="react" data-note="${n.id}" data-reaction="${r}" aria-pressed="${active}" aria-label="${names[r]}${count ? `, ${count}` : ''}" title="${names[r]}">${icon(r)}${count ? `<span>${count}</span>` : ''}${showLabel ? `<span class="reaction-label">${names[r]}</span>` : ''}</button>`;
}
function answeringChip(n) {
  const q = n.questionId && noteById(n.questionId);
  return q
    ? `<button class="answering" data-action="open-note" data-note="${q.id}">${icon('question')}<span>${esc(trunc(q.body, 70))}</span></button>`
    : '';
}
let renderVersion = 0;
function readingPosition(scroll) {
  if (scroll.scrollTop < 8) return null;
  const bounds = scroll.getBoundingClientRect(),
    top = bounds.top + 48;
  const candidates = $$('article[data-note]', scroll)
    .map((el) => ({ id: el.dataset.note, rect: el.getBoundingClientRect() }))
    .filter(({ rect }) => rect.bottom > top && rect.top < bounds.bottom)
    .sort((a, b) => Math.abs(a.rect.top - top) - Math.abs(b.rect.top - top));
  return candidates.length ? { id: candidates[0].id, offset: candidates[0].rect.top - bounds.top } : null;
}
function restoreReading(scroll, anchor, fallback) {
  const card = anchor && $(`article[data-note="${CSS.escape(anchor.id)}"]`, scroll);
  const top = card
    ? scroll.scrollTop + card.getBoundingClientRect().top - scroll.getBoundingClientRect().top - anchor.offset
    : fallback;
  scroll.scrollTo({ top, behavior: 'instant' });
}
function tableOrder() {
  const activity = new Map();
  for (const n of visibleNotes()) {
    for (const entry of [n, ...n.replies])
      activity.set(entry.authorId, Math.max(activity.get(entry.authorId) || 0, entry.createdAt));
  }
  return [...state.members].sort(
    (a, b) =>
      (b.id === identity.id) - (a.id === identity.id) ||
      (activity.get(b.id) || 0) - (activity.get(a.id) || 0) ||
      (a.joinedAt || 0) - (b.joinedAt || 0),
  );
}

function notebookModel() {
  const t = topic(),
    sorted = byDate(),
    at = sorted.indexOf(t);
  const notes = orderedNotes(),
    all = visibleNotes(),
    answers = new Map();
  for (const n of all) if (n.questionId) answers.set(n.questionId, (answers.get(n.questionId) || 0) + 1);
  const tip =
    !selectedMember && !storage.get('chapter.tip.pickup') && notes.length
      ? touch
        ? 'Hold a note to move it. Swipe for actions.'
        : 'Drag a note into any column. Alt + arrow keys work too.'
      : '';
  return {
    today: localDay(),
    circle: state.name,
    topic: t,
    members: tableOrder(),
    selectedMember,
    small: innerWidth <= 600,
    questions: questions().filter((n) => !selectedMember || n.authorId === selectedMember),
    answers,
    questionMode,
    topics: sorted,
    themes: state.themes,
    previous: sorted[at - 1],
    next: sorted[at + 1],
    demo: room === 'demo',
    filter: selectedMember && nameOf(selectedMember),
    notes,
    notesById: new Map(all.map((n) => [n.id, n])),
    member,
    nameOf,
    identity: identity.id,
    bibleVersion: preferredVersion(),
    fresh: new Set(all.filter((n) => !seenNotes.has(n.id)).map((n) => n.id)),
    tip,
  };
}

function render() {
  if (noteInteraction) return;
  closeTray();
  const version = ++renderVersion;
  const scroll = $('#notebook-scroll'),
    scrollTop = scroll.scrollTop,
    anchor = readingPosition(scroll);
  topicId = topic().id;
  flushSync(() => model.set(notebookModel()));

  visibleNotes().forEach((n) => seenNotes.add(n.id));
  masonry();
  restoreReading(scroll, anchor, scrollTop);
  renderNewNotice();
  // Verse hydration changes card heights. Keep the same reading position only if
  // the reader has not scrolled elsewhere and a newer render has not superseded us.
  const restoredTop = scroll.scrollTop;
  hydrateVerses($('#table')).then(() => {
    if (version !== renderVersion || noteInteraction) return;
    const keepPosition = Math.abs(scroll.scrollTop - restoredTop) < 1;
    masonry();
    if (keepPosition) restoreReading(scroll, anchor, scrollTop);
    renderNewNotice();
  });
}
function masonry(cards, placement) {
  const box = $('#notes');
  if (!box || (!cards && noteInteraction)) return;
  layoutCards(box, cards ?? $$('.note', box), placement, new Map(visibleNotes().map((n) => [n.id, n])));
}

function currentPlacement() {
  const box = $('#notes'),
    count = +box.dataset.columns || 1;
  return count > 1
    ? {
        columnCount: count,
        placements: $$('.note', box).map((el) => ({
          id: el.dataset.note,
          column: +el.dataset.column / (count - 1),
        })),
      }
    : {};
}
let resizeTimer;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if ($('#table')) render();
  }, 150);
});

// New notes are already rendered; briefly announce arrivals at any scroll position.
function clearNewNotice() {
  clearTimeout(newNoticeTimer);
  newNoteIds.clear();
  $('.new-notes')?.remove();
}
function renderNewNotice() {
  if (noteInteraction || !$('#table')) return;
  if (noticeTopicId !== topicId) {
    clearNewNotice();
    noticeTopicId = topicId;
  }
  for (const id of newNoteIds) if (!noteById(id)) newNoteIds.delete(id);
  const count = orderedNotes().filter((n) => newNoteIds.has(n.id)).length;
  let button = $('.new-notes');
  if (!count) {
    button?.remove();
    return;
  }
  if (!button) {
    button = document.createElement('button');
    button.className = 'new-notes';
    button.dataset.action = 'new-notes';
    $('#table').append(button);
  }
  button.textContent = `${count} new note${count === 1 ? '' : 's'}`;
  button.setAttribute('aria-label', `Jump to ${count} new note${count === 1 ? '' : 's'}`);
}
function tipSeen() {
  if (!storage.get('chapter.tip.pickup')) {
    storage.set('chapter.tip.pickup', true);
    if (!noteInteraction && $('#table')) model.set(notebookModel());
  }
}

// Sheets: a bottom sheet on phones (drag down to close), a dialog on wider screens.
function openSheet(title, content, kind = 'generic', { closable = true, action = '' } = {}) {
  closeTray();
  if (sheet.open) {
    sheetCleanup?.();
    sheetCleanup = null;
  } else {
    sheet.showModal();
    document.body.classList.add('sheet-open');
  }
  sheetKind = kind;
  sheet.dataset.kind = kind;
  sheet.style.transform = '';
  sheet.dataset.closable = closable;
  sheet.innerHTML = `<div class="sheet-grip" aria-hidden="true"></div><div class="sheet-head">${closable ? `<button class="icon-button" data-action="close-sheet" aria-label="Close">${icon('close')}</button>` : ''}<h2 id="sheet-title">${title}</h2>${action}</div><div class="sheet-content">${content}<p class="inline-error" id="sheet-error" role="alert"></p></div>`;
  sheet.scrollTop = 0;
  if (closable) {
    dragToDismiss(sheet, $('.sheet-head', sheet), closeSheet);
    dragToDismiss(sheet, $('.sheet-grip', sheet), closeSheet);
  }
}
function closeSheet() {
  sheet.close();
  cleanupSheet();
}
function cleanupSheet() {
  sheetCleanup?.();
  sheetCleanup = null;
  sheetKind = '';
  detailId = null;
  sheet.style.transform = '';
  document.body.classList.remove('sheet-open');
}
sheet.addEventListener('close', () => {
  if (!sheet.open) cleanupSheet();
});
sheet.addEventListener('cancel', (e) => {
  if (sheet.dataset.closable === 'false') e.preventDefault();
});
sheet.addEventListener('click', (e) => {
  if (e.target === sheet && sheet.dataset.closable !== 'false') {
    const r = sheet.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet();
  }
});
function formHandler(form, fn) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submit = $(`[type=submit][form="${form.id}"]`) || $('[type=submit]', form);
    if (submit) submit.disabled = true;
    const err = $('#sheet-error');
    if (err) err.textContent = '';
    try {
      await fn(new FormData(form));
    } catch (error) {
      if ($('#sheet-error')) $('#sheet-error').textContent = error.message;
      else toast(error.message);
    } finally {
      if (submit) submit.disabled = false;
    }
  });
}

function openComposer(initialKind = 'thought', draft = {}) {
  const composerTopic = topicId;
  const title = (kind) => (kind === 'question' ? 'New question' : 'New note');
  openSheet(title(initialKind), '<div id="composer"></div>', 'compose', {
    action: '<button type="submit" form="compose-form" class="primary small">Post</button>',
  });
  const component = mount(Composer, {
    target: $('#composer'),
    props: {
      initialKind,
      draft,
      questions: questions(),
      touch,
      onKind: (kind) => {
        $('#sheet-title').textContent = title(kind);
      },
      report: (message) => {
        $('#sheet-error').textContent = message;
      },
      post: async (fields) => {
        await command({ type: 'add-note', topicId: composerTopic, ...fields });
        if (sheetCleanup === cleanup) closeSheet();
        gesture(identity.id, 'write');
        toast(fields.kind === 'question' ? 'Question added' : 'Posted');
        if (fields.kind !== 'question') $('#notebook-scroll').scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
  });
  const cleanup = () => unmount(component);
  sheetCleanup = cleanup;
  flushSync();
  if (!touch && initialKind !== 'sketch') $('.compose-text').focus();
}

// A note on its own: full passages, reactions, replies. Swipe sideways for the next note.
function openNote(id, { reply = false, keep = '' } = {}) {
  const n = noteById(id);
  if (!n) {
    toast('This note was deleted.');
    return;
  }
  detailId = id;
  const text = textOf(n),
    own = n.authorId === identity.id,
    list = n.kind === 'question' ? questions() : orderedNotes(),
    i = list.findIndex((x) => x.id === id);
  const likers = n.reactions.heart.map(nameOf),
    answers = n.kind === 'question' ? visibleNotes().filter((x) => x.questionId === n.id) : [];
  openSheet(
    n.kind === 'question' ? 'Question' : 'Note',
    `<div class="detail" id="detail"><header class="detail-author">${avatarSvg(member(n.authorId).persona, 34)}<div><b>${esc(nameOf(n.authorId))}</b><span>${esc(relativeDay(dayOf(topic())))} · ${time(n.createdAt)}${n.editedAt ? ' · edited' : ''}</span></div><span class="spacer"></span><button class="icon-button" data-action="detail-step" data-step="-1" aria-label="Previous" ${i <= 0 ? 'disabled' : ''}>${icon('left')}</button><button class="icon-button" data-action="detail-step" data-step="1" aria-label="Next" ${i < 0 || i >= list.length - 1 ? 'disabled' : ''}>${icon('right')}</button></header>
  ${answeringChip(n)}${n.drawing ? `<div class="detail-sketch">${drawingSvg(n.drawing, n.sketchLabels)}</div>` : ''}${n.image ? `<img class="detail-image" src="${esc(n.image)}" alt="${esc(n.body || 'Photo')}">` : ''}
  ${text ? `<p class="detail-text ${n.kind === 'question' ? 'detail-question' : ''}">${richText(text)}</p>` : ''}${versesHtml(text, { max: 6, compact: false })}${safeUrl(n.url) && !/biblegateway/.test(n.url) ? `<a class="detail-link" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer">${icon('link')}Open link</a>` : ''}
  <div class="detail-reactions">${['heart', 'question', ...(n.reactions.light.length ? ['light'] : [])].map((r) => reactionButton(n, r, { label: true })).join('')}</div>${likers.length ? `<p class="likers">Liked by ${esc(likers.join(', '))}</p>` : ''}
  <div class="detail-tools">${n.kind === 'question' ? `<button class="text-button" data-action="answer-question" data-note="${id}">${icon('note')}Answer this</button>` : ''}<button class="text-button" data-action="save-idea" data-note="${id}">${icon('idea')}Save as topic idea</button>${own ? `<button class="text-button" data-action="edit-note" data-note="${id}">${icon('edit')}Edit</button><button data-action="history" data-note="${id}">${icon('clock')}Edit history</button><button class="text-button danger" data-action="delete-note" data-note="${id}">${icon('trash')}Delete</button>` : ''}</div></div>
  ${n.kind === 'question' ? `<section class="replies"><h3>Answers${answers.length ? ` <span class="count">${answers.length}</span>` : ''}</h3>${answers.map((a) => `<button class="answer-row" data-action="open-note" data-note="${a.id}">${avatarSvg(member(a.authorId).persona, 24)}<span><b>${esc(nameOf(a.authorId))}</b> ${esc(trunc(textOf(a) || 'Sketch', 100))}</span></button>`).join('') || '<p class="small-text">No notes answer this yet.</p>'}</section>` : ''}
  <section class="replies"><h3>Replies${n.replies.length ? ` <span class="count">${n.replies.length}</span>` : ''}</h3>${n.replies.map((r) => `<div class="reply">${avatarSvg(member(r.authorId).persona, 24)}<div><div class="reply-author">${esc(nameOf(r.authorId))} <span>${time(r.createdAt)}</span></div><p>${richText(r.body)}</p>${versesHtml(r.body, { max: 2 })}</div></div>`).join('') || '<p class="small-text">No replies yet.</p>'}</section>
  <form class="reply-form" id="reply-form"><div class="reply-row"><textarea class="plain-input" name="body" required maxlength="2000" aria-label="Reply" placeholder="Reply…">${esc(keep)}</textarea><button class="icon-button send" type="submit" aria-label="Send reply">${icon('send')}</button></div><div class="book-suggest" id="reply-suggest"></div><div class="verse-preview" id="reply-preview"></div></form>`,
    'note',
  );
  detailId = id;
  hydrateVerses(sheet);
  flick($('#detail'), { onNext: () => step(1), onPrev: () => step(-1) });
  const box = $('#reply-form textarea');
  sheetCleanup = verseAssist(box, $('#reply-preview'), $('#reply-suggest'));
  if (reply) {
    box.focus();
    box.scrollIntoView({ block: 'center' });
  }
  formHandler($('#reply-form'), async (data) => {
    await command({ type: 'reply', topicId, noteId: id, body: data.get('body') });
    openNote(id);
    gesture(identity.id, 'write');
  });
}
function step(d) {
  const n = noteById(detailId),
    list = n?.kind === 'question' ? questions() : orderedNotes(),
    i = list.findIndex((x) => x.id === detailId),
    next = list[i + d];
  if (next) openNote(next.id);
}
function openNoteMenu(id) {
  const n = noteById(id);
  if (!n) return;
  const own = n.authorId === identity.id,
    liked = n.reactions.heart.includes(identity.id);
  openSheet(
    'Note',
    `<div class="menu-list"><button data-action="react" data-note="${id}" data-reaction="heart" data-close="1">${icon('heart')}${liked ? 'Unlike' : 'Like'}</button><button data-action="open-reply" data-note="${id}">${icon('reply')}Reply</button><button data-action="save-idea" data-note="${id}" data-close="1">${icon('idea')}Save as topic idea</button>${n.kind !== 'question' && !selectedMember ? moveActions(id) : ''}<button data-action="copy-note" data-note="${id}">${icon('copy')}Copy text</button>${own ? `<button data-action="edit-note" data-note="${id}">${icon('edit')}Edit</button><button data-action="history" data-note="${id}">${icon('clock')}Edit history</button><button class="danger" data-action="delete-note" data-note="${id}">${icon('trash')}Delete</button>` : ''}</div>`,
    'menu',
  );
}
async function react(id, reaction) {
  tipSeen();
  try {
    const was = noteById(id)?.reactions[reaction].includes(identity.id);
    await command({ type: 'reaction', topicId, noteId: id, reaction });
    gesture(identity.id, 'nod');
    if (!was) $(`.note[data-note="${id}"] .reaction[data-reaction="${reaction}"]`)?.classList.add('pop');
    if (sheetKind === 'note' && detailId === id)
      openNote(id, { keep: $('#reply-form textarea')?.value || '' });
  } catch (e) {
    toast(e.message);
  }
}
// A passage on its own, readable in any bundled version.
function openPassage(key, version) {
  const r = parseKey(key),
    v = version || r.version || preferredVersion();
  openSheet(
    esc(label(r)),
    `<div class="version-chips" role="group" aria-label="Bible version">${Object.entries(VERSIONS)
      .map(
        ([id, x]) =>
          `<button class="chip" data-action="passage-version" data-ref="${key}" data-version="${id}" aria-pressed="${id === v}">${x.short}</button>`,
      )
      .join(
        '',
      )}</div><figure class="verse" data-ref="${key}"><blockquote class="verse-text">…</blockquote><figcaption>${esc(VERSIONS[v].name)} · public domain</figcaption></figure>`,
    'passage',
  );
  hydrateVerses(sheet, v);
}
function openVersions() {
  const v = preferredVersion();
  openSheet(
    'Bible version',
    `<p class="sheet-intro">Verses in notes show in this version, unless the writer named one (like “John 3:16 KJV”).</p><div class="options">${Object.entries(
      VERSIONS,
    )
      .map(
        ([id, x]) =>
          `<button class="option ${id === v ? 'active' : ''}" data-action="set-version" data-version="${id}" aria-pressed="${id === v}"><b>${x.name}</b><span>${x.short} · ${x.note}</span>${id === v ? icon('check') : ''}</button>`,
      )
      .join(
        '',
      )}</div><p class="small-text">All versions here are public domain. Licensed versions like the ESV or NIV aren’t included.</p>`,
    'versions',
  );
}

// Plan: its own full-screen view, so long lists of gatherings have room.
function showPlan(push = true) {
  view = 'plan';
  closeTray();
  $('#plan-button')?.setAttribute('aria-current', 'page');
  if (push && location.hash !== '#plan') history.pushState({ view: 'plan' }, '', '#plan');
  $('#room').hidden = true;
  $('#plan-view').hidden = false;
  renderPlan();
  $('#plan-view').scrollTop = 0;
}
function showNotebook() {
  view = 'notebook';
  $('#plan-button')?.removeAttribute('aria-current');
  $('#plan-view').hidden = true;
  $('#room').hidden = false;
  render();
}
addEventListener('popstate', () => {
  if (location.hash === '#plan') {
    if (view !== 'plan') showPlan(false);
  } else if (view === 'plan') showNotebook();
});
function renderPlan() {
  if (!planner)
    planner = mount(Planner, {
      target: $('#plan-view'),
      props: {
        model,
        notify: toast,
        saveIdea: (title) => command({ type: 'save-theme', title }),
      },
    });
  flushSync();
}
// New gatherings default to a week from today.
function nextWeekDay() {
  const d = parseDay(localDay());
  d.setDate(d.getDate() + 7);
  return localDay(d);
}
// New or existing gathering: title, date, and the optional time, place and reading.
function openGatheringForm({ id = null, day, title = '', themeId = null } = {}) {
  const t = id ? topics().find((x) => x.id === id) : null,
    ideas = id ? [] : state.themes.filter((x) => x.status === 'suggested');
  let pickedTheme = themeId;
  day = day || (t ? dayOf(t) : nextWeekDay());
  openSheet(
    t ? 'Edit gathering' : 'New gathering',
    `<form id="gathering-form">
  <label class="field"><span>Title</span><input name="title" required maxlength="100" value="${esc(t ? t.title : title)}" placeholder="e.g. Hope in hard seasons"></label>
  ${ideas.length && !themeId ? `<div class="field-label">From your topic ideas</div><div class="chip-row" id="idea-pick" aria-label="From your topic ideas">${ideas.map((x) => `<button type="button" class="chip" data-theme="${x.id}" aria-pressed="false">${esc(trunc(x.title, 40))}</button>`).join('')}</div>` : ''}
  <div class="field-row"><label class="field"><span>Date</span><input name="date" type="date" required value="${day}"></label><label class="field"><span>Time <span class="optional">Optional</span></span><input name="time" type="time" value="${esc(t?.time || '')}"></label></div>
  <label class="field"><span>Place <span class="optional">Optional</span></span><input name="place" maxlength="80" value="${esc(t?.place || '')}" placeholder="e.g. Leah’s house"></label>
  <label class="field"><span>Reading <span class="optional">Optional</span></span><input name="reading" id="reading-input" maxlength="120" value="${esc(t?.reading || '')}" placeholder="e.g. Romans 12"></label><div class="book-suggest" id="reading-suggest"></div><div class="verse-preview" id="reading-preview"></div>
  ${t ? '' : `<label class="field"><span>Repeat</span><select name="weeks"><option value="1">Just once</option><option value="4">Every week, for 4 weeks</option><option value="8">Every week, for 8 weeks</option><option value="12">Every week, for 12 weeks</option></select></label>`}
  ${t ? `<button type="button" class="text-button danger" data-action="cancel-gathering" data-topic="${t.id}">${icon('trash')}Cancel this gathering</button>` : ''}
 </form>`,
    'gathering',
    {
      action: `<button type="submit" form="gathering-form" class="primary small">${t ? 'Save' : 'Add'}</button>`,
    },
  );
  sheetCleanup = verseAssist($('#reading-input'), $('#reading-preview'), $('#reading-suggest'));
  $('#idea-pick')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme]');
    if (!b) return;
    pickedTheme = pickedTheme === b.dataset.theme ? null : b.dataset.theme;
    $$('#idea-pick [data-theme]').forEach((x) =>
      x.setAttribute('aria-pressed', x.dataset.theme === pickedTheme),
    );
    if (pickedTheme)
      $('#gathering-form [name=title]').value = state.themes.find((x) => x.id === pickedTheme).title;
  });
  formHandler($('#gathering-form'), async (data) => {
    const fields = {
      title: String(data.get('title')),
      date: data.get('date'),
      time: data.get('time') || '',
      place: String(data.get('place') || ''),
      reading: String(data.get('reading') || ''),
    };
    if (t) {
      await command({ type: 'update-topic', topicId: t.id, ...fields });
      closeSheet();
      toast('Saved');
      return;
    }
    if (pickedTheme) {
      await command({ type: 'schedule-theme', themeId: pickedTheme, date: fields.date });
      await command({ type: 'update-topic', topicId: state.topics.at(-1).id, ...fields });
    } else await command({ type: 'create-topic', ...fields, weeks: +data.get('weeks') || 1 });
    const weeks = +data.get('weeks') || 1,
      created = state.topics.filter((x) => !x.deleted).at(-weeks);
    closeSheet();
    toast(weeks > 1 ? `Planned ${weeks} gatherings` : `Planned for ${relativeDay(fields.date)}`);
    if (view === 'plan') {
      planner.selectTab('upcoming');
      renderPlan();
    } else if (created) switchTopic(created.id);
  });
}
// A calendar file for the gathering, so it lands in people's own calendars.
function addToCalendar(t) {
  const d = dayOf(t).replaceAll('-', ''),
    e = (s) =>
      String(s)
        .replace(/[\\,;]/g, (m) => '\\' + m)
        .replace(/\n/g, '\\n'),
    stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Chapter//EN',
    'BEGIN:VEVENT',
    `UID:${t.id}@chapter`,
    `DTSTAMP:${stamp}`,
    t.time ? `DTSTART:${d}T${t.time.replace(':', '')}00` : `DTSTART;VALUE=DATE:${d}`,
    t.time ? 'DURATION:PT2H' : 'DURATION:P1D',
    `SUMMARY:${e(`${t.title} · ${state.name}`)}`,
    ...(t.place ? [`LOCATION:${e(t.place)}`] : []),
    `DESCRIPTION:${e([t.reading && `Reading: ${t.reading}`, `Notebook: ${shareUrl()}`].filter(Boolean).join('\n'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' })),
    a = document.createElement('a');
  a.href = url;
  a.download = `${t.title.replace(/[^\w]+/g, '-').toLowerCase()}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function switchTopic(id) {
  topicId = id;
  selectedMember = null;
  storage.set(`chapter.topic.${room}`, id);
  if (view === 'plan') {
    history.back();
  }
  render();
  $('#notebook-scroll').scrollTop = 0;
}

function openPeople() {
  openSheet(
    `People <span class="count">${state.members.length}</span>`,
    `<div class="people">${tableOrder()
      .map(
        (m) =>
          `<button class="person" data-action="${m.id === identity.id ? 'profile' : 'focus-member'}" data-member="${m.id}">${avatarSvg(m.persona, 40)}<span><b>${esc(nameOf(m.id))}</b><small>${PERSONA_NAMES[m.persona]}${m.sample ? ' · sample' : ''}</small></span><span class="person-action">${m.id === identity.id ? 'Edit' : 'Their notes'}</span></button>`,
      )
      .join(
        '',
      )}</div><div class="actions"><button class="secondary" data-action="share">${icon('invite')}Invite</button></div>`,
    'people',
  );
}
function figurePicker(selected) {
  return `<div class="figure-picker" role="radiogroup" aria-label="Your figure">${PERSONAS.map((p) => `<button type="button" class="figure-option ${p === selected ? 'active' : ''}" role="radio" aria-checked="${p === selected}" data-persona="${p}">${figureSvg(p)}<span>${PERSONA_NAMES[p].split(' ').at(-1)}</span></button>`).join('')}</div>`;
}
function bindPicker(onPick) {
  $$('[data-persona]', sheet).forEach(
    (b) =>
      (b.onclick = () => {
        $$('[data-persona]', sheet).forEach((el) => {
          el.classList.toggle('active', el === b);
          el.setAttribute('aria-checked', el === b);
        });
        onPick(b.dataset.persona);
      }),
  );
}
function openProfile() {
  const me = member(identity.id);
  let persona = me.persona;
  openSheet(
    'You',
    `<form id="profile-form"><label class="field"><span>Name</span><input name="name" required maxlength="30" value="${esc(me.name)}" autocomplete="given-name"></label><div class="field-label">Figure</div>${figurePicker(persona)}</form>`,
    'profile',
    { action: '<button type="submit" form="profile-form" class="primary small">Save</button>' },
  );
  bindPicker((p) => (persona = p));
  formHandler($('#profile-form'), async (data) => {
    await command({ type: 'profile', name: data.get('name'), persona });
    Object.assign(identity, { name: String(data.get('name')).trim(), persona });
    storage.set('chapter.identity', identity);
    closeSheet();
    render();
    gesture(identity.id, 'nod');
  });
}
// First visit: a name and a figure, then you're in.
function openWelcome() {
  const existing = state.members.find((m) => m.id === identity.id),
    used = (p) => state.members.filter((m) => m.persona === p).length;
  let persona = existing?.persona || [...PERSONAS].sort((a, b) => used(a) - used(b))[0];
  openSheet(
    'Welcome',
    `<form id="welcome-form"><p class="sheet-intro">You’re joining <b>${esc(state.name)}</b>, a shared notebook for your group. Choose a name and a figure.</p><label class="field"><span>Your name</span><input name="name" required maxlength="30" value="${esc(existing && existing.name !== 'You' ? existing.name : identity.name && identity.name !== 'You' ? identity.name : '')}" autocomplete="given-name" placeholder="e.g. Anna"></label><div class="field-label">Your figure</div>${figurePicker(persona)}<div class="actions"><button class="primary wide" type="submit">Join</button></div></form>`,
    'welcome',
    { closable: false },
  );
  bindPicker((p) => (persona = p));
  formHandler($('#welcome-form'), async (data) => {
    const name = String(data.get('name')).trim();
    await command(existing ? { type: 'profile', name, persona } : { type: 'join', name, persona });
    Object.assign(identity, { name, persona });
    storage.set('chapter.identity', identity);
    joined = true;
    closeSheet();
    connect();
    render();
    gesture(identity.id, 'nod');
  });
}
function shareUrl() {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', room);
  return url.href;
}
const qr = (text) => renderSVG(text, { blackColor: '#293d35', whiteColor: '#fffdf7', border: 2 });
// Invite. On a computer the QR comes first (someone scans the screen with their phone); on
// a phone, sharing the link comes first and the QR is there for someone sitting nearby.
// On a dev machine served with dev:phone, links point at the network address.
function openShare() {
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname),
    addresses = typeof __NETWORK_ADDRESSES__ !== 'undefined' ? __NETWORK_ADDRESSES__ : [];
  const phoneUrl = local && addresses.length ? `http://${addresses[0]}:${location.port}/?room=${room}` : '',
    link = phoneUrl || shareUrl(),
    canQr = !local || phoneUrl;
  const code = `<div class="qr">${qr(link)}</div><p class="small-text center">${phoneUrl ? 'Scan with a phone on the same Wi‑Fi or hotspot.' : 'Scan with a phone camera to join.'}</p>`;
  const shareButtons = `${navigator.share ? `<button class="primary wide" data-action="native-share" data-link="${esc(link)}">${icon('share')}Share link</button>` : ''}<button class="${navigator.share ? 'secondary' : 'primary'} wide" data-action="copy-link" data-link="${esc(link)}">${icon('copy')}Copy link</button>`;
  openSheet(
    'Invite people',
    touch
      ? `${shareButtons}${canQr ? `<details class="qr-details"><summary>Show a code for someone nearby</summary>${code}</details>` : ''}<p class="small-text">Anyone with the link can read and join.</p>`
      : `${canQr ? code : ''}${shareButtons}<p class="small-text">Anyone with the link can read and join.</p>` +
          (local && !phoneUrl
            ? '<p class="small-text dev-note">This preview runs only on this computer. To open it on a phone on the same Wi‑Fi or hotspot, restart it with <code>pnpm dev:phone</code>.</p>'
            : ''),
    'share',
  );
}
// Copy that also works where the Clipboard API doesn't (plain http on a phone).
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    t.remove();
    return ok;
  }
}
const subscriptionKey = 'chapter.feed.' + room + '.' + identity.id;
let subscriptionUrl = storage.get(subscriptionKey, '');
function openSubscription() {
  openSheet(
    'Atom feed',
    `<p>Subscribe in your feed reader for notes, replies, and gatherings. Anyone with your subscription link can read them.</p>
    ${subscriptionUrl ? `<label class="field"><span>Your subscription link</span><input readonly value="${esc(subscriptionUrl)}"></label><button class="secondary" data-action="copy-feed">Copy link</button>` : ''}
    <div class="menu-list"><button data-action="issue-feed">${subscriptionUrl ? 'Replace link' : 'Create subscription link'}</button>
    <button data-action="revoke-feed">Revoke my subscription</button></div>`,
    'subscription',
  );
}
async function changeSubscription(action) {
  const controls = [...sheet.querySelectorAll('button[data-action$="-feed"]')];
  controls.forEach((control) => (control.disabled = true));
  try {
    const result = await client.memberRequest('subscription', { action });
    subscriptionUrl = result.url || '';
    storage.set(subscriptionKey, subscriptionUrl);
    if (sheetKind === 'subscription') openSubscription();
    if (action === 'revoke') toast('Subscription revoked');
  } finally {
    controls.forEach((control) => (control.disabled = false));
  }
}
async function openHistory(noteId) {
  const { versions } = await client.memberRequest('history', { topicId, noteId });
  openSheet(
    'Edit history',
    versions
      .map(
        (v, i) => `<article><h3>Revision ${v.revision}${i === 0 ? ' · current' : ''}</h3>
    <small>${esc(new Date(v.at).toLocaleString())}</small><p class="note-body">${esc(v.body) || 'Empty caption'}</p></article>`,
      )
      .join(''),
    'history',
  );
}
function openCircleMenu() {
  openSheet(
    esc(state.name),
    `<div class="menu-list"><button data-action="profile">${avatarSvg(member(identity.id).persona, 24)}Your name and figure</button><button data-action="people">${icon('people')}People · ${state.members.length}</button><button data-action="versions">${icon('book')}Bible version · ${VERSIONS[preferredVersion()].short}</button><button data-action="rename-circle">${icon('edit')}Rename circle</button><button data-action="subscription">${icon('link')}Atom feed</button><button data-action="export">${icon('export')}Export notebook</button><button data-action="new-circle">${icon('plus')}Start a new circle</button></div>`,
    'menu',
  );
}
function openRenameCircle() {
  openSheet(
    'Rename circle',
    `<form id="circle-form"><label class="field"><span>Circle name</span><input name="name" required maxlength="60" value="${esc(state.name)}"></label></form>`,
    'rename',
    { action: '<button type="submit" form="circle-form" class="primary small">Save</button>' },
  );
  formHandler($('#circle-form'), async (data) => {
    await command({ type: 'rename-circle', name: data.get('name') });
    closeSheet();
  });
}
function exportNotebook() {
  const data = JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2),
    url = URL.createObjectURL(new Blob([data], { type: 'application/json' })),
    a = document.createElement('a');
  a.href = url;
  a.download = `chapter-${room}-${localDay()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Exported');
}
function focusMember(id) {
  selectedMember = selectedMember === id ? null : id;
  render();
}
async function deleteNote(noteId) {
  const saved = topicId;
  await command({ type: 'delete-note', topicId, noteId });
  if (sheet.open) closeSheet();
  toast('Deleted', {
    label: 'Undo',
    run: async () => {
      try {
        await command({ type: 'restore-note', topicId: saved, noteId });
      } catch (error) {
        toast(error.message);
      }
    },
  });
}
async function moveNote(noteId, beforeId, placement = {}) {
  await command({ type: 'move-note', topicId, noteId, beforeId, ...placement });
}
function moveContext(id) {
  const el = $(`#notes .note[data-note="${CSS.escape(id)}"]`),
    count = +$('#notes').dataset.columns || 1,
    column = +(el?.dataset.column || 0);
  const list = orderedNotes().filter(
    (n) => count === 1 || +$(`#notes .note[data-note="${CSS.escape(n.id)}"]`).dataset.column === column,
  );
  return { el, count, column, list };
}
function moveActions(id) {
  const { count, column, list } = moveContext(id),
    i = list.findIndex((n) => n.id === id);
  return `<button data-action="move-note" data-note="${id}" data-step="-1" ${i <= 0 ? 'disabled' : ''}>${icon('up')}Move up</button><button data-action="move-note" data-note="${id}" data-step="1" ${i === list.length - 1 ? 'disabled' : ''}>${icon('down')}Move down</button>${count > 1 ? `<button data-action="move-column" data-note="${id}" data-step="-1" ${column === 0 ? 'disabled' : ''}>${icon('left')}Move left</button><button data-action="move-column" data-note="${id}" data-step="1" ${column === count - 1 ? 'disabled' : ''}>${icon('right')}Move right</button>` : ''}`;
}
function focusNote(id) {
  const card = $(`#notes .note[data-note="${CSS.escape(id)}"]`);
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: 'nearest' });
}
async function moveBy(id, step) {
  const { count, column, list } = moveContext(id),
    from = list.findIndex((n) => n.id === id),
    to = from + step;
  if (from < 0 || to < 0 || to >= list.length || selectedMember) return;
  const remaining = list.filter((n) => n.id !== id),
    placement = count > 1 ? { ...currentPlacement(), column: column / (count - 1) } : {};
  await moveNote(id, remaining[to]?.id ?? null, placement);
  tipSeen();
  focusNote(id);
  toast(`Moved ${step < 0 ? 'up' : 'down'}`);
}
async function moveAcross(id, step) {
  if (selectedMember) return;
  const { count, column } = moveContext(id),
    to = column + step;
  if (count < 2 || to < 0 || to >= count) return;
  const next = orderedNotes().find(
    (n) => +$(`#notes .note[data-note="${CSS.escape(n.id)}"]`).dataset.column === to,
  );
  await moveNote(id, next?.id ?? null, { ...currentPlacement(), column: to / (count - 1) });
  tipSeen();
  focusNote(id);
  toast(`Moved to column ${to + 1}`);
}

document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-action]');
  if (!button) {
    const card = e.target.closest('article[data-note]');
    if (card && joined) openNote(card.dataset.note);
    return;
  }
  const action = button.dataset.action,
    d = button.dataset;
  if (!joined) {
    openWelcome();
    return;
  }
  if (button.hasAttribute('data-tray-action')) closeTray();
  try {
    switch (action) {
      case 'compose':
        openComposer();
        break;
      case 'compose-question':
        openComposer('question');
        break;
      case 'answer-question':
        openComposer('thought', { questionId: d.note });
        break;
      case 'close-sheet':
        closeSheet();
        break;
      case 'question-mode':
        questionMode = d.mode;
        storage.set('chapter.questions', questionMode);
        render();
        break;
      case 'move-note':
        closeSheet();
        await moveBy(d.note, +d.step);
        break;
      case 'move-column':
        closeSheet();
        await moveAcross(d.note, +d.step);
        break;
      case 'react':
        e.stopPropagation();
        if (d.close) closeSheet();
        await react(d.note, d.reaction);
        break;
      case 'open-reply':
        e.stopPropagation();
        tipSeen();
        openNote(d.note, { reply: true });
        break;
      case 'open-note':
        e.stopPropagation();
        openNote(d.note);
        break;
      case 'note-menu':
        e.stopPropagation();
        openNoteMenu(d.note);
        break;
      case 'open-verse':
        e.stopPropagation();
        openPassage(d.ref);
        break;
      case 'passage-version':
        openPassage(d.ref, d.version);
        break;
      case 'versions':
        openVersions();
        break;
      case 'set-version':
        setPreferredVersion(d.version);
        storage.set('chapter.bible', d.version);
        closeSheet();
        render();
        toast(`Showing the ${VERSIONS[d.version].short}`);
        break;
      case 'detail-step':
        step(+d.step);
        break;
      case 'save-idea': {
        tipSeen();
        const n = noteById(d.note);
        await command({
          type: 'save-theme',
          topicId,
          noteId: n.id,
          title: (textOf(n) || 'A sketch to revisit').slice(0, 160),
        });
        if (d.close) closeSheet();
        toast('Saved to topic ideas in Plan');
        break;
      }
      case 'copy-note': {
        const n = noteById(d.note);
        toast((await copyText(textOf(n))) ? 'Copied' : 'Couldn’t copy');
        closeSheet();
        break;
      }
      case 'edit-note': {
        const n = noteById(d.note);
        openSheet(
          'Edit',
          `<form id="edit-form"><textarea name="body" class="compose-text" maxlength="4000" ${['thought', 'question'].includes(n.kind) ? 'required' : ''} aria-label="Text">${esc(n.body)}</textarea><div class="book-suggest" id="edit-suggest"></div><div class="verse-preview" id="edit-preview"></div></form>`,
          'edit',
          { action: '<button type="submit" form="edit-form" class="primary small">Save</button>' },
        );
        verseAssist($('#edit-form textarea'), $('#edit-preview'), $('#edit-suggest'));
        formHandler($('#edit-form'), async (data) => {
          await command({
            type: 'edit-note',
            topicId,
            noteId: n.id,
            revision: n.revision,
            body: data.get('body'),
          });
          openNote(n.id);
        });
        break;
      }
      case 'delete-note':
        tipSeen();
        await deleteNote(d.note);
        break;
      case 'dismiss-tip':
        tipSeen();
        break;
      case 'new-notes': {
        const newest = orderedNotes().find((n) => newNoteIds.has(n.id)),
          card = newest && $(`#notes .note[data-note="${CSS.escape(newest.id)}"]`),
          scroll = $('#notebook-scroll');
        clearNewNotice();
        if (card) {
          card.focus({ preventScroll: true });
          scroll.scrollTo({
            top:
              scroll.scrollTop + card.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 56,
            behavior: reduceMotion ? 'instant' : 'smooth',
          });
        }
        break;
      }
      case 'to-top':
        $('#notebook-scroll').scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'plan':
        if (sheet.open) closeSheet();
        showPlan();
        break;
      case 'close-plan':
        history.back();
        break;
      case 'hop': {
        const sorted = byDate(),
          to = sorted[sorted.indexOf(topic()) + +d.step];
        if (to) switchTopic(to.id);
        break;
      }
      case 'new-gathering':
        openGatheringForm({ day: d.day });
        break;
      case 'gathering-menu':
        openGatheringForm({ id: topicId });
        break;
      case 'edit-gathering':
        openGatheringForm({ id: d.topic });
        break;
      case 'cancel-gathering': {
        const id = d.topic,
          was = topicId === id;
        await command({ type: 'delete-topic', topicId: id });
        closeSheet();
        if (was) {
          topicId = defaultTopic().id;
          render();
        }
        if (view === 'plan') renderPlan();
        toast('Gathering cancelled', {
          label: 'Undo',
          run: async () => {
            try {
              await command({ type: 'restore-topic', topicId: id });
              if (view === 'plan') renderPlan();
            } catch (error) {
              toast(error.message);
            }
          },
        });
        break;
      }
      case 'add-to-calendar':
        addToCalendar(topics().find((t) => t.id === d.topic));
        break;
      case 'schedule-idea': {
        const t = state.themes.find((t) => t.id === d.theme);
        openGatheringForm({ themeId: t.id, title: t.title });
        break;
      }
      case 'delete-idea':
        await command({ type: 'delete-theme', themeId: d.theme });
        break;
      case 'switch-topic':
        if (sheet.open) closeSheet();
        switchTopic(d.topic);
        break;
      case 'people':
        openPeople();
        break;
      case 'profile':
        openProfile();
        break;
      case 'share':
        openShare();
        break;
      case 'circle-menu':
        openCircleMenu();
        break;
      case 'export':
        exportNotebook();
        closeSheet();
        break;
      case 'rename-circle':
        openRenameCircle();
        break;
      case 'copy-link':
        if (await copyText(d.link)) button.innerHTML = `${icon('check')}Copied`;
        else toast('Couldn’t copy. Long-press the address bar to copy the link.');
        break;
      case 'native-share':
        try {
          await navigator.share({ title: state.name, text: `Join ${state.name} on Chapter`, url: d.link });
        } catch {}
        break;
      case 'subscription':
        openSubscription();
        break;
      case 'copy-feed':
        toast((await copyText(subscriptionUrl)) ? 'Copied' : 'Select the link to copy it');
        break;
      case 'issue-feed':
        await changeSubscription('issue');
        break;
      case 'revoke-feed':
        await changeSubscription('revoke');
        break;
      case 'history':
        await openHistory(d.note);
        break;
      case 'new-circle': {
        button.disabled = true;
        const id = (button.dataset.newRoom ||= uuid().replaceAll('-', ''));
        try {
          const response = await fetch('/api/rooms/' + id, { method: 'PUT' });
          if (!response.ok) throw new Error((await response.json()).error || 'Could not create circle.');
          location.href = `${location.pathname}?room=${id}`;
        } finally {
          button.disabled = false;
        }
        break;
      }
      case 'focus-member':
        if (sheet.open) closeSheet();
        focusMember(d.member);
        break;
      case 'clear-member':
        selectedMember = null;
        render();
        break;
    }
  } catch (error) {
    if (sheet.open && $('#sheet-error')) $('#sheet-error').textContent = error.message;
    else toast(error.message);
  }
});
document.addEventListener('keydown', (e) => {
  if (
    joined &&
    e.altKey &&
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) &&
    e.target.matches('#notes .note')
  ) {
    e.preventDefault();
    (e.key === 'ArrowLeft' || e.key === 'ArrowRight'
      ? moveAcross(e.target.dataset.note, e.key === 'ArrowLeft' ? -1 : 1)
      : moveBy(e.target.dataset.note, e.key === 'ArrowUp' ? -1 : 1)
    ).catch((err) => toast(err.message));
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('article[data-note]')) {
    e.preventDefault();
    openNote(e.target.dataset.note);
  }
  if (
    sheetKind === 'note' &&
    !e.target.matches('textarea,input') &&
    (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
  )
    step(e.key === 'ArrowRight' ? 1 : -1);
});
window.addEventListener('online', () => {
  if (joined) connect();
});
async function start() {
  try {
    await client.load();
    const me = state.members.find((m) => m.id === identity.id);
    topicId = topics().some((t) => t.id === topicId) ? topicId : defaultTopic().id;
    renderShell();
    if (location.hash === '#plan') showPlan(false);
    // Returning members go straight in; newcomers (and anyone still called "You") choose a name first.
    if (me && me.name !== 'You') {
      joined = true;
      await command({ type: 'join', name: me.name, persona: me.persona });
      connect();
    } else openWelcome();
  } catch (error) {
    if (notebook) {
      unmount(notebook);
      notebook = null;
    }
    if (planner) {
      unmount(planner);
      planner = null;
    }
    app.innerHTML = `<div class="loading">Couldn’t open the notebook.<span>${esc(error.message)}</span><button class="secondary" style="margin-top:20px" id="retry">Try again</button></div>`;
    $('#retry').onclick = start;
  }
}
start();
