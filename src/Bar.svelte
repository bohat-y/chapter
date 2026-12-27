<script>
  // The top of the notebook on a phone. Everything else you press is at the bottom, in the Dock.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import Title from './Title.svelte';
  let { topic, plan, question, past, onup, ongroups } = $props();

  const from = $derived({ plan: 'Gatherings', library: 'the Library' }[circle.cameFrom] ?? 'the notes');
</script>

<header class="top">
  <div>
    {#if circle.away}<button type="button" class="round" aria-label="Back to {from}" onclick={() => history.back()}>
        {@html icon('left')}
      </button>{/if}
  </div>
  <Title {topic} {plan} {ongroups} />
</header>
<!-- Once the question has scrolled away this reminds you of it, and takes you back up. -->
{#if question}
  <div class="slim" class:shown={past} inert={!past}>
    <button type="button" class="where" onclick={onup} aria-label="Back up to the question: {question.body}">
      <span class="where-now"><span>{question.body}</span></span>
    </button>
  </div>
{/if}
