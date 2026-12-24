<script>
  // A gathering that is still to come: when, where, and are you coming?
  import { circle, identity } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { dayOf, relativeDay, clockLabel } from '../calendar.js';
  import { gatheringIcs, download, slug } from './ics.js';
  import Attend from './Attend.svelte';
  let { onwho, onchange } = $props();
  const topic = $derived(circle.topic);
  const all = $derived(circle.attendance(topic));
  // The others by name, as you would say it; a crowd by number.
  const list = new Intl.ListFormat('en');
  const who = (people, one, many) => {
    const names = people.filter((m) => m.id !== identity.id).map((m) => circle.name(m.id));
    if (!names.length) return '';
    return `${names.length > 3 ? `${names.length} others` : list.format(names)} ${names.length > 1 ? many : one}.`;
  };
  const said = $derived([who(all.yes, 'is coming', 'are coming'), who(all.no, 'can’t', 'can’t')].filter(Boolean).join(' '));
  const remind = () => download(slug(topic.title) + '.ics', 'text/calendar', gatheringIcs(topic, circle.data.name));
</script>

<section class="ask" aria-label="The plan">
  <div class="ask-card ahead">
    <div class="ahead-when">
      <p><b>{[relativeDay(dayOf(topic)), clockLabel(topic.time)].filter(Boolean).join(' at ')}</b>{#if topic.place}<span>{topic.place}</span>{/if}{#if topic.reading}<small>{topic.reading}</small>{/if}</p>
      {#if circle.answer(topic) === 'yes'}<button type="button" class="round" aria-label="Add to my calendar" onclick={remind}>{@html icon('calendar')}</button>{/if}
      <button type="button" class="round" aria-label="Change this gathering" onclick={onchange}>{@html icon('edit')}</button>
    </div>
    <Attend {topic} />
    <button type="button" class="ahead-who" onclick={onwho}><span>{said || (circle.answer(topic) ? 'Nobody else has answered yet.' : 'Nobody has answered yet.')}</span>{@html icon('right')}</button>
  </div>
</section>
