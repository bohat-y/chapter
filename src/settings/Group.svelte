<script>
  // What everyone in the group shares: its name, who is in it, and whether the world map counts it.
  import { untrack } from 'svelte';
  import { circle, example, forget, identity, room } from '../circle.svelte.js';
  import { icon } from '../icons.js';
  import Bust from '../Bust.svelte';
  import Switch from './Switch.svelte';
  let { device, onperson, oninvite, onyou } = $props();

  let name = $state(untrack(() => circle.data.name));
  async function rename() {
    if (!name.trim()) return (name = circle.data.name);
    if (name.trim() === circle.data.name) return;
    if (await circle.attempt(() => circle.command({ type: 'rename-circle', name }))) circle.say('Saved');
  }
  const count = (shown) => circle.attempt(() => circle.command({ type: 'world-map', shown }));
  function leave() {
    forget(room);
    location.href = location.pathname;
  }
  const isYou = (m) => m.id === identity.id;
  // Without a name you are "You" already.
  const tagOf = (m) => [isYou(m) && circle.called !== 'You' && 'You', circle.role(m.id)].filter(Boolean).join(', ');
</script>

<div class="folio-body">
  <label class="label">
    Group name, the same for everyone<input
      class="input"
      bind:value={name}
      maxlength="60"
      enterkeyhint="done"
      onchange={rename}
      onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  </label>
  <ul class="faces">
    {#each circle.members as m (m.id)}
      <li>
        <button type="button" class:you={isYou(m)} onclick={(e) => (isYou(m) ? onyou(e) : onperson(m.id))}>
          <span class="face"><Bust stand look={circle.look(m.id)} size={68} shade={isYou(m)} /></span><span
            class="face-name"
          >
            {isYou(m) ? circle.called : circle.name(m.id)}
          </span>{#if tagOf(m)}<span class="face-tag">{tagOf(m)}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if !example}
    <button type="button" class="btn block" onclick={oninvite}>{@html icon('invite')}Invite someone</button>
    <Switch
      card
      title="Count us on the world map"
      about="Only as one more group in your country. No name, no notes, no link."
      on={!circle.data.offMap}
      onturn={count}
    />
    <button type="button" class="btn block warn" onclick={leave}>
      {@html icon('close')}Remove from this {device}
    </button>
    <p class="sees">
      Only takes {circle.data.name} off your list. The notes stay, and your invitation link opens it again.
    </p>
  {/if}
</div>
