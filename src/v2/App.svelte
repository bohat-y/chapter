<script>
  import { orderedNotes, PERSONAS, safeUrl } from '../../shared/state.js';
  import { renderSVG } from 'uqr';
  import { icon } from './icons.js';
  import { figureSvg, avatarSvg, PERSONA_NAMES } from '../figures.js';
  import { richText, richTextMarked, richTextOverlay, versesHtml, hydrateVerses, trunc, textOf } from '../content.js';
  import { drawingSvg, createDrawing } from '../drawing.js';
  import { resizeImage } from '../image.js';
  import { relativeDay, dayOf, time, localDay } from '../calendar.js';
  import { room, storage } from '../session.js';
  import { parseKey, label, refKey, findReferences, passage as loadPassage, VERSIONS, preferredVersion, setPreferredVersion } from '../bible.js';
  import Plan from './Plan.svelte';
  import VersePopover from './VersePopover.svelte';
  import Join from './Join.svelte';
  import World from './World.svelte';
  import Present from './Present.svelte';
  import Scan from './Scan.svelte';
  import { fly } from 'svelte/transition';
  import { get } from 'svelte/store';

  let { stateStore, connectionStore, joinedStore, gestureStore, identity, actions } = $props();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let vw = $state(typeof window !== 'undefined' ? window.innerWidth : 1280);
  const wide = $derived(vw >= 1024);
  $effect(() => {
    const onR = () => (vw = window.innerWidth);
    window.addEventListener('resize', onR);
    return () => window.removeEventListener('resize', onR);
  });
  let sideOpen = $state(storage.get('chapter.sideOpen') !== false);
  $effect(() => { try { storage.set('chapter.sideOpen', sideOpen); } catch (e) {} });

  // JOIN_FLOW flag (stand-in until the env/per-circle flag lands): A = chair, B = arch.
  const joinFlow = new URLSearchParams(location.search).get('join') === 'arch' ? 'arch' : 'chair';

  const n = $derived($stateStore);
  const online = $derived($connectionStore === 'online');
  const joined = $derived($joinedStore);
  const gesture$ = $derived($gestureStore);

  let view = $state('room');
  let mode = $state('now');
  let qIndex = $state(0);
  let selectedTopicId = $state(null);
  let composer = $state(null);
  let detailId = $state(null);
  let invite = $state(false);
  let menu = $state(false);
  let profile = $state(false);
  let profilePersona = $state('lewis');
  let profileTag = $state('');
  let scanning = $state(false);
  let suggesting = $state(false);
  let suggested = $state(null); // { forId, refs: [] }
  let suggestErr = $state('');
  let composerBody = $state('');
  // Drag a note card itself into any column and position. Hold-to-lift on touch
  // (so the feed can still scroll); press-and-move on a mouse. The reducer stores
  // a normalized column (0–1) plus reading order, so placements survive 2/3-col screens.
  const validColumn = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  // `drag` is set once at lift and never reassigned while moving, so the board does
  // not re-render on every pointer event; the ghost follows the pointer by writing
  // its transform straight to the DOM in a rAF, and the drop markers (dropCol /
  // dropBefore) change only when they actually cross a boundary.
  let drag = $state(null); // { id, w, h, gx, gy, x0, y0 } while a card is lifted
  let dropCol = $state(null); // target column index
  let dropBefore = $state(null); // note id to drop before, '' = end of column
  let ghostEl = $state(null); // the floating card, positioned directly
  let press = null; // { id, el, x, y, pid, touch } pending press before lift
  let justDragged = false; // suppresses the click that follows a drag
  let ptr = { x: 0, y: 0 }, raf = 0;
  // Column/row geometry captured ONCE at lift. Hit-testing against a frozen
  // snapshot (rather than re-measuring every frame) keeps the drag smooth and
  // stops the placeholder/cursor feedback oscillation that caused the jitter.
  let geom = null; // [{ left, right, notes: [{ id, mid }] }]
  const onTouchMove = (e) => { if (drag) e.preventDefault(); }; // hold the page still while dragging

  function cardDown(e, id) {
    if (e.button != null && e.button > 0) return;
    if (e.target.closest('button, a, input, textarea, .verse-ref, .version-tag')) return;
    const touch = e.pointerType === 'touch';
    press = { id, el: e.currentTarget, x: e.clientX, y: e.clientY, pid: e.pointerId, touch };
    if (touch) press.timer = setTimeout(() => startLift(press.x, press.y), 240);
    // Listen on the window: the card itself leaves the DOM once it's lifted.
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
  }
  // Snapshot where every column and card sits, with the lifted card taken out of flow.
  function captureGeom() {
    geom = [...document.querySelectorAll('.note-col')].map((colEl) => {
      const rect = colEl.getBoundingClientRect();
      const notes = [...colEl.querySelectorAll('.note[data-note]')]
        .filter((el) => el.dataset.note !== drag?.id)
        .map((el) => { const r = el.getBoundingClientRect(); return { id: el.dataset.note, mid: r.top + r.height / 2 }; });
      return { left: rect.left, right: rect.right, notes };
    });
  }
  function startLift(cx, cy) {
    if (!press) return;
    const r = press.el.getBoundingClientRect();
    drag = { id: press.id, w: r.width, h: r.height, gx: cx - r.left, gy: cy - r.top, x0: cx, y0: cy };
    ptr = { x: cx, y: cy };
    dropCol = colOf(press.id);
    dropBefore = '';
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (err) {}
    // Measure after the board has re-rendered without the lifted card.
    requestAnimationFrame(() => { if (drag) { captureGeom(); updateDrop(ptr.x, ptr.y); } });
  }
  function tick() {
    raf = 0;
    if (!drag) return;
    if (ghostEl) ghostEl.style.transform = `translate3d(${ptr.x - drag.gx}px, ${ptr.y - drag.gy}px, 0)`;
    updateDrop(ptr.x, ptr.y);
  }
  function onPointerMove(e) {
    if (drag) {
      ptr = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(tick);
      e.preventDefault();
      return;
    }
    if (!press) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (press.touch) { if (Math.abs(dx) > 10 || Math.abs(dy) > 10) { clearTimeout(press.timer); endPress(); } } // a swipe scrolls the feed
    else if (Math.abs(dx) > 6 || Math.abs(dy) > 6) startLift(e.clientX, e.clientY);                             // mouse: lift at once
  }
  function onPointerUp() { cardUp(); }
  function endPress() {
    press = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('touchmove', onTouchMove);
  }
  // Hit-test the frozen snapshot — no per-frame reflow, so the markers never flicker.
  function updateDrop(cx, cy) {
    if (!geom || !geom.length) return;
    let ci = 0;
    for (let i = 0; i < geom.length; i++) if (cx >= geom[i].left - 8) ci = i;
    let before = '';
    for (const nt of geom[ci].notes) { if (cy < nt.mid) { before = nt.id; break; } }
    if (ci !== dropCol) dropCol = ci;
    if (before !== dropBefore) dropBefore = before;
  }
  async function cardUp() {
    if (press?.timer) clearTimeout(press.timer);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!drag) { endPress(); return; }
    const id = drag.id, before = dropBefore, col = dropCol ?? 0, count = boardCols;
    drag = null; dropCol = null; dropBefore = null; geom = null; endPress();
    justDragged = true; setTimeout(() => (justDragged = false), 0);
    const cmd = { type: 'move-note', topicId: topic.id, noteId: id, beforeId: before === '' ? null : before };
    // A single column (phone) is a plain reorder; 2–3 columns carry a placement.
    // Pin any not-yet-placed note to where it currently sits so nothing jumps.
    if (count > 1) {
      cmd.column = col / (count - 1);
      cmd.columnCount = count;
      cmd.placements = notes.filter((x) => !validColumn(x.column)).map((x) => ({ id: x.id, column: colOf(x.id) / (count - 1) }));
    }
    try { await actions.command(cmd); }
    catch (err) { toastMsg('That spot just changed — try again.'); }
  }
  let people = $state(false);
  let versionSheet = $state(false);
  let rename = $state(false);
  let editing = $state(null);
  let passage = $state(null); // { key, version }
  let history = $state(null); // { note, versions }
  let selectedMember = $state(null);
  let toast = $state('');
  let toastTimer;
  let lastPop = $state(null); // { id, r, n } — the reaction button that just popped
  let bibleVersion = $state(preferredVersion());
  let drawTool = $state(null);
  let drawColor = $state('#293d35');
  let drawThick = $state(false);
  let imageData = $state('');
  let imageErr = $state('');
  const sketchColors = [['#293d35', 'Green'], ['#8e4145', 'Red'], ['#8b9365', 'Olive'], ['#a58255', 'Brown']];
  let err = $state('');

  const reactionNames = { heart: 'Love', question: 'Unsure', light: 'Insight' };

  const member = (id) => (n?.members || []).find((m) => m.id === id);
  const nameOf = (id) =>
    id === identity.id ? 'You' : member(id)?.name === 'You' ? 'Guest' : member(id)?.name || 'Former member';

  const topics = $derived((n?.topics || []).filter((t) => !t.deleted));
  const topic = $derived.by(() => {
    const list = [...topics].sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.createdAt - b.createdAt);
    if (selectedTopicId) {
      const t = list.find((x) => x.id === selectedTopicId);
      if (t) return t;
    }
    const today = localDay();
    return list.find((t) => dayOf(t) === today) || list.filter((t) => dayOf(t) < today).at(-1) || list[0];
  });

  const visible = $derived((topic?.notes || []).filter((x) => !x.deleted));
  const questions = $derived(visible.filter((x) => x.kind === 'question' && (!selectedMember || x.authorId === selectedMember)));
  const notes = $derived(orderedNotes(topic?.notes || []).filter((x) => !selectedMember || x.authorId === selectedMember));
  // Notes live on a column board. A placed note keeps its normalized column; an
  // unplaced one is spread left-to-right so the board stays balanced until moved.
  // The column count adapts to the screen — 3 on desktop, 2 on a tablet, 1 on a
  // phone — rather than freezing to whatever width a note was last placed on.
  const boardCols = $derived(vw >= 1024 ? 3 : vw >= 680 ? 2 : 1);
  const colAssign = $derived.by(() => {
    const cols = boardCols, map = new Map();
    let fill = 0;
    for (const note of notes) {
      const ci = validColumn(note.column) ? Math.round(note.column * (cols - 1)) : fill++ % cols;
      map.set(note.id, Math.min(Math.max(ci, 0), cols - 1));
    }
    return map;
  });
  const colOf = (id) => colAssign.get(id) ?? 0;
  const board = $derived.by(() => {
    const cols = Array.from({ length: boardCols }, () => []);
    for (const note of notes) cols[colOf(note.id)].push(note);
    return cols;
  });
  // Board with the lifted card removed and a placeholder shown at the drop target.
  const boardView = $derived.by(() => {
    const cols = board.map((c) => c.filter((note) => !drag || note.id !== drag.id).map((note) => ({ note })));
    if (drag && dropCol != null && cols[dropCol]) {
      const col = cols[dropCol];
      const idx = dropBefore === '' ? col.length : col.findIndex((x) => x.note.id === dropBefore);
      col.splice(idx < 0 ? col.length : idx, 0, { ph: true });
    }
    return cols;
  });
  const answers = $derived.by(() => {
    const m = new Map();
    for (const x of visible) if (x.questionId) m.set(x.questionId, (m.get(x.questionId) || 0) + 1);
    return m;
  });

  const members = $derived.by(() =>
    [...(n?.members || [])].sort(
      (a, b) => (b.id === identity.id) - (a.id === identity.id) || (a.joinedAt || 0) - (b.joinedAt || 0),
    ),
  );
  const extraNames = $derived(members.slice(1).map((m) => nameOf(m.id)));

  $effect(() => {
    if (qIndex > questions.length - 1) qIndex = Math.max(0, questions.length - 1);
  });
  const current = $derived(questions[qIndex]);
  // Desktop sidebar: all this circle's topics, newest first.
  const sideTopics = $derived((n?.topics || []).filter((t) => !t.deleted).sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || b.createdAt - a.createdAt));
  const detail = $derived(detailId ? (topic?.notes || []).find((x) => x.id === detailId && !x.deleted) : null);
  const detailAnswers = $derived(detail?.kind === 'question' ? visible.filter((x) => x.questionId === detail.id) : []);
  const shareLink = $derived(`${location.origin}${location.pathname}?room=${room}`);

  let scrollEl;
  $effect(() => {
    void mode; void qIndex; void notes.length; void topic?.id;
    if (scrollEl) hydrateVerses(scrollEl);
  });
  $effect(() => { void detailId; if (detailId) hydrateVerses(document); });
  $effect(() => { if (passage) hydrateVerses(document, passage.version || undefined); });

  // Tapping a verse reference (rendered via {@html}) opens the full passage.
  let suppressVerseClick = false; // set by a long-press preview so the tap doesn't also open the reader
  $effect(() => {
    const h = (e) => {
      const b = e.target.closest?.('[data-action="open-verse"], [data-action="passage-version"]');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      if (suppressVerseClick) { suppressVerseClick = false; return; }
      passage = b.dataset.action === 'passage-version' ? { key: b.dataset.ref, version: b.dataset.version } : { key: b.dataset.ref, version: null };
    };
    document.addEventListener('click', h, true);
    return () => document.removeEventListener('click', h, true);
  });

  // Verse preview: hover on a pointer device, long-press or right-click on touch.
  let preview = $state(null); // { key, cx, top, bottom }
  let previewVersion = $state(null);
  let previewOver = false; // pointer is over the popover (keep it open)
  let previewTimer;
  const previewFor = (el) => {
    const key = el.dataset.ref;
    if (!key) return;
    const r = el.getBoundingClientRect();
    preview = { key, cx: r.left + r.width / 2, top: r.top, bottom: r.bottom };
    previewVersion = null;
  };
  const closePreviewSoon = () => { clearTimeout(previewTimer); previewTimer = setTimeout(() => { if (!previewOver) preview = null; }, 200); };
  $effect(() => {
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const over = (e) => {
      if (e.pointerType === 'touch') return;
      const el = e.target.closest?.('[data-action="open-verse"]');
      if (!el) return;
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => previewFor(el), 150);
    };
    const out = (e) => {
      if (e.pointerType === 'touch' || !e.target.closest?.('[data-action="open-verse"]')) return;
      clearTimeout(previewTimer);
      closePreviewSoon();
    };
    const ctx = (e) => {
      const el = e.target.closest?.('[data-action="open-verse"]');
      if (!el) return;
      e.preventDefault();
      previewFor(el);
    };
    let lpTimer, lpXY;
    const down = (e) => {
      if (preview && !e.target.closest?.('.vpop, [data-action="open-verse"]')) preview = null;
      if (e.pointerType !== 'touch') return;
      const el = e.target.closest?.('[data-action="open-verse"]');
      if (!el) return;
      lpXY = { x: e.clientX, y: e.clientY };
      lpTimer = setTimeout(() => { suppressVerseClick = true; previewFor(el); }, 360);
    };
    const move = (e) => { if (lpTimer && lpXY && (Math.abs(e.clientX - lpXY.x) > 8 || Math.abs(e.clientY - lpXY.y) > 8)) { clearTimeout(lpTimer); lpTimer = null; } };
    const up = () => { clearTimeout(lpTimer); lpTimer = null; };
    if (fine) { document.addEventListener('pointerover', over); document.addEventListener('pointerout', out); }
    document.addEventListener('contextmenu', ctx);
    document.addEventListener('pointerdown', down);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    return () => {
      document.removeEventListener('pointerover', over); document.removeEventListener('pointerout', out);
      document.removeEventListener('contextmenu', ctx); document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up); clearTimeout(previewTimer);
    };
  });

  // A reader can tint a verse reference wherever it appears for them (kept on this device).
  const hlKey = (k) => String(k).split('.').slice(0, 5).join('.');
  let highlights = $state(storage.get('chapter.hl.' + room, {}));
  function setHighlight(key, color) {
    const k = hlKey(key), next = { ...highlights };
    if (color) next[k] = color; else delete next[k];
    highlights = next;
    try { storage.set('chapter.hl.' + room, next); } catch (e) {}
  }
  function applyHighlights() {
    for (const el of document.querySelectorAll('[data-action="open-verse"][data-ref]')) {
      const c = highlights[hlKey(el.dataset.ref)];
      if (c) el.dataset.hl = c; else el.removeAttribute('data-hl');
    }
  }
  $effect(() => { void highlights; void notes.length; void detailId; void mode; void qIndex; void topic?.id; requestAnimationFrame(applyHighlights); });

  // Colour-highlight any text inside your own notes (kept on this device). Select
  // text in an opened note, then pick a colour from the little toolbar.
  let noteHl = $state(storage.get('chapter.notehl.' + room, {}));
  const noteHighlights = (id) => noteHl[id] || [];
  function addNoteHl(id, start, end, color) {
    const list = (noteHl[id] || []).filter((h) => h.end <= start || h.start >= end); // replace any overlap
    if (color) list.push({ start, end, color });
    noteHl = { ...noteHl, [id]: list };
    try { storage.set('chapter.notehl.' + room, noteHl); } catch (e) {}
  }
  let hlSel = $state(null); // { noteId, start, end, x, y }
  const HL_COLORS = ['gold', 'rose', 'sky', 'sage'];
  // Plain-text offset of a (node, offset) position within root — works whether the
  // position lands in a text node or on an element boundary (e.g. select-all).
  function textOffset(root, node, offset) {
    const r = document.createRange();
    r.setStart(root, 0);
    r.setEnd(node, offset);
    return r.toString().length;
  }
  function onBodySelect() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { hlSel = null; return; }
    const range = sel.getRangeAt(0);
    const anchor = range.commonAncestorContainer;
    const el = anchor.nodeType === 3 ? anchor.parentElement : anchor;
    const body = el?.closest?.('[data-hlbody]');
    if (!body || !body.contains(range.endContainer)) { hlSel = null; return; }
    let start = textOffset(body, range.startContainer, range.startOffset);
    let end = textOffset(body, range.endContainer, range.endOffset);
    if (start > end) [start, end] = [end, start];
    if (end - start < 1) { hlSel = null; return; }
    const r = range.getBoundingClientRect();
    hlSel = { noteId: body.dataset.hlbody, start, end, x: r.left + r.width / 2, y: r.top };
  }
  $effect(() => {
    const up = () => setTimeout(onBodySelect, 0);
    document.addEventListener('mouseup', up);
    document.addEventListener('touchend', up);
    return () => { document.removeEventListener('mouseup', up); document.removeEventListener('touchend', up); };
  });
  function applyHlColor(color) {
    if (hlSel) addNoteHl(hlSel.noteId, hlSel.start, hlSel.end, color);
    try { window.getSelection()?.removeAllRanges(); } catch (e) {}
    hlSel = null;
  }
  $effect(() => { void detailId; hlSel = null; }); // close the toolbar when the note closes

  // Composing happens in a rich field: you type in a textarea whose text is
  // transparent, and a backdrop behind it re-draws the same text with verse
  // mentions styled and your highlights painted in — so highlighting and verse
  // marks show right in the editor, with none of a contenteditable's quirks.
  let draftHl = $state([]); // [{ start, end, color }] for the note being written
  let draftSel = $state(null); // current { start, end } selection in the editor
  let draftBubble = $state(null); // { label, text, key, left, top } verse preview above a mention
  let prevBody = ''; // last composerBody, to keep highlights aligned as the text is edited
  let taEl = $state(null); // the editor textarea
  let backdropEl = $state(null); // the styled backdrop behind it
  const overlayHtml = $derived(richTextOverlay(composerBody, draftHl));
  const syncScroll = () => { if (backdropEl && taEl) { backdropEl.scrollTop = taEl.scrollTop; backdropEl.scrollLeft = taEl.scrollLeft; } draftBubble = null; };
  // When the draft text changes, shift highlights past the edit and drop any the edit cut through.
  function draftInput() {
    const oldText = prevBody, newText = composerBody;
    if (draftHl.length) {
      const min = Math.min(oldText.length, newText.length);
      let p = 0; while (p < min && oldText[p] === newText[p]) p++;
      let suf = 0; while (suf < min - p && oldText[oldText.length - 1 - suf] === newText[newText.length - 1 - suf]) suf++;
      const oldEnd = oldText.length - suf, delta = newText.length - oldText.length;
      draftHl = draftHl
        .map((h) => (h.end <= p ? h : h.start >= oldEnd ? { ...h, start: h.start + delta, end: h.end + delta } : null))
        .filter(Boolean);
    }
    prevBody = newText;
    draftSel = null; draftBubble = null;
    requestAnimationFrame(syncScroll);
  }
  // Track the selection (to highlight) and show a verse bubble when the caret sits on a mention.
  function onDraftCaret(e) {
    const t = e.currentTarget, s = t.selectionStart, en = t.selectionEnd;
    if (en > s) { draftSel = { start: s, end: en }; draftBubble = null; return; }
    draftSel = null;
    const refs = findReferences(composerBody);
    const idx = refs.findIndex((r) => s >= r.index && s <= r.index + r.length);
    if (idx >= 0) showDraftBubble(refs[idx], idx); else draftBubble = null;
  }
  async function showDraftBubble(r, nth) {
    const span = backdropEl?.querySelectorAll('.rt-ref')?.[nth];
    if (!span) { draftBubble = null; return; }
    const rect = span.getBoundingClientRect(), key = refKey(r);
    // Set the bubble first; the passage often resolves from cache before the next frame.
    draftBubble = { label: label(r), text: 'Reading…', key, left: rect.left + rect.width / 2, top: rect.top };
    try {
      const vs = await loadPassage(parseKey(key), bibleVersion || undefined);
      if (draftBubble && draftBubble.key === key) draftBubble = { ...draftBubble, text: trunc(vs.map((v) => v.text).join(' '), 160) };
    } catch (e) { if (draftBubble && draftBubble.key === key) draftBubble = { ...draftBubble, text: 'This passage couldn’t be loaded.' }; }
  }
  function applyDraft(color) {
    if (!draftSel) return;
    const { start, end } = draftSel;
    const list = draftHl.filter((h) => h.end <= start || h.start >= end); // replace any overlap
    if (color) list.push({ start, end, color });
    draftHl = list;
    draftBubble = null;
    // Collapse the selection so the colour shows (the native selection would hide it).
    if (taEl) { try { taEl.setSelectionRange(end, end); } catch (e) {} }
    draftSel = null;
  }

  // Escape closes the top-most overlay (not the blocking join/welcome).
  $effect(() => {
    const h = (e) => {
      if (e.key !== 'Escape') return;
      if (preview) preview = null;
      else if (passage) passage = null;
      else if (history) history = null;
      else if (editing) editing = null;
      else if (composer) composer = null;
      else if (detailId) detailId = null;
      else if (invite) invite = false;
      else if (versionSheet) versionSheet = false;
      else if (people) people = false;
      else if (profile) profile = false;
      else if (rename) rename = false;
      else if (menu) menu = false;
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  });

  // Signs of life: a figure nods at a like, hops when its person posts, blinks now and then.
  function animateFig(id, type) {
    const el = document.querySelector(`.fig[data-member="${CSS.escape(id)}"]`);
    if (!el) return;
    el.classList.remove('nod', 'write');
    void el.offsetWidth;
    el.classList.add(type);
    setTimeout(() => el.classList.remove(type), 1600);
  }
  $effect(() => {
    const g = gesture$;
    if (!g) return;
    animateFig(g.id, g.type);
    // Quiet heads-up when someone else contributes (the figure also nods/writes).
    if (g.id !== identity.id) toastMsg(`${nameOf(g.id)} ${g.type === 'nod' ? 'reacted' : 'added a note'}`);
  });
  $effect(() => {
    if (reduceMotion) return;
    const iv = setInterval(() => {
      if (document.hidden) return;
      const all = document.querySelectorAll('.fig');
      const el = all[Math.floor(Math.random() * all.length)];
      if (!el) return;
      el.classList.add('blink');
      setTimeout(() => el.classList.remove('blink'), 140);
    }, 1700);
    return () => clearInterval(iv);
  });

  async function run(cmd) {
    try { await actions.command(cmd); } catch (e) { err = e.message; }
  }
  async function react(note, r) {
    const was = note.reactions[r].includes(identity.id);
    await run({ type: 'reaction', topicId: topic.id, noteId: note.id, reaction: r });
    animateFig(identity.id, 'nod');
    if (!was) {
      const n = Math.random();
      lastPop = { id: note.id, r, n };
      setTimeout(() => { if (lastPop && lastPop.n === n) lastPop = null; }, 450);
    }
  }
  const openDetail = (id) => { err = ''; suggestErr = ''; suggested = null; detailId = id; };
  async function reply(form) {
    const body = String(new FormData(form).get('body') || '').trim();
    if (!body) return;
    try { await actions.command({ type: 'reply', topicId: topic.id, noteId: detailId, body }); animateFig(identity.id, 'write'); form.reset(); } catch (e) { err = e.message; }
  }
  function openComposer(kind, questionId) {
    err = ''; imageData = ''; imageErr = ''; drawThick = false; drawColor = '#293d35';
    composerBody = ''; suggestErr = ''; suggested = null;
    draftHl = []; draftSel = null; prevBody = ''; draftBubble = null;
    composer = { kind, questionId: questionId || null };
  }
  function setKind(k) { imageErr = ''; composer = { ...composer, kind: k, ...(['question', 'prayer'].includes(k) ? { questionId: null } : {}) }; }
  function canvasAction(node) {
    const tool = createDrawing(node);
    tool.setColor(drawColor);
    tool.setWidth(drawThick ? 5 : 2.5);
    drawTool = tool;
    return { destroy() { tool.destroy(); if (drawTool === tool) drawTool = null; } };
  }
  async function pickImage(e) {
    imageErr = '';
    try { imageData = await resizeImage(e.target.files[0]); } catch (ex) { imageData = ''; imageErr = ex.message; }
  }
  async function postComposer(e) {
    e.preventDefault();
    const kind = composer.kind;
    const body = composerBody;
    if (kind === 'image' && !imageData) { imageErr = 'Choose a photo first.'; return; }
    try {
      const fields = { type: 'add-note', topicId: topic.id, kind, body, ...(composer.questionId && kind !== 'question' ? { questionId: composer.questionId } : {}) };
      if (kind === 'sketch') fields.drawing = drawTool?.strokes || [];
      if (kind === 'image') fields.image = imageData;
      // Carry the draft's highlights onto the note we're about to create.
      const saveHl = draftHl.length && ['thought', 'question', 'prayer'].includes(kind) ? [...draftHl] : null;
      const beforeIds = saveHl ? new Set(((get(stateStore)?.topics || []).find((t) => t.id === topic.id)?.notes || []).map((x) => x.id)) : null;
      await actions.command(fields);
      if (saveHl) {
        const created = ((get(stateStore)?.topics || []).find((t) => t.id === topic.id)?.notes || []).find((x) => !beforeIds.has(x.id) && x.authorId === identity.id);
        if (created) { noteHl = { ...noteHl, [created.id]: saveHl }; try { storage.set('chapter.notehl.' + room, noteHl); } catch (e) {} }
      }
      animateFig(identity.id, 'write');
      composer = null;
      if (kind !== 'question') mode = 'notes';
    } catch (ex) { err = ex.message; }
  }
  async function del(note) { await run({ type: 'delete-note', topicId: topic.id, noteId: note.id }); detailId = null; }
  function toastMsg(m) { toast = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast = ''), 2400); }
  async function saveIdea(note) {
    try { await actions.command({ type: 'save-theme', topicId: topic.id, noteId: note.id, title: (textOf(note) || 'A sketch to revisit').slice(0, 160) }); toastMsg('Saved to topic ideas in Plan'); }
    catch (e) { err = e.message; }
  }
  async function copyNote(note) { try { await navigator.clipboard.writeText(textOf(note) || ''); toastMsg('Copied'); } catch {} }
  async function openHistory(note) {
    try { const { versions } = await actions.memberRequest('history', { topicId: topic.id, noteId: note.id }); history = { note, versions }; }
    catch (e) { err = e.message; }
  }
  function openProfile() { err = ''; profilePersona = member(identity.id)?.persona || identity.persona || 'lewis'; profileTag = member(identity.id)?.tag || ''; menu = false; profile = true; }
  async function saveProfile(form) {
    const name = String(new FormData(form).get('name') || '').trim();
    if (!name) return;
    try {
      await actions.command({ type: 'profile', name, persona: profilePersona, tag: profileTag || null });
      Object.assign(identity, { name, persona: profilePersona });
      storage.set('chapter.identity', identity);
      profile = false;
    } catch (e) { err = e.message; }
  }
  async function addScanned(qs) {
    try {
      for (const q of qs) await actions.command({ type: 'add-note', topicId: topic.id, kind: 'question', body: q });
      scanning = false;
      mode = 'now';
      qIndex = 0;
      toastMsg(`Added ${qs.length} question${qs.length === 1 ? '' : 's'} to this gathering`);
    } catch (e) { err = e.message; }
  }
  async function suggestVerses(text, key) {
    const q = (text || '').trim();
    if (q.length < 5) { suggestErr = 'Write a little more first.'; suggested = { forId: key, refs: [] }; return; }
    suggestErr = '';
    suggesting = true;
    suggested = null;
    try {
      const res = await fetch('/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not suggest verses.');
      const refs = findReferences(data.text || '').slice(0, 6);
      // Keep only references that actually resolve to real passages (filters any hallucinations).
      const checked = await Promise.all(refs.map((r) => loadPassage(r).then(() => r).catch(() => null)));
      const valid = checked.filter(Boolean).slice(0, 4);
      suggested = { forId: key, refs: valid };
      if (!valid.length) suggestErr = 'No clear verses found — try rephrasing.';
    } catch (e) {
      suggestErr = e.message;
    } finally {
      suggesting = false;
    }
  }
  async function addSuggested(r) {
    try {
      await actions.command({ type: 'add-note', topicId: topic.id, kind: 'thought', body: label(r), questionId: detail?.id });
      toastMsg(`Added ${label(r)}`);
    } catch (e) { suggestErr = e.message; }
  }
  // In the composer, a suggested verse is dropped into the draft the host is writing.
  function insertSuggested(r) { composerBody = (composerBody.trim() ? composerBody.trim() + ' ' : '') + label(r); }
  async function saveRename(form) {
    const name = String(new FormData(form).get('name') || '').trim();
    if (!name) return;
    try { await actions.command({ type: 'rename-circle', name }); rename = false; } catch (e) { err = e.message; }
  }
  async function saveEdit(form) {
    try { await actions.command({ type: 'edit-note', topicId: topic.id, noteId: editing.id, revision: editing.revision, body: new FormData(form).get('body') }); editing = null; }
    catch (e) { err = e.message; }
  }
  function applyVersion(v) {
    setPreferredVersion(v);
    storage.set('chapter.bible', v);
    bibleVersion = v;
    versionSheet = false;
    for (const el of document.querySelectorAll('.verse[data-loaded]')) {
      el.removeAttribute('data-loaded');
      const t = el.querySelector('.verse-text');
      if (t) t.textContent = '…';
    }
    hydrateVerses(document);
  }
  function exportNotebook() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...n, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `chapter-${room}-${localDay()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    menu = false;
  }
  async function newCircle() {
    menu = false;
    try {
      const id = (crypto.randomUUID?.() || String(Date.now())).replaceAll('-', '');
      const res = await fetch('/api/rooms/' + id, { method: 'PUT' });
      if (!res.ok) throw new Error((await res.json()).error || 'Could not create circle.');
      location.href = location.pathname + '?room=' + id;
    } catch (e) { toastMsg(e.message); }
  }
  const qr = (text) => renderSVG(text, { blackColor: '#293d35', whiteColor: '#fffdf7', border: 2 });
  async function copyLink() { try { await navigator.clipboard.writeText(shareLink); } catch {} }
  function passageHtml(key, v) {
    const chips = Object.entries(VERSIONS)
      .map(([id, x]) => `<button class="chip" data-action="passage-version" data-ref="${key}" data-version="${id}" aria-pressed="${id === v}">${x.short}</button>`)
      .join('');
    return `<div class="version-chips">${chips}</div><figure class="verse" data-ref="${key}"><blockquote class="verse-text">…</blockquote><figcaption>${VERSIONS[v].name} · public domain</figcaption></figure>`;
  }
</script>

{#snippet reaction(note, r, labelled = false)}
  {@const count = note.reactions[r].length}
  {@const active = note.reactions[r].includes(identity.id)}
  <button class="reaction r-{r}" class:pop={lastPop && lastPop.id === note.id && lastPop.r === r} aria-pressed={active} title={reactionNames[r]} aria-label={reactionNames[r]} onclick={(e) => { e.stopPropagation(); react(note, r); }}>
    {@html icon(r)}{#if count}<span>{count}</span>{/if}{#if labelled}<span class="rl">{reactionNames[r]}</span>{/if}
  </button>
{/snippet}

{#snippet figurePicker(selected, pick)}
  <div class="figure-picker" role="radiogroup" aria-label="Figure">
    {#each PERSONAS as p}
      <button type="button" class="figure-option" role="radio" aria-checked={p === selected} onclick={() => pick(p)}>
        {@html figureSvg(p)}<span>{PERSONA_NAMES[p].split(' ').at(-1)}</span>
      </button>
    {/each}
  </div>
{/snippet}

{#snippet memberBadge(id)}
  {@const mt = member(id)?.tag}
  {#if mt}<span class="mtag mtag-{mt}">{mt === 'speaker' ? 'Speaker' : 'Guest'}</span>{/if}
{/snippet}

{#snippet noteCard(note, ghost = false)}
  {@const q = note.questionId && visible.find((x) => x.id === note.questionId)}
  <article class="note" class:prayer={note.kind === 'prayer'} class:lifted={!ghost && drag?.id === note.id} class:ghost data-note={note.id} role="button" tabindex="0"
    onpointerdown={ghost ? undefined : (e) => cardDown(e, note.id)}
    onclick={ghost ? undefined : () => { if (!justDragged) openDetail(note.id); }}
    onkeydown={ghost ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(note.id); } }}>
    <div class="note-head">
      {@html avatarSvg(member(note.authorId)?.persona || 'lewis', 30)}
      <b>{nameOf(note.authorId)}</b>{@render memberBadge(note.authorId)}<time>{time(note.createdAt)}</time>
    </div>
    {#if note.kind === 'prayer'}<span class="prayer-tag">{@html icon('pray')}Prayer</span>{/if}
    {#if q}<button class="answering" onclick={(e) => { e.stopPropagation(); mode = 'now'; qIndex = questions.findIndex((x) => x.id === q.id); }}>{@html icon('question')}<span>{trunc(q.body, 60)}</span></button>{/if}
    {#if note.drawing}<div class="note-sketch">{@html drawingSvg(note.drawing, note.sketchLabels)}</div>{/if}
    {#if note.image}<img class="note-img" src={note.image} alt={note.body || 'Photo'} />{/if}
    {#if textOf(note)}<p class="note-body">{@html richTextMarked(textOf(note), noteHighlights(note.id))}</p>{/if}
    {@html versesHtml(textOf(note), { max: 3 })}
    <div class="note-foot">
      {@render reaction(note, 'heart')}{@render reaction(note, 'light')}
      <button class="reply-link" onclick={(e) => { e.stopPropagation(); openDetail(note.id); }}>{@html icon('reply')}{#if note.replies?.length}{note.replies.length}{:else}Reply{/if}</button>
    </div>
  </article>
{/snippet}

{#if !n}
  <div class="loading">Opening the notebook<span>One moment…</span></div>
{:else if view === 'plan'}
  <Plan {stateStore} {actions} onBack={() => (view = 'room')} onOpen={(id) => { selectedTopicId = id; mode = 'now'; view = 'room'; }} />
{:else if view === 'world'}
  <World circleName={n.name} onBack={() => (view = 'room')} />
{:else if view === 'present'}
  <Present circleName={n.name} topicTitle={topic.title} {current} {qIndex} qCount={questions.length} {members} {nameOf} shareLink={shareLink} onExit={() => (view = 'room')} onPrev={() => (qIndex = Math.max(0, qIndex - 1))} onNext={() => (qIndex = Math.min(questions.length - 1, qIndex + 1))} />
{:else}
  <div class="app" class:wide>
    <header class="topbar" class:wide>
      <button class="title-btn" onclick={() => (menu = true)}>
        <span class="title-line"><span class="t-title">{topic.title}</span>{@html icon('down')}</span>
        <span class="t-sub">{n.name} · {relativeDay(dayOf(topic))}</span>
      </button>
      <nav class="room-nav" aria-label="Room">
        <button onclick={() => (view = 'present')}>{@html icon('present')}Present</button>
        <button onclick={() => (view = 'plan')}>{@html icon('calendar')}Plan</button>
        <button onclick={() => (view = 'world')}>{@html icon('map')}Map</button>
      </nav>
      <div class="top-actions">
        {#if !online}<span class="offline">Offline</span>{/if}
        <button class="icon-btn invite" aria-label="Invite people" onclick={() => (invite = true)}>{@html icon('invite')}</button>
      </div>
    </header>

    <main class="room" class:wide>
      {#if wide}
        <aside class="topic-side" class:collapsed={!sideOpen} aria-label="Gatherings">
          {#if sideOpen}
            <div class="side-head">
              <button class="side-toggle" aria-label="Collapse gatherings" aria-expanded="true" title="Collapse" onclick={() => (sideOpen = false)}>{@html icon('panel')}</button>
              <span class="side-h">Gatherings</span>
            </div>
            {#each sideTopics as t (t.id)}
              <button class="side-topic" class:on={t.id === topic.id} onclick={() => { selectedTopicId = t.id; mode = 'now'; qIndex = 0; }}>
                {@html icon(t.id === topic.id ? 'heart' : 'note')}<span class="side-body"><span class="side-title">{t.title}</span><span class="side-date">{relativeDay(dayOf(t))}</span></span>
              </button>
            {/each}
          {:else}
            <button class="side-toggle rail" aria-label="Show gatherings" aria-expanded="false" title="Gatherings" onclick={() => (sideOpen = true)}>{@html icon('panel')}</button>
          {/if}
        </aside>
      {/if}
      <div class="paper">
        <div class="council">
          <svg class="heart-float" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="#c27a7e" stroke="#2f2a26" stroke-width="1.6"></path></svg>
          <div class="figs">
            {#each members.slice(0, 10) as m, i (m.id)}
              <button class="fig" data-member={m.id} class:rowed={members.length > 7} class:selected={selectedMember === m.id} style="--i:{i}" title="{nameOf(m.id)}’s notes" aria-label="{nameOf(m.id)}’s notes" onclick={() => (selectedMember = selectedMember === m.id ? null : m.id)}>{@html figureSvg(m.persona)}</button>
            {/each}
          </div>
          <div class="table-bar">
            <div class="bar-top"></div>
            <div class="bar-front"></div>
            <svg class="t-item t-cup" width="18" height="22" viewBox="0 0 18 22" aria-hidden="true"><path d="M2 6h11v11a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z" fill="#8a4145" stroke="#2f2a26" stroke-width="1.2"></path><path d="M13 9h1.5a2.5 2.5 0 0 1 0 5H13" fill="none" stroke="#2f2a26" stroke-width="1.2"></path><ellipse cx="7.5" cy="6" rx="5.5" ry="1.6" fill="#5a3a26" stroke="#2f2a26" stroke-width="1"></ellipse><path class="steam" d="M6 3q-2-2 0-4M9 3q2-2 0-4" fill="none" stroke="#fffdf7" stroke-width="1.4" stroke-linecap="round"></path></svg>
            <svg class="t-item t-candle" width="16" height="30" viewBox="0 0 16 30" aria-hidden="true"><circle class="glow" cx="8" cy="6" r="9" fill="#ffd98a" opacity=".3"></circle><ellipse cx="8" cy="28" rx="7" ry="2.2" fill="#c9a24a" stroke="#2f2a26" stroke-width="1"></ellipse><path d="M5 12h6v16H5z" fill="#f8f0dd" stroke="#2f2a26" stroke-width="1"></path><path class="flame" d="M8 4q4 4 0 8q-4-4 0-8z" fill="#ffc94a" stroke="#d2862a" stroke-width=".8"></path></svg>
            <svg class="t-item t-book" width="30" height="12" viewBox="0 0 30 12" aria-hidden="true"><path d="M15 3Q8 0 1 2v9q7-2 14 1zM15 3q7-3 14-1v9q-7-2-14 1z" fill="#fffdf7" stroke="#2f2a26" stroke-width="1.1"></path><path d="M15 3v9" fill="none" stroke="#2f2a26" stroke-width="1"></path></svg>
            <div class="bar-names">
              {#if members.length <= 7}
                {#each members.slice(0, 7) as m (m.id)}<span class:me={m.id === identity.id}>{nameOf(m.id)}</span>{/each}
              {:else}
                <span class="crowd">{extraNames.slice(0, 2).join(', ')} and {members.length - 2} others</span>
              {/if}
            </div>
          </div>
        </div>


        {#if selectedMember}
          <div class="filter-banner"><span>Showing {nameOf(selectedMember)}’s notes</span><button class="chip" onclick={() => (selectedMember = null)}>{@html icon('close')}Everyone</button></div>
        {/if}
        <div class="segment" role="tablist">
          <button role="tab" aria-selected={mode === 'now'} onclick={() => (mode = 'now')}>{@html icon('clock')}Now</button>
          <button role="tab" aria-selected={mode === 'notes'} onclick={() => (mode = 'notes')}>{@html icon('note')}Notes{#if notes.length} · {notes.length}{/if}</button>
        </div>

        <div class="scroll" class:wide bind:this={scrollEl}>
          {#if mode === 'now' || wide}
            {#if current}
              {#key current.id}
              <section class="now-card" role="button" tabindex="0" in:fly={{ y: 12, duration: reduceMotion ? 0 : 240 }} onclick={() => openDetail(current.id)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(current.id); } }}>
                <div class="now-head">
                  <span class="now-kicker">{@html icon('question')}Question {qIndex + 1} of {questions.length}</span>
                  {#if questions.length > 1}<span class="now-dots" aria-hidden="true">{#each questions as _, i}<i class:on={i === qIndex}></i>{/each}</span>{/if}
                </div>
                <h2 class="now-q">{current.body}</h2>
                <p class="now-asked">Asked by {nameOf(current.authorId)}{#if answers.get(current.id)} · {answers.get(current.id)} {answers.get(current.id) === 1 ? 'note answers' : 'notes answer'} this{/if}</p>
                <div class="now-foot">
                  <div class="reactions">{@render reaction(current, 'heart')}{@render reaction(current, 'light')}{@render reaction(current, 'question')}</div>
                  <div class="now-nav">
                    <button class="nav-btn" aria-label="Previous question" disabled={qIndex === 0} onclick={(e) => { e.stopPropagation(); qIndex -= 1; }}>{@html icon('left')}</button>
                    <button class="nav-btn" aria-label="Next question" disabled={qIndex >= questions.length - 1} onclick={(e) => { e.stopPropagation(); qIndex += 1; }}>{@html icon('right')}</button>
                  </div>
                </div>
              </section>
              {/key}
            {:else}
              <div class="now-empty">
                <p>No questions yet — start with tonight’s sheet.</p>
                <button class="btn primary" onclick={() => (scanning = true)}>{@html icon('image')}Scan a sheet</button>
                <button class="text-btn" onclick={() => openComposer('question', null)}>{@html icon('plus')}Write one by hand</button>
              </div>
            {/if}
          {/if}
          {#if mode === 'notes' || wide}
            {#if wide}<div class="notes-head"><span class="notes-h">{@html icon('note')}Notes{#if notes.length} · {notes.length}{/if}</span><button class="btn ghost sm" onclick={() => openComposer('thought', current ? current.id : null)}>{@html icon('plus')}Add a note</button></div>{/if}
            {#if notes.length}
            <div class="note-board" class:dragging={drag} style="--cols:{boardCols}">
              {#each boardView as col, ci}
                <div class="note-col" class:drop-target={drag && ci === dropCol} data-col={ci}>
                  {#each col as item (item.ph ? 'ph' : item.note.id)}
                    {#if item.ph}
                      <div class="note-ph" style="height:{drag.h}px"></div>
                    {:else}
                      {@render noteCard(item.note)}
                    {/if}
                  {/each}
                </div>
              {/each}
            </div>
            {:else}
            <div class="empty">No notes yet. Mention a verse like <b>John 3:16</b> and its text appears with your note.</div>
            {/if}
          {/if}
        </div>

        <button class="jot" onclick={() => openComposer('thought', mode === 'now' && current ? current.id : null)}>{@html icon('plus')}Jot a note</button>
      </div>
    </main>
  </div>
{/if}

<!-- Highlight toolbar: appears over a text selection inside an opened note -->
{#if hlSel}
  <div class="hl-bar" style="left:{hlSel.x}px; top:{hlSel.y}px" role="toolbar" aria-label="Highlight colour">
    {#each HL_COLORS as c}
      <button type="button" class="hl-dot hc-{c}" aria-label="Highlight {c}" onpointerdown={(e) => { e.preventDefault(); applyHlColor(c); }}></button>
    {/each}
    <button type="button" class="hl-dot hl-clear" aria-label="Remove highlight" onpointerdown={(e) => { e.preventDefault(); applyHlColor(''); }}>{@html icon('close')}</button>
  </div>
{/if}

<!-- Verse preview: hover (desktop) / long-press or right-click (touch) -->
{#if preview}
  <VersePopover
    keyStr={preview.key}
    anchor={preview}
    version={previewVersion}
    highlight={highlights[hlKey(preview.key)] || ''}
    onVersion={(v) => (previewVersion = v)}
    onHighlight={(c) => setHighlight(preview.key, c)}
    onReadFull={() => { passage = { key: preview.key, version: previewVersion }; preview = null; }}
    onEnter={() => { previewOver = true; clearTimeout(previewTimer); }}
    onLeave={() => { previewOver = false; closePreviewSoon(); }}
    onClose={() => (preview = null)}
  />
{/if}

<!-- The lifted note card, following the pointer (positioned straight from the DOM) -->
{#if drag}
  {@const gnote = notes.find((x) => x.id === drag.id)}
  {#if gnote}<div class="note-ghost" bind:this={ghostEl} style="width:{drag.w}px; transform: translate3d({drag.x0 - drag.gx}px, {drag.y0 - drag.gy}px, 0)">{@render noteCard(gnote, true)}</div>{/if}
{/if}

<!-- Note / question detail -->
{#if detail}
  {@const own = detail.authorId === identity.id}
  {@const likers = detail.reactions.heart.map(nameOf)}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) detailId = null; }}>
    <div class="sheet tall" role="dialog" aria-label={detail.kind === 'question' ? 'Question' : 'Note'}>
      <div class="detail-head">
        {@html avatarSvg(member(detail.authorId)?.persona || 'lewis', 34)}
        <div><b>{nameOf(detail.authorId)}</b>{@render memberBadge(detail.authorId)}<span class="sub">{relativeDay(dayOf(topic))} · {time(detail.createdAt)}{#if detail.editedAt} · edited{/if}</span></div>
        <button class="icon-btn" aria-label="Close" onclick={() => (detailId = null)}>{@html icon('close')}</button>
      </div>
      {#if detail.drawing}<div class="note-sketch">{@html drawingSvg(detail.drawing, detail.sketchLabels)}</div>{/if}
      {#if detail.image}<img class="note-img" src={detail.image} alt={detail.body || 'Photo'} />{/if}
      {#if detail.kind === 'prayer'}<span class="prayer-tag">{@html icon('pray')}Prayer</span>{/if}
      {#if textOf(detail)}<p class="detail-text" class:q={detail.kind === 'question'} data-hlbody={detail.id}>{@html richTextMarked(textOf(detail), noteHighlights(detail.id))}</p>{/if}
      {@html versesHtml(textOf(detail), { max: 6, compact: false })}
      {#if safeUrl(detail.url)}<a class="detail-link" href={safeUrl(detail.url)} target="_blank" rel="noopener noreferrer">{@html icon('link')}Open link</a>{/if}
      <div class="detail-reactions">{@render reaction(detail, 'heart', true)}{@render reaction(detail, 'light', true)}{@render reaction(detail, 'question', true)}</div>
      {#if likers.length}<p class="likers">Liked by {likers.join(', ')}</p>{/if}
      <div class="detail-tools">
        {#if detail.kind === 'question'}<button class="text-btn" onclick={() => { const qid = detail.id; detailId = null; openComposer('thought', qid); }}>{@html icon('note')}Answer this</button>
        <button class="text-btn" onclick={() => suggestVerses(textOf(detail), detail.id)}>{@html icon('book')}Suggest verses</button>{/if}
        <button class="text-btn" onclick={() => saveIdea(detail)}>{@html icon('idea')}Save as topic idea</button>
        <button class="text-btn" onclick={() => copyNote(detail)}>{@html icon('copy')}Copy text</button>
        {#if own}<button class="text-btn" onclick={() => { editing = detail; detailId = null; }}>{@html icon('edit')}Edit</button>
        <button class="text-btn" onclick={() => openHistory(detail)}>{@html icon('clock')}Edit history</button>
        <button class="text-btn danger" onclick={() => del(detail)}>{@html icon('trash')}Delete</button>{/if}
      </div>

      {#if detail.kind === 'question' && (suggesting || suggestErr || (suggested && suggested.forId === detail.id))}
        <div class="suggest-box">
          <span class="suggest-h">{@html icon('book')}Suggested verses</span>
          {#if suggesting}<p class="suggest-loading">Finding verses that speak to this…</p>{/if}
          {#if suggestErr}<p class="err">{suggestErr}</p>{/if}
          {#if suggested && suggested.forId === detail.id}
            {#each suggested.refs as r (refKey(r))}
              <div class="suggest-row">
                <button class="chip" data-action="open-verse" data-ref={refKey(r)}>{@html icon('book')}{label(r)}</button>
                <button class="text-btn" onclick={() => addSuggested(r)}>{@html icon('plus')}Add</button>
              </div>
            {/each}
          {/if}
        </div>
      {/if}

      {#if detail.kind === 'question' && detailAnswers.length}
        <section class="thread"><h3>Answers · {detailAnswers.length}</h3>
          {#each detailAnswers as a (a.id)}
            <button class="answer-row" onclick={() => openDetail(a.id)}>{@html avatarSvg(member(a.authorId)?.persona || 'lewis', 24)}<span><b>{nameOf(a.authorId)}</b> {trunc(textOf(a) || 'Sketch', 80)}</span></button>
          {/each}
        </section>
      {/if}

      <section class="thread"><h3>Replies{#if detail.replies?.length} · {detail.replies.length}{/if}</h3>
        {#each detail.replies || [] as r (r.id)}
          <div class="reply">{@html avatarSvg(member(r.authorId)?.persona || 'lewis', 24)}<div><div class="reply-author">{nameOf(r.authorId)} <time>{time(r.createdAt)}</time></div><p>{@html richText(r.body)}</p>{@html versesHtml(r.body, { max: 2 })}</div></div>
        {:else}
          <p class="muted">No replies yet.</p>
        {/each}
        <form class="reply-form" onsubmit={(e) => { e.preventDefault(); reply(e.currentTarget); }}>
          <textarea name="body" required maxlength="2000" placeholder="Reply…" rows="1"></textarea>
          <button class="send" type="submit" aria-label="Send reply">{@html icon('send')}</button>
        </form>
        <p class="err">{err}</p>
      </section>
    </div>
  </div>
{/if}

<!-- Compose -->
{#if composer}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) composer = null; }}>
    <div class="sheet tall" role="dialog" aria-label="New note">
      <h2>{composer.kind === 'question' ? 'New question' : composer.kind === 'sketch' ? 'New sketch' : composer.kind === 'image' ? 'New photo' : composer.kind === 'prayer' ? 'New prayer' : 'New note'}</h2>
      <div class="kind-toggle wide">
        <button aria-pressed={composer.kind === 'thought'} onclick={() => setKind('thought')}>Note</button>
        <button aria-pressed={composer.kind === 'question'} onclick={() => setKind('question')}>Question</button>
        <button aria-pressed={composer.kind === 'prayer'} onclick={() => setKind('prayer')}>Prayer</button>
        <button aria-pressed={composer.kind === 'sketch'} onclick={() => setKind('sketch')}>Sketch</button>
        <button aria-pressed={composer.kind === 'image'} onclick={() => setKind('image')}>Photo</button>
      </div>
      {#if composer.questionId && composer.kind !== 'question'}{@const q = visible.find((x) => x.id === composer.questionId)}{#if q}<div class="answering static">{@html icon('question')}<span>Answering: {trunc(q.body, 60)}</span></div>{/if}{/if}
      <form onsubmit={postComposer}>
        {#if composer.kind === 'sketch'}
          <div class="canvas-wrap"><canvas class="draw-canvas" aria-label="Drawing area" use:canvasAction></canvas><span class="draw-hint">Draw here</span></div>
          <div class="draw-tools">
            {#each sketchColors as [c, labl]}<button type="button" class="color-choice" style:--color={c} aria-label={labl} aria-pressed={drawColor === c} onclick={() => { drawColor = c; drawTool?.setColor(c); }}></button>{/each}
            <button type="button" class="chip" aria-pressed={drawThick} onclick={() => { drawThick = !drawThick; drawTool?.setWidth(drawThick ? 5 : 2.5); }}>Thick</button>
            <span class="spacer"></span>
            <button type="button" class="icon-btn sm" aria-label="Undo" onclick={() => drawTool?.undo()}>{@html icon('undo')}</button>
            <button type="button" class="icon-btn sm" aria-label="Clear" onclick={() => drawTool?.clear()}>{@html icon('trash')}</button>
          </div>
        {/if}
        {#if composer.kind === 'image'}
          <label class="image-upload">{@html icon('image')}<span>{imageData ? 'Change photo' : 'Choose a photo'}</span><input type="file" accept="image/png,image/jpeg,image/webp" onchange={pickImage} /></label>
          {#if imageData}<img class="upload-preview" alt="" src={imageData} />{/if}
          {#if imageErr}<p class="err">{imageErr}</p>{/if}
        {/if}
        {#if ['question', 'thought', 'prayer'].includes(composer.kind)}
          <div class="rt-toolbar" role="toolbar" aria-label="Highlight selected text">
            <span class="rt-tb-label">Highlight{#if !draftSel} <em>— select text</em>{/if}</span>
            {#each HL_COLORS as c}
              <button type="button" class="hl-dot hc-{c}" aria-label="Highlight {c}" disabled={!draftSel} onmousedown={(e) => e.preventDefault()} onclick={() => applyDraft(c)}></button>
            {/each}
            <button type="button" class="hl-dot hl-clear" aria-label="Clear highlight" disabled={!draftSel && !draftHl.length} onmousedown={(e) => e.preventDefault()} onclick={() => (draftSel ? applyDraft(null) : (draftHl = []))}>{@html icon('close')}</button>
          </div>
          <div class="rt-field">
            <div class="rt-backdrop" bind:this={backdropEl} aria-hidden="true">{@html overlayHtml}</div>
            <textarea class="rt-input" name="body" bind:this={taEl} bind:value={composerBody} oninput={draftInput} onselect={onDraftCaret} onkeyup={onDraftCaret} onclick={onDraftCaret} onscroll={syncScroll} maxlength="4000" required placeholder={composer.kind === 'question' ? 'A question for the circle…' : composer.kind === 'prayer' ? 'A prayer to hold together…' : 'Share a thought… mention a verse like Romans 12:18'}></textarea>
          </div>
        {:else}
          <textarea name="body" bind:value={composerBody} maxlength="4000" placeholder="Add a caption (optional)"></textarea>
        {/if}
        {#if ['question', 'thought', 'prayer'].includes(composer.kind)}
          <div class="composer-suggest">
            <button type="button" class="text-btn" onclick={() => suggestVerses(composerBody, 'composer')} disabled={suggesting}>{@html icon('book')}{suggesting ? 'Finding verses…' : 'Suggest verses'}</button>
            {#if suggested && suggested.forId === 'composer'}
              {#each suggested.refs as r (refKey(r))}
                <button type="button" class="chip suggest-chip" onclick={() => insertSuggested(r)} title="Add to your draft">{@html icon('plus')}{label(r)}</button>
              {/each}
            {/if}
          </div>
          {#if suggestErr && suggested?.forId === 'composer'}<p class="err">{suggestErr}</p>{/if}
        {/if}
        <p class="err">{err}</p>
        <div class="sheet-actions">
          <button type="button" class="btn ghost" onclick={() => (composer = null)}>Cancel</button>
          <button type="submit" class="btn primary">{composer.kind === 'question' ? 'Ask' : 'Post'}</button>
        </div>
      </form>
    </div>
  </div>
  {#if draftBubble}
    <div class="rt-bubble" style="left:{draftBubble.left}px; top:{draftBubble.top}px">
      <b>{draftBubble.label}</b><span>{draftBubble.text}</span>
    </div>
  {/if}
{/if}

<!-- Edit -->
{#if editing}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) editing = null; }}>
    <div class="sheet" role="dialog" aria-label="Edit">
      <h2>Edit</h2>
      <form onsubmit={(e) => { e.preventDefault(); saveEdit(e.currentTarget); }}>
        <textarea name="body" maxlength="4000" required={['thought', 'question', 'prayer'].includes(editing.kind)}>{editing.body}</textarea>
        <p class="err">{err}</p>
        <div class="sheet-actions"><button type="button" class="btn ghost" onclick={() => (editing = null)}>Cancel</button><button type="submit" class="btn primary">Save</button></div>
      </form>
    </div>
  </div>
{/if}

<!-- Passage -->
{#if passage}
  {@const v = passage.version || parseKey(passage.key).version || bibleVersion}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) passage = null; }}>
    <div class="sheet" role="dialog" aria-label="Passage">
      <h2>{label(parseKey(passage.key))}</h2>
      {@html passageHtml(passage.key, v)}
    </div>
  </div>
{/if}

<!-- Scan a question sheet -->
{#if scanning}
  <Scan destination={topic ? `Adding to “${topic.title}”` : ''} onCancel={() => (scanning = false)} onConfirm={addScanned} />
{/if}

<!-- Circle menu -->
{#if menu}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) menu = false; }}>
    <div class="sheet" role="dialog" aria-label={n.name}>
      <div class="menu-head">
        <h2>{n.name}</h2>
        <p class="menu-sub">Your group of {members.length} {members.length === 1 ? 'person' : 'people'}. Each time you meet is a <b>gathering</b>, built around one <b>topic</b>.</p>
      </div>
      <div class="menu-list">
        <span class="menu-section">Gatherings</span>
        <button onclick={() => { menu = false; view = 'plan'; }}>{@html icon('calendar')}<span class="mi-body"><b>Plan</b><span>Schedule meetings · past topics</span></span></button>
        <button onclick={() => { menu = false; view = 'present'; }}>{@html icon('present')}<span class="mi-body"><b>Present</b><span>Put this gathering on a screen</span></span></button>
        <button onclick={() => { menu = false; view = 'world'; }}>{@html icon('map')}<span class="mi-body"><b>Map</b><span>Find circles around the world</span></span></button>
        <button onclick={() => { menu = false; scanning = true; }}>{@html icon('image')}<span class="mi-body"><b>Scan a sheet</b><span>Pull discussion points from a photo into this gathering</span></span></button>
        <span class="menu-section">This circle</span>
        <button onclick={() => { menu = false; people = true; }}>{@html icon('people')}People · {members.length}</button>
        <button onclick={openProfile}>{@html avatarSvg(member(identity.id)?.persona || 'lewis', 24)}Your name &amp; figure</button>
        <button onclick={() => { menu = false; rename = true; }}>{@html icon('edit')}Rename circle</button>
        <button onclick={() => { menu = false; versionSheet = true; }}>{@html icon('book')}Bible version · {VERSIONS[bibleVersion].short}</button>
        <button onclick={exportNotebook}>{@html icon('export')}Export notebook</button>
        <button onclick={newCircle}>{@html icon('plus')}Start a new circle</button>
      </div>
    </div>
  </div>
{/if}

<!-- Profile -->
{#if profile}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) profile = false; }}>
    <div class="sheet" role="dialog" aria-label="You">
      <h2>You</h2>
      <form onsubmit={(e) => { e.preventDefault(); saveProfile(e.currentTarget); }}>
        <div class="field-label">Name</div>
        <input name="name" required maxlength="30" value={member(identity.id)?.name && member(identity.id)?.name !== 'You' ? member(identity.id).name : ''} autocomplete="given-name" />
        <div class="field-label">Figure</div>
        {@render figurePicker(profilePersona, (p) => (profilePersona = p))}
        <div class="field-label">At the table <span class="opt">Optional</span></div>
        <div class="tag-pick" role="radiogroup" aria-label="How you join">
          <button type="button" role="radio" aria-checked={profileTag === ''} onclick={() => (profileTag = '')}>Member</button>
          <button type="button" role="radio" aria-checked={profileTag === 'guest'} onclick={() => (profileTag = 'guest')}>Guest</button>
          <button type="button" role="radio" aria-checked={profileTag === 'speaker'} onclick={() => (profileTag = 'speaker')}>Speaker</button>
        </div>
        <p class="err">{err}</p>
        <div class="sheet-actions"><button type="button" class="btn ghost" onclick={() => (profile = false)}>Cancel</button><button type="submit" class="btn primary">Save</button></div>
      </form>
    </div>
  </div>
{/if}

<!-- People -->
{#if people}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) people = false; }}>
    <div class="sheet tall" role="dialog" aria-label="People">
      <h2>People · {members.length}</h2>
      <div class="people">
        {#each members as m (m.id)}
          <div class="person">{@html avatarSvg(m.persona, 38)}<div><b>{nameOf(m.id)}</b>{@render memberBadge(m.id)}<span class="psub">{PERSONA_NAMES[m.persona]}{#if m.sample} · sample{/if}</span></div></div>
        {/each}
      </div>
      <div class="sheet-actions"><button class="btn ghost" onclick={() => { people = false; invite = true; }}>{@html icon('invite')}Invite</button></div>
    </div>
  </div>
{/if}

<!-- Bible version -->
{#if versionSheet}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) versionSheet = false; }}>
    <div class="sheet tall" role="dialog" aria-label="Bible version">
      <h2>Bible version</h2>
      <p class="intro">Verses show in this version, unless the writer named one (like “John 3:16 KJV”).</p>
      <div class="options">
        {#each Object.entries(VERSIONS) as [id, x]}
          <button class="option" aria-pressed={id === bibleVersion} onclick={() => applyVersion(id)}><b>{x.name}</b><span>{x.short} · {x.note}</span>{#if id === bibleVersion}{@html icon('check')}{/if}</button>
        {/each}
      </div>
      <p class="muted" style="margin-top:12px">All versions here are public domain.</p>
    </div>
  </div>
{/if}

<!-- Rename -->
{#if rename}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) rename = false; }}>
    <div class="sheet" role="dialog" aria-label="Rename circle">
      <h2>Rename circle</h2>
      <form onsubmit={(e) => { e.preventDefault(); saveRename(e.currentTarget); }}>
        <div class="field-label">Circle name</div>
        <input name="name" required maxlength="60" value={n.name} />
        <p class="err">{err}</p>
        <div class="sheet-actions"><button type="button" class="btn ghost" onclick={() => (rename = false)}>Cancel</button><button type="submit" class="btn primary">Save</button></div>
      </form>
    </div>
  </div>
{/if}

<!-- Invite -->
{#if invite}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) invite = false; }}>
    <div class="sheet" role="dialog" aria-label="Invite people">
      <h2>Invite people</h2>
      <p class="intro">Anyone with the link can read and join your circle.</p>
      <div class="qr">{@html qr(shareLink)}</div>
      <p class="qr-cap">Scan with a phone camera to join.</p>
      <div class="sheet-actions">
        {#if navigator.share}<button class="btn primary" onclick={() => navigator.share({ title: n.name, text: `Join ${n.name} on Chapter`, url: shareLink }).catch(() => {})}>{@html icon('invite')}Share link</button>{/if}
        <button class="btn ghost" onclick={copyLink}>{@html icon('copy')}Copy link</button>
      </div>
    </div>
  </div>
{/if}

<!-- Welcome: A (chair) or B (arch), chosen by the JOIN_FLOW flag -->
{#if n && !joined}
  <Join flow={joinFlow} circleName={n.name} {members} {identity} onJoin={actions.join} />
{/if}

<!-- Edit history -->
{#if history}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) history = null; }}>
    <div class="sheet tall" role="dialog" aria-label="Edit history">
      <h2>Edit history</h2>
      {#each history.versions as v, i}
        <article class="hist"><h3>Revision {v.revision}{#if i === 0} · current{/if}</h3><small>{new Date(v.at).toLocaleString()}</small><p class="note-body">{v.body || 'Empty caption'}</p></article>
      {/each}
    </div>
  </div>
{/if}

{#if toast}<div class="toast" role="status">{toast}</div>{/if}
