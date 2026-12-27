<script>
  // You on another device: a code to scan or to type there. It works once, and this page notices.
  import { onMount } from 'svelte';
  import { renderSVG } from 'uqr';
  import { circle, identity, handoverLink } from '../circle.svelte.js';
  import { icon } from '../icons.js';
  import { leave, check } from '../handover.js';
  import { spaced } from '../../shared/handover.js';
  import Figure from '../Figure.svelte';
  let { wide } = $props();

  let made = $state.raw(null); // { code, receipt, minutes }
  let now = $state('making'); // making | ready | over | done | failed
  let problem = $state('');
  let ends = 0,
    left = false,
    busy = false;
  async function make() {
    now = 'making';
    try {
      const next = await leave();
      if (left) return;
      made = next;
      ends = Date.now() + next.minutes * 60000;
      now = 'ready';
    } catch (error) {
      problem = error.message;
      now = 'failed';
    }
  }
  async function look() {
    if (now !== 'ready' || document.hidden || busy) return;
    busy = true;
    try {
      if (await check(made)) now = 'done';
      else if (Date.now() >= ends) now = 'over';
    } catch {} // no connection for a moment
    busy = false;
  }
  onMount(() => {
    make();
    const asking = setInterval(look, 3000);
    document.addEventListener('visibilitychange', look);
    return () => {
      left = true;
      clearInterval(asking);
      document.removeEventListener('visibilitychange', look);
    };
  });
</script>

{#snippet scan()}
  <section class="card doing">
    <h3>{wide ? 'Scan this with your phone' : 'Or scan this'}</h3>
    {#if !wide}<p class="sees">Point the other device’s camera at it.</p>{/if}
    <div class="qr" role="img" aria-label="QR code that makes another device yours">
      {@html renderSVG(handoverLink(made.code), { border: 1, blackColor: '#293d35', whiteColor: '#fffdf7' })}
    </div>
  </section>
{/snippet}
{#snippet type()}
  <section class="card doing">
    <h3>{wide ? 'Or type this code' : 'Type this code'}</h3>
    <p class="sees">On the other device, open <b>{location.host}</b> and choose “I use Chapter on another device”.</p>
    <p class="code">{spaced(made.code)}</p>
  </section>
{/snippet}

{#if now === 'done'}
  <div class="plate-scene"><Figure look={circle.look(identity.id)} size={wide ? 112 : 132} scene="hop" /></div>
{/if}
<div class="folio-body" aria-live="polite">
  {#if now === 'ready'}
    <p class="sees">Be {circle.called} there too, with your groups and highlights.</p>
    {#if wide}{@render scan()}{@render type()}{:else}{@render type()}{@render scan()}{/if}
    <p class="sees">
      It works once, within {made.minutes} minutes. Whoever uses it becomes you, so keep it to yourself.
    </p>
    <a class="link" href="#me">Is this the new device? Type a code here</a>
  {:else if now === 'done'}
    <h3 class="big-line">You’re {circle.called} there too now</h3>
    <p class="sees">
      Notes stay the same on both. New groups, highlights and hidden notes don’t. To copy them, make a new code on the
      device that has them.
    </p>
    <button type="button" class="btn block" onclick={make}>Make a new code</button>
  {:else if now === 'over'}
    <p class="sees">This code has run out.</p>
    <button type="button" class="btn primary block" onclick={make}>Make a new code</button>
  {:else if now === 'failed'}
    <p class="problem" role="alert">{problem}</p>
    <button type="button" class="btn primary block" onclick={make}>{@html icon('undo')}Try again</button>
  {:else}
    <p class="sees">Making a code…</p>
  {/if}
</div>
