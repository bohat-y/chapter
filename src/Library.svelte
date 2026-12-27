<script>
  // Everything the circle has talked about, as books: one for each month, one chapter for
  // each gathering. The newest lies open, and the quill inks the title of its latest chapter.
  import { flushSync, onMount } from 'svelte';
  import { circle, identity } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { fmt } from './calendar.js';
  import { booksOf, chaptersOf } from './library/shelf.js';
  import { libraryScene, COVER, heightOf } from './library/scene.js';
  import Figure from './Figure.svelte';
  let { wide } = $props();

  const shelf = booksOf(circle.topics); // as it was when you came in: books don't change under your hands
  const years = [...new Set(shelf.map((b) => b.year))]
    .reverse()
    .map((year) => ({ year, books: shelf.filter((b) => b.year === year) }));
  let app = $state(),
    page = $state(),
    under = $state(),
    over = $state();
  let shown = $state.raw(null); // the book lying open
  let all = $state(false); // the older years are in view
  let scene;

  onMount(() => {
    if (!shelf.length) return;
    scene = libraryScene({
      app,
      page,
      under,
      over,
      shelf,
      fill: (b) => flushSync(() => (shown = b)),
      all: (yes) => flushSync(() => (all = yes)),
    });
    return () => scene.leave();
  });
  const when = (c) =>
    c.today
      ? 'Today'
      : c.ahead
        ? `${fmt(c.day, { weekday: 'short' })} ${fmt(c.day, { day: 'numeric' })}`
        : fmt(c.day, { month: 'short', day: 'numeric' });
  // A few things keep a nearly empty shelf company.
  const company = (i, books) =>
    books.length > 9 ? [] : i ? [i % 2 ? 'mug' : 'plant'] : books.length > 6 ? ['mug'] : ['mug', 'plant'];
</script>

<div class="lib-app" class:lib-all={all} bind:this={app}>
  <canvas class="lib-under" aria-hidden="true" bind:this={under}></canvas>
  <header class="page-bar lib-bar">
    {#if wide}<button type="button" class="round" aria-label="Back to the notes" onclick={() => circle.go('room')}>
        {@html icon('left')}
      </button>{/if}
    <h1>{all ? 'All books' : 'Library'}</h1>
    {#if years.length > 1}<button type="button" class="btn small lib-more" onclick={() => scene.showAll(!all)}>
        {all ? `Only ${years[0].year}` : 'All books'}
      </button>{/if}
  </header>
  {#if shelf.length}
    <main class="lib" class:lib-bare={shelf.length === 1}>
      <div class="lib-case">
        {#each years as { year, books }, i (year)}
          <section class="lib-year" class:lib-older={i > 0} aria-label={year}>
            <div class="lib-shelf">
              {#each books as b (b.key)}
                <button
                  type="button"
                  class="lib-book"
                  data-key={b.key}
                  style="--u: {b.thick}; --h: {heightOf(b)}px; --c: {COVER[b.month][1]}"
                  aria-label="{b.name} {b.year}, {b.now ? 'still being written' : chaptersOf(b)}"
                >
                  <span>{b.name}</span>
                </button>
              {/each}
              {#each company(i, books) as kind (kind)}<i
                  class="lib-thing"
                  class:lib-plant={kind === 'plant'}
                  data-kind={kind}
                ></i>{/each}
            </div>
            <div class="lib-plank" data-year={year}>{year}</div>
          </section>
        {/each}
      </div>
      <div class="lib-side">
        <section
          class="lib-page"
          class:lib-current={shown?.key === shelf.at(-1).key}
          aria-live="polite"
          bind:this={page}
        >
          {#if shown}
            <h2>{shown.name} {shown.year}</h2>
            <p>{shown.now ? 'Still being written' : chaptersOf(shown)}</p>
            <ol>
              {#each shown.list as c (c.id)}
                <li class:lib-ahead={c.ahead}>
                  <button
                    type="button"
                    onclick={() => circle.openTopic(c.id)}
                    aria-label="{c.title}, {when(c)}{c.said && `, ${c.said}`}"
                  >
                    <span class="lib-number">{c.number || ''}</span>
                    <span class="lib-title">
                      <b class:lib-pen={c.id === shown.pen} data-title={c.title}>{c.title}</b>{#if c.said}<small>
                          {c.said}
                        </small>{/if}
                    </span>
                    <time>{when(c)}</time>{@html icon('right')}
                  </button>
                </li>
              {/each}
            </ol>
          {/if}
        </section>
      </div>
    </main>
  {:else}
    <div class="empty lib-empty">
      <div class="ledge"><Figure look={circle.look(identity.id)} size={104} scene="write" /></div>
      <p>Your first gathering starts the first book. Every month gets one.</p>
    </div>
  {/if}
  <canvas class="lib-over" aria-hidden="true" bind:this={over}></canvas>
</div>
