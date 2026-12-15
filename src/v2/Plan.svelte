<script>
  import { get } from 'svelte/store';
  import { icon } from './icons.js';
  import { trunc } from '../content.js';
  import { dayOf, localDay, parseDay, relativeDay } from '../calendar.js';

  let { stateStore, actions, onBack, onOpen } = $props();

  const n = $derived($stateStore);
  let tab = $state('upcoming');
  let gathering = $state(null); // null | { themeId, title }
  let err = $state('');

  const topics = $derived.by(() =>
    (n?.topics || []).filter((t) => !t.deleted).sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.createdAt - b.createdAt),
  );
  const today = localDay();
  const upcoming = $derived(topics.filter((t) => dayOf(t) >= today));
  const past = $derived([...topics.filter((t) => dayOf(t) < today)].reverse());
  const next = $derived(upcoming[0]);
  const later = $derived(upcoming.slice(1));
  const ideas = $derived((n?.themes || []).filter((t) => t.status === 'suggested'));

  const counts = (t) => {
    const live = (t.notes || []).filter((x) => !x.deleted);
    return { notes: live.filter((x) => x.kind !== 'question').length, questions: live.filter((x) => x.kind === 'question').length };
  };
  const monthOf = (t) => parseDay(dayOf(t)).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const dayNum = (t) => parseDay(dayOf(t)).getDate();
  const weekday = (t) => parseDay(dayOf(t)).toLocaleDateString(undefined, { weekday: 'short' });
  const countLabel = (t) => {
    const c = counts(t), parts = [];
    if (c.notes) parts.push(`${c.notes} ${c.notes === 1 ? 'note' : 'notes'}`);
    if (c.questions) parts.push(`${c.questions} ${c.questions === 1 ? 'question' : 'questions'}`);
    return parts.join(' · ') || 'No notes yet';
  };
  const grouped = $derived.by(() => {
    const out = [];
    for (const t of past) {
      const m = monthOf(t);
      if (!out.length || out.at(-1).month !== m) out.push({ month: m, items: [] });
      out.at(-1).items.push(t);
    }
    return out;
  });

  function nextWeek() {
    const d = parseDay(today);
    d.setDate(d.getDate() + 7);
    return localDay(d);
  }
  function openNew(theme) {
    err = '';
    gathering = { themeId: theme?.id || null, title: theme?.title || '' };
  }
  async function createGathering(form) {
    const f = new FormData(form);
    const fields = {
      title: String(f.get('title')),
      date: f.get('date'),
      time: f.get('time') || '',
      place: String(f.get('place') || ''),
      reading: String(f.get('reading') || ''),
    };
    try {
      if (gathering.themeId) {
        await actions.command({ type: 'schedule-theme', themeId: gathering.themeId, date: fields.date });
        const created = get(stateStore).topics.filter((t) => !t.deleted).at(-1);
        if (created) await actions.command({ type: 'update-topic', topicId: created.id, ...fields });
      } else {
        await actions.command({ type: 'create-topic', ...fields, weeks: +f.get('weeks') || 1 });
      }
      gathering = null;
      tab = 'upcoming';
    } catch (e) {
      err = e.message;
    }
  }
  const removeIdea = (id) => actions.command({ type: 'delete-theme', themeId: id }).catch((e) => (err = e.message));
</script>

