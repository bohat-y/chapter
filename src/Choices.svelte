<script>
  // Pick who you look like. Each card shows the drawing and whose likeness it is.
  import { CHOICES, nameOfPersona } from './people.js';
  import Figure from './Figure.svelte';
  let { persona = $bindable(), taken = [], onpick } = $props();
  const reveal = (node) => {
    requestAnimationFrame(() => {
      const on = node.querySelector('[aria-checked="true"]');
      if (on) node.scrollLeft = on.offsetLeft - node.clientWidth / 2 + on.offsetWidth / 2;
    });
  };
  const pick = (p) => {
    persona = p;
    onpick?.(p);
  };
  function arrows(e) {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = CHOICES[(CHOICES.indexOf(persona) + by + CHOICES.length) % CHOICES.length];
    pick(next);
    e.currentTarget.querySelector(`[data-persona="${next}"]`)?.focus();
  }
</script>

<div class="choices" role="radiogroup" aria-label="Choose how you look" tabindex="-1" use:reveal onkeydown={arrows}>
  {#each CHOICES as p (p)}
    <button
      type="button"
      role="radio"
      data-persona={p}
      aria-checked={p === persona}
      aria-label="{nameOfPersona(p)}{taken.includes(p) ? ', someone here has this one' : ''}"
      tabindex={p === persona ? 0 : -1}
      onclick={() => pick(p)}
    >
      <Figure look={{ persona: p }} size={48} enter={false} scene={p === persona ? 'hop' : ''} />
      <span>{nameOfPersona(p).split(' ').at(-1)}</span>
    </button>
  {/each}
</div>
