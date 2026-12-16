<script>
  import { get } from 'svelte/store';
  import { icon } from './icons.js';
  import { trunc } from '../content.js';
  import { dayOf, localDay, parseDay } from '../calendar.js';
  import Scan from './Scan.svelte';

  let { stateStore, actions, onBack, onOpen } = $props();

  const n = $derived($stateStore);
  let gathering = $state(null); // null | { themeId, title, questions? }
  let scanning = $state(false);
  let err = $state('');

  const topics = $derived.by(() =>
    (n?.topics || []).filter((t) => !t.deleted).sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.createdAt - b.createdAt),
  );
  const today = localDay();
  const todayT = $derived(topics.find((t) => dayOf(t) === today));
  const future = $derived(topics.filter((t) => dayOf(t) > today));
  const nextT = $derived(future[0]);
  const laterT = $derived(future.slice(1));
  const past = $derived([...topics.filter((t) => dayOf(t) < today)].reverse());
  const ideas = $derived((n?.themes || []).filter((t) => t.status === 'suggested'));

  const counts = (t) => {
    const live = (t.notes || []).filter((x) => !x.deleted);
    return { notes: live.filter((x) => x.kind !== 'question').length, questions: live.filter((x) => x.kind === 'question').length };
  };
  const countLabel = (t) => {
    const c = counts(t), parts = [];
    if (c.questions) parts.push(`${c.questions} ${c.questions === 1 ? 'question' : 'questions'}`);
    if (c.notes) parts.push(`${c.notes} ${c.notes === 1 ? 'note' : 'notes'}`);
    return parts.join(' · ') || 'No notes yet';
  };
  const dateLabel = (t) => parseDay(dayOf(t)).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const shortDate = (t) => parseDay(dayOf(t)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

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
        // A scanned sheet makes a single gathering; anchor to the topic we just created (not .at(-1), which breaks for series and races).
        const weeks = gathering.questions?.length ? 1 : +f.get('weeks') || 1;
        const beforeIds = new Set((get(stateStore)?.topics || []).map((t) => t.id));
        await actions.command({ type: 'create-topic', ...fields, weeks });
        if (gathering.questions?.length) {
          const created = (get(stateStore)?.topics || []).find((t) => !t.deleted && !beforeIds.has(t.id));
          if (created) for (const q of gathering.questions) await actions.command({ type: 'add-note', topicId: created.id, kind: 'question', body: q });
        }
      }
      gathering = null;
    } catch (e) {
      err = e.message;
    }
  }
  const removeIdea = (id) => actions.command({ type: 'delete-theme', themeId: id }).catch((e) => (err = e.message));
  function onScanned(qs) { scanning = false; gathering = { themeId: null, title: '', questions: qs }; }

  // Add a gathering to the person's own calendar with a 1-hour-before reminder (works with Apple/Google/Outlook).
  const pad = (x) => String(x).padStart(2, '0');
  const icsEsc = (s) => String(s).replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n');
  function stamp(d, mins = 0) {
    const t = new Date(d.getTime() + mins * 60000);
    return `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}T${pad(t.getHours())}${pad(t.getMinutes())}00`;
  }
  function addToCalendar(t) {
    const date = dayOf(t);
    if (!date) return;
    const [y, mo, d] = date.split('-').map(Number);
    const [hh, mm] = (t.time || '19:00').split(':').map(Number);
    const start = new Date(y, mo - 1, d, hh || 19, mm || 0);
    const desc = [t.reading ? `Reading: ${t.reading}` : '', 'A Chapter gathering.'].filter(Boolean).join('\n');
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chapter//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      `UID:${t.id}@chapter`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(start, 90)}`,
      `SUMMARY:${icsEsc(`${n?.name || 'Our circle'}: ${t.title}`)}`,
      t.place ? `LOCATION:${icsEsc(t.place)}` : '', `DESCRIPTION:${icsEsc(desc)}`,
      'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(`${t.title} starts in 1 hour`)}`, 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].filter(Boolean);
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(t.title || 'gathering').replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-|-$/g, '') || 'gathering'}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
</script>

