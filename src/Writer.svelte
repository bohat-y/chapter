<script>
  // The writing page. The "+" grows into it, the keyboard is already up, and there is
  // nothing to decide before the first word. Whatever you type is kept until you add it.
  import { flushSync, untrack } from 'svelte';
  import { taste, calm, briskly } from './taste.svelte.js';
  import { circle, storage, room } from './circle.svelte.js';
  import { uuid } from './session.js';
  import { icon } from './icons.js';
  import { richTextOverlay, trunc } from './content.js';
  import { findReferences, refKey, label } from './bible.js';
  import { createDrawing } from './drawing.js';
  import { resizeImage } from './image.js';
  import {
    COLORS,
    mark,
    pen,
    press,
    shiftMarks,
    loadMarks,
    saveMarks,
    suggestVerses,
    verseLine,
  } from './note-tools.js';

  // `about` is the question on the table; `questionId` is set while the note belongs to it.
  let {
    kind: startKind = 'thought',
    about = null,
    questionId: startQuestion = null,
    from = null,
    onclose,
    onadded,
  } = $props();

  const id = uuid(); // the note's own, so sending it again can't make two of it
  const topicId = untrack(() => circle.topic.id);
  const draftKey = `chapter.draft.${room}.${topicId}`;
  const draft = storage.get(draftKey, null);
  const resume = untrack(() => startKind) === 'thought' && draft?.body;

  let kind = $state(resume ? draft.kind : untrack(() => startKind));
  let questionId = $state(untrack(() => startQuestion));
  let body = $state(resume ? draft.body : '');
  let marks = $state(resume ? (draft.marks ?? []) : []);
  let selection = $state(null);
  let marker = $state(''); // the highlighter in your hand: a colour, 'none' to rub out, '' for none
  let stroke = $state(null); // where it is passing right now
  const painted = $derived(stroke ? mark(marks, stroke.start, stroke.end, marker === 'none' ? null : marker) : marks);
  let verse = $state(null); // { key, label, text }
  let busy = $state(false);
  let looking = $state(false); // for verses that speak to what you wrote
  let found = $state([]);
  let problem = $state('');
  let image = $state('');
  let strokes = $state(0);
  let color = $state('#293d35');
  let thick = $state(false);
  let dialog, area, backdrop, pad;
  let before = untrack(() => body);
  let posted = false;
  let touched = false;

  const KINDS = [
    ['thought', 'Note', 'note', 'What stood out to you?'],
    ['question', 'Question', 'question', 'What would you like to ask the group?'],
    ['prayer', 'Prayer', 'prayer', 'What can the group pray for?'],
    ['sketch', 'Sketch', 'sketch', 'Add a caption (optional)'],
    ['image', 'Photo', 'photo', 'Add a caption (optional)'],
  ];
  const INKS = [
    ['#293d35', 'Ink'],
    ['#8e4145', 'Red'],
    ['#8b9365', 'Olive'],
    ['#a58255', 'Brown'],
  ];
  const current = $derived(KINDS.find(([k]) => k === kind));
  const wordy = $derived(!['sketch', 'image'].includes(kind));
  const linkable = $derived(!['question', 'prayer'].includes(kind));
  const question = $derived(circle.questions.find((q) => q.id === about));
  const linked = $derived(linkable && !!question && questionId === about);
  const can = $derived(!busy && (kind === 'sketch' ? strokes > 0 : kind === 'image' ? !!image : !!body.trim()));

  function open(node) {
    dialog = node;
    node.showModal();
    // Focus inside the tap itself, or iPhones keep the keyboard shut.
    area?.focus({ preventScroll: true });
    area?.setSelectionRange(body.length, body.length);
  }
  function focusArea(node) {
    area = node;
    return { destroy: () => area === node && (area = null) };
  }
  $effect(() => {
    const keep = { kind, body, marks };
    if (['sketch', 'image'].includes(kind)) return;
    if (posted) return;
    if (keep.body.trim()) storage.set(draftKey, keep);
    else if (touched) storage.set(draftKey, null);
  });

  function typed() {
    touched = true;
    problem = '';
    marker = ''; // writing again
    marks = shiftMarks(marks, before, body);
    before = body;
    selection = null;
    scrolled();
    caret();
  }
  // Phones report a held or dragged selection only here.
  $effect(() => {
    let timer;
    const look = () => {
      clearTimeout(timer);
      // The colours stay a moment after use, or the tap would land on what replaces them.
      timer = setTimeout(
        () => document.activeElement === area && caret(),
        area?.selectionEnd > area?.selectionStart ? 60 : 400,
      );
    };
    document.addEventListener('selectionchange', look);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', look);
    };
  });
  const scrolled = () => backdrop && area && (backdrop.scrollTop = area.scrollTop);
  let lookup = 0;
  async function caret() {
    if (!area) return;
    const { selectionStart: a, selectionEnd: b } = area;
    selection = b > a ? { start: a, end: b } : null;
    const ref = !selection && findReferences(body).findLast((r) => a >= r.index && a <= r.index + r.length + 1);
    const key = ref ? refKey(ref) : null;
    if (key === (verse?.key ?? null)) return;
    const turn = ++lookup;
    if (!key) return (verse = null);
    try {
      const text = await verseLine(key);
      if (turn === lookup) verse = text ? { key, label: label(ref), text } : null;
    } catch {
      if (turn === lookup) verse = null;
    }
  }
  const paint = (where, c) => where && (marks = mark(marks, where.start, where.end, c === 'none' ? null : c));
  // A colour tapped with words selected marks those; otherwise it is the pen you pick up.
  function highlight(c) {
    if (!selection) return (marker = marker === c ? '' : c);
    paint(selection, c);
    area.focus({ preventScroll: true });
    area.setSelectionRange(selection.end, selection.end);
  }
  // Put the pen away and carry on typing.
  function write() {
    marker = '';
    area.focus({ preventScroll: true });
  }
  async function suggest() {
    looking = true;
    problem = '';
    found = [];
    try {
      found = await suggestVerses(body.trim());
      if (!found.length) problem = 'No clear verses for that. Try other words.';
    } catch (error) {
      problem = error.message;
    }
    looking = false;
  }
  // Goes after your words; the marks before it stay where they are.
  function insert(r) {
    body = `${body.trimEnd()} ${label(r)}`;
    found = found.filter((x) => x !== r);
    flushSync(); // the words must be in the field before the cursor can go after them
    area.focus({ preventScroll: true });
    area.setSelectionRange(body.length, body.length);
    typed();
    requestAnimationFrame(() => (area.scrollTop = area.scrollHeight));
  }
  // Enter carries a list on ("- ", "1. "); Enter on an empty line of it ends the list.
  // Whoever types the next "- " themselves out of habit gets one, not two.
  function lists(e) {
    if (area.selectionStart !== area.selectionEnd) return;
    const at = area.selectionStart;
    const start = body.lastIndexOf('\n', at - 1) + 1;
    if (e.inputType === 'insertText' && e.data === ' ') {
      const twice = body.slice(start, at).match(/^\s*([-•*]|\d{1,3}[.)]) +\1$/);
      if (!twice || !e.cancelable) return;
      e.preventDefault();
      area.setSelectionRange(at - twice[1].length, at);
      return document.execCommand('delete');
    }
    if (e.inputType !== 'insertLineBreak') return;
    const item = body.slice(start, at).match(/^(\s*)([-•*]|(\d{1,3})([.)]))( +)(.*)$/s);
    if (!item) return;
    e.preventDefault();
    if (!item[6].trim()) {
      area.setSelectionRange(start, at);
      return document.execCommand('delete');
    }
    document.execCommand('insertText', false, `\n${item[1]}${item[3] ? +item[3] + 1 + item[4] : item[2]}${item[5]}`);
  }
  function choose(k) {
    problem = '';
    found = [];
    marker = '';
    kind = k;
    requestAnimationFrame(() => area?.focus({ preventScroll: true }));
  }
  function drawing(node) {
    pad = createDrawing(node);
    pad.setColor(color);
    const count = () => (strokes = pad.strokes.length);
    node.addEventListener('pointerup', count);
    return { destroy: () => pad.destroy() };
  }
  async function pick(e) {
    problem = '';
    try {
      image = await resizeImage(e.target.files[0]);
    } catch (error) {
      problem = error.message;
    }
    e.target.value = '';
  }

  async function add(e) {
    e?.preventDefault();
    if (!can) return;
    busy = true;
    problem = '';
    try {
      const state = await circle.note({
        type: 'add-note',
        id,
        topicId,
        kind,
        body,
        ...(linked ? { questionId } : {}),
        ...(kind === 'sketch' ? { drawing: pad.strokes } : {}),
        ...(kind === 'image' ? { image } : {}),
      });
      const note = state?.topics.find((t) => t.id === topicId)?.notes.find((n) => n.id === id);
      if (marks.length) saveMarks({ ...loadMarks(), [id]: marks });
      posted = true;
      storage.set(draftKey, null);
      onadded?.(note, linkable && question ? !linked : null);
      dialog.close();
    } catch (error) {
      problem = error.message;
      busy = false;
    }
  }
  function closed() {
    setTimeout(onclose, calm() ? 0 : briskly(260));
  }
  const origin = $derived(from ? `--from-x: ${from.x}px; --from-y: ${from.y}px` : '');
