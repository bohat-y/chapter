<script>
  import { icon } from './icons.js';
  import Globe from './Globe.svelte';

  let { circleName = 'Your circle', onBack } = $props();
  let show = $state(false);
</script>

<div class="world">
  <header class="world-top">
    <button class="icon-btn" aria-label="Back" onclick={onBack}>{@html icon('left')}</button>
  </header>

  <div class="world-intro-block">
    <h1>Circles around the world</h1>
    <p>Groups that chose to show their city and topic. Names and notes stay private.</p>
  </div>

  <div class="world-mid">
    <div class="world-globe">
      <Globe size={340} />
    </div>
    <p class="world-hint">Drag to spin</p>
  </div>

  <label class="world-toggle">
    <div class="wt-body">
      <b>Show {circleName} on the map</b>
      <span>Only the city and today’s topic</span>
    </div>
    <input type="checkbox" role="switch" bind:checked={show} />
  </label>
</div>
