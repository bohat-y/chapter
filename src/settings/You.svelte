<script>
  // Your name, your figure or photo, and your role in this group.
  import { untrack } from 'svelte';
  import { circle, identity } from '../circle.svelte.js';
  import { icon } from '../icons.js';
  import { resizeAvatar } from '../image.js';
  import { CHOICES, look as lookOf, nameOfPersona } from '../people.js';
  import Bust from '../Bust.svelte';
  import Figure from '../Figure.svelte';
  let { wide, hop = $bindable() } = $props();

  const ROLES = [
    ['', 'Member'],
    ['guest', 'Guest'],
    ['speaker', 'Speaker'],
  ];
  const me = $derived(circle.me);
  const look = $derived(circle.look(identity.id));
  const elsewhere = circle.others().here.length > 0;
  const taken = $derived(circle.data.members.filter((m) => m.id !== identity.id).map((m) => lookOf(m).persona));
  let name = $state(untrack(() => (me.name === 'You' ? '' : me.name)));
  let problem = $state('');

  async function rename() {
    const next = name.trim();
    if (!next) return (problem = 'What should the others call you?');
    problem = '';
    if (next !== me.name) await circle.be({ name: next });
  }
  function become(persona) {
    hop++;
    circle.be({ persona, image: '' });
  }
  async function photo(e) {
    problem = '';
    try {
      circle.be({ image: await resizeAvatar(e.target.files[0]) });
    } catch (error) {
      problem = error.message;
    }
    e.target.value = '';
  }
</script>

{#if !wide}<div class="plate-scene"><Figure {look} size={132} turn={hop} /></div>{/if}
<div class="folio-body">
  <p class="sees">
    Everyone in {circle.data.name} sees this.{elsewhere
      ? ' Your other groups keep the name and picture you have there.'
      : ''}
  </p>
  <label class="label">
    Your name<input
      class="input"
      bind:value={name}
      maxlength="30"
      autocomplete="given-name"
      enterkeyhint="done"
      aria-invalid={!!problem && !name.trim()}
      onchange={rename}
      onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  </label>
  {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  <fieldset class="label">
    <legend>How you look</legend>
    <div class="cast">
      {#each CHOICES as p (p)}
        <label class="cast-one">
          <input
            type="radio"
            name="persona"
            value={p}
            checked={!look.image && look.persona === p}
            onchange={() => become(p)}
          /><span class="cast-edge"><Bust stand look={{ persona: p }} size={56} /></span><span>
            {nameOfPersona(p).split(' ').at(-1)}
          </span>{#if taken.includes(p)}<span class="sr">, someone here has this one</span>{/if}
        </label>
      {/each}
    </div>
  </fieldset>
  <div class="row wrap">
    <label class="btn small file">
      {@html icon('photo')}{look.image ? 'Change photo' : 'Use a photo instead'}<input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onchange={photo}
      />
    </label>
    {#if look.image}
      <button type="button" class="btn small ghost" onclick={() => circle.be({ image: '' })}>Remove photo</button>
    {/if}
  </div>
  <fieldset class="label">
    <legend>Your role <small>shown on your notes</small></legend>
    <div class="seg">
      {#each ROLES as [value, text]}
        <label>
          <input
            type="radio"
            name="role"
            {value}
            checked={(me.tag ?? '') === value}
            onchange={() => circle.be({ tag: value || null })}
          />{text}
        </label>
      {/each}
    </div>
  </fieldset>
</div>
