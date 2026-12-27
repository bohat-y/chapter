<script>
  // A small planet with the countries where groups are active. Only their number is known here:
  // no names, no cities, no links (worker/world.js).
  import { onMount } from 'svelte';
  import { circle, identity, example } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { taste, calm } from './taste.svelte.js';
  import { createGlobe } from './globe.js';
  import { here } from './places.js';
  import { COUNTRIES, nameOf, timeIn, between, together, middle } from './countries.js';
  import { fmt } from './calendar.js';
  import Bust from './Bust.svelte';
  import Aloft from './Aloft.svelte';
  let { wide } = $props();

  const TOUCH = 36; // pixels two pins need between them
  const sideways = matchMedia('(max-width: 959px) and (max-height: 560px) and (orientation: landscape)');
  const you = here();
  let places = $state.raw(null); // from west to east; null until they are here
  let failed = $state(false);
  let canvas = $state.raw(),
    head,
    card;
  let globe = $state.raw(null);
  let flat = $state(false); // no WebGL
  let turning = $state(!calm());
  let near = $state(false); // zoomed in
  let apart = $state(12); // degrees between two pins that just don't touch
  let chosen = $state.raw(null); // a country, several that share a pin, or you
  const nodes = new Map();
  const pins = $derived([
    ...(places ? together(places, apart, chosen?.of ? '' : chosen?.country) : []),
    ...(you ? [{ ...you, you: true }] : []),
  ]);
  const parts = $derived(new Set(chosen?.of?.length > 1 ? chosen.of.map((x) => x.country) : [])); // of the number you tapped
  const at = $derived(chosen && !parts.size ? (places ?? []).findIndex((p) => p.country === chosen.country) : -1);
  const total = $derived(places?.reduce((n, p) => n + p.groups, 0) ?? 0);

  async function load() {
    failed = false;
    try {
      const response = await fetch('/api/world');
      if (!response.ok) throw new Error();
      const { countries } = await response.json();
      places = countries
        .filter((c) => COUNTRIES[c.country])
        .map((c) => ({ ...c, ...COUNTRIES[c.country] }))
        .sort((a, b) => a.lon - b.lon);
    } catch {
      failed = true;
    }
  }
  onMount(() => {
    load();
    const start = you ?? { lat: 30, lon: -new Date().getTimezoneOffset() / 4 };
    try {
      globe = createGlobe(canvas, {
        spin: !calm(),
        pace: () => taste.speed || 1,
        room: free,
        start: { lat: Math.max(-35, Math.min(35, start.lat * 0.6)), lon: start.lon + 28 },
        onFrame: place,
      });
    } catch {}
    flat = !globe;
    return () => globe?.destroy();
  });
  // What the header and the card leave of the picture.
  function free() {
    const c = card.getBoundingClientRect(),
      top = head.getBoundingClientRect().bottom + 6;
    if (innerWidth >= 960) return { top, left: innerWidth * 0.04, right: c.left - 20, bottom: innerHeight - 34 };
    // On a phone held sideways the card stands at the left, under the title.
    return sideways.matches
      ? { top: 8, left: c.right + 8, right: innerWidth - 8, bottom: c.bottom }
      : { top, bottom: c.top - 34 };
  }
  function place() {
    if (!globe) return;
    // In steps, or pins would part and meet all the time while it zooms.
    const degrees = (TOUCH / 2 ** (Math.round(Math.log2(globe.radius) * 6) / 6)) * 57.3;
    if (degrees !== apart) apart = degrees;
    for (const [node, p] of nodes) {
      const at = globe.project(p.lat, p.lon, 1.03);
      // You stand on your spot, so that you don't cover the number there.
      node.style.transform = `translate(${at.x}px, ${at.y - (p.you ? 34 : 0)}px) translate(-50%, -50%) scale(${0.72 + 0.28 * Math.max(0, at.facing)})`;
      node.classList.toggle('away', !at.visible);
      where.set(node, at);
    }
    if (near) label();
  }
  // Close up a name stands under its number, or above it, if there is room. The largest go first.
  const where = new Map(),
    widths = new Map();
  function label() {
    const shown = [...nodes]
      .filter(([node]) => where.get(node)?.visible)
      .sort(
        ([, a], [, b]) =>
          !!b.you - !!a.you || (b.country === chosen?.country) - (a.country === chosen?.country) || b.groups - a.groups,
      );
    const taken = shown.map(([node, p]) => {
      const { x, y } = where.get(node),
        half = p.you ? 21 : size(p.groups) / 2 + 2;
      return {
        node,
        left: x - half,
        right: x + half,
        top: y - half - (p.you ? 34 : 0),
        bottom: y + half - (p.you ? 34 : 0),
      };
    });
    for (const [node, p] of shown) {
      const name = node.querySelector('.lamp-name');
      if (!name) continue;
      if (!widths.has(node)) widths.set(node, name.offsetWidth);
      const { x, y } = where.get(node),
        half = widths.get(node) / 2 + 3,
        far = size(p.groups) / 2 + 3;
      const free = (top) => {
        const box = { node, left: x - half, right: x + half, top, bottom: top + 19 };
        return (
          box.left > 4 &&
          box.right < innerWidth - 4 &&
          taken.every(
            (t) =>
              t.node === node || t.left > box.right || t.right < box.left || t.top > box.bottom || t.bottom < box.top,
          ) &&
          box
        );
      };
      const under = free(y + far),
        box = under || free(y - far - 19);
      node.classList.toggle('named', !!box);
      node.classList.toggle('over', !!box && !under);
      if (box) taken.push(box);
    }
  }
  const pinned = (p) => (node) => {
    nodes.set(node, p);
    globe?.wake();
    return () => [nodes, where, widths].forEach((map) => map.delete(node));
  };

  // As close as it takes to tell them apart: a country from its neighbours, or the ones under a pin from each other.
  function zoomFor(p) {
    const alone = Math.min(
      ...(p.of ?? [p]).flatMap((a) =>
        (p.of ?? places).filter((b) => b.country !== a.country).map((b) => between(a, b)),
      ),
      90,
    );
    return Math.max(1.5, Math.min(2.7, (((TOUCH * 1.15) / alone) * 57.3) / (globe.radius / globe.camera.zoom)));
  }
  function choose(p) {
    chosen = p.of?.length === 1 ? p.of[0] : p;
    pause(true);
    if (!globe) return;
    near = !p.you;
    const to = p.of ? middle(p.of) : p;
    globe.flyTo(to.lat - (p.you ? 8 : 5), to.lon, { zoom: p.you ? 1 : zoomFor(chosen) });
  }
  function whole() {
    chosen = null;
    near = false;
    globe?.flyTo(Math.max(-35, Math.min(35, globe.camera.lat)), globe.camera.lon);
  }
  function step(by) {
    choose(places[at < 0 ? (by > 0 ? 0 : places.length - 1) : (at + by + places.length) % places.length]);
  }
  function pause(stop) {
    turning = !stop;
    globe?.setTurning(turning);
  }
  // It holds still under a mouse, and the label stays inside the window.
  function hover(e) {
    if (e.pointerType !== 'mouse') return;
    globe?.setTurning(false);
    const label = e.currentTarget.querySelector('.lamp-more');
    if (!label) return;
    const at = e.currentTarget.getBoundingClientRect(),
      half = label.offsetWidth / 2 + 8,
      x = at.left + at.width / 2;
    label.style.setProperty('--shift', `${Math.max(0, half - x) + Math.min(0, innerWidth - half - x)}px`);
    label.classList.toggle('under', at.top - label.offsetHeight < head.getBoundingClientRect().bottom);
  }
  const arrows = (e) => {
    if (e.key === 'Escape' && near) return whole();
    const by = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, 14], ArrowDown: [0, -14] }[e.key];
    if (!by || !globe) return;
    e.preventDefault();
    pause(true);
    globe.turnBy(...by);
  };

  const count = (n) => (n === 1 ? '1 group' : `${n} groups`);
  const lately = (p) => {
    if (p.week)
      return p.groups === 1
        ? 'active this week'
        : p.week === p.groups
          ? 'all active this week'
          : `${p.week} active this week`;
    return `last active ${fmt(p.last, { day: 'numeric', month: 'long' })}`;
  };
  const size = (n) => Math.min(40, 24 + 4 * Math.log2(n));
  const clock = () => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date());
