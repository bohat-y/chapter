<script>
  import { icon } from './icons.js';
  import { figureSvg } from '../figures.js';
  import { renderSVG } from 'uqr';

  let { circleName = 'Our circle', topicTitle = '', current = null, qIndex = 0, qCount = 0, members = [], nameOf = (id) => id, shareLink = '', onExit, onPrev, onNext } = $props();

  $effect(() => {
    const h = (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); onPrev?.(); }
      else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); onNext?.(); }
      else if (e.key === 'Escape') onExit?.();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const author = $derived(current ? nameOf(current.authorId) : '');
  const hearts = $derived(current?.reactions?.heart?.length || 0);
  const qr = $derived(shareLink ? renderSVG(shareLink, { border: 1 }) : '');
  const shortLink = $derived(shareLink.replace(/^https?:\/\//, '').replace(/^www\./, ''));

  // Everyone gathered at the table — one row for a small circle, two for a crowd.
  const rows = $derived.by(() => {
    const m = members;
    if (m.length <= 7) return [[], m];
    const back = Math.floor(m.length / 2);
    return [m.slice(0, back), m.slice(back)];
  });
  const pos = (i, count) => ((i + 0.5) / count) * 100;
</script>

<div class="present">
  <header class="present-top">
    <span class="present-church">{@html icon('home')}{circleName}</span>
    {#if topicTitle}<span class="present-topic">{@html icon('heart')}{topicTitle}</span>{/if}
    <div class="present-join">
      <div class="present-join-text"><span>Join from your phone</span><b>{shortLink}</b></div>
      {#if qr}<div class="present-qr" role="img" aria-label="QR code to join">{@html qr}</div>{/if}
      <button class="icon-btn present-exit" aria-label="Exit shared screen" onclick={onExit}>{@html icon('close')}</button>
    </div>
  </header>

  <div class="present-stage">
    {#if current}
      <span class="present-kicker">Question {qIndex + 1} of {qCount}</span>
      <p class="present-q">{current.body}</p>
      <span class="present-asked">Asked by {author}{#if hearts} · {hearts} {hearts === 1 ? 'person loves' : 'people love'} this{/if}</span>
      {#if qCount > 1}
        <div class="present-nav">
          <button class="present-navbtn" aria-label="Previous question" disabled={qIndex === 0} onclick={() => onPrev?.()}>{@html icon('left')}</button>
          <span class="present-dots" aria-hidden="true">{#each Array(qCount) as _, i}<i class:on={i === qIndex}></i>{/each}</span>
          <button class="present-navbtn next" aria-label="Next question" disabled={qIndex >= qCount - 1} onclick={() => onNext?.()}>{@html icon('right')}</button>
        </div>
        <span class="present-hint">Use ← → (or tap) to move through questions</span>
      {/if}
    {:else}
      <p class="present-q">A little room for conversation.</p>
      <span class="present-asked">Add a question to focus the circle.</span>
    {/if}
  </div>

  <div class="present-council">
    {#each rows as row, r}
      {#if row.length}
        <div class="present-row present-row-{r}">
          {#each row as m, i (m.id)}
            <div class="present-fig" class:back={r === 0} style="left: {pos(i, row.length)}%">{@html figureSvg(m.persona)}</div>
          {/each}
        </div>
      {/if}
    {/each}
    <svg class="present-heart h1" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="#c27a7e" stroke="#2f2a26" stroke-width="1.5"></path></svg>
    <svg class="present-heart h2" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="#c27a7e" stroke="#2f2a26" stroke-width="1.5"></path></svg>
    <div class="present-bar"></div>
    <span class="present-count">{members.length} around the table</span>
  </div>
</div>
