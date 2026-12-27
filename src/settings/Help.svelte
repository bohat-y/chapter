<script>
  // Settings → Help & feedback: what people ask most, a word to us, and where else to find us.
  import { circle, example } from '../circle.svelte.js';
  import { icon } from '../icons.js';
  import { LINKS } from '../links.js';
  import Idea from './Idea.svelte';
  import Outside from './Outside.svelte';
  let { wide, device, build } = $props();
  const go = (e, page) => {
    e.preventDefault();
    circle.go('settings', page, wide);
  };
</script>

{#snippet to(page, title)}<a class="link" href="#settings-{page}" onclick={(e) => go(e, page)}>{title}</a>{/snippet}
{#snippet asks(question, answer)}
  <details name="help">
    <summary class="way"><b>{question}</b>{@html icon('down')}</summary>
    <p>{@render answer()}</p>
  </details>
{/snippet}

<div class="folio-body hub">
  <h3 class="part">Common questions</h3>
  <div class="ways">
    {#snippet invite()}Tap the empty seat at the table and send them the link. They choose a name and are in, without an
      account.{/snippet}
    {@render asks('How do I invite someone?', invite)}
    {#snippet read()}Everyone who has your group’s link. Share it only with the people you meet. Your highlights are
      only for you.{/snippet}
    {@render asks('Who can read our notes?', read)}
    {#snippet both()}Yes. {#if example}In a group of your own, Settings has “Use on another device”.{:else}{@render to(
          'device',
          'Use on another device',
        )} shows a code that you scan or type on the other one.{/if}{/snippet}
    {@render asks('Can I use two devices?', both)}
    {#snippet gone()}No. Look under {@render to('bin', 'Deleted and hidden notes')} and put it back.{/snippet}
    {@render asks('I deleted a note. Is it gone?', gone)}
  </div>

  <h3 class="part">Tell us</h3>
  <Idea {device} {build} />

  <h3 class="part">Contact us</h3>
  <ul class="ways">
    <li><Outside sign="plane" title="Telegram group" href={LINKS.telegram} /></li>
    <li><Outside sign="mail" title="Email" href={LINKS.email} /></li>
  </ul>
</div>
