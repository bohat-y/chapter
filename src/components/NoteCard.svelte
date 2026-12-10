<script>
  import { icon } from '../icons.js';
  import { time } from '../calendar.js';
  import { avatarSvg } from '../figures.js';
  import { drawingSvg } from '../drawing.js';
  import { textOf, richText, versesHtml, trunc } from '../content.js';

  let { note, position, notebook } = $props();
  let author = $derived(notebook.member(note.authorId));
  let text = $derived(textOf(note));
  let question = $derived(notebook.notesById.get(note.questionId));
  let reply = $derived(note.replies.at(-1));
  const reactions = { heart: 'Like', question: 'Bring up', light: 'Insight' };
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Cards support keyboard reordering and Enter opens detail.) -->
<article
  class="note"
  class:fresh={notebook.fresh.has(note.id)}
  style:--i={Math.min(position, 8)}
  data-kind={note.kind}
  data-note={note.id}
  data-position={position}
  tabindex="0"
  aria-label={'Note by ' + notebook.nameOf(note.authorId)}
  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
>
  <div class="swipe-under" aria-hidden="true">
    <span class="under-like"
      >{@html icon('heart')}{note.reactions.heart.includes(notebook.identity) ? 'Unlike' : 'Like'}</span
    >
    <div class="tray" data-no-swipe>
      {#each [['open-reply', 'reply', 'Reply'], ['save-idea', 'idea', 'Save'], ...(note.authorId === notebook.identity ? [['delete-note', 'trash', 'Delete']] : [])] as [action, glyph, title]}
        <button
          class:danger={action === 'delete-note'}
          data-tray-action
          data-action={action}
          data-note={note.id}
          tabindex="-1">{@html icon(glyph)}{title}</button
        >
      {/each}
    </div>
  </div>
  <div class="note-card">
    <header class="note-head">
      {@html avatarSvg(author.persona, 26)}<span class="note-author">{notebook.nameOf(note.authorId)}</span
      ><span class="note-time">{time(note.createdAt)}{note.editedAt ? ' · edited' : ''}</span>
    </header>
    {#if question}<button class="answering" data-action="open-note" data-note={question.id}
        >{@html icon('question')}<span>{trunc(question.body, 70)}</span></button
      >{/if}
    {#if note.kind === 'sketch'}{@html drawingSvg(note.drawing, note.sketchLabels)}{/if}
    {#if note.kind === 'image'}<img
        class="note-image"
        src={note.image}
        alt={note.body || 'Photo'}
        loading="lazy"
      />{/if}
    {#if text}<p class="note-body">{@html richText(text)}</p>
      {#if text.length > 300}<span class="read-more">Read more</span>{/if}{/if}
    {#key notebook.bibleVersion}{@html versesHtml(text || '', { max: 2 })}{/key}
    {#if reply}<p class="reply-preview">
        <b>{notebook.nameOf(reply.authorId)}</b>
        {trunc(reply.body, 90)}
        {#if note.replies.length > 1}<span>· {note.replies.length} replies</span>{/if}
      </p>{/if}
    <footer class="note-actions" data-no-swipe>
      {#each Object.entries(reactions) as [reaction, title]}
        {@const count = note.reactions[reaction].length}
        {@const active = note.reactions[reaction].includes(notebook.identity)}
        {#if reaction === 'heart' || count}<button
            class="reaction"
            class:active
            data-action="react"
            data-note={note.id}
            data-reaction={reaction}
            aria-pressed={active}
            aria-label={title + (count ? ', ' + count : '')}
            {title}
            >{@html icon(reaction)}{#if count}<span>{count}</span>{/if}</button
          >{/if}
      {/each}
      <button
        class="reply-button"
        data-action="open-reply"
        data-note={note.id}
        aria-label={'Reply' + (note.replies.length ? ', ' + note.replies.length + ' replies' : '')}
        >{@html icon('reply')}{#if note.replies.length}<span>{note.replies.length}</span>{/if}</button
      >
      <button class="more-button" data-action="note-menu" data-note={note.id} aria-label="More actions"
        >{@html icon('more')}</button
      >
    </footer>
  </div>
</article>
