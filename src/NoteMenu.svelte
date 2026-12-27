<script>
  // The same choices behind ⋯ on a card and in the opened note. Only your own can be deleted
  // for everyone; anything else you can put out of your own sight.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { textOf } from './content.js';
  import { remove, hide, keepForLater, copyText } from './note-actions.js';
  let { note, onedit, onreply, onversions, ongone } = $props();
  const mine = $derived(circle.mine(note));
  const what = $derived(note.kind === 'question' ? 'question' : 'note');
  const saved = $derived((circle.data.themes ?? []).some((t) => t.noteId === note.id));
</script>

{#if onreply}<button type="button" onclick={onreply}>
    {@html icon('reply')}{note.kind === 'question' ? 'Open' : mine ? 'Add to this' : 'Reply'}
  </button>{/if}
{#if mine && onedit}<button type="button" onclick={onedit}>{@html icon('edit')}Edit</button>{/if}
{#if textOf(note)}<button type="button" onclick={() => copyText(note)}>{@html icon('copy')}Copy the text</button>{/if}
<button type="button" onclick={() => keepForLater(note)} disabled={saved}>
  {@html icon('star')}{saved ? 'Saved as an idea' : 'Save as an idea'}
</button>
{#if mine && onversions && note.revision > 1}<button type="button" onclick={onversions}>
    {@html icon('history')}Earlier versions
  </button>{/if}
{#if mine}<button type="button" class="danger" onclick={async () => (await remove(note)) && ongone?.()}>
    {@html icon('trash')}Delete {what}
  </button>
{:else}<button
    type="button"
    onclick={() => {
      hide(note);
      ongone?.();
    }}
  >
    {@html icon('hide')}Hide for me
  </button>{/if}
