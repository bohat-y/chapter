<script>
  // Plan a gathering, or change one. Only the title and day are asked for up front.
  import { untrack } from 'svelte';
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { dayOf, localDay, parseDay } from '../calendar.js';
  import { gatheringIcs, download, slug } from './ics.js';
  import Sheet from './Sheet.svelte';
  let { topic = null, theme = null, questions = null, onclose } = $props();
  // The form starts from the gathering as it is now; later changes don't overwrite your typing.
  const start = untrack(() => ({ title: topic?.title ?? theme?.title.slice(0, 100) ?? '', date: topic ? dayOf(topic) : '', time: topic?.time ?? '', place: topic?.place ?? '', reading: topic?.reading ?? '' }));
  const nextWeek = () => {
    const last = circle.topics.at(-1);
    const d = parseDay(last && dayOf(last) > localDay() ? dayOf(last) : localDay());
    d.setDate(d.getDate() + 7);
    return localDay(d);
  };
  let title = $state(start.title);
  let date = $state(start.date || nextWeek());
  let time = $state(start.time);
  let place = $state(start.place);
  let reading = $state(start.reading);
  let weeks = $state(1);
  let problem = $state('');
  let sheet;

  async function save(e) {
    e.preventDefault();
    problem = '';
    const fields = { title, date, time, place, reading };
    try {
      if (topic) await circle.command({ type: 'update-topic', topicId: topic.id, ...fields });
      else if (theme) {
        const known = new Set(circle.data.topics.map((t) => t.id));
        const state = await circle.command({ type: 'schedule-theme', themeId: theme.id, date });
        const made = state.topics.find((t) => !known.has(t.id));
        if (made) await circle.command({ type: 'update-topic', topicId: made.id, ...fields });
      } else {
        const known = new Set(circle.data.topics.map((t) => t.id));
        const state = await circle.command({ type: 'create-topic', ...fields, weeks: questions ? 1 : Number(weeks) });
        const made = state.topics.find((t) => !known.has(t.id));
        for (const body of questions ?? []) await circle.command({ type: 'add-note', topicId: made.id, kind: 'question', body });
        if (made) circle.say(`${made.title} is planned`, 'Open', () => circle.openTopic(made.id));
      }
      sheet.close();
    } catch (error) {
      problem = error.message;
    }
  }
  const cancel = () => circle.attempt(async () => {
    const id = topic.id;
    await circle.command({ type: 'delete-topic', topicId: id });
    sheet.close();
    circle.say('Gathering removed', 'Undo', () => circle.attempt(() => circle.command({ type: 'restore-topic', topicId: id })));
  });
  const remind = () => download(slug(topic.title) + '.ics', 'text/calendar', gatheringIcs(topic, circle.data.name));
</script>

<Sheet bind:this={sheet} title={topic ? 'Change this gathering' : 'Plan a gathering'} {onclose}>
  <form id="gathering" class="stack" onsubmit={save}>
    {#if questions}<p class="lead">{questions.length} {questions.length === 1 ? 'question' : 'questions'} from your photo will be added.</p>{/if}
    <label class="label">What are you planning?<input class="input" bind:value={title} required maxlength="100" placeholder="Romans 12, a BBQ, a film…" /></label>
    <div class="row">
      <label class="label grow">Day<input class="input" type="date" bind:value={date} required /></label>
      <label class="label grow">Time<input class="input" type="time" bind:value={time} /></label>
    </div>
    {#if topic?.attending && date !== start.date}<p class="quiet" role="status">On another day, everyone is asked again whether they’re coming.</p>{/if}
    <label class="label"><span>Where <small>optional</small></span><input class="input" bind:value={place} maxlength="80" /></label>
    <label class="label"><span>Before you come <small>optional</small></span><input class="input" bind:value={reading} maxlength="120" placeholder="Read Romans 12, or bring a chair" /></label>
    {#if !topic && !theme && !questions}
      <label class="label">Repeat
        <select class="input" bind:value={weeks}><option value={1}>Just this once</option>{#each [4, 6, 8, 12] as n}<option value={n}>Every week, {n} times</option>{/each}</select>
      </label>
    {/if}
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  </form>
  {#if topic}
    <div class="tools">
      <button type="button" onclick={remind}>{@html icon('calendar')}Add to my calendar</button>
      {#if circle.topics.length > 1}<button type="button" class="danger" onclick={cancel}>{@html icon('trash')}Remove</button>{/if}
    </div>
  {/if}
  {#snippet footer()}<button type="submit" form="gathering" class="btn primary block">{topic ? 'Save' : 'Plan it'}</button>{/snippet}
</Sheet>
