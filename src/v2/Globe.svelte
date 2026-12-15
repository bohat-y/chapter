<script>
  import { geoOrthographic, geoPath, geoGraticule10, geoContains, geoDistance } from 'd3-geo';
  import { feature, mesh } from 'topojson-client';
  import countries110m from 'world-atlas/countries-110m.json';
  import land110m from 'world-atlas/land-110m.json';

  let { size = 320, labels = true } = $props();

  // Natural Earth 1:110m (public domain) via world-atlas, rendered with d3-geo.
  const land = feature(land110m, land110m.objects.land);
  const countries = feature(countries110m, countries110m.objects.countries).features;
  const borders = mesh(countries110m, countries110m.objects.countries, (a, b) => a !== b);

  // Sample circles that chose to show their city + topic (the live map comes from D1).
  const CHURCHES = [
    { name: 'Grace Church', city: 'Kyiv', lat: 50.45, lon: 30.52, day: 3, time: '7:00 PM', topic: 'Faith & belonging' },
    { name: 'St. Andrew’s', city: 'London', lat: 51.51, lon: -0.13, day: 2, time: '7:30 PM', topic: 'The prodigal son' },
    { name: 'Iglesia La Roca', city: 'Mexico City', lat: 19.43, lon: -99.13, day: 4, time: '8:00 PM', topic: 'Who is my neighbour?' },
    { name: 'Living Water', city: 'Lagos', lat: 6.52, lon: 3.38, day: 6, time: '5:00 PM', topic: 'Forgiveness' },
    { name: 'Igreja da Paz', city: 'São Paulo', lat: -23.55, lon: -46.63, day: 1, time: '8:00 PM', topic: 'Psalm 23' },
    { name: 'Hanbit Fellowship', city: 'Seoul', lat: 37.57, lon: 126.98, day: 5, time: '10:00 AM', topic: 'Rest in a busy city' },
    { name: 'Cornerstone', city: 'Chicago', lat: 41.88, lon: -87.63, day: 3, time: '6:30 PM', topic: 'Faith & belonging' },
    { name: 'Good Shepherd', city: 'Manila', lat: 14.6, lon: 120.98, day: 6, time: '3:00 PM', topic: 'Forgiveness' },
    { name: 'Hope Chapel', city: 'Nairobi', lat: -1.29, lon: 36.82, day: 2, time: '6:00 PM', topic: 'Work and calling' },
    { name: 'Harbour Church', city: 'Sydney', lat: -33.87, lon: 151.21, day: 0, time: '7:00 PM', topic: 'Psalm 23' },
    { name: 'Northside', city: 'Toronto', lat: 43.65, lon: -79.38, day: 1, time: '7:00 PM', topic: 'Doubt' },
    { name: 'Kreuzkirche', city: 'Berlin', lat: 52.52, lon: 13.4, day: 3, time: '7:00 PM', topic: 'Forgiveness' },
    { name: 'New Life', city: 'Mumbai', lat: 19.08, lon: 72.88, day: 4, time: '7:00 PM', topic: 'Doubt' },
    { name: 'St. Mark’s', city: 'Cape Town', lat: -33.92, lon: 18.42, day: 2, time: '7:00 PM', topic: 'Courage' },
    { name: 'Bethel', city: 'Jakarta', lat: -6.2, lon: 106.85, day: 6, time: '4:00 PM', topic: 'Forgiveness' },
  ];

  const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tilt = 18;
  let rot = $state(-20);
  let dragging = $state(false);
  let sx = 0, sr = 0;

  // Countries that host at least one circle (tinted on the globe).
  const hostCounts = (() => {
    const counts = {};
    for (const c of CHURCHES) {
      const i = countries.findIndex((f) => geoContains(f, [c.lon, c.lat]));
      if (i >= 0) counts[i] = (counts[i] || 0) + 1;
    }
    return counts;
  })();
  const hostOne = Object.keys(hostCounts).filter((i) => hostCounts[i] === 1).map((i) => countries[i]);
  const hostTwo = Object.keys(hostCounts).filter((i) => hostCounts[i] > 1).map((i) => countries[i]);

  const R = $derived(size / 2);
  const geo = $derived.by(() => {
    const proj = geoOrthographic().scale(R - 1).translate([R, R]).rotate([rot, -tilt]).clipAngle(90).precision(0.6);
    const path = geoPath(proj);
    const center = [-rot, tilt];
    const pins = CHURCHES.map((c, k) => {
      const z = Math.cos(geoDistance([c.lon, c.lat], center));
      const xy = proj([c.lon, c.lat]) || [-99, -99];
      const vis = z > 0.05 ? Math.min(1, z * 2) : 0;
      return { x: xy[0], y: xy[1], o: vis, z, c, k };
    });
    let best = null;
    for (const p of pins) if (p.z > 0.3 && (!best || p.z > best.z)) best = p;
    return {
      grat: path(geoGraticule10()) || '',
      land: path(land) || '',
      borders: path(borders) || '',
      hostOne: path({ type: 'FeatureCollection', features: hostOne }) || '',
      hostTwo: path({ type: 'FeatureCollection', features: hostTwo }) || '',
      pins,
      best,
    };
  });

  const D = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
  const label = $derived.by(() => {
    const b = geo.best;
    if (!labels || !b) return null;
    return { x: Math.max(0, Math.min(b.x + 14, size - 190)), y: b.y - 78, name: `${b.c.name}, ${b.c.city}`, when: `${D[b.c.day]} · ${b.c.time}`, topic: b.c.topic };
  });

  $effect(() => {
    if (reduceMotion) return;
    const t = setInterval(() => { if (!dragging) rot += 0.4; }, 60);
    return () => clearInterval(t);
  });

  function down(e) { sx = e.clientX; sr = rot; dragging = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {} }
  function move(e) { if (dragging) rot = sr + (e.clientX - sx) * 0.4; }
  function up() { dragging = false; }