</script>

<div class="world" class:near>
  <Aloft {wide} />
  <header class="page-bar" bind:this={head}>
    <button
      type="button"
      class="round"
      aria-label={wide ? 'Back to the notes' : 'Back to Settings'}
      onclick={() => circle.go(wide ? 'room' : 'settings')}
    >
      {@html icon('left')}
    </button>
    <h1><span>World map</span></h1>
    {#if !flat && !calm()}<button
        type="button"
        class="round"
        aria-label={turning ? 'Stop the globe turning' : 'Let the globe turn'}
        onclick={() => pause(turning)}
      >
        {@html icon(turning ? 'pause' : 'play')}
      </button>{/if}
  </header>

  {#if flat}
    <ul class="places">
      {#each [...(places ?? [])].sort((a, b) => b.groups - a.groups) as p (p.country)}<li>
          <b>{nameOf(p.country)}</b><span>{count(p.groups)}, {lately(p)}</span>
        </li>{/each}
    </ul>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="globe"
      role="group"
      aria-label="A globe. Drag it, or use the arrow keys to turn it."
      tabindex="0"
      onkeydown={arrows}
    >
      <canvas bind:this={canvas} onpointerdown={() => pause(true)}></canvas>
      {#each pins as p (p.you ? 'you' : p.country)}
        {@const several = p.of?.length > 1}
        <button
          type="button"
          class="lamp"
          style:--size={p.you ? null : `${size(p.groups)}px`}
          class:on={p.you ? chosen?.you : !chosen?.of && p.country === chosen?.country}
          class:part={p.of?.some((x) => parts.has(x.country))}
          class:you={p.you}
          class:lit={p.of?.some((x) => x.week)}
          {@attach pinned(p)}
          aria-label={p.you
            ? 'You, roughly'
            : `${nameOf(p.country)}${several ? ` and ${p.of.length - 1} more` : ''}: ${count(p.groups)}`}
          onclick={() => choose(p)}
          onpointerenter={hover}
          onpointerleave={() => globe?.setTurning(turning)}
        >
          {#if p.you}<Bust look={circle.look(identity.id)} size={38} />{:else}
            <i>{p.groups}</i>
            <span class="lamp-name" aria-hidden="true">
              {nameOf(p.country)}{several ? ` + ${p.of.length - 1}` : ''}
            </span>
            <span class="lamp-more" aria-hidden="true">
              {#if several}
                {#each p.of.slice(0, 4) as x}<span><b>{nameOf(x.country)}</b>{x.groups}</span>{/each}
                {#if p.of.length > 4}<small>
                    and {p.of.length - 4} more {p.of.length === 5 ? 'country' : 'countries'}
                  </small>{/if}
              {:else}<b>{nameOf(p.country)}</b><small>{count(p.groups)}, {lately(p.of[0])}</small>{/if}
            </span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}

  <div class="world-card" aria-live="polite" bind:this={card}>
    <div class="world-text">
      {#if chosen?.you}
        <p><b>You, roughly</b><time>{clock()}</time></p>
        <p>A guess from your clock. It stays on this {wide ? 'computer' : 'phone'}, and nobody else sees it.</p>
      {:else if chosen?.of?.length > 1}
        <p><b>{count(chosen.groups)} close together</b></p>
        <div class="world-near">
          {#each chosen.of as x (x.country)}<button type="button" class="chip" onclick={() => choose(x)}>
              {nameOf(x.country)}<b>{x.groups}</b>
            </button>{/each}
        </div>
      {:else if chosen}
        {@const time = timeIn(chosen.country)}
        <p>
          <b>{nameOf(chosen.country)}</b>{#if time}<time>{time} there</time>{/if}
        </p>
        <p>{count(chosen.groups)}, {lately(chosen)}</p>
      {:else if failed}
        <p><b>The map can’t be reached</b></p>
        <p>Your notes are not affected. <button type="button" class="link" onclick={load}>Try again</button></p>
      {:else if !places}
        <p class="quiet">Looking for groups…</p>
      {:else if !places.length}
        <p><b>No groups here yet</b></p>
        <p>Start a group and it appears here.</p>
      {:else}
        <p><b>{count(total)} in {places.length === 1 ? nameOf(places[0].country) : `${places.length} countries`}</b></p>
        <p>Active in the last 30 days. {flat ? '' : `${wide ? 'Point at' : 'Tap'} a number to see more.`}</p>
      {/if}
    </div>
    <div class="world-foot">
      {#if near}<button type="button" class="chip" onclick={whole}>{@html icon('globe')}Whole globe</button>
      {:else}<p class="quiet">
          {circle.data?.offMap
            ? 'Your group is hidden here.'
            : 'Only the country is known, never a name or a link.'}{#if !example}{' '}<button
              type="button"
              class="link"
              onclick={() => circle.go('settings', 'group', wide)}
            >
              {circle.data?.offMap ? 'Change' : 'Hide our group'}
            </button>{/if}
        </p>{/if}
      {#if places?.length > 1 && !flat}
        <button type="button" class="round" aria-label="Previous country" onclick={() => step(-1)}>
          {@html icon('left')}
        </button>
        {#if at >= 0}<span>{at + 1} of {places.length}</span>{/if}
        <button type="button" class="round" aria-label="Next country" onclick={() => step(1)}>
          {@html icon('right')}
        </button>
      {/if}
    </div>
  </div>
</div>
