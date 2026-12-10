<script>
  import { icon } from '../icons.js';
  import { localDay, dayOf, parseDay, fmt, whenLabel, clockLabel } from '../calendar.js';
  import { richText } from '../content.js';
  import { flick } from '../gestures.js';
  let { model, saveIdea, notify } = $props();
  let tab = $state('upcoming'),
    query = $state(''),
    selected = $state(localDay());
  let month = $state(),
    idea = $state(''),
    saving = $state(false);
  let today = $derived($model.today);
  let upcoming = $derived($model.topics.filter((t) => dayOf(t) >= today));
  let past = $derived($model.topics.filter((t) => dayOf(t) < today).reverse());
  let matches = $derived(
    past.filter((t) =>
      [t.title, t.reading, t.place].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  let ideas = $derived($model.themes.filter((t) => t.status === 'suggested'));
  let next = $derived(upcoming[0]);
  let page = $derived(month || parseDay(dayOf($model.topic)));
  let year = $derived(page.getFullYear()),
    monthIndex = $derived(page.getMonth());
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(2024, 0, i + 1)),
  );

  function counts(t) {
    const live = t.notes.filter((n) => !n.deleted),
      q = live.filter((n) => n.kind === 'question').length,
      n = live.length - q;
    return [n && n + (n === 1 ? ' note' : ' notes'), q && q + (q === 1 ? ' question' : ' questions')]
      .filter(Boolean)
      .join(' · ');
  }
  function changeMonth(step) {
    month = new Date(year, monthIndex + step, 1);
  }
  function monthSwipe(el) {
    flick(el, { onNext: () => changeMonth(1), onPrev: () => changeMonth(-1) });
  }
  export function selectTab(value) {
    tab = value;
    document.querySelector('#plan-view').scrollTop = 0;
  }
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    saving = true;
    try {
      await saveIdea(idea);
      idea = '';
      notify('Added to topic ideas');
    } catch (error) {
      notify(error.message);
    } finally {
      saving = false;
    }
  }
</script>

