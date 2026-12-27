<script>
  // Everyone in the circle, when there are more than fit at the table.
  import { circle, identity, example } from './circle.svelte.js';
  import { icon } from './icons.js';
  import Sheet from './Sheet.svelte';
  import Bust from './Bust.svelte';
  let { onpick, oninvite, onclose } = $props();
</script>

<Sheet title={circle.data.name} {onclose}>
  <ul class="faces">
    {#each circle.members as m (m.id)}
      <li>
        <button type="button" class:you={m.id === identity.id} onclick={() => onpick(m.id)}>
          <span class="face">
            <Bust stand look={circle.look(m.id)} size={68} shade={m.id === identity.id} mood={circle.moods.get(m.id)} />
          </span>
          <span class="face-name">{m.id === identity.id ? circle.called : circle.name(m.id)}</span>
          {#if circle.role(m.id) || (m.id === identity.id && circle.called !== 'You')}<span class="face-tag">
              {[m.id === identity.id && circle.called !== 'You' && 'You', circle.role(m.id)].filter(Boolean).join(', ')}
            </span>{/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if !example}<button type="button" class="btn block" onclick={oninvite}>
      {@html icon('invite')}Invite someone
    </button>{/if}
</Sheet>
