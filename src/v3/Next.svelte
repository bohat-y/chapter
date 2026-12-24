<script>
  // One gathering to look forward to, in one line: later today, or the next one.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { dayOf, daysFrom, fmt, clockLabel } from '../calendar.js';
  let { topic, onclick } = $props();
  const mine = $derived(circle.answer(topic));
  const day = $derived(dayOf(topic));
  const today = $derived(!daysFrom(day));
  const at = $derived(clockLabel(topic.time));
  const coming = $derived(circle.attendance(topic).yes.length);
</script>

<button type="button" class="next" class:today {onclick}>
  {#if !today}<span class="day" aria-hidden="true"><span>{fmt(day, { month: 'short' })}</span><b>{fmt(day, { day: 'numeric' })}</b></span>{/if}
  <span class="gather-body">
    <b>{today ? `Today, ${at}` : topic.title}</b>
    <small>{(today ? [topic.place, coming && `${coming}\u00a0coming`] : [daysFrom(day) === 1 ? 'Tomorrow' : fmt(day, { weekday: 'long' }), at, topic.place, coming && `${coming}\u00a0coming`]).filter(Boolean).join(', ')}</small>
  </span>
  <span class="next-mine" class:open={!mine}>{#if mine === 'yes'}{@html icon('check')}Coming{:else if mine === 'no'}Can’t{:else}Coming?{/if}</span>
</button>
