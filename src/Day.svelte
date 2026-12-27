<script>
  // The date of a gathering on a tile; for several days, from the first to the last.
  import { dayOf, lastOf, isLong, fmt } from './calendar.js';
  let { topic } = $props();
  const number = (s) => fmt(s, { day: 'numeric' });
</script>

<span class="day" class:long={isLong(topic)}>
  <span>{fmt(dayOf(topic), { month: 'short' })}</span><b>
    {number(dayOf(topic))}{#if isLong(topic)}–{number(lastOf(topic))}{/if}
  </b>
</span>
