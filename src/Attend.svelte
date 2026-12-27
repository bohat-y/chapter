<script>
  // Are you coming? Two answers that look nothing alike; once given, one calm line instead.
  import { tick } from 'svelte';
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { going, invitation } from './going.js';
  let { topic } = $props();
  const mine = $derived(circle.answer(topic));
  const said = $derived(mine === 'yes' ? going(topic).you : 'You can’t make it');
  let changing = $state(false);
  let box = $state(null);
  let since = 0;
  async function say(answer) {
    since = performance.now();
    changing = false;
    circle.attend(topic.id, answer);
    await tick();
    box?.querySelector('button')?.focus({ preventScroll: true });
  }
  // The second half of a double tap is not a change of mind.
  async function change() {
    if (performance.now() - since < 500) return;
    changing = true;
    await tick();
    box?.querySelector('button')?.focus({ preventScroll: true });
  }
</script>

<div class="attend" bind:this={box} role="group" aria-label={invitation(topic)}>
  {#if mine && !changing}
    <p class="answered {mine}">
      {@html icon(mine === 'yes' ? 'check' : 'close')}<span>{said}</span><button
        type="button"
        aria-label="{said}. Change"
        onclick={change}
      >
        Change
      </button>
    </p>
  {:else}
    <button type="button" class="btn yes" onclick={() => say('yes')}>{@html icon('check')}{going(topic).yes}</button>
    <button type="button" class="btn no" onclick={() => say('no')}>{@html icon('close')}I can’t</button>
  {/if}
</div>
