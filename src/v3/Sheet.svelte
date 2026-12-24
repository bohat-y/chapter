<script>
  // Slides up from the bottom on a phone, sits in the middle on a wide screen. `face` is whose
  // it is, beside the title. Pull it down, tap outside, or press Escape to put it away.
  import { icon } from './icons.js';
  import { calm, briskly } from './taste.svelte.js';
  let { title = '', onclose, face, actions, children, footer, wide = false, plain = false } = $props();
  const uid = $props.id();
  let dialog;
  let leaving = false;

  export function close() {
    dialog?.close();
  }
  function setup(node) {
    dialog = node;
    node.showModal();
    // Safari has no closedby yet: treat a press that starts and ends outside as a close.
    const outside = (e) => {
      const box = node.querySelector('.sheet-body').getBoundingClientRect();
      return e.target === node && (e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left || e.clientX > box.right);
    };
    let began = false;
    const down = (e) => (began = outside(e));
    const click = (e) => began && outside(e) && node.close();
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      node.addEventListener('pointerdown', down);
      node.addEventListener('click', click);
    }
    return { destroy: () => node.open && node.close() };
  }
  function closed() {
    if (leaving) return;
    leaving = true;
    // Stay mounted for the exit animation.
    setTimeout(() => onclose?.(), calm() ? 0 : briskly(240));
  }

  // Pull down to dismiss, from the header only so the content can still scroll.
  let pull = null;
  const start = (e) => {
    if (e.target.closest('button, input, a') || matchMedia('(min-width: 760px)').matches) return;
    pull = { y: e.clientY, at: performance.now(), by: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    dialog.style.transition = 'none';
  };
  const move = (e) => {
    if (!pull) return;
    pull.by = e.clientY - pull.y;
    dialog.style.translate = `0 ${pull.by > 0 ? pull.by : pull.by * 0.12}px`;
  };
  const end = () => {
    if (!pull) return;
    const { by, at } = pull;
    pull = null;
    dialog.style.transition = '';
    dialog.style.translate = '';
    if (by > 110 || (by > 24 && by / (performance.now() - at) > 0.55)) dialog.close();
  };
</script>

<dialog class="sheet" class:wide class:plain use:setup closedby="any" aria-labelledby="{uid}-title" onclose={closed}>
  <div class="sheet-body">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <header class="sheet-head" onpointerdown={start} onpointermove={move} onpointerup={end} onpointercancel={end}>
      <span class="grip" aria-hidden="true"></span>
      {#if face}{@render face()}{/if}
      <!-- svelte-ignore a11y_autofocus -->
      <h2 id="{uid}-title" tabindex="-1" autofocus>{title}</h2>
      {#if actions}{@render actions()}{/if}
      <button type="button" class="round" aria-label="Close" onclick={close}>{@html icon('close')}</button>
    </header>
    <div class="sheet-scroll">{@render children()}</div>
    {#if footer}<footer class="sheet-foot">{@render footer()}</footer>{/if}
  </div>
</dialog>
