<script>
  // Deleted and hidden. A photo takes space, so a deleted one is kept for a while, not for ever.
  import { circle } from '../circle.svelte.js';
  import { dayOf, fmt, localDay, relativeDay } from '../calendar.js';
  import { textOf, trunc } from '../content.js';
  import { LIMITS } from '../../shared/state.js';

  const DAY = 86_400_000;
  const title = ({ note, topic }) =>
    note ? trunc(textOf(note), 90) || (note.image ? 'A photo' : 'A sketch') : topic.title;
  function about({ note, topic }) {
    if (!note) return `Gathering, ${relativeDay(dayOf(topic))}`;
    const what = `${note.deleted ? 'Deleted' : `${circle.name(note.authorId)}, hidden`} in ${topic.title}`;
    if (!note.deleted || !note.image || !note.deletedAt) return what;
    const last = localDay(new Date(note.deletedAt + LIMITS.photoDays * DAY));
    return `${what}, kept until ${fmt(last, { day: 'numeric', month: 'long' })}`;
  }
  function putBack({ note, topic: { id: topicId } }) {
    if (note && !note.deleted) return circle.hide(note.id, false);
    const command = note ? { type: 'restore-note', topicId, noteId: note.id } : { type: 'restore-topic', topicId };
    return circle.attempt(() => circle.command(command));
  }
</script>

<div class="folio-body">
  {#if circle.bin.length}
    <ul class="card">
      {#each circle.bin as gone (gone.id)}
        <li class="gone">
          <span><b>{title(gone)}</b><small>{about(gone)}</small></span><button
            type="button"
            class="btn small"
            onclick={() => putBack(gone)}
          >
            Put back
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="sees">Nothing here. Tap ⋯ on a note to delete your own, or to hide someone else’s from yourself.</p>
  {/if}
</div>
