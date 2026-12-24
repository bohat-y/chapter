<script>
  // The arch you knock at. Outside: lanterns, a swaying sign, light in the gap between the
  // doors. Inside: this circle's people around a table, with a seat kept for you.
  // The parent directs it: knock() → open() → enter(). Tapping hurries it along.
  import { lasts } from './taste.svelte.js';
  import Figure from './Figure.svelte';
  let { sign = '', kicker = '', seats = [], greeting = '', k = 1, ajar = false } = $props();

  let ring = $state.raw(), pair = $state.raw(), left = $state.raw(), right = $state.raw(), board = $state.raw();
  let leak = $state.raw(), dusk = $state.raw(), spill = $state.raw(), hello = $state.raw(), scene = $state.raw(), within = $state.raw();
  const seat = $derived(seats.length > 3 ? 62 : 74);
  const words = $state([]);
  const shades = $state([]);
  let looking = $state(false); // the people inside heard you
  let glad = $state(false);
  let seated = $state(false);
  let past = $state(false); // we have walked through the doors

  const STONES = [
    ['M65 302L43 302A152 152 0 0 1 52.2 250L72.8 257.5A130 130 0 0 0 65 302Z', '#d8c6a2'], ['M72.8 257.5L52.2 250A152 152 0 0 1 78.6 204.3L95.4 218.4A130 130 0 0 0 72.8 257.5Z', '#e2d3b4'],
    ['M95.4 218.4L78.6 204.3A152 152 0 0 1 119 170.4L130 189.4A130 130 0 0 0 95.4 218.4Z', '#cfbb94'], ['M130 189.4L119 170.4A152 152 0 0 1 168.6 152.3L172.4 174A130 130 0 0 0 130 189.4Z', '#dccaa8'],
    ['M172.4 174L167.4 145.4A159 159 0 0 1 222.6 145.4L217.6 174A130 130 0 0 0 172.4 174Z', '#e8dabb'], ['M217.6 174L221.4 152.3A152 152 0 0 1 271 170.4L260 189.4A130 130 0 0 0 217.6 174Z', '#e2d3b4'],
    ['M260 189.4L271 170.4A152 152 0 0 1 311.4 204.3L294.6 218.4A130 130 0 0 0 260 189.4Z', '#cfbb94'], ['M294.6 218.4L311.4 204.3A152 152 0 0 1 337.8 250L317.2 257.5A130 130 0 0 0 294.6 218.4Z', '#dccaa8'],
    ['M317.2 257.5L337.8 250A152 152 0 0 1 347 302L325 302A130 130 0 0 0 317.2 257.5Z', '#d8c6a2'],
  ];
  const TINTS = ['#d8c6a2', '#e2d3b4', '#cfbb94', '#dccaa8'];
  const COURSES = [[302, 41.8, 1], [343.8, 27.5, 0], [371.3, 41.8, 1], [413.1, 27.5, 0], [440.6, 41.8, 1], [482.4, 29.6, 0]];
  const GRAIN = [[10.2, 47.6], [42.8, 54.6], [75.2, 48.6], [107.8, 55.6]];

  let live = [];
  let hurry = false;
  function run(el, frames, options) {
    if (!el) return Promise.resolve();
    const animation = el.animate(frames, { fill: 'forwards', easing: 'ease-out', ...options, duration: lasts(options.duration), delay: lasts(options.delay ?? 0) });
    live.push(animation);
    if (hurry) animation.finish();
    return animation.finished.catch(() => {});
  }
  // A pause that also ends early when someone taps.
  const wait = (ms) => run(scene, [{ opacity: 1 }, { opacity: 1 }], { duration: ms });
  export function skip() {
    hurry = true;
    for (const a of live) if (a.playState === 'running') a.finish();
  }

  export async function knock() {
    live = [];
    hurry = false;
    for (const hit of [0, 1]) {
      run(ring, [{ transform: 'scaleY(1)', easing: 'cubic-bezier(.2,.7,.4,1)' }, { transform: 'scaleY(.3)', offset: 0.58, easing: 'cubic-bezier(.7,0,1,.7)' }, { transform: 'scaleY(1.05)', offset: 0.86 }, { transform: 'scaleY(1)' }], { duration: 340 });
      await wait(292);
      try { navigator.vibrate?.(14); } catch {}
      run(pair, [{ transform: 'none' }, { transform: 'translate(-1.6px, 0.6px)', offset: 0.3 }, { transform: 'translate(0.9px, 0)', offset: 0.65 }, { transform: 'none' }], { duration: 190 });
      run(board, [{ rotate: '0deg' }, { rotate: `${hit ? -1.6 : 1.8}deg` }, { rotate: '-.6deg' }, { rotate: '0deg' }], { duration: 520 });
      run(leak, [{ opacity: 0.5 }, { opacity: 0.95 }, { opacity: 0.5 }], { duration: 300 });
      run(words[hit], [{ opacity: 0, transform: 'translate(0, 8px) scale(.6)' }, { opacity: 1, transform: 'none', offset: 0.28, easing: 'linear' }, { opacity: 1, transform: 'translate(3px, -5px)', offset: 0.6 }, { opacity: 0, transform: 'translate(7px, -16px)' }], { duration: 900 });
      await wait(hit ? 190 : 120);
    }
    looking = true;
  }

  // Closed again after something went wrong (no connection, circle full).
  export function reset() {
    for (const a of live) a.cancel();
    live = [];
    looking = glad = seated = past = false;
  }

  // One door turned on its hinge, seen from the middle of the doorway. Each carries its own
  // perspective, because nested 3D is where browsers disagree.
  const turned = (side, degrees) => `translate(${side * -130}px, -34px) perspective(620px) translate(${side * 130}px, 34px) rotateY(${side * degrees}deg)`;
  // When cubic-bezier(.45,0,.2,1) has covered this much of the way.
  function moment(way) {
    let a = 0, b = 1, u = 0.5;
    for (let i = 0; i < 24; i++, u = (a + b) / 2) if (3 * (1 - u) * u * u + u ** 3 < way) a = u; else b = u;
    return 3 * (1 - u) ** 2 * u * 0.45 + 3 * (1 - u) * u * u * 0.2 + u ** 3;
  }

  export async function open() {
    // The latch gives, the doors hang for a moment, then swing with their own weight.
    const swing = (side, over, rest) => [
      { transform: turned(side, 0), easing: 'cubic-bezier(.2,.8,.4,1)' },
      { transform: turned(side, 6), offset: 0.15, easing: 'linear' },
      { transform: turned(side, 8), offset: 0.23, easing: 'cubic-bezier(.45,0,.2,1)' },
      { transform: turned(side, over), offset: 0.84, easing: 'ease-in-out' },
      { transform: turned(side, rest) },
    ];
    // Past this angle we look at the other side of the door.
    const flip = (over) => 0.23 + 0.61 * moment((78 - 8) / (over - 8));
    const leaf = (el, side, over, rest, options) => {
      const [near, far] = el.children;
      const offset = flip(over);
      run(el, swing(side, over, rest), options);
      run(near, [{ opacity: 1 }, { opacity: 1, offset }, { opacity: 0, offset }, { opacity: 0 }], { ...options, fill: 'both' });
      run(far, [{ opacity: 0 }, { opacity: 0, offset }, { opacity: 1, offset }, { opacity: 1 }], { ...options, fill: 'both' });
    };
    // The light in the gap is gone before the doors show who sits behind them.
    run(leak, [{ opacity: 0.6, transform: 'scaleX(1)' }, { opacity: 1, transform: 'scaleX(3)', offset: 0.5 }, { opacity: 0, transform: 'scaleX(8)' }], { duration: 520 });
    run(dusk, [{ opacity: 1 }, { opacity: 0 }], { duration: 1000, delay: 200 });
    run(spill, [{ opacity: 0, transform: 'scaleY(.1)' }, { opacity: 1, transform: 'none' }], { duration: 1100, delay: 260 });
    for (const s of shades) run(s, [{ opacity: 0 }, { opacity: 0.34, offset: 0.5 }, { opacity: 0.12 }], { duration: 1500 });
    leaf(left, -1, 117, 112, { duration: 1500 });
    leaf(right, 1, 114, 110, { duration: 1560, delay: 90 });
    await wait(720);
    glad = true;
    run(hello, [{ opacity: 0, transform: 'translateY(8px) scale(.7)' }, { opacity: 1, transform: 'translateY(-2px) scale(1.05)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 420 });
    await wait(820);
  }

  // You take your seat, and we go in after you.
  export async function enter() {
    seated = true;
    if (seats.some((s) => s.you)) await wait(560);
    run(hello, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 });
    // What doesn't come along into the notebook fades on the way in.
    for (const el of scene.querySelectorAll('.lamp-swing, .candle, .places')) run(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 420 });
    // The doors too, and then they go: photographing them this close up, for the change to the
    // notebook, holds the picture for half a second on a big screen.
    run(pair, [{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: 430 }).then(() => (past = seated));
    run(within, [{ transform: 'none' }, { transform: 'scale(.47)' }], { duration: 950, easing: 'cubic-bezier(.6,0,.25,1)' });
    await run(scene, [{ transform: 'none' }, { transform: 'scale(3.2)' }], { duration: 950, easing: 'cubic-bezier(.6,0,.25,1)' });
  }
</script>

{#snippet lantern(x)}
  <svg class="lantern" style="left: {x}px" width="34" height="66" viewBox="0 0 34 66">
    <circle class="flicker" cx="17" cy="38" r="26" fill="#ffd98a" opacity=".24" />
    <g stroke="#2f2a26" stroke-width="1.5" stroke-linejoin="round"><path d="M3 10h14v6" fill="none" /><path d="M10 22h14l3 6H7z" fill="#3a3330" /><path class="flicker" d="M9 28h16v20H9z" fill="#ffe2a0" /><path d="M17 28v20M9 38h16" fill="none" stroke-width="1" /><path d="M7 48h20l-3 5H10z" fill="#3a3330" /><path d="M17 16v6M14 18l3-3 3 3M17 53v5" fill="none" /></g>
  </svg>
{/snippet}
{#snippet plant(x)}
  <svg class="plant" style="left: {x}px" width="48" height="64" viewBox="0 0 48 64">
    <g stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"><g class="leaves"><path d="M24 40C14 34 6 22 8 12c8 4 14 14 16 28z" fill="#6f8f6a" /><path d="M24 40c10-6 18-18 16-28-8 4-14 14-16 28z" fill="#5c7a56" /><path d="M24 40c-4-12-2-26 2-34 5 8 6 22-2 34z" fill="#7d9c74" /><path d="M24 40c-8-2-16-6-20-12 8-2 16 2 20 12z" fill="#5c7a56" /></g><path d="M10 40h28l-4 22H14z" fill="#b5653e" /><path d="M8 38h32v6H8z" fill="#c47450" /></g>
  </svg>
{/snippet}
{#snippet strap(y)}
  <rect x="0" y={y} width="96.2" height="9" rx="2" fill="#3a3330" stroke="#2f2a26" /><circle cx="96.2" cy={y + 4.5} r="6.5" fill="#3a3330" stroke="#2f2a26" /><circle cx="96.2" cy={y + 4.5} r="2.2" fill="#8a5a3c" />
  {#each [10, 25, 40, 55, 70, 85] as x}<circle cx={x} cy={y + 4.5} r="1.5" fill="#9b938c" />{/each}
{/snippet}
{#snippet front(hand)}
  <svg width="130" height="340" viewBox="0 0 130 340">
    <rect width="130" height="340" fill="#8a5a3c" />
    <path d="M32.5 0V340M65 0V340M97.5 0V340" stroke="#5e3c27" stroke-width="1.3" />
    {#each GRAIN as [x, y]}{#each [0, 108.8, 163.2, 251.6] as d}<path d="M{x} {y + d}q4 -3 8 0t8 0" fill="none" stroke="#74492f" />{/each}{/each}
    <rect y="316" width="130" height="18" fill="#74492f" stroke="#5e3c27" stroke-width="1.2" />
    <g transform={hand === 'left' ? null : 'translate(130 0) scale(-1 1)'}>{@render strap(97.5)}{@render strap(253.9)}</g>
    {#if hand === 'left'}
      <path d="M130 0V340" stroke="#0004" stroke-width="4" />
      <circle cx="114" cy="180.2" r="6" fill="#3a3330" stroke="#2f2a26" />
      <g class="ring" bind:this={ring}><circle cx="114" cy="191.2" r="10" fill="none" stroke="#2f2a26" stroke-width="4.6" /><circle cx="114" cy="191.2" r="10" fill="none" stroke="#c39a45" stroke-width="2.8" /></g>
    {:else}
      <path d="M0 0V340" stroke="#0004" stroke-width="4" /><rect x="12.5" y="166.2" width="7" height="30" rx="3.5" fill="#b08a3c" stroke="#2f2a26" stroke-width="1.2" />
    {/if}
    <path d={hand === 'left' ? 'M0 130A130 130 0 0 1 130 0L130 340L0 340Z' : 'M0 0A130 130 0 0 1 130 130L130 340L0 340Z'} fill="none" stroke="#2f2a26" stroke-width="3.6" />
  </svg>
{/snippet}
{#snippet back(hand)}
  <svg width="130" height="340" viewBox="0 0 130 340">
    <rect width="130" height="340" fill="#7a4e33" /><path d="M32.5 0V340M65 0V340M97.5 0V340" stroke="#5a3a26" stroke-width="1.2" />
    <g fill="#8a5a3c" stroke="#4a2f1f" stroke-width="1.2"><rect x="4" y="93" width="122" height="18" /><rect x="4" y="249.4" width="122" height="18" /><path d="M6 249.4L124 111L124 129L6 267.4Z" /></g>
    {#each [[12, 102], [118, 102], [12, 258.4], [118, 258.4]] as [x, y]}<circle cx={x} cy={y} r="1.8" fill="#9b938c" />{/each}
    <path d={hand === 'left' ? 'M0 0A130 130 0 0 1 130 130L130 340L0 340Z' : 'M0 130A130 130 0 0 1 130 0L130 340L0 340Z'} fill="none" stroke="#2f2a26" stroke-width="3.6" />
  </svg>
{/snippet}

<div class="arch" class:ajar style="--k: {k}; --seat: {seat}px; --candle: {seats.length % 2 ? seat / 2 : 0}px" aria-hidden="true">
  <div class="arch-in" bind:this={scene}>
    {#if kicker}<p class="arch-kicker">{kicker}</p>{/if}
    <div class="arch-sign" bind:this={board}>
      <div><svg width="120" height="22" viewBox="0 0 120 22"><path d="M20 22L60 2l40 20" fill="none" stroke="#2f2a26" stroke-width="1.6" /><circle cx="60" cy="3" r="3" fill="#2f2a26" /></svg><b class:long={sign.length > 18}>{sign}</b></div>
    </div>

    <div class="inside">
      <div class="within" bind:this={within}>
        <i class="wall"></i>
        <div class="lamp-swing"><i class="lamp-light"></i><i class="lamp-cord"></i><i class="lamp-shade"></i></div>
        <i class="floor"></i>
        <div class="seats">
          {#each seats as s, i (s.id)}
            <span class="seat" class:you={s.you} class:seated>
              {#if !s.you || seated || ajar}<Figure look={s.look} size={seat} shade={!!s.you} enter={!!s.you} scene={glad && !s.you ? 'hop' : looking && !glad ? 'heard' : ''} delay={glad ? i * 120 : 0} />{/if}
            </span>
          {/each}
        </div>
        <svg class="bench" width="248" height="62" viewBox="0 0 248 62">
          <g stroke="#2f2a26" stroke-width="1.5"><path d="M20 30h16v30H20zM212 30h16v30h-16z" fill="#8a5a33" /><rect x="3" y="1" width="242" height="13" rx="4" fill="#d9b079" /><rect x="3" y="12" width="242" height="21" rx="3" fill="#ba8b59" /></g>
          <path d="M66 1v12M152 1v12" stroke="#a5743f" stroke-width="1" />
        </svg>
        <div class="places">{#each seats as s (s.id)}<span class:you={s.you} class:seated={seated || ajar}>{s.name}</span>{/each}</div>
        <svg class="candle" width="16" height="30" viewBox="0 0 16 30"><circle class="flicker" cx="8" cy="6" r="9" fill="#ffd98a" opacity=".4" /><ellipse cx="8" cy="28" rx="7" ry="2.2" fill="#c9a24a" stroke="#2f2a26" /><path d="M5 12h6v16H5z" fill="#f8f0dd" stroke="#2f2a26" /><path class="flame" d="M8 4q4 4 0 8q-4-4 0-8z" fill="#ffc94a" stroke="#d2862a" stroke-width=".8" /></svg>
        <i class="dusk" bind:this={dusk}></i>
      </div>
      <p class="hello" bind:this={hello}>{greeting}</p>
    </div>

    <i class="spill" bind:this={spill}></i>
    <svg class="stones" width="390" height="540" viewBox="0 0 390 540">
      <g stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round">
        {#each STONES as [d, fill]}<path {d} {fill} />{/each}
        {#each COURSES as [y, h, wide], i}<rect x={wide ? 36.4 : 43} {y} width={wide ? 28.6 : 22} height={h} fill={TINTS[i % 4]} /><rect x="325" {y} width={wide ? 28.6 : 22} height={h} fill={TINTS[(i + 2) % 4]} />{/each}
        <path d="M52 512h286v10H52z" fill="#cdb993" /><path d="M36 522h318v12H36z" fill="#bfa984" />
      </g>
    </svg>
    {@render lantern(4)}{@render lantern(352)}{@render plant(2)}{@render plant(340)}

    <div class="doors" hidden={past}>
      <div class="pair" bind:this={pair}>
        <div class="leaf left" bind:this={left}><div class="panel near">{@render front('left')}<i bind:this={shades[0]}></i></div><div class="panel far">{@render back('left')}<i bind:this={shades[1]}></i></div></div>
        <div class="leaf right" bind:this={right}><div class="panel near">{@render front('right')}<i bind:this={shades[2]}></i></div><div class="panel far">{@render back('right')}<i bind:this={shades[3]}></i></div></div>
      </div>
    </div>
    <i class="leak" bind:this={leak}></i>
    <span class="knock" bind:this={words[0]}>knock</span><span class="knock two" bind:this={words[1]}>knock</span>
  </div>
</div>
