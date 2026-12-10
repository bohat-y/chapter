<script>
  import { icon } from '../icons.js';
  import { relativeDay, whenLabel, clockLabel, dayOf } from '../calendar.js';
  import { richText } from '../content.js';
  import Questions from './Questions.svelte';
  import Council from './Council.svelte';
  import NoteCard from './NoteCard.svelte';
  let { model, status } = $props();
  let n = $derived($model);
</script>

<header class="topbar">
  <button class="circle-button" data-action="circle-menu" aria-label="Circle menu"
    >{@html icon('arch')}<span id="circle-name">{n.circle}</span>{@html icon('down')}</button
  >
  <div class="topbar-actions">
    <span class="connection" data-status={$status} role="status"
      >{$status === 'online' ? 'Shared live' : 'Offline'}</span
    >
    <button class="top-button" data-action="plan" id="plan-button"
      >{@html icon('calendar')}<span>Plan</span></button
    >
    <button class="top-button" data-action="share">{@html icon('invite')}<span>Invite</span></button>
  </div>
</header>
<main class="room" id="room">
  <div class="table-wrap" id="table-wrap">
    <div class="council" id="council"><Council notebook={n} /></div>
    <section class="table" id="table" aria-label="Notebook">
      <div class="notebook-scroll" id="notebook-scroll">
        <button class="mini-head" id="mini-head" data-action="to-top" aria-hidden="true" tabindex="-1"
          ><span>{relativeDay(dayOf(n.topic))}</span>{n.topic.title}</button
        >
        <header class="table-header" id="table-header">
          <div class="when-row">
            {#snippet hop(step, other, label, glyph)}
              <button
                class="hop"
                data-action="hop"
                data-step={step}
                disabled={!other}
                title={other ? relativeDay(dayOf(other)) + ': ' + other.title : ''}
                aria-label={label}>{@html icon(glyph)}</button
              >
            {/snippet}
            {@render hop(-1, n.previous, 'Previous gathering', 'left')}
            <button class="gathering-when" data-action="plan" id="gathering-when"
              >{@html icon('calendar')}{whenLabel(dayOf(n.topic))}{#if n.demo}<span class="sample"
                  >Sample</span
                >{/if}</button
            >
            {@render hop(1, n.next, 'Next gathering', 'right')}
          </div>
          <div class="title-row">
            <h1 id="topic-title">{n.topic.title}</h1>
            <button class="icon-button strong" data-action="gathering-menu" aria-label="Edit this gathering"
              >{@html icon('more')}</button
            >
          </div>
          <div class="gathering-meta" id="gathering-meta">
            {#if n.topic.time || n.topic.place}<span
                >{#if n.topic.time}{@html icon('clock')}{clockLabel(
                    n.topic.time,
                  )}{/if}{#if n.topic.time && n.topic.place}<i></i>{/if}{#if n.topic.place}{@html icon(
                    'pin',
                  )}{n.topic.place}{/if}</span
              >{/if}
            {#if n.topic.reading}<span class="reading"
                >{@html icon('book')}Reading: {@html richText(n.topic.reading)}</span
              >{/if}
          </div>
        </header>
        <section class="questions" id="questions" aria-label="Questions"><Questions notebook={n} /></section>
        <section class="notes" aria-label="Notes">
          <div class="section-head" id="notes-head">
            {#if n.filter}<h2>{n.filter === 'You' ? 'Your notes' : n.filter + '’s notes'}</h2>
              <button class="chip" data-action="clear-member">{@html icon('close')}Everyone</button>{:else}<h2
              >
                Notes{#if n.notes.length}
                  <span class="count">{n.notes.length}</span>{/if}
              </h2>{/if}
          </div>
          <div id="notes-extra">
            {#if n.filter && !n.notes.length}<p class="empty-line">
                {n.filter === 'You' ? 'You haven’t' : n.filter + ' hasn’t'} added notes yet.
              </p>
            {:else if n.tip}<p class="gesture-tip" id="gesture-tip">
                <span>{n.tip}</span><button
                  class="icon-button"
                  data-action="dismiss-tip"
                  aria-label="Dismiss tip">{@html icon('close')}</button
                >
              </p>{/if}
          </div>
          <div class="note-list" id="notes">
            {#each [0, 1, 2] as column}<div class="drop-slot" data-slot={column} hidden aria-hidden="true">
                Drop here
              </div>{/each}
            {#each n.notes as note, i (note.id)}<NoteCard {note} position={i} notebook={n} />{:else}
              {#if !n.filter}<div class="empty-state">
                  {@html icon('note')}
                  <p>No notes yet.</p>
                  <button class="secondary" data-action="compose"
                    >{@html icon('plus')}Add the first note</button
                  >
                  <p class="small-text">
                    Mention a verse like <b>John 3:16</b> and its text appears with your note.
                  </p>
                </div>{/if}
            {/each}
          </div>
        </section>
      </div>
      <footer class="table-footer">
        <button class="add-note" data-action="compose">{@html icon('plus')}Add note</button>
      </footer>
    </section>
  </div>
</main>
<section class="plan-view" id="plan-view" hidden aria-label="Plan"></section>
