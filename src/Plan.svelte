<script module>
  let left = null; // where you were in the calendar when you opened a gathering, for Back
</script>

<script>
  // Every gathering, by the calendar: below it is the day you tapped, or the month you see.
  // In this month that begins with what is still to come.
  import { tick } from 'svelte';
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { trunc } from './content.js';
  import { dayOf, lastOf, daysTo, isLong, stretch, dayCount, localDay, fmt, clockLabel } from './calendar.js';
  import { inside } from './library/shelf.js';
  import { going } from './going.js';
  import { calm } from './taste.svelte.js';
  import Bust from './Bust.svelte';
  import Day from './Day.svelte';
  import Month from './Month.svelte';
  import Gathering from './Gathering.svelte';
  import Scan from './Scan.svelte';
  import Find from './Find.svelte';
  let { wide } = $props();

  const back = left && Date.now() - left.at < 120000 ? left : null;
  left = null;
  let form = $state(null); // { topic?, theme?, questions?, day? }
  let scanning = $state(false);
  let finding = $state(false);
  const today = localDay(),
    now = today.slice(0, 7);
  let month = $state(back?.month ?? now);
  let day = $state(back?.day ?? '');
  let list = $state(null),
    calendar = $state(null);

  const name = $derived(fmt(`${month}-01`, { month: 'long' }));
  const ideas = $derived((circle.data.themes ?? []).filter((t) => t.status === 'suggested'));
  // [heading, gatherings, what to say when there are none]
  const parts = $derived.by(() => {
    const on = (from, to) => circle.topics.filter((t) => dayOf(t) <= to && lastOf(t) >= from);
    if (day) return [[fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }), on(day, day), 'Nothing planned.']];
    const seen = on(`${month}-01`, `${month}-31`);
    if (month !== now) return [[name, seen, `Nothing in ${name}. Tap a day to plan something.`]];
    const ahead = circle.topics.filter((t) => daysTo(t) >= 0);
    return [
      // Late in the month it goes on into the next, so you always see what comes.
      [
        'Coming up',
        ahead.slice(0, Math.max(3, seen.filter((t) => daysTo(t) >= 0).length)),
        'Nothing planned yet. Tap a day to plan something.',
      ],
      [`Earlier in ${name}`, seen.filter((t) => daysTo(t) < 0).reverse(), ''],
    ];
  });
  // On a small phone the day may be below the screen.
  $effect(() => {
    if (day) tick().then(() => list?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'instant' : 'smooth' }));
  });

  // Two short lines: when and where; then who comes, or what was written.
  const lines = (t) => {
    const d = daysTo(t),
      yes = circle.attendance(t).yes.length,
      at = clockLabel(t.time);
    const soon = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d > 1 && d < 21 ? `In ${d} days` : '';
    const first = isLong(t)
      ? [stretch(t), (day || !d) && dayCount(t, day || today)]
      : [soon, d >= 0 && at, d >= 0 && t.place];
    const then = [
      isLong(t) && d >= 0 && at && `${at} each day`,
      t.series && `${t.series.n} of ${t.series.of}`,
      d > 0 ? yes && `${yes} ${going(t).are}` : inside(t),
    ];
    const both = [first, then].map((line) => line.filter(Boolean).join(', ')).filter(Boolean);
    return both.length ? both : ['Nothing written'];
  };
  // The nearest month before this one that had something, one tap away.
  const before = $derived(
    circle.topics.reduce(
      (m, t) => (lastOf(t).slice(0, 7) < month && lastOf(t).slice(0, 7) > m ? lastOf(t).slice(0, 7) : m),
      '',
    ),
  );
  function open(t) {
    left = { month, day, at: Date.now() };
    circle.openTopic(t.id);
  }
</script>

{#snippet row(t)}
  <li
    class="gather"
    class:current={!daysTo(t) && !isLong(t)}
    class:on={!daysTo(t) && isLong(t)}
    class:past={daysTo(t) < 0}
  >
    <button type="button" class="gather-open" onclick={() => open(t)}>
      <Day topic={t} />
      <span class="gather-body">
        <b>{t.title}</b>{#each lines(t) as line}<small>{line}</small>{/each}
      </span>
    </button>
    <button type="button" class="round" aria-label="Edit {t.title}" onclick={() => (form = { topic: t })}>
      {@html icon('more')}
    </button>
  </li>
{/snippet}

<div class="page plan">
  <header class="page-bar">
    {#if wide}<button type="button" class="round" aria-label="Back to the notes" onclick={() => circle.go('room')}>
        {@html icon('left')}
      </button>{/if}
    <h1>Gatherings</h1>
    <button type="button" class="btn small primary" onclick={() => (form = { day })}>{@html icon('plus')}New</button>
  </header>

  <div class="page-body" class:finding>
    {#if circle.topics.length > 4 || circle.topics.some((t) => t.notes.some((n) => !n.deleted))}<Find
        bind:active={finding}
      />{/if}
    {#if !finding}
      <Month bind:this={calendar} topics={circle.topics} bind:month bind:day />
      <div class="plan-list" bind:this={list}>
        {#each parts as [title, topics, none] (title)}
          {#if topics.length || none}
            <div class="plan-head">
              <h2>{title}</h2>
              {#if day}<button type="button" class="link" onclick={() => (day = '')}>Show all of {name}</button>{/if}
            </div>
            {#if topics.length}<ul class="gathers">
                {#each topics as t (t.id)}{@render row(t)}{/each}
              </ul>{:else}<p class="quiet">{none}</p>{/if}
          {/if}
        {/each}
        {#if day}<button
            type="button"
            class="btn block"
            class:primary={!parts[0][1].length}
            onclick={() => (form = { day })}
          >
            {@html icon('plus')}{day < today ? 'Add a gathering on this day' : 'Plan something on this day'}
          </button>{/if}
        {#if !day && before}<button type="button" class="btn block" onclick={() => calendar.show(before)}>
            {@html icon('left')}Earlier, in {fmt(`${before}-01`, {
              month: 'long',
              ...(before.slice(0, 4) !== now.slice(0, 4) && { year: 'numeric' }),
            })}
          </button>{/if}
        {#if !day && month === now}
          {#if ideas.length}
            <div class="plan-head"><h2>Ideas for later</h2></div>
            <ul class="ideas">
              {#each ideas as idea (idea.id)}
                <li>
                  <Bust look={circle.look(idea.authorId)} size={40} />
                  <span>{trunc(idea.title, 90)}</span>
                  <button type="button" class="btn small" onclick={() => (form = { theme: idea })}>Plan it</button>
                  <button
                    type="button"
                    class="round"
                    aria-label="Remove this idea"
                    onclick={() => circle.attempt(() => circle.command({ type: 'delete-theme', themeId: idea.id }))}
                  >
                    {@html icon('close')}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
          <button type="button" class="btn ghost block" onclick={() => (scanning = true)}>
            {@html icon('scan')}New gathering from a photo of questions
          </button>
        {/if}
      </div>
    {/if}
  </div>
</div>

{#if form}<Gathering {...form} onclose={() => (form = null)} />{/if}
{#if scanning}<Scan
    onadd={(points) => {
      scanning = false;
      form = { questions: points };
    }}
    onclose={() => (scanning = false)}
  />{/if}