</script>

<div class="globe3" style="width:{size}px; height:{size}px">
  <div class="globe3-sphere" style="cursor:{dragging ? 'grabbing' : 'grab'}" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
    <svg width={size} height={size} viewBox="0 0 {size} {size}" aria-label="A globe of circles around the world" role="img">
      <path d={geo.grat} fill="none" stroke="rgba(47,42,38,.10)" stroke-width="0.6" />
      <path d={geo.land} fill="#e9dcbf" />
      <path d={geo.hostOne} fill="#e7c8b6" />
      <path d={geo.hostTwo} fill="#dcae98" />
      <path d={geo.borders} fill="none" stroke="#293d35" stroke-width="0.6" stroke-linejoin="round" />
      <path d={geo.land} fill="none" stroke="#293d35" stroke-width="1.1" stroke-linejoin="round" />
    </svg>
  </div>
  <div class="globe3-rim"></div>
  {#each geo.pins as p (p.k)}
    {#if p.o > 0}
      <span class="globe3-pin" style="left:{p.x}px; top:{p.y}px; opacity:{p.o}">
        <span class="pin-ring" style="animation-delay:{(-p.k * 0.37).toFixed(2)}s"></span>
        <span class="pin-dot"></span>
      </span>
    {/if}
  {/each}
  {#if label}
    <div class="globe3-label" style="left:{label.x}px; top:{label.y}px">
      <span class="gl-name">{label.name}</span>
      <span class="gl-when">{label.when}</span>
      <span class="gl-topic">{label.topic}</span>
    </div>
  {/if}
</div>

<style>
  .globe3 { position: relative; flex-shrink: 0; }
  .globe3-sphere { position: absolute; inset: 0; border-radius: 50%; overflow: hidden; touch-action: none; background: radial-gradient(circle at 34% 28%, #fffdf7 0%, #f1e7d1 55%, #dfcda6 100%); }
  .globe3-sphere svg { display: block; overflow: visible; }
  .globe3-rim { position: absolute; inset: 0; border-radius: 50%; border: 1.8px solid #2f2a26; box-sizing: border-box; pointer-events: none; }
  .globe3-pin { position: absolute; width: 0; height: 0; pointer-events: none; }
  .pin-ring { position: absolute; left: -11px; top: -11px; width: 22px; height: 22px; border-radius: 50%; border: 2px solid #8a4145; box-sizing: border-box; animation: pinpulse 2.4s ease-out infinite; }
  .pin-dot { position: absolute; left: -5px; top: -5px; width: 10px; height: 10px; border-radius: 50%; background: #8a4145; border: 1.5px solid #fffdf7; box-sizing: border-box; }
  .globe3-label { position: absolute; background: #fffdf7; border: 1.5px solid #2f2a26; border-radius: 12px 12px 12px 3px; padding: 8px 12px; white-space: nowrap; pointer-events: none; box-shadow: 0 2px 0 rgba(47,42,38,.12); display: flex; flex-direction: column; gap: 1px; }
  .gl-name { font-family: Fraunces, Georgia, serif; font-size: 15px; color: #293d35; }
  .gl-when { font-size: 12px; color: #5c594f; }
  .gl-topic { font-size: 12px; font-weight: 600; color: #8a4145; }
  @keyframes pinpulse { 0% { transform: scale(.45); opacity: .9; } 100% { transform: scale(1.6); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pin-ring { animation: none; } }
</style>
