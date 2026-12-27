<script>
  // A month at a glance. Swipe or use the arrows for another month; tap a day to see what is on,
  // or to plan something there. What takes several days is a band across them.
  import { flushSync } from 'svelte';
  import { icon } from './icons.js';
  import { calm } from './people.js';
  import { dayOf, lastOf, isLong, localDay, fmt } from './calendar.js';
  let { topics, month = $bindable(), day = $bindable('') } = $props();

  const today = localDay();
  const shift = (m, by) => localDay(new Date(+m.slice(0, 4), +m.slice(5) - 1 + by, 1)).slice(0, 7);
  const least = (a, b) => (a < b ? a : b);
  const now = today.slice(0, 7);
  // From the first gathering to a year ahead, or further if something is planned there.
  const months = $derived.by(() => {
    const last = topics.reduce((m, t) => (lastOf(t) > m ? lastOf(t) : m), `${shift(now, 12)}-01`).slice(0, 7);
    let m = topics.reduce((first, t) => least(first, dayOf(t)), today).slice(0, 7);
    if (m < shift(now, -120)) m = shift(now, -120);
    const list = [];
    for (; m <= last && list.length < 180; m = shift(m, 1)) list.push(m);
    return list;
  });
  const at = $derived(Math.max(0, months.indexOf(month)));

  // Weeks begin on Sunday or Monday, as this phone has it. 0 is Sunday.
  const first = (() => {
    try {
      const here = new Intl.Locale(navigator.language);
      return ((here.getWeekInfo?.() ?? here.weekInfo).firstDay ?? 1) % 7;
    } catch {
      return /-(US|CA|MX|BR|JP|IL)$/.test(navigator.language) ? 0 : 1;
    }
  })();
  const names = Array.from({ length: 7 }, (_, i) =>
    fmt(`2023-01-${String(1 + first + i).padStart(2, '0')}`, { weekday: 'short' }),
  ); // 1 January 2023 was a Sunday
  const lead = (m) => (new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).getDay() - first + 7) % 7;
  const size = (m) => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
  const rows = $derived(Math.ceil((lead(month) + size(month)) / 7));
  const days = (m) =>
    Array.from({ length: size(m) }, (_, i) => {
      const s = `${m}-${String(i + 1).padStart(2, '0')}`;
      const on = topics.filter((t) => dayOf(t) <= s && s <= lastOf(t)),
        long = on.filter(isLong);
      return {
        s,
        n: i + 1,
        on,
        one: on.length > long.length,
        band: long.length > 0,
        begins: long.every((t) => dayOf(t) === s),
        ends: long.every((t) => lastOf(t) === s),
      };
    });
  const said = (d) =>
    `${fmt(d.s, { weekday: 'long', day: 'numeric', month: 'long' })}${d.s === today ? ', today' : ''}. ${d.on.map((t) => t.title).join(', ') || 'Nothing planned'}`;

  let strip = $state(null);
  let settling = -1000;
  let yours = false; // Only your own swipe turns the month: browsers also move the strip when the screen changes size.
  const place = () => strip.scrollTo({ left: at * strip.clientWidth, behavior: 'instant' });
  export function show(m, focus) {
    const to = months.indexOf(m);
    if (to < 0) return;
    if (m !== month) {
      yours = false;
      settling = performance.now();
      flushSync(() => turn(m));
      strip.scrollTo({ left: to * strip.clientWidth, behavior: calm() || focus ? 'instant' : 'smooth' });
    }
    if (focus) strip.querySelector(`[data-day="${focus}"]`)?.focus({ preventScroll: true });
  }
  function turn(m) {
    month = m;
    if (day.slice(0, 7) !== m) day = '';
  }
  function scrolled() {
    if (performance.now() - settling < 600) return;
    const m = months[Math.round(strip.scrollLeft / strip.clientWidth)];
    if (!m || m === month) return;
    if (yours) turn(m);
    else place();
  }
  $effect(() => {
    // In place when it opens, and again when the phone is turned or a month is added before this one.
    void at;
    if (!strip) return;
    const observer = new ResizeObserver(() => {
      if (performance.now() - settling > 600 && Math.round(strip.scrollLeft / strip.clientWidth) !== at) place();
    });
    observer.observe(strip);
    return () => observer.disconnect();
  });

  // One stop for the Tab key; the arrow keys go from day to day.
  const stop = $derived(day || (now === month ? today : `${month}-01`));
  const STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  function key(e) {
    const from = e.target.dataset.day;
    if (!from || e.metaKey || e.ctrlKey || e.altKey) return;
    let to;
    if (STEPS[e.key]) to = localDay(new Date(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8) + STEPS[e.key]));
    else if (e.key === 'PageUp' || e.key === 'PageDown') to = `${shift(month, e.key === 'PageUp' ? -1 : 1)}-01`;
    else return;
    e.preventDefault();
    show(to.slice(0, 7), to);
  }
</script>

<svelte:window onresize={() => (yours = false)} />

<section class="cal" aria-label="Calendar">
  <header class="cal-head">
    <h2 aria-live="polite">
      <span>{fmt(`${month}-01`, { month: 'long', year: 'numeric' })}</span><span class="cal-short">
        {fmt(`${month}-01`, { month: 'short', year: 'numeric' })}
      </span>
    </h2>
    {#if month !== now}<button type="button" class="btn small" onclick={() => show(now)}>Today</button>{/if}
    <button
      type="button"
      class="round"
      aria-label="Previous month"
      disabled={at === 0}
      onclick={() => show(months[at - 1])}
    >
      {@html icon('left')}
    </button>
    <button
      type="button"
      class="round"
      aria-label="Next month"
      disabled={at === months.length - 1}
      onclick={() => show(months[at + 1])}
    >
      {@html icon('right')}
    </button>
  </header>
  <div class="cal-names" aria-hidden="true">
    {#each names as name}<span>{name}</span>{/each}
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="cal-strip"
    style="--rows: {rows}"
    bind:this={strip}
    onpointerdown={() => (yours = true)}
    onwheel={() => (yours = true)}
    onscroll={scrolled}
    onkeydown={key}
  >
    {#each months as m, i (m)}
      <div class="cal-month" inert={i !== at}>
        {#if Math.abs(i - at) < 2}
          {#each days(m) as d (d.s)}
            <button
              type="button"
              class="cal-day"
              class:cal-band={d.band}
              class:cal-begins={d.begins}
              class:cal-ends={d.ends}
              class:cal-one={d.one}
              class:cal-was={d.s < today}
              class:cal-now={d.s === today}
              style={d.n === 1 ? `grid-column-start: ${lead(m) + 1}` : null}
              data-day={d.s}
              tabindex={d.s === stop ? 0 : -1}
              aria-pressed={d.s === day}
              aria-label={said(d)}
              onclick={() => (day = day === d.s ? '' : d.s)}
            >
              <b>{d.n}</b>
            </button>
          {/each}
        {/if}
      </div>
    {/each}
  </div>
</section>
