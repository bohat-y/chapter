<script>
  // Point a camera, or send the link. That is all anyone needs to join.
  import { renderSVG } from 'uqr';
  import { circle, room, shareLink, example } from './circle.svelte.js';
  import { icon } from './icons.js';
  import Sheet from './Sheet.svelte';
  let { fresh = false, onclose } = $props();
  const link = shareLink();
  let copied = $state(false);
  let stuck = $state(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      setTimeout(() => (copied = false), 1800);
    } catch {
      stuck = true;
    }
  }
  const share = () => navigator.share({ title: circle.data.name, text: `Join ${circle.data.name} on Chapter`, url: link }).catch(() => {});
</script>

{#if example}
  <Sheet title="This is the example" {onclose}>
    <p class="lead">It lives only on your phone, so nobody can join it. Start a group of your own and you’ll get a code to share.</p>
    <a class="link" href="?example&join=arch">See how an invitation opens</a>
    {#snippet footer()}<a class="btn primary block" href="?start">Start a group</a>{/snippet}
  </Sheet>
{:else}
<Sheet title={fresh ? 'Your group is ready' : 'Invite people'} {onclose}>
  <p class="lead">{fresh ? 'Now bring the others in. ' : ''}They point their phone camera at this. No app, no account.</p>
  <div class="qr" role="img" aria-label="QR code that opens {circle.data.name}">{@html renderSVG(link, { border: 1, blackColor: '#293d35', whiteColor: '#fffdf7' })}</div>
  <p class="address">{link.replace(/^https?:\/\//, '')}</p>
  <div class="row">
    <button type="button" class="btn primary grow" onclick={copy}>{@html icon(copied ? 'check' : 'link')}{copied ? 'Copied' : 'Copy link'}</button>
    {#if navigator.share}<button type="button" class="btn grow" onclick={share}>{@html icon('share')}Send it</button>{/if}
  </div>
  {#if stuck}<p class="quiet" role="alert">Copying didn’t work here. Press and hold the link above to copy it.</p>{/if}
  <a class="link" href="?room={room}&join=arch">See what they’ll see</a>
  <p class="quiet">Anyone with the link can read and write here, so share it only with your group.</p>
  {#if circle.room === 'demo'}<p class="quiet">This is the open example, so anyone can come and go. Start your own group to keep things between you.</p>{/if}
</Sheet>
{/if}
