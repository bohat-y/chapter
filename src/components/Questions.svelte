<script>
  import { icon } from '../icons.js';
  import { avatarSvg } from '../figures.js';
  import { richText, textOf } from '../content.js';
  let { notebook } = $props();
  let track = $state(),
    index = $state(0);
  let items = $derived(notebook.questions);
  let open = $derived(notebook.questionMode !== 'hidden');
  let single = $derived(notebook.questionMode === 'one' && items.length > 1);
</script>

{#snippet card(n)}
  {@const answers = notebook.answers.get(n.id) || 0}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Enter opens the question and its replies.) -->
  <article class="question-card" data-note={n.id} tabindex="0">
    <p>{@html richText(textOf(n))}</p>
    <footer>
      {@html avatarSvg(notebook.member(n.authorId).persona, 20)}<span>{notebook.nameOf(n.authorId)}</span
      ><span class="spacer"></span>
      {#if answers}<span>{answers} {answers === 1 ? 'answer' : 'answers'}</span>{/if}
      {#if n.replies.length}{@html icon('reply')}{n.replies.length}{/if}
    </footer>
  </article>
{/snippet}
<div class="section-head">
  <button
    class="section-toggle"
    data-action="question-mode"
    data-mode={open ? 'hidden' : 'all'}
    aria-expanded={open}
    ><h2>
      Questions{#if items.length}
        <span class="count">{items.length}</span>{/if}
    </h2>
    {#if items.length}{@html icon(open ? 'down' : 'right')}{/if}</button
  >
  {#if open && items.length > 1}<div class="segmented" role="group" aria-label="Show questions">
      <button data-action="question-mode" data-mode="all" aria-pressed={!single}>All</button>
      <button data-action="question-mode" data-mode="one" aria-pressed={single}>One at a time</button>
    </div>{/if}
</div>
{#if open && items.length}
  {#if single}
    <div
      class="question-track"
      id="question-track"
      bind:this={track}
      onscroll={() => {
        if (track.clientWidth) index = Math.round(track.scrollLeft / track.clientWidth);
      }}
    >
      {#each items as q (q.id)}{@render card(q)}{/each}
    </div>
    <div class="question-pager">
      <button
        class="icon-button"
        onclick={() => track.scrollBy({ left: -track.clientWidth, behavior: 'smooth' })}
        aria-label="Previous question">{@html icon('left')}</button
      ><span id="question-count">{Math.min(index + 1, items.length)} of {items.length}</span><button
        class="icon-button"
        onclick={() => track.scrollBy({ left: track.clientWidth, behavior: 'smooth' })}
        aria-label="Next question">{@html icon('right')}</button
      >
    </div>
  {:else}<div class="question-list">
      {#each items as q (q.id)}{@render card(q)}{/each}
    </div>{/if}
{/if}
{#if !notebook.filter && (open || !items.length)}<button
    class="ask-row"
    class:subtle={items.length > 0}
    data-action="compose-question">{@html icon(items.length ? 'plus' : 'question')}Ask a question</button
  >{/if}
