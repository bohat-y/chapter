<script>
  // A small planet with circles on it. For now they are examples, and it says so.
  import { onMount } from 'svelte';
  import { circle, identity } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { taste, calm } from './taste.svelte.js';
  import { createGlobe } from './globe.js';
  import { PLACES, here } from './places.js';
  import Bust from './Bust.svelte';
  import Figure from './Figure.svelte';
  import Aloft from './Aloft.svelte';
  let { wide } = $props();

  const you = here();
  const pins = [...PLACES, ...(you ? [{ ...you, you: true }] : [])];
  let canvas = $state.raw(), head, card;
  let globe = $state.raw(null);
  let flat = $state(false); // no WebGL
  let turning = $state(!calm());
  let chosen = $state.raw(null);
  const nodes = [];

  onMount(() => {
    const start = you ?? { lat: 30, lon: -new Date().getTimezoneOffset() / 4 };
    try {
      globe = createGlobe(canvas, { spin: !calm(), pace: () => taste.speed || 1, room: free, start: { lat: Math.max(-35, Math.min(35, start.lat * 0.6)), lon: start.lon + 28 }, onFrame: place });
    } catch {}
    flat = !globe;
    return () => globe?.destroy();
  });
  // What the header and the card leave of the picture.
  function free() {
    const c = card.getBoundingClientRect(), top = head.getBoundingClientRect().bottom + 6;
    return innerWidth < 960 ? { top, bottom: c.top - 34 } : { top, left: innerWidth * 0.04, right: c.left - 20, bottom: innerHeight - 34 };
  }
  function place() {
    if (!globe) return;
    pins.forEach((p, i) => {
      const node = nodes[i];
      if (!node) return;
      const at = globe.project(p.lat, p.lon, 1.03);
      node.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%) scale(${0.72 + 0.28 * Math.max(0, at.facing)})`;
      node.classList.toggle('away', !at.visible);
    });
  }
  function choose(p) {
    chosen = p;
    pause(true);
    globe?.flyTo(p.lat - 8, p.lon);
  }
  function step(by) {
    const at = PLACES.indexOf(chosen);
    choose(PLACES[(at + by + PLACES.length) % PLACES.length]);
  }
  function pause(stop) {
    turning = !stop;
    globe?.setTurning(turning);
  }
  const clock = (zone) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(new Date());
  const arrows = (e) => {
    const by = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, 14], ArrowDown: [0, -14] }[e.key];
    if (!by || !globe) return;
    e.preventDefault();
    pause(true);
    globe.turnBy(...by);
  };
</script>

<div class="world">
  <Aloft {wide} />
  <header class="page-bar" bind:this={head}>
    <button type="button" class="round" aria-label={wide ? 'Back to the notes' : 'Back to Settings'} onclick={() => circle.go(wide ? 'room' : 'settings')}>{@html icon('left')}</button>
    <h1>Groups around the world</h1>
    {#if !flat && !calm()}<button type="button" class="round" aria-label={turning ? 'Stop the globe turning' : 'Let the globe turn'} onclick={() => pause(turning)}>{@html icon(turning ? 'pause' : 'play')}</button>{/if}
  </header>

  {#if flat}
    <ul class="places">{#each PLACES as p}<li><b>{p.city}</b><span>{p.topic}</span><time>{clock(p.zone)}</time></li>{/each}</ul>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class="globe" role="group" aria-label="A globe. Drag it, or use the arrow keys to turn it." tabindex="0" onkeydown={arrows}>
      <canvas bind:this={canvas} onpointerdown={() => pause(true)}></canvas>
      {#each pins as p, i}
        <button type="button" class="lamp" class:on={chosen === p} class:you={p.you} {@attach (node) => { nodes[i] = node; }} aria-label={p.you ? 'You, roughly' : `${p.city}: ${p.topic}`} onclick={() => choose(p)}>
          {#if p.you}<Bust look={circle.look(identity.id)} size={38} />{:else}<i></i>{/if}
        </button>
      {/each}
    </div>
  {/if}

  <div class="world-card" aria-live="polite" bind:this={card}>
    {#if chosen && !chosen.you}
      {#key chosen}
        <div class="world-people" aria-hidden="true">{#each chosen.people as p, i}<span><Figure look={p} size={62} delay={i * 90} /></span>{/each}</div>
        <div class="world-text">
          <p><b>{chosen.city}</b><time>{clock(chosen.zone)} there</time></p>
          <p>{chosen.when}, talking about “{chosen.topic}”</p>
        </div>
      {/key}
    {:else if chosen}
      <div class="world-text"><p><b>You, roughly</b><time>{clock()}</time></p><p>A guess from your clock. It stays on this phone, and nobody else sees it.</p></div>
    {:else}
      <div class="world-text"><p><b>Tap a pin</b></p><p>See where a group like yours could be meeting, and what time it is there.</p></div>
    {/if}
    <div class="world-foot">
      <p class="quiet">These are examples. Real groups aren’t on the map yet.</p>
      <button type="button" class="round" aria-label="Previous group" onclick={() => step(-1)}>{@html icon('left')}</button>
      <button type="button" class="round" aria-label="Next group" onclick={() => step(1)}>{@html icon('right')}</button>
    </div>
  </div>
</div>
