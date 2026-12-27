<script>
  // The arch you knock at. Outside: lanterns, a swaying sign, light in the gap between the
  // doors. Inside: this group's people around a table, with a seat kept for you.
  // The parent directs it: knock() → open() → enter(). Tapping hurries it along.
  //
  // It has to feel quick: every part starts fast and settles softly, and the next one begins
  // before the last has come to rest. In all about a second and a half.
  //
  // Everything that moves is a layer of its own that only slides, turns, grows or fades, so
  // the graphics chip moves it alone. Nothing is repainted on the way.
  import { flushSync } from 'svelte';
  import { lasts } from './taste.svelte.js';
  import Figure from './Figure.svelte';
  import Thing from './Thing.svelte';
  let {
    sign = '',
    kicker = '',
    seats = [],
    greeting = '',
    x = 0,
    y = 0,
    k = 1,
    ajar = false,
    moving = false,
  } = $props();

  let ring = $state.raw(),
    pair = $state.raw(),
    left = $state.raw(),
    right = $state.raw(),
    board = $state.raw();
  let leak = $state.raw(),
    dusk = $state.raw(),
    spill = $state.raw(),
    hello = $state.raw(),
    clock = $state.raw();
  let inner = $state.raw(),
    outer = $state.raw(),
    scenery = $state.raw(),
    party = $state.raw(),
    legs = $state.raw();
  // The room inside is drawn at the size it has once you are in: 1.5 times as large as from the porch.
  const NEAR = 1.5;
  const pitch = $derived((seats.length > 3 ? 62 : 74) * NEAR);
  const face = $derived(pitch * (innerWidth < 960 ? 0.92 : 1.03)); // as big beside each other as at the table in the notebook
  // The same things in the same places as on the table in the notebook.
  const things = $derived(seats.length > 3 ? { 1: 'cup', 3: 'candle' } : { 1: 'cup', 2: 'candle' });
  const words = $state([]);
  const shades = $state([]);
  let looking = $state(false); // the people inside heard you
  let glad = $state(false);
  let seated = $state(false);

  const STONES = [
    ['M65 302L43 302A152 152 0 0 1 52.2 250L72.8 257.5A130 130 0 0 0 65 302Z', '#d8c6a2'],
    ['M72.8 257.5L52.2 250A152 152 0 0 1 78.6 204.3L95.4 218.4A130 130 0 0 0 72.8 257.5Z', '#e2d3b4'],
    ['M95.4 218.4L78.6 204.3A152 152 0 0 1 119 170.4L130 189.4A130 130 0 0 0 95.4 218.4Z', '#cfbb94'],
    ['M130 189.4L119 170.4A152 152 0 0 1 168.6 152.3L172.4 174A130 130 0 0 0 130 189.4Z', '#dccaa8'],
    ['M172.4 174L167.4 145.4A159 159 0 0 1 222.6 145.4L217.6 174A130 130 0 0 0 172.4 174Z', '#e8dabb'],
    ['M217.6 174L221.4 152.3A152 152 0 0 1 271 170.4L260 189.4A130 130 0 0 0 217.6 174Z', '#e2d3b4'],
    ['M260 189.4L271 170.4A152 152 0 0 1 311.4 204.3L294.6 218.4A130 130 0 0 0 260 189.4Z', '#cfbb94'],
    ['M294.6 218.4L311.4 204.3A152 152 0 0 1 337.8 250L317.2 257.5A130 130 0 0 0 294.6 218.4Z', '#dccaa8'],
    ['M317.2 257.5L337.8 250A152 152 0 0 1 347 302L325 302A130 130 0 0 0 317.2 257.5Z', '#d8c6a2'],
  ];
  const TINTS = ['#d8c6a2', '#e2d3b4', '#cfbb94', '#dccaa8'];
  const COURSES = [
    [302, 41.8, 1],
    [343.8, 27.5, 0],
    [371.3, 41.8, 1],
    [413.1, 27.5, 0],
    [440.6, 41.8, 1],
    [482.4, 29.6, 0],
  ];
  const GRAIN = [
    [10.2, 47.6],
    [42.8, 54.6],
    [75.2, 48.6],
    [107.8, 55.6],
  ];
  const ARCH = { left: 'M0 130A130 130 0 0 1 130 0V340H0Z', right: 'M0 0A130 130 0 0 1 130 130V340H0Z' };

  let live = [];
  let hurry = false;
  function run(el, frames, options) {
    if (!el) return Promise.resolve();
    const animation = el.animate(frames, {
      fill: 'both',
      easing: 'ease-out',
      ...options,
      duration: lasts(options.duration),
      delay: lasts(options.delay ?? 0),
    });
    live.push(animation);
    if (hurry) animation.finish();
    return animation.finished.catch(() => {});
  }
  // A pause that also ends early when someone taps.
  const wait = (ms) => (ms > 0 ? run(clock, [{ opacity: 0 }, { opacity: 0 }], { duration: ms }) : null);
  export function skip() {
    hurry = true;
    for (const a of live) if (a.playState === 'running') a.finish();
  }

  export async function knock() {
    live = [];
    hurry = false;
    for (const hit of [0, 1]) {
      run(
        ring,
        [
          { transform: 'scaleY(1)', easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: 'scaleY(.3)', offset: 0.45, easing: 'cubic-bezier(.7,0,1,.7)' },
          { transform: 'scaleY(1.05)', offset: 0.75 },
          { transform: 'scaleY(1)' },
        ],
        { duration: 150 },
      );
      await wait(110);
      try {
        navigator.vibrate?.(14);
      } catch {}
      run(
        pair,
        [
          { transform: 'none' },
          { transform: 'translate(-1.6px, 0.6px)', offset: 0.3 },
          { transform: 'translate(0.9px, 0)', offset: 0.65 },
          { transform: 'none' },
        ],
        { duration: 140 },
      );
      run(board, [{ rotate: '0deg' }, { rotate: `${hit ? -1.6 : 1.8}deg` }, { rotate: '-.6deg' }, { rotate: '0deg' }], {
        duration: 400,
      });
      run(leak, [{ opacity: 0.5 }, { opacity: 0.95 }, { opacity: 0.5 }], { duration: 180 });
      run(
        words[hit],
        [
          { opacity: 0, transform: 'translate(0, 8px) scale(.6)' },
          { opacity: 1, transform: 'none', offset: 0.3, easing: 'linear' },
          { opacity: 1, transform: 'translate(2px, -2px)', offset: 0.65 },
          { opacity: 0, transform: 'translate(3px, -4px)' },
        ],
        { duration: 230 },
      );
      await wait(hit ? 30 : 50);
    }
    looking = true;
  }

  // Closed again after something went wrong (no connection, group full).
  export function reset() {
    for (const a of live) a.cancel();
    live = [];
    looking = glad = seated = false;
  }

  // One door turned on its hinge, seen from the middle of the doorway. Each carries its own
  // perspective, because nested 3D is where browsers disagree.
  const turned = (side, degrees) =>
    `translate(${side * -130}px, -34px) perspective(620px) translate(${side * 130}px, 34px) rotateY(${side * degrees}deg)`;
  // When cubic-bezier(.35,0,.15,1) has covered this much of the way.
  function moment(way) {
    let a = 0,
      b = 1,
      u = 0.5;
    for (let i = 0; i < 24; i++, u = (a + b) / 2)
      if (3 * (1 - u) * u * u + u ** 3 < way) a = u;
      else b = u;
    return 3 * (1 - u) ** 2 * u * 0.35 + 3 * (1 - u) * u * u * 0.15 + u ** 3;
  }

  export async function open() {
    // The latch gives, then the doors swing with their own weight.
    const swing = (side, over, rest) => [
      { transform: turned(side, 0), easing: 'ease-out' },
      { transform: turned(side, 6), offset: 0.08, easing: 'cubic-bezier(.35,0,.15,1)' },
      { transform: turned(side, over), offset: 0.74, easing: 'ease-in-out' },
      { transform: turned(side, rest) },
    ];
    // Past this angle we look at the other side of the door.
    const flip = (over) => 0.08 + 0.66 * moment((78 - 6) / (over - 6));
    const leaf = (el, side, over, rest, options) => {
      const [near, far] = el.children;
      const offset = flip(over);
      run(el, swing(side, over, rest), options);
      run(near, [{ opacity: 1 }, { opacity: 1, offset }, { opacity: 0, offset }, { opacity: 0 }], {
        ...options,
        easing: 'linear',
      });
      run(far, [{ opacity: 0 }, { opacity: 0, offset }, { opacity: 1, offset }, { opacity: 1 }], {
        ...options,
        easing: 'linear',
      });
    };
    // The light in the gap is gone before the doors show who sits behind them.
    run(
      leak,
      [
        { opacity: 0.6, transform: 'scaleX(1)' },
        { opacity: 1, transform: 'scaleX(3)', offset: 0.5 },
        { opacity: 0, transform: 'scaleX(8)' },
      ],
      { duration: 170 },
    );
    run(dusk, [{ opacity: 1 }, { opacity: 0 }], { duration: 340, delay: 40 });
    run(
      spill,
      [
        { opacity: 0, transform: 'scaleY(.1)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 420, delay: 70 },
    );
    for (const s of shades)
      run(s, [{ opacity: 0 }, { opacity: 0.34, offset: 0.5 }, { opacity: 0.12 }], { duration: 560 });
    leaf(left, -1, 117, 112, { duration: 560, easing: 'linear' });
    leaf(right, 1, 114, 110, { duration: 590, delay: 30, easing: 'linear' });
    run(
      hello,
      [
        { opacity: 0, transform: 'translate(-50%, 14px) scale(.8)' },
        { opacity: 1, transform: 'translate(-50%, -2px) scale(1.04)', offset: 0.6 },
        { opacity: 1, transform: 'translate(-50%, 0)' },
      ],
      { duration: 280, delay: 150 },
    );
    await wait(130);
    glad = true;
    await wait(230);
  }

  // You walk in and take your seat, and the table goes with you to its place in the notebook,
  // all in one movement. The notebook is there already, still clear as glass.
  const WALK = 820,
    LIFT = 340; // the table leaves the floor while you are still walking
  export async function enter() {
    flushSync(() => (seated = true)); // the table is as tall as who sits at it, so before measuring
    const step = { duration: WALK, easing: 'cubic-bezier(.3,0,.1,1)' };
    const wide = Math.max(3.4, (1.5 * innerWidth) / (260 * k));
    const table = document.querySelector('.room .council');
    const fly = table && flight(table);
    run(hello, [{ opacity: ajar ? 0 : 1 }, { opacity: 0 }], { duration: 200, delay: 200 });
    run(inner, [{ transform: `scale(${1 / NEAR})` }, { transform: 'scale(1)' }], step);
    run(outer, [{ transform: 'scale(1)' }, { transform: `scale(${wide})` }], step);
    run(outer, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: WALK * 0.24 });
    // The room is gone before the notebook shows, and the legs before they would cross it.
    run(scenery, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay: LIFT - 30 });
    run(legs, [{ opacity: 1 }, { opacity: 0 }], { duration: 130, delay: LIFT });
    // The table in here and the table in there show the same people. One fades into the other
    // while both travel the same way, so you see one table move.
    run(table, [{ opacity: 0 }, { opacity: 1 }], { duration: 90, delay: WALK * 0.76 });
    run(party, [{ opacity: 1 }, { opacity: 0 }], { duration: 90, delay: WALK * 0.82 });
    if (fly) {
      const way = { duration: WALK - LIFT, delay: LIFT, easing: 'cubic-bezier(.3,0,.1,1)' };
      run(party, fly.party, way);
      run(table, fly.table, way);
    }
    await wait(LIFT);
    document.documentElement.classList.add('landing');
    await wait(WALK - LIFT);
    for (const move of table?.getAnimations() ?? []) move.cancel();
    if (table) table.style.transformOrigin = '';
  }

  // From where the table in here will be drawn once you are in, to where it is in the notebook.
  function flight(table) {
    const mine = [...party.querySelectorAll('li')].at(-1);
    const theirs = [...table.querySelectorAll('.council-seats > li')];
    const same = theirs.find((li) =>
      seats.at(-1).you ? li.querySelector('.you') : li.dataset.who === seats.at(-1).id,
    );
    if (!same) return null;
    const middle = (li) => {
      const r = li.getBoundingClientRect(),
        p = li.closest('.party, .council').querySelector('.plank').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: p.top, w: r.width };
    };
    // Now it is still further off: measured in its own size, and put where it ends up.
    const whole = inner.getBoundingClientRect(),
      own = party.getBoundingClientRect(),
      now = whole.width / inner.offsetWidth;
    const m = middle(mine),
      b = middle(same),
      box = table.getBoundingClientRect();
    const a = {
      x: x + (inner.offsetLeft + (m.x - whole.left) / now) * k,
      y: y + (inner.offsetTop + (m.y - whole.top) / now) * k,
      w: (m.w / now) * k,
    };
    const big = a.w / b.w;
    table.style.transformOrigin = `${b.x - box.left}px ${b.y - box.top}px`;
    party.style.transformOrigin = `${(m.x - own.left) / now}px ${(m.y - own.top) / now}px`;
    return {
      party: [
        { transform: 'none' },
        { transform: `translate(${(b.x - a.x) / k}px, ${(b.y - a.y) / k}px) scale(${1 / big})` },
      ],
      table: [{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${big})` }, { transform: 'none' }],
    };
  }
</script>

{#snippet lantern(x)}
  <i class="glow flicker" style="left: {x - 9}px"></i>
  <svg class="lantern" style="left: {x}px" width="34" height="66" viewBox="0 0 34 66">
    <g stroke="#2f2a26" stroke-width="1.5" stroke-linejoin="round">
      <path d="M3 10h14v6" fill="none" /><path d="M10 22h14l3 6H7z" fill="#3a3330" /><path
        d="M9 28h16v20H9z"
        fill="#ffe2a0"
      /><path d="M17 28v20M9 38h16" fill="none" stroke-width="1" /><path d="M7 48h20l-3 5H10z" fill="#3a3330" /><path
        d="M17 16v6M14 18l3-3 3 3M17 53v5"
        fill="none"
      />
    </g>
  </svg>
{/snippet}
{#snippet plant(x)}
  <svg class="plant leaves" style="left: {x}px" width="48" height="64" viewBox="0 0 48 64">
    <g stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round">
      <path d="M24 40C14 34 6 22 8 12c8 4 14 14 16 28z" fill="#6f8f6a" /><path
        d="M24 40c10-6 18-18 16-28-8 4-14 14-16 28z"
        fill="#5c7a56"
      /><path d="M24 40c-4-12-2-26 2-34 5 8 6 22-2 34z" fill="#7d9c74" /><path
        d="M24 40c-8-2-16-6-20-12 8-2 16 2 20 12z"
        fill="#5c7a56"
      />
    </g>
  </svg>
  <svg class="plant" style="left: {x}px" width="48" height="64" viewBox="0 0 48 64">
    <g stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round">
      <path d="M10 40h28l-4 22H14z" fill="#b5653e" /><path d="M8 38h32v6H8z" fill="#c47450" />
    </g>
  </svg>
{/snippet}
{#snippet strap(y)}
  <rect x="0" {y} width="96.2" height="9" rx="2" fill="#3a3330" stroke="#2f2a26" /><circle
    cx="96.2"
    cy={y + 4.5}
    r="6.5"
    fill="#3a3330"
    stroke="#2f2a26"
  /><circle cx="96.2" cy={y + 4.5} r="2.2" fill="#8a5a3c" />
  {#each [10, 25, 40, 55, 70, 85] as x}<circle cx={x} cy={y + 4.5} r="1.5" fill="#9b938c" />{/each}
{/snippet}
{#snippet front(hand)}
  <svg width="130" height="340" viewBox="0 0 130 340">
    <clipPath id="door-{hand}"><path d={ARCH[hand]} /></clipPath>
    <g clip-path="url(#door-{hand})">
      <rect width="130" height="340" fill="#8a5a3c" />
      <path d="M32.5 0V340M65 0V340M97.5 0V340" stroke="#5e3c27" stroke-width="1.3" />
      {#each GRAIN as [x, y]}{#each [0, 108.8, 163.2, 251.6] as d}<path
            d="M{x} {y + d}q4 -3 8 0t8 0"
            fill="none"
            stroke="#74492f"
          />{/each}{/each}
      <rect y="316" width="130" height="18" fill="#74492f" stroke="#5e3c27" stroke-width="1.2" />
      <g transform={hand === 'left' ? null : 'translate(130 0) scale(-1 1)'}>
        {@render strap(97.5)}{@render strap(253.9)}
      </g>
      {#if hand === 'left'}
        <path d="M130 0V340" stroke="#0004" stroke-width="4" /><circle
          cx="114"
          cy="180.2"
          r="6"
          fill="#3a3330"
          stroke="#2f2a26"
        />
      {:else}
        <path d="M0 0V340" stroke="#0004" stroke-width="4" /><rect
          x="12.5"
          y="166.2"
          width="7"
          height="30"
          rx="3.5"
          fill="#b08a3c"
          stroke="#2f2a26"
          stroke-width="1.2"
        />
      {/if}
      <path d={ARCH[hand]} fill="none" stroke="#2f2a26" stroke-width="3.6" />
    </g>
  </svg>
  {#if hand === 'left'}<svg class="ring" bind:this={ring} width="26" height="26" viewBox="0 0 26 26">
      <circle cx="13" cy="12.4" r="10" fill="none" stroke="#2f2a26" stroke-width="4.6" /><circle
        cx="13"
        cy="12.4"
        r="10"
        fill="none"
        stroke="#c39a45"
        stroke-width="2.8"
      />
    </svg>{/if}
{/snippet}
{#snippet back(hand)}
  <svg class="other-way" width="130" height="340" viewBox="0 0 130 340">
    <g clip-path="url(#door-{hand === 'left' ? 'right' : 'left'})">
      <rect width="130" height="340" fill="#7a4e33" /><path
        d="M32.5 0V340M65 0V340M97.5 0V340"
        stroke="#5a3a26"
        stroke-width="1.2"
      />
      <g fill="#8a5a3c" stroke="#4a2f1f" stroke-width="1.2">
        <rect x="4" y="93" width="122" height="18" /><rect x="4" y="249.4" width="122" height="18" /><path
          d="M6 249.4L124 111L124 129L6 267.4Z"
        />
      </g>
      {#each [[12, 102], [118, 102], [12, 258.4], [118, 258.4]] as [x, y]}<circle
          cx={x}
          cy={y}
          r="1.8"
          fill="#9b938c"
        />{/each}
      <path d={ARCH[hand === 'left' ? 'right' : 'left']} fill="none" stroke="#2f2a26" stroke-width="3.6" />
    </g>
  </svg>
{/snippet}
{#snippet dim(hand, i)}<svg class="dim" bind:this={shades[i]} width="130" height="340" viewBox="0 0 130 340">
    <path d={ARCH[hand]} fill="#1d120a" />
  </svg>{/snippet}

<div class="arch" class:ajar class:moving style="transform: translate({x}px, {y}px) scale({k})" aria-hidden="true">
  <i bind:this={clock}></i>
  <div class="inner" bind:this={inner}>
    <div class="scenery" bind:this={scenery}>
      <i class="wall"></i>
      <i class="lamp-light"></i>
      <svg class="hanging" width="48" height="420" viewBox="0 0 48 420">
        <path d="M24 0v391" stroke="#2f2a26" stroke-width="2" /><path
          d="M4 411q0-20 20-20t20 20z"
          fill="#b08a3c"
          stroke="#2f2a26"
          stroke-width="2"
          stroke-linejoin="round"
        />
      </svg>
      <i class="floor"></i>
    </div>
    <div class="party" bind:this={party} style="--pitch: {pitch}px">
      <svg class="legs" bind:this={legs} width="372" height="100" viewBox="0 0 372 100">
        <g stroke="#2f2a26" stroke-width="2" fill="#8a5a33"><path d="M28 0h22v98H28zM322 0h22v98h-22z" /></g>
      </svg>
      <i class="plank"></i>
      <ul class="council-seats">
        {#each seats as s, i (s.id)}
          <li class:you={s.you}>
            <span class="seat-at">
              {#if !s.you || seated}<Figure
                  look={s.look}
                  size={face}
                  shade={!!s.you}
                  enter={!!s.you}
                  scene={glad && !s.you ? 'hop' : looking && !glad ? 'heard' : ''}
                  delay={glad ? i * 60 : 0}
                />{/if}
              <span class="seat-name">{s.name}</span>
            </span>
            {#if things[i + 1]}<Thing kind={things[i + 1]} />{/if}
          </li>
        {/each}
      </ul>
    </div>
    <p class="hello" bind:this={hello}>{greeting}</p>
    <i class="dusk" bind:this={dusk}></i>
  </div>

  <div class="outer" bind:this={outer}>
    <i class="porch-side" style="left: -3000px; top: -3000px; width: 6390px; height: 3132px"></i><i
      class="porch-side"
      style="left: -3000px; top: 539px; width: 6390px; height: 3000px"
    ></i>
    <i class="porch-side" style="left: -3000px; top: 130px; width: 3002px; height: 411px"></i><i
      class="porch-side"
      style="left: 388px; top: 130px; width: 3002px; height: 411px"
    ></i>
    <svg class="hole" width="390" height="411" viewBox="0 130 390 411">
      <path d="M0 130H390V541H0ZM65 512H325V302A130 130 0 0 0 65 302Z" fill="#efe6d3" fill-rule="evenodd" /><path
        d="M65 512V302A130 130 0 0 1 325 302V512Z"
        fill="none"
        stroke="#2f2a26"
        stroke-width="3.6"
      />
    </svg>
    <svg class="spill" bind:this={spill} width="394" height="68" viewBox="-2 512 394 68">
      <linearGradient id="spilt" x2="0" y2="1">
        <stop stop-color="#ffd68c" stop-opacity=".78" /><stop offset="1" stop-color="#ffd68c" stop-opacity="0" />
      </linearGradient><path d="M65 512H325L392 580H-2Z" fill="url(#spilt)" />
    </svg>
    <svg class="stones" width="390" height="540" viewBox="0 0 390 540">
      <g stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round">
        {#each STONES as [d, fill]}<path {d} {fill} />{/each}
        {#each COURSES as [y, h, wide], i}<rect
            x={wide ? 36.4 : 43}
            {y}
            width={wide ? 28.6 : 22}
            height={h}
            fill={TINTS[i % 4]}
          /><rect x="325" {y} width={wide ? 28.6 : 22} height={h} fill={TINTS[(i + 2) % 4]} />{/each}
        <path d="M52 512h286v10H52z" fill="#cdb993" /><path d="M36 522h318v12H36z" fill="#bfa984" />
      </g>
    </svg>
    {@render lantern(4)}{@render lantern(352)}{@render plant(2)}{@render plant(340)}
    {#if kicker}<p class="arch-kicker">{kicker}</p>{/if}
    <div class="arch-sign" bind:this={board}>
      <div>
        <svg width="120" height="22" viewBox="0 0 120 22">
          <path d="M20 22L60 2l40 20" fill="none" stroke="#2f2a26" stroke-width="1.6" /><circle
            cx="60"
            cy="3"
            r="3"
            fill="#2f2a26"
          />
        </svg><b class:long={sign.length > 18}>{sign}</b>
      </div>
    </div>
    <div class="pair" bind:this={pair}>
      <div class="leaf left" bind:this={left}>
        <div class="panel near">{@render front('left')}{@render dim('left', 0)}</div>
        <div class="panel far">{@render back('left')}{@render dim('left', 1)}</div>
      </div>
      <div class="leaf right" bind:this={right}>
        <div class="panel near">{@render front('right')}{@render dim('right', 2)}</div>
        <div class="panel far">{@render back('right')}{@render dim('right', 3)}</div>
      </div>
    </div>
    <i class="leak" bind:this={leak}></i>
    <span class="knock" bind:this={words[0]}>knock</span><span class="knock two" bind:this={words[1]}>knock</span>
  </div>
</div>
