<script>
  import { flushSync, onMount, untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import { circle, identity, storage, example } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { startBlinking } from './people.js';
  import { taste, calm, lasts, briskly, stayAwake } from './taste.svelte.js';
  import { loadMarks, saveMarks, followMarks } from './note-tools.js';
  import { daysTo, localDay, fmt } from './calendar.js';
  import Welcome from './Welcome.svelte';
  import Ask from './Ask.svelte';
  import Ahead from './Ahead.svelte';
  import Coming from './Coming.svelte';
  import Next from './Next.svelte';
  import Gathering from './Gathering.svelte';
  import Board from './Board.svelte';
  import Figure from './Figure.svelte';
  import Bust from './Bust.svelte';
  import Council from './Council.svelte';
  import Writer from './Writer.svelte';
  import { part } from './part.js';
  import Thread from './Thread.svelte';
  import Verse from './Verse.svelte';
  import People from './People.svelte';
  import Invite from './Invite.svelte';
  import Person from './Person.svelte';
  import Menu from './Menu.svelte';
  import Bar from './Bar.svelte';
  import Title from './Title.svelte';
  import Groups from './Groups.svelte';
  import Sheet from './Sheet.svelte';
  import Dock from './Dock.svelte';
  import Aloft from './Aloft.svelte';
  import Settings from './settings/Settings.svelte';
  import Plan from './Plan.svelte';
  import Scan from './Scan.svelte';

  let outside = $state(!circle.joined); // at the door, or just walking in
  let questionId = $state(null); // the question on the table, whatever else changes around it
  let writer = $state(null); // { kind, about, questionId, from }
  let apart = $state(false); // you took your last note off the question, so the next one starts free too
  let thread = $state(null); // { id, replying }
  let verse = $state(null);
  let sheet = $state(''); // people | invite | scan | coming | change | groups
  let person = $state(null);
  let only = $state(null); // show one person's notes
  let marks = $state.raw(loadMarks()); // yours, by note
  let wide = $state(matchMedia('(min-width: 960px)').matches);
  let past = $state(false); // scrolled beyond the question
  let askBox = $state(null);

  const docked = $derived(!wide && circle.view !== 'present');
  const topic = $derived(circle.topic);
  // The gathering is a new object after every update; its id only changes when you switch.
  const topicId = $derived(circle.topic?.id);
  const today = $derived(!!topic && !daysTo(topic));
  const plan = $derived(circle.planning ? topic : null);
  const index = $derived(
    Math.max(
      0,
      circle.questions.findIndex((q) => q.id === questionId),
    ),
  );
  const question = $derived(circle.questions[index]);
  const notes = $derived(only ? circle.notes.filter((n) => n.authorId === only) : circle.notes);
  const draft = $derived(!writer && topic && storage.get(`chapter.draft.${circle.room}.${topic.id}`, null)?.body);

  // They may have come back with an imported file, in Settings.
  $effect(() => {
    if (circle.view === 'room') marks = loadMarks();
  });
  $effect(() => {
    void marks; // new ones as well
    const all = loadMarks(),
      next = followMarks(all, circle.data?.topics.flatMap((t) => t.notes) ?? []);
    if (next !== all) saveMarks((marks = next));
  });
  $effect(() => {
    (void topicId, circle.joined); // only once you are in is it clear whose table this is
    questionId = untrack(whereTheTalkIs);
    only = null;
    apart = false;
  });
  // Someone who comes in later starts at the question the others are on: the one last written
  // about, or one asked after that.
  function whereTheTalkIs() {
    const asked = circle.questions;
    const last =
      today &&
      circle.live.filter((n) => asked.some((q) => q.id === n.questionId)).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!last || example) return null; // the example begins at its beginning
    return asked.at(-1).createdAt > last.createdAt ? asked.at(-1).id : last.questionId;
  }
  function move(to) {
    const next = circle.questions[to];
    if (!next || next.id === question?.id) return;
    questionId = next.id;
    apart = false;
  }

  onMount(() => {
    const query = matchMedia('(min-width: 960px)');
    const resized = () => (wide = query.matches);
    query.addEventListener('change', resized);
    // Verse references are plain text turned into buttons, so listen for them here.
    const opened = (e) => {
      const button = e.target.closest?.('[data-action="open-verse"]');
      if (!button || button.closest('.penning')) return;
      e.preventDefault();
      e.stopPropagation();
      verse = button.dataset.ref;
    };
    document.addEventListener('click', opened, true);
    const still = startBlinking();
    circle.onsee = ({ topicId, noteId }) => {
      if (topicId === circle.topic.id) circle.go('room');
      else circle.openTopic(topicId);
      if (noteId) thread = { id: noteId };
      if (circle.questions.some((q) => q.id === noteId)) (flushSync(), (questionId = noteId), (apart = false));
    };
    return () => {
      query.removeEventListener('change', resized);
      document.removeEventListener('click', opened, true);
      still();
    };
  });
  $effect(() => {
    if (outside) return;
    scrollTo(0, 0);
    // Your own new group: see the table first, then how to bring the others in. Once, not again
    // whenever the speed changes, and only if you are still at the table.
    const invite = () => circle.view === 'room' && !document.querySelector('dialog[open]') && (sheet = 'invite');
    if (circle.begun) untrack(() => setTimeout(invite, calm() ? 0 : lasts(1700)));
  });
  // Once the question has scrolled away, the header takes over reminding you of it.
  $effect(() => {
    if (!askBox) return;
    const observer = new IntersectionObserver(([e]) => (past = !e.isIntersecting && e.boundingClientRect.top < 64), {
      rootMargin: '-64px 0px 0px',
    });
    observer.observe(askBox);
    return () => observer.disconnect();
  });

  // News doesn't follow you into Settings; what came meanwhile is told when you leave.
  $effect(() => {
    if (circle.view === 'settings' && untrack(() => circle.notice?.news)) circle.hush();
    const wait = setTimeout(() => circle.caughtUp(), 300);
    return () => clearTimeout(wait);
  });

  stayAwake(() => taste.awake && circle.joined && ['room', 'present'].includes(circle.view));

  function write(event, kind = 'thought', on = null) {
    const box = event?.currentTarget?.getBoundingClientRect?.();
    const from = box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
    // Now, not on the next tick: iPhones only raise the keyboard during the tap itself.
    const about = on ?? question?.id ?? null;
    flushSync(() => (writer = { kind, about, questionId: apart && !on ? null : about, from }));
  }
  function added(note, free) {
    if (free !== null) apart = free;
    marks = loadMarks(); // the writer may have saved colours for this note
    circle.stir(identity.id, 'post');
    if (note?.kind === 'question') move(circle.questions.findIndex((q) => q.id === note.id));
    else if (scrollY > 200) scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' });
  }
  // Written here without a connection, until they are sent.
  const held = $derived(circle.waiting.filter((w) => w.topicId === topicId && !circle.live.some((n) => n.id === w.id)));
  const startToday = () =>
    circle.attempt(async () => {
      const known = new Set(circle.data.topics.map((t) => t.id));
      const state = await circle.command({
        type: 'create-topic',
        title: `${fmt(localDay(), { weekday: 'long' })} gathering`,
        date: localDay(),
      });
      const made = state.topics.find((t) => !known.has(t.id));
      circle.say(`${made.title} started`, 'Undo', () =>
        circle.attempt(() => circle.command({ type: 'delete-topic', topicId: made.id })),
      );
    });
  function setMarks(id, list) {
    marks = { ...marks, [id]: list };
    saveMarks(marks);
  }
  async function addScanned(points) {
    for (const body of points)
      if (!(await circle.attempt(() => circle.here({ type: 'add-note', kind: 'question', body })))) return;
    sheet = '';
  }
  const meet = (id) => (id === identity.id ? circle.go('settings', 'you') : (person = id));
  const openThread = (note, replying = false) => note && (thread = { id: note.id, replying });
  // `/` or `n` to write, on a real keyboard.
  function key(e) {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      document.querySelector('dialog[open]') ||
      e.target.closest?.('input, textarea, select')
    )
      return;
    if (circle.view === 'room' && circle.joined && (e.key === 'n' || e.key === '/')) {
      e.preventDefault();
      write(null);
    }
  }
