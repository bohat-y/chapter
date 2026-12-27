<script>
  // Everyone at the table, with their names on its edge. When there are more people than
  // room, whoever wrote or reacted last is always among those you see. For a gathering still
  // to come (`plan`), those who are coming are there, whoever hasn't said is faint, and
  // whoever can't isn't at the table.
  import { circle, identity } from './circle.svelte.js';
  import { icon } from './icons.js';
  import Figure from './Figure.svelte';
  import Thing from './Thing.svelte';
  let { max = 58, plan = null, onpick, onmore, oninvite } = $props();
  let width = $state(0);
  let ready = false; // the first time they come up one by one; after that, at once
  // Coming through the door you have just seen them all sitting here.
  const seen = circle.arriving ? new Set(circle.members.map((m) => m.id)) : null;
  $effect(() => {
    if (width) ready = true;
  });

  const here = (id) => !plan || circle.answer(plan, id) === 'yes';
  const away = (id) => !!plan && circle.answer(plan, id) === 'no';
  const me = $derived(away(identity.id) ? 0 : 1);
  const others = $derived(circle.members.filter((m) => m.id !== identity.id && !away(m.id)));
  const room = $derived(Math.max(4, Math.floor((width - 12) / 50)));
  const seated = $derived.by(() => {
    if (others.length < room) return others;
    const last = circle.lately;
    const near = new Set(
      [...others]
        .sort((a, b) => here(b.id) - here(a.id) || (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0))
        .slice(0, room - 2),
    );
    return others.filter((m) => near.has(m));
  });
  const more = $derived(others.length - seated.length);
  const free = $derived(!more && others.length + me < Math.min(room, 7)); // a seat for one more
  const count = $derived(seated.length + me + (more || free ? 1 : 0));
  const pitch = $derived(Math.min(max * 1.09, (width - 12) / count));
  const size = $derived(Math.min(max, pitch * 1.03));
  // Which gap between two seats each thing stands in: never in front of a face.
  const things = $derived(
    count > 3
      ? { 1: 'cup', [Math.round(count / 2)]: 'candle', [count - 1]: 'book' }
      : count === 3
        ? { 1: 'cup', 2: 'candle' }
        : { 1: 'candle' },
  );
  // Now and then a heart drifts up from a gap where nothing stands, or out of the cup.
  const gap = $derived([count - 2, count - 3, 2].find((k) => k > 0 && k < count && !things[k]) ?? 1);
</script>

{#snippet seat(m, i, name)}
  {@const mood = circle.moods.get(m.id)}
  {@const you = m.id === identity.id}
  {@const role = circle.role(m.id)}
  {@const sits = here(m.id)}
  <li data-who={m.id}>
    <button
      type="button"
      class="seat-at"
      class:you
      class:waiting={!sits}
      aria-label={`${name}${you && name !== 'You' ? ', you' : ''}${role ? `, ${role.toLowerCase()}` : ''}. ${sits ? (you ? 'Your settings' : '') : you ? 'Say you’re coming' : 'Hasn’t said yet'}`}
      onclick={() => (you && !sits ? circle.attend(plan.id, 'yes') : onpick(m.id))}
    >
      <Figure
        look={circle.look(m.id)}
        {size}
        shade={you}
        enter={!seen?.has(m.id)}
        delay={ready ? 0 : i * 90}
        scene={mood}
      />
      {#if !sits}<i class="unsaid" aria-hidden="true">?</i>{/if}
      {#if mood === 'post'}<span class="says" aria-hidden="true"><i></i><i></i><i></i></span>{/if}
      {#if mood === 'love'}<Thing kind="heart" />{/if}
      <span class="seat-name">{name}</span>
    </button>
    {#if things[i + 1]}<Thing kind={things[i + 1]} />{/if}
  </li>
{/snippet}

<section
  class="council"
  aria-label="At the table"
  bind:clientWidth={width}
  style="--pitch: {pitch}px; --thing: {max > 70 ? 1 : 0.8}"
>
  <i class="plank" aria-hidden="true"></i>
  {#if width}
    <ul class="council-seats">
      {#each seated as m, i (m.id)}{@render seat(m, i, circle.name(m.id))}{/each}
      {#if me}{@render seat({ id: identity.id }, seated.length, circle.called)}{/if}
      {#if more}
        <li>
          <button type="button" class="seat-at" aria-label="{more} more people. See everyone" onclick={onmore}>
            <span class="seat-more">+{more}</span><span class="seat-name">more</span>
          </button>
        </li>
      {:else if free}
        <li>
          <button type="button" class="seat-at" onclick={oninvite}>
            <span class="seat-more open">{@html icon('invite')}</span><span class="seat-name">Invite</span>
          </button>
        </li>
      {/if}
    </ul>
    <span class="now-and-then" style="left: calc(50% + {(gap - count / 2) * pitch - 10}px)">
      <Thing kind="heart" />
    </span>
  {/if}
</section>
