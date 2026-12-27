<script>
  // Someone small: a round portrait beside their words, or (`stand`) leaning on an edge.
  import { avatarSvg, PERSONA_COLORS } from './figures.js';
  import { lowpoly, wantsLow } from './lowpoly.svelte.js';
  import Figure from './Figure.svelte';
  let { look, size = 40, mood = '', stand = false, shade = false } = $props();
  const persona = $derived(look.persona);
  const image = $derived(look.image);
  const Carved = $derived(!image && !stand && wantsLow() ? lowpoly.Carved : null);
  const drawing = $derived(stand || Carved ? '' : avatarSvg(persona, size, image));
</script>

{#if stand}
  <Figure {look} {size} {shade} scene={mood} enter={false} />
{:else}
  <span
    class="fig round-fig {mood}"
    class:low={!!Carved}
    style="--size: {size}px; --wash: {PERSONA_COLORS[persona]}22"
    aria-hidden="true"
  >
    {#if Carved}<Carved {persona} {size} round scene={mood} />{:else}{@html drawing}{/if}
  </span>
{/if}
