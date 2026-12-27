<script>
  // One reaction button. The heart bursts when you give it, never when you take it back.
  import { circle, identity } from './circle.svelte.js';
  import { icon } from './icons.js';
  let { note, kind = 'heart', named = '' } = $props();
  const people = $derived(note.reactions?.[kind] ?? []);
  const on = $derived(people.includes(identity.id));
  let popped = $state(0);
  async function toggle() {
    if (!on) {
      popped++;
      if (kind === 'heart') circle.stir(identity.id, 'love');
      if (!circle.mine(note)) circle.stir(note.authorId, 'nod');
      try {
        navigator.vibrate?.(6);
      } catch {}
    }
    await circle.attempt(() => circle.here({ type: 'reaction', noteId: note.id, reaction: kind }));
  }
  const words = { heart: 'Love', light: 'Insight', question: 'Unsure' };
</script>

<button
  type="button"
  class="react react-{kind}"
  class:named={!!named}
  aria-pressed={on}
  aria-label="{words[kind]}{people.length ? `, ${people.length}` : ''}"
  onclick={toggle}
>
  {#key popped}<span class="react-icon" class:pop={popped > 0}>
      {@html icon(kind === 'question' ? 'unsure' : kind)}{#if popped}<i></i>{/if}
    </span>{/key}
  {#if named}<span>{named}</span>{/if}
  {#if people.length}<b>{people.length}</b>{/if}
</button>
