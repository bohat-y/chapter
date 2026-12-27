<script>
  // One contribution in the list. Tapping anywhere opens it; hold to move it; ⋯ has the rest.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { textOf, richTextMarked, versesHtml, trunc } from './content.js';
  import { drawingSvg } from './drawing.js';
  import { time } from './calendar.js';
  import { verses } from './note-tools.js';
  import Bust from './Bust.svelte';
  import Heart from './Heart.svelte';
  import More from './More.svelte';
  import NoteMenu from './NoteMenu.svelte';
  import { taste } from './taste.svelte.js';

  let { note, marks = [], about = null, onopen, onquestion, onedit, onresize } = $props();
  const text = $derived(textOf(note));
  const quoted = $derived(taste.verses ? versesHtml(text, { max: 2 }) : '');
  const replies = $derived(note.replies?.length ?? 0);
  // Who speaks and who visits matters in a discussion, not at a barbecue.
  const tag = $derived(circle.questions.length ? circle.person(note.authorId)?.tag : null);
  const open = (e) => !e.target.closest('button, a, .more') && !getSelection()?.toString() && onopen(note);
</script>

<!-- The reply button below opens the same thing for keyboards and screen readers. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<article
  class="note"
  class:fresh={circle.fresh.has(note.id)}
  class:prayer={note.kind === 'prayer'}
  data-note={note.id}
  onclick={open}
>
  <div class="note-by">
    <Bust look={circle.look(note.authorId)} size={32} mood={circle.moods.get(note.authorId)} />
    <b>{circle.name(note.authorId)}</b>
    {#if tag}<span class="tag">{tag === 'speaker' ? 'Speaker' : 'Guest'}</span>{/if}
    {#if note.kind === 'prayer'}<span class="tag tag-prayer">Prayer</span>{/if}
    <time datetime={new Date(note.createdAt).toISOString()}>{time(note.createdAt)}</time>
    <More label="More for this note">
      <NoteMenu {note} onreply={() => onopen(note, true)} onedit={() => onedit(note)} />
    </More>
  </div>
  {#if about}<button
      type="button"
      class="note-about"
      aria-label="Go to the question: {about.body}"
      onclick={() => onquestion?.(about.id)}
    >
      {@html icon('question')}<span>{trunc(about.body, 80)}</span>
    </button>{/if}
  {#if note.drawing}<div class="note-sketch">{@html drawingSvg(note.drawing, note.sketchLabels)}</div>{/if}
  {#if note.image}<img
      class="note-photo"
      src={note.image}
      width={note.imageSize?.[0]}
      height={note.imageSize?.[1]}
      loading="lazy"
      alt={note.body || 'Photo'}
      onload={onresize}
    />{:else if note.photoGone}<p class="photo-gone">The photo was deleted</p>{/if}
  {#if text}<p class="note-text">{@html richTextMarked(text, marks)}</p>{/if}
  {#if quoted}{#key quoted}<div use:verses={{ done: onresize }}>{@html quoted}</div>{/key}{/if}
  <div class="note-foot">
    <Heart {note} />
    {#if note.reactions?.light?.length}<Heart {note} kind="light" />{/if}
    <button
      type="button"
      class="react"
      aria-label={replies ? `${replies} ${replies === 1 ? 'reply' : 'replies'}, open` : 'Reply'}
      onclick={() => onopen(note, !replies)}
    >
      <span class="react-icon">{@html icon('reply')}</span>{#if replies}<b>
          {replies}
          {replies === 1 ? 'reply' : 'replies'}
        </b>{/if}
    </button>
  </div>
</article>
