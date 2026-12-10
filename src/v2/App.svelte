<script>
  import { orderedNotes, PERSONAS, REACTIONS } from '../../shared/state.js';
  import { icon } from '../icons.js';
  import { figureSvg, avatarSvg, PERSONA_NAMES } from '../figures.js';
  import { richText, versesHtml, hydrateVerses, trunc, textOf } from '../content.js';
  import { drawingSvg } from '../drawing.js';
  import { relativeDay, dayOf, time, localDay } from '../calendar.js';

  let { stateStore, connectionStore, joinedStore, identity, actions } = $props();

  const n = $derived($stateStore);
  const online = $derived($connectionStore === 'online');
  const joined = $derived($joinedStore);

  let mode = $state('now');
  let qIndex = $state(0);
  let selectedTopicId = $state(null);
  let composer = $state(null); // null | { kind, questionId }
  let welcomePersona = $state(identity.persona && PERSONAS.includes(identity.persona) ? identity.persona : 'lewis');
  let err = $state('');

  const reactionNames = { heart: 'Like', question: 'Bring up', light: 'Insight' };

  const member = (id) => (n?.members || []).find((m) => m.id === id);
  const nameOf = (id) =>
    id === identity.id ? 'You' : member(id)?.name === 'You' ? 'Guest' : member(id)?.name || 'Former member';

  const topics = $derived((n?.topics || []).filter((t) => !t.deleted));
  const topic = $derived.by(() => {
    const list = [...topics].sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.createdAt - b.createdAt);
    if (selectedTopicId) {
      const t = list.find((x) => x.id === selectedTopicId);
      if (t) return t;
    }
    const today = localDay();
    return list.find((t) => dayOf(t) === today) || list.filter((t) => dayOf(t) < today).at(-1) || list[0];
  });

  const visible = $derived((topic?.notes || []).filter((x) => !x.deleted));
  const questions = $derived(visible.filter((x) => x.kind === 'question'));
  const notes = $derived(orderedNotes(topic?.notes || []));
  const answers = $derived.by(() => {
    const m = new Map();
    for (const x of visible) if (x.questionId) m.set(x.questionId, (m.get(x.questionId) || 0) + 1);
    return m;
  });

  const members = $derived.by(() =>
    [...(n?.members || [])].sort(
      (a, b) => (b.id === identity.id) - (a.id === identity.id) || (a.joinedAt || 0) - (b.joinedAt || 0),
    ),
  );
  const extraNames = $derived(members.slice(1).map((m) => nameOf(m.id)));

  $effect(() => {
    if (qIndex > questions.length - 1) qIndex = Math.max(0, questions.length - 1);
  });
  const current = $derived(questions[qIndex]);

  // Passages load after the cards render.
  let scrollEl;
  $effect(() => {
    void mode;
    void qIndex;
    void notes.length;
    void topic?.id;
    if (scrollEl) hydrateVerses(scrollEl);
  });

  async function react(note, r) {
    try {
      await actions.command({ type: 'reaction', topicId: topic.id, noteId: note.id, reaction: r });
    } catch (e) {
      err = e.message;
    }
  }
  async function post(body, kind, questionId) {
    await actions.command({ type: 'add-note', topicId: topic.id, kind, body, ...(questionId ? { questionId } : {}) });
  }
  async function join(form) {
    const name = String(new FormData(form).get('name') || '').trim();
    if (!name) return;
    try {
      await actions.join(name, welcomePersona);
    } catch (e) {
      err = e.message;
    }
  }
</script>

