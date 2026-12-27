<script>
  // One gathering in one line: later today, the next one, or one that is on for days.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { dayOf, daysTo, isLong, stretch, dayCount, comingDay, clockLabel } from './calendar.js';
  import { going } from './going.js';
  import Day from './Day.svelte';
  let { topic, onclick } = $props();
  const mine = $derived(circle.answer(topic));
  const day = $derived(dayOf(topic));
  const long = $derived(isLong(topic));
  const today = $derived(topic.id === circle.topic?.id); // the page you are on
  const at = $derived(clockLabel(topic.time));
  const yes = $derived(circle.attendance(topic).yes.length);
  const coming = $derived(yes && `${yes}\u00a0${going(topic).are.replace(' ', '\u00a0')}`);
  const said = $derived(
    today
      ? [topic.place, coming]
      : [
          long ? (daysTo(topic) ? stretch(topic) : dayCount(topic).replace('d', 'D')) : comingDay(day),
          at,
          topic.place,
          coming,
        ],
  );
</script>

<button type="button" class="next" class:today {onclick}>
  {#if !today}<Day {topic} />{/if}
  <span class="gather-body">
    <b>{!today ? topic.title : at ? `${long ? 'Each day' : 'Today'}, ${at}` : 'Who takes part'}</b>
    <small>{said.filter(Boolean).join(', ')}</small>
  </span>
  <span class="next-mine" class:open={!mine}>
    {#if mine === 'yes'}{@html icon('check')}{going(topic).short}{:else if mine === 'no'}Can’t{:else}{going(topic)
        .ask}{/if}
  </span>
</button>
