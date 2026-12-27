<script>
  // A gathering that is still to come: when, where, and are you coming? It looks like an
  // invitation, so that nobody takes it for the question you will talk about.
  import { circle, identity } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { dayOf, isLong, stretch, comingDay, clockLabel } from './calendar.js';
  import { going, invitation } from './going.js';
  import { gatheringIcs, download, slug } from './ics.js';
  import Attend from './Attend.svelte';
  import Day from './Day.svelte';
  let { onwho, onchange } = $props();
  const topic = $derived(circle.topic);
  const day = $derived(dayOf(topic));
  const all = $derived(circle.attendance(topic));
  // The others by name, as you would say it; a crowd by number.
  const list = new Intl.ListFormat('en');
  const who = (people, one, many) => {
    const names = people.filter((m) => m.id !== identity.id).map((m) => circle.name(m.id));
    if (!names.length) return '';
    return `${names.length > 3 ? `${names.length} others` : list.format(names)} ${names.length > 1 ? many : one}.`;
  };
  const said = $derived(
    [who(all.yes, `is ${going(topic).are}`, `are ${going(topic).are}`), who(all.no, 'can’t', 'can’t')]
      .filter(Boolean)
      .join(' '),
  );
  const remind = () => download(slug(topic.title) + '.ics', 'text/calendar', gatheringIcs(topic, circle.data.name));
</script>

<section class="slip" aria-label="The plan">
  <div class="slip-when">
    <Day {topic} />
    <p>
      <b>
        {#if isLong(topic)}{stretch(topic)}{:else}{[comingDay(day), clockLabel(topic.time)]
            .filter(Boolean)
            .join(' at ')}{/if}
      </b>{#if isLong(topic) && topic.time}<span>{clockLabel(topic.time)} each day</span>{/if}{#if topic.place}<span>
          {topic.place}
        </span>{/if}{#if topic.reading}<small>{topic.reading}</small>{/if}
    </p>
    {#if circle.answer(topic) === 'yes'}<button
        type="button"
        class="round"
        aria-label="Add to my calendar"
        onclick={remind}
      >
        {@html icon('calendar')}
      </button>{/if}
    <button type="button" class="round" aria-label="Change this gathering" onclick={onchange}>
      {@html icon('edit')}
    </button>
  </div>
  <div class="slip-answer">
    {#if !circle.answer(topic)}<h2>{invitation(topic)}</h2>{/if}
    <Attend {topic} />
    <button type="button" class="slip-who" onclick={onwho}>
      <span>
        {said || (circle.answer(topic) ? 'Nobody else has answered yet.' : 'Nobody has answered yet.')}
      </span>{@html icon('right')}
    </button>
  </div>
</section>
