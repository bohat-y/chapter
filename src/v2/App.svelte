<script>
  import { orderedNotes, PERSONAS, safeUrl } from '../../shared/state.js';
  import { renderSVG } from 'uqr';
  import { icon } from '../icons.js';
  import { figureSvg, avatarSvg, PERSONA_NAMES } from '../figures.js';
  import { richText, versesHtml, hydrateVerses, trunc, textOf } from '../content.js';
  import { drawingSvg } from '../drawing.js';
  import { relativeDay, dayOf, time, localDay } from '../calendar.js';
  import { room } from '../session.js';
  import Plan from './Plan.svelte';

  let { stateStore, connectionStore, joinedStore, identity, actions } = $props();

  const n = $derived($stateStore);
  const online = $derived($connectionStore === 'online');
  const joined = $derived($joinedStore);

  let view = $state('room');
  let mode = $state('now');
  let qIndex = $state(0);
  let selectedTopicId = $state(null);
  let composer = $state(null); // null | { kind, questionId }
  let detailId = $state(null);
  let invite = $state(false);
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
  const detail = $derived(detailId ? (topic?.notes || []).find((x) => x.id === detailId && !x.deleted) : null);
  const detailAnswers = $derived(detail?.kind === 'question' ? visible.filter((x) => x.questionId === detail.id) : []);
  const shareLink = $derived(`${location.origin}${location.pathname}?room=${room}`);

  // Passages load after cards render (feed, and any open sheet).
  let scrollEl;
  $effect(() => {
    void mode; void qIndex; void notes.length; void topic?.id;
    if (scrollEl) hydrateVerses(scrollEl);
  });
  $effect(() => {
    void detailId;
    if (detailId) hydrateVerses(document);
  });

  async function run(cmd) {
    try {
      await actions.command(cmd);
    } catch (e) {
      err = e.message;
    }
  }
  const react = (note, r) => run({ type: 'reaction', topicId: topic.id, noteId: note.id, reaction: r });
  const openDetail = (id) => { err = ''; detailId = id; };
  async function reply(form) {
    const body = String(new FormData(form).get('body') || '').trim();
    if (!body) return;
    try {
      await actions.command({ type: 'reply', topicId: topic.id, noteId: detailId, body });
      form.reset();
    } catch (e) {
      err = e.message;
    }
  }
  async function post(body, kind, questionId) {
    await actions.command({ type: 'add-note', topicId: topic.id, kind, body, ...(questionId ? { questionId } : {}) });
  }
  async function del(note) {
    await run({ type: 'delete-note', topicId: topic.id, noteId: note.id });
    detailId = null;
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
  const qr = (text) => renderSVG(text, { blackColor: '#293d35', whiteColor: '#fffdf7', border: 2 });
  async function copyLink() {
    try { await navigator.clipboard.writeText(shareLink); } catch {}
  }
</script>

{#snippet reaction(note, r, labelled = false)}
  {@const count = note.reactions[r].length}
  {@const active = note.reactions[r].includes(identity.id)}
  <button class="reaction" aria-pressed={active} title={reactionNames[r]} aria-label={reactionNames[r]} onclick={(e) => { e.stopPropagation(); react(note, r); }}>
    {@html icon(r)}{#if count}<span>{count}</span>{/if}{#if labelled}<span class="rl">{reactionNames[r]}</span>{/if}
  </button>
{/snippet}

{#if !n}
  <div class="loading">Opening the notebook<span>One moment…</span></div>
{:else if view === 'plan'}
  <Plan {stateStore} {actions} onBack={() => (view = 'room')} onOpen={(id) => { selectedTopicId = id; mode = 'now'; view = 'room'; }} />
{:else}
  <div class="app">
    <header class="topbar">
      <button class="circle-btn">{@html icon('arch')}<span>{n.name}</span>{@html icon('down')}</button>
      <div class="top-actions">
        <span class="dot" class:off={!online} title={online ? 'Shared live' : 'Offline'}></span>
        <button class="top-btn" onclick={() => (view = 'plan')}>{@html icon('calendar')}<span>Plan</span></button>
        <button class="top-btn" onclick={() => (invite = true)}>{@html icon('invite')}<span>Invite</span></button>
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
            <div class="names">{#each members as m (m.id)}<span class:me={m.id === identity.id}>{nameOf(m.id)}</span>{/each}</div>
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
              <section class="now-card" onclick={() => openDetail(current.id)}>
                <span class="now-kicker">{@html icon('question')}Question {qIndex + 1} of {questions.length}</span>
                <h2 class="now-q">{current.body}</h2>
                <p class="now-asked">Asked by {nameOf(current.authorId)}{#if answers.get(current.id)} · {answers.get(current.id)} {answers.get(current.id) === 1 ? 'note answers' : 'notes answer'} this{/if}</p>
                <div class="now-foot">
                  <div class="reactions">{@render reaction(current, 'heart')}{@render reaction(current, 'question')}</div>
                  <div class="now-nav">
                    <button class="nav-btn" aria-label="Previous question" disabled={qIndex === 0} onclick={(e) => { e.stopPropagation(); qIndex -= 1; }}>{@html icon('left')}</button>
                    <button class="nav-btn" aria-label="Next question" disabled={qIndex >= questions.length - 1} onclick={(e) => { e.stopPropagation(); qIndex += 1; }}>{@html icon('right')}</button>
                  </div>
                </div>
              </section>
              {#if questions.length > 1}<div class="dots">{#each questions as _, i}<i class:on={i === qIndex}></i>{/each}</div>{/if}
            {:else}
              <div class="now-empty">No questions yet. Add one to focus the conversation.</div>
            {/if}
          {:else if notes.length}
            {#each notes as note (note.id)}
              {@const q = note.questionId && visible.find((x) => x.id === note.questionId)}
              <article class="note" onclick={() => openDetail(note.id)}>
                <div class="note-head">
                  {@html avatarSvg(member(note.authorId)?.persona || 'lewis', 30)}
                  <b>{nameOf(note.authorId)}</b><time>{time(note.createdAt)}</time>
                </div>
                {#if q}<button class="answering" onclick={(e) => { e.stopPropagation(); mode = 'now'; qIndex = questions.findIndex((x) => x.id === q.id); }}>{@html icon('question')}<span>{trunc(q.body, 60)}</span></button>{/if}
                {#if note.drawing}<div class="note-sketch">{@html drawingSvg(note.drawing, note.sketchLabels)}</div>{/if}
                {#if note.image}<img class="note-img" src={note.image} alt={note.body || 'Photo'} />{/if}
                {#if textOf(note)}<p class="note-body">{@html richText(textOf(note))}</p>{/if}
                {@html versesHtml(textOf(note), { max: 3 })}
                <div class="note-foot">
                  {@render reaction(note, 'heart')}{@render reaction(note, 'light')}
                  <button class="reply-link" onclick={(e) => { e.stopPropagation(); openDetail(note.id); }}>{@html icon('reply')}{#if note.replies?.length}{note.replies.length}{:else}Reply{/if}</button>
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

  <!-- Note / question detail -->
  {#if detail}
    {@const own = detail.authorId === identity.id}
    {@const likers = detail.reactions.heart.map(nameOf)}
    <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) detailId = null; }}>
      <div class="sheet tall" role="dialog" aria-label={detail.kind === 'question' ? 'Question' : 'Note'}>
        <div class="detail-head">
          {@html avatarSvg(member(detail.authorId)?.persona || 'lewis', 34)}
          <div><b>{nameOf(detail.authorId)}</b><span class="sub">{relativeDay(dayOf(topic))} · {time(detail.createdAt)}{#if detail.editedAt} · edited{/if}</span></div>
          <button class="icon-btn" aria-label="Close" onclick={() => (detailId = null)}>{@html icon('close')}</button>
        </div>
        {#if detail.drawing}<div class="note-sketch">{@html drawingSvg(detail.drawing, detail.sketchLabels)}</div>{/if}
        {#if detail.image}<img class="note-img" src={detail.image} alt={detail.body || 'Photo'} />{/if}
        {#if textOf(detail)}<p class="detail-text" class:q={detail.kind === 'question'}>{@html richText(textOf(detail))}</p>{/if}
        {@html versesHtml(textOf(detail), { max: 6, compact: false })}
        {#if safeUrl(detail.url)}<a class="detail-link" href={safeUrl(detail.url)} target="_blank" rel="noopener noreferrer">{@html icon('link')}Open link</a>{/if}
        <div class="detail-reactions">{@render reaction(detail, 'heart', true)}{@render reaction(detail, 'question', true)}{@render reaction(detail, 'light', true)}</div>
        {#if likers.length}<p class="likers">Liked by {likers.join(', ')}</p>{/if}
        <div class="detail-tools">
          {#if detail.kind === 'question'}<button class="text-btn" onclick={() => { composer = { kind: 'thought', questionId: detail.id }; detailId = null; }}>{@html icon('note')}Answer this</button>{/if}
          {#if own}<button class="text-btn danger" onclick={() => del(detail)}>{@html icon('trash')}Delete</button>{/if}
        </div>

        {#if detail.kind === 'question' && detailAnswers.length}
          <section class="thread"><h3>Answers · {detailAnswers.length}</h3>
            {#each detailAnswers as a (a.id)}
              <button class="answer-row" onclick={() => openDetail(a.id)}>{@html avatarSvg(member(a.authorId)?.persona || 'lewis', 24)}<span><b>{nameOf(a.authorId)}</b> {trunc(textOf(a) || 'Sketch', 80)}</span></button>
            {/each}
          </section>
        {/if}

        <section class="thread"><h3>Replies{#if detail.replies?.length} · {detail.replies.length}{/if}</h3>
          {#each detail.replies || [] as r (r.id)}
            <div class="reply">{@html avatarSvg(member(r.authorId)?.persona || 'lewis', 24)}<div><div class="reply-author">{nameOf(r.authorId)} <time>{time(r.createdAt)}</time></div><p>{@html richText(r.body)}</p>{@html versesHtml(r.body, { max: 2 })}</div></div>
          {:else}
            <p class="muted">No replies yet.</p>
          {/each}
          <form class="reply-form" onsubmit={(e) => { e.preventDefault(); reply(e.currentTarget); }}>
            <textarea name="body" required maxlength="2000" placeholder="Reply…" rows="1"></textarea>
            <button class="send" type="submit" aria-label="Send reply">{@html icon('send')}</button>
          </form>
          <p class="err">{err}</p>
        </section>
      </div>
    </div>
  {/if}

  <!-- Compose -->
  {#if composer}
    <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) composer = null; }}>
      <div class="sheet" role="dialog" aria-label="New note">
        <h2>{composer.kind === 'question' ? 'New question' : 'New note'}</h2>
        <div class="kind-toggle">
          <button aria-pressed={composer.kind === 'thought'} onclick={() => (composer = { ...composer, kind: 'thought' })}>Note</button>
          <button aria-pressed={composer.kind === 'question'} onclick={() => (composer = { ...composer, kind: 'question', questionId: null })}>Question</button>
        </div>
        {#if composer.questionId}{@const q = visible.find((x) => x.id === composer.questionId)}{#if q}<div class="answering static">{@html icon('question')}<span>Answering: {trunc(q.body, 60)}</span></div>{/if}{/if}
        <form onsubmit={async (e) => { e.preventDefault(); const body = new FormData(e.currentTarget).get('body'); const toNotes = composer.kind !== 'question'; try { await post(body, composer.kind, composer.questionId); composer = null; if (toNotes) mode = 'notes'; } catch (ex) { err = ex.message; } }}>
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

  <!-- Invite -->
  {#if invite}
    <div class="scrim" onclick={(e) => { if (e.target === e.currentTarget) invite = false; }}>
      <div class="sheet" role="dialog" aria-label="Invite people">
        <h2>Invite people</h2>
        <p class="intro">Anyone with the link can read and join your circle.</p>
        <div class="qr">{@html qr(shareLink)}</div>
        <p class="qr-cap">Scan with a phone camera to join.</p>
        <div class="sheet-actions">
          {#if navigator.share}<button class="btn primary" onclick={() => navigator.share({ title: n.name, text: `Join ${n.name} on Chapter`, url: shareLink }).catch(() => {})}>{@html icon('invite')}Share link</button>{/if}
          <button class="btn ghost" onclick={copyLink}>{@html icon('copy')}Copy link</button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Welcome -->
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