<div class="plan">
  <header class="plan-top">
    <button class="icon-btn" aria-label="Back to notebook" onclick={onBack}>{@html icon('left')}</button>
    <h1>Plan</h1>
    <button class="new-btn" onclick={() => openNew()}>{@html icon('plus')}New gathering</button>
  </header>

  <div class="segment plan-seg" role="tablist">
    <button role="tab" aria-selected={tab === 'upcoming'} onclick={() => (tab = 'upcoming')}>Upcoming</button>
    <button role="tab" aria-selected={tab === 'past'} onclick={() => (tab = 'past')}>Past</button>
  </div>

  <div class="plan-scroll">
    {#if tab === 'upcoming'}
      {#if next}
        <div class="hero" role="button" tabindex="0" onclick={() => onOpen(next.id)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(next.id); } }}>
          <div class="date-block big"><span>{weekday(next)}</span><b>{dayNum(next)}</b></div>
          <div class="hero-body">
            <span class="eyebrow">{relativeDay(dayOf(next))}</span>
            <h2>{next.title}</h2>
            <p class="muted">{countLabel(next)}</p>
          </div>
          <button class="btn primary open" onclick={(e) => { e.stopPropagation(); onOpen(next.id); }}>Open</button>
        </div>
      {:else}
        <div class="empty">No gatherings planned. Add one to get started.</div>
      {/if}

      {#if later.length}
        <h3 class="group-h">Later</h3>
        {#each later as t (t.id)}
          <button class="row" onclick={() => onOpen(t.id)}>
            <div class="date-block"><span>{weekday(t)}</span><b>{dayNum(t)}</b></div>
            <div class="row-body"><b>{t.title}</b><span class="muted">{relativeDay(dayOf(t))} · {countLabel(t)}</span></div>
          </button>
        {/each}
      {/if}

      {#if ideas.length}
        <h3 class="group-h">Saved for later</h3>
        {#each ideas as idea (idea.id)}
          <div class="row idea">
            <div class="row-body"><b>{trunc(idea.title, 80)}</b></div>
            <button class="chip" onclick={() => openNew(idea)}>{@html icon('calendar')}Schedule</button>
            <button class="icon-btn sm" aria-label="Remove idea" onclick={() => removeIdea(idea.id)}>{@html icon('close')}</button>
          </div>
        {/each}
      {/if}
    {:else if past.length}
      {#each grouped as g (g.month)}
        <h3 class="group-h">{g.month}</h3>
        {#each g.items as t (t.id)}
          <button class="row" onclick={() => onOpen(t.id)}>
            <div class="date-block"><span>{weekday(t)}</span><b>{dayNum(t)}</b></div>
            <div class="row-body"><b>{t.title}</b><span class="muted">{countLabel(t)}</span></div>
          </button>
        {/each}
      {/each}
    {:else}
      <div class="empty">No past gatherings yet.</div>
    {/if}
  </div>
</div>

{#if gathering}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) gathering = null; }}>
    <div class="sheet tall" role="dialog" aria-label="New gathering">
      <h2>{gathering.themeId ? 'Schedule gathering' : 'New gathering'}</h2>
      <form onsubmit={(e) => { e.preventDefault(); createGathering(e.currentTarget); }}>
        <div class="field-label">Title</div>
        <input name="title" required maxlength="100" value={gathering.title} placeholder="e.g. Hope in hard seasons" />
        <div class="field-row">
          <div class="fr"><div class="field-label">Date</div><input name="date" type="date" required value={nextWeek()} /></div>
          <div class="fr"><div class="field-label">Time <span class="opt">Optional</span></div><input name="time" type="time" /></div>
        </div>
        <div class="field-label">Place <span class="opt">Optional</span></div>
        <input name="place" maxlength="80" placeholder="e.g. Leah's house" />
        <div class="field-label">Reading <span class="opt">Optional</span></div>
        <input name="reading" maxlength="120" placeholder="e.g. Romans 12" />
        {#if !gathering.themeId}
          <div class="field-label">Repeat</div>
          <select name="weeks">
            <option value="1">Just once</option>
            <option value="4">Every week, for 4 weeks</option>
            <option value="8">Every week, for 8 weeks</option>
            <option value="12">Every week, for 12 weeks</option>
          </select>
        {/if}
        <p class="err">{err}</p>
        <div class="sheet-actions">
          <button type="button" class="btn ghost" onclick={() => (gathering = null)}>Cancel</button>
          <button type="submit" class="btn primary">{gathering.themeId ? 'Schedule' : 'Add'}</button>
        </div>
      </form>
    </div>
  </div>
{/if}
