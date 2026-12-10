<script>
  import { icon } from '../icons.js';

  let { circleName = 'Your circle', onBack } = $props();

  const R = 150, cx = 160, cy = 160, lon0 = 20, d2r = Math.PI / 180;
  function project(lat, lng) {
    const la = lat * d2r, lo = (lng - lon0) * d2r;
    return { x: cx + R * Math.cos(la) * Math.sin(lo), y: cy - R * Math.sin(la), front: Math.cos(la) * Math.cos(lo) > 0 };
  }
  // A uniform lat/long lattice, front hemisphere only — reads as a stippled globe.
  const dots = [];
  for (let lat = -82; lat <= 82; lat += 7) {
    const count = Math.max(1, Math.round(Math.cos(lat * d2r) * 40));
    for (let i = 0; i < count; i++) {
      const p = project(lat, -180 + (i * 360) / count);
      if (p.front) dots.push(p);
    }
  }
  // Sample circles (the live map is fed from D1 — opt-in, city-level, topic only).
  const churches = [
    { name: 'Grace Church', city: 'Kyiv', day: 'Thursdays', topic: 'Faith & belonging', lat: 50.4, lng: 30.5 },
    { name: 'Hanbit Fellowship', city: 'Seoul', day: 'Saturdays', topic: 'Rest in a busy city', lat: 37.5, lng: 127.0 },
    { name: 'Living Water', city: 'Lagos', day: 'Sundays', topic: 'Forgiveness', lat: 6.5, lng: 3.4 },
    { name: 'Iglesia La Roca', city: 'Mexico City', day: 'Fridays', topic: 'Who is my neighbour?', lat: 19.4, lng: -99.1 },
  ];
  const markers = churches.map((c) => ({ ...c, p: project(c.lat, c.lng) }));
  let show = $state(false);
</script>

<div class="plan world">
  <header class="plan-top">
    <button class="icon-btn" aria-label="Back to notebook" onclick={onBack}>{@html icon('left')}</button>
    <h1>Circles around the world</h1>
  </header>
  <div class="plan-scroll">
    <div class="globe-wrap">
      <svg viewBox="0 0 320 320" class="globe" role="img" aria-label="A globe of church circles">
        <defs><radialGradient id="globe-g" cx="38%" cy="32%" r="75%"><stop offset="0%" stop-color="#fbf5e6" /><stop offset="100%" stop-color="#e6d6b4" /></radialGradient></defs>
        <circle cx="160" cy="160" r="150" fill="url(#globe-g)" stroke="#cdbb95" stroke-width="1.5" />
        {#each dots as d}<circle cx={d.x} cy={d.y} r="1.5" fill="#6f5a3a" opacity="0.5" />{/each}
        {#each markers as m}{#if m.p.front}<g><circle cx={m.p.x} cy={m.p.y} r="6" fill="none" stroke="#8a4145" stroke-width="2.5" /><circle cx={m.p.x} cy={m.p.y} r="2" fill="#8a4145" /></g>{/if}{/each}
      </svg>
    </div>
    <p class="world-intro">Every dot is a church circle that chose to show where it meets, when, and what it's talking about. Names and notes stay inside the room.</p>
    <p class="sample-tag">Sample data — the live map arrives with D1.</p>
    <h3 class="group-h">Churches meeting this week</h3>
    {#each churches as c}
      <div class="world-row">
        <div class="row-body"><b>{c.name}</b><span class="muted">{c.city} · {c.day}</span></div>
        <span class="world-topic">{c.topic}</span>
      </div>
    {/each}
    <label class="world-toggle">
      <div class="row-body"><b>Show {circleName} on the map</b><span class="muted">Only the city and today's topic</span></div>
      <input type="checkbox" role="switch" bind:checked={show} />
    </label>
  </div>
</div>