</script>

<svelte:window onkeydown={key} onclosecapture={() => setTimeout(() => circle.caughtUp(), 300)} />

{#snippet missing()}
  <div class="missing">
    <p>This page didn’t load. Your notes are safe.</p>
    <button type="button" class="btn primary" onclick={() => location.reload()}>Try again</button>
    <button type="button" class="btn ghost" onclick={() => circle.go('room')}>Back to the notes</button>
  </div>
{/snippet}

{#snippet later()}{#if circle.later}<Next {topic} onclick={() => (sheet = 'coming')} />{/if}{/snippet}
{#snippet next()}{#each circle.meanwhile as other (other.id)}<Next
      topic={other}
      onclick={() => circle.openTopic(other.id)}
    />{/each}{#if circle.next}<Next
      topic={circle.next}
      onclick={() => circle.openTopic(circle.next.id)}
    />{/if}{/snippet}

{#if circle.joined && !['map', 'present', 'settings'].includes(circle.view)}<Aloft {wide} />{/if}
{#if outside}<Welcome
    onin={() => {
      outside = false;
      marks = loadMarks();
    }}
  />{/if}
{#if !circle.joined}
  <!-- still at the door -->
{:else if circle.view === 'plan'}
  <Plan {wide} />
{:else if circle.view === 'settings'}
  <Settings {wide} onperson={(id) => (person = id)} oninvite={() => (sheet = 'invite')} />
{:else if circle.view === 'library'}
  {#await part(() => import('./Library.svelte')) then { default: Library }}<Library
      {wide}
    />{:catch}{@render missing()}{/await}
{:else if circle.view === 'present'}
  {#await part(() => import('./Present.svelte')) then { default: Present }}<Present
      {index}
      onmove={move}
    />{:catch}{@render missing()}{/await}
{:else if circle.view === 'map'}
  {#await part(() => import('./World.svelte')) then { default: World }}<World
      {wide}
    />{:catch}{@render missing()}{/await}
{:else}
  <div class="room" class:trying={example}>
    {#if example}<p class="trying-bar">
        <span>An example. Nothing is saved.</span><a href="?start">Start your own</a>
      </p>{/if}
    {#if wide}
      <header class="bar">
        {#if circle.away}<button
            type="button"
            class="round"
            aria-label="Back to {{ plan: 'Gatherings', library: 'the Library' }[circle.cameFrom] ?? 'the notes'}"
            onclick={() => history.back()}
          >
            {@html icon('left')}
          </button>{/if}
        <Title {topic} {plan} ongroups={() => (sheet = 'groups')} />
        <Menu oninvite={() => (sheet = 'invite')} />
      </header>
    {:else}
      <Bar
        {topic}
        {plan}
        {question}
        {past}
        ongroups={() => (sheet = 'groups')}
        onup={() => scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' })}
      />
    {/if}

    <div class="table">
      <div class="side" bind:this={askBox}>
        <Council
          max={wide ? 86 : 58}
          {plan}
          onpick={meet}
          onmore={() => (sheet = 'people')}
          oninvite={() => (sheet = 'invite')}
        />
        {#if !plan || question}<Ask
            {index}
            onmove={move}
            onopen={(q) => openThread(q)}
            onask={(e) => write(e, 'question')}
            onscan={() => (sheet = 'scan')}
          />{/if}
        {#if plan}<Ahead onwho={() => (sheet = 'coming')} onchange={() => (sheet = 'change')} />{/if}
        {#if wide}
          <button
            type="button"
            class="btn block write-wide"
            class:primary={!plan}
            class:ghost={plan}
            onclick={(e) => write(e)}
          >
            {@html icon('plus')}{draft ? 'Continue your note' : 'Write a note'}
          </button>
          {#if circle.questions.length}<button
              type="button"
              class="btn ghost block"
              onclick={(e) => write(e, 'question')}
            >
              {@html icon('question')}Ask a question
            </button>{/if}
          {@render later()}
          {@render next()}
        {/if}
      </div>

      <main class="notes" aria-label="Notes">
        {#if !wide}{@render later()}{#if !today}{@render next()}{/if}{/if}
        {#if circle.gone}<button type="button" class="next fresh-start" onclick={startToday}>
            <span class="next-sign">{@html icon('plus')}</span><span class="gather-body">
              <b>Meeting today?</b><small>Start a new gathering for today</small>
            </span>
          </button>{/if}
        {#each held as n (n.id)}
          <article class="note held">
            <div class="note-by">
              <Bust look={circle.look(identity.id)} size={32} /><b>You</b>{#if !n.problem}<span class="held-why">
                  Waiting for a connection
                </span>{/if}
            </div>
            {#if n.problem}<p class="held-why">Not sent. {n.problem}</p>{/if}
            {#if n.body}<p class="note-text">{n.body}</p>{:else}<p class="note-text">
                {n.kind === 'image' ? 'A photo' : 'A sketch'}
              </p>{/if}
            <div class="row end">
              {#if n.problem}<button type="button" class="btn small" onclick={() => circle.sendWaiting(n.id)}>
                  Try again
                </button>{/if}<button type="button" class="btn small ghost" onclick={() => circle.dropWaiting(n.id)}>
                Remove
              </button>
            </div>
          </article>
        {/each}
        {#if only}
          <p class="filter">
            Only {circle.name(only) === 'You' ? 'your' : `${circle.name(only)}’s`} notes
            <button type="button" class="link" onclick={() => (only = null)}>Show everyone’s</button>
          </p>
        {/if}
        {#key topic.id}
          {#if notes.length}
            <Board
              {notes}
              {marks}
              movable={!only}
              onopen={openThread}
              onedit={(n) => (thread = { id: n.id, changing: true })}
              onquestion={(id) => {
                move(circle.questions.findIndex((q) => q.id === id));
                scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' });
              }}
            />
          {:else if !held.length}
            <div class="empty">
              <div class="ledge">
                <Figure look={circle.look(only ?? identity.id)} size={104} scene={only ? 'think' : 'write'} />
              </div>
              <p>
                {only
                  ? 'Nothing from them here yet.'
                  : plan && !question
                    ? 'Say what you’ll bring, or anything the others should know.'
                    : 'What you write shows up here for everyone, right away.'}
              </p>
            </div>
          {/if}
        {/key}
        {#if !wide && today}{@render next()}{/if}
      </main>
    </div>
  </div>
{/if}

{#if circle.joined && docked}<Dock
    {draft}
    onwrite={(e) => {
      if (circle.view !== 'room') flushSync(() => circle.go('room'));
      write(e);
    }}
  />{/if}
{#if thread}{#key thread.id}<Thread
      {...thread}
      {marks}
      onmarks={setMarks}
      onanswer={(q) => setTimeout(() => write(null, 'thought', q.id), 60)}
      onopen={(n) => openThread(n)}
      onclose={() => (thread = null)}
    />{/key}{/if}
{#if writer}<Writer {...writer} onadded={added} onclose={() => (writer = null)} />{/if}
{#if verse}{#key verse}<Verse {verse} onclose={() => (verse = null)} />{/key}{/if}
{#if sheet === 'people'}<People
    onpick={(id) => {
      sheet = '';
      meet(id);
    }}
    oninvite={() => (sheet = 'invite')}
    onclose={() => sheet === 'people' && (sheet = '')}
  />{/if}
{#if sheet === 'invite'}<Invite fresh={circle.begun && circle.members.length < 2} onclose={() => (sheet = '')} />{/if}
{#if sheet === 'scan'}<Scan onadd={addScanned} onclose={() => (sheet = '')} />{/if}
{#if sheet === 'coming'}<Coming
    {topic}
    onpick={(id) => {
      sheet = '';
      meet(id);
    }}
    onclose={() => sheet === 'coming' && (sheet = '')}
  />{/if}
{#if sheet === 'groups'}<Sheet title="Your groups" onclose={() => sheet === 'groups' && (sheet = '')}>
    <Groups onleave={() => (sheet = '')} />
  </Sheet>{/if}
{#if sheet === 'change'}<Gathering {topic} onclose={() => (sheet = '')} />{/if}
{#if person}<Person
    id={person}
    onfilter={() => {
      only = person;
      circle.go('room');
    }}
    onclose={() => (person = null)}
  />{/if}

<!-- Always here, so screen readers notice when it gets something to say. -->
<p class="sr" role="status">{circle.notice?.text}</p>
{#if circle.notice}
  <div
    class="notice"
    popover="manual"
    {@attach (node) => node.showPopover()}
    transition:fly={{ y: 12, duration: calm() ? 0 : briskly(180) }}
  >
    <span>{circle.notice.text}</span>
    {#if circle.notice.action}<button
        type="button"
        onclick={() => {
          circle.notice.run();
          circle.hush();
        }}
      >
        {circle.notice.action}
      </button>{/if}
  </div>
{/if}
