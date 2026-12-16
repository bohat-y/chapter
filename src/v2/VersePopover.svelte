<script>
  import { icon } from './icons.js';
  import { parseKey, label, passage as loadPassage, VERSIONS, preferredVersion } from '../bible.js';

  let { keyStr, anchor, version = null, highlight = '', onVersion, onHighlight, onReadFull, onClose, onEnter, onLeave } = $props();

  const HIGHLIGHTS = [
    { id: '', name: 'None' },
    { id: 'gold', name: 'Gold' },
    { id: 'rose', name: 'Rose' },
    { id: 'sky', name: 'Sky' },
    { id: 'sage', name: 'Sage' },
  ];

  const ref = $derived(parseKey(keyStr));
  const ver = $derived(version || ref.version || preferredVersion());
  let verses = $state(null);
  let error = $state(false);
  let el = $state(null);
  let pos = $state({ left: 0, top: 0, below: true });

  // Load (and reload on version change) the passage text.
  $effect(() => {
    const r = parseKey(keyStr), v = version || r.version || preferredVersion();
    verses = null; error = false;
    let live = true;
    loadPassage(r, v).then((vs) => { if (live) verses = vs; }).catch(() => { if (live) error = true; });
    return () => { live = false; };
  });

  // Place under the reference, flipping above when there isn't room, clamped to the viewport.
  function place() {
    if (!el || !anchor) return;
    const w = el.offsetWidth, h = el.offsetHeight, m = 10, vw = window.innerWidth, vh = window.innerHeight;
    let left = Math.round(anchor.cx - w / 2);
    left = Math.max(m, Math.min(left, vw - w - m));
    const below = anchor.bottom + h + m < vh || anchor.top - h - m < m;
    const top = below ? anchor.bottom + 8 : anchor.top - h - 8;
    pos = { left, top: Math.max(m, top), below };
  }
  $effect(() => { void verses; void keyStr; if (el) requestAnimationFrame(place); });
  $effect(() => {
    const onWin = () => place();
    window.addEventListener('scroll', onWin, true);
    window.addEventListener('resize', onWin);
    return () => { window.removeEventListener('scroll', onWin, true); window.removeEventListener('resize', onWin); };
  });

  const shown = $derived(verses ? verses.slice(0, 6) : []);
  const multi = $derived((verses?.length || 0) > 1);
</script>

<div
  bind:this={el}
  class="vpop"
  class:above={!pos.below}
  style="left:{pos.left}px; top:{pos.top}px"
  role="dialog"
  aria-label="Verse preview"
  onpointerenter={() => onEnter?.()}
  onpointerleave={() => onLeave?.()}
>
  <div class="vpop-head">
    <span class="vpop-ref">{label(ref)}</span>
    <div class="vpop-vers" role="group" aria-label="Translation">
      {#each Object.entries(VERSIONS) as [id, v]}
        <button type="button" class="vpop-v" aria-pressed={id === ver} title={v.name} onclick={() => onVersion?.(id)}>{v.short}</button>
      {/each}
    </div>
  </div>

  <div class="vpop-body hl-{highlight}">
    {#if error}
      <p class="vpop-miss">This passage couldn’t be loaded.</p>
    {:else if !verses}
      <p class="vpop-loading">Reading…</p>
    {:else}
      <p class="vpop-text">
        {#each shown as v (v.chapter + ':' + v.verse)}<span class="vpop-verse">{#if multi}<sup>{v.verse}</sup>{/if}{v.text} </span>{/each}{#if verses.length > shown.length}<span class="vpop-more">…</span>{/if}
      </p>
    {/if}
  </div>

  <div class="vpop-foot">
    <div class="vpop-colors" role="group" aria-label="Highlight colour">
      {#each HIGHLIGHTS as c}
        <button
          type="button"
          class="vpop-color vc-{c.id || 'none'}"
          class:on={highlight === c.id}
          aria-label={c.name}
          aria-pressed={highlight === c.id}
          title={c.name}
          onclick={() => onHighlight?.(c.id)}
        >{#if !c.id}{@html icon('close')}{/if}</button>
      {/each}
    </div>
    <button type="button" class="vpop-read" onclick={() => onReadFull?.()}>{@html icon('book')}Read full</button>
  </div>
</div>