<div class="plan">
  <header class="plan-top">
    <button class="icon-btn" aria-label="Back to the room" onclick={onBack}>{@html icon('left')}</button>
    <h1>Gatherings</h1>
    <button class="new-btn" onclick={() => openNew()}>{@html icon('plus')}New</button>
  </header>

  <div class="plan-scroll">
    <button class="plan-scan" onclick={() => (scanning = true)}>{@html icon('image')}<span class="ps-body"><b>Scan a sheet</b><span>Start a gathering from a photo</span></span>{@html icon('right')}</button>

    {#if todayT}
      <button class="plan-today" onclick={() => onOpen(todayT.id)}>
        <span class="pt-eyebrow">{@html icon('clock')}Today</span>
        <span class="pt-title">{todayT.title}</span>
        <span class="pt-meta">{countLabel(todayT)}</span>
      </button>
    {/if}

    {#if nextT}
      <span class="plan-sec">Up next</span>
      <div class="plan-next" role="button" tabindex="0" onclick={() => onOpen(nextT.id)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(nextT.id); } }}>
        {@render dateChip(nextT)}
        <span class="pn-body"><span class="pn-title">{nextT.title}</span><span class="pn-sub">{dateLabel(nextT)}{#if nextT.time} · {nextT.time}{/if}{#if nextT.place} · {nextT.place}{/if}</span></span>
        <button class="icon-btn pn-cal" aria-label="Add to calendar with a reminder" title="Add to calendar" onclick={(e) => { e.stopPropagation(); addToCalendar(nextT); }}>{@html icon('calendar')}</button>
      </div>
    {/if}

    {#if laterT.length}
      <span class="plan-sec">Later</span>
      <div class="plan-list">
        {#each laterT as t (t.id)}
          <div class="plan-row" role="button" tabindex="0" onclick={() => onOpen(t.id)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(t.id); } }}>
            {@render dateChip(t)}
            <span class="pr-title">{t.title}</span>
            <button class="icon-btn sm pr-cal" aria-label="Add to calendar with a reminder" title="Add to calendar" onclick={(e) => { e.stopPropagation(); addToCalendar(t); }}>{@html icon('calendar')}</button>
          </div>
        {/each}
      </div>
    {/if}

    {#if ideas.length}
      <span class="plan-sec">Ideas · saved for later</span>
      <div class="plan-list">
        {#each ideas as idea (idea.id)}
          <div class="plan-idea">
            <span class="pi-mark">{@html icon('star')}</span>
            <span class="pr-title">{trunc(idea.title, 70)}</span>
            <button class="pi-sched" onclick={() => openNew(idea)}>{@html icon('calendar')}Schedule</button>
            <button class="icon-btn sm" aria-label="Remove idea" onclick={() => removeIdea(idea.id)}>{@html icon('close')}</button>
          </div>
        {/each}
      </div>
    {/if}

    {#if past.length}
      <span class="plan-sec">Earlier</span>
      <div class="plan-list past">
        {#each past as t (t.id)}
          <button class="plan-row" onclick={() => onOpen(t.id)}><span class="pr-title">{t.title}</span><span class="pr-date">{shortDate(t)}</span></button>
        {/each}
      </div>
    {/if}

    {#if !todayT && !nextT && !laterT.length && !past.length && !ideas.length}
      <div class="empty">No gatherings yet. Tap <b>New</b> to plan your first topic.</div>
    {/if}
  </div>
</div>

{#snippet dateChip(t)}
  {@const d = parseDay(dayOf(t))}
  <span class="date-chip"><span class="dc-mon">{d.toLocaleDateString(undefined, { month: 'short' })}</span><span class="dc-day">{d.getDate()}</span></span>
{/snippet}

{#if scanning}
  <Scan title="Scan a sheet" cta="Continue" destination="Starting a new gathering" onCancel={() => (scanning = false)} onConfirm={onScanned} />
{/if}

{#if gathering}
  <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) gathering = null; }}>
    <div class="sheet tall" role="dialog" aria-label="New gathering">
      <h2>{gathering.themeId ? 'Schedule gathering' : 'New gathering'}</h2>
      {#if gathering.questions?.length}<p class="scan-note">{@html icon('check')}{gathering.questions.length} question{gathering.questions.length === 1 ? '' : 's'} from your sheet will be added once you set a date.</p>{/if}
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
        {#if !gathering.themeId && !gathering.questions?.length}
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
