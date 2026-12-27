<script>
  // Ink or low poly, and how fast everything moves, with a little table that shows it at once.
  import { circle, identity } from '../circle.svelte.js';
  import { lowpoly } from '../lowpoly.svelte.js';
  import { look as lookOf } from '../people.js';
  import { SPEEDS, calm, lasts, speedName, taste } from '../taste.svelte.js';
  import Figure from '../Figure.svelte';
  import Thing from '../Thing.svelte';
  import Switch from './Switch.svelte';
  let { wide, device } = $props();

  const STYLES = [
    ['ink', 'Ink'],
    ['low', 'Low poly'],
  ];
  const you = $derived(circle.look(identity.id));
  // You between two others, from the group if there are any.
  const table = $derived.by(() => {
    const others = circle.members.filter((m) => m.id !== identity.id).map(lookOf);
    const guests = ['dorothy', 'peter', 'monica'].filter((p) => p !== you.persona).map((persona) => ({ persona }));
    const [left, right] = [...others.slice(0, 2), ...guests];
    return [left, you, right];
  });

  let speaking = $state(-1);
  let clock;
  function talk() {
    clearTimeout(clock);
    if (calm()) return (speaking = -1);
    const next = (speaking + 1) % 3;
    speaking = -1;
    clock = setTimeout(() => {
      speaking = next;
      clock = setTimeout(() => (speaking = -1), lasts(1900));
    }, 30);
  }
  $effect(() => () => clearTimeout(clock));

  async function draw(people) {
    taste.draw(people);
    if (people === 'low') await lowpoly.load();
    talk();
  }
  const speed = $derived(SPEEDS.indexOf(taste.speed));
</script>

<div class="little-table" aria-hidden="true">
  <ul>
    {#each table as look, i}
      <li>
        <Figure
          {look}
          size={wide ? 88 : 82}
          shade={i === 1}
          enter={false}
          scene={speaking === i ? 'post' : ''}
        />{#if speaking === i}<span class="says"><i></i><i></i><i></i></span>{/if}{#if i < 2}<Thing
            kind={i ? 'candle' : 'cup'}
          />{/if}
      </li>
    {/each}
  </ul>
  <i class="plank"></i>
</div>
<div class="folio-body">
  <fieldset class="label">
    <legend>How people are drawn</legend>
    <div class="seg">
      {#each STYLES as [value, text]}
        <label>
          <input
            type="radio"
            name="people"
            {value}
            checked={taste.people === value}
            onchange={() => draw(value)}
          />{text}
        </label>
      {/each}
    </div>
    {#if lowpoly.failed && taste.people === 'low'}
      <p class="sees" role="status">Couldn’t load the low-poly people, so everyone stays in ink.</p>
    {/if}
  </fieldset>
  {#if taste.quiet}
    <p class="sees">Your {device} asks for less motion, so everything here keeps still.</p>
  {:else}
    <label class="label pace">
      <span>Animation speed<output>{speedName(taste.speed)}</output></span>
      <input
        type="range"
        min="0"
        max={SPEEDS.length - 1}
        step="1"
        value={speed}
        aria-valuetext={speedName(taste.speed)}
        style="--fill: {(speed / (SPEEDS.length - 1)) * 100}%"
        oninput={(e) => taste.pace(SPEEDS[e.currentTarget.value])}
        onchange={talk}
      />
      <span class="ends" aria-hidden="true"><i>Off</i><i>Normal</i><i>Fast</i></span>
    </label>
    <div class="card">
      <Switch
        title="Moving background"
        about="Books and crosses drift slowly behind everything"
        on={taste.drift && !!taste.speed}
        off={!taste.speed}
        onturn={(on) => taste.turn('drift', on)}
      />
    </div>
  {/if}
</div>
