<script>
  // The notebook's places at the bottom of a phone, where your thumb is.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  let { draft, onwrite } = $props();
  const places = [
    ['room', 'note', 'Notes'],
    ['plan', 'calendar', 'Gatherings'],
    null,
    ['library', 'shelf', 'Library'],
    ['settings', 'gear', 'Settings'],
  ];
  const at = $derived(circle.view === 'map' ? 'settings' : circle.view); // the map is opened from there
  // Tapping Notes while you read an earlier gathering brings you back to the latest one.
  const go = (view) =>
    view === 'room' && circle.view === 'room' ? circle.openTopic(circle.usual.id) : circle.go(view);
</script>

<nav class="dock" aria-label="Chapter">
  {#each places as place}
    {#if place}
      <button type="button" aria-current={at === place[0] ? 'page' : undefined} onclick={() => go(place[0])}>
        {@html icon(place[1])}<span>{place[2]}</span>
      </button>
    {:else}
      <button
        type="button"
        class="dock-write"
        aria-label={draft ? 'Continue your note' : 'Write a note'}
        onclick={onwrite}
      >
        <i>{@html icon('plus')}</i><span>{draft ? 'Continue' : 'Write'}</span>
      </button>
    {/if}
  {/each}
</nav>
