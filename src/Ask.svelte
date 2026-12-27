<script>
  // The question on the table. Swipe or use the arrows to move between them.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { calm } from './people.js';
  import { dayOf, daysTo, isLong, stretch, fmt, comingDay } from './calendar.js';
  let { index = 0, onmove, onopen, onask, onscan } = $props();
  const questions = $derived(circle.questions);
  const answers = $derived(
    questions.length ? circle.live.filter((n) => n.questionId === (questions[index] ?? questions[0]).id).length : 0,
  );
  // Before the day it says what it is for, so that "are you coming?" is not taken for it.
  const from = $derived.by(() => {
    const q = questions[index] ?? questions[0];
    if (!q) return '';
    const mine = circle.mine(q),
      name = circle.name(q.authorId),
      topic = circle.topic,
      days = daysTo(topic);
    if (days < 1) return mine ? 'You asked' : `${name} asked`;
    return `${mine ? 'Your' : `${name}’s`} question for ${isLong(topic) ? stretch(topic) : days > 1 ? comingDay(dayOf(topic)) : 'tomorrow'}`;
  });
  let strip = $state(null);
  let settling = -1000;
  let tall = $state(0);
  let clipped = $state(false); // too long to show whole; opening it shows the rest
  // The longer the question, the quieter the type, so the notes stay in reach.
  const length = (text) => (text.length > 200 ? 'longest' : text.length > 90 ? 'long' : '');

  function go(to) {
    const next = Math.max(0, Math.min(questions.length - 1, to));
    settling = performance.now();
    strip?.scrollTo({ left: next * strip.clientWidth, behavior: calm() ? 'instant' : 'smooth' });
    onmove(next);
  }
  // Follow the finger: whichever question is nearest is the current one.
  function scrolled() {
    if (performance.now() - settling < 600) return;
    const at = Math.round(strip.scrollLeft / strip.clientWidth);
    if (at !== index && questions[at]) onmove(at);
  }
  $effect(() => {
    // Keep in step when the question is changed from somewhere else. (`index` is read first, or
    // this would stop following it when it first runs during those 600 ms.)
    const at = index;
    if (strip && performance.now() - settling > 600 && Math.round(strip.scrollLeft / strip.clientWidth) !== at)
      strip.scrollTo({ left: at * strip.clientWidth, behavior: 'instant' });
  });
  // The card is as tall as the question on it, not as the longest one.
  $effect(() => {
    const one = questions.length && strip?.children[index];
    if (!one) return;
    const words = one.querySelector('span');
    const observer = new ResizeObserver(() => {
      clipped = words.scrollHeight > words.clientHeight + 2;
      tall = one.offsetHeight;
    });
    observer.observe(one);
    observer.observe(words);
    return () => observer.disconnect();
  });
</script>

<section class="ask" aria-label="Questions">
  <div class="ask-card">
    {#if questions.length}
      <div class="ask-top">
        <span>{from}{answers ? `, ${answers} ${answers === 1 ? 'note' : 'notes'}` : ''}</span>
        {#if questions.length > 1}
          <button
            type="button"
            class="round"
            aria-label="Previous question"
            disabled={index === 0}
            onclick={() => go(index - 1)}
          >
            {@html icon('left')}
          </button>
          <b>{index + 1} of {questions.length}</b>
          <button
            type="button"
            class="round"
            aria-label="Next question"
            disabled={index === questions.length - 1}
            onclick={() => go(index + 1)}
          >
            {@html icon('right')}
          </button>
        {/if}
      </div>
      <div class="ask-strip" bind:this={strip} style:height={tall ? `${tall}px` : null} onscroll={scrolled}>
        {#each questions as q, i (q.id)}
          <button type="button" class="ask-one" tabindex={i === index ? 0 : -1} onclick={() => onopen(q)}>
            <span class={length(q.body)}>{q.body}</span>{#if clipped && i === index}<small>Read all of it</small>{/if}
          </button>
        {/each}
      </div>
    {:else}
      <div class="ask-none">
        <p>
          {daysTo(circle.topic)
            ? [
                isLong(circle.topic)
                  ? stretch(circle.topic)
                  : fmt(dayOf(circle.topic), { weekday: 'long', day: 'numeric', month: 'long' }),
                circle.topic.place,
              ]
                .filter(Boolean)
                .join(', ')
            : 'What are you talking about today?'}
        </p>
        <div class="row wrap">
          <button type="button" class="btn small" onclick={onask}>Add a question</button>
          <button type="button" class="btn small ghost" onclick={onscan}>{@html icon('scan')}From a photo</button>
        </div>
      </div>
    {/if}
  </div>
</section>
