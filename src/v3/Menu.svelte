<script>
  // Everything beside the conversation, behind one button: the word, and your own face. What you never look for while
  // talking is one step further, in Settings.
  import { circle, identity, example } from './circle.svelte.js';
  import { icon } from './icons.js';
  import Bust from './Bust.svelte';
  let { wide, oninvite } = $props();
  const id = $props.id();
  let button, menu;
  // Browsers that can’t tie the menu to the button in CSS get the same place worked out here.
  const tied = CSS.supports('position-area: block-end span-inline-start');
  function place(e) {
    if (e.newState !== 'open' || tied) return;
    const r = button.getBoundingClientRect();
    menu.style.cssText = `inset: ${r.bottom + 6}px ${innerWidth - r.right}px auto auto; margin: 0`;
  }
  const go = (view, page) => {
    menu.hidePopover();
    circle.go(view, page);
  };
  const places = [['plan', 'calendar', 'Gatherings'], ['library', 'shelf', 'Library'], ['map', 'globe', 'World map'], ['present', 'screen', 'Big screen']];
</script>

<!-- Safari doesn’t focus a clicked button by itself, and then could not return to it. -->
<button type="button" class="me" bind:this={button} popovertarget={id} onclick={() => button.focus()} aria-label="Menu, {circle.called}">Menu<Bust look={circle.look(identity.id)} size={wide ? 40 : 38} /></button>
<div {id} class="aside" popover="auto" bind:this={menu} onbeforetoggle={place}>
  <button type="button" class="aside-you" onclick={() => go('settings', 'you')}><Bust look={circle.look(identity.id)} size={34} /><span><b>{circle.called}</b><small>Name and picture</small></span></button>
  <ul>
    {#if !example}<li><button type="button" onclick={() => { menu.hidePopover(); oninvite(); }}>{@html icon('invite')}Invite someone</button></li>{/if}
    {#each places as [view, sign, text]}<li><button type="button" onclick={() => go(view)}>{@html icon(sign)}{text}</button></li>{/each}
  </ul>
  <button type="button" class="aside-settings" onclick={() => go('settings', wide ? 'you' : '')}>{@html icon('sliders')}Settings</button>
</div>
