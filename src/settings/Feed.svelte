<script>
  // The feed: a private link of your own, which only the server can undo.
  import { circle } from '../circle.svelte.js';
  import Switch from './Switch.svelte';
  let { link, onlink } = $props();

  const subscribe = (on) =>
    circle.attempt(async () => {
      const { url = '' } = await circle.client.memberRequest('subscription', { action: on ? 'issue' : 'revoke' });
      onlink(url);
    });

  let input = $state();
  let told = $state(''); // what happened to the link, for a moment
  let timer;
  async function copy() {
    let ok = true;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      ok = false;
      input.select();
    }
    told = ok ? 'Copied' : 'Couldn’t copy. It is selected, so copy it by hand.';
    clearTimeout(timer);
    timer = setTimeout(() => (told = ''), ok ? 2000 : 6000);
  }
</script>

<div class="folio-body">
  <Switch
    card
    title="New notes in your feed reader"
    about="A private link, only for you"
    on={!!link}
    onturn={subscribe}
  />
  {#if link}
    <div class="feed-link">
      <input
        class="input"
        readonly
        value={link}
        aria-label="Your feed link"
        bind:this={input}
        onfocus={() => input.select()}
      /><button type="button" class="btn primary" onclick={copy}>Copy</button>
    </div>
  {/if}
  <p class="sees told" role="status">{told}</p>
  <p class="sees">
    {link
      ? 'Anyone who has this link can read the group’s notes. Turn it off and it stops working.'
      : 'For people who follow news in an app like Feedly or NetNewsWire: the group’s notes, replies and gatherings then show up there. Nothing is shared until you turn it on.'}
  </p>
</div>
