<script>
  // For the screen at the front of the room: one question, large, with everyone leaning in.
  import { circle, identity, example } from './circle.svelte.js';
  import { renderSVG } from 'uqr';
  import { shareLink } from './circle.svelte.js';
  import { icon } from './icons.js';
  import Figure from './Figure.svelte';
  import Thing from './Thing.svelte';
  let { index = 0, onmove } = $props();
  const question = $derived(circle.questions[index]);
  const count = $derived(circle.questions.length);
  const answers = $derived(question ? circle.live.filter((n) => n.questionId === question.id).length : 0);
  const go = (by) => onmove(Math.max(0, Math.min(count - 1, index + by)));
  const link = shareLink();
  let width = $state(innerWidth),
    height = $state(innerHeight);
  const room = $derived(Math.max(4, Math.floor(width / Math.min(120, height * 0.25 + 8))));
  const crowd = $derived(circle.members.slice(0, circle.members.length > room ? room - 1 : room));
  const more = $derived(circle.members.length - crowd.length);
  // On a phone held sideways the people make room for the question.
  const size = $derived(Math.min(200, height * 0.25, (width - (more ? 72 : 10)) / crowd.length));
  // Things stand in the gaps between people.
  const gaps = $derived(
    crowd.length > 3
      ? [
          [1, 'cup'],
          [Math.floor(crowd.length / 2), 'candle'],
          [crowd.length - 1, 'book'],
        ]
      : crowd.length > 1
        ? [[1, 'candle']]
        : [],
  );
  const at = (gap) => `left: calc(50% + ${(gap - crowd.length / 2) * size - (more ? 31 : 0)}px)`;
  function key(e) {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') go(1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(-1);
    else if (e.key === 'Escape') circle.go('room');
    else return;
    e.preventDefault();
  }
  // As large as the wall allows: shrink until the whole question fits.
  function fit(node, text) {
    const size = () => {
      const space = node.parentElement;
      node.style.setProperty('--fit', 1);
      for (
        let by = 1;
        by > 0.16 && (space.scrollHeight > space.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1);
        by *= 0.94
      )
        node.style.setProperty('--fit', by);
    };
    const observer = new ResizeObserver(size);
    observer.observe(node.parentElement);
    void text;
    return { destroy: () => observer.disconnect() };
  }
  // Keep the screen on while it is being shared.
  $effect(() => {
    let lock;
    navigator.wakeLock?.request('screen').then(
      (l) => (lock = l),
      () => {},
    );
    return () => lock?.release();
  });
</script>

<svelte:window onkeydown={key} bind:innerWidth={width} bind:innerHeight={height} />

<div class="present">
  <header>
    <p><b>{circle.topic.title}</b><span>{circle.data.name}</span></p>
    {#if !example}
      <div class="present-join">
        <p><b>Join in</b><span>Point your phone’s<br />camera at the code</span></p>
        <div class="present-qr" role="img" aria-label="QR code to join">
          {@html renderSVG(link, { border: 1, blackColor: '#293d35', whiteColor: '#fffdf7' })}
        </div>
      </div>
    {/if}
    <button type="button" class="round" aria-label="Leave the big screen" onclick={() => circle.go('room')}>
      {@html icon('close')}
    </button>
  </header>
  <main>
    {#key question?.id}
      <p class="present-q" use:fit={question?.body} style="--long: {Math.min(1, (question?.body.length ?? 0) / 220)}">
        {question?.body ?? (circle.planning ? circle.topic.title : 'What are we talking about today?')}
      </p>
    {/key}
    {#if question}<p class="present-by">
        {question.authorId === identity.id ? circle.me.name : circle.name(question.authorId)} asked{answers
          ? `, ${answers} ${answers === 1 ? 'note' : 'notes'} so far`
          : ''}
      </p>{/if}
  </main>
  {#if count > 1}
    <nav aria-label="Questions">
      <button type="button" class="round" aria-label="Previous question" disabled={index === 0} onclick={() => go(-1)}>
        {@html icon('left')}
      </button>
      <span>{index + 1} of {count}</span>
      <button
        type="button"
        class="round"
        aria-label="Next question"
        disabled={index === count - 1}
        onclick={() => go(1)}
      >
        {@html icon('right')}
      </button>
    </nav>
  {/if}
  <div class="present-crowd" aria-hidden="true">
    {#each crowd as m, i (m.id)}{@const mood = circle.moods.get(m.id)}
      <span>
        <Figure look={circle.look(m.id)} {size} delay={i * 110} scene={mood} />
        {#if mood === 'post'}<span class="says"><i></i><i></i><i></i></span>{/if}
        {#if mood === 'love'}<Thing kind="heart" />{/if}
      </span>
    {/each}
    {#if more}<b class="seat-more">+{more}</b>{/if}
  </div>
  <div class="present-table" aria-hidden="true">
    <i class="plank"></i>
    {#each gaps as [gap, kind]}<span style={at(gap)}><Thing {kind} /></span>{/each}
    <span class="now-and-then" style={at(gaps[0]?.[0] ?? 1)}><Thing kind="heart" /></span>
  </div>
</div>
