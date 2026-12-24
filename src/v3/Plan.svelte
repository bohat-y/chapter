<script>
  // Every gathering: today, what is planned, ideas waiting for a date, and what has been.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { trunc } from '../content.js';
  import { dayOf, localDay, fmt, daysFrom, clockLabel } from '../calendar.js';
  import { inside } from './library/shelf.js';
  import Bust from './Bust.svelte';
  import Gathering from './Gathering.svelte';
  import Scan from './Scan.svelte';
  import Find from './Find.svelte';

  let form = $state(null); // { topic? , theme?, questions? }
  let scanning = $state(false);
  let finding = $state(false);
  const today = localDay();
  const now = $derived(circle.topics.filter((t) => dayOf(t) === today));
  const ahead = $derived(circle.topics.filter((t) => dayOf(t) > today));
  const before = $derived(circle.topics.filter((t) => dayOf(t) < today).reverse());
  const ideas = $derived((circle.data.themes ?? []).filter((t) => t.status === 'suggested'));

  const coming = (t) => {
    const n = circle.attendance(t).yes.length;
    return n && `${n}\u00a0coming`;
  };
  const when = (t) => {
    const d = daysFrom(dayOf(t));
    const soon = d === 1 ? 'Tomorrow' : d > 1 && d < 21 ? `In ${d} days` : '';
    return [soon, clockLabel(t.time), t.place, t.series && `${t.series.n} of ${t.series.of}`, d > 0 && coming(t), inside(t)].filter(Boolean).join(', ');
  };
</script>

{#snippet day(t)}<span class="day"><span>{fmt(dayOf(t), { month: 'short' })}</span><b>{fmt(dayOf(t), { day: 'numeric' })}</b></span>{/snippet}
{#snippet row(t, current = false)}
  <li class="gather" class:current>
    <button type="button" class="gather-open" onclick={() => circle.openTopic(t.id)}>
      {@render day(t)}
      <span class="gather-body"><b>{t.title}</b><small>{current ? (inside(t) || 'Nothing written yet') : when(t) || 'Nothing written'}</small></span>
    </button>
    <button type="button" class="round" aria-label="Edit {t.title}" onclick={() => (form = { topic: t })}>{@html icon('more')}</button>
  </li>
{/snippet}

<div class="page">
  <header class="page-bar">
    <button type="button" class="round" aria-label="Back to the notes" onclick={() => circle.go('room')}>{@html icon('left')}</button>
    <h1>Gatherings</h1>
    <button type="button" class="btn small primary" onclick={() => (form = {})}>{@html icon('plus')}New</button>
  </header>

  <div class="page-body">
    {#if circle.topics.some((t) => t.notes.some((n) => !n.deleted))}<Find bind:active={finding} />{/if}
    {#if !finding}
    {#if now.length}
      <h2>Today</h2>
      <ul class="gathers">{#each now as t (t.id)}{@render row(t, true)}{/each}</ul>
    {/if}
    {#if ahead.length}
      <h2>Coming up</h2>
      <ul class="gathers">{#each ahead as t (t.id)}{@render row(t)}{/each}</ul>
    {:else}
      <h2>Coming up</h2>
      <p class="quiet">No next gathering planned yet.</p>
      <button type="button" class="btn block" onclick={() => (form = {})}>{@html icon('calendar')}Plan the next one</button>
    {/if}
    {#if ideas.length}
      <h2>Ideas for later</h2>
      <ul class="ideas">
        {#each ideas as idea (idea.id)}
          <li>
            <Bust look={circle.look(idea.authorId)} size={40} />
            <span>{trunc(idea.title, 90)}</span>
            <button type="button" class="btn small" onclick={() => (form = { theme: idea })}>Plan it</button>
            <button type="button" class="round" aria-label="Remove this idea" onclick={() => circle.attempt(() => circle.command({ type: 'delete-theme', themeId: idea.id }))}>{@html icon('close')}</button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if before.length}
      <h2>Earlier</h2>
      <ul class="gathers past">{#each before as t (t.id)}{@render row(t)}{/each}</ul>
    {/if}
    <button type="button" class="btn ghost block" onclick={() => (scanning = true)}>{@html icon('scan')}New gathering from a photo of questions</button>
    {/if}
  </div>
</div>

{#if form}<Gathering {...form} onclose={() => (form = null)} />{/if}
{#if scanning}<Scan onadd={(points) => { scanning = false; form = { questions: points }; }} onclose={() => (scanning = false)} />{/if}
