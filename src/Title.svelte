<script>
  // At the top of the notebook: which gathering is open, and the group it belongs to. The
  // group is a button, to go to another one or give it a new name.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { dayOf, daysTo, isLong, stretch, dayCount, relativeWord } from './calendar.js';
  let { topic, plan, ongroups } = $props();
  const when = $derived(!isLong(topic) ? relativeWord(dayOf(topic)) : daysTo(topic) ? stretch(topic) : dayCount(topic));
</script>

<div class="where">
  <h1 class="where-title" class:long={topic.title.length > 17} class:longest={topic.title.length > 34}>
    <span>{topic.title}</span>
  </h1>
  <p class="where-sub">
    <button
      type="button"
      class="group"
      onclick={ongroups}
      aria-haspopup="dialog"
      aria-label="{circle.data.name}. Switch, rename or start a group"
    >
      <span>{circle.data.name}</span>{@html icon('down')}
    </button>
    {#if !circle.online}<span class="off">Offline. Reconnecting…</span>{:else if !plan}<span>{when}</span>{/if}
  </p>
</div>
