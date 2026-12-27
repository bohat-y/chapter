<script>
  // Someone drawn in ink (or low poly, if that was chosen), leaning on whatever edge is below them. With `enter` they come
  // up from behind it. `scene` is a passing mood: hop, nod, write or think.
  import { figureSvg } from './figures.js';
  import { lowpoly, wantsLow } from './lowpoly.svelte.js';
  let { look, size = 120, scene = '', delay = 0, turn = 0, enter = true, shade = false } = $props();
  const persona = $derived(look.persona);
  const image = $derived(look.image);
  const Carved = $derived(!image && wantsLow() ? lowpoly.Carved : null);
  const drawing = $derived(Carved ? '' : figureSvg(persona, { image, shade }));
  // Coming up happens once: without this it would play again after every hop or nod.
  const now = $derived(`${persona}${turn}`);
  let up = $state('');
</script>

{#key now}
  <span
    class="fig {scene}"
    class:enter={enter && up !== now}
    onanimationend={(e) => e.target === e.currentTarget && (up = now)}
    style="--size: {size}px; --delay: {delay}ms; --phase: -{((persona.length * 7 + persona.charCodeAt(1)) % 50) / 10}s"
    aria-hidden="true"
  >
    {#if Carved}<Carved
        {persona}
        {size}
        {shade}
        {scene}
        {delay}
        enter={enter && up !== now}
      />{:else}{@html drawing}{/if}
  </span>
{/key}
