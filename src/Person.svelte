<script>
  // Meeting someone, at the table as always.
  import { circle } from './circle.svelte.js';
  import { nameOfPersona } from './people.js';
  import Sheet from './Sheet.svelte';
  import Figure from './Figure.svelte';
  let { id, onfilter, onclose } = $props();
  const who = $derived(circle.person(id));
  const look = $derived(circle.look(id));
  const count = $derived(circle.live.filter((n) => n.authorId === id).length);
  let sheet;
</script>

<Sheet bind:this={sheet} title={circle.name(id)} {onclose}>
  <div class="plate-scene"><Figure {look} size={132} /></div>
  <p class="lead">
    {who?.tag === 'speaker'
      ? 'Speaking at this gathering. '
      : who?.tag === 'guest'
        ? 'Visiting this gathering. '
        : ''}{who?.sample ? 'Part of the example. ' : ''}{look.image ? '' : `Drawn as ${nameOfPersona(look.persona)}.`}
  </p>
  <button
    type="button"
    class="btn primary block"
    disabled={!count}
    onclick={() => {
      onfilter();
      sheet.close();
    }}
  >
    {count ? `See their ${count === 1 ? 'note' : `${count} notes`} here` : 'Nothing written here yet'}
  </button>
</Sheet>