</script>

<dialog class="writer" class:reveal={!!from} style={origin} use:open aria-labelledby="writer-title" onclose={closed}>
  <form class="writer-page" onsubmit={add}>
    <header class="writer-head">
      <button
        type="button"
        class="round"
        aria-label={body.trim() ? 'Close and keep this draft' : 'Close'}
        onclick={() => dialog.close()}
      >
        {@html icon('close')}
      </button>
      <h2 id="writer-title" class="sr">Write a {current[1].toLowerCase()}</h2>
      <!-- Pressing it must not take the keyboard away. -->
      {#if taste.suggest && wordy && body.trim().length > 4}<button
          type="button"
          class="writer-verses"
          aria-busy={looking}
          onmousedown={(e) => e.preventDefault()}
          onclick={() => looking || suggest()}
        >
          {@html icon('book')}{looking ? 'Looking…' : 'Suggest verses'}
        </button>{/if}
      <button type="submit" class="btn primary" disabled={!can}>{busy ? 'Adding…' : 'Add'}</button>
    </header>

    {#if linkable && question}
      <p class="writer-about">
        {#if linked}
          <span>On “{trunc(question.body, 84)}”</span>
          <button
            type="button"
            aria-label="Don’t link this to the question"
            onmousedown={(e) => e.preventDefault()}
            onclick={() => (questionId = null)}
          >
            {@html icon('close')}
          </button>
        {:else}
          <button
            type="button"
            class="writer-link"
            onmousedown={(e) => e.preventDefault()}
            onclick={() => (questionId = about)}
          >
            {@html icon('plus')}Link to “{trunc(question.body, 60)}”
          </button>
        {/if}
      </p>
    {/if}

    {#if kind === 'sketch'}
      <div class="pad">
        <canvas use:drawing aria-label="Drawing area"></canvas>
        <span class="draw-hint">Draw with your finger</span>
      </div>
      <div class="inks">
        {#each INKS as [hex, name]}
          <button
            type="button"
            class="ink"
            style="--ink-color: {hex}"
            aria-label={name}
            aria-pressed={color === hex}
            onclick={() => {
              color = hex;
              pad.setColor(hex);
            }}
          ></button>
        {/each}
        <button
          type="button"
          class="chip"
          aria-pressed={thick}
          onclick={() => {
            thick = !thick;
            pad.setWidth(thick ? 5 : 2.5);
          }}
        >
          Thick
        </button>
        <button
          type="button"
          class="round"
          aria-label="Undo the last line"
          disabled={!strokes}
          onclick={() => {
            pad.undo();
            strokes = pad.strokes.length;
          }}
        >
          {@html icon('undo')}
        </button>
      </div>
    {:else if kind === 'image'}
      <label class="photo-pick" class:has={!!image}>
        {#if image}<img src={image} alt="The one you chose" /><span>Choose another</span>{:else}{@html icon(
            'photo',
          )}<span>Take or choose a photo</span>{/if}
        <input type="file" accept="image/png,image/jpeg,image/webp" onchange={pick} />
      </label>
    {/if}

    <div class="field" class:small={!!image || kind === 'sketch' || kind === 'image'} class:marking={!!marker}>
      <div
        class="field-back"
        class:penning={!!marker}
        bind:this={backdrop}
        aria-hidden="true"
        use:pen={{
          on: !!marker,
          over: (s) => (stroke = s),
          done: (s) => {
            paint(s, marker);
            stroke = null;
          },
        }}
      >
        {@html richTextOverlay(body, painted)}
      </div>
      <!-- svelte-ignore a11y_autofocus -->
      <textarea
        use:focusArea
        autofocus
        bind:value={body}
        placeholder={current[3]}
        aria-label={current[3]}
        maxlength="4000"
        oninput={typed}
        onbeforeinput={lists}
        onscroll={scrolled}
        onselect={caret}
        onkeyup={caret}
        onpointerup={caret}
        onkeydown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && add(e)}></textarea>
    </div>

    <footer class="writer-foot">
      {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
      {#if wordy && found.length}
        <div class="found" role="group" aria-label="Suggested verses, tap to add one">
          {#each found as r (refKey(r))}<button
              type="button"
              class="chip"
              onmousedown={(e) => e.preventDefault()}
              onclick={() => insert(r)}
            >
              {@html icon('plus')}{label(r)}
            </button>{/each}
        </div>
      {/if}
      {#if verse && !selection && !marker}<p class="verse-line"><span><b>{verse.label}</b> {verse.text}</span></p>{/if}
      {#if body.trim()}
        <!-- What comes and goes is above or right of the colours, so they never move under a thumb. -->
        {#if selection || (marker && !marks.length)}<p class="marks-how">
            {selection ? 'Pick a colour. Only you see it.' : 'Slide over the words. Only you see it.'}
          </p>{/if}
        <div class="marks" class:on={!!(selection || marker)} role="group" aria-label="Highlighter">
          <b>Highlight</b>
          {#each marks.length || marker === 'none' ? [...COLORS, 'none'] : COLORS as c}<button
              type="button"
              class="dot dot-{c}"
              aria-label={c === 'none' ? 'Erase' : c}
              aria-pressed={!selection && marker === c}
              use:press={() => highlight(c)}
            >
              {#if c === 'none'}{@html icon('eraser')}{/if}
            </button>{/each}
          {#if marker && !selection}<button
              type="button"
              class="link"
              onmousedown={(e) => e.preventDefault()}
              onclick={write}
            >
              Done
            </button>{/if}
        </div>
      {/if}
      <div class="kinds" role="radiogroup" aria-label="What are you adding?">
        {#each KINDS as [k, name, glyph]}
          <button
            type="button"
            role="radio"
            aria-checked={kind === k}
            onpointerdown={(e) => e.preventDefault()}
            onclick={() => choose(k)}
          >
            {@html icon(glyph)}<span>{name}</span>
          </button>
        {/each}
      </div>
    </footer>
  </form>
</dialog>
