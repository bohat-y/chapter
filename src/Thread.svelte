<script>
  import { flushSync, tick, untrack } from 'svelte';
  // A note or question opened up: the whole text, what people said back, and what you can do with it.
  import { circle, identity } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { safeUrl } from '../shared/state.js';
  import { textOf, richText, richTextMarked, versesHtml, trunc } from './content.js';
  import { drawingSvg } from './drawing.js';
  import { time } from './calendar.js';
  import { refKey, label } from './bible.js';
  import {
    verses,
    suggestVerses,
    autogrow,
    selectionIn,
    watchSelection,
    pen,
    press,
    mark,
    COLORS,
  } from './note-tools.js';
  import Sheet from './Sheet.svelte';
  import Bust from './Bust.svelte';
  import Heart from './Heart.svelte';
  import More from './More.svelte';
  import NoteMenu from './NoteMenu.svelte';
  import { remove } from './note-actions.js';
  import { taste, calm } from './taste.svelte.js';

  let { id, replying = false, changing = false, marks = {}, onmarks, onanswer, onopen, onclose } = $props();
  const note = $derived(circle.live.find((n) => n.id === id));
  // Keep the last version on screen while the sheet slides away after a delete.
  let shown = $state.raw(null);
  $effect.pre(() => {
    if (note) shown = note;
  });
  const isQuestion = $derived(shown?.kind === 'question');
  const mine = $derived(shown && circle.mine(shown));
  const text = $derived(shown ? textOf(shown) : '');
  const about = $derived(shown?.questionId && circle.questions.find((q) => q.id === shown.questionId));
  const answers = $derived(isQuestion ? circle.notes.filter((n) => n.questionId === shown.id) : []);

  let sheet = $state.raw();
  let reply = $state('');
  let said = $state(); // the list of replies
  let editing = $state(untrack(() => changing));
  let edit = $state(untrack(() => (changing ? note?.body : '') ?? ''));
  let history = $state(null);
  let picking = $state(null); // selected words, ready to highlight
  let color = $state(''); // the highlighter in your hand: a colour, 'none' to rub out, '' for none
  let stroke = $state(null); // where it is passing right now
  const painted = $derived(stroke ? mark(marks[id], stroke.start, stroke.end, ink(color)) : marks[id]);
  let found = $state(null); // verses suggested for a question
  let busy = $state(false);

  async function send(e) {
    e.preventDefault();
    const words = reply.trim();
    if (!words) return;
    if (await circle.attempt(() => circle.here({ type: 'reply', noteId: id, body: words }))) {
      reply = '';
      await tick();
      said?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'instant' : 'smooth' });
    }
  }
  async function save(e) {
    e.preventDefault();
    if (edit.trim() === shown.body) return (editing = false);
    if (
      await circle.attempt(() => circle.here({ type: 'edit-note', noteId: id, revision: shown.revision, body: edit }))
    )
      editing = false;
  }
  const versions = () =>
    circle.attempt(async () => {
      history = (await circle.client.memberRequest('history', { topicId: circle.topic.id, noteId: id })).versions;
    });
  async function findVerses() {
    busy = true;
    await circle.attempt(async () => {
      found = await suggestVerses(text);
      if (!found.length) circle.say('No clear verses for that one.');
    });
    busy = false;
  }
  const useVerse = (r) =>
    circle.attempt(async () => {
      await circle.here({ type: 'add-note', kind: 'thought', body: label(r), questionId: id });
      found = found.filter((x) => x !== r);
    });
  const ink = (c) => (c === 'none' ? null : c);
  const paint = (where, c) => where && onmarks(id, mark(marks[id], where.start, where.end, ink(c)));
  // A colour tapped with words selected marks those; otherwise it is the pen you pick up.
  function choose(c) {
    if (!picking) return (color = c);
    paint(picking, c);
    getSelection()?.removeAllRanges(); // which puts the colours away, a moment later
  }
  $effect(() =>
    watchSelection(
      () => selectionIn('[data-marks]'),
      (s) => (picking = color ? null : s),
    ),
  );
  // Ready to type. Now while Edit is being tapped, or iPhones keep the keyboard shut; and once
  // more when the sheet has opened, which moves the focus to its title.
  const atTheEnd = (node) => {
    const ready = () => {
      if (!node.isConnected || document.activeElement === node) return;
      node.focus({ preventScroll: true });
      node.setSelectionRange(node.value.length, node.value.length);
    };
    ready();
    queueMicrotask(ready);
  };
  const focusReply = (node) => {
    if (replying) node.focus({ preventScroll: true });
  };
</script>

