<script>
  import { figureSvg, PERSONA_NAMES } from '../figures.js';
  import { PERSONAS } from '../../shared/state.js';

  let { flow = 'chair', circleName, members = [], identity, onJoin } = $props();

  const used = (p) => members.filter((m) => m.persona === p).length;
  let name = $state(identity?.name && identity.name !== 'You' ? identity.name : '');
  let persona = $state(
    identity?.persona && PERSONAS.includes(identity.persona)
      ? identity.persona
      : [...PERSONAS].sort((a, b) => used(a) - used(b))[0],
  );
  let busy = $state(false);
  let err = $state('');

  const inviter = $derived(members.find((m) => m.name && m.name !== 'You')?.name || 'Your circle');

  async function submit(e) {
    e.preventDefault();
    const nm = name.trim();
    if (!nm || busy) return;
    busy = true;
    err = '';
    try {
      await onJoin(nm, persona);
    } catch (ex) {
      err = ex.message;
      busy = false;
    }
  }
</script>

<div class="scrim join-scrim">
  <div class="join-sheet {flow}">
    {#if flow === 'arch'}
      <p class="join-kicker">{inviter} invited you in</p>
      <div class="arch-door">
        <div class="arch-sign">{circleName}</div>
        <div class="door"><span class="door-split"></span><span class="knocker"></span></div>
      </div>
    {:else}
      <p class="join-kicker">{inviter} saved you a seat for</p>
      <h1 class="join-title">{circleName}</h1>
      <div class="seat-row">
        {#each members.slice(0, 4) as m (m.id)}
          <div class="seat"><div class="seat-fig">{@html figureSvg(m.persona)}</div><span>{m.name}</span></div>
        {/each}
        <div class="seat you">
          <span class="seat-badge">Your seat</span>
          <div class="seat-fig">{@html figureSvg(persona)}</div>
          <span class="seat-card">{name || 'You'}</span>
        </div>
      </div>
    {/if}

    <form onsubmit={submit}>
      <div class="field-label">{flow === 'arch' ? 'Your name' : 'Write your name on the card'}</div>
      <input bind:value={name} required maxlength="30" placeholder="e.g. Anna" autocomplete="given-name" />
      <div class="field-label">Your figure</div>
      <div class="figure-picker" role="radiogroup" aria-label="Your figure">
        {#each PERSONAS as p}
          <button type="button" class="figure-option" role="radio" aria-pressed={p === persona} aria-checked={p === persona} onclick={() => (persona = p)}>
            {@html figureSvg(p)}<span>{PERSONA_NAMES[p].split(' ').at(-1)}</span>
          </button>
        {/each}
      </div>
      <p class="err">{err}</p>
      <div class="sheet-actions"><button type="submit" class="btn primary wide" disabled={busy}>{flow === 'arch' ? 'Knock' : 'Take a seat'}</button></div>
    </form>
  </div>
</div>