{#snippet row(t)}
  <button
    class="gathering-row"
    class:current={t.id === $model.topic.id}
    data-action="switch-topic"
    data-topic={t.id}
  >
    <span class="date-block"
      ><b>{fmt(dayOf(t), { day: 'numeric' })}</b><small>{fmt(dayOf(t), { weekday: 'short' })}</small></span
    >
    <span class="row-main"
      ><span class="row-title">{t.title}</span><span class="row-meta"
        >{[t.series && 'Weekly · ' + t.series.n + ' of ' + t.series.of, t.time && clockLabel(t.time), t.place]
          .filter(Boolean)
          .join(' · ')}</span
      >
      {#if counts(t)}<span class="row-meta">{counts(t)}</span>{/if}</span
    >{@html icon('right')}
  </button>
{/snippet}
{#snippet grouped(list)}
  {#each list as t, i (t.id)}
    {@const monthName = fmt(dayOf(t), { month: 'long', year: 'numeric' })}
    {#if !i || monthName !== fmt(dayOf(list[i - 1]), { month: 'long', year: 'numeric' })}<h3
        class="month-head"
      >
        {monthName}
      </h3>{/if}
    {@render row(t)}
  {/each}
{/snippet}

<header class="plan-head">
  <button class="icon-button" data-action="close-plan" aria-label="Back to the notebook"
    >{@html icon('left')}</button
  >
  <h1>Plan</h1>
  <button class="primary small" data-action="new-gathering">{@html icon('plus')}New</button>
</header>
<div class="plan-tabs segmented" role="tablist">
  {#each ['upcoming', 'past', 'calendar'] as id}<button
      role="tab"
      data-tab={id}
      aria-selected={tab === id}
      onclick={() => selectTab(id)}
      >{id[0].toUpperCase() + id.slice(1)}{#if id === 'past' && past.length}
        <span class="count">{past.length}</span>{/if}</button
    >{/each}
</div>
<div class="plan-body">
  {#if tab === 'upcoming'}
    {#if next}
      <article class="next-card">
        <div class="next-date">
          <b>{fmt(dayOf(next), { day: 'numeric' })}</b><span>{fmt(dayOf(next), { month: 'short' })}</span
          ><small>{fmt(dayOf(next), { weekday: 'short' })}</small>
        </div>
        <div class="next-body">
          <span class="eyebrow"
            >{dayOf(next) === today ? 'Today' : 'Next · ' + whenLabel(dayOf(next)).split(' · ').at(-1)}</span
          >
          <h3>{next.title}</h3>
          {#if next.time || next.place}<p class="next-meta">
              {#if next.time}{@html icon('clock')}{clockLabel(next.time)}{/if}{#if next.place}{@html icon(
                  'pin',
                )}{next.place}{/if}
            </p>{/if}
          {#if next.reading}<p class="next-meta">
              {@html icon('book')}Reading: {@html richText(next.reading)}
            </p>{/if}
          <p class="next-count">{counts(next) || 'No notes yet'}</p>
          <div class="next-actions">
            <button class="primary small" data-action="switch-topic" data-topic={next.id}>Open</button><button
              class="secondary small"
              data-action="add-to-calendar"
              data-topic={next.id}>{@html icon('calendar')}Add to calendar</button
            ><button
              class="icon-button"
              data-action="edit-gathering"
              data-topic={next.id}
              aria-label="Edit gathering">{@html icon('edit')}</button
            >
          </div>
        </div>
      </article>
    {:else}<div class="empty-state">
        {@html icon('calendar')}
        <p>Nothing planned yet.</p>
        <button class="primary" data-action="new-gathering">{@html icon('plus')}Plan a gathering</button>
      </div>{/if}
    {#if upcoming.length > 1}<section class="plan-section">
        <h2>Later</h2>
        {@render grouped(upcoming.slice(1))}
      </section>{/if}
    <section class="plan-section">
      <h2>Topic ideas</h2>
      <p class="small-text">Things to come back to. Schedule one when you’re ready.</p>
      {#each ideas as t (t.id)}<div class="idea">
          <span>{t.title}</span><button class="text-button" data-action="schedule-idea" data-theme={t.id}
            >{@html icon('calendar')}Schedule</button
          ><button
            class="icon-button"
            data-action="delete-idea"
            data-theme={t.id}
            aria-label={'Remove ' + t.title}>{@html icon('close')}</button
          >
        </div>{/each}
      <form id="idea-form" class="inline-form" onsubmit={submit}>
        <input
          class="plain-input"
          name="title"
          bind:value={idea}
          maxlength="160"
          required
          placeholder="A topic for another week"
          aria-label="New topic idea"
        /><button class="secondary" type="submit" disabled={saving}>Add</button>
      </form>
    </section>
  {:else if tab === 'past'}
    {#if past.length}<label class="search"
        >{@html icon('search')}<input
          type="search"
          id="past-search"
          bind:value={query}
          placeholder="Search past gatherings"
          aria-label="Search past gatherings"
        /></label
      >
      {#if matches.length}{@render grouped(matches)}{:else}<p class="empty-line">No gatherings match.</p>{/if}
    {:else}<div class="empty-state">
        {@html icon('book')}
        <p>No past gatherings yet.</p>
        <p class="small-text">They’ll appear here after their date.</p>
      </div>{/if}
  {:else}
    <div class="calendar" id="calendar" use:monthSwipe>
      <div class="cal-head">
        <button class="icon-button" onclick={() => changeMonth(-1)} aria-label="Previous month"
          >{@html icon('left')}</button
        >
        <h3>{fmt(localDay(page), { month: 'long', year: 'numeric' })}</h3>
        <button class="icon-button" onclick={() => changeMonth(1)} aria-label="Next month"
          >{@html icon('right')}</button
        >
      </div>
      <div class="cal-grid">
        {#each weekdays as w}<span class="weekday">{w}</span>{/each}
        {#each Array((new Date(year, monthIndex, 1).getDay() + 6) % 7) as _}<span></span>{/each}
        {#each Array(new Date(year, monthIndex + 1, 0).getDate()) as _, i}
          {@const date = localDay(new Date(year, monthIndex, i + 1))}
          {@const gatherings = $model.topics.filter((t) => dayOf(t) === date)}
          <button
            class="day"
            class:today={date === today}
            class:past={gatherings.length && date < today}
            class:planned={gatherings.length && date >= today}
            class:selected={date === selected}
            aria-pressed={date === selected}
            aria-label={fmt(date, { weekday: 'long', day: 'numeric', month: 'long' }) +
              (gatherings.length ? ': ' + gatherings.map((t) => t.title).join(', ') : '')}
            onclick={() => (selected = date)}>{i + 1}</button
          >
        {/each}
      </div>
    </div>
    <section class="plan-section">
      <h2>{fmt(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
      {#each $model.topics.filter((t) => dayOf(t) === selected) as t}{@render row(t)}{:else}<button
          class="ask-row"
          data-action="new-gathering"
          data-day={selected}>{@html icon('plus')}Plan a gathering on this day</button
        >{/each}
    </section>
  {/if}
</div>