{#if shown}
  <Sheet
    bind:this={sheet}
    title={isQuestion ? `${circle.name(shown.authorId)} ${mine ? 'ask' : 'asks'}` : circle.name(shown.authorId)}
    {onclose}
  >
    {#snippet face()}<Bust
        look={circle.look(shown.authorId)}
        size={40}
        mood={circle.moods.get(shown.authorId)}
      />{/snippet}

    {#snippet actions()}
      <More label="More for this {isQuestion ? 'question' : 'note'}">
        <NoteMenu note={shown} onversions={versions} ongone={() => sheet.close()} />
      </More>
    {/snippet}

    {#if editing}
      <form class="edit" id="edit-note" onsubmit={save}>
        <textarea
          use:autogrow
          use:atTheEnd
          bind:value={edit}
          aria-label="Edit your {isQuestion ? 'question' : 'note'}"
          maxlength="4000"></textarea>
      </form>
    {:else}
      <div class="open-note" class:asks={isQuestion}>
        {#if about}<button type="button" class="link about" onclick={() => onopen(about)}>
            On “{trunc(about.body, 90)}”
          </button>{/if}
        {#if shown.drawing}<div class="note-sketch">{@html drawingSvg(shown.drawing, shown.sketchLabels)}</div>{/if}
        {#if shown.image}<img
            class="note-photo"
            src={shown.image}
            width={shown.imageSize?.[0]}
            height={shown.imageSize?.[1]}
            alt={shown.body || 'Photo'}
          />{:else if shown.photoGone}<p class="photo-gone">The photo was deleted</p>{/if}
        {#if text}<p
            class="note-text"
            class:longest={text.length > 200}
            class:penning={!!color}
            data-marks
            use:pen={{
              on: !!color,
              over: (s) => (stroke = s),
              done: (s) => {
                paint(s, color);
                stroke = null;
              },
            }}
          >
            {@html richTextMarked(text, painted)}
          </p>{/if}
        {#key text}<div use:verses>{@html versesHtml(text, { compact: false })}</div>{/key}
        {#if safeUrl(shown.url)}<a class="link" href={safeUrl(shown.url)} target="_blank" rel="noopener noreferrer">
            Open the link
          </a>{/if}
        <p class="stamp">
          {time(shown.createdAt)}{shown.editedAt ? ', edited' : ''}{shown.authorId.startsWith('past:')
            ? ', imported'
            : ''}
        </p>
      </div>
      {#if color || picking}
        <div class="marks floating" role="group" aria-label="Highlighter">
          <p>
            {picking
              ? 'Pick a colour'
              : color === 'none'
                ? 'Slide over words to clear them'
                : 'Slide over the words'}<small>Only you see your highlights</small>
          </p>
          {#each [...COLORS, 'none'] as c}<button
              type="button"
              class="dot dot-{c}"
              aria-label={c === 'none' ? 'Erase' : c}
              aria-pressed={!picking && color === c}
              use:press={() => choose(c)}
            >
              {#if c === 'none'}{@html icon('eraser')}{/if}
            </button>{/each}
          {#if color}<button type="button" class="btn small" onclick={() => (color = '')}>Done</button>{/if}
        </div>
      {:else if text || mine}
        <div class="tools own">
          {#if text}<button type="button" onclick={() => (color = 'gold')}>{@html icon('marker')}Highlight</button>{/if}
          {#if mine}
            <button
              type="button"
              onclick={() => {
                edit = shown.body;
                flushSync(() => (editing = true));
              }}
            >
              {@html icon('edit')}Edit
            </button>
            <button type="button" onclick={async () => (await remove(shown)) && sheet.close()}>
              {@html icon('trash')}Delete
            </button>
          {/if}
        </div>
      {/if}
    {/if}

    <div class="row wrap">
      <Heart note={shown} named="Love" />
      <Heart note={shown} kind="light" named="Insight" />
      <Heart note={shown} kind="question" named="Unsure" />
      {#if isQuestion && !found && taste.suggest}<button
          type="button"
          class="react named"
          onclick={findVerses}
          disabled={busy}
        >
          <span class="react-icon">{@html icon('book')}</span><span>{busy ? 'Looking…' : 'Suggest verses'}</span>
        </button>{/if}
    </div>

    {#if found?.length}
      <div class="found">
        {#each found as r (refKey(r))}<button type="button" class="chip" onclick={() => useVerse(r)}>
            {@html icon('plus')}{label(r)}
          </button>{/each}
      </div>
    {/if}

    {#if history}
      <section class="versions" aria-label="Earlier versions">
        {#each history as v}<div>
            <time>{time(v.at)}</time>
            <p>{v.body}</p>
          </div>{/each}
      </section>
    {/if}

    {#if isQuestion}
      {#if answers.length}
        <h3>{answers.length} {answers.length === 1 ? 'note' : 'notes'} on this</h3>
        <ul class="replies">
          {#each answers as a (a.id)}
            <li>
              <Bust look={circle.look(a.authorId)} size={34} />
              <button type="button" class="reply-body" onclick={() => onopen(a)}>
                <b>{circle.name(a.authorId)}</b><span>{trunc(textOf(a), 160) || 'A sketch'}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
    {#if shown.replies?.length}
      <h3>{shown.replies.length === 1 ? '1 reply' : `${shown.replies.length} replies`}</h3>
      <ul class="replies" bind:this={said}>
        {#each shown.replies as r (r.id)}
          <li>
            <Bust look={circle.look(r.authorId)} size={34} />
            <div class="reply-body"><b>{circle.name(r.authorId)}</b><span>{@html richText(r.body)}</span></div>
          </li>
        {/each}
      </ul>
    {/if}

    {#snippet footer()}
      {#if editing}
        <!-- Down here they stay in sight however long the note is. -->
        <div class="row end">
          <button type="button" class="btn" onclick={() => (editing = false)}>Cancel</button>
          <button type="submit" form="edit-note" class="btn primary">Save</button>
        </div>
      {:else if isQuestion}
        <button
          type="button"
          class="btn primary block"
          onclick={(e) => {
            sheet.close();
            onanswer(shown, e);
          }}
        >
          Write a note on this
        </button>
      {:else}
        <form class="replying" onsubmit={send}>
          <Bust look={circle.look(identity.id)} size={36} />
          <textarea
            use:autogrow
            use:focusReply
            rows="1"
            bind:value={reply}
            placeholder={mine ? 'Add to this' : `Reply to ${circle.name(shown.authorId)}`}
            aria-label="Reply"
            maxlength="2000"
            onkeydown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && send(e)}></textarea>
          <button type="submit" class="round solid" aria-label="Send reply" disabled={!reply.trim()}>
            {@html icon('send')}
          </button>
        </form>
      {/if}
    {/snippet}
  </Sheet>
{/if}