{#snippet reaction(note, r)}
  {@const count = note.reactions[r].length}
  {@const active = note.reactions[r].includes(identity.id)}
  <button class="reaction" aria-pressed={active} title={reactionNames[r]} aria-label={reactionNames[r]} onclick={() => react(note, r)}>
    {@html icon(r)}{#if count}<span>{count}</span>{/if}
  </button>
{/snippet}

{#if !n}
  <div class="loading">Opening the notebook<span>One moment…</span></div>
{:else}
  <div class="app">
    <header class="topbar">
      <button class="circle-btn">{@html icon('arch')}<span>{n.name}</span>{@html icon('down')}</button>
      <div class="top-actions">
        <span class="dot" class:off={!online} title={online ? 'Shared live' : 'Offline'}></span>
        <button class="top-btn">{@html icon('calendar')}<span>Plan</span></button>
        <button class="top-btn" onclick={() => (composer = null, navigator.clipboard?.writeText(location.href))}>{@html icon('invite')}<span>Invite</span></button>
      </div>
    </header>

    <main class="room">
      <div class="paper">
        <div class="council">
          <div class="figs">
            {#each members.slice(0, 10) as m, i (m.id)}
              <div class="fig" class:rowed={members.length > 7} style="--i:{i}">{@html figureSvg(m.persona)}</div>
            {/each}
          </div>
          <div class="ledge"></div>
          {#if members.length <= 6}
            <div class="names">
              {#each members as m (m.id)}<span class:me={m.id === identity.id}>{nameOf(m.id)}</span>{/each}
            </div>
          {:else}
            <div class="crowd-note">{extraNames.slice(0, 2).join(', ')} and {members.length - 2} others</div>
          {/if}
        </div>

        <div class="head">
          <span class="eyebrow">{@html icon('calendar')}{relativeDay(dayOf(topic))}</span>
          <h1>{topic.title}</h1>
        </div>

        <div class="segment" role="tablist">
          <button role="tab" aria-pressed={mode === 'now'} onclick={() => (mode = 'now')}>{@html icon('clock')}Now</button>
          <button role="tab" aria-pressed={mode === 'notes'} onclick={() => (mode = 'notes')}
            >{@html icon('note')}Notes{#if notes.length} · {notes.length}{/if}</button
          >
        </div>

        <div class="scroll" bind:this={scrollEl}>
          {#if mode === 'now'}
            {#if current}
              <section class="now-card">
                <span class="now-kicker">{@html icon('question')}Question {qIndex + 1} of {questions.length}</span>
                <h2 class="now-q">{current.body}</h2>
                <p class="now-asked">Asked by {nameOf(current.authorId)}{#if answers.get(current.id)} · {answers.get(current.id)} {answers.get(current.id) === 1 ? 'note answers' : 'notes answer'} this{/if}</p>
                <div class="now-foot">
                  <div class="reactions">
                    {@render reaction(current, 'heart')}
                    {@render reaction(current, 'question')}
                  </div>
                  <div class="now-nav">
                    <button class="nav-btn" aria-label="Previous question" disabled={qIndex === 0} onclick={() => (qIndex -= 1)}>{@html icon('left')}</button>
                    <button class="nav-btn" aria-label="Next question" disabled={qIndex >= questions.length - 1} onclick={() => (qIndex += 1)}>{@html icon('right')}</button>
                  </div>
                </div>
              </section>
              {#if questions.length > 1}
                <div class="dots">{#each questions as _, i}<i class:on={i === qIndex}></i>{/each}</div>
              {/if}
            {:else}
              <div class="now-empty">No questions yet. Add one to focus the conversation.</div>
            {/if}
          {:else if notes.length}
            {#each notes as note (note.id)}
              {@const q = note.questionId && visible.find((x) => x.id === note.questionId)}
              <article class="note">
                <div class="note-head">
                  {@html avatarSvg(member(note.authorId)?.persona || 'lewis', 30)}
                  <b>{nameOf(note.authorId)}</b><time>{time(note.createdAt)}</time>
                </div>
                {#if q}<button class="answering" onclick={() => { mode = 'now'; qIndex = questions.findIndex((x) => x.id === q.id); }}>{@html icon('question')}<span>{trunc(q.body, 60)}</span></button>{/if}
                {#if note.drawing}<div class="note-sketch">{@html drawingSvg(note.drawing, note.sketchLabels)}</div>{/if}
                {#if note.image}<img class="note-img" src={note.image} alt={note.body || 'Photo'} />{/if}
                {#if textOf(note)}<p class="note-body">{@html richText(textOf(note))}</p>{/if}
                {@html versesHtml(textOf(note), { max: 3 })}
                <div class="note-foot">
                  {@render reaction(note, 'heart')}
                  {@render reaction(note, 'light')}
                  <button class="reply-link">{@html icon('reply')}{#if note.replies?.length}{note.replies.length}{:else}Reply{/if}</button>
                </div>
              </article>
            {/each}
          {:else}
            <div class="empty">No notes yet. Mention a verse like <b>John 3:16</b> and its text appears with your note.</div>
          {/if}
        </div>

        <button class="jot" onclick={() => (composer = { kind: 'thought', questionId: mode === 'now' && current ? current.id : null })}>{@html icon('plus')}Jot a note</button>
      </div>
    </main>
  </div>

  {#if composer}
    <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) composer = null; }}>
      <div class="sheet" role="dialog" aria-label="New note">
        <h2>{composer.kind === 'question' ? 'New question' : 'New note'}</h2>
        <div class="kind-toggle">
          <button aria-pressed={composer.kind === 'thought'} onclick={() => (composer = { ...composer, kind: 'thought' })}>Note</button>
          <button aria-pressed={composer.kind === 'question'} onclick={() => (composer = { ...composer, kind: 'question', questionId: null })}>Question</button>
        </div>
        <form onsubmit={async (e) => { e.preventDefault(); const body = new FormData(e.currentTarget).get('body'); try { await post(body, composer.kind, composer.questionId); composer = null; if (composer === null && mode !== 'now') mode = 'notes'; } catch (ex) { err = ex.message; } }}>
          <textarea name="body" required maxlength="4000" placeholder={composer.kind === 'question' ? 'A question for the circle…' : 'Share a thought… mention a verse like Romans 12:18'} autofocus></textarea>
          <p class="err">{err}</p>
          <div class="sheet-actions">
            <button type="button" class="btn ghost" onclick={() => (composer = null)}>Cancel</button>
            <button type="submit" class="btn primary">{composer.kind === 'question' ? 'Ask' : 'Post'}</button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  {#if !joined}
    <div class="scrim">
      <div class="sheet" role="dialog" aria-label="Welcome">
        <h2>Welcome</h2>
        <p class="intro">You're joining <b>{n.name}</b>, a shared notebook for your group. Choose a name and a figure.</p>
        <form onsubmit={(e) => { e.preventDefault(); join(e.currentTarget); }}>
          <div class="field-label">Your name</div>
          <input name="name" required maxlength="30" placeholder="e.g. Anna" value={identity.name && identity.name !== 'You' ? identity.name : ''} autocomplete="given-name" />
          <div class="field-label">Your figure</div>
          <div class="figure-picker" role="radiogroup" aria-label="Your figure">
            {#each PERSONAS as p}
              <button type="button" class="figure-option" role="radio" aria-pressed={p === welcomePersona} aria-checked={p === welcomePersona} onclick={() => (welcomePersona = p)}>
                {@html figureSvg(p)}<span>{PERSONA_NAMES[p].split(' ').at(-1)}</span>
              </button>
            {/each}
          </div>
          <p class="err">{err}</p>
          <div class="sheet-actions"><button type="submit" class="btn primary">Join</button></div>
        </form>
      </div>
    </div>
  {/if}
{/if}
