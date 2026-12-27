<script>
  // A small menu for things you rarely need. What is in it exists only while it is open, so
  // every card can have one.
  import { icon } from './icons.js';
  let { label = 'More', children } = $props();
  const id = $props.id();
  let button, menu;
  let open = $state(false);
  // Before the first frame it is painted in, or it flashes in the corner.
  function toggling(e) {
    if (e.newState === 'open') {
      open = true;
      requestAnimationFrame(place);
      addEventListener('scroll', away, true); // its button would slide from under it
    } else removeEventListener('scroll', away, true);
  }
  const away = (e) => !menu.contains(e.target) && menu.hidePopover();
  function place() {
    // The button is smaller while pressed, but its middle stays where it is.
    const r = button.getBoundingClientRect();
    const middle = { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
    const below = middle.y + button.offsetHeight / 2 + 4,
      above = middle.y - button.offsetHeight / 2 - 4 - menu.offsetHeight;
    menu.style.right = `${document.documentElement.clientWidth - middle.x - button.offsetWidth / 2}px`;
    menu.style.top = `${below + menu.offsetHeight + 12 < innerHeight || above < 12 ? Math.max(12, Math.min(below, innerHeight - menu.offsetHeight - 12)) : above}px`;
  }
</script>

<button type="button" class="round" bind:this={button} popovertarget={id} aria-label={label}>
  {@html icon('more')}
</button>
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  {id}
  class="more"
  popover="auto"
  data-no-swipe
  bind:this={menu}
  onbeforetoggle={toggling}
  ontoggle={(e) => e.newState === 'closed' && (open = false)}
  onclick={(e) => e.target.closest('button') && menu.hidePopover()}
>
  {#if open}{@render children()}{/if}
</div>
